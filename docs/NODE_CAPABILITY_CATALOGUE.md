# AgenticVaradhi 43-Node Capability Catalogue (v0.1.0-rc.2)

This catalogue is the definitive capability classification for all **43** nodes registered in `packages/workflow-studio/src/nodeRegistry.ts`. It strictly distinguishes **36 executable nodes** (backed by distinct runtime handlers in `nodeExecutor.ts`) from **7 planned nodes** (rejected by `validateWorkflowGraph` and `executeSingleWorkflowNode` with `UNSUPPORTED_PLANNED_NODE`).

## Summary Counts

| Classification | Count | Behavior |
| :--- | :---: | :--- |
| **Locally Executable (Deterministic Runtime)** | 30 | Executes completely locally with zero external network calls or paid keys |
| **Simulated-Local / Local-Endpoint Executable** | 6 | Executes locally against synthetic/local fixtures or SSRF-guarded local endpoints (`intel.model_call`, `int.http_api`, `int.mcp_tool`, `int.connector`, `int.agent_discovery`, `int.notification`) |
| **Planned (Non-Executable)** | 7 | Explicitly labeled `Planned` in UI; strictly blocked from execution |
| **Total Registered Nodes** | **43** | Verified by `oaw09c3_completeness_43nodes_independent_workflows.test.ts` |

## Complete 43-Node Matrix

| Category | Node ID | Display Name | Execution Mode | Offline | Required Permission | Verification |
| :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| Triggers | `trigger.manual` | Manual Trigger | Locally executable | Yes | `workflow.execute` | Vitest + Chromium UI |
| Triggers | `trigger.event` | Event Trigger | Locally executable | Yes | `automation.subscribe` | Vitest |
| Triggers | `trigger.schedule` | Scheduled Trigger | **Planned** (future cron daemon) | No | `schedule.manage` | Rejected by test |
| Triggers | `trigger.webhook` | Webhook Trigger | **Planned** (future HTTPS ingress) | No | `webhook.receive` | Rejected by test |
| Triggers | `trigger.file` | File Input | **Planned** (future blob upload) | Yes | `file.read` | Rejected by test |
| Intelligence | `intel.ai_agent` | AI Assistant | Locally executable | Yes | `agent.plan` | Vitest |
| Intelligence | `intel.model_call` | Model Invocation | Simulated-local / BYOK-Ollama | Yes | `provider.invoke` | Vitest |
| Intelligence | `intel.knowledge` | Knowledge Retrieval | Locally executable | Yes | `context.read` | Vitest |
| Intelligence | `intel.classify` | Classification | Locally executable | Yes | `context.classify` | Vitest + Chromium UI |
| Intelligence | `intel.extract` | Information Extraction | Locally executable | Yes | `agent.extract` | Vitest |
| Intelligence | `intel.agent_team` | Agent Team | Locally executable | Yes | `delegation.issue` | Vitest |
| Integrations | `int.http_api` | HTTP API | Simulated-local (SSRF guarded) | No | `integration.http` | Vitest (incl. SSRF block) |
| Integrations | `int.mcp_tool` | MCP Tool | Simulated-local / local MCP | No | `mcp.invoke` | Vitest |
| Integrations | `int.connector` | Connector | Simulated-local | No | `connector.use` | Vitest |
| Integrations | `int.agent_discovery` | Find External Partners | Simulated-local / OAW manifests | Yes | `registry.discover` | Vitest |
| Integrations | `int.notification` | Send Notification | Simulated-local (in-app feed) | Yes | `notifications.emit` | Vitest |
| Integrations | `int.database` | Database Operation | **Planned** (future Postgres adapter) | No | `db.query` | Rejected by test |
| Logic | `logic.condition` | Condition | Locally executable | Yes | `workflow.branch` | Vitest |
| Logic | `logic.switch` | Switch Router | Locally executable | Yes | `workflow.branch` | Vitest (upstream routing) |
| Logic | `logic.parallel` | Parallel Execution | Locally executable | Yes | `workflow.parallel` | Vitest |
| Logic | `logic.merge` | Merge Results | Locally executable | Yes | `workflow.merge` | Vitest |
| Logic | `logic.transform` | Transform Data | Locally executable | Yes | `workflow.transform` | Vitest |
| Logic | `logic.loop` | Bounded Loop | **Planned** (future batch cursor) | Yes | `workflow.loop` | Rejected by test |
| Logic | `logic.subworkflow` | Sub-Workflow | **Planned** (future nested runner) | Yes | `workflow.invoke` | Rejected by test |
| Governance | `gov.policy` | Enforce Safety Rules | Locally executable | Yes | `policy.evaluate` | Vitest |
| Governance | `gov.approval` | Human Approval | Locally executable | Yes | `consent.request` | Vitest (pause + approve) |
| Governance | `gov.budget` | Budget Limit | Locally executable | Yes | `budget.reserve` | Vitest |
| Governance | `gov.role_scope` | Role & Scope Check | Locally executable | Yes | `role.verify` | Vitest |
| Governance | `gov.lease` | Temporary Permission | Locally executable | Yes | `lease.issue` | Vitest |
| Governance | `gov.context` | Context & Privacy Guard | Locally executable | Yes | `context.disclose` | Vitest |
| Governance | `gov.risk` | Threat & Injection Guard | Locally executable | Yes | `risk.inspect` | Vitest + Chromium UI |
| Governance | `gov.trust` | Trust Verification | Locally executable | Yes | `trust.verify` | Vitest |
| Reliability | `rel.retry` | Safe Retry | Locally executable | Yes | `workflow.retry` | Vitest |
| Reliability | `rel.timeout` | Timeout Guard | Locally executable | Yes | `workflow.timeout` | Vitest |
| Reliability | `rel.fallback` | Alternative Path | Locally executable | Yes | `recovery.plan` | Vitest |
| Reliability | `rel.recovery` | Safe Recovery | Locally executable | Yes | `recovery.execute` | Vitest |
| Reliability | `rel.offline_queue` | Offline Queue | Locally executable | Yes | `offline.queue` | Vitest |
| Reliability | `rel.sync` | Reconnect Sync | Locally executable | Yes | `offline.sync` | Vitest |
| Outputs | `out.report` | Business Summary Report | Locally executable | Yes | `evidence.record` | Vitest + Chromium UI |
| Outputs | `out.notification` | Outcome Alert | Locally executable | Yes | `notifications.emit` | Vitest |
| Outputs | `out.structured` | Structured Response | Locally executable | Yes | `workflow.output` | Vitest + Chromium UI |
| Outputs | `out.result` | Workflow Result | Locally executable | Yes | `evidence.record` | Vitest |
| Outputs | `out.file_export` | File Export | **Planned** (future object storage) | No | `file.export` | Rejected by test |

## Future Roadmap for the 7 Planned Nodes
- `trigger.schedule`: Vercel Schedules / self-hosted cron worker invoking canonical workflow runner.
- `trigger.webhook`: Public HTTPS ingress handler with HMAC signature verification and replay protection.
- `trigger.file` / `out.file_export`: S3-compatible / Vercel Blob storage adapter with MIME/size guards.
- `int.database`: Parameterized PostgreSQL/Neon adapter with read/write capability lease attenuation.
- `logic.loop` / `logic.subworkflow`: Bounded cursor iterator (`maxIterations <= 50`) and depth-bounded nested workflow invocations (`maxDepth <= 3`).
