# ===============================
# src/api/saved.py
# ===============================
#
# Saved properties (login required):
#   POST   /saved                 {property: <card from /chat>}  -> saved (same flat twice = no duplicate)
#   GET    /saved                 -> the user's saved flats, newest first
#   DELETE /saved/{property_id}   -> unsave (404 if not saved)
#
# The whole card is stored, because the ML API cannot look a flat up by id.
# ===============================

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.db import get_db
from src.tables import SavedProperty, User
from src.security import get_current_user

router = APIRouter(prefix="/saved", tags=["saved"])


class SaveRequest(BaseModel):
    """Body of POST /saved: the property card as shown on the website (must have an 'id')."""
    property: dict

    @field_validator("property")
    @classmethod
    def has_id(cls, v: dict) -> dict:
        """Reject a property without a non-empty text 'id' (422)."""
        if not isinstance(v.get("id"), str) or not v["id"]:
            raise ValueError("property needs an 'id'")
        return v


class SavedOut(BaseModel):
    """One saved property: its id, the card and when it was saved."""
    property_id: str
    property: dict
    saved_at: datetime


def _out(s: SavedProperty) -> dict:
    """SavedProperty row -> API reply dict."""
    return {"property_id": s.property_id, "property": s.data, "saved_at": s.created_at}


def _find(user: User, property_id: str, db: Session):
    """The user's saved row for this property id, or None."""
    return db.scalar(select(SavedProperty).where(
        SavedProperty.user_id == user.id, SavedProperty.property_id == property_id))


@router.post("", response_model=SavedOut, status_code=201)
def save(req: SaveRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Save a property for the user; saving the same id again keeps one copy."""
    pid = req.property["id"]
    saved = _find(user, pid, db)
    if saved is None:
        saved = SavedProperty(user_id=user.id, property_id=pid, data=req.property)
        db.add(saved)
        db.commit()
    return _out(saved)


@router.get("", response_model=list[SavedOut])
def list_saved(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The user's saved properties, newest first."""
    rows = db.scalars(select(SavedProperty).where(SavedProperty.user_id == user.id)
                      .order_by(SavedProperty.created_at.desc(), SavedProperty.id.desc()))
    return [_out(s) for s in rows]


@router.delete("/{property_id}", status_code=204)
def unsave(property_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Remove a saved property; 404 if it is not in the user's saved list."""
    saved = _find(user, property_id, db)
    if saved is None:
        raise HTTPException(status_code=404, detail="Not in saved properties")
    db.delete(saved)
    db.commit()
    return Response(status_code=204)
