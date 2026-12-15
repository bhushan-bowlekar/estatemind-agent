# ===============================
# tests/test_llm_provider.py
# ===============================
# LLM_PROVIDER picks the right chat model (no API call is made).
# ===============================

from langchain_anthropic import ChatAnthropic
from langchain_groq import ChatGroq

from src.config import Settings
from src.llm.provider import get_llm


def test_claude():
    llm = get_llm(Settings(llm_provider="claude", anthropic_api_key="test-key", _env_file=None))
    assert isinstance(llm, ChatAnthropic)
    assert llm.model == "claude-opus-5-5"


def test_groq():
    llm = get_llm(Settings(llm_provider="groq", groq_api_key="test-key", _env_file=None))
    assert isinstance(llm, ChatGroq)
    assert llm.model_name == "llama-3.3-70b-versatile"


def test_model_name_from_settings():
    llm = get_llm(Settings(llm_provider="claude", claude_model="claude-sonnet-5-5",
                           anthropic_api_key="test-key", _env_file=None))
    assert llm.model == "claude-sonnet-5-5"
