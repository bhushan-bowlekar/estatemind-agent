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
| `src/graph/tools.py` | Tools: `search_properties` (`/recommend`), `estimate_price` (`/estimate`), `analyze_property`, `compare_properties`, `list_saved_properties` (saved flats come in through the run config), `show_flats` (`/flats`, flats picked on the insights page). Analyze / compare fetch any id from `/flats` if it is not in the chat |
| `src/analysis.py` | Number crunching for the tools: fair/over/underpriced verdict, rent, yield, winners |
| `src/graph/workflow.py` | LangGraph loop: agent -> tools -> agent, with thread memory |
| `src/db.py` | Database connection (SQLite locally, Postgres when deployed) |
| `src/tables.py` | Tables: users, threads, saved_properties |
| `src/security.py` | Password hashing (bcrypt), login tokens (JWT), current user |
| `src/graph/history.py` | Agent messages -> chat history with property cards |
| `src/api/main.py` | FastAPI app, routers, CORS, chat memory set up at startup |
| `src/checkpoint.py` | LangGraph chat memory: SQLite file locally, Postgres when deployed |
| `src/ratelimit.py` | Messages per user per 10 minutes on `/chat` (protects the LLM quota) |
| `src/api/auth.py` | `/auth/signup`, `/auth/login`, `/auth/me` |
| `src/api/chat.py` | `POST /chat`: message in, answer + property cards out (login required); gives the agent the user's saved flats |
| `src/api/threads.py` | List, open, rename, delete your chats |
| `src/api/saved.py` | Save, list, unsave properties |
| `src/reports/pdf.py` | PDF layouts (reportlab): analysis, comparison |
| `src/api/reports.py` | `GET /threads/{id}/report?kind=analysis\|comparison`: PDF download |
| `tests/` | Tests with a fake LLM and fake ML API (no keys, no cost) |
| `frontend/lib/api.ts` | Website: calls the backend, keeps the login token, turns errors into messages |
| `frontend/lib/auth.tsx` | Website: who is logged in (`useAuth`), login, signup, logout |
| `frontend/app/(auth)/` | Login and signup pages |
| `frontend/app/(app)/` | Pages behind login (chat, saved, insights) with the sidebar |
| `frontend/app/(app)/chat/page.tsx` | Chat page: chat list, saved flats, `/chat?thread=<id>` |
| `frontend/components/chat/` | Conversation, messages, estimate, analysis, comparison table, PDF buttons |
| `frontend/components/property-card.tsx`, `flat-buttons.tsx`, `compare-tray.tsx` | Flat card, its buttons and the compare tray (chat + saved page) |
| `frontend/components/insights/` | Market insights page: 10 linked charts (Chart.js, Leaflet) drawn in the browser from `public/insights/flats.json`; Explore mode asks the chat about clicked flats, Find my home narrows every chart |
| `scripts/build_insights_data.py` | Builds `frontend/public/insights/flats.json` from the ML repo's `final_cleaned_rec_data.csv` |
| `frontend/components/saved-view.tsx` | Saved page: map, cards, remove with undo, Analyze / Compare in a new chat (`/chat?ask=...`) |
| `frontend/components/flat-map.tsx` | Leaflet + OpenStreetMap map with numbered pins (loaded in the browser only) |
| `frontend/lib/types.ts` | Types matching the backend's JSON |
| `frontend/lib/format.ts` | Rupees, Cr / lakh, sqft, names |

## Run locally

```bash
python -m venv myenv && myenv\Scripts\activate
pip install -r requirements-dev.txt   # app + tests (Docker uses requirements.txt)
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

## Run everything in Docker

Postgres + API + website, like when deployed (needs Docker Desktop and a `.env` with the LLM key and `JWT_SECRET`):

```bash
docker compose up --build    # website http://localhost:3000, API http://localhost:8000/docs
docker compose down          # add -v to delete the database too
```

Postgres tests (CI runs them; they wipe the database, so its name must contain "test"):

```bash
docker run -d --name pg-test -p 5433:5432 -e POSTGRES_PASSWORD=test -e POSTGRES_DB=estatemind_test postgres:17-alpine
set TEST_POSTGRES_URL=postgresql://postgres:test@localhost:5433/estatemind_test
pytest tests -v
```

## Deploy

| Part | Where | Settings |
|---|---|---|
| Database | Neon (free Postgres) | copy the connection string (pooling off) |
| API | Render web service from `Dockerfile`, health check `/health` | `DATABASE_URL`, `JWT_SECRET`, `LLM_PROVIDER`, `GROQ_API_KEY` / `ANTHROPIC_API_KEY`, `CORS_ORIGINS` |
| Website | Vercel, root directory `frontend` | `NEXT_PUBLIC_API_URL` = the Render URL |

## Switch the LLM

In `.env`: `LLM_PROVIDER=groq` (free tier) or `LLM_PROVIDER=claude`, then restart.

## Roadmap

1. Backend skeleton + chat + search tool (done)
2. Users, saved chats and saved properties (database, login) (done)
3. Price estimate, analysis, compare, PDF reports (done)
4. Next.js website: login, chat, saved flats, map (done)
5. Docker + Postgres (done), deploy: Neon + Render + Vercel
