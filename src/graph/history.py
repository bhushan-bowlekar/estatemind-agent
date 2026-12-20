# ===============================
# src/graph/history.py
# ===============================
#
# Turns the agent's raw message list (user, AI, tool-call, tool-result messages)
# into what the website needs:
#   - turn_results(messages): latest result of each kind the tools produced in
#     those messages -> properties + filters (search), estimate, analysis, comparison
#   - to_history(messages):   [{role, text, ...results}] for showing a chat
# ===============================

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

RESULT_KEYS = ["estimate", "analysis", "comparison"]


def empty_results() -> dict:
    """Empty turn results: no properties, no filters, and None for estimate / analysis / comparison."""
    return {"properties": [], "filters": {}, **{k: None for k in RESULT_KEYS}}


def turn_results(messages: list) -> dict:
    """Latest search / estimate / analysis / comparison in these messages."""
    results = empty_results()
    for m in messages:
        if not (isinstance(m, ToolMessage) and m.artifact):
            continue
        if "properties" in m.artifact:
            results["properties"], results["filters"] = m.artifact["properties"], m.artifact["filters"]
        for key in RESULT_KEYS:
            if key in m.artifact:
                results[key] = m.artifact[key]
    return results


def to_history(messages: list) -> list[dict]:
    """User messages and final AI answers, each answer with the results found for it."""
    history, since_user = [], []
    for m in messages:
        if isinstance(m, HumanMessage):
            history.append({"role": "user", "text": m.text, **empty_results()})
            since_user = []
            continue
        since_user.append(m)
        if isinstance(m, AIMessage) and not m.tool_calls and m.text:
            history.append({"role": "assistant", "text": m.text, **turn_results(since_user)})
    return history
