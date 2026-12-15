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

import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from langgraph.checkpoint.sqlite import SqliteSaver

from src.api.auth import router as auth_router
from src.api.chat import router as chat_router
from src.api.reports import router as reports_router
from src.api.saved import router as saved_router
from src.api.threads import router as threads_router
from src.config import Settings, get_settings
from src.db import make_session_factory
from src.graph.workflow import build_graph
from src.llm.provider import get_llm


@asynccontextmanager
async def lifespan(app: FastAPI):
    conn = None
    if getattr(app.state, "graph", None) is None:  # tests set their own graph
        path = app.state.settings.checkpoint_db
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(path, check_same_thread=False)
        app.state.graph = build_graph(get_llm(app.state.settings), checkpointer=SqliteSaver(conn))
    yield
    if conn is not None:
        conn.close()


def create_app(settings: Settings = None) -> FastAPI:
    s = settings or get_settings()
    app = FastAPI(title="EstateMind Agent", lifespan=lifespan)
    app.state.settings = s
    app.state.SessionLocal = make_session_factory(s.database_url)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    def health():
        return {"status": "ok", "llm_provider": s.llm_provider}

    for router in (auth_router, chat_router, threads_router, saved_router, reports_router):
        app.include_router(router)
    return app


app = create_app()
