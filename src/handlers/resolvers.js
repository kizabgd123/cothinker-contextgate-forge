/**
 * UI Kit Resolvers for jira:issuePanel, jira:projectPage, and confluence:contentBylineItem.
 */

const Resolver = require('@forge/resolver').default;
const api = require('@forge/api');
const {
  listModels,
  selectModel,
  extractMemoryCandidates,
  buildSystemPrompt,
  buildDeterministicAnalysis
} = require('../core/cothinker');
const {
  BASELINE_RULES,
  evaluateContextGate,
  redactSecrets,
  exportPolicyJsonSchema
} = require('../core/contextgate');
const { runConsensusDebate } = require('../core/debate');
const { callExternalLlm } = require('../core/llm');
const store = require('../storage/store');
const atlassian = require('./atlassian');

const resolver = new Resolver();

resolver.define('getIssueWorkspace', async ({ payload }) => {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  const [issue, audit, memory, spaces, customPolicies] = await Promise.all([
    issueKey ? atlassian.fetchJiraIssue(issueKey) : Promise.resolve(null),
    store.getAuditLog(issueKey || null),
    store.getMemoryItems(),
    atlassian.listConfluenceSpaces().catch(() => []),
    store.getCustomPolicies()
  ]);

  const combinedText = issue ? `${issue.summary}\n${issue.description}` : '';
  const recommendedModel = selectModel(combinedText);
  const initialGate = issue ? evaluateContextGate(combinedText, { customRules: customPolicies, issueKey }) : null;

  return {
    issue,
    models: listModels(),
    recommendedModelKey: recommendedModel.key,
    initialGate,
    audit: audit.slice(0, 8),
    memory: memory.slice(0, 10),
    spaces,
    llmConfigured: Boolean(process.env.GEMINI_API_KEY || (process.env.EXTERNAL_LLM_BASE_URL && process.env.EXTERNAL_LLM_API_KEY))
  };
});

resolver.define('runCoThinker', async ({ payload }) => {
  const issueKey = String(payload?.issueKey || 'CONTEXT').trim().toUpperCase();
  const userText = String(payload?.text || '');
  const modelKey = payload?.modelKey === 'AUTO' ? null : (payload?.modelKey || null);
  const lang = payload?.lang || 'en';
  const responseStyle = payload?.responseStyle || 'concise';

  const customRules = await store.getCustomPolicies();
  const extracted = extractMemoryCandidates(userText);
  const memoryItems = extracted.length > 0
    ? await store.addMemoryItems(extracted, issueKey)
    : await store.getMemoryItems();

  const model = selectModel(userText, modelKey);
  const gate = evaluateContextGate(userText, { customRules, issueKey });
  const sysPrompt = buildSystemPrompt(model, {
    lang,
    responseStyle,
    memoryItems,
    untrustedContext: gate.sanitizedPreview
  });

  const llmRes = await callExternalLlm(sysPrompt, userText, api.fetch);
  const answer = llmRes.used
    ? llmRes.answer
    : buildDeterministicAnalysis(userText, model, {
      lang,
      issueKey,
      summary: payload?.summary || userText.slice(0, 140),
      status: payload?.status,
      memoryItems
    });

  await store.appendAuditEntry({
    source: 'jira_issue_panel',
    contextKey: issueKey,
    action: `cothink:${model.key}`,
    ...gate,
    summary: `Co-Thinker ${model.key} via ${llmRes.used ? llmRes.provider : 'deterministic'}`
  });

  return {
    model: { key: model.key, name: model.name, emoji: model.emoji, selectionMode: model.selectionMode },
    provider: llmRes.used ? llmRes.provider : 'cothinker-deterministic',
    answer,
    reasoning: llmRes.reasoning || '',
    gate,
    extractedMemoryCount: extracted.length,
    audit: (await store.getAuditLog(issueKey)).slice(0, 8),
    memory: memoryItems.slice(0, 10)
  };
});

