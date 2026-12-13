# TripRate — Smart Hotel Rate Comparator

A production-grade, full-stack Hotel Rate Comparator built with **Next.js (TypeScript)**, **Express.js (TypeScript)**, and **Temporal.io Workflows**. TripRate queries two independent hotel supplier APIs in parallel, handles transient failures via Temporal retry policies, enforces a strict 5-second supplier response deadline, supports user-initiated workflow cancellation, and deterministically selects the lowest available hotel rate.

---

## Problem Statement

Travel rate aggregators must query multiple third-party hotel suppliers concurrently. External supplier APIs frequently suffer from:
- Variable latency or multi-second stalls that degrade user experience
- Transient 5xx errors requiring controlled retries with exponential backoff
- Partial availability where one supplier fails or times out while another succeeds
- Empty inventory responses or duplicate rate offers requiring deterministic tie-breaking
- Mid-flight user cancellations that should abort outstanding upstream HTTP calls cleanly

**TripRate** solves these reliability challenges by orchestrating supplier requests inside deterministic **Temporal Workflows** instead of fragile ad-hoc promise chains inside HTTP handlers.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js 15, React 19, TypeScript, Tailwind CSS 3, Lucide React, Zod |
| **Backend API** | Node.js, Express.js 4, TypeScript, Zod, CORS, Temporal Client SDK |
| **Workflow Engine** | Temporal TypeScript SDK (`@temporalio/workflow`, `@temporalio/activity`, `@temporalio/worker`, `@temporalio/client`) |
| **Shared Packages** | TypeScript monorepo (`@hotel-rate-comparator/shared`, `@hotel-rate-comparator/temporal`) |
| **Testing** | Vitest 3, Temporal Testing SDK (`@temporalio/testing`), Supertest, React Testing Library |
| **Infrastructure** | Docker, Docker Compose, Temporal Cloud, Vercel (Frontend), Render / Railway (Backend + Worker) |

---


---

## Project Directory Structure

```text
hotel-rate-comparator/
├── apps/
│   ├── frontend/                # Next.js 15 App Router UI (TripRate)
│   │   ├── app/                 # Layout, global styles, main page
│   │   ├── components/          # Header, SearchForm, BestRateCard, SupplierComparison, FailureStateCard, SearchHistory
│   │   ├── hooks/               # useHotelSearch polling & cancellation hook
│   │   ├── lib/                 # Typed backend REST API client
│   │   └── types/               # Frontend UI state types
│   ├── backend/                 # Express.js REST API + Mock Supplier endpoints
│   │   └── src/
│   │       ├── config/          # Environment parsing
│   │       ├── controllers/     # Search & Supplier HTTP handlers
│   │       ├── middleware/      # Structured logger & centralized error handler
│   │       ├── routes/          # /api/search-hotels, /supplierA/hotels, /supplierB/hotels, /health
│   │       ├── services/        # Temporal Client wrapper & logger
│   │       └── suppliers/       # Mock datasets & configurable failure/delay simulator
│   └── worker/                  # Standalone persistent Temporal Worker
│       └── src/
│           ├── activities/      # fetchSupplierAHotels, fetchSupplierBHotels
│           ├── config/          # Worker environment configuration
│           ├── workflows/       # Workflow entrypoint re-export
│           └── worker.ts        # NativeConnection & Worker runner
├── packages/
│   ├── shared/                  # Shared types, Zod schemas, deterministic rate comparison utils
│   └── temporal/                # Deterministic hotelRateComparisonWorkflow & retry/timeout constants
├── tests/
│   ├── unit/                    # Schema, rate comparison, simulator, and activity unit tests
│   ├── integration/             # Supertest backend API & React Testing Library frontend tests
│   └── workflows/               # Temporal Testing SDK workflow scenario tests (Tests 1-10+)
├── docker/                      # Dockerfiles for backend, worker, and frontend
├── scripts/                     # Local multi-service development runner
├── .env.example                 # Documented environment variables
├── docker-compose.yml           # Local Temporal + Backend + Worker + Frontend stack
├── render.yaml                  # Render Blueprint for Backend web service + Worker background service
├── package.json                 # npm workspaces & root scripts
└── vitest.config.ts             # Unified test configuration
```

---

## Prerequisites

- **Node.js** `>= 20.9.0` (verified on `v20.13.0`)
- **npm** `>= 10.x`
- **Temporal Server** for local end-to-end execution (via Temporal CLI `temporal server start-dev`, Docker Compose, or Temporal Cloud)

---

## Installation

1. Clone the repository and navigate to the project directory:
   ```bash
   cd hotel-rate-comparator
   ```
2. Install all workspace dependencies:
   ```bash
   npm install
   ```
3. Build shared packages (`@hotel-rate-comparator/shared` and `@hotel-rate-comparator/temporal`):
   ```bash
   npm run build:packages
   ```
4. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```



## Running Locally

### Option 1: Temporal CLI + Separate Processes (Recommended for Local Dev)

1. **Start a local Temporal Dev Server**:
   ```bash
   temporal server start-dev
   ```
   Temporal Web UI is available at `http://localhost:8233`.

2. **Run all services together** (or in 3 separate terminals):
   ```bash
   npm run dev
   ```
   Or individually:
   ```bash
   # Terminal 1 — Backend API & Mock Suppliers (http://localhost:4000)
   npm run dev:backend

   # Terminal 2 — Temporal Worker
   npm run dev:worker

   # Terminal 3 — Next.js Frontend (http://localhost:3000)
   npm run dev:frontend
   ```

### Option 2: Docker Compose (Full Stack)

