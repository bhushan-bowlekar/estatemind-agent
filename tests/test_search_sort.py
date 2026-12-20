# ===============================
# tests/test_search_sort.py
# ===============================
# "Cheapest" / "biggest" questions: search_properties can sort, and every result list
# comes with highlights (cheapest, most expensive, lowest Rs per sqft, largest) worked
# out in code, so the LLM never has to find a minimum itself.
# ===============================

import json

from langchain_core.messages import AIMessage

from src.graph.tools import highlights, sort_flats
from tests.conftest import FLAT, login, tool_call


def flat(i, price, area=600, costpersqft=None):
    """Test flat cardid{i} with this price and area; Rs/sqft is worked out if not given."""
    return {**FLAT, "id": f"cardid{i}", "price": price, "area": area,
            "costpersqft": costpersqft if costpersqft is not None else round(price * 1e7 / area)}


# the case seen with Groq: a 0.58 Cr flat in the list, but 1.08 Cr was called the cheapest
FLATS = [flat(1, 1.25, 650), flat(2, 1.08, 600), flat(3, 0.58, 400), flat(4, 1.6, 900)]


def test_highlights_pick_the_right_flats():
    """Test that highlights() names the cheapest, most expensive, largest and lowest Rs/sqft flats (n = card number)."""
    h = highlights(FLATS)
    assert h["cheapest"] == {"n": 3, "id": "cardid3", "price": 0.58}
    assert h["most_expensive"] == {"n": 4, "id": "cardid4", "price": 1.6}
    assert h["largest"]["n"] == 4
    assert h["lowest_price_per_sqft"]["id"] == min(FLATS, key=lambda f: f["costpersqft"])["id"]


def test_highlights_skip_missing_numbers():
    """Test that highlights() skips flats without the number, and gives {} for no flats."""
    flats = [{**flat(1, 1.0), "price": None}, flat(2, 2.0)]
    assert highlights(flats)["cheapest"]["n"] == 2
    assert highlights([]) == {}


def test_sort_puts_flats_without_the_number_last():
    """Test that sort_flats() puts flats without a price last, for price_low and price_high."""
    flats = [{**flat(1, 1.0), "price": None}, flat(2, 2.0), flat(3, 0.5)]
    assert [f["id"] for f in sort_flats(flats, "price_low")] == ["cardid3", "cardid2", "cardid1"]
    assert [f["id"] for f in sort_flats(flats, "price_high")] == ["cardid2", "cardid3", "cardid1"]


def chat(client, headers, message):
    """POST /chat with this message; returns the reply JSON."""
    return client.post("/chat", headers=headers, json={"message": message}).json()


def test_cheapest_search_sorts_a_bigger_pool(make_client, fake_ml):
    """
    Test that a 'cheapest' search sorts a bigger pool.
    means the ML API is asked for 50 matches, not 3; the 3 cheapest come back in price order,
    and the LLM sees them numbered 1-3 with the cheapest highlighted.
    """
    fake_ml.result = {"mode": "static", "matches": 4, "input": FLATS[0], "similar": FLATS[1:]}
    client = make_client([tool_call("search_properties", {"city": "thane", "sort": "price_low", "k": 3}),
                          AIMessage("ok")])
    body = chat(client, login(client), "cheapest flats in thane")

    assert fake_ml.calls[-1]["k"] == 50  # ranks the 50 closest matches, not just 3
    assert [p["price"] for p in body["properties"]] == [0.58, 1.08, 1.25]  # cards in that order
    assert body["filters"]["sort"] == "price_low" and body["filters"]["k"] == 3

    seen = json.loads(client.llm.seen[1][-1].content)
    assert seen["sorted_by"] == "price_low"
    assert [f["n"] for f in seen["flats"]] == [1, 2, 3]
    assert seen["highlights"]["cheapest"]["id"] == "cardid3"


def test_plain_search_keeps_similarity_order_with_highlights(make_client, fake_ml):
    """Test that a search with no sort keeps the similarity order (k=10) and still tells the LLM which flat is cheapest."""
    fake_ml.result = {"mode": "static", "matches": 4, "input": FLATS[0], "similar": FLATS[1:]}
    client = make_client([tool_call("search_properties", {"city": "thane"}), AIMessage("ok")])
    body = chat(client, login(client), "flats in thane")

    assert fake_ml.calls[-1]["k"] == 10
    assert [p["id"] for p in body["properties"]] == ["cardid1", "cardid2", "cardid3", "cardid4"]
    seen = json.loads(client.llm.seen[1][-1].content)
    assert seen["sorted_by"] == "similarity"
    assert seen["highlights"]["cheapest"] == {"n": 3, "id": "cardid3", "price": 0.58}
