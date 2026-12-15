# ===============================
# src/ratelimit.py
# ===============================
#
# Simple "N requests per window" limit per key (here: per user on POST /chat),
# so one account cannot use up the LLM's free quota.
#
# Kept in memory: right for one server process (Render free plan). With several
# servers it would need a shared store such as Redis.
# ===============================

import math
import threading
import time
from collections import defaultdict, deque


class RateLimiter:
    def __init__(self, limit: int, window_s: float, clock=time.monotonic):
        self.limit = limit  # 0 = no limit
        self.window_s = window_s
        self.clock = clock  # tests pass a fake clock
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()  # FastAPI runs sync endpoints in several threads

    def check(self, key: str) -> int:
        """Counts a request. Returns 0 if allowed, else seconds to wait."""
        if self.limit <= 0:
            return 0
        now = self.clock()
        with self._lock:
            hits = self._hits[key]
            while hits and hits[0] <= now - self.window_s:  # forget old requests
                hits.popleft()
            if len(hits) >= self.limit:
                return max(1, math.ceil(hits[0] + self.window_s - now))
            hits.append(now)
            return 0
