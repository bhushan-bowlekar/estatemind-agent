# ===============================
# tests/test_chat.py
# ===============================
# POST /chat with a fake LLM and a fake ML API:
#   1. plain answer (no tool)            4. follow-up remembers the thread
#   2. tool call -> properties returned  5. no match / ML API down handled
#   3. filters reach the ML API          6. bad input -> 422
# ===============================

from langchain_core.messages import AIMessage

from src.clients.ml_api import MLApiError
from tests.conftest import tool_call


def test_health(make_client):
    r = make_client([]).get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_plain_answer_without_tool(make_client, fake_ml):
    client = make_client([AIMessage("Hi! I can find flats for you.")])
    body = client.post("/chat", json={"message": "hello"}).json()
    assert body["answer"] == "Hi! I can find flats for you."
    assert body["properties"] == []
    assert body["thread_id"]
    assert fake_ml.calls == []


def test_search_returns_properties(make_client, fake_ml):
    client = make_client([
        tool_call("search_properties", {"city": "thane", "bed": 2, "max_price": 1.5}),
        AIMessage("Found 42 flats; here are the best 3."),
    ])
    body = client.post("/chat", json={"message": "2 BHK in Thane under 1.5 Cr"}).json()

    assert body["answer"] == "Found 42 flats; here are the best 3."
    assert [p["id"] for p in body["properties"]] == ["cardid1", "cardid2", "cardid3"]
    assert body["filters"] == {"city": "thane", "bed": 2, "max_price": 1.5, "k": 10}
    assert fake_ml.calls == [{"city": "thane", "location": None, "bed": 2, "furnish": None, "builder": None,
                              "station": None, "min_price": None, "max_price": 1.5, "k": 10}]


def test_llm_sees_short_tool_result(make_client, fake_ml):
    client = make_client([tool_call("search_properties", {"city": "thane"}), AIMessage("ok")])
    client.post("/chat", json={"message": "flats in thane"})
    tool_msg = client.llm.seen[1][-1]  # what the LLM read after the tool ran
    assert "'matches': 42" in tool_msg.content
    assert "ap_pjt_url" not in tool_msg.content  # full fields go to the website only


def test_follow_up_keeps_thread_history(make_client, fake_ml):
    client = make_client([AIMessage("first"), AIMessage("second")])
    first = client.post("/chat", json={"message": "2 BHK in Thane"}).json()
    client.post("/chat", json={"message": "cheaper ones", "thread_id": first["thread_id"]})
    second_call = client.llm.seen[1]
    texts = [m.content for m in second_call]
    assert "2 BHK in Thane" in texts and "first" in texts and "cheaper ones" in texts


def test_properties_only_from_this_turn(make_client, fake_ml):
    client = make_client([
        tool_call("search_properties", {"city": "thane"}), AIMessage("found"),
        AIMessage("anything else?"),
    ])
    first = client.post("/chat", json={"message": "flats in thane"}).json()
    second = client.post("/chat", json={"message": "thanks", "thread_id": first["thread_id"]}).json()
    assert len(first["properties"]) == 3
    assert second["properties"] == []


def test_no_match(make_client, fake_ml):
    fake_ml.result = None
    client = make_client([tool_call("search_properties", {"city": "palghar", "bed": 6}), AIMessage("none")])
    body = client.post("/chat", json={"message": "6 BHK in palghar"}).json()
    assert body["properties"] == []
    assert client.llm.seen[1][-1].content == "No flats match these filters."


def test_ml_api_down(make_client, monkeypatch):
    import src.graph.tools as tools_module

    class Down:
        def recommend(self, **_):
            raise MLApiError("timeout")

    monkeypatch.setattr(tools_module, "get_ml_client", lambda: Down())
    client = make_client([tool_call("search_properties", {"city": "thane"}), AIMessage("sorry")])
    body = client.post("/chat", json={"message": "flats in thane"}).json()
    assert body["answer"] == "sorry"
    assert "unavailable" in client.llm.seen[1][-1].content


def test_empty_message_is_422(make_client):
    assert make_client([]).post("/chat", json={"message": ""}).status_code == 422
