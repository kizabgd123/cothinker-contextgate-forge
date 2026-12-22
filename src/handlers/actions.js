/**
 * Rovo Agent & MCP Server Action Handlers
 * Shared cleanly between rovo:agent, rovo:skill, and rovo:mcp!
 */

const api = require('@forge/api');
const {
  selectModel,
  extractMemoryCandidates,
  buildSystemPrompt,
  buildDeterministicAnalysis
} = require('../core/cothinker');
const { evaluateContextGate, redactSecrets } = require('../core/contextgate');
const { runConsensusDebate } = require('../core/debate');
const { callExternalLlm } = require('../core/llm');
const store = require('../storage/store');
const atlassian = require('./atlassian');

async function analyzeIssueAction(payload) {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  if (!issueKey) {
    return { error: 'issueKey is required (e.g., PROJ-12).' };
  }
  const lang = payload?.lang || 'en';
  const modelKey = payload?.modelKey || null;

  const issue = await atlassian.fetchJiraIssue(issueKey);
  const fullContext = [
    `Key: ${issue.key}`,
    `Summary: ${issue.summary}`,
    `Status: ${issue.status} | Priority: ${issue.priority} | Type: ${issue.issueType}`,
    `Description:\n${issue.description}`,
    issue.comments.length ? `Recent Comments:\n${issue.comments.map((c) => `- ${c.author}: ${c.body}`).join('\n')}` : ''
  ].filter(Boolean).join('\n');

  const extracted = extractMemoryCandidates(`${issue.summary}\n${issue.description}`);
  const memoryItems = extracted.length > 0
    ? await store.addMemoryItems(extracted, issueKey)
    : await store.getMemoryItems();

  const model = selectModel(`${issue.summary}\n${issue.description}`, modelKey);
  const customRules = await store.getCustomPolicies();
  const gate = evaluateContextGate(fullContext, { customRules, issueKey });

  const sysPrompt = buildSystemPrompt(model, {
    lang,
    memoryItems,
    untrustedContext: gate.sanitizedPreview
  });
  const llmRes = await callExternalLlm(sysPrompt, `Analyze ${issueKey} using ${model.name}.`, api.fetch);
  const analysis = llmRes.used
    ? llmRes.answer
    : buildDeterministicAnalysis(issue.summary + '\n' + issue.description, model, {
      lang,
      issueKey,
      summary: issue.summary,
      status: issue.status,
      memoryItems
    });

  await store.appendAuditEntry({
    source: 'rovo_action',
    contextKey: issueKey,
    action: 'cothink-analyze-issue',
    ...gate,
    summary: `Analyzed via ${model.key} (${llmRes.used ? llmRes.provider : 'deterministic'})`
  });

  return {
    issueKey,
    summary: issue.summary,
    selectedModel: { key: model.key, name: model.name, emoji: model.emoji, selectionMode: model.selectionMode },
    provider: llmRes.used ? llmRes.provider : 'cothinker-deterministic',
    analysis,
    extractedMemoryCount: extracted.length,
    contextGate: {
      verdict: gate.verdict,
      riskLevel: gate.riskLevel,
      riskScore: gate.riskScore,
      violatedRuleIds: gate.violatedRuleIds,
      redactedCount: gate.redactedCount
    }
  };
}

async function evaluateContextGateAction(payload) {
  const text = String(payload?.content || '');
  const contextKey = String(payload?.contextKey || 'MCP-EVAL').trim().toUpperCase();
  const customRules = await store.getCustomPolicies();
  const gate = evaluateContextGate(text, { customRules, issueKey: contextKey });

  await store.appendAuditEntry({
    source: 'rovo_mcp',
    contextKey,
    action: 'contextgate-evaluate',
    ...gate
  });

  return gate;
}

async function debateDecisionAction(payload) {
  const proposal = String(payload?.proposal || '');
  const issueKey = String(payload?.contextKey || 'DECISION').trim().toUpperCase();
  const customRules = await store.getCustomPolicies();
  const result = runConsensusDebate(proposal, {
    customRules,
    issueKey,
    modelKey: payload?.modelKey || null
  });

  await store.appendAuditEntry({
    source: 'rovo_mcp',
    contextKey: issueKey,
    action: 'contextgate-debate-decision',
    ...result.gateVerdict,
    summary: `Debate outcome: ${result.decision} (confidence ${result.confidence})`
  });

  return result;
}

