# ===============================
# src/graph/tools.py
# ===============================
#
# Tools the LLM can call. Each tool returns two things:
#   content  -> short text the LLM reads (keeps tokens low)
#   artifact -> full result the website shows (cards, estimate, analysis, comparison)
#
#   search_properties   -> POST /recommend
#   estimate_price      -> POST /estimate (a flat the user describes)
#   analyze_property    -> one found or saved flat: asking price vs estimate, rent, yield
#   compare_properties  -> 2-4 found or saved flats side by side, winner per feature
#   list_saved_properties -> the user's saved flats (so they can be analyzed / compared)
#   show_flats          -> flats by id, e.g. the ones picked on the market insights page (POST /flats)
#
# analyze / compare look flats up by id among the flats found earlier in this
# chat (InjectedState gives the tool the conversation) and the user's saved
# flats (POST /chat puts them in the run config: configurable.saved_flats).
# The LLM sees neither argument. Ids not found there are fetched from POST /flats,
# so a flat the user picked on a chart can be analyzed in a new chat.
# ===============================

import json
from typing import Annotated, Literal, Optional

from langchain_core.messages import ToolMessage
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool
from langgraph.prebuilt import InjectedState

from src.analysis import analyze, compare, estimate_input
from src.clients.ml_api import MLApiError, UnknownLocation, get_ml_client

City = Literal["mumbai", "thane", "navi mumbai", "palghar"]
Furnish = Literal["unfurnished", "semi-furnished", "furnished"]
Sort = Literal["price_low", "price_high", "price_per_sqft_low", "area_large"]

# sort -> (field, largest first?)
SORTS = {"price_low": ("price", False), "price_high": ("price", True),
         "price_per_sqft_low": ("costpersqft", False), "area_large": ("area", True)}
SORT_POOL = 50  # with a sort, rank the 50 closest matches (the ML API's max), not just k

# Fields the LLM sees per flat (the website gets all fields via the artifact).
# "id" lets the LLM pass a flat to analyze_property / compare_properties.
LLM_FIELDS = ["id", "project_name", "location", "city", "bed", "area", "price", "costpersqft", "furnish", "status"]
UNAVAILABLE = "The property service is unavailable right now ({}). Tell the user to try again in a minute."


def _short(flat: dict, n: Optional[int] = None) -> dict:
    """The fields the LLM needs; n = the flat's card number on the website (#n)."""
    return {**({"n": n} if n else {}), **{k: flat.get(k) for k in LLM_FIELDS}}


def _num(flat: dict, field: str) -> Optional[float]:
    """flat[field] if it is a positive number, else None."""
    v = flat.get(field)
    return float(v) if isinstance(v, (int, float)) and v > 0 else None


def sort_flats(flats: list[dict], sort: str) -> list[dict]:
    """Sort by price / Rs per sqft / area; flats without that number go last."""
    field, largest_first = SORTS[sort]
    known = [f for f in flats if _num(f, field) is not None]
    unknown = [f for f in flats if _num(f, field) is None]
    return sorted(known, key=lambda f: _num(f, field), reverse=largest_first) + unknown


def highlights(flats: list[dict]) -> dict:
    """Cheapest, most expensive, lowest Rs per sqft and largest among these flats, worked
    out in code so the LLM never has to find a minimum or maximum itself (it gets it wrong)."""
    picks = {"cheapest": ("price", min), "most_expensive": ("price", max),
             "lowest_price_per_sqft": ("costpersqft", min), "largest": ("area", max)}
    out = {}
    for name, (field, pick) in picks.items():
        numbered = [(n, f) for n, f in enumerate(flats, 1) if _num(f, field) is not None]
        if numbered:
            n, f = pick(numbered, key=lambda nf: _num(nf[1], field))
            out[name] = {"n": n, "id": f.get("id"), field: f.get(field)}
    return out


