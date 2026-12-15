# ===============================
# src/graph/tools.py
# ===============================
#
# Tools the LLM can call. Each tool returns two things:
#   content  -> short text the LLM reads (keeps tokens low)
#   artifact -> full result the website shows as property cards
# ===============================

from typing import Literal, Optional

from langchain_core.tools import tool

from src.clients.ml_api import MLApiError, get_ml_client

# Fields the LLM sees per flat (the website gets all fields via the artifact)
LLM_FIELDS = ["project_name", "location", "city", "bed", "area", "price", "costpersqft", "furnish", "status"]


def _short(flat: dict) -> dict:
    return {k: flat.get(k) for k in LLM_FIELDS}


@tool(response_format="content_and_artifact")
def search_properties(
    city: Optional[Literal["mumbai", "thane", "navi mumbai", "palghar"]] = None,
    location: Optional[str] = None,
    bed: Optional[int] = None,
    furnish: Optional[Literal["unfurnished", "semi-furnished", "furnished"]] = None,
    builder: Optional[str] = None,
    station: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    k: int = 10,
):
    """Find flats for sale that match the filters, most similar first.

    Args:
        city: City name.
        location: Locality or part of it, e.g. "ghodbunder road", "kharghar".
        bed: Number of bedrooms (BHK).
        furnish: Furnishing status.
        builder: Builder name or part of it, e.g. "lodha".
        station: Nearest railway station or part of it, e.g. "thane".
        min_price: Minimum price in crore (Cr). 50 lakh = 0.5.
        max_price: Maximum price in crore (Cr).
        k: How many flats to return (1-20).
    """
    filters = dict(city=city, location=location, bed=bed, furnish=furnish, builder=builder,
                   station=station, min_price=min_price, max_price=max_price, k=max(1, min(k, 20)))
    try:
        result = get_ml_client().recommend(**filters)
    except MLApiError as e:
        return f"The property search service is unavailable right now ({e}).", None

    if result is None:
        return "No flats match these filters.", None

    flats = [result["input"], *result["similar"]][: filters["k"]]
    summary = {"matches": result["matches"], "shown": len(flats), "flats": [_short(f) for f in flats]}
    return str(summary), {"filters": {k: v for k, v in filters.items() if v is not None}, "properties": flats}


TOOLS = [search_properties]
