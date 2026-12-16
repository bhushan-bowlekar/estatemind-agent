# EstateMind Agent: AI Property Assistant for Mumbai

## Goal
Searching property portals is slow, and buyers rarely know if a price is fair. EstateMind lets you **ask in plain English** and get real answers:

- *"2 BHK in Thane under 1.5 Cr"* → matching flats as cards on a map
- *"Is the 2nd one a good deal?"* → fair / overpriced / underpriced, with rent and yield
- *"Compare the first three"* → side-by-side table with a winner for each feature

**Live website:** https://estatemind-agent.vercel.app (free servers, so the first answer can take about a minute)

<p align="center">
  <img src="images/chat_search.png" alt="Chat with flat cards and map" width="90%" />
</p>

The prices and similar flats come from my ML project, [rebuild_estatemind_copilot](https://github.com/bhushan-bowlekar/rebuild_estatemind_copilot). This repo has **no ML model**: it calls that project's API.

---

## How it works

<p align="center">
  <img src="images/architecture.png" alt="Architecture" width="90%" />
</p>

1. You type a question on the **website** (Next.js).
2. The **agent API** (FastAPI + LangGraph) gives it to the **LLM** (Groq).
3. The LLM decides which **tool** it needs. The tool calls the **ML API** for real flats and prices.
4. **Python works out the numbers**, and the LLM only explains them in plain words.
5. The chat is saved in **Postgres**, so you can come back to it later.

### The agent loop

<p align="center">
  <img src="images/agent_loop.png" alt="Agent loop" width="90%" />
</p>

A plain chatbot can only talk. An **agent** can also act: it calls a tool, reads the result, and calls another tool if needed before answering.

| Tool | What it does | Uses |
|---|---|---|
| `search_properties` | Find flats that match your filters | ML `/recommend` |
| `estimate_price` | Fair price from city, location, BHK, area | ML `/estimate` |
| `analyze_property` | Is this flat a good deal? Rent and yield | ML `/estimate` + Python |
| `compare_properties` | 2–4 flats side by side, winner per feature | Python |
| `list_saved_properties` | Your saved flats | Database |
| `show_flats` | Exact flats picked on the insights page | ML `/flats` |

Each tool returns two things: a **short text for the LLM** (fewer tokens, lower cost) and the **full data for the website** (cards, tables, maps).

---

## Keeping the AI honest
LLMs are good with words but unreliable with numbers, so the AI is never allowed to invent flats or prices.

- **All numbers come from code**: the verdict (outside the model's likely price range, about ±17%, = over/underpriced), rent, yield and comparison winners are computed in `src/analysis.py`.
- **Cheapest / largest / lowest ₹ per sqft** are computed in Python and given to the LLM. Before this, the AI once called a ₹1.08 Cr flat "the cheapest" when a ₹58 L flat was in the list.
- **Picked flats are always shown**: if a message carries flat IDs, a graph step calls `show_flats` before the LLM, so it cannot search for different flats instead.
- **Prompt rules**: answer only from tool results, never judge a price without a tool, never show internal IDs.

---

## Features

**Chat:** answers with flat cards, estimate and analysis cards, a comparison table, and a **PDF report** download.

<p align="center">
  <img src="images/analysis_compare.png" alt="Analysis and comparison" width="90%" />
</p>

**Market insights:** 10 linked charts (prices by area, size vs price, ready vs under construction, budget sliders). Click a bar or dot and those exact flats open in your "Market insights" chat.

<p align="center">
  <img src="images/insights.png" alt="Market insights page" width="90%" />
</p>

**Saved flats:** a map with numbered pins, Analyze / Compare in one click, and Remove with undo.

<p align="center">
  <img src="images/saved_map.png" alt="Saved flats with map" width="90%" />
</p>

**PDF report:** every analysis and comparison card has a PDF button that downloads a one-page report.

<p align="center">
  <img src="images/pdf_report.png" alt="PDF report" width="50%" />
</p>

**Accounts:** sign up and log in. Each user only sees their own chats and saved flats.

---

## Results

| Check | Result |
|---|---|
| Automated tests | **100+ tests** with a fake LLM and fake ML API (free, fast, same result every run) |
| Price check | Kharghar 2 BHK, 650 sqft → **0.89 Cr** estimate |
| Deal check | a listed flat came out **34% underpriced** against the estimate |
| Picked flats | after the `show_flats` fix, the exact picked flats are shown every time |
| Chats after redeploy | still there (stored in Postgres, not on the server disk) |

**Observation**

The agent answers with real listings and real numbers, never made-up ones. Moving the maths and the "picked flats" decision out of the LLM into code fixed every wrong answer I found while testing the live site.

---

## Production details

| Part | Where | Why |
|---|---|---|
| Website | Vercel | built for Next.js, preview site for every pull request |
| Agent API | Render (Docker) | free; deploys only after CI passes |
| Database | Neon Postgres | free; chats survive restarts |
| LLM | Groq `gpt-oss-120b` | fast and free; switches to `gpt-oss-20b` when the daily limit is hit |

- **Login:** passwords hashed with bcrypt, JWT tokens.
- **Rate limit:** 20 messages per 10 minutes per user, so one person can't use up the free LLM quota.
- **CI (GitHub Actions):** backend tests with a real Postgres, website lint + type check + build, and a Docker build with a health check.
- **Secrets** live only in `.env` (git-ignored) and the hosting dashboards.

---

## How to run

```bash
python -m venv myenv
myenv\Scripts\activate
pip install -r requirements-dev.txt
copy .env.example .env               # add GROQ_API_KEY and JWT_SECRET
uvicorn src.api.main:app --reload    # API at http://localhost:8000/docs
pytest tests -v
```

Website, in a second terminal:

```bash
cd frontend
npm install
copy .env.example .env.local         # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                          # http://localhost:3000
```

Or run everything (Postgres + API + website) with `docker compose up --build`.

---

## Project structure

```
estatemind-agent/
├── src/
│   ├── api/            # FastAPI: auth, chat, threads, saved flats, PDF reports
│   ├── graph/          # LangGraph agent: workflow.py, tools.py, history.py
│   ├── llm/            # Groq / Claude provider and the system prompt
│   ├── clients/        # HTTP client for the ML API
│   ├── reports/        # PDF layouts (reportlab)
│   └── analysis.py     # verdict, rent, yield, winners (plain Python)
├── frontend/           # Next.js website: chat, insights, saved flats
├── scripts/            # build_insights_data.py (data for the insights page)
├── tests/              # 100+ tests (run in CI)
├── Dockerfile, docker-compose.yml
└── .github/workflows/ci.yaml
```

---

## Possible next steps
- Stream answers word by word instead of waiting for the full reply.
- Add real photos of flats.
- Measure answer quality with a fixed set of test questions.
