# ===============================
# src/api/main.py
# ===============================
#
# The backend the website talks to.
#   GET  /health
#   POST /chat
#
# Run locally:  uvicorn src.api.main:app --reload   ->  http://localhost:8000/docs
# ===============================

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.api.chat import router as chat_router
from src.config import get_settings
from src.graph.workflow import build_graph
from src.llm.provider import get_llm


@asynccontextmanager
async def lifespan(app: FastAPI):
    if getattr(app.state, "graph", None) is None:  # tests set a fake graph first
        app.state.graph = build_graph(get_llm())
    yield


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(title="EstateMind Agent", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    def health():
        return {"status": "ok", "llm_provider": s.llm_provider}

    app.include_router(chat_router)
    return app


app = create_app()
