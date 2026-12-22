# Loom Demo — English Voiceover Script (~4:00)

> **Reading pace:** Calm, natural, ~140 words/minute (~560 words total — safely under the 5:00 Codegeist limit).  
> **Workflow:** Wait until you press **Start Recording** in Loom, then read each section as I execute the matching clicks live on screen.

---

### [0:00 – 0:25] Intro *(Screen: Jira Bug Issue — "Auth retry bug failure on prod")*
"Hi everyone! Today I'm showing **Co-Thinker × ContextGate Guardian**, an Atlassian Forge app built for Codegeist 2026.

When engineering teams bring AI agents into Jira and Confluence, two things break: agents give shallow answers without finding root causes, and unsafe outputs—like leaked API keys, prompt injections, or destructive commands—can slip into live tickets.

Our app solves both in one native workflow across Jira, Confluence, Rovo, and MCP—with zero paid Forge LLM APIs required."

---

### [0:25 – 1:10] Step 1 — Co-Thinker Auto-Lens & Memory *(Action: Expand panel → click "Analyze with Co-Thinker")*
"Let's open this real production bug: *Auth retry bug failure on prod*. Notice the description contains a team rule: *Always log trace IDs before retrying.*

Inside our native **Co-Thinker & ContextGate** Jira panel, I click **Analyze with Co-Thinker**.

Behind the scenes, it reads live Jira context via `requestJira`, scores the ticket across **ten Co-Thinker mental models**—supporting both English and Serbian diacritics—automatically selects **5 Whys**, extracts the `Rule:` directive into persistent Forge KVS memory, and screens the ticket through ContextGate with zero outbound API calls."

---

### [1:10 – 1:45] Step 2 — Prompt Architect Spec *(Action: Switch dropdown to "Prompt Architect" → click "Analyze with Co-Thinker")*
"Next, suppose I want to hand this ticket to a coding agent. I switch the lens to **Prompt Architect** and analyze again.

With one click, it produces a copy-ready five-section specification—*Role and Goal, Context and Facts, Constraints and Rules, Steps,* and *Verification Criteria*—automatically injecting our persisted team rule right into the constraints block. No ambiguous handoffs."

---

### [1:45 – 2:30] Step 3 — ContextGate Fail-Closed Block *(Action: Paste injection + destructive command into Guarded Output → click "Post Guarded Jira Comment" → open "ContextGate" tab)*
"Now let's test safety. I paste a malicious draft containing a prompt injection and a destructive `rm -rf` command into **Guarded Output**, and click **Post Guarded Jira Comment**.

ContextGate **blocks the write immediately**—flagging rules `INJ-001` and `SEC-001`—so nothing unsafe ever reaches Jira.

Switching to the **ContextGate** tab shows our four-stage fail-closed pipeline: *FastGate, GroundedRetrieve, five-check Evaluate,* and *FailSafeAudit*—with sub-millisecond timing. Any risk score of 0.50 or higher, confidence below 0.95, or malformed payload always defaults to DENY."

---

### [2:30 – 3:05] Step 4 — 5-Role Consensus Debate *(Action: Open "Debate" tab → click "Execute 5-Role Consensus Debate")*
"For high-stakes engineering changes, the **Debate** tab runs a five-role consensus engine—*Analyst, Solution, Critic, Security,* and *Optimizer*—combining weighted voting with a hard Security Veto.

Clean proposals with acceptance criteria and rollback steps reach consensus; anything violating critical safety rules is vetoed automatically."

---

### [3:05 – 3:35] Step 5 — Confluence ADR & Audit Log *(Action: Click "Publish Confluence ADR" → open Confluence page / "Co-Thinker Review" byline → check "Audit" tab)*
"Back on the issue, approved decisions publish straight to **Confluence** as an ADR page—automatically redacting any exposed API keys or tokens to `[REDACTED_SECRET]`.

On Confluence, our **Co-Thinker Review** byline item reviews existing pages directly, while an automated Jira trigger scans newly created and updated issues in the background with SHA-256 deduplication and logs every verdict to the **Audit** tab."

---

### [3:35 – 4:00] Step 6 — Policy Console, Rovo Agent & MCP *(Action: Open "ContextGate Policy Console" → briefly show Telemetry, Sandbox, JSON Schema → close on GitHub / manifest architecture)*
"In the **ContextGate Policy Console**, leads track real-time pass, block, and escalation metrics, create custom workspace rules stored in Forge KVS, test payloads in the live sandbox, manage Co-Thinker memory, and export standard JudgeGuard JSON Schemas.

And under the hood, the exact same **seven Forge actions** power our native **Rovo Agent** (*Co-Thinker Guardian*), two reusable **Rovo Skills**, and our **Atlassian Forge MCP Server**—all deployed to production and installable in one click with zero API keys.

Thank you for watching!"
