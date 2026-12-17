# ===============================
# tests/conftest.py
# ===============================
# Fakes so tests run free, fast and without API keys:
#   FakeLLM      -> plays back scripted replies instead of calling Claude/Groq
#   fake_ml      -> replaces the ML API client with canned /recommend and /estimate results
#   make_client  -> app with its own temporary database and a FakeLLM
#   login(client, email) -> signs a user up, returns auth headers
# ===============================

import pytest
from fastapi.testclient import TestClient
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult

import src.graph.tools as tools_module
from src.clients.ml_api import UnknownLocation
from src.api.main import create_app
from src.config import Settings
from src.graph.workflow import build_graph


class FakeLLM(BaseChatModel):
    """Returns the scripted replies in order; records what it was sent."""

    replies: list
    seen: list = []

    @property
    def _llm_type(self) -> str:
        return "fake"

    def bind_tools(self, tools, **kwargs):
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        self.seen.append(messages)
        return ChatResult(generations=[ChatGeneration(message=self.replies.pop(0))])


def tool_call(name: str, args: dict, call_id: str = "call_1") -> AIMessage:
    return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": call_id}])


FLAT = {
    "id": "cardid1", "project_name": "tenx habitat", "location": "pokhran road", "city": "thane",
    "bed": 2.0, "area": 635.0, "price": 1.5, "costpersqft": 23622.0, "furnish": "unfurnished",
    "status": "ready to move", "ap_pjt_url": "https://example.com/1", "rent_min": 37.0, "rent_max": 60.0,
}

ESTIMATE = {"city": "thane", "location": "pokhran road", "price": 1.2, "low": 1.0, "high": 1.4,
            "price_per_sqft": 18898, "local_price_per_sqft": 20000, "vs_local_pct": -5.5,
            "vs_local_text": "6% cheaper per sqft than usual here", "compared_listings": 40,
            "compared_same_bhk": True, "typical_error_pct": 16.8}


class FakeML:
    def __init__(self, result="default"):
        self.calls = []
        self.result = result

    def recommend(self, **filters):
        self.calls.append(filters)
        if self.result != "default":
            return self.result
        similar = [{**FLAT, "id": f"cardid{i}", "price": 1.5 - i / 10, "area": 600 + i * 10, "similarity": 0.9}
                   for i in range(2, 4)]
        return {"mode": "static", "matches": 42, "input": FLAT, "similar": similar}

    def flats(self, ids):
        """Ids cardid1..cardid99 exist (made from FLAT); others are missing."""
        self.calls.append({"flats": ids})
        ok = [i for i in ids if i.removeprefix("cardid").isdigit() and int(i.removeprefix("cardid")) < 100]
        flats = [{**FLAT, "id": i, "price": round(1 + int(i[6:]) / 10, 2)} for i in ok]
        return {"flats": flats, "missing": [i for i in ids if i not in ok]}

    def estimate(self, city, location, bed, area, **details):
        self.calls.append({"estimate": dict(city=city, location=location, bed=bed, area=area, **details)})
        if location == "nowhere":
            raise UnknownLocation("No listings", ["nowhere east", "nowhere west"])
        return ESTIMATE


@pytest.fixture
def fake_ml(monkeypatch):
    ml = FakeML()
    monkeypatch.setattr(tools_module, "get_ml_client", lambda: ml)
    return ml


def login(client, email="asha@example.com", password="secret123") -> dict:
    """Sign up (or log in if the user exists); returns the auth header."""
    r = client.post("/auth/signup", json={"email": email, "name": "Asha", "password": password})
    if r.status_code == 409:
        r = client.post("/auth/login", json={"email": email, "password": password})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def make_client(tmp_path):
    """make_client(replies) -> TestClient (temp DB) whose agent uses a FakeLLM with those replies."""

    def _make(replies=()):
        llm = FakeLLM(replies=list(replies), seen=[])
        settings = Settings(database_url=f"sqlite:///{tmp_path}/app.db", jwt_secret="test-secret-that-is-at-least-32-bytes", _env_file=None)
        app = create_app(settings)
        app.state.graph = build_graph(llm)
        client = TestClient(app)
        client.llm = llm
        return client

    return _make
