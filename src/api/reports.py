# ===============================
# src/api/reports.py
# ===============================
#
# GET /threads/{id}/report?kind=analysis|comparison   (login required)
#   -> PDF download of the latest analysis / comparison in that chat,
#      with the assistant's answer as the summary.
#
# Built on demand from the saved chat, so nothing extra is stored.
# 404: not your chat, or the chat has no analysis / comparison yet.
# ===============================

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from src.api.threads import _own_thread
from src.db import get_db
from src.graph.history import to_history
from src.reports.pdf import analysis_pdf, comparison_pdf
from src.security import get_current_user
from src.tables import User

router = APIRouter(tags=["reports"])

BUILDERS = {"analysis": analysis_pdf, "comparison": comparison_pdf}


@router.get("/threads/{thread_id}/report")
def report(thread_id: str, request: Request, kind: Literal["analysis", "comparison"],
           user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Download a PDF of the latest analysis or comparison in one of the user's chats.
    means kind='analysis' or 'comparison'; 404 if the chat is not the user's or has none yet; the PDF includes the assistant's answer text.
    """
    thread = _own_thread(thread_id, user, db)
    state = request.app.state.graph.get_state({"configurable": {"thread_id": thread.id}})
    answers = [m for m in to_history(state.values.get("messages", [])) if m.get(kind)]
    if not answers:
        raise HTTPException(status_code=404, detail=f"This chat has no {kind} yet. Ask the assistant for one first.")

    latest = answers[-1]
    pdf = BUILDERS[kind](latest[kind], latest["text"])
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="estatemind-{kind}-{thread.id[:8]}.pdf"'},
    )
