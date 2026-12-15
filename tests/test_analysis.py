# ===============================
# tests/test_analysis.py
# ===============================
# The plain number crunching in src/analysis.py: estimate input, rent, verdicts,
# yield and comparison winners.
# ===============================

import pytest

from src.analysis import analyze, compare, estimate_input, rent_range
from tests.conftest import ESTIMATE, FLAT


def test_estimate_input_from_card():
    assert estimate_input(FLAT) == {"city": "thane", "location": "pokhran road", "bed": 2, "area": 635.0,
                                    "furnish": "unfurnished", "status": "ready to move"}


@pytest.mark.parametrize("change", [{"area": None}, {"area": 50}, {"bed": float("nan")}, {"location": None}])
def test_estimate_input_needs_key_details(change):
    assert estimate_input({**FLAT, **change}) is None


def test_estimate_input_drops_unknown_status():
    assert estimate_input({**FLAT, "status": "ongoing", "furnish": None})["status"] is None


def test_rent_range():
    assert rent_range(FLAT) == (23500.0, 38100.0)  # 37 x 635, 60 x 635, rounded to 100
    assert rent_range({**FLAT, "rent_min": float("nan")}) is None
    assert rent_range({**FLAT, "rent_max": 0}) is None


@pytest.mark.parametrize("price, verdict", [(1.5, "overpriced"), (0.9, "underpriced"), (1.3, "fair"), (1.4, "fair")])
def test_verdict(price, verdict):
    assert analyze({**FLAT, "price": price}, ESTIMATE)["verdict"] == verdict  # estimate range 1.0-1.4


def test_analysis_numbers():
    a = analyze({**FLAT, "price": 1.5}, ESTIMATE)
    assert a["vs_estimate_pct"] == 25.0  # 1.5 / 1.2 - 1
    assert (a["rent_min"], a["rent_max"]) == (23500.0, 38100.0)
    assert a["gross_yield_pct"] == pytest.approx((23500 + 38100) / 2 * 12 / 1.5e7 * 100, abs=0.01)


def test_analysis_without_estimate():
    a = analyze(FLAT, None)
    assert a["verdict"] == "unknown" and a["estimate"] is None
    assert a["gross_yield_pct"] is not None  # rent still works


def test_compare_winners():
    flats = [
        analyze({**FLAT, "id": "a", "price": 1.0, "area": 600, "costpersqft": 16000}, ESTIMATE),
        analyze({**FLAT, "id": "b", "price": 1.5, "area": 900, "costpersqft": 16000}, ESTIMATE),
    ]
    result = compare(flats)
    assert result["winners"]["lowest_price"] == "a"
    assert result["winners"]["biggest_area"] == "b"
    assert result["winners"]["best_value_vs_estimate"] == "a"
    assert "lowest_price_per_sqft" not in result["winners"]  # a tie has no winner
    assert len(result["flats"]) == 2