```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:4000`
- Temporal Web UI: `http://localhost:8233`

---

## Simulating Supplier Behaviors

Supplier endpoints support deterministic simulation modes configured via environment variables in `.env`:

- **Supplier A fails twice, then succeeds on attempt 3** (demonstrating Temporal retry policy):
  ```env
  SUPPLIER_A_MODE=fail-n
  SUPPLIER_A_FAIL_ATTEMPTS=2
  ```
- **Supplier B stalls >5s** (demonstrating 5-second SLA deadline + activity cancellation + partial success):
  ```env
  SUPPLIER_B_MODE=timeout
  SUPPLIER_B_TIMEOUT_MS=8000
  ```
- **Supplier returns empty inventory**:
  ```env
  SUPPLIER_A_MODE=empty
  ```
- **Supplier returns HTTP 500 error**:
  ```env
  SUPPLIER_A_MODE=error
  ```

---

## Temporal Reliability Mechanics

### Retries & Non-Retryable Failures
- Supplier activities configure:
  - `initialInterval`: `500ms`
  - `backoffCoefficient`: `2`
  - `maximumInterval`: `2s`
  - `maximumAttempts`: `3`
  - `nonRetryableErrorTypes`: `['NonRetryableSupplierError']`
- Transient 5xx and network errors throw retryable `ApplicationFailure`s, allowing a failing supplier to recover on attempt 3 (~1.5s total) well within the 5-second overall deadline.
- Permanent errors (HTTP 4xx, malformed JSON, negative-only prices) throw `ApplicationFailure.nonRetryable(...)` so Temporal stops immediately without wasting retries.

### Strict 5-Second Deadline & Partial Success
- Each supplier activity runs inside its own child `CancellationScope` raced against a `5000ms` workflow timer alongside `startToCloseTimeout: '5 seconds'` and `scheduleToCloseTimeout: '5 seconds'`.
- If one supplier exceeds 5 seconds, its `CancellationScope` is cancelled (aborting the outbound `fetch` via `Context.current().cancellationSignal`), marked `TIMEOUT`, and the workflow proceeds with the healthy supplier's rates.

### Graceful User Cancellation
- Calling `POST /api/search-hotels/:workflowId/cancel` invokes `handle.cancel()` on Temporal.
- The workflow checks `CancellationScope.current().consideredCancelled` and `isCancellation(err)` so cancellation errors are **never swallowed**—outstanding supplier activities are aborted immediately and the workflow transitions to `CANCELLED`.


---





### `POST /api/search-hotels/:workflowId/cancel`
Requests graceful cancellation of an active workflow. Returns `409 Conflict` if already completed.

### `GET /supplierA/hotels?city=Delhi` & `GET /supplierB/hotels?city=Delhi`
Independent mock supplier endpoints returning structured hotel rate offers.

### `GET /health`
Returns backend health and Temporal server connectivity status.

---

## Testing

```bash
# Run all tests (unit, integration, and Temporal workflow tests)
npm test

# Run unit and integration tests only
npm run test:unit

# Run Temporal workflow tests (TestWorkflowEnvironment)
npm run test:workflow

# Type-check and lint all workspaces
npm run typecheck
npm run lint

# Build all packages and apps for production
npm run build
```

---

## Production Deployment Guide

The repository includes production-ready configurations for **Vercel** (Frontend), **Render** (Backend Web Service + Persistent Worker), and **Temporal Cloud**:

1. **Temporal Cloud**:
   - Create a Temporal Cloud namespace (e.g., `triprate.abc12`) and generate an API key.
   - Note your gRPC endpoint: `<namespace>.<accountId>.tmprl.cloud:7233`.

2. **Backend & Persistent Worker (Render via `render.yaml` or Railway)**:
   - Deploy `render.yaml` as a Render Blueprint (creates `triprate-backend` Web Service and `triprate-temporal-worker` Background Worker — never serverless).
   - Set secret env vars in Render Dashboard:
     - `TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, `TEMPORAL_API_KEY`, `TEMPORAL_TLS=true`
     - `FRONTEND_URL` (your Vercel URL, e.g. `https://triprate.vercel.app`) on `triprate-backend`
     - `API_BASE_URL` (your Render backend URL, e.g. `https://triprate-backend.onrender.com`) on `triprate-temporal-worker`
   - Verify `GET https://<backend-url>/health` returns `"temporal": { "connected": true }`.

3. **Frontend (Vercel)**:
   - Import the repository in Vercel with Root Directory set to `apps/frontend` (or monorepo install `npm install` at root with build command `cd ../.. && npm run build:packages && npm run build --workspace=@hotel-rate-comparator/frontend`).
   - Configure `NEXT_PUBLIC_API_BASE_URL=https://<your-render-backend-url>`.

---

## Known Limitations & Assumptions

- **Mock Inventory**: Supplier A and Supplier B serve deterministic in-memory hotel datasets for demonstration and testability rather than live GDS/OTA feeds.
- **Polling Architecture**: The frontend polls `GET /api/search-hotels/:workflowId` every `400ms` rather than holding open SSE/WebSocket connections, keeping the backend stateless and horizontally scalable.
- **Retry vs 5s Deadline Budget**: Supplier retry backoff (`500ms` + `1000ms`) allows 2 transient failures and a 3rd attempt within the 5-second `scheduleToCloseTimeout` provided each failed attempt responds promptly (<1.5s). Slow/hanging requests (>5s) hit the 5-second SLA deadline and are cancelled instead of retrying beyond 5s.
- **Currency**: Rates default to `INR` across mock datasets, with `formatCurrency` supporting standard ISO currency codes.