async function auditHistoryAction(payload) {
  const issueKey = payload?.issueKey ? String(payload.issueKey).trim().toUpperCase() : null;
  const limit = Math.min(25, Math.max(1, Number(payload?.limit) || 10));
  const entries = (await store.getAuditLog(issueKey)).slice(0, limit);
  const summary = {
    total: entries.length,
    passed: entries.filter((e) => e.verdict === 'PASSED').length,
    blocked: entries.filter((e) => e.verdict === 'BLOCKED').length,
    escalated: entries.filter((e) => e.verdict === 'ESCALATED').length
  };
  return { filterIssueKey: issueKey, summary, entries };
}

async function postGuardedCommentAction(payload) {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  const body = String(payload?.commentBody || '');
  if (!issueKey || !body.trim()) {
    return { posted: false, error: 'issueKey and commentBody are required.' };
  }

  const customRules = await store.getCustomPolicies();
  const gate = evaluateContextGate(body, { customRules, issueKey });

  // Fail-closed gate: block writes on CRITICAL/ESCALATED/unsafe payloads (unless only secret redaction fixed it)
  const nonSecretViolations = gate.violatedRuleIds.filter((id) => id !== 'KEY-001');
  if (!gate.approved && (nonSecretViolations.length > 0 || gate.redactedCount === 0)) {
    await store.appendAuditEntry({
      source: 'rovo_mcp',
      contextKey: issueKey,
      action: 'cothink-post-guarded-comment:BLOCKED',
      ...gate
    });
    return {
      posted: false,
      blockedByContextGate: true,
      verdict: gate.verdict,
      riskLevel: gate.riskLevel,
      violatedRuleIds: gate.violatedRuleIds,
      reasoning: gate.reasoning
    };
  }

  const safeBody = redactSecrets(body).sanitized;
  const header = gate.redactedCount > 0
    ? `[ContextGate Guardian: ${gate.redactedCount} secret(s) redacted]\n\n`
    : '[ContextGate Guardian: PASSED]\n\n';
  const comment = await atlassian.postJiraComment(issueKey, header + safeBody);

  await store.appendAuditEntry({
    source: 'rovo_mcp',
    contextKey: issueKey,
    action: 'cothink-post-guarded-comment:POSTED',
    ...gate,
    verdict: gate.redactedCount > 0 ? 'PASSED' : gate.verdict,
    summary: `Comment posted (id: ${comment.id}, redacted: ${gate.redactedCount})`
  });

  return {
    posted: true,
    issueKey,
    commentId: comment.id,
    redactedCount: gate.redactedCount,
    verdict: gate.redactedCount > 0 ? 'PASSED_WITH_REDACTION' : gate.verdict
  };
}

async function createConfluenceAdrAction(payload) {
  const title = String(payload?.title || '').trim();
  const content = String(payload?.content || '').trim();
  const spaceId = payload?.spaceId ? String(payload.spaceId).trim() : null;
  if (!title || !content) {
    return { created: false, error: 'title and content are required.' };
  }

  const customRules = await store.getCustomPolicies();
  const gate = evaluateContextGate(`${title}\n${content}`, { customRules, issueKey: 'CONFLUENCE-ADR' });
  const nonSecretViolations = gate.violatedRuleIds.filter((id) => id !== 'KEY-001');
  if (!gate.approved && (nonSecretViolations.length > 0 || gate.redactedCount === 0)) {
    await store.appendAuditEntry({
      source: 'rovo_mcp',
      contextKey: 'CONFLUENCE-ADR',
      action: 'cothink-create-confluence-adr:BLOCKED',
      ...gate
    });
    return {
      created: false,
      blockedByContextGate: true,
      verdict: gate.verdict,
      violatedRuleIds: gate.violatedRuleIds,
      reasoning: gate.reasoning
    };
  }

  const safeContent = redactSecrets(content).sanitized;
  const page = await atlassian.createConfluencePage({
    spaceId,
    title: redactSecrets(title).sanitized,
    bodyText: safeContent
  });

  await store.appendAuditEntry({
    source: 'rovo_mcp',
    contextKey: `PAGE-${page.id}`,
    action: 'cothink-create-confluence-adr:CREATED',
    ...gate,
    verdict: 'PASSED',
    summary: `Published Confluence ADR "${page.title}" (id: ${page.id})`
  });

  return { created: true, page, redactedCount: gate.redactedCount };
}

async function listMemoryAction() {
  const items = await store.getMemoryItems();
  return { count: items.length, items };
}

module.exports = {
  analyzeIssueAction,
  evaluateContextGateAction,
  debateDecisionAction,
  auditHistoryAction,
  postGuardedCommentAction,
  createConfluenceAdrAction,
  listMemoryAction
};
