# ===============================
# src/api/auth.py
# ===============================
#
#   POST /auth/signup  {email, name, password}  -> token + user   (409 if email taken)
#   POST /auth/login   {email, password}        -> token + user   (401 if wrong)
#   GET  /auth/me                               -> current user
#
# The website keeps the token and sends it as "Authorization: Bearer <token>".
# ===============================

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.db import get_db
from src.tables import User
from src.security import create_token, get_current_user, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


class SignupRequest(BaseModel):
    """Body of POST /auth/signup: email, name and a password of 8-72 characters."""
    email: EmailStr
    name: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=8, max_length=72)

    @field_validator("password")
    @classmethod
    def fits_bcrypt(cls, v: str) -> str:
        """Reject passwords longer than 72 bytes (bcrypt's limit); eg: 40 x 'é' = 80 bytes -> 422."""
        if len(v.encode()) > 72:  # bcrypt's limit
            raise ValueError("password is too long")
        return v


class LoginRequest(BaseModel):
    """Body of POST /auth/login: email and password."""
    email: EmailStr
    password: str = Field(max_length=72)


class UserOut(BaseModel):
    """The user as returned by the API (no password hash)."""
    id: int
    email: str
    name: str


class TokenOut(BaseModel):
    """Reply of signup / login: the login token and the user."""
    access_token: str
    token_type: str = "bearer"
    user: UserOut


def _token_out(user: User, request: Request) -> TokenOut:
    """Make a login token for the user and wrap it with the user's details."""
    return TokenOut(
        access_token=create_token(user.id, request.app.state.settings),
        user=UserOut(id=user.id, email=user.email, name=user.name),
    )


@router.post("/signup", response_model=TokenOut, status_code=201)
def signup(req: SignupRequest, request: Request, db: Session = Depends(get_db)):
    """Create an account (email is lowercased) and log in; 409 if the email is already used."""
    email = req.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(email=email, name=req.name.strip(), password_hash=hash_password(req.password))
    db.add(user)
    db.commit()
    return _token_out(user, request)


@router.post("/login", response_model=TokenOut)
def login(req: LoginRequest, request: Request, db: Session = Depends(get_db)):
    """Log in with email and password; 401 if either is wrong."""
    user = db.scalar(select(User).where(User.email == req.email.lower()))
    if user is None or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Wrong email or password")
    return _token_out(user, request)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    """The logged-in user (from the token)."""
    return UserOut(id=user.id, email=user.email, name=user.name)
