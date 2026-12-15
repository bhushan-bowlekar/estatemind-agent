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
| `src/graph/tools.py` | Tools: `search_properties` (`/recommend`), `estimate_price` (`/estimate`), `analyze_property`, `compare_properties` |
| `src/analysis.py` | Number crunching for the tools: fair/over/underpriced verdict, rent, yield, winners |
| `src/graph/workflow.py` | LangGraph loop: agent -> tools -> agent, with thread memory |
| `src/db.py` | Database connection (SQLite locally, Postgres later) |
| `src/tables.py` | Tables: users, threads, saved_properties |
| `src/security.py` | Password hashing (bcrypt), login tokens (JWT), current user |
| `src/graph/history.py` | Agent messages -> chat history with property cards |
| `src/api/main.py` | FastAPI app, routers, saved chat memory (SQLite checkpointer) |
| `src/api/auth.py` | `/auth/signup`, `/auth/login`, `/auth/me` |
| `src/api/chat.py` | `POST /chat`: message in, answer + property cards out (login required) |
| `src/api/threads.py` | List, open, rename, delete your chats |
| `src/api/saved.py` | Save, list, unsave properties |
| `src/reports/pdf.py` | PDF layouts (reportlab): analysis, comparison |
| `src/api/reports.py` | `GET /threads/{id}/report?kind=analysis\|comparison`: PDF download |
| `tests/` | Tests with a fake LLM and fake ML API (no keys, no cost) |
| `frontend/lib/api.ts` | Website: calls the backend, keeps the login token, turns errors into messages |
| `frontend/lib/auth.tsx` | Website: who is logged in (`useAuth`), login, signup, logout |
| `frontend/app/(auth)/` | Login and signup pages |
| `frontend/app/(app)/` | Pages behind login (chat, saved) with the sidebar |
| `frontend/app/(app)/chat/page.tsx` | Chat page: chat list, saved flats, `/chat?thread=<id>` |
| `frontend/components/chat/` | Conversation, messages, flat cards (Analyze / Compare / Save), estimate, analysis, comparison table, PDF buttons |
| `frontend/lib/types.ts` | Types matching the backend's JSON |
| `frontend/lib/format.ts` | Rupees, Cr / lakh, sqft, names |

## Run locally

```bash
python -m venv myenv && myenv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env        # add GROQ_API_KEY / ANTHROPIC_API_KEY and JWT_SECRET
uvicorn src.api.main:app --reload   # http://localhost:8000/docs
pytest tests -v
```

Website (Next.js, needs Node 20+), in a second terminal:

```bash
cd frontend
npm install
copy .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                    # http://localhost:3000
```

## Switch the LLM

In `.env`: `LLM_PROVIDER=groq` (free tier) or `LLM_PROVIDER=claude`, then restart.

## Roadmap

1. Backend skeleton + chat + search tool (done)
2. Users, saved chats and saved properties (database, login) (done)
3. Price estimate, analysis, compare, PDF reports (done)
4. Next.js website (4a login, 4b chat done; 4c saved + map next)
5. Docker + deploy (Render / Vercel)
