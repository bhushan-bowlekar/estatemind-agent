# ===============================
# src/api/main.py
# ===============================
#
# The backend the website talks to.
#   GET  /health
#   /auth/*     signup, login, me
#   POST /chat  talk to the agent
#   /threads/*  list, open, rename, delete chats
#   /saved/*    saved properties
#   GET  /threads/{id}/report   PDF of an analysis / comparison
#
# Run locally:  uvicorn src.api.main:app --reload   ->  http://localhost:8000/docs
# ===============================

from contextlib import ExitStack, asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.api.auth import router as auth_router
from src.api.chat import router as chat_router
from src.api.reports import router as reports_router
from src.api.saved import router as saved_router
from src.api.threads import router as threads_router
from src.checkpoint import open_checkpointer
from src.config import Settings, get_settings
from src.db import make_session_factory
from src.graph.workflow import build_graph
from src.llm.provider import get_llm
from src.ratelimit import RateLimiter


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup / shutdown: build the agent with the real LLM and chat memory (unless a test already set app.state.graph), and close the memory's connections on shutdown."""
    with ExitStack() as stack:  # closes the checkpointer's connections on shutdown
        if getattr(app.state, "graph", None) is None:  # tests set their own graph
            saver = stack.enter_context(open_checkpointer(app.state.settings))
            app.state.graph = build_graph(get_llm(app.state.settings), checkpointer=saver)
        yield


def create_app(settings: Settings = None) -> FastAPI:
    """Build the FastAPI app: settings, database, chat rate limiter, CORS for the website and all routers."""
    s = settings or get_settings()
    app = FastAPI(title="EstateMind Agent", lifespan=lifespan)
    app.state.settings = s
    app.state.SessionLocal = make_session_factory(s.database_url)
    app.state.chat_limiter = RateLimiter(s.chat_limit, s.chat_limit_window_s)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.cors_origins,
        allow_origin_regex=s.cors_origin_regex,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Retry-After"],
    )

    @app.get("/health")
    def health():
        """Health check: {'status': 'ok', 'llm_provider': ...}."""
        return {"status": "ok", "llm_provider": s.llm_provider}

    for router in (auth_router, chat_router, threads_router, saved_router, reports_router):
        app.include_router(router)
    return app


app = create_app()