resolver.define('evaluateGate', async ({ payload }) => {
  const contextKey = String(payload?.contextKey || 'SANDBOX').trim().toUpperCase();
  const text = String(payload?.text || '');
  const customRules = await store.getCustomPolicies();
  const gate = evaluateContextGate(text, { customRules, issueKey: contextKey });

  await store.appendAuditEntry({
    source: payload?.source || 'jira_ui',
    contextKey,
    action: 'contextgate:evaluate',
    ...gate
  });

  return {
    gate,
    audit: (await store.getAuditLog(contextKey === 'SANDBOX' ? null : contextKey)).slice(0, 10)
  };
});

resolver.define('runDebate', async ({ payload }) => {
  const issueKey = String(payload?.issueKey || 'DECISION').trim().toUpperCase();
  const text = String(payload?.text || '');
  const customRules = await store.getCustomPolicies();
  const debate = runConsensusDebate(text, {
    customRules,
    issueKey,
    modelKey: payload?.modelKey === 'AUTO' ? null : (payload?.modelKey || null)
  });

  await store.appendAuditEntry({
    source: 'jira_issue_panel',
    contextKey: issueKey,
    action: 'contextgate:debate',
    ...debate.gateVerdict,
    summary: `Debate ${debate.decision} (score ${debate.confidence})`
  });

  return {
    debate,
    audit: (await store.getAuditLog(issueKey)).slice(0, 8)
  };
});

resolver.define('postComment', async ({ payload }) => {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  const text = String(payload?.text || '');
  if (!issueKey || !text.trim()) {
    return { ok: false, error: 'Issue key and comment text are required.' };
  }

  const customRules = await store.getCustomPolicies();
  const gate = evaluateContextGate(text, { customRules, issueKey });
  const nonSecretViolations = gate.violatedRuleIds.filter((id) => id !== 'KEY-001');
  if (!gate.approved && (nonSecretViolations.length > 0 || gate.redactedCount === 0)) {
    await store.appendAuditEntry({
      source: 'jira_issue_panel',
      contextKey: issueKey,
      action: 'comment:BLOCKED',
      ...gate
    });
    return {
      ok: false,
      blocked: true,
      gate,
      audit: (await store.getAuditLog(issueKey)).slice(0, 8)
    };
  }

  const safeText = redactSecrets(text).sanitized;
  const badge = gate.redactedCount > 0
    ? `[ContextGate Guardian: ${gate.redactedCount} secret(s) redacted]`
    : `[ContextGate Guardian: PASSED | risk ${gate.riskScore}]`;
  const comment = await atlassian.postJiraComment(issueKey, `${badge}\n\n${safeText}`);

  await store.appendAuditEntry({
    source: 'jira_issue_panel',
    contextKey: issueKey,
    action: 'comment:POSTED',
    ...gate,
    verdict: 'PASSED',
    summary: `Posted Jira comment #${comment.id} (redacted: ${gate.redactedCount})`
  });

  return {
    ok: true,
    commentId: comment.id,
    redactedCount: gate.redactedCount,
    audit: (await store.getAuditLog(issueKey)).slice(0, 8)
  };
});

resolver.define('publishAdr', async ({ payload }) => {
  const issueKey = String(payload?.issueKey || 'ADR').trim().toUpperCase();
  const title = String(payload?.title || `${issueKey} Architecture Decision Record`).trim();
  const body = String(payload?.text || '');
  const spaceId = payload?.spaceId || null;

  const customRules = await store.getCustomPolicies();
  const gate = evaluateContextGate(`${title}\n${body}`, { customRules, issueKey });
  const nonSecretViolations = gate.violatedRuleIds.filter((id) => id !== 'KEY-001');
  if (!gate.approved && (nonSecretViolations.length > 0 || gate.redactedCount === 0)) {
    return { ok: false, blocked: true, gate };
  }

  const page = await atlassian.createConfluencePage({
    spaceId,
    title: redactSecrets(title).sanitized,
    bodyText: redactSecrets(body).sanitized
  });

  await store.appendAuditEntry({
    source: 'jira_issue_panel',
    contextKey: issueKey,
    action: 'confluence:ADR_CREATED',
    ...gate,
    verdict: 'PASSED',
    summary: `Created Confluence ADR #${page.id}: ${page.title}`
  });

  return { ok: true, page, audit: (await store.getAuditLog(issueKey)).slice(0, 8) };
});

