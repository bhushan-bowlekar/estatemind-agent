# ===============================
# src/api/chat.py
# ===============================
#
# POST /chat  {message, thread_id?}
#   -> {thread_id, answer, properties, filters}
#
# A new thread_id is created when none is sent; send it back to continue
# the same conversation. "properties" are the flats the tools found in this
# turn (for property cards on the website).
# ===============================

import uuid
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from langchain_core.messages import HumanMessage, ToolMessage
from pydantic import BaseModel, Field

router = APIRouter()


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    thread_id: Optional[str] = None


class ChatResponse(BaseModel):
    thread_id: str
    answer: str
    properties: list[dict] = []
    filters: dict = {}


def _this_turn(messages: list) -> list:
    """Messages after the user's latest message."""
    last_human = max(i for i, m in enumerate(messages) if isinstance(m, HumanMessage))
    return messages[last_human + 1:]


@router.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest, request: Request):
    graph = request.app.state.graph
    thread_id = req.thread_id or str(uuid.uuid4())
    try:
        state = graph.invoke(
            {"messages": [HumanMessage(req.message)]},
            config={"configurable": {"thread_id": thread_id}},
        )
    except Exception as e:  # LLM provider down, bad key, rate limit ...
        raise HTTPException(status_code=502, detail=f"Assistant failed: {e}")

    turn = _this_turn(state["messages"])
    properties, filters = [], {}
    for m in turn:
        if isinstance(m, ToolMessage) and m.artifact:
            properties, filters = m.artifact["properties"], m.artifact["filters"]  # latest search wins

    return ChatResponse(thread_id=thread_id, answer=state["messages"][-1].text, properties=properties, filters=filters)
