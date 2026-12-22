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
- **Distribution / Sharing Page:** `https://developer.atlassian.com/console/myapps/6c2d3ae9-1895-4bd4-b7c2-c0e856405cc6/manage/distribution`
- **Judge Installation Link (`production` v2):** [Install Co-Thinker ContextGate Guardian](https://developer.atlassian.com/console/install/6c2d3ae9-1895-4bd4-b7c2-c0e856405cc6?signature=AYABeLbd4zxTAw2TP4oJP5C4HJcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBZHXEfrBrpCO0NeWISFaoYAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJBj%2BeYzGroVNfMA8AIBEIA7piuLlhVLGz70poJJii9skgCZES9EZ%2FQUrvSy2socfURtylcOp%2F%2BJTzaRc8%2BRrzfMV%2FknwatBfMwyKpwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEKVtGgUCEc9VMNSyEaXrRBAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMhCA4dkPF%2F34tM7R%2BAgEQgDuAq13afMvPDNHvD8GRy3lzKso%2FSZaAURVXo9IayHNzr%2FZrrHUVW4%2BT%2BaYGgrhsLiUosvtgeYeN7E2LPAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAZGXDPB56mrvgLivUuIAQqMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyy7kA8AX52F0U9WyECARCAOwgjMyRM3VVYP3biT47L5i3yr146LdoW6%2BADOuLV7Z8yaqh0BdzVoM44kFWdJuswxp%2Bj%2BiZOBwealBHXAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPzVe%2B2fHWXDfq0fyVJI2x7%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKtk3vfXUJ7OZVgafb9SsNBLU6p4QZVaiCLoVnu5BcN0M8TMIpgd8Bkv%2FTEsGNwlB2tSA7C0EbNB93S2GSNj2PYC6E%3D&product=confluence&product=jira&product=ecosystem&product=compass)
- **Demo Video (YouTube):** https://www.youtube.com/watch?v=Id_D-D1QX1w
- **Privacy Policy:** `https://github.com/kizabgd123/cothinker-contextgate-forge/blob/master/PRIVACY.md`
- **Terms of Service:** `https://github.com/kizabgd123/cothinker-contextgate-forge/blob/master/TERMS.md`

## Upgrade / Redeploy Commands

```bash
forge lint
forge deploy -e development
forge deploy -e production
# Optional external LLM key (no Forge LLM credits required)
# forge variables set -e production --encrypt GEMINI_API_KEY "your-key-here"
```
