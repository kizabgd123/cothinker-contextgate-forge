---
name: cognitive-sensemaking
description: Apply Co-Thinker v3 mental models (Cynefin, 5 Whys, Inversion, First Principles, Prompt Architect) to analyze Jira issues and Confluence pages into verifiable plans.
allowed-tools: cothink-analyze-issue cothink-list-memory
---

# Cognitive Sensemaking Workflow (Co-Thinker v3)

When a user asks to analyze a Jira issue, diagnose a bug, review an architecture decision, or turn a ticket into an AI coding-agent prompt:

1. Call `cothink-analyze-issue` with the target `issueKey` (and optional `modelKey` or `lang`).
2. Call `cothink-list-memory` to incorporate active workspace rules and architectural decisions.
3. Consult [references/mental-models.md](./references/mental-models.md) to match the problem domain to the strongest lens.
4. Present concise Markdown output ending with a concrete, verifiable next step. When `PromptArchitect` is selected, emit a single copy-ready 5-section specification (`Role & Goal`, `Context & Facts`, `Constraints & Rules`, `Steps / Task`, `Verification Criteria`).
