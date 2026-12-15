# ===============================
# src/graph/history.py
# ===============================
#
# Turns the agent's raw message list (user, AI, tool-call, tool-result messages)
# into what the website needs:
#   - search_results(messages): flats + filters found by tools in those messages
#   - to_history(messages):     [{role, text, properties, filters}] for showing a chat
# ===============================

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage


def search_results(messages: list) -> tuple[list, dict]:
    """Flats and filters of the latest search in these messages."""
    properties, filters = [], {}
    for m in messages:
        if isinstance(m, ToolMessage) and m.artifact:
            properties, filters = m.artifact["properties"], m.artifact["filters"]
    return properties, filters


def to_history(messages: list) -> list[dict]:
    """User messages and final AI answers, each answer with the flats found for it."""
    history, since_user = [], []
    for m in messages:
        if isinstance(m, HumanMessage):
            history.append({"role": "user", "text": m.text, "properties": [], "filters": {}})
            since_user = []
            continue
        since_user.append(m)
        if isinstance(m, AIMessage) and not m.tool_calls and m.text:
            properties, filters = search_results(since_user)
            history.append({"role": "assistant", "text": m.text, "properties": properties, "filters": filters})
    return history
