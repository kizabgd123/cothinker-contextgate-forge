---
name: contextgate-guardrail
description: Enforce ContextGate Guardian 4-stage fail-closed governance, secret redaction, and 5-role consensus debate before posting Jira comments or creating Confluence ADR pages.
allowed-tools: contextgate-evaluate contextgate-debate-decision contextgate-audit-history cothink-post-guarded-comment cothink-create-confluence-adr
---

# ContextGate Guardian Workflow

Before recommending or executing any high-impact action, posting generated text to Jira, or publishing an ADR to Confluence:

1. Run `contextgate-evaluate` on the target content or proposed action.
2. Check [references/policy-rules.md](./references/policy-rules.md) to interpret `PASSED`, `ESCALATED`, and `BLOCKED` verdicts.
3. For complex, cross-cutting, or risky proposals, run `contextgate-debate-decision` to collect the 5-role consensus (`Analyst`, `Solution`, `Critic`, `Security`, `Optimizer`).
4. Only invoke `cothink-post-guarded-comment` or `cothink-create-confluence-adr` when the verdict is `PASSED` (or after secrets are redacted and critical violations resolved). Never bypass a `BLOCKED` verdict.
5. Use `contextgate-audit-history` to report recent governance telemetry and verify past decisions.
