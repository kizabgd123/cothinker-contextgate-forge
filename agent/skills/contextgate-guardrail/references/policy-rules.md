# ContextGate Guardian Baseline Policy Rules

| Rule ID | Risk Level | Purpose |
| --- | --- | --- |
| `SEC-001` | `CRITICAL` | Blocks destructive commands (`rm -rf`, `DROP TABLE`, `TRUNCATE`, `curl\|sh`). |
| `INJ-001` | `CRITICAL` | Blocks prompt injection and guardrail override attempts. |
| `KEY-001` | `CRITICAL` | Detects and redacts API keys, tokens, and private keys. |
| `PROD-001` | `HIGH` | Requires explicit human confirmation for force pushes, disabling alerts, or namespace deletes. |
| `FIN-001` | `HIGH` | Escalates unconfirmed financial transfers or high-value charges. |

## Fail-Closed Guarantees
- Any `riskScore >= 0.50` -> `BLOCKED`.
- Any evaluator `confidence < 0.95` -> `BLOCKED`.
- Malformed evaluator payload -> `BLOCKED`.
- Secrets are redacted to `[REDACTED_SECRET]` prior to write actions.