@tool(response_format="content_and_artifact")
def search_properties(
    city: Optional[City] = None,
    location: Optional[str] = None,
    bed: Optional[int] = None,
    furnish: Optional[Furnish] = None,
    builder: Optional[str] = None,
    station: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    sort: Optional[Sort] = None,
    k: int = 10,
):
    """Find flats for sale that match the filters, most similar first (or in `sort` order).

    Args:
        city: City name.
        location: Locality or part of it, e.g. "ghodbunder road", "kharghar".
        bed: Number of bedrooms (BHK).
        furnish: Furnishing status.
        builder: Builder name or part of it, e.g. "lodha".
        station: Nearest railway station or part of it, e.g. "thane".
        min_price: Minimum price in crore (Cr). 50 lakh = 0.5.
        max_price: Maximum price in crore (Cr).
        sort: Order for "cheapest", "most expensive", "best value" (lowest Rs per sqft) or
            "biggest" searches: price_low, price_high, price_per_sqft_low, area_large.
        k: How many flats to return (1-20).
    """
    k = max(1, min(k, 20))
    filters = dict(city=city, location=location, bed=bed, furnish=furnish, builder=builder,
                   station=station, min_price=min_price, max_price=max_price)
    try:
        result = get_ml_client().recommend(**filters, k=SORT_POOL if sort else k)
    except MLApiError as e:
        return UNAVAILABLE.format(e), None

    if result is None:
        return "No flats match these filters.", None

    flats = [result["input"], *result["similar"]]
    flats = (sort_flats(flats, sort) if sort else flats)[:k]
    summary = {
        "matches": result["matches"],
        "shown": len(flats),
        "sorted_by": sort or "similarity",
        "highlights": highlights(flats),
        "flats": [_short(f, n) for n, f in enumerate(flats, 1)],
    }
    shown_filters = {key: v for key, v in {**filters, "sort": sort, "k": k}.items() if v is not None}
    return json.dumps(summary, default=str), {"filters": shown_filters, "properties": flats}


# =====================================================
# ESTIMATE / ANALYZE / COMPARE
# =====================================================
@tool(response_format="content_and_artifact")
def estimate_price(
    city: City,
    location: str,
    bed: int,
    area: float,
    furnish: Optional[Furnish] = None,
    status: Optional[Literal["ready to move", "under construction"]] = None,
    bath: Optional[int] = None,
    flat_on_floor: Optional[int] = None,
    total_floor: Optional[int] = None,
):
    """Estimate the fair price of a flat the user describes (not one from the search results).

    Args:
        city: City name.
        location: Locality, e.g. "kharghar", "ghodbunder road".
        bed: Number of bedrooms (BHK).
        area: Carpet area in sqft (150-12000).
        furnish: Furnishing status, if the user said it.
        status: Construction status, if the user said it.
        bath: Number of bathrooms, if the user said it.
        flat_on_floor: Floor of the flat (0 = ground), if the user said it.
        total_floor: Floors in the building, if the user said it.
    """
    details = dict(furnish=furnish, status=status, bath=bath, flat_on_floor=flat_on_floor, total_floor=total_floor)
    try:
        est = get_ml_client().estimate(city, location, bed, area, **details)
    except UnknownLocation as e:
        hint = f" Close matches: {', '.join(e.suggestions)}." if e.suggestions else ""
        return f"No price data for '{location}' in {city}.{hint} Ask the user which one they mean.", None
    except MLApiError as e:
        return UNAVAILABLE.format(e), None
    return json.dumps(est), {"estimate": est}


def saved_flats(config: Optional[RunnableConfig]) -> dict:
    """The user's saved flats by id (given by POST /chat), or {}."""
    return dict(((config or {}).get("configurable") or {}).get("saved_flats") or {})


def flats_in_chat(state: dict, config: Optional[RunnableConfig] = None) -> dict:
    """Flats the user can point at, by id: saved ones + all found by searches in this chat."""
    found = saved_flats(config)
    for m in state.get("messages", []):
        if isinstance(m, ToolMessage) and m.artifact and "properties" in m.artifact:
            found.update({f["id"]: f for f in m.artifact["properties"]})
    return found


