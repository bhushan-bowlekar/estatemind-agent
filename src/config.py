# ===============================
# src/config.py
# ===============================
#
# All settings in one place, read from environment variables or the .env file.
#
# Switch the LLM with one line in .env:
#   LLM_PROVIDER=claude   (needs ANTHROPIC_API_KEY)
#   LLM_PROVIDER=groq     (needs GROQ_API_KEY, free tier)
#
# Locally everything works with defaults (SQLite). Deployed (Render), set
# DATABASE_URL to Postgres (Neon); then JWT_SECRET is required.
# ===============================

from functools import lru_cache
from typing import Annotated, Literal, Optional

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """App settings, read from environment variables / .env (eg: LLM_PROVIDER, DATABASE_URL, JWT_SECRET)."""
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # ---------- LLM ----------
    llm_provider: Literal["claude", "groq"] = "claude"
    claude_model: str = "claude-opus-5-5"
    groq_model: str = "openai/gpt-oss-120b"
    groq_fallback_model: Optional[str] = "openai/gpt-oss-20b"  # used when groq_model hits a rate limit; "" = off
    anthropic_api_key: Optional[str] = None
    groq_api_key: Optional[str] = None

    # ---------- ML API (rebuild_estatemind_copilot on Render) ----------
    ml_api_url: str = "https://estatemind-api-3p13.onrender.com"
    ml_api_timeout: float = 90.0  # Render free tier can take ~1 min to wake up

    # ---------- Database ----------
    # users, threads, saved properties. SQLite locally; a postgresql:// URL when deployed
    # (then the chat memory is stored in the same Postgres database too).
    database_url: str = "sqlite:///data/app.db"
    # chat messages saved by LangGraph (SQLite only), so threads survive restarts
    checkpoint_db: str = "data/checkpoints.db"

    # ---------- Login ----------
    # Secret used to sign login tokens. Set it in .env; if empty, a random one is
    # made at startup (fine locally, but everyone is logged out on restart).
    jwt_secret: Optional[str] = None
    jwt_expire_days: int = 7

    # ---------- Website ----------
    # Comma-separated in env: CORS_ORIGINS=https://a.vercel.app,http://localhost:3000
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:3000"]
    # Optional regex, e.g. for Vercel preview links: https://estatemind-.*\.vercel\.app
    cors_origin_regex: Optional[str] = None

    # ---------- Limits ----------
    # Messages per user per window (protects the LLM key / free quota). 0 = no limit.
    chat_limit: int = 20
    chat_limit_window_s: int = 600

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, v):
        """CORS_ORIGINS text -> list without trailing '/' (eg: 'https://a.app/, http://localhost:3000' -> ['https://a.app', 'http://localhost:3000'])."""
        if isinstance(v, str):
            return [o.strip().rstrip("/") for o in v.split(",") if o.strip()]
        return v

    @property
    def is_postgres(self) -> bool:
        """True when DATABASE_URL is Postgres (postgres:// or postgresql...)."""
        return self.database_url.startswith(("postgres://", "postgresql"))

    @model_validator(mode="after")
    def production_needs_secret(self):
        """With Postgres (deployed), require a JWT_SECRET of 32+ characters; a random one would log everyone out on each restart."""
        # Postgres = deployed: a random secret would log everyone out on each restart
        if self.is_postgres and len(self.jwt_secret or "") < 32:
            raise ValueError("JWT_SECRET (32+ characters) is required when DATABASE_URL is Postgres")
        return self


@lru_cache
def get_settings() -> Settings:
    """Settings, read once and cached."""
    return Settings()
