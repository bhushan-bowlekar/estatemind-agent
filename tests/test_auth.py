# ===============================
# tests/test_auth.py
# ===============================
# Signup, login, /auth/me, bad tokens, and that passwords are not stored as text.
# ===============================

import jwt
from datetime import datetime, timedelta, timezone

from src.tables import User

ASHA = {"email": "Asha@Example.com", "name": "Asha", "password": "secret123"}


def test_signup_returns_token_and_user(make_client):
    """Test that signup returns 201, a bearer token and the user, with the email lowercased."""
    client = make_client()
    r = client.post("/auth/signup", json=ASHA)
    assert r.status_code == 201
    body = r.json()
    assert body["token_type"] == "bearer"
    assert body["user"] == {"id": 1, "email": "asha@example.com", "name": "Asha"}  # email lowercased


def test_duplicate_email_is_409(make_client):
    """Test that signing up again with the same email (any case) gives 409."""
    client = make_client()
    client.post("/auth/signup", json=ASHA)
    assert client.post("/auth/signup", json={**ASHA, "email": "asha@example.com"}).status_code == 409


def test_login_and_me(make_client):
    """Test that login returns a token that works for GET /auth/me."""
    client = make_client()
    client.post("/auth/signup", json=ASHA)
    r = client.post("/auth/login", json={"email": "asha@example.com", "password": "secret123"})
    assert r.status_code == 200
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"})
    assert me.json()["email"] == "asha@example.com"


def test_wrong_password_and_unknown_email_are_401(make_client):
    """Test that a wrong password and an unknown email both give 401."""
    client = make_client()
    client.post("/auth/signup", json=ASHA)
    assert client.post("/auth/login", json={"email": "asha@example.com", "password": "wrong-pass"}).status_code == 401
    assert client.post("/auth/login", json={"email": "nobody@example.com", "password": "secret123"}).status_code == 401


def test_password_is_hashed(make_client):
    """Test that the database stores a bcrypt hash ('$2...'), not the password."""
    client = make_client()
    client.post("/auth/signup", json=ASHA)
    with client.app.state.SessionLocal() as db:
        user = db.get(User, 1)
    assert "secret123" not in user.password_hash
    assert user.password_hash.startswith("$2")  # bcrypt


def test_bad_signup_input_is_422(make_client):
    """Test that a short password, a bad email or a password over 72 bytes gives 422."""
    client = make_client()
    assert client.post("/auth/signup", json={**ASHA, "password": "short"}).status_code == 422
    assert client.post("/auth/signup", json={**ASHA, "email": "not-an-email"}).status_code == 422
    assert client.post("/auth/signup", json={**ASHA, "password": "é" * 40}).status_code == 422  # > 72 bytes


def test_bad_tokens_are_401(make_client):
    """Test that /auth/me gives 401 for an expired, forged (other secret), unknown-user or garbage token, and with no token."""
    client = make_client()
    client.post("/auth/signup", json=ASHA)
    expired = jwt.encode({"sub": "1", "exp": datetime.now(timezone.utc) - timedelta(minutes=1)}, "test-secret-that-is-at-least-32-bytes", "HS256")
    forged = jwt.encode({"sub": "1", "exp": datetime.now(timezone.utc) + timedelta(days=1)}, "other-secret-that-is-at-least-32-bytes", "HS256")
    no_user = jwt.encode({"sub": "99", "exp": datetime.now(timezone.utc) + timedelta(days=1)}, "test-secret-that-is-at-least-32-bytes", "HS256")
    for token in (expired, forged, no_user, "garbage"):
        assert client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
    assert client.get("/auth/me").status_code == 401
