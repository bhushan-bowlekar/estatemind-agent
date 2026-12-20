# ===============================
# src/graph/workflow.py
# ===============================
#
# The LangGraph agent:
#
#   START -> agent --(LLM asked for a tool?)--> tools -> agent -> ... -> END
#   START -> picked -> tools -> agent -> ...   (message lists flat ids, see below)
#
# - agent: the LLM (Claude or Groq) reads the conversation and either answers
#          or asks for a tool call (e.g. search_properties).
# - tools: runs the tool and adds its result to the conversation.
# - checkpointer: saves each thread's messages, so follow-ups like
#   "show cheaper ones" remember the earlier filters.
#   In-memory for now; a database comes in Phase 2.
# - picked: a message from the market insights page lists the flats it picked
#   ("... (ids in order, cheapest: cardid1, ...)"). Those exact flats are shown with
#   show_flats before the LLM runs, so it cannot swap them for a search of its own.
# ===============================

import re
import uuid

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

from src.graph.tools import TOOLS
from src.llm.prompts import SYSTEM_PROMPT


IDS_GROUP = re.compile(r"\(\s*ids\b[^()]*\)", re.IGNORECASE)


def picked_ids(text: str) -> list[str]:
    """Flat ids in a "(ids ...)" group of the message, in order (max 20); [] if none."""
    group = IDS_GROUP.search(text or "")
    return list(dict.fromkeys(re.findall(r"cardid\d+", group.group(0))))[:20] if group else []


def build_graph(llm: BaseChatModel, tools: list = TOOLS, checkpointer=None):
    """
    Build the LangGraph agent (see the file header).
    means START -> picked (the message lists flat ids) or agent; agent -> tools when the LLM asks for one, else END; tools -> agent.
    Chat memory: the given checkpointer, or in memory.
    """
    llm_with_tools = llm.bind_tools(tools)

    def agent(state: MessagesState):
        """Call the LLM with the system prompt and the conversation; its reply is an answer or a tool call."""
        reply = llm_with_tools.invoke([SystemMessage(SYSTEM_PROMPT), *state["messages"]])
        return {"messages": [reply]}

    def start(state: MessagesState) -> str:
        """First step: 'picked' if the user's message lists flat ids, else 'agent'."""
        last = state["messages"][-1]
        return "picked" if isinstance(last, HumanMessage) and picked_ids(last.text) else "agent"

    def picked(state: MessagesState):
        """Ask for show_flats with the ids from the message, without the LLM (so it cannot swap the flats)."""
        ids = picked_ids(state["messages"][-1].text)
        call = {"name": "show_flats", "args": {"property_ids": ids}, "id": f"picked_{uuid.uuid4().hex[:12]}"}
        return {"messages": [AIMessage(content="", tool_calls=[call])]}

    graph = StateGraph(MessagesState)
    graph.add_node("agent", agent)
    graph.add_node("picked", picked)
    graph.add_node("tools", ToolNode(tools))
    graph.add_conditional_edges(START, start, {"picked": "picked", "agent": "agent"})
    graph.add_edge("picked", "tools")
    graph.add_conditional_edges("agent", tools_condition)  # tool call -> "tools", else END
    graph.add_edge("tools", "agent")
    return graph.compile(checkpointer=checkpointer or InMemorySaver())
