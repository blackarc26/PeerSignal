# PeerSignal

> Turn any question about human behavior into structured emotional intelligence — scraped from real people on X (Twitter), analyzed by GPT.

PeerSignal is a full-stack research tool that automates the entire qualitative research loop: **scraping → AI analysis → interactive dashboard → exportable report**. Give it a topic and a goal; it handles the rest.

---

## Screenshots

**Step 1 — Describe what you want to research**
<img src="screenshots/new-research.png" width="100%" alt="New research modal" />

**Step 2 — Watch it scrape X in real time, query by query**
<img src="screenshots/researching.png" width="100%" alt="Research running with live query tracker" />

**Step 3 — Explore top reasons, emotions, and insights**
<img src="screenshots/dashboard-insights.png" width="100%" alt="Dashboard insights view" />

**Step 4 — Drill into metrics: tweet volume, keyword breakdown, reply network**
<img src="screenshots/dashboard-metrics.png" width="100%" alt="Dashboard metrics view" />

---

## What it does

1. **Query generation** — Describe your research topic in plain English. GPT drafts a set of targeted search queries optimized for finding personal-experience tweets.
2. **Stealth scraping** — A Playwright-based crawler (with stealth plugin) collects tweets from X's search across all generated queries, with rate-limit-aware delays and auto-broadening for low-yield queries.
3. **GPT analysis** — Every tweet runs through a structured GPT pipeline that extracts: emotion, sentiment, intensity, root-cause insight, unmet opportunity, follow-up question, and key phrases — using OpenAI's JSON Schema mode for guaranteed structure.
4. **Interactive dashboard** — A React app visualizes the results: filter by emotion, sentiment, confidence, or first-person only; explore reason clusters; view opportunities grouped by theme; export a `.docx` report.

---

## Architecture

```
PeerSignal/
├── Twitter_insights/        # Node.js scraper + GPT pipeline (runs separately)
│   ├── src/
│   │   ├── crawl.ts         # Playwright stealth crawler
│   │   ├── research/
│   │   │   ├── collect.ts   # Multi-query collector (rate-aware, resumable)
│   │   │   ├── analyze.ts   # GPT analysis with concurrency pool
│   │   │   ├── merge.ts     # Dedup & merge per-query CSVs
│   │   │   ├── generate-queries.ts
│   │   │   ├── cluster.ts   # Reason-category clustering
│   │   │   ├── expand.ts    # Snowball expansion pass
│   │   │   └── analysis-schema.ts  # OpenAI JSON schema + system prompt
│   │   └── tweets-data/     # Output: CSV + JSON sessions
│   └── package.json
│
└── src/                     # React + Vite frontend
    ├── components/
    │   ├── ResearchModal.tsx # 4-step flow: inputs → review → running → done
    │   ├── Dashboard.tsx     # Tabs: Insights / Metrics
    │   ├── InsightsView.tsx  # Tweet cards with emotion/sentiment/opportunity
    │   ├── MetricsView.tsx   # Recharts: emotion dist, sentiment dist, KPIs
    │   ├── History.tsx       # Browse past research sessions
    │   └── ReportButton.tsx  # Export to .docx
    ├── context/
    │   ├── DataContext.tsx   # Loads session data, exposes tweets + insights
    │   └── SettingsContext.tsx
    └── lib/
        ├── insights.ts      # Filter logic, KPI calculation, opportunity grouping
        └── types.ts         # Shared TypeScript interfaces
```

---

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4 |
| Charts | Recharts |
| Report export | `docx` |
| Scraper | Playwright + `playwright-extra` stealth plugin |
| AI | OpenAI API (structured JSON outputs via JSON Schema mode) |
| Data | File-based sessions (CSV + JSON) — no database required |

---

## Research pipeline

```
User input (topic + goal)
        │
        ▼
  GPT: generate queries
        │
        ▼
  User reviews & edits queries
        │
        ▼
  Playwright scraper
  ├── per-query CSV files
  ├── auto-broadening if yield < MIN_YIELD
  └── dedup merge → dataset.csv
        │
        ▼
  GPT analysis (concurrent, resumable)
  ├── emotion + sentiment + intensity
  ├── reason + reason_category (aggregatable)
  ├── insight + impact + opportunity
  └── analyzed.json + analyzed.csv
        │
        ▼
  React dashboard
  ├── InsightsView (filterable tweet cards)
  ├── MetricsView (charts + KPIs)
  └── Export → .docx report
```

---

## GPT analysis schema

Each tweet is analyzed against a strict JSON schema (no hallucination risk). Fields returned per tweet:

| Field | Type | Description |
|---|---|---|
| `relevant` | boolean | Is this tweet actually about the topic? |
| `personal_experience` | boolean | First-person lived experience? |
| `reason` | string | What answer does this tweet give to the research question? |
| `reason_category` | string | Canonical short label for aggregation (e.g. "too busy") |
| `emotion` | enum | One of 15 emotions (loneliness, anxiety, joy…) |
| `sentiment` | enum | positive / negative / neutral / mixed |
| `intensity` | 0–1 | Strength of expressed emotion |
| `insight` | string | Root cause beneath the surface |
| `opportunity` | string | Unmet emotional need this reveals |
| `follow_up_question` | string | Tweet-specific empathetic follow-up |
| `confidence` | 0–1 | Model certainty |

---

## Setup

### 1. Frontend

```bash
npm install
npm run dev
```

Requires a backend serving `/api/research/*` — provided by `vite-plugin-research.ts` in dev mode.

### 2. Scraper + pipeline

```bash
cd Twitter_insights
npm install
npx playwright install chromium
```

Create `Twitter_insights/.env`:

```env
DEV_ACCESS_TOKEN=your_twitter_auth_token   # from browser devtools → cookies → auth_token
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini                   # or gpt-4o
```

Run the pipeline manually:

```bash
npm run collect    # scrape tweets → dataset.csv
npm run analyze    # GPT analysis → analyzed.json
```

Or trigger everything from the dashboard UI via **New Research**.

---

## Environment variables

| Variable | Where | Required | Description |
|---|---|---|---|
| `DEV_ACCESS_TOKEN` | `Twitter_insights/.env` | Yes | Twitter `auth_token` cookie |
| `OPENAI_API_KEY` | `Twitter_insights/.env` | Yes | OpenAI API key |
| `OPENAI_MODEL` | `Twitter_insights/.env` | No | Default: `gpt-4o-mini` |
| `ANALYZE_CONCURRENCY` | env | No | Parallel GPT calls (default: 5) |
| `TARGET_PER_QUERY` | env | No | Tweets to collect per query (default: 30) |
| `DELAY_BETWEEN_QUERIES_SECONDS` | env | No | Scrape pacing (default: 20) |

---

## Key design decisions

- **No Twitter API** — Uses browser-session scraping via Playwright stealth so there's no API tier limit or approval process.
- **Resumable everywhere** — Both the collector and analyzer skip already-processed items, so interrupted runs continue from where they left off.
- **Structured AI outputs** — OpenAI's `json_schema` response format enforces the analysis contract at the model level, eliminating parse failures.
- **File-based storage** — Sessions live as CSV + JSON files. No database setup required; easy to inspect, version, or share raw data.
- **Human-in-the-loop** — GPT suggests queries, but the user approves and edits them before any scraping begins.
