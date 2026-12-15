# ===============================
# src/llm/provider.py
# ===============================
#
# get_llm() returns the chat model chosen by LLM_PROVIDER in .env:
#   claude -> ChatAnthropic (CLAUDE_MODEL, default claude-opus-5-5)
#   groq   -> ChatGroq      (GROQ_MODEL,   default llama-3.3-70b-versatile, free tier)
#
# Both are LangChain chat models with the same interface (invoke, bind_tools),
# so the rest of the code never needs to know which one is running.
# ===============================

from langchain_core.language_models import BaseChatModel

from src.config import Settings, get_settings


def get_llm(settings: Settings = None) -> BaseChatModel:
    s = settings or get_settings()

    if s.llm_provider == "claude":
        from langchain_anthropic import ChatAnthropic

        kwargs = {"api_key": s.anthropic_api_key} if s.anthropic_api_key else {}
        return ChatAnthropic(model=s.claude_model, max_tokens=16000, **kwargs)

    if s.llm_provider == "groq":
        from langchain_groq import ChatGroq

        kwargs = {"api_key": s.groq_api_key} if s.groq_api_key else {}
        return ChatGroq(model=s.groq_model, **kwargs)

    raise ValueError(f"Unknown LLM_PROVIDER: {s.llm_provider}")
