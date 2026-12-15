# ===============================
# src/graph/workflow.py
# ===============================
#
# The LangGraph agent:
#
#   START -> agent --(LLM asked for a tool?)--> tools -> agent -> ... -> END
#
# - agent: the LLM (Claude or Groq) reads the conversation and either answers
#          or asks for a tool call (e.g. search_properties).
# - tools: runs the tool and adds its result to the conversation.
# - checkpointer: saves each thread's messages, so follow-ups like
#   "show cheaper ones" remember the earlier filters.
#   In-memory for now; a database comes in Phase 2.
# ===============================

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import SystemMessage
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

from src.graph.tools import TOOLS
from src.llm.prompts import SYSTEM_PROMPT


def build_graph(llm: BaseChatModel, tools: list = TOOLS, checkpointer=None):
    llm_with_tools = llm.bind_tools(tools)

    def agent(state: MessagesState):
        reply = llm_with_tools.invoke([SystemMessage(SYSTEM_PROMPT), *state["messages"]])
        return {"messages": [reply]}

    graph = StateGraph(MessagesState)
    graph.add_node("agent", agent)
    graph.add_node("tools", ToolNode(tools))
    graph.add_edge(START, "agent")
    graph.add_conditional_edges("agent", tools_condition)  # tool call -> "tools", else END
    graph.add_edge("tools", "agent")
    return graph.compile(checkpointer=checkpointer or InMemorySaver())
