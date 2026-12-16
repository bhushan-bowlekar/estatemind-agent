# ===============================
# tests/test_chat.py
# ===============================
# POST /chat with a fake LLM and a fake ML API:
#   1. plain answer (no tool)            4. follow-up remembers the thread
#   2. tool call -> properties returned  5. no match / ML API down handled
#   3. filters reach the ML API          6. bad input -> 422
#   7. login required; other users' threads are 404; failed LLM call saves no chat
# ===============================

import json

from langchain_core.messages import AIMessage

from src.clients.ml_api import MLApiError
from tests.conftest import login, tool_call


def test_health(make_client):
    r = make_client([]).get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_plain_answer_without_tool(make_client, fake_ml):
    client = make_client([AIMessage("Hi! I can find flats for you.")])
    body = client.post("/chat", headers=login(client), json={"message": "hello"}).json()
    assert body["answer"] == "Hi! I can find flats for you."
    assert body["properties"] == []
    assert body["thread_id"]
    assert fake_ml.calls == []


def test_search_returns_properties(make_client, fake_ml):
    client = make_client([
        tool_call("search_properties", {"city": "thane", "bed": 2, "max_price": 1.5}),
        AIMessage("Found 42 flats; here are the best 3."),
    ])
    body = client.post("/chat", headers=login(client), json={"message": "2 BHK in Thane under 1.5 Cr"}).json()

    assert body["answer"] == "Found 42 flats; here are the best 3."
    assert [p["id"] for p in body["properties"]] == ["cardid1", "cardid2", "cardid3"]
    assert body["filters"] == {"city": "thane", "bed": 2, "max_price": 1.5, "k": 10}
    assert fake_ml.calls == [{"city": "thane", "location": None, "bed": 2, "furnish": None, "builder": None,
                              "station": None, "min_price": None, "max_price": 1.5, "k": 10}]


def test_llm_sees_short_tool_result(make_client, fake_ml):
    client = make_client([tool_call("search_properties", {"city": "thane"}), AIMessage("ok")])
    client.post("/chat", headers=login(client), json={"message": "flats in thane"})
    tool_msg = client.llm.seen[1][-1]  # what the LLM read after the tool ran
    assert json.loads(tool_msg.content)["matches"] == 42
    assert "ap_pjt_url" not in tool_msg.content  # full fields go to the website only


def test_follow_up_keeps_thread_history(make_client, fake_ml):
    client = make_client([AIMessage("first"), AIMessage("second")])
    first = client.post("/chat", headers=login(client), json={"message": "2 BHK in Thane"}).json()
    client.post("/chat", headers=login(client), json={"message": "cheaper ones", "thread_id": first["thread_id"]})
    second_call = client.llm.seen[1]
    texts = [m.content for m in second_call]
    assert "2 BHK in Thane" in texts and "first" in texts and "cheaper ones" in texts


def test_properties_only_from_this_turn(make_client, fake_ml):
    client = make_client([
        tool_call("search_properties", {"city": "thane"}), AIMessage("found"),
        AIMessage("anything else?"),
    ])
    first = client.post("/chat", headers=login(client), json={"message": "flats in thane"}).json()
    second = client.post("/chat", headers=login(client), json={"message": "thanks", "thread_id": first["thread_id"]}).json()
    assert len(first["properties"]) == 3
    assert second["properties"] == []


def test_no_match(make_client, fake_ml):
    fake_ml.result = None
    client = make_client([tool_call("search_properties", {"city": "palghar", "bed": 6}), AIMessage("none")])
    body = client.post("/chat", headers=login(client), json={"message": "6 BHK in palghar"}).json()
    assert body["properties"] == []
    assert client.llm.seen[1][-1].content == "No flats match these filters."


def test_ml_api_down(make_client, monkeypatch):
    import src.graph.tools as tools_module

    class Down:
        def recommend(self, **_):
            raise MLApiError("timeout")

    monkeypatch.setattr(tools_module, "get_ml_client", lambda: Down())
    client = make_client([tool_call("search_properties", {"city": "thane"}), AIMessage("sorry")])
    body = client.post("/chat", headers=login(client), json={"message": "flats in thane"}).json()
    assert body["answer"] == "sorry"
    assert "unavailable" in client.llm.seen[1][-1].content


def test_empty_message_is_422(make_client):
    client = make_client([])
    assert client.post("/chat", headers=login(client), json={"message": ""}).status_code == 422


def test_chat_needs_login(make_client):
    client = make_client([])
    assert client.post("/chat", json={"message": "hi"}).status_code == 401
    assert client.post("/chat", json={"message": "hi"}, headers={"Authorization": "Bearer bad"}).status_code == 401


def test_cannot_use_someone_elses_thread(make_client, fake_ml):
    client = make_client([AIMessage("hello asha")])
    tid = client.post("/chat", headers=login(client), json={"message": "hi"}).json()["thread_id"]
    other = login(client, "ravi@example.com")
    r = client.post("/chat", headers=other, json={"message": "what did asha say?", "thread_id": tid})
    assert r.status_code == 404
    assert len(client.llm.seen) == 1  # the LLM never saw the other user's request


def test_unknown_thread_is_404(make_client):
    client = make_client([])
    r = client.post("/chat", headers=login(client), json={"message": "hi", "thread_id": "nope"})
    assert r.status_code == 404


def test_failed_llm_leaves_no_empty_chat(make_client):
    client = make_client([])  # no scripted replies -> the fake LLM raises
    headers = login(client)
    assert client.post("/chat", headers=headers, json={"message": "hi"}).status_code == 502
    assert client.get("/threads", headers=headers).json() == []


def test_new_chat_can_have_a_title(make_client, fake_ml):
    client = make_client([AIMessage("one"), AIMessage("two")])
    h = login(client)
    tid = client.post("/chat", headers=h, json={"message": "long question from a chart", "title": "Market insights"}).json()["thread_id"]
    client.post("/chat", headers=h, json={"message": "next one", "thread_id": tid, "title": "ignored"})
    titles = [t["title"] for t in client.get("/threads", headers=h).json()]
    assert titles == ["Market insights"]
