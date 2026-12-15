# ===============================
# src/db.py
# ===============================
#
# Database setup with SQLAlchemy.
#   - make_session_factory(url): connects, creates missing tables, returns a
#     session factory (stored on app.state, so tests can use their own DB).
#   - get_db: FastAPI dependency, one session per request.
# ===============================

from pathlib import Path

from fastapi import Request
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    pass


def make_session_factory(url: str) -> sessionmaker:
    kwargs = {}
    if url.startswith("sqlite:///"):
        Path(url.removeprefix("sqlite:///")).parent.mkdir(parents=True, exist_ok=True)
        kwargs["connect_args"] = {"check_same_thread": False}  # FastAPI uses several threads

    engine = create_engine(url, **kwargs)

    import src.tables  # noqa: F401  (registers the tables on Base)

    Base.metadata.create_all(engine)
    return sessionmaker(engine, expire_on_commit=False)


def get_db(request: Request):
    db: Session = request.app.state.SessionLocal()
    try:
        yield db
    finally:
        db.close()
