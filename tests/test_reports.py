# ===============================
# tests/test_reports.py
# ===============================
# PDF reports: the layouts (src/reports/pdf.py) and the download endpoint.
# PDFs are read back with pypdf to check the right numbers are inside.
# ===============================

import io

from langchain_core.messages import AIMessage
from pypdf import PdfReader

from src.analysis import analyze, compare
from src.reports.pdf import analysis_pdf, clean, comparison_pdf, summary_paragraphs
from tests.conftest import ESTIMATE, FLAT, login, tool_call


def pdf_text(data: bytes) -> str:
    """Text of all pages of a PDF (bytes)."""
    return " ".join(page.extract_text() for page in PdfReader(io.BytesIO(data)).pages)


# =============================
# LAYOUTS
# =============================
def test_analysis_pdf_content():
    """Test that the analysis PDF shows the title, project name, verdict, prices, % vs estimate, rent, the answer text (markdown removed) and the disclaimer."""
    text = pdf_text(analysis_pdf(analyze({**FLAT, "price": 1.5}, ESTIMATE), "It looks **overpriced**."))
    for expected in ["Property analysis", "Tenx Habitat", "OVERPRICED", "1.50 Cr", "1.20 Cr",
                     "+25.0%", "Rs 23,500 - 38,100", "It looks overpriced.", "not a professional valuation"]:
        assert expected in text, expected


def test_comparison_pdf_content():
    """Test that the comparison PDF names the flats (no project name -> 'Flat 2') and the winners, plus the answer text."""
    flats = [analyze({**FLAT, "id": "a", "price": 1.0}, ESTIMATE),
             analyze({**FLAT, "id": "b", "project_name": None, "price": 1.3, "area": 900}, ESTIMATE)]
    text = pdf_text(comparison_pdf(compare(flats), "Pick the first."))
    for expected in ["Property comparison", "Tenx Habitat", "Flat 2", "Lowest price: Tenx Habitat",
                     "Biggest area: Flat 2", "Pick the first."]:
        assert expected in text, expected


def test_analysis_without_estimate_still_renders():
    """Test that an analysis without an estimate still renders, with verdict UNKNOWN."""
    text = pdf_text(analysis_pdf(analyze(FLAT, None)))
    assert "UNKNOWN" in text and "Estimated price" in text


def test_text_is_cleaned_for_pdf_fonts():
    """
    Test that text is made safe for the PDF font.
    means '₹' -> 'Rs', non-breaking hyphen -> '-', '<' -> '&lt;'; markdown headings and bullets become plain text, tables are dropped.
    """
    assert clean("₹1.2 Cr ‑ <b>") == "Rs 1.2 Cr - &lt;b&gt;"
    paragraphs = summary_paragraphs("## Title\n| a | b |\n|---|---|\n- **point**\n\n")
    assert [p.text for p in paragraphs] == ["Title", "- point"]  # markdown table dropped


# =============================
# ENDPOINT
# =============================
SEARCH = tool_call("search_properties", {"city": "thane"}, "call_s")


def chat(client, headers, message, thread_id=None):
    """POST /chat with this message (and thread); returns the reply JSON."""
    body = {"message": message, **({"thread_id": thread_id} if thread_id else {})}
    return client.post("/chat", headers=headers, json=body).json()


def test_download_analysis_and_comparison(make_client, fake_ml):
    """Test GET /threads/{id}/report for kind=analysis and kind=comparison: a PDF download with the right content."""
    client = make_client([
        SEARCH, tool_call("analyze_property", {"property_id": "cardid2"}), AIMessage("Flat 2 is fair."),
        tool_call("compare_properties", {"property_ids": ["cardid1", "cardid3"]}), AIMessage("Take cardid3."),
    ])
    h = login(client)
    tid = chat(client, h, "flats in thane, is the 2nd good?")["thread_id"]
    chat(client, h, "compare 1 and 3", tid)

    r = client.get(f"/threads/{tid}/report?kind=analysis", headers=h)
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    assert "attachment" in r.headers["content-disposition"]
    text = pdf_text(r.content)
    assert "FAIR" in text and "1.30 Cr" in text and "Flat 2 is fair." in text

    text = pdf_text(client.get(f"/threads/{tid}/report?kind=comparison", headers=h).content)
    assert "Property comparison" in text and "Take cardid3." in text


def test_latest_analysis_is_used(make_client, fake_ml):
    """Test that the report uses the chat's latest analysis, not an earlier one."""
    client = make_client([
        SEARCH, tool_call("analyze_property", {"property_id": "cardid1"}), AIMessage("first analysis"),
        tool_call("analyze_property", {"property_id": "cardid3"}), AIMessage("second analysis"),
    ])
    h = login(client)
    tid = chat(client, h, "analyze the first")["thread_id"]
    chat(client, h, "now the third", tid)
    text = pdf_text(client.get(f"/threads/{tid}/report?kind=analysis", headers=h).content)
    assert "second analysis" in text and "first analysis" not in text


def test_no_analysis_yet_is_404(make_client, fake_ml):
    """Test that asking for an analysis report before any analysis gives 404."""
    client = make_client([SEARCH, AIMessage("found")])
    h = login(client)
    tid = chat(client, h, "flats in thane")["thread_id"]
    r = client.get(f"/threads/{tid}/report?kind=analysis", headers=h)
    assert r.status_code == 404 and "no analysis yet" in r.json()["detail"]


def test_report_is_private(make_client, fake_ml):
    """Test that another user gets 404, and no login gets 401, for someone's report."""
    client = make_client([SEARCH, tool_call("analyze_property", {"property_id": "cardid1"}), AIMessage("fair")])
    tid = chat(client, login(client), "analyze")["thread_id"]
    ravi = login(client, "ravi@example.com")
    assert client.get(f"/threads/{tid}/report?kind=analysis", headers=ravi).status_code == 404
    assert client.get(f"/threads/{tid}/report?kind=analysis").status_code == 401


def test_bad_kind_is_422(make_client, fake_ml):
    """Test that a kind other than analysis / comparison gives 422."""
    client = make_client([AIMessage("hi")])
    h = login(client)
    tid = chat(client, h, "hi")["thread_id"]
    assert client.get(f"/threads/{tid}/report?kind=poem", headers=h).status_code == 422


def test_same_project_twice_is_told_apart():
    """Test that two flats of the same project are told apart by area in the comparison PDF ('Tenx Habitat (780 sqft)')."""
    flats = [analyze({**FLAT, "id": "a", "area": 780}, ESTIMATE), analyze({**FLAT, "id": "b", "area": 732}, ESTIMATE)]
    text = pdf_text(comparison_pdf(compare(flats)))
    assert "Tenx Habitat (780 sqft)" in text and "Biggest area: Tenx Habitat (780 sqft)" in text
