# ===============================
# src/clients/ml_api.py
# ===============================
#
# HTTP client for the ML API (rebuild_estatemind_copilot):
#   POST /recommend -> similar properties for some filters
#   POST /estimate  -> price of a flat from a few details
#   POST /flats     -> listings by id (flats picked on the market insights page)
#
# The agent never loads ML models itself; it only calls this API.
# Retries once on connection errors / 5xx, because Render's free tier
# sleeps and the first request after a while can fail while it wakes up.
# ===============================

import logging
from typing import Optional

import httpx

from src.config import get_settings

logger = logging.getLogger(__name__)


class MLApiError(Exception):
    """The ML API is down or returned an unexpected error."""


class UnknownLocation(Exception):
    """/estimate has no listings for that location; .suggestions lists close names."""

    def __init__(self, message: str, suggestions: list):
        """message: error text; suggestions: close location names from /estimate."""
        super().__init__(message)
        self.suggestions = suggestions


class MLApiClient:
    """HTTP client for the ML API (rebuild_estatemind_copilot): /recommend, /flats and /estimate."""
    def __init__(self, base_url: str = None, timeout: float = None, transport: httpx.BaseTransport = None):
        """base_url / timeout default to ML_API_URL / ML_API_TIMEOUT; tests pass a fake transport."""
        s = get_settings()
        self.http = httpx.Client(
            base_url=base_url or s.ml_api_url,
            timeout=timeout or s.ml_api_timeout,
            transport=transport,  # tests pass a fake transport
        )

    def _post(self, path: str, body: dict, retries: int = 1) -> httpx.Response:
        """
        POST json to the ML API, retrying once (by default) when it cannot be reached or returns 5xx.
        means eg: 502 then 200 -> returns the 200; not reachable twice -> MLApiError; 4xx is returned as is (the caller decides).
        """
        for attempt in range(retries + 1):
            try:
                r = self.http.post(path, json=body)
            except httpx.TransportError as e:
                if attempt < retries:
                    logger.warning(f"{path}: {e!r}, retrying")
                    continue
                raise MLApiError(f"ML API not reachable: {e!r}") from e
            if r.status_code >= 500 and attempt < retries:
                logger.warning(f"{path}: HTTP {r.status_code}, retrying")
                continue
            return r
        return r

    def recommend(self, **filters) -> Optional[dict]:
        """
        Similar properties. filters: city, location, bed, furnish, builder, station,
        min_price, max_price (Cr), mode, k, input_id, random_state.
        Returns None when no property matches.
        """
        body = {k: v for k, v in filters.items() if v is not None}
        r = self._post("/recommend", body)
        if r.status_code == 404:
            return None
        if r.status_code != 200:
            raise MLApiError(f"/recommend returned {r.status_code}: {r.text[:300]}")
        return r.json()

    def flats(self, ids: list[str]) -> dict:
        """Listings by id (max 20), in the order asked: {"flats": [...], "missing": [ids]}."""
        r = self._post("/flats", {"ids": ids})
        if r.status_code != 200:
            raise MLApiError(f"/flats returned {r.status_code}: {r.text[:300]}")
        return r.json()

    def estimate(self, city: str, location: str, bed: int, area: float, **details) -> dict:
        """
        Price estimate (Cr) with likely range and Rs per sqft vs the location.
        details: furnish, status, bath, balcony, parking, flat_on_floor, total_floor.
        Raises UnknownLocation (with suggestions) when the location is not in the data.
        """
        body = {"city": city, "location": location, "bed": bed, "area": area,
                **{k: v for k, v in details.items() if v is not None}}
        r = self._post("/estimate", body)
        if r.status_code == 404:
            detail = r.json().get("detail", {})
            raise UnknownLocation(detail.get("message", "Unknown location"), detail.get("suggestions", []))
        if r.status_code != 200:
            raise MLApiError(f"/estimate returned {r.status_code}: {r.text[:300]}")
        return r.json()


_client: Optional[MLApiClient] = None


def get_ml_client() -> MLApiClient:
    """One shared client (keeps the HTTP connection open between requests)."""
    global _client
    if _client is None:
        _client = MLApiClient()
    return _client
