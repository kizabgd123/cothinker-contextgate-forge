/**
 * Persistent Forge Storage Layer (@forge/kvs)
 * Stores workspace custom policies, immutable ContextGate audit log,
 * Co-Thinker memory items, and trigger deduplication hashes.
 */

const { kvs } = require('@forge/kvs');
const { MEMORY_KINDS } = require('../core/cothinker');

const KEYS = {
  POLICIES: 'contextgate:custom_policies',
  AUDIT_LOG: 'contextgate:audit_log',
  MEMORY: 'cothinker:workspace_memory',
  TRIGGER_HASHES: 'contextgate:trigger_hashes'
};

const MAX_AUDIT_ENTRIES = 100;
const MAX_MEMORY_ITEMS = 60;
const MAX_HASH_ENTRIES = 100;

async function safeGet(key, fallback) {
  try {
    const val = await kvs.get(key);
    return val === undefined || val === null ? fallback : val;
  } catch (err) {
    console.warn(`[Store] get(${key}) failed:`, err?.message || err);
    return fallback;
  }
}

async function safeSet(key, value) {
  await kvs.set(key, value);
  return value;
}

async function getCustomPolicies() {
  const list = await safeGet(KEYS.POLICIES, []);
  return Array.isArray(list) ? list : [];
}

async function saveCustomPolicy(policyInput) {
  const id = String(policyInput?.id || '').trim().toUpperCase();
  const name = String(policyInput?.name || '').trim();
  const riskLevel = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(String(policyInput?.riskLevel || '').toUpperCase())
    ? String(policyInput.riskLevel).toUpperCase()
    : 'HIGH';

  const rawPatterns = Array.isArray(policyInput?.patterns)
    ? policyInput.patterns
    : String(policyInput?.patterns || '').split(',');
  const patterns = rawPatterns.map((p) => String(p).trim()).filter(Boolean);

  if (!id || !name || patterns.length === 0) {
    throw new Error('Policy requires id, name, and at least one pattern.');
  }

  const rule = {
    id,
    name,
    description: String(policyInput?.description || name).trim(),
    riskLevel,
    patterns,
    isRegex: Boolean(policyInput?.isRegex),
    enabled: policyInput?.enabled !== false,
    requiresExplicitConfirmation: Boolean(policyInput?.requiresExplicitConfirmation),
    updatedAt: new Date().toISOString()
  };

  const policies = await getCustomPolicies();
  const idx = policies.findIndex((p) => p.id === id);
  if (idx >= 0) policies[idx] = rule;
  else policies.push(rule);

  await safeSet(KEYS.POLICIES, policies);
  return { rule, policies };
}

async function deleteCustomPolicy(policyId) {
  const id = String(policyId || '').trim().toUpperCase();
  const policies = await getCustomPolicies();
  const filtered = policies.filter((p) => p.id !== id);
  await safeSet(KEYS.POLICIES, filtered);
  return filtered;
}

async function getAuditLog(filterIssueKey = null) {
  const entries = await safeGet(KEYS.AUDIT_LOG, []);
  const list = Array.isArray(entries) ? entries : [];
  if (!filterIssueKey) return list;
  const target = String(filterIssueKey).toUpperCase();
  return list.filter((e) => String(e.contextKey || '').toUpperCase() === target);
}

async function appendAuditEntry(entry) {
  const log = await getAuditLog();
  const record = {
    id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    source: entry.source || 'manual',
    contextKey: entry.contextKey || 'SANDBOX',
    action: entry.action || 'evaluate',
    verdict: entry.verdict,
    riskLevel: entry.riskLevel,
    riskScore: entry.riskScore,
    confidence: entry.confidence,
    violatedRuleIds: entry.violatedRuleIds || [],
    redactedCount: entry.redactedCount || 0,
    totalMs: entry.timing?.totalMs ?? 0,
    summary: String(entry.summary || entry.reasoning || '').slice(0, 240)
  };
  const updated = [record, ...log].slice(0, MAX_AUDIT_ENTRIES);
  await safeSet(KEYS.AUDIT_LOG, updated);
  return record;
}

async function getMemoryItems() {
  const items = await safeGet(KEYS.MEMORY, []);
  return Array.isArray(items) ? items : [];
}

async function addMemoryItems(candidates, sourceKey = 'WORKSPACE') {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return getMemoryItems();
  }
  const existing = await getMemoryItems();
  const seen = new Set(existing.map((i) => `${i.kind}:${String(i.text).toLowerCase()}`));
  const added = [];

  for (const c of candidates) {
    const kind = MEMORY_KINDS.includes(c.kind) ? c.kind : 'fact';
    const text = String(c.text || '').trim().slice(0, 400);
    if (!text) continue;
    const dedupKey = `${kind}:${text.toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    added.push({
      id: `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      text,
      sourceKey,
      createdAt: new Date().toISOString()
    });
  }

  if (added.length > 0) {
    const merged = [...added, ...existing].slice(0, MAX_MEMORY_ITEMS);
    await safeSet(KEYS.MEMORY, merged);
    return merged;
  }
  return existing;
}

async function deleteMemoryItem(memoryId) {
  const items = await getMemoryItems();
  const filtered = items.filter((i) => i.id !== memoryId);
  await safeSet(KEYS.MEMORY, filtered);
  return filtered;
}

async function shouldSkipTriggerHash(issueKey, contentHash) {
  const map = await safeGet(KEYS.TRIGGER_HASHES, {});
  if (map && map[issueKey] === contentHash) return true;
  const next = { ...(map || {}), [issueKey]: contentHash };
  const keys = Object.keys(next);
  if (keys.length > MAX_HASH_ENTRIES) {
    for (const k of keys.slice(0, keys.length - MAX_HASH_ENTRIES)) {
      delete next[k];
    }
  }
  await safeSet(KEYS.TRIGGER_HASHES, next);
  return false;
}

module.exports = {
  KEYS,
  getCustomPolicies,
  saveCustomPolicy,
  deleteCustomPolicy,
  getAuditLog,
  appendAuditEntry,
  getMemoryItems,
  addMemoryItems,
  deleteMemoryItem,
  shouldSkipTriggerHash
};
