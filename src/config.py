# ===============================
# src/config.py
# ===============================
#
# All settings in one place, read from environment variables or the .env file.
#
# Switch the LLM with one line in .env:
#   LLM_PROVIDER=claude   (needs ANTHROPIC_API_KEY)
#   LLM_PROVIDER=groq     (needs GROQ_API_KEY, free tier)
# ===============================

from functools import lru_cache
from typing import Literal, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # ---------- LLM ----------
    llm_provider: Literal["claude", "groq"] = "claude"
    claude_model: str = "claude-opus-5-5"
    groq_model: str = "openai/gpt-oss-120b"
    anthropic_api_key: Optional[str] = None
    groq_api_key: Optional[str] = None

    # ---------- ML API (rebuild_estatemind_copilot on Render) ----------
    ml_api_url: str = "https://estatemind-api-3p13.onrender.com"
    ml_api_timeout: float = 90.0  # Render free tier can take ~1 min to wake up

    # ---------- Database ----------
    # users, threads, saved properties (SQLite locally; a Postgres URL when deployed)
    database_url: str = "sqlite:///data/app.db"
    # chat messages saved by LangGraph, so threads survive restarts
    checkpoint_db: str = "data/checkpoints.db"

    # ---------- Login ----------
    # Secret used to sign login tokens. Set it in .env; if empty, a random one is
    # made at startup (fine locally, but everyone is logged out on restart).
    jwt_secret: Optional[str] = None
    jwt_expire_days: int = 7

    # ---------- Website ----------
    cors_origins: list[str] = ["http://localhost:3000"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