def find_flats(ids: list[str], state: dict, config: Optional[RunnableConfig] = None) -> dict:
    """Flats by id: from this chat / saved flats first, the rest from the ML API (POST /flats)."""
    found = flats_in_chat(state, config)
    known = {i: found[i] for i in ids if i in found}
    rest = [i for i in ids if i not in known]
    if rest:
        known.update({f["id"]: f for f in get_ml_client().flats(rest)["flats"]})
    return known


def _analyze(flat: dict) -> dict:
    """Analysis of one flat: price estimate from the ML API (None if key details are missing or the location is unknown) + analyze()."""
    fields = estimate_input(flat)
    try:
        est = get_ml_client().estimate(**fields) if fields else None
    except UnknownLocation:
        est = None
    return analyze(flat, est)


@tool(response_format="content_and_artifact")
def analyze_property(property_id: str, state: Annotated[dict, InjectedState], config: RunnableConfig):
    """Analyze one flat from the search results or the user's saved flats: is the asking
    price fair compared with the model's estimate, expected monthly rent, and gross rental yield.

    Args:
        property_id: The "id" of a flat from earlier search results in this chat or from saved flats.
    """
    try:
        flat = find_flats([property_id], state, config).get(property_id)
    except MLApiError as e:
        return UNAVAILABLE.format(e), None
    if flat is None:
        return (f"No flat with id {property_id} in this chat or in saved flats. "
                "Search first, then use an id from the results."), None
    try:
        result = _analyze(flat)
    except MLApiError as e:
        return UNAVAILABLE.format(e), None
    return json.dumps(result), {"analysis": result}


@tool(response_format="content_and_artifact")
def compare_properties(property_ids: list[str], state: Annotated[dict, InjectedState], config: RunnableConfig):
    """Compare 2 to 4 flats (from the search results and/or saved flats) side by side: price,
    area, price per sqft, asking price vs estimate, rent and yield, and which flat wins each point.

    Args:
        property_ids: 2 to 4 "id" values of flats from earlier search results in this chat or saved flats.
    """
    ids = list(dict.fromkeys(property_ids))
    if not 2 <= len(ids) <= 4:
        return "Pick 2 to 4 different flats to compare.", None
    try:
        found = find_flats(ids, state, config)
    except MLApiError as e:
        return UNAVAILABLE.format(e), None
    missing = [i for i in ids if i not in found]
    if missing:
        return f"No flats with these ids: {', '.join(missing)}.", None
    try:
        result = compare([_analyze(found[i]) for i in ids])
    except MLApiError as e:
        return UNAVAILABLE.format(e), None
    return json.dumps(result), {"comparison": result}


@tool(response_format="content_and_artifact")
def list_saved_properties(config: RunnableConfig):
    """List the flats the user saved (with their ids), e.g. for "compare my saved flats"
    or "what did I save?"."""
    flats = list(saved_flats(config).values())
    if not flats:
        return "The user has no saved flats yet. They can save flats from the search results.", None
    summary = {"saved": len(flats), "highlights": highlights(flats),
               "flats": [_short(f, n) for n, f in enumerate(flats, 1)]}
    return json.dumps(summary, default=str), {"filters": {"saved": True}, "properties": flats}


@tool(response_format="content_and_artifact")
def show_flats(property_ids: list[str]):
    """Show specific flats by id, in the order given. Use it when the user's message lists flat
    ids, e.g. the cheapest, typical and premium flats they picked on the market insights page.

    Args:
        property_ids: 1 to 20 flat ids, e.g. ["cardid123", "cardid456"].
    """
    ids = list(dict.fromkeys(property_ids))[:20]
    if not ids:
        return "Give at least one flat id.", None
    try:
        result = get_ml_client().flats(ids)
    except MLApiError as e:
        return UNAVAILABLE.format(e), None
    flats = result["flats"]
    if not flats:
        return "None of these flats are listed any more.", None
    summary = {"shown": len(flats), "missing": result["missing"], "highlights": highlights(flats),
               "flats": [_short(f, n) for n, f in enumerate(flats, 1)]}
    return json.dumps(summary, default=str), {"filters": {"ids": ids}, "properties": flats}


TOOLS = [search_properties, estimate_price, analyze_property, compare_properties, list_saved_properties, show_flats]
