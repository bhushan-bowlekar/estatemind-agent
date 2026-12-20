# ===============================
# src/api/threads.py
# ===============================
#
# The user's chats (login required; other users' chats are 404):
#   GET    /threads        -> list, most recently used first
#   GET    /threads/{id}   -> messages to show (with property cards per answer)
#   PATCH  /threads/{id}   -> rename
#   DELETE /threads/{id}   -> delete the chat and its saved messages
# ===============================

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.db import get_db
from src.graph.history import to_history
from src.tables import Thread, User
from src.security import get_current_user

router = APIRouter(prefix="/threads", tags=["threads"])


class ThreadOut(BaseModel):
    """One chat in the list: id, title and when it was created / last used."""
    id: str
    title: str
    created_at: datetime
    updated_at: datetime


class ThreadDetail(ThreadOut):
    """One chat with all its messages (text plus the cards / results of each answer)."""
    messages: list[dict]


class RenameRequest(BaseModel):
    """Body of PATCH /threads/{id}: the new title (1-100 characters)."""
    title: str = Field(min_length=1, max_length=100)


def _own_thread(thread_id: str, user: User, db: Session) -> Thread:
    """The chat if it belongs to the user; 404 'Chat not found' otherwise (also for other users' chats)."""
    thread = db.get(Thread, thread_id)
    if thread is None or thread.user_id != user.id:
        raise HTTPException(status_code=404, detail="Chat not found")
    return thread


def _out(t: Thread) -> dict:
    """Thread row -> API reply dict."""
    return {"id": t.id, "title": t.title, "created_at": t.created_at, "updated_at": t.updated_at}


@router.get("", response_model=list[ThreadOut])
def list_threads(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The user's chats, most recently used first."""
    rows = db.scalars(select(Thread).where(Thread.user_id == user.id).order_by(Thread.updated_at.desc()))
    return [_out(t) for t in rows]


@router.get("/{thread_id}", response_model=ThreadDetail)
def get_thread(thread_id: str, request: Request,
               user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Open one of the user's chats: its details and messages (from the agent's memory)."""
    thread = _own_thread(thread_id, user, db)
    state = request.app.state.graph.get_state({"configurable": {"thread_id": thread.id}})
    return {**_out(thread), "messages": to_history(state.values.get("messages", []))}


@router.patch("/{thread_id}", response_model=ThreadOut)
def rename_thread(thread_id: str, req: RenameRequest,
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Rename one of the user's chats."""
    thread = _own_thread(thread_id, user, db)
    thread.title = req.title.strip()
    db.commit()
    return _out(thread)


@router.delete("/{thread_id}", status_code=204)
def delete_thread(thread_id: str, request: Request,
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Delete one of the user's chats and its messages in the agent's memory."""
    thread = _own_thread(thread_id, user, db)
    request.app.state.graph.checkpointer.delete_thread(thread.id)
    db.delete(thread)
    db.commit()
    return Response(status_code=204)
