# Context Flight-Deck

<div align="center">

![Context Flight-Deck Banner](https://img.shields.io/badge/Context%20Flight--Deck-v0.1.0-06b6d4?style=for-the-badge&logo=airplayaudio&logoColor=white)

**High-contrast telemetry flight-deck for context-mode + OpenCode**  
*Local. Zero telemetry. Instant insights.*

[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178c6?logo=typescript&logoColor=white)](https://typescriptlang.org)
[![Fastify](https://img.shields.io/badge/Fastify-4.28-000000?logo=fastify&logoColor=white)](https://fastify.io)
[![SQLite](https://img.shields.io/badge/SQLite-FTS5-003b57?logo=sqlite&logoColor=white)](https://sqlite.org)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)

</div>

---

## 🎯 Overview

Context Flight-Deck is a local-first, zero-telemetry web dashboard that connects to your **context-mode** SQLite database and visualizes exactly how much context your AI coding sessions are burning — and where the bloat lives.

Built for **OpenCode** (via context-mode's in-process adapter), it gives you a real-time flight deck: KPI strip, tool-call stream, noise-culprit leaderboard, searchable trimmed-output inspector, and live noise-rule evaluator — all in a single HTML file served by a lightweight Fastify API.

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| **KPI Strip** | Live Raw bytes / Kept bytes / Savings % / Call count — updates every 30s |
| **LIVE/DEMO Toggle** | Switch between real context-mode data and built-in demo fixtures instantly |
| **Tool-Call Stream** | 200 most recent calls with color-coded bytes, savings %, status badges — click to inspect |
| **Noise Culprit Leaderboard** | Ranked by total raw output, avg savings %, worst single call |
| **Search & Inspect** | FTS5-powered search (with LIKE fallback) → click result opens side-panel detail inspector |
| **Call Detail Inspector** | Raw vs Kept vs Returned bytes, full trimmed body (5KB), all metadata |
| **Noise Rules** | 8 built-in patterns (lock files, build output, node_modules, logs…) with trim/drop/redirect actions |
| **Rule Evaluator** | POST `/api/noise-rules/evaluate` — test any payload against rules live |
| **One-Click Exports** | JSON (stream, bloat, sessions, rules) + Markdown (rules report) |
| **Zero Telemetry** | No external calls, no analytics, no tracking — runs entirely on localhost |

---

## 📸 Screenshots

### Overview — KPI Strip, Tool-Call Stream, Bloat Culprits, Search & Rules
![Overview](docs/screenshot-overview.png)

*The full flight deck: live KPI strip (Raw/Kept/Savings/Calls), LIVE/DEMO toggle, tool-call stream with 200 recent calls (color-coded bytes, savings %, status badges), noise culprit leaderboard ranked by total raw output, searchable inspector with FTS5, and noise rules with toggle switches.*

---

### Inspector — Searchable Trimmed-Output & Call Detail Panel
![Inspector](docs/screenshot-inspector.png)

*Search for "inspect" → results table → click row opens right-side detail panel showing raw vs kept vs returned bytes, savings %, full trimmed body (5KB), and all metadata (session, worktree, agent, timestamps, call ID).*

---

### Noise Rules — Live Rule List with Evaluator & Exports
![Noise Rules](docs/screenshot-rules.png)

*8 built-in noise rules (lock files, build output, node_modules, logs…) with pattern, threshold, action badge (trim/drop/redirect), toggle switch, and description. One-click Markdown/JSON export. POST `/api/noise-rules/evaluate` tests any payload live.*

---

## 🚀 Quickstart

### Prerequisites
- **Node.js ≥ 24.15.0** (context-mode requirement)
- **OpenCode** with context-mode plugin installed
- **context-mode** installed and configured for OpenCode:
  ```bash
  npm install -g context-mode
  context-mode setup --agents opencode --yes
  ```

### Install & Run
```bash
# Clone
git clone https://github.com/<your-org>/context-flightdeck.git
cd context-flightdeck

# Install deps (better-sqlite3 uses sql.js WASM fallback on Windows without VS Build Tools)
npm install --ignore-scripts

# Start server (port 3000)
npm run dev

# Open dashboard
open http://127.0.0.1:3000
```

### Usage
1. Run your OpenCode session — context-mode automatically captures tool calls to `~/.context-mode/projects/<hash>/context.db`
2. Open **Context Flight-Deck** — it auto-discovers the latest project database
3. Toggle **LIVE** (real data) / **DEMO** (built-in fixtures) in the header
4. Click any tool call → detail panel opens with raw/kept/returned bytes + trimmed body
5. Search for "inspect", "build", "grep"… → results table → click to inspect
6. Review **Noise Rules** → export Markdown report for your team

---

## 🏗 Architecture

```
context-flightdeck/
├── public/
│   └── index.html          # Single-file dashboard (ES module, zero deps)
├── server/
│   ├── index.ts            # Fastify + @fastify/static
│   ├── routes.ts           # All /api/* endpoints
│   ├── db.ts               # SQLite reader (better-sqlite3 → sql.js fallback)
│   └── types.ts            # Shared TypeScript interfaces
├── fixtures/
│   ├── demo-data.ts        # Demo sessions/calls for empty state
│   └── noise-rules.ts      # 8 built-in noise rules + evaluator
├── docs/
│   ├── screenshot-overview.png
│   ├── screenshot-inspector.png
│   └── screenshot-rules.png
├── package.json
└── tsconfig.json
```

### API Endpoints
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/stats/summary` | KPI summary (raw/kept/savings/calls) |
| GET | `/api/calls?limit=200&session_id=` | Tool-call stream |
| GET | `/api/bloat?limit=20&session_id=` | Noise culprit leaderboard |
| GET | `/api/search?query=&session_id=&limit=50` | FTS5 search |
| GET | `/api/calls/:seq` | Full call detail |
| GET | `/api/sessions` | All sessions with metrics |
| GET | `/api/noise-rules` | Rule definitions |
| POST | `/api/noise-rules/evaluate` | Live rule evaluator |
| GET | `/api/db-info` | Table list + row counts |

---

## 🔧 Configuration

| Env Var | Default | Description |
|---------|---------|-------------|
| `PORT` | `3000` | HTTP port |
| `HOST` | `127.0.0.1` | Bind address |

Context-mode data path is auto-discovered: `~/.context-mode/projects/<hash>/context.db`

---

## 🧪 Demo Mode

No live OpenCode session? Click **DEMO** in the header to explore with built-in fixtures:
- 2 sessions (47 + 23 calls)
- Realistic bloat: `cat package-lock.json` (1.2MB → 2KB), `npm run build` (892KB → 45KB), `ls -laR node_modules` (312KB → 9KB)
- All API endpoints return demo data with `"demo": true` flag

---

## 📦 Tech Stack

- **Runtime**: Node.js 24+ (ESM, TypeScript 5.5)
- **Server**: Fastify 4 + @fastify/static
- **Database**: better-sqlite3 (native) → sql.js (WASM fallback)
- **Search**: SQLite FTS5 (chunks_content virtual table) with LIKE fallback
- **Frontend**: Vanilla ES module, JetBrains Mono + Space Grotesk, CSS custom properties
- **Screenshots**: Playwright Chromium (headless)

---

## 📄 License

MIT — see [LICENSE](LICENSE)

---

## 🙏 Credits

- Built on **[context-mode](https://github.com/mksglu/context-mode)** by @mksglu
- Designed for **OpenCode** — the AI-native coding agent
- Fonts: [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) + [Space Grotesk](https://github.com/floriankarsten/space-grotesk)

---

<div align="center">

**Context Flight-Deck** — *See what your context window sees.*

</div>