# ===============================
# tests/test_llm_provider.py
# ===============================
# LLM_PROVIDER picks the right chat model, and Groq falls back to a second model on
# rate limits (no API call is made).
# ===============================

import groq
import httpx
from langchain_anthropic import ChatAnthropic
from langchain_core.messages import AIMessage
from langchain_core.runnables import RunnableWithFallbacks
from langchain_groq import ChatGroq

from src.config import Settings
from src.llm.provider import get_llm, groq_errors
from tests.conftest import FakeLLM


def test_claude():
    """Test that LLM_PROVIDER=claude gives ChatAnthropic with the default model claude-opus-5-5."""
    llm = get_llm(Settings(llm_provider="claude", anthropic_api_key="test-key", _env_file=None))
    assert isinstance(llm, ChatAnthropic)
    assert llm.model == "claude-opus-5-5"


def test_groq():
    """Test that LLM_PROVIDER=groq with no fallback gives a plain ChatGroq with openai/gpt-oss-120b."""
    llm = get_llm(Settings(llm_provider="groq", groq_api_key="test-key", groq_fallback_model="", _env_file=None))
    assert isinstance(llm, ChatGroq)
    assert llm.model_name == "openai/gpt-oss-120b"


def test_model_name_from_settings():
    """Test that CLAUDE_MODEL from the settings is used."""
    llm = get_llm(Settings(llm_provider="claude", claude_model="claude-sonnet-5-5",
                           anthropic_api_key="test-key", _env_file=None))
    assert llm.model == "claude-sonnet-5-5"


# ---------- Groq fallback (GROQ_FALLBACK_MODEL) ----------


def groq_settings(**kw):
    """Groq settings with a test key; kw overrides them (eg: groq_fallback_model='')."""
    return Settings(llm_provider="groq", groq_api_key="test-key", _env_file=None, **kw)


def test_groq_has_fallback_model_by_default():
    """Test that Groq has openai/gpt-oss-20b as fallback by default, used on a rate limit (RateLimitError)."""
    llm = get_llm(groq_settings())
    assert isinstance(llm, RunnableWithFallbacks)
    assert llm.runnable.model_name == "openai/gpt-oss-120b"
    assert [f.model_name for f in llm.fallbacks] == ["openai/gpt-oss-20b"]
    assert groq.RateLimitError in llm.exceptions_to_handle


def test_fallback_can_be_turned_off():
    """Test that an empty fallback, or the same model as the main one, gives a plain ChatGroq (no fallback)."""
    assert isinstance(get_llm(groq_settings(groq_fallback_model="")), ChatGroq)
    assert isinstance(get_llm(groq_settings(groq_fallback_model="openai/gpt-oss-120b")), ChatGroq)


def test_fallback_model_gets_the_tools():
    """Test that bind_tools() also gives the tools to the fallback model."""
    from src.graph.tools import TOOLS

    bound = get_llm(groq_settings()).bind_tools(TOOLS)
    assert isinstance(bound, RunnableWithFallbacks)
    names = [t["function"]["name"] for t in bound.fallbacks[0].kwargs["tools"]]
    assert "search_properties" in names


class RateLimitedLLM(FakeLLM):
    """Fails like Groq does when the daily token limit is used up."""

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        """Always raise Groq's 429 rate limit error."""
        request = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
        response = httpx.Response(429, request=request)
        raise groq.RateLimitError("Rate limit reached ... tokens per day (TPD)", response=response, body=None)


def test_rate_limit_switches_to_fallback():
    """Test that a rate-limited main model is answered by the fallback model."""
    primary = RateLimitedLLM(replies=[])
    backup = FakeLLM(replies=[AIMessage("answer from the fallback model")])
    llm = primary.with_fallbacks([backup], exceptions_to_handle=groq_errors())
    assert llm.invoke("hi").content == "answer from the fallback model"


def test_other_errors_are_not_retried():
    """Test that other errors (eg: bad API key) come through and the fallback is not called."""
    class BadKey(FakeLLM):
        """Fake model whose every call fails with 'invalid api key'."""
        def _generate(self, *a, **k):
            """Always raise ValueError('invalid api key')."""
            raise ValueError("invalid api key")

    backup = FakeLLM(replies=[AIMessage("should not be used")])
    llm = BadKey(replies=[]).with_fallbacks([backup], exceptions_to_handle=groq_errors())
    try:
        llm.invoke("hi")
        raise AssertionError("expected the error to come through")
    except ValueError:
        pass
    assert backup.replies  # fallback was not called
