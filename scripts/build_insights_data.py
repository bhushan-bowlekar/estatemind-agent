# ===============================
# scripts/build_insights_data.py
# ===============================
#
# Builds frontend/public/insights/flats.json for the Market insights page.
# The page draws every chart in the browser from this one file (no API calls),
# so the charts cost Render nothing and can filter each other instantly.
#
# Input: the ML repo's cleaned recommender data (11.8k flats), e.g.
#   python scripts/build_insights_data.py ../rebuild_estatemind_copilot/data/cleaned/final_cleaned_rec_data.csv
#
# Output (compact on purpose, ~650 KB, ~150 KB gzipped):
#   stations: [[name, lat, lng]]   approximate station coordinates (for the map only)
#   lines:    {western|central|harbour: [station names in order]}
#   areas, projects: name lists; flats refer to them by index
#   flats:    [id without "cardid", city 0-3, bhk (5 = 5+), price Cr, area sqft, Rs/sqft,
#              station index or -1, side 0 / 1 East / 2 West, area index,
#              under construction 0/1, rent Rs/sqft/month or null, project index]
# ===============================

import csv
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "frontend" / "public" / "insights" / "flats.json"

# Approximate station coordinates (only used to place circles on the map).
STATIONS = {
    "andheri": (19.1197, 72.8464), "bandra": (19.0544, 72.8406), "bhandup": (19.1440, 72.9380),
    "bhayandar": (19.3117, 72.8521), "borivali": (19.2290, 72.8573), "byculla": (18.9793, 72.8328),
    "chembur": (19.0622, 72.9010), "dadar": (19.0186, 72.8434), "dahisar": (19.2502, 72.8595),
    "diva": (19.1890, 73.0430), "ghatkopar": (19.0860, 72.9081), "goregaon": (19.1647, 72.8492),
    "grant road": (18.9636, 72.8160), "jogeshwari": (19.1360, 72.8487), "juinagar": (19.0546, 73.0181),
    "kalwa": (19.1970, 72.9990), "kandivali": (19.2047, 72.8519), "kanjurmarg": (19.1296, 72.9284),
    "khar": (19.0690, 72.8400), "kharghar": (19.0263, 73.0596), "kurla": (19.0656, 72.8794),
    "lower parel": (18.9955, 72.8306), "mahalakshmi": (18.9827, 72.8240), "mahim": (19.0411, 72.8466),
    "malad": (19.1872, 72.8484), "matunga": (19.0275, 72.8501), "mira road": (19.2810, 72.8561),
    "mulund": (19.1717, 72.9563), "mumbra": (19.1760, 73.0220), "nahur": (19.1544, 72.9462),
    "naigaon": (19.3517, 72.8467), "nerul": (19.0333, 73.0177), "panvel": (18.9894, 73.1214),
    "parel": (19.0088, 72.8376), "prabhadevi": (19.0166, 72.8296), "sanpada": (19.0629, 73.0102),
    "santacruz": (19.0813, 72.8412), "seawoods": (19.0217, 73.0189), "sion": (19.0473, 72.8636),
    "thane": (19.1863, 72.9756), "vasai": (19.3820, 72.8320), "vashi": (19.0633, 72.9988),
    "vikhroli": (19.1110, 72.9280), "vile parle": (19.0997, 72.8436), "virar": (19.4559, 72.8114),
}
LINES = {
    "western": ["grant road", "mahalakshmi", "lower parel", "prabhadevi", "dadar", "mahim", "bandra", "khar",
                "santacruz", "vile parle", "andheri", "jogeshwari", "goregaon", "malad", "kandivali", "borivali",
                "dahisar", "mira road", "bhayandar", "naigaon", "vasai", "virar"],
    "central": ["byculla", "parel", "dadar", "matunga", "sion", "kurla", "ghatkopar", "vikhroli", "kanjurmarg",
                "bhandup", "nahur", "mulund", "thane", "kalwa", "mumbra", "diva"],
    "harbour": ["chembur", "vashi", "sanpada", "juinagar", "nerul", "seawoods", "kharghar", "panvel"],
}
# locality (without east/west) -> station, where the names differ
ALIASES = {"mira road area": "mira road", "thane west": "thane", "thakur village, kandivali": "kandivali",
           "lokhandwala township kandivali": "kandivali", "new panvel": "panvel"}
CITIES = {"mumbai": 0, "thane": 1, "navi mumbai": 2, "palghar": 3}


def num(v: str):
    """CSV text -> float, or None if empty / not a number."""
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def station(base: str, hub: str) -> int:
    """The locality itself if it is a station, else the nearest station in the data, else -1."""
    names = list(STATIONS)
    base = ALIASES.get(base, base)
    return names.index(base) if base in STATIONS else names.index(hub) if hub in STATIONS else -1


def build(csv_path: str) -> dict:
    """
    Read the cleaned recommender CSV and return the compact data for frontend/public/insights/flats.json.
    means Drops repeated ids, unknown cities and impossible numbers (area outside 150-6000 sqft, Rs/sqft outside 1,500-150,000,
    no price or BHK), then turns each flat into one short list (see the file header); locations and projects are stored once
    and referred to by index. eg: 'thane west' -> area 'thane', side 2 (West).
    """
    rows, seen = [], set()
    with open(csv_path, encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            price, area, psf, bed = num(r["price"]), num(r["area"]), num(r["costpersqft"]), num(r["bed"])
            # drop listings with impossible numbers (they would distort medians and picks)
            if (r["id"] in seen or r["city"] not in CITIES or not price or price <= 0 or bed is None
                    or area is None or not 150 <= area <= 6000 or psf is None or not 1500 <= psf <= 150000):
                continue
            seen.add(r["id"])
            loc = (r["location"] or "").strip().lower()
            side = 1 if re.search(r"\beast\b", loc) else 2 if re.search(r"\bwest\b", loc) else 0
            base = re.sub(r"\s+", " ", re.sub(r"\b(east|west)\b", "", loc)).strip()
            hub = (r["transportation_hubs_clean"] or "").lower().replace(" railway station", "").strip()
            lo, hi = num(r["rent_min"]), num(r["rent_max"])
            rows.append(dict(id=r["id"].removeprefix("cardid"), city=CITIES[r["city"]], bed=int(min(bed, 5)),
                             price=round(price, 2), area=int(area), psf=int(psf), st=station(base, hub), side=side,
                             base=base, uc=0 if (r["status"] or "").startswith("ready") else 1,
                             rent=None if lo is None or hi is None else round((lo + hi) / 2, 1),
                             proj=(r["project_name"] or "").strip().lower()))

    areas = sorted({r["base"] for r in rows})
    projects = sorted({r["proj"] for r in rows})
    area_i = {a: i for i, a in enumerate(areas)}
    proj_i = {p: i for i, p in enumerate(projects)}
    flats = [[r["id"], r["city"], r["bed"], r["price"], r["area"], r["psf"], r["st"], r["side"], area_i[r["base"]],
              r["uc"], r["rent"], proj_i[r["proj"]]] for r in rows]
    return {"stations": [[n, *STATIONS[n]] for n in STATIONS], "lines": LINES, "areas": areas,
            "projects": projects, "flats": flats}


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python scripts/build_insights_data.py <final_cleaned_rec_data.csv>")
    data = build(sys.argv[1])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    with_station = sum(f[6] >= 0 for f in data["flats"])
    print(f"{len(data['flats'])} flats ({with_station} near a station) -> {OUT} ({OUT.stat().st_size // 1024} KB)")
