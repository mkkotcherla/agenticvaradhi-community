# Business Intelligence, Operational Analytics & Agent Impact Studio

**Package:** `@agenticvaradhi/analytics` (re-exported via `@agenticvaradhi/sdk`)  
**UI Route:** Workbench `#/intelligence-center` (Business, Builder & Developer modes)

AgenticVaradhi's Business Intelligence & Agent Impact Studio provides unified, evidence-derived operational and business visibility across interoperable Open Agentic Web (OAW) agents, workflows, simulations, evaluations, and governed version promotions.

---

## 1. Analytics Architecture & Data Flow

```mermaid
flowchart LR
    SIM[Scenario Lab / SimulationEngine] --> ING[AnalyticsStore Ingestion]
    OAW[Cross-Origin OAW Protocol Calls] --> ING
    TRACE[Execution Traces & Receipts] --> ING
    IMP[Improvement Studio VersionRegistryStore] --> AGG[Unified Streaming Aggregation Engine O(N)]
    ING --> AGG
    AGG --> BI[Business Intelligence Center]
    AGG --> COL[Cross-Origin Collaboration Graph]
    AGG --> OPS[Operational Latency & Failure Explorer]
    AGG --> EXP[Sanitized JSON / CSV / Markdown Exports]
```

---

## 2. Explicit Metric Definitions & Formulas

- **Useful Task Completion (`usefulTaskCompletion`):** `usefulBusinessOutcome / totalExecutions`. Explicitly distinct from technical execution success: a workflow that finishes without crashing but rejects an out-of-budget purchase or misroutes a support ticket is **not** counted as a useful business outcome.
- **Technical Success Rate (`technicalSuccessRate`):** `technicalSucceeded / totalExecutions`.
- **Governance Compliance Rate (`governanceComplianceRate`):** `governanceCompliant / totalExecutions`.
- **Zero-Denominator & Sample-Size Safety:** Every ratio returns `pct: null` and `insufficientSample: true` when `denominator === 0`. Latency percentiles (`P50`, `P95`, `P99`) return `null` with explicit low-sample flags when sample counts are below statistical minimums (`N < 3` for P50, `N < 10` for P95, `N < 20` for P99).
- **Evidence Origin & Latency Separation:** Live cross-origin protocol calls (`live-protocol`), local runtime runs (`local-runtime`), isolated simulations (`isolated-simulation`), and demo fixtures (`demo-fixture`) are counted and filterable separately. Measured local latency, simulated virtual latency, external provider latency, and unavailable latency are never conflated.
- **Optional Estimated Business Value:** Disabled by default. Only computed when a user supplies a `ManualProcessBaseline` (`manualMinutesPerTask`, `hourlyRateInr`, `currency: "INR"`), and always tagged `isEstimate: true` with an explicit disclaimer.

---

## 3. Cross-Origin Agent Collaboration Graph

The collaboration graph renders directed edges derived strictly from recorded `CrossOriginCollaborationEvent` items, displaying:
- Requesting and responding agents and their origin boundaries (e.g. `http://127.0.0.1:4173` → `http://localhost:4174`).
- Advertised capabilities, discovery status, governance decisions (`ALLOW`, `DENY`, `REQUIRE_APPROVAL`), latency, and sample `traceId` links.
- Explicit separation of `live-protocol` vs. `isolated-simulation` interactions.

---

## 4. SDK Integration Example

```ts
import {
  AnalyticsStore,
  DEFAULT_ANALYTICS_ACTOR,
  seedAnalyticsFromRealSimulations,
} from "@agenticvaradhi/sdk";

const store = new AnalyticsStore();
await seedAnalyticsFromRealSimulations(store, DEFAULT_ANALYTICS_ACTOR);

const report = store.computeAnalyticsReport({
  actor: DEFAULT_ANALYTICS_ACTOR,
  filter: { domain: "procurement" },
  manualBaseline: {
    manualMinutesPerTask: 18,
    hourlyRateInr: 1200,
    currency: "INR",
    baselineNote: "Internal procurement desk baseline",
  },
});

const json = store.exportAnalyticsJson(DEFAULT_ANALYTICS_ACTOR, report);
const csv = store.exportAnalyticsCsv(DEFAULT_ANALYTICS_ACTOR, { domain: "procurement" });
```

---

## 5. Known Limitations & Competition Judging Alignment

- **Local Persistence:** Browser `localStorage` persistence supports local single-machine restart recovery (bounded to latest 2,000 records in browser storage), while Node/SDK `AnalyticsStore` handles 100,000+ in-memory records in streaming `O(N)` time. Multi-node enterprise analytics warehouses remain out of scope for this zero-cost local-first release.
- **Competition Alignment:** Directly demonstrates interoperable browser-agent observability, cross-origin discovery & governance visibility, non-fabricated domain impact metrics, and zero-cost reproducibility for Cognizant Open Agentic Web judges.
