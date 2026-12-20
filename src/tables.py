# ===============================
# src/tables.py
# ===============================
#
# Database tables:
#   users             -> who can log in
#   threads           -> one row per chat (the messages themselves are kept by
#                        the LangGraph checkpointer under the same thread id)
#   saved_properties  -> flats a user saved from the chat cards
# ===============================

import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from src.db import Base


def now() -> datetime:
    """Current time in UTC (default for created_at / updated_at)."""
    return datetime.now(timezone.utc)


class User(Base):
    """An account: email (unique), name and bcrypt password hash."""
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(100))
    password_hash: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(default=now)


class Thread(Base):
    """One chat of a user (its messages are in the agent's memory, under the same id)."""
    __tablename__ = "threads"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(default=now)
    updated_at: Mapped[datetime] = mapped_column(default=now)


class SavedProperty(Base):
    """A property card a user saved (one per user and property id)."""
    __tablename__ = "saved_properties"
    __table_args__ = (UniqueConstraint("user_id", "property_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    property_id: Mapped[str] = mapped_column(String(64))
    data: Mapped[dict] = mapped_column(JSON)  # the card as shown (ML API has no get-by-id)
    created_at: Mapped[datetime] = mapped_column(default=now)
