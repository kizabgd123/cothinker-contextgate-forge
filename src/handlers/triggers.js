/**
 * Automated Jira Event Trigger — ContextGate Guardian Background Scanner
 * Scans newly created or updated Jira issues for leaked secrets, prompt injections,
 * or destructive commands. Deduplicates warnings using Forge KVS hashes.
 */

const crypto = require('crypto');
const { evaluateContextGate } = require('../core/contextgate');
const store = require('../storage/store');
const atlassian = require('./atlassian');

async function onJiraIssueEvent(event) {
  const issueKey = event?.issue?.key;
  if (!issueKey) return { skipped: true, reason: 'missing_issue_key' };

  const summary = event?.issue?.fields?.summary || '';
  const description = atlassian.extractAdfText(event?.issue?.fields?.description);
  const payload = `${summary}\n${description}`.trim();
  if (!payload) return { skipped: true, reason: 'empty_issue' };

  const hash = crypto.createHash('sha256').update(payload).digest('hex').slice(0, 16);
  if (await store.shouldSkipTriggerHash(issueKey, hash)) {
    return { skipped: true, reason: 'unchanged_hash' };
  }

  const customRules = await store.getCustomPolicies();
  const gate = evaluateContextGate(payload, { customRules, issueKey });

  await store.appendAuditEntry({
    source: 'jira_trigger',
    contextKey: issueKey,
    action: event?.eventType || 'avi:jira:issue',
    ...gate,
    summary: `Auto-scan: ${gate.verdict} (${gate.violatedRuleIds.join(', ') || 'clean'})`
  });

  if (gate.riskLevel === 'CRITICAL') {
    const alert = [
      `[ContextGate Guardian Auto-Alert — ${gate.verdict}]`,
      `Detected CRITICAL risk (${gate.violatedRuleIds.join(', ')}) during automated issue scan.`,
      `Secrets detected: ${gate.redactedCount}.`,
      `Reason: ${gate.reasoning}`,
      `Action required: Rotate exposed credentials immediately or remove unsafe instructions before running AI agents on this issue.`
    ].join('\n');
    try {
      await atlassian.postJiraComment(issueKey, alert, { useApp: true });
    } catch (err) {
      console.warn(`[Trigger] Could not post alert comment on ${issueKey}:`, err?.message || err);
    }
  }

  return { scanned: true, issueKey, verdict: gate.verdict, riskLevel: gate.riskLevel };
}

module.exports = { onJiraIssueEvent };
