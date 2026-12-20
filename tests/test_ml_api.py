# ===============================
# tests/test_ml_api.py
# ===============================
# The ML API client with a fake HTTP transport (no network):
# body without None values, 404 -> None, one retry on 5xx / connection error.
# ===============================

import httpx
import pytest

from src.clients.ml_api import MLApiClient, MLApiError


def client_with(handler):
    """MLApiClient whose requests go to handler (httpx.MockTransport), not the network."""
    return MLApiClient(base_url="http://ml", timeout=5, transport=httpx.MockTransport(handler))


def test_recommend_sends_only_set_filters():
    """Test that /recommend gets only the filters that are set (builder=None is left out)."""
    seen = {}

    def handler(request):
        """Record the path and body, reply 200 with one match."""
        seen["path"] = request.url.path
        seen["body"] = request.read().decode()
        return httpx.Response(200, json={"matches": 1, "input": {}, "similar": []})

    result = client_with(handler).recommend(city="thane", bed=2, builder=None)
    assert seen["path"] == "/recommend"
    assert seen["body"] == '{"city":"thane","bed":2}'
    assert result["matches"] == 1


def test_404_means_no_match():
    """Test that a 404 from /recommend returns None (no property matches)."""
    assert client_with(lambda r: httpx.Response(404, json={})).recommend(city="pune") is None


def test_retries_once_on_server_error():
    """Test that a 502 is retried once and the second answer (200) is returned."""
    calls = []

    def handler(request):
        """First call 502, then 200."""
        calls.append(1)
        return httpx.Response(502) if len(calls) == 1 else httpx.Response(200, json={"ok": True})

    assert client_with(handler).recommend() == {"ok": True}
    assert len(calls) == 2


def test_gives_up_after_retry():
    """Test that when the ML API cannot be reached twice, MLApiError 'not reachable' is raised."""
    def handler(request):
        """Always fail to connect."""
        raise httpx.ConnectError("down")

    with pytest.raises(MLApiError, match="not reachable"):
        client_with(handler).recommend()


def test_bad_status_raises():
    """Test that another error status (422) raises MLApiError with the status."""
    with pytest.raises(MLApiError, match="422"):
        client_with(lambda r: httpx.Response(422, text="bad")).recommend(k=0)


def test_estimate_sends_only_set_details():
    """Test that /estimate gets city, location, bed, area and only the details that are set."""
    seen = {}

    def handler(request):
        """Record the path and body, reply 200 with a price."""
        seen["path"], seen["body"] = request.url.path, request.read().decode()
        return httpx.Response(200, json={"price": 1.2})

    assert client_with(handler).estimate("thane", "kolshet", 2, 650, furnish=None, bath=2) == {"price": 1.2}
    assert seen["path"] == "/estimate"
    assert seen["body"] == '{"city":"thane","location":"kolshet","bed":2,"area":650,"bath":2}'


def test_estimate_unknown_location_has_suggestions():
    """Test that a 404 from /estimate raises UnknownLocation with the suggested location names."""
    from src.clients.ml_api import UnknownLocation

    detail = {"message": "No listings for 'andheri'", "suggestions": ["andheri west", "andheri east"]}
    with pytest.raises(UnknownLocation) as e:
        client_with(lambda r: httpx.Response(404, json={"detail": detail})).estimate("mumbai", "andheri", 1, 450)
    assert e.value.suggestions == ["andheri west", "andheri east"]
