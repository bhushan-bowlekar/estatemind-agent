# ===============================
# src/db.py
# ===============================
#
# Database setup with SQLAlchemy.
#   - make_session_factory(url): connects, creates missing tables, returns a
#     session factory (stored on app.state, so tests can use their own DB).
#   - get_db: FastAPI dependency, one session per request.
#   - sqlalchemy_url / psycopg_url: one DATABASE_URL, in the form each library wants.
#
# SQLite locally (data/app.db); Postgres (Neon) when deployed.
# ===============================

import re
from pathlib import Path

from fastapi import Request
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    """Base class for the database tables (src/tables.py)."""
    pass


def sqlalchemy_url(url: str) -> str:
    """postgres:// or postgresql:// -> postgresql+psycopg:// (use psycopg 3, not psycopg2)."""
    return re.sub(r"^postgres(ql)?(\+\w+)?://", "postgresql+psycopg://", url)


def psycopg_url(url: str) -> str:
    """postgresql+psycopg:// -> postgresql:// (what psycopg itself accepts)."""
    return re.sub(r"^postgres(ql)?(\+\w+)?://", "postgresql://", url)


def make_session_factory(url: str) -> sessionmaker:
    """Create the database engine and tables and return a session maker (SQLite: folder created; Postgres: connections checked before use)."""
    if url.startswith("sqlite:///"):
        Path(url.removeprefix("sqlite:///")).parent.mkdir(parents=True, exist_ok=True)
        # FastAPI uses several threads
        engine = create_engine(url, connect_args={"check_same_thread": False})
    else:
        # pool_pre_ping: Neon closes idle connections; test each one before use
        engine = create_engine(sqlalchemy_url(url), pool_pre_ping=True, pool_size=5, max_overflow=5)

    import src.tables  # noqa: F401  (registers the tables on Base)

    Base.metadata.create_all(engine)
    return sessionmaker(engine, expire_on_commit=False)


def get_db(request: Request):
    """FastAPI dependency: one database session per request, closed afterwards."""
    db: Session = request.app.state.SessionLocal()
    try:
        yield db
    finally:
        db.close()
