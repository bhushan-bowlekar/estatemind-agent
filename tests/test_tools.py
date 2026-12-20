# ===============================
# tests/test_tools.py
# ===============================
# estimate_price, analyze_property and compare_properties through POST /chat,
# with a fake LLM (scripted tool calls) and a fake ML API.
# ===============================

import json

from langchain_core.messages import AIMessage

from tests.conftest import login, tool_call

SEARCH = tool_call("search_properties", {"city": "thane"}, "call_s")


def chat(client, headers, message, thread_id=None):
    """POST /chat with this message (and thread); returns the reply JSON."""
    body = {"message": message, **({"thread_id": thread_id} if thread_id else {})}
    return client.post("/chat", headers=headers, json=body).json()


def test_estimate_price(make_client, fake_ml):
    """Test the estimate_price tool: the estimate comes back, the given furnishing is sent, and a status not given is None."""
    client = make_client([
        tool_call("estimate_price", {"city": "thane", "location": "pokhran road", "bed": 2, "area": 650,
                                     "furnish": "furnished"}),
        AIMessage("About 1.2 Cr."),
    ])
    body = chat(client, login(client), "price of a 2 BHK 650 sqft furnished flat on pokhran road thane?")
    assert body["estimate"]["price"] == 1.2
    assert body["properties"] == [] and body["analysis"] is None
    assert fake_ml.calls[-1]["estimate"]["furnish"] == "furnished"
    assert fake_ml.calls[-1]["estimate"]["status"] is None  # not given -> typical for the location


def test_estimate_unknown_location_gives_suggestions(make_client, fake_ml):
    """Test that an unknown location gives no estimate and the LLM gets the suggested names."""
    client = make_client([
        tool_call("estimate_price", {"city": "thane", "location": "nowhere", "bed": 2, "area": 650}),
        AIMessage("Which one do you mean?"),
    ])
    body = chat(client, login(client), "price in nowhere")
    assert body["estimate"] is None
    tool_text = client.llm.seen[1][-1].content
    assert "nowhere east" in tool_text and "nowhere west" in tool_text


def test_analyze_a_found_flat(make_client, fake_ml):
    """
    Test analyzing the 2nd flat of an earlier search.
    means cardid2 (1.3 Cr) vs the 1.0-1.4 Cr estimate -> fair, with a rental yield; no new cards;
    the estimate uses the flat's city, location and BHK.
    """
    client = make_client([
        SEARCH, AIMessage("Found 3 flats."),
        tool_call("analyze_property", {"property_id": "cardid2"}), AIMessage("It's fair."),
    ])
    h = login(client)
    tid = chat(client, h, "flats in thane")["thread_id"]
    body = chat(client, h, "is the 2nd one a good deal?", tid)

    a = body["analysis"]
    assert a["id"] == "cardid2" and a["price"] == 1.3
    assert a["verdict"] == "fair" and a["gross_yield_pct"] > 0
    assert body["properties"] == []  # no new search this turn
    est_call = fake_ml.calls[-1]["estimate"]
    assert (est_call["city"], est_call["location"], est_call["bed"]) == ("thane", "pokhran road", 2)


def test_llm_sees_ids_in_search_results(make_client, fake_ml):
    """Test that the LLM sees the flat ids in the search results (so it can analyze / compare them later)."""
    client = make_client([SEARCH, AIMessage("ok")])
    chat(client, login(client), "flats in thane")
    seen = json.loads(client.llm.seen[1][-1].content)
    assert "cardid2" in [f["id"] for f in seen["flats"]]


def test_analyze_unknown_id(make_client, fake_ml):
    """Test that analyzing an id that does not exist gives no analysis and tells the LLM 'No flat with id ...'."""
    client = make_client([tool_call("analyze_property", {"property_id": "cardid999"}), AIMessage("Search first.")])
    body = chat(client, login(client), "analyze cardid999")
    assert body["analysis"] is None
    assert "No flat with id cardid999" in client.llm.seen[1][-1].content


def test_compare_found_flats(make_client, fake_ml):
    """
    Test comparing 3 found flats.
    means cardid3 (1.2 Cr) is the cheapest, cardid1 (635 sqft) the biggest; the LLM also gets the winners.
    """
    client = make_client([
        SEARCH,
        tool_call("compare_properties", {"property_ids": ["cardid1", "cardid2", "cardid3"]}),
        AIMessage("cardid3 is cheapest."),
    ])
    body = chat(client, login(client), "compare the first three flats in thane")
    c = body["comparison"]
    assert [f["id"] for f in c["flats"]] == ["cardid1", "cardid2", "cardid3"]
    assert c["winners"]["lowest_price"] == "cardid3"   # 1.2 Cr
    assert c["winners"]["biggest_area"] == "cardid1"   # 635 sqft
    assert len(body["properties"]) == 3               # the search in the same turn
    assert json.loads(client.llm.seen[2][-1].content)["winners"]["lowest_price"] == "cardid3"


