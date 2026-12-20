# ===============================
# src/security.py
# ===============================
#
# Login helpers:
#   - hash_password / verify_password: bcrypt (passwords are never stored as text)
#   - create_token: signed JWT with the user id, valid JWT_EXPIRE_DAYS days
#   - get_current_user: FastAPI dependency; reads "Authorization: Bearer <token>"
#     and returns the User, or 401
# ===============================

import logging
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from src.config import Settings
from src.db import get_db
from src.tables import User

logger = logging.getLogger(__name__)

ALGORITHM = "HS256"
_random_secret = secrets.token_urlsafe(32)
_bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    """Password -> bcrypt hash (stored instead of the password)."""
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    """True if the password matches the bcrypt hash."""
    return bcrypt.checkpw(password.encode(), password_hash.encode())


def _secret(settings: Settings) -> str:
    """JWT_SECRET, or a random secret made at startup (logins then end when the server restarts)."""
    if settings.jwt_secret:
        return settings.jwt_secret
    logger.warning("JWT_SECRET not set: using a random secret (logins end on restart)")
    return _random_secret


def create_token(user_id: int, settings: Settings) -> str:
    """Signed login token (JWT) for the user, valid for JWT_EXPIRE_DAYS days."""
    expires = datetime.now(timezone.utc) + timedelta(days=settings.jwt_expire_days)
    return jwt.encode({"sub": str(user_id), "exp": expires}, _secret(settings), algorithm=ALGORITHM)


def get_current_user(
    request: Request,
    creds: HTTPAuthorizationCredentials = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    """FastAPI dependency: the user from the 'Authorization: Bearer <token>' header; 401 'Please log in' if it is missing, invalid, expired or the user is gone."""
    unauthorized = HTTPException(status_code=401, detail="Please log in", headers={"WWW-Authenticate": "Bearer"})
    if creds is None:
        raise unauthorized
    try:
        payload = jwt.decode(creds.credentials, _secret(request.app.state.settings), algorithms=[ALGORITHM])
        user = db.get(User, int(payload["sub"]))
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise unauthorized
    if user is None:
        raise unauthorized
    return user
