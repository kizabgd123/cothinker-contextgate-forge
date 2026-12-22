# Privacy Policy — Co-Thinker × ContextGate Guardian

**Last updated:** December 22, 2026  
**Publisher:** kizabgd123  
**Support Contact:** kiza101288@gmail.com  
**App Name:** Co-Thinker ContextGate Guardian (Atlassian Forge)  
**App ID:** `ari:cloud:ecosystem::app/6c2d3ae9-1895-4bd4-b7c2-c0e856405cc6`

## 1. Overview

Co-Thinker × ContextGate Guardian is an Atlassian Forge application for Jira, Confluence, and Rovo that combines structured cognitive sensemaking with fail-closed AI governance. It does **not** operate an independent external database or tracking backend.

## 2. Data We Process

When invoked by a user, Rovo agent, MCP client, or Jira event trigger, the app processes:
- **Jira content:** Issue key, summary, description, status, priority, issue type, labels, and the 5 most recent comments (read in-memory via `asUser().requestJira` / `asApp().requestJira`). Comment author display names are read transiently during analysis and are not written to app storage.
- **Confluence content:** Space metadata and page title/body text when reviewing a page or publishing an ADR.
- **User-supplied inputs:** Prompts, draft comments, custom policy rules, and memory directives entered inside the app UI or invoked via Rovo/MCP actions.

## 3. Data Stored (Atlassian Forge KVS Only)

All persisted data resides exclusively inside **Atlassian-hosted Forge Key-Value Storage (`@forge/kvs`)**, isolated per installation:
- `contextgate:custom_policies`: Administrator-defined governance rules.
- `contextgate:audit_log`: Rolling log (up to 100 entries) containing timestamps, source, context key (e.g., Jira issue key), action, verdict (`PASSED` / `BLOCKED` / `ESCALATED`), risk level/score, violated rule IDs, latency, and a short summary (≤ 240 chars).
- `cothinker:workspace_memory`: Rolling list (up to 60 items, ≤ 400 chars each) of explicitly marked directives (`rule`, `decision`, `preference`, `fact`).
- `contextgate:trigger_hashes`: Truncated SHA-256 hashes (16 hex characters) per issue key used to deduplicate automated trigger alerts.

The app does **not** intentionally collect or store Atlassian `accountId` values, email addresses, billing details, analytics cookies, or browser telemetry. Users should avoid pasting secrets or unnecessary personal data into Jira fields; ContextGate Guardian actively detects and redacts common API keys and private key blocks to `[REDACTED_SECRET]` before guarded write actions.

## 4. External Data Transfers & Third-Party AI

- **Default (Zero-Key Mode):** **No data leaves Atlassian Forge.** All sensemaking, Prompt Architect drafting, ContextGate checks, and 5-role consensus debates execute deterministically within Forge (or via native Atlassian Rovo when called as a Rovo Agent/MCP tool).
- **Optional External LLM Mode:** If a workspace administrator explicitly configures encrypted Forge environment variables (`GEMINI_API_KEY`, or `EXTERNAL_LLM_BASE_URL` + `EXTERNAL_LLM_API_KEY`), redacted prompt context may be sent over HTTPS to the configured endpoint (`generativelanguage.googleapis.com`, `api.openai.com`, or `openrouter.ai`) strictly to generate the requested analysis.

## 5. Data Retention & Deletion

- Audit logs are capped at 100 entries and workspace memory at 60 items (oldest entries are automatically evicted).
- Individual custom policies and memory directives can be deleted directly inside the **ContextGate Policy Console**.
- Uninstalling the app from an Atlassian site triggers standard Atlassian Forge storage cleanup for that installation.
- To request assistance with data removal or privacy questions, email **kiza101288@gmail.com**.

## 6. Security

- All interactive Jira/Confluence API requests execute under the calling user's permissions (`asUser()`).
- Secrets and credentials are redacted prior to guarded writes and optional external LLM calls.
- Fail-closed governance blocks CRITICAL violations (`SEC-001`, `INJ-001`, `KEY-001`), low-confidence evaluations (`< 0.95`), and malformed evaluator outputs.
- No passwords, API keys, or tokens are hardcoded in this repository.

## 7. Changes to This Policy

Updates to this Privacy Policy will be published in this repository with an updated "Last updated" date.
