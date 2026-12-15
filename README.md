# EstateMind Agent

AI property assistant for Mumbai: a LangGraph agent (Claude/Groq) that searches, prices and compares flats using ML APIs, with a Next.js web app.

```
Website (Next.js, later)  ->  this backend (FastAPI + LangGraph)  ->  ML API (rebuild_estatemind_copilot on Render)
                                                                       /recommend, /predict
```

This repo has no ML models. The agent calls the ML API over HTTP.

## Files

| File | What it does |
|---|---|
| `src/config.py` | All settings from `.env` (LLM provider, keys, ML API URL) |
| `src/llm/provider.py` | `get_llm()`: Claude or Groq, chosen by `LLM_PROVIDER` |
| `src/llm/prompts.py` | System prompt |
| `src/clients/ml_api.py` | HTTP client for the ML API (retry for Render cold starts) |
| `src/graph/tools.py` | `search_properties` tool (calls `/recommend`) |
| `src/graph/workflow.py` | LangGraph loop: agent -> tools -> agent, with thread memory |
| `src/api/main.py` | FastAPI app (`/health`) |
| `src/api/chat.py` | `POST /chat`: message in, answer + property cards out |
| `tests/` | Tests with a fake LLM and fake ML API (no keys, no cost) |

## Run locally

```bash
python -m venv myenv && myenv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env        # add GROQ_API_KEY and/or ANTHROPIC_API_KEY
uvicorn src.api.main:app --reload   # http://localhost:8000/docs
pytest tests -v
```

## Switch the LLM

In `.env`: `LLM_PROVIDER=groq` (free tier) or `LLM_PROVIDER=claude`, then restart.

## Roadmap

1. Backend skeleton + chat + search tool (done)
2. Users, saved chats and saved properties (database, login)
3. Price estimate, analysis, compare, PDF reports
4. Next.js website
5. Docker + deploy (Render / Vercel)
