# Mock-Grid ⚡

A local, zero-dependency API-testing sandbox for multi-agent LLM loops. Record real third-party API traffic once, then replay it deterministically. Test your agent loops for **$0** and **without rate limits or network latency**.

---

## Features
- **Zero-Dependency SQLite Layer**: Uses Node.js's built-in `node:sqlite` (v22.5.0+) – no native C++ compiler or `node-gyp` setup required on dev machines.
- **Two-Stage Matching Engine**:
  1. **Exact Hash Match**: Fast, deterministic SHA-256 matching with key-sorted JSON body normalization.
  2. **Structural Schema Match**: A fallback Jaccard-coefficient similarity metric for LLM payloads. Compares deep dot-notation schema keys (e.g. `messages.role`, `messages.content`) rather than exact content, allowing replay to succeed even when the LLM rephrases its output!
- **Dynamic fetch Interceptor**: Monkeypatches `globalThis.fetch` cleanly. No modifications are needed in your agent's code.
- **Micro-Animated Dashboard**: Next.js 16 + React 19 visual dashboard showing cost avoided, latency saved, hit rate, and live request logs.
- **Animated Spoke-to-Hub Agent Graph**: A visual spoke-to-hub toggle representing requests routing to external nodes (Record) vs. folding inward to Mock-Grid (Replay).

---

## Project Structure
```
mock-grid/
├── interceptor/
│   ├── proxy.ts          # global fetch monkeypatch
│   ├── store.ts          # node:sqlite storage engine
│   ├── matcher.ts        # exact + structural matching logic
│   └── events.ts         # SSE event broadcaster & HTTP bridge
├── shared/
│   ├── types.ts          # Canonical TS interfaces
│   ├── config.ts         # Environment settings
│   └── logger.ts         # namespaced console logger
├── dashboard/            # Next.js 16 app
│   ├── app/              # pages & API routes
│   └── components/       # AgentGraph, CostLedger, EventLog
├── cli/
│   └── mockgrid.ts       # mockgrid commands
└── data/
    └── sessions.db       # local SQLite database
```

---

## Getting Started

### 1. Install Dependencies
Make sure you are using Node.js v22.5.0 or later.
```bash
pnpm install
```

### 2. Start the Dashboard
Runs on `http://localhost:3000`.
```bash
pnpm dev
```

### 3. Record a Session
Run your agent script using the `record` command. Mock-Grid will execute the script, call the real APIs, and write request/response pairs to the database under a session ID.
```bash
pnpm mockgrid record data/demo-agent.ts structural-session
```

### 4. Replay the Session
Run the same script under `replay` using the recorded session ID. Network calls will bypass the real internet and serve immediately from the SQLite store.
```bash
pnpm mockgrid replay data/demo-agent.ts structural-session
```

---

## CLI Options
```bash
pnpm mockgrid status          # View all recorded sessions, call counts, and saved cost.
pnpm mockgrid clear [session] # Wipe recorded session data.
pnpm mockgrid clear           # Wipe all session data.
```

---

## Configuration (`.env`)
Create a `.env` in the root folder to customize settings:
- `MOCKGRID_MODE`: Default startup mode (`record` | `replay`).
- `MOCKGRID_SIMILARITY_THRESHOLD`: Key similarity Jaccard coefficient threshold (default `0.7`).
- `MOCKGRID_CHARS_PER_TOKEN`: Heuristic for LLM token estimations (default `4`).
- `MOCKGRID_LLM_COST_PER_1K_TOKENS`: Price reference in USD for avoided cost tracking (default `0.003`).

---

## V2.0 Intelligent Gateway Extensions

Mock-Grid V2.0 introduces enterprise-grade API gateway infrastructure:

### 1. Intelligent Request Normalizer
Standardizes dynamic values in request URLs and JSON bodies before matching and embedding:
- Redacts **UUIDs**, **ISO Dates**, and **Unix Timestamps**.
- Masks tracking queries, JWT tokens, and OAuth authorization parameters.
- Recursively traverses JSON structures to mask dynamic values while keeping structural keys intact.

### 2. Weighted Hybrid Matcher
A multi-layered weighted index score:
- **HTTP Method**: Direct match required (score 0.0 on mismatch).
- **URL Path**: Weight 35%.
- **Request Body Cosine Similarity**: Weight 25%.
- **JSON Structure Keys**: Weight 10%.
- **Query Parameter Similarity**: Weight 10%.
- **Header Similarity**: Weight 10% (ignores authorization tokens).
- **Session Alignment**: Weight 5%.
- **Sequence Index Position**: Weight 5%.

### 3. Self-Learning Confidence Engine
Matches automatically auto-tune themselves based on actions taken in the Cache Manager:
- **Positive feedback (Manual Approve/Edit)**: Lowers the endpoint threshold (default 0.75, bounds 0.50 to 0.98) by `0.02` per event.
- **Negative feedback (Reject/Delete)**: Raises the threshold by `0.05` per event.

### 4. Drift Detection Auditor
Detects when external APIs update their response structures, alerting developers instantly:
- Audits live responses against stored database structures.
- Alerts on **Status code mismatches**, **Missing keys**, and **Value type shifts** (Severity: Red).
- Alerts on **Extra keys** or **Latency regressions** (Severity: Yellow).

### 5. Security and Payload Encryption
- Implements **AES-256-GCM** encryption for cached response payloads before writing them to the SQLite database.
- Scrubs credit cards, passwords, CVVs, API keys, and authorization bearer tokens from all logs.

### 6. Time Travel Debugger & Observability Waterfall Tracing
- Step through agent request timelines with full headers, body diffs, and exact token counts.
- Inspect complete distributed tracing spans (Interception $\rightarrow$ Cache DB Lookup $\rightarrow$ Normalizer $\rightarrow$ Embeddings) visually on a latency waterfall chart.

