# ===============================
# src/api/chat.py
# ===============================
#
# POST /chat  {message, thread_id?, title?}     (login required)
#   -> {thread_id, answer, properties, filters, estimate, analysis, comparison}
#
# No thread_id: starts a new chat (title = `title` if given, e.g. "Market insights", else the first message).
# Too many messages in a short time -> 429 with Retry-After (CHAT_LIMIT per CHAT_LIMIT_WINDOW_S).
# With thread_id: continues that chat; 404 if it is not the user's own.
# The extra fields are what the tools found in this turn (property cards,
# price estimate, one-flat analysis, comparison table); null/empty when unused.
# The user's saved flats go to the agent in the run config, so it can analyze /
# compare them in any chat (they are not stored in the chat's memory).
# ===============================

import math
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from langchain_core.messages import HumanMessage
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.db import get_db
from src.graph.history import turn_results
from src.tables import SavedProperty, Thread, User, now
from src.security import get_current_user

router = APIRouter(tags=["chat"])


class ChatRequest(BaseModel):
    """Body of POST /chat: the message, the chat to continue (thread_id) and an optional title for a new chat."""
    message: str = Field(min_length=1, max_length=2000)
    thread_id: Optional[str] = None
    title: Optional[str] = Field(default=None, max_length=100)  # name for a new chat


class ChatResponse(BaseModel):
    """Reply of POST /chat: the answer plus what the tools found this turn (cards, filters, estimate, analysis, comparison)."""
    thread_id: str
    answer: str
    properties: list[dict] = []
    filters: dict = {}
    estimate: Optional[dict] = None
    analysis: Optional[dict] = None
    comparison: Optional[dict] = None


def _this_turn(messages: list) -> list:
    """Messages after the user's latest message."""
    last_human = max(i for i, m in enumerate(messages) if isinstance(m, HumanMessage))
    return messages[last_human + 1:]


@router.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest, request: Request,
         user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Send a message to the agent and return its answer.
    means 1. rate limit per user (429 with Retry-After), 2. continue the user's chat (404 if not theirs) or start a new one,
    3. run the agent with the user's saved flats in the config, 4. save the chat only if the LLM worked (502 if it failed),
    5. return the answer and what the tools found in this turn.
    """
    wait = request.app.state.chat_limiter.check(str(user.id))
    if wait:
        minutes = math.ceil(wait / 60)
        raise HTTPException(
            status_code=429,
            detail=f"You've sent a lot of messages. Please wait about {minutes} minute{'s' if minutes > 1 else ''} and try again.",
            headers={"Retry-After": str(wait)},
        )

    if req.thread_id:
        thread = db.get(Thread, req.thread_id)
        if thread is None or thread.user_id != user.id:
            raise HTTPException(status_code=404, detail="Chat not found")
        thread_id = thread.id
    else:
        thread, thread_id = None, str(uuid.uuid4())

    # newest first, like the saved page, so "#1" means the same flat in both places
    rows = db.scalars(select(SavedProperty).where(SavedProperty.user_id == user.id)
                      .order_by(SavedProperty.created_at.desc(), SavedProperty.id.desc()))
    saved = {s.property_id: s.data for s in rows}
    try:
        state = request.app.state.graph.invoke(
            {"messages": [HumanMessage(req.message)]},
            config={"configurable": {"thread_id": thread_id, "saved_flats": saved}},
        )
    except Exception as e:  # LLM provider down, bad key, rate limit ...
        raise HTTPException(status_code=502, detail=f"Assistant failed: {e}")

    # save the chat only after it worked, so failed first messages leave no empty chats
    if thread is None:
        title = (req.title or "").strip() or req.message.strip()[:100]
        thread = Thread(id=thread_id, user_id=user.id, title=title)
        db.add(thread)
    thread.updated_at = now()
    db.commit()

    return ChatResponse(thread_id=thread_id, answer=state["messages"][-1].text,
                        **turn_results(_this_turn(state["messages"])))
