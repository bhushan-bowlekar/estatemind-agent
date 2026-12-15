# ===============================
# tests/test_ratelimit.py
# ===============================
# Per-user message limit on POST /chat (protects the LLM's free quota).
# ===============================

from langchain_core.messages import AIMessage

from src.ratelimit import RateLimiter
from tests.conftest import login


class FakeClock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def test_limiter_allows_up_to_limit_then_waits():
    clock = FakeClock()
    rl = RateLimiter(limit=2, window_s=60, clock=clock)
    assert rl.check("u1") == 0 and rl.check("u1") == 0
    assert rl.check("u1") == 60          # 3rd in the same minute: wait
    assert rl.check("u2") == 0           # other users are not affected
    clock.now += 30
    assert rl.check("u1") == 30          # still blocked, less to wait
    clock.now += 31
    assert rl.check("u1") == 0           # the window has passed


def test_limit_zero_means_no_limit():
    rl = RateLimiter(limit=0, window_s=60)
    assert all(rl.check("u") == 0 for _ in range(100))


def test_chat_returns_429_with_retry_after(make_client):
    client = make_client([AIMessage("one"), AIMessage("two")])
    client.app.state.chat_limiter = RateLimiter(limit=2, window_s=600)
    h = login(client)
    assert client.post("/chat", headers=h, json={"message": "hi"}).status_code == 200
    assert client.post("/chat", headers=h, json={"message": "hi"}).status_code == 200
    r = client.post("/chat", headers=h, json={"message": "hi"})
    assert r.status_code == 429
    assert int(r.headers["Retry-After"]) > 0
    assert "wait about 10 minutes" in r.json()["detail"]