resolver.define('getConsoleState', async () => {
  const [customPolicies, audit, memory] = await Promise.all([
    store.getCustomPolicies(),
    store.getAuditLog(),
    store.getMemoryItems()
  ]);
  const telemetry = {
    total: audit.length,
    passed: audit.filter((e) => e.verdict === 'PASSED').length,
    blocked: audit.filter((e) => e.verdict === 'BLOCKED').length,
    escalated: audit.filter((e) => e.verdict === 'ESCALATED').length,
    avgMs: audit.length
      ? Number((audit.reduce((acc, e) => acc + (Number(e.totalMs) || 0), 0) / audit.length).toFixed(2))
      : 0
  };
  return {
    baselineRules: BASELINE_RULES,
    customPolicies,
    audit: audit.slice(0, 30),
    memory,
    telemetry,
    schemaJson: JSON.stringify(exportPolicyJsonSchema(), null, 2)
  };
});

resolver.define('savePolicy', async ({ payload }) => {
  const result = await store.saveCustomPolicy(payload);
  return { ok: true, ...result };
});

resolver.define('deletePolicy', async ({ payload }) => {
  const policies = await store.deleteCustomPolicy(payload?.id);
  return { ok: true, policies };
});

resolver.define('addMemory', async ({ payload }) => {
  const items = await store.addMemoryItems([{ kind: payload?.kind || 'rule', text: payload?.text || '' }], 'CONSOLE');
  return { ok: true, memory: items };
});

resolver.define('removeMemory', async ({ payload }) => {
  const items = await store.deleteMemoryItem(payload?.id);
  return { ok: true, memory: items };
});

resolver.define('getConfluenceAnalysis', async ({ payload }) => {
  const pageId = String(payload?.pageId || '').trim();
  if (!pageId) return { error: 'pageId is required.' };
  const page = await atlassian.fetchConfluencePage(pageId);
  const customRules = await store.getCustomPolicies();
  const memoryItems = await store.getMemoryItems();
  const model = selectModel(`${page.title}\n${page.text}`, payload?.modelKey || null);
  const gate = evaluateContextGate(`${page.title}\n${page.text}`, { customRules, pageId });

  const sysPrompt = buildSystemPrompt(model, {
    lang: payload?.lang || 'en',
    memoryItems,
    untrustedContext: gate.sanitizedPreview
  });
  const llmRes = await callExternalLlm(sysPrompt, `Review Confluence page "${page.title}".`, api.fetch);
  const analysis = llmRes.used
    ? llmRes.answer
    : buildDeterministicAnalysis(page.text, model, {
      lang: payload?.lang || 'en',
      issueKey: `PAGE-${page.id}`,
      summary: page.title,
      memoryItems
    });

  await store.appendAuditEntry({
    source: 'confluence_byline',
    contextKey: `PAGE-${page.id}`,
    action: `confluence:${model.key}`,
    ...gate,
    summary: `Reviewed Confluence page "${page.title}"`
  });

  return {
    page: { id: page.id, title: page.title, status: page.status },
    model: { key: model.key, name: model.name, emoji: model.emoji },
    models: listModels(),
    provider: llmRes.used ? llmRes.provider : 'cothinker-deterministic',
    analysis,
    gate
  };
});

module.exports = { resolverHandler: resolver.getDefinitions() };
