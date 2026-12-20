# ===============================
# tests/test_postgres.py
# ===============================
# The deployed setup: tables + LangGraph chat memory in Postgres.
#
# Runs only when TEST_POSTGRES_URL points to a database whose name contains
# "test" (it is wiped first!). CI starts one; locally:
#   docker run -d --name pg-test -p 5433:5432 -e POSTGRES_PASSWORD=test -e POSTGRES_DB=estatemind_test postgres:17-alpine
#   set TEST_POSTGRES_URL=postgresql://postgres:test@localhost:5433/estatemind_test
# ===============================

import os
from urllib.parse import urlparse

import psycopg
import pytest
from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage, HumanMessage

from src.api.main import create_app
from src.checkpoint import open_checkpointer
from src.config import Settings
from src.db import psycopg_url
from src.graph.workflow import build_graph
from tests.conftest import FakeLLM, login, tool_call

PG = os.getenv("TEST_POSTGRES_URL", "")
pytestmark = pytest.mark.skipif(
    "test" not in urlparse(PG).path, reason="set TEST_POSTGRES_URL to a *test* Postgres database"
)


@pytest.fixture
def settings():
    """Settings for the test Postgres database, emptied first (drops and recreates the public schema)."""
    with psycopg.connect(psycopg_url(PG), autocommit=True) as conn:  # start from an empty database
        conn.execute("DROP SCHEMA public CASCADE")
        conn.execute("CREATE SCHEMA public")
    return Settings(_env_file=None, database_url=PG, jwt_secret="test-secret-that-is-at-least-32-bytes")


def client_with(settings, saver, replies):
    """TestClient using this Postgres database, chat memory (saver) and a FakeLLM with these replies."""
    app = create_app(settings)
    app.state.graph = build_graph(FakeLLM(replies=list(replies), seen=[]), checkpointer=saver)
    return TestClient(app)


def test_full_flow_on_postgres(settings, fake_ml):
    """Test the full flow on Postgres: sign up, chat with a search, list and open the chat, save a flat."""
    with open_checkpointer(settings) as saver:
        client = client_with(settings, saver, [
            tool_call("search_properties", {"city": "thane"}), AIMessage("Found 3 flats."),
        ])
        h = login(client)
        body = client.post("/chat", headers=h, json={"message": "flats in thane"}).json()
        assert len(body["properties"]) == 3

        tid = body["thread_id"]
        assert [t["id"] for t in client.get("/threads", headers=h).json()] == [tid]
        messages = client.get(f"/threads/{tid}", headers=h).json()["messages"]
        assert [m["role"] for m in messages] == ["user", "assistant"]

        assert client.post("/saved", headers=h, json={"property": body["properties"][0]}).status_code == 201
        assert len(client.get("/saved", headers=h).json()) == 1


def test_chat_memory_survives_a_restart(settings, fake_ml):
    """
    Test that chat memory survives a restart.
    means chat once, close the connection pool, open a new one with a new graph and continue the chat:
    both user messages are still there.
    """
    with open_checkpointer(settings) as saver:  # first server run
        client = client_with(settings, saver, [AIMessage("Hello Asha.")])
        h = login(client)
        tid = client.post("/chat", headers=h, json={"message": "my name is Asha"}).json()["thread_id"]

    with open_checkpointer(settings) as saver:  # "restart": new pool, new graph
        client = client_with(settings, saver, [AIMessage("You are Asha.")])
        h = login(client)  # same user, still in the database
        client.post("/chat", headers=h, json={"message": "what is my name?", "thread_id": tid})
        graph = client.app.state.graph  # the chat still has the first message
        state = graph.get_state({"configurable": {"thread_id": tid}})
        texts = [m.text for m in state.values["messages"] if isinstance(m, HumanMessage)]
        assert texts == ["my name is Asha", "what is my name?"]


def test_deleting_a_chat_deletes_its_memory(settings, fake_ml):
    """Test that deleting a chat also deletes its messages from the Postgres chat memory."""
    with open_checkpointer(settings) as saver:
        client = client_with(settings, saver, [AIMessage("hi")])
        h = login(client)
        tid = client.post("/chat", headers=h, json={"message": "hello"}).json()["thread_id"]
        assert client.delete(f"/threads/{tid}", headers=h).status_code == 204
        assert saver.get_tuple({"configurable": {"thread_id": tid}}) is None
