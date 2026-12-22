# Co-Thinker × ContextGate Guardian (Atlassian Forge)

Unified **cognitive sensemaking** (`Co-Thinker v3`) and **fail-closed AI governance** (`ContextGate Guardian`) built natively on **Atlassian Forge** for **Codegeist 2026**.

## Capabilities & Forge Modules

- **Jira Issue Panel (`jira:issuePanel`)**: Reads live Jira issue context, auto-selects among 10 mental models (Coworker, Cynefin, 5 Whys, Inversion, First Principles, Second-Order Thinking, Pareto 80/20, Ladder of Inference, OODA Loop, Prompt Architect — with Serbian/English diacritic-safe scoring), runs 4-stage fail-closed ContextGate Guardian checks, executes a 5-role Consensus Debate, posts **guarded Jira comments** (blocking CRITICAL risks & redacting secrets), and publishes **Confluence ADR pages**.
- **Project Policy Console (`jira:projectPage`)**: Telemetry dashboard, custom `PolicyRule` CRUD in Forge KVS, live sandbox evaluator, Co-Thinker persistent memory manager, and JudgeGuard JSON Schema export.
- **Confluence Content Byline (`confluence:contentBylineItem`)**: Reviews Confluence pages through Co-Thinker mental models and flags exposed secrets or risky instructions.
- **Rovo Agent (`rovo:agent`) + 2 Skills (`rovo:skill`)**: Native `Co-Thinker Guardian` Rovo teammate bundling `cognitive-sensemaking` and `contextgate-guardrail` playbooks (`SKILL.md` + `references/`).
- **Atlassian Forge MCP Server (`rovo:mcp`)**: Exposes 7 real `action` tools (`cothink-analyze-issue`, `contextgate-evaluate`, `contextgate-debate-decision`, `contextgate-audit-history`, `cothink-post-guarded-comment`, `cothink-create-confluence-adr`, `cothink-list-memory`) to Rovo Studio and external MCP clients.
- **Automated Background Trigger (`trigger`)**: Scans `avi:jira:created:issue` and `avi:jira:updated:issue` events with SHA-256 deduplication, logs immutable audit entries to Forge KVS, and posts an alert comment on `CRITICAL` violations.

## Zero Paid Forge LLM APIs

No paid Forge LLM APIs are enabled. The app works out-of-the-box using:
1. Native Rovo Agent reasoning (via `rovo:agent` / `rovo:mcp`).
2. Full deterministic Co-Thinker v3 sensemaking + PromptArchitect 5-section spec builder + ContextGate 4-stage engine + 5-role DebateEngine.
3. Optional external LLM via encrypted Forge variables (`GEMINI_API_KEY` or `EXTERNAL_LLM_BASE_URL` + `EXTERNAL_LLM_API_KEY`).

## Local Verification

```bash
npm install
npm test
```

## Live Deployment Info

- **App ID:** `ari:cloud:ecosystem::app/6c2d3ae9-1895-4bd4-b7c2-c0e856405cc6`
- **Developer Space:** `kiza-codegeist-2026`
- **Deployed Environments:** `development` (v2) & `production` (v2) — `forge lint`: **No issues found**
- **Installed Demo Site:** `one-atlas-wxww.atlassian.net` (Jira + Confluence, `development` v2, `Up-to-date`)
- **Distribution / Sharing Link Setup:** `https://developer.atlassian.com/console/myapps/6c2d3ae9-1895-4bd4-b7c2-c0e856405cc6/manage/distribution`

## Upgrade / Redeploy Commands

```bash
forge lint
forge deploy -e development
forge deploy -e production
# Optional external LLM key (no Forge LLM credits required)
# forge variables set -e production --encrypt GEMINI_API_KEY "your-key-here"
```

Open the Distribution URL above and click **"Start sharing your app"** to generate the judge installation link and paste it into `SUBMISSION_GUIDE.md`.