def test_compare_needs_two_to_four_known_flats(make_client, fake_ml):
    """Test that compare needs 2 to 4 known flats: 1 flat -> '2 to 4' error, an unknown id ('nope') -> named in the error; no comparison."""
    client = make_client([
        SEARCH,
        tool_call("compare_properties", {"property_ids": ["cardid1"]}, "c1"),
        tool_call("compare_properties", {"property_ids": ["cardid1", "nope"]}, "c2"),
        AIMessage("done"),
    ])
    body = chat(client, login(client), "compare")
    assert body["comparison"] is None
    assert "2 to 4" in client.llm.seen[2][-1].content
    assert "nope" in client.llm.seen[3][-1].content


def test_history_keeps_analysis(make_client, fake_ml):
    """Test that the chat history keeps each answer's results: search cards on the 1st answer, the analysis on the 2nd."""
    client = make_client([SEARCH, AIMessage("found"), tool_call("analyze_property", {"property_id": "cardid1"}),
                          AIMessage("fair")])
    h = login(client)
    tid = chat(client, h, "flats in thane")["thread_id"]
    chat(client, h, "analyze the first", tid)
    messages = client.get(f"/threads/{tid}", headers=h).json()["messages"]
    assert messages[1]["analysis"] is None and len(messages[1]["properties"]) == 3
    assert messages[3]["analysis"]["id"] == "cardid1"


# ---------- flats picked on the market insights page ----------
def test_show_flats_in_order(make_client, fake_ml):
    """Test show_flats: flats in the asked order, repeats removed, unknown ids reported to the LLM as missing, plus highlights."""
    client = make_client([tool_call("show_flats", {"property_ids": ["cardid7", "cardid2", "cardid999", "cardid7"]}),
                          AIMessage("Here they are.")])
    body = chat(client, login(client), "Show these flats: cardid7, cardid2, cardid999")
    assert [f["id"] for f in body["properties"]] == ["cardid7", "cardid2"]
    seen = json.loads(client.llm.seen[1][-1].content)
    assert seen["missing"] == ["cardid999"]
    assert seen["highlights"]["cheapest"]["id"] == "cardid2"
    assert {"flats": ["cardid7", "cardid2", "cardid999"]} in fake_ml.calls


def test_show_flats_none_found(make_client, fake_ml):
    """Test that show_flats with only unknown ids shows no cards and tells the LLM they are not listed any more."""
    client = make_client([tool_call("show_flats", {"property_ids": ["nope"]}), AIMessage("Gone.")])
    body = chat(client, login(client), "show nope")
    assert body["properties"] == []
    assert "listed any more" in client.llm.seen[1][-1].content


def test_analyze_a_flat_not_in_chat_fetches_it(make_client, fake_ml):
    """Test that analyzing a flat not seen in this chat fetches it from the ML API (/flats)."""
    client = make_client([tool_call("analyze_property", {"property_id": "cardid5"}), AIMessage("ok")])
    body = chat(client, login(client), "Is flat cardid5 fairly priced?")
    assert body["analysis"]["id"] == "cardid5"
    assert {"flats": ["cardid5"]} in fake_ml.calls


def test_compare_fetches_only_unknown_flats(make_client, fake_ml):
    """Test that compare fetches only the flats not already in the chat (cardid8, not cardid1)."""
    client = make_client([SEARCH, tool_call("compare_properties", {"property_ids": ["cardid1", "cardid8"]}), AIMessage("ok")])
    body = chat(client, login(client), "compare")
    assert [f["id"] for f in body["comparison"]["flats"]] == ["cardid1", "cardid8"]
    assert {"flats": ["cardid8"]} in fake_ml.calls


def test_picked_ids_are_shown_without_asking_the_llm(make_client, fake_ml):
    """Test that a message listing flat ids '(ids in order, ...)' shows those flats directly, with no search; the LLM only writes the answer."""
    client = make_client([AIMessage("Here are your picks.")])  # the LLM only writes the answer
    body = chat(client, login(client), "Show me the cheapest, typical and premium flats for 1 BHK near Vile Parle "
                                       "East station (2 listed) (ids in order, cheapest: cardid9; typical: cardid4).")
    assert [f["id"] for f in body["properties"]] == ["cardid9", "cardid4"]
    assert body["answer"] == "Here are your picks."
    assert {"flats": ["cardid9", "cardid4"]} in fake_ml.calls
    assert not any("city" in c for c in fake_ml.calls)  # no search


def test_single_id_still_goes_to_the_llm(make_client, fake_ml):
    """Test that '(id cardid5)' is not a picked list: the LLM decides, here analyze_property."""
    client = make_client([tool_call("analyze_property", {"property_id": "cardid5"}), AIMessage("ok")])
    body = chat(client, login(client), "Is this flat fairly priced (id cardid5)?")
    assert body["analysis"]["id"] == "cardid5"
    assert body["properties"] == []
