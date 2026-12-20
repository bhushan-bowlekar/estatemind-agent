# ===============================
# tests/test_config.py
# ===============================
# Settings used when deployed: Postgres URLs, CORS list, required JWT secret.
# ===============================

import pytest

from src.config import Settings
from src.db import psycopg_url, sqlalchemy_url

NEON = "postgresql://user:pw@ep-x.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"


def test_postgres_urls_for_each_library():
    """
    Test the Postgres URL forms for each library.
    means SQLAlchemy gets postgresql+psycopg://..., psycopg gets postgresql://...; a Neon URL keeps its host and ?sslmode.
    """
    assert sqlalchemy_url(NEON).startswith("postgresql+psycopg://user:pw@ep-x")
    assert sqlalchemy_url("postgres://u:p@h/db") == "postgresql+psycopg://u:p@h/db"
    assert psycopg_url("postgresql+psycopg://u:p@h/db") == "postgresql://u:p@h/db"
    assert psycopg_url(NEON) == NEON


def test_cors_origins_from_comma_separated_env(monkeypatch):
    """Test that CORS_ORIGINS='a/, b' becomes ['a', 'b'] (spaces and trailing '/' removed)."""
    monkeypatch.setenv("CORS_ORIGINS", "https://estatemind.vercel.app/, http://localhost:3000")
    assert Settings(_env_file=None).cors_origins == ["https://estatemind.vercel.app", "http://localhost:3000"]


def test_postgres_needs_a_jwt_secret():
    """Test that Postgres needs a JWT_SECRET of 32+ characters: none or 'short' -> error, 32 characters -> ok."""
    with pytest.raises(ValueError, match="JWT_SECRET"):
        Settings(_env_file=None, database_url=NEON)
    with pytest.raises(ValueError, match="JWT_SECRET"):
        Settings(_env_file=None, database_url=NEON, jwt_secret="short")
    assert Settings(_env_file=None, database_url=NEON, jwt_secret="s" * 32).is_postgres


def test_sqlite_works_without_secret():
    """Test that the default SQLite settings work without JWT_SECRET."""
    s = Settings(_env_file=None)
    assert not s.is_postgres and s.jwt_secret is None
