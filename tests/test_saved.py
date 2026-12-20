# ===============================
# tests/test_saved.py
# ===============================
# Save / list / unsave properties; no duplicates; users only see their own.
# ===============================

from tests.conftest import FLAT, login


def test_save_list_unsave(make_client):
    """Test saving 2 flats, listing them newest first, and removing one."""
    client = make_client()
    h = login(client)
    r = client.post("/saved", headers=h, json={"property": FLAT})
    assert r.status_code == 201
    assert r.json()["property"]["project_name"] == "tenx habitat"

    client.post("/saved", headers=h, json={"property": {**FLAT, "id": "cardid2"}})
    saved = client.get("/saved", headers=h).json()
    assert [s["property_id"] for s in saved] == ["cardid2", "cardid1"]  # newest first

    assert client.delete("/saved/cardid1", headers=h).status_code == 204
    assert [s["property_id"] for s in client.get("/saved", headers=h).json()] == ["cardid2"]


def test_saving_twice_keeps_one(make_client):
    """Test that saving the same flat twice keeps one copy."""
    client = make_client()
    h = login(client)
    client.post("/saved", headers=h, json={"property": FLAT})
    client.post("/saved", headers=h, json={"property": FLAT})
    assert len(client.get("/saved", headers=h).json()) == 1


def test_unsave_unknown_is_404(make_client):
    """Test that removing a flat that is not saved gives 404."""
    client = make_client()
    assert client.delete("/saved/nope", headers=login(client)).status_code == 404


def test_property_needs_id(make_client):
    """Test that saving a property without an id gives 422."""
    client = make_client()
    h = login(client)
    assert client.post("/saved", headers=h, json={"property": {"price": 1.2}}).status_code == 422


def test_saved_is_per_user(make_client):
    """Test that each user only sees and removes their own saved flats, and two users can save the same flat."""
    client = make_client()
    client.post("/saved", headers=login(client), json={"property": FLAT})
    ravi = login(client, "ravi@example.com")
    assert client.get("/saved", headers=ravi).json() == []
    assert client.delete("/saved/cardid1", headers=ravi).status_code == 404
    client.post("/saved", headers=ravi, json={"property": FLAT})  # Ravi can save the same flat
    assert len(client.get("/saved", headers=ravi).json()) == 1
    assert len(client.get("/saved", headers=login(client)).json()) == 1


def test_saved_needs_login(make_client):
    """Test that GET /saved without login gives 401."""
    assert make_client().get("/saved").status_code == 401
