# ===============================
# src/analysis.py
# ===============================
#
# Plain number crunching for the tools (no LLM here, so results are exact and
# easy to test). The LLM only explains these numbers in words.
#
#   estimate_input(flat) -> fields for POST /estimate from a property card
#   rent_range(flat)     -> monthly rent range (locality rent per sqft x area),
#                           same formula as the Streamlit compare tray
#   analyze(flat, est)   -> asking price vs estimate (fair / overpriced / underpriced),
#                           rent and gross rental yield
#   compare(analyses)    -> one row per flat + which flat wins each feature
# ===============================

from typing import Optional

VALID_STATUS = {"ready to move", "under construction"}
VALID_FURNISH = {"unfurnished", "semi-furnished", "furnished"}


def _num(value) -> Optional[float]:
    """Text or number -> positive float; None for missing, NaN, 0, negative or non-numbers (eg: '635' -> 635.0, 0 -> None)."""
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return v if v == v and v > 0 else None  # drops NaN, 0 and negatives


def estimate_input(flat: dict) -> Optional[dict]:
    """Fields for /estimate from a property card, or None if key details are missing."""
    bed, area = _num(flat.get("bed")), _num(flat.get("area"))
    if not (flat.get("city") and flat.get("location") and bed and area and 150 <= area <= 12000):
        return None
    return {
        "city": flat["city"],
        "location": flat["location"],
        "bed": int(bed),
        "area": area,
        "furnish": flat.get("furnish") if flat.get("furnish") in VALID_FURNISH else None,
        "status": flat.get("status") if flat.get("status") in VALID_STATUS else None,
    }


def rent_range(flat: dict) -> Optional[tuple[float, float]]:
    """Monthly rent range in rupees, or None when the locality has no rent data."""
    area, low, high = _num(flat.get("area")), _num(flat.get("rent_min")), _num(flat.get("rent_max"))
    if not (area and low and high):
        return None
    return round(low * area, -2), round(high * area, -2)


def analyze(flat: dict, est: Optional[dict]) -> dict:
    """Asking price vs model estimate, rent and yield for one flat. est may be None."""
    price = _num(flat.get("price"))
    result = {
        "id": flat.get("id"),
        "project_name": flat.get("project_name"),
        "location": flat.get("location"),
        "city": flat.get("city"),
        "bed": flat.get("bed"),
        "area": flat.get("area"),
        "price": price,
        "price_per_sqft": flat.get("costpersqft"),
        "status": flat.get("status"),
        "furnish": flat.get("furnish"),
        "estimate": None, "estimate_low": None, "estimate_high": None,
        "vs_estimate_pct": None, "verdict": "unknown",
        "local_price_per_sqft": None,
        "rent_min": None, "rent_max": None, "gross_yield_pct": None,
    }

    if est and price:
        result.update(
            estimate=est["price"], estimate_low=est["low"], estimate_high=est["high"],
            vs_estimate_pct=round((price / est["price"] - 1) * 100, 1),
            local_price_per_sqft=est["local_price_per_sqft"],
            verdict="overpriced" if price > est["high"] else "underpriced" if price < est["low"] else "fair",
        )

    rent = rent_range(flat)
    if rent:
        result.update(rent_min=rent[0], rent_max=rent[1])
        if price:
            yearly_rent = (rent[0] + rent[1]) / 2 * 12
            result["gross_yield_pct"] = round(yearly_rent / (price * 1e7) * 100, 2)
    return result


# feature -> (field, "min" or "max") ; the flat with the best value wins
WIN_RULES = {
    "lowest_price": ("price", "min"),
    "biggest_area": ("area", "max"),
    "lowest_price_per_sqft": ("price_per_sqft", "min"),
    "best_value_vs_estimate": ("vs_estimate_pct", "min"),
    "highest_rental_yield": ("gross_yield_pct", "max"),
}


def compare(analyses: list[dict]) -> dict:
    """Winners per feature (ties and missing values are skipped)."""
    winners = {}
    for feature, (field, how) in WIN_RULES.items():
        values = [(a[field], a["id"]) for a in analyses if isinstance(a.get(field), (int, float))]
        if len(values) < 2:
            continue
        best = (min if how == "min" else max)(v for v, _ in values)
        ids = [i for v, i in values if v == best]
        if len(ids) == 1:
            winners[feature] = ids[0]
    return {"flats": analyses, "winners": winners}
