# ===============================
# src/llm/provider.py
# ===============================
#
# get_llm() returns the chat model chosen by LLM_PROVIDER in .env:
#   claude -> ChatAnthropic (CLAUDE_MODEL, default claude-opus-5-5)
#   groq   -> ChatGroq      (GROQ_MODEL,   default openai/gpt-oss-120b, free tier)
#
# Both are LangChain chat models with the same interface (invoke, bind_tools),
# so the rest of the code never needs to know which one is running.
#
# Groq fallback: Groq's free tier limits tokens per day for each model separately.
# When GROQ_MODEL hits its limit (429) or Groq has a server error, the same request
# is sent to GROQ_FALLBACK_MODEL (default openai/gpt-oss-20b) instead of failing.
# Set GROQ_FALLBACK_MODEL to an empty value to turn this off.
# ===============================

import logging

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.language_models import BaseChatModel
from langchain_core.runnables import Runnable

from src.config import Settings, get_settings

log = logging.getLogger(__name__)


class _LogFallback(BaseCallbackHandler):
    """Logs each time the fallback model is used (so it shows up in the Render logs)."""

    def __init__(self, primary: str, fallback: str):
        """primary / fallback: model names, used in the log message."""
        self.text = f"{primary} unavailable (rate limit or server error); answering with {fallback}"

    def on_chat_model_start(self, serialized, messages, **kwargs):
        """Called when the fallback model starts: log a warning."""
        log.warning(self.text)


def groq_errors() -> tuple[type[Exception], ...]:
    """Errors that send a request to the fallback model: rate limit (429) and Groq server errors.
    Others (bad key, bad request) would fail on the fallback too, so they are not retried."""
    import groq

    return (groq.RateLimitError, groq.InternalServerError)


def get_llm(settings: Settings = None) -> BaseChatModel | Runnable:
    """
    The chat model chosen by LLM_PROVIDER (see the file header).
    means claude -> ChatAnthropic(CLAUDE_MODEL); groq -> ChatGroq(GROQ_MODEL), with GROQ_FALLBACK_MODEL used on a rate limit
    or server error (unless the fallback is empty or the same model). Unknown provider -> ValueError.
    """
    s = settings or get_settings()

    if s.llm_provider == "claude":
        from langchain_anthropic import ChatAnthropic

        kwargs = {"api_key": s.anthropic_api_key} if s.anthropic_api_key else {}
        return ChatAnthropic(model=s.claude_model, max_tokens=16000, **kwargs)

    if s.llm_provider == "groq":
        from langchain_groq import ChatGroq

        kwargs = {"api_key": s.groq_api_key} if s.groq_api_key else {}
        fallback = (s.groq_fallback_model or "").strip()
        if not fallback or fallback == s.groq_model:
            return ChatGroq(model=s.groq_model, **kwargs)

        # one quick retry on the main model, then switch (a daily limit will not clear in seconds)
        primary = ChatGroq(model=s.groq_model, max_retries=1, **kwargs)
        backup = ChatGroq(model=fallback, callbacks=[_LogFallback(s.groq_model, fallback)], **kwargs)
        # with_fallbacks also covers bind_tools: both models get the tools
        return primary.with_fallbacks([backup], exceptions_to_handle=groq_errors())

    raise ValueError(f"Unknown LLM_PROVIDER: {s.llm_provider}")
