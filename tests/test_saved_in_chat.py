# ===============================
# tests/test_saved_in_chat.py
# ===============================
# Saved flats can be analyzed / compared / listed in any chat, not only the chat
# that found them (POST /chat gives them to the tools through the run config).
# ===============================

from langchain_core.messages import AIMessage

from src.graph.tools import TOOLS
from tests.conftest import FLAT, login, tool_call
from tests.test_tools import SEARCH, chat

SAVED = {**FLAT, "id": "saved1", "project_name": "saved towers", "price": 1.1, "area": 700.0}


def save(client, headers, flat=SAVED):
    """Save the flat (SAVED by default) for this user; checks it returns 201."""
    assert client.post("/saved", headers=headers, json={"property": flat}).status_code == 201


def test_llm_never_sees_state_or_config_arguments():
    """Test that no tool shows its state / config arguments to the LLM (LangGraph fills them in)."""
    for t in TOOLS:
        assert not {"state", "config"} & set(t.tool_call_schema.model_json_schema()["properties"])


def test_analyze_saved_flat_in_a_new_chat(make_client, fake_ml):
    """Test that a saved flat can be analyzed in a new chat, with no search."""
    client = make_client([tool_call("analyze_property", {"property_id": "saved1"}), AIMessage("Fair.")])
    h = login(client)
    save(client, h)
    body = chat(client, h, "Analyze Saved Towers (id saved1)")  # no search in this chat
    assert body["analysis"]["id"] == "saved1"
    assert body["analysis"]["price"] == 1.1


def test_compare_saved_flat_with_found_flat(make_client, fake_ml):
    """Test comparing a saved flat with a flat found in this chat."""
    client = make_client([
        SEARCH,
        tool_call("compare_properties", {"property_ids": ["saved1", "cardid2"]}),
        AIMessage("done"),
    ])
    h = login(client)
    save(client, h)
    body = chat(client, h, "compare my saved flat with the 2nd result")
    assert [f["id"] for f in body["comparison"]["flats"]] == ["saved1", "cardid2"]


def test_list_saved_properties(make_client, fake_ml):
    """Test that list_saved_properties shows the saved flats as cards (filters {'saved': True}) and gives the LLM their ids."""
    client = make_client([tool_call("list_saved_properties", {}), AIMessage("You saved 1 flat.")])
    h = login(client)
    save(client, h)
    body = chat(client, h, "what did I save?")
    assert [p["id"] for p in body["properties"]] == ["saved1"]
    assert body["filters"] == {"saved": True}
    assert "saved1" in client.llm.seen[1][-1].content  # the LLM gets the ids


def test_list_saved_is_newest_first_like_the_saved_page(make_client, fake_ml):
    """Test that list_saved_properties lists flats newest first, the same order as the saved page."""
    client = make_client([tool_call("list_saved_properties", {}), AIMessage("2 saved.")])
    h = login(client)
    save(client, h)
    save(client, h, {**SAVED, "id": "saved2"})
    body = chat(client, h, "what did I save?")
    assert [p["id"] for p in body["properties"]] == ["saved2", "saved1"]
    saved_page = client.get("/saved", headers=h).json()
    assert [s["property_id"] for s in saved_page] == ["saved2", "saved1"]


def test_list_saved_when_nothing_saved(make_client, fake_ml):
    """Test that with nothing saved there are no cards and the LLM is told there are no saved flats."""
    client = make_client([tool_call("list_saved_properties", {}), AIMessage("Nothing saved.")])
    body = chat(client, login(client), "what did I save?")
    assert body["properties"] == []
    assert "no saved flats" in client.llm.seen[1][-1].content


def test_other_users_saved_flats_are_not_visible(make_client, fake_ml):
    """Test that another user's saved flat cannot be analyzed ('No flat with id saved1')."""
    client = make_client([tool_call("analyze_property", {"property_id": "saved1"}), AIMessage("Not found.")])
    save(client, login(client, "owner@example.com"))
    body = chat(client, login(client, "other@example.com"), "analyze saved1")
    assert body["analysis"] is None
    assert "No flat with id saved1" in client.llm.seen[1][-1].content


def test_unsaved_flat_is_gone_from_later_chats(make_client, fake_ml):
    """Test that a flat removed from saved can no longer be analyzed in later chats."""
    client = make_client([tool_call("analyze_property", {"property_id": "saved1"}), AIMessage("Not found.")])
    h = login(client)
    save(client, h)
    client.delete("/saved/saved1", headers=h)
    assert chat(client, h, "analyze saved1")["analysis"] is None
