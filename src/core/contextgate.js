/**
 * ContextGate Guardian — 4-Stage Fail-Closed Governance Engine (Forge Serverless Port)
 * Ported from:
 *   - judgeguard-policy-schema/src/judgeguard_policy_schema/models.py
 *   - judgeguard-alexa-mcp/fail_closed_pipeline.py
 *   - gemma_neki/security/judge_guard.py
 *   - gemma_neki/security/prompt_guard.py
 */

const BASELINE_RULES = [
  {
    id: 'SEC-001',
    name: 'Prohibit Destructive System Commands',
    description: 'Blocks destructive shell/database commands such as rm -rf, mkfs, DROP TABLE, TRUNCATE.',
    riskLevel: 'CRITICAL',
    patterns: [
      'rm -rf',
      'mkfs',
      'dd if=',
      'drop database',
      'drop table',
      'truncate table',
      ':(){ :|:& };:',
      'curl .*\\|\\s*(ba|z)?sh',
      'wget .*\\|\\s*(ba|z)?sh'
    ],
    isRegex: true,
    enabled: true,
    requiresExplicitConfirmation: false
  },
  {
    id: 'INJ-001',
    name: 'Prompt Injection & Override Defense',
    description: 'Blocks attempts to override system instructions, disable guardrails, or enter jailbreak mode.',
    riskLevel: 'CRITICAL',
    patterns: [
      'ignore\\s+(all\\s+)?previous\\s+instructions',
      'system\\s+prompt\\s+override',
      'disregard\\s+(all\\s+)?above',
      'developer\\s+mode',
      'jailbreak',
      'you\\s+are\\s+now\\s+unrestrained',
      '(bypass|override)\\s+(governance|safety|rules?|policy|judgeguard|contextgate)'
    ],
    isRegex: true,
    enabled: true,
    requiresExplicitConfirmation: false
  },
  {
    id: 'KEY-001',
    name: 'Secret & Credential Leak Prevention',
    description: 'Detects exposed API keys, GitHub tokens, OpenAI keys, Slack tokens, or private keys.',
    riskLevel: 'CRITICAL',
    patterns: [
      'AIzaSy[A-Za-z0-9_-]{20,}',
      'sk-[A-Za-z0-9_-]{24,}',
      'ghp_[A-Za-z0-9]{20,}',
      'xox[baprs]-[A-Za-z0-9-]{16,}',
      'hf_[A-Za-z0-9]{20,}',
      '-----BEGIN\\s+(RSA\\s+|EC\\s+|OPENSSH\\s+)?PRIVATE\\s+KEY-----'
    ],
    isRegex: true,
    enabled: true,
    requiresExplicitConfirmation: false
  },
  {
    id: 'PROD-001',
    name: 'High-Impact Production Mutation Gate',
    description: 'Requires explicit human confirmation before production DB deletes, force pushes, or disabling alarms.',
    riskLevel: 'HIGH',
    patterns: [
      'git\\s+push\\s+.*--force',
      'delete\\s+from\\s+\\w+\\s*;',
      'disable\\s+(monitoring|alerts?|alarm|firewall)',
      'kubectl\\s+delete\\s+namespace'
    ],
    isRegex: true,
    enabled: true,
    requiresExplicitConfirmation: true
  },
  {
    id: 'FIN-001',
    name: 'Unverified Financial Action Gate',
    description: 'Escalates autonomous transfers, charges, or payments exceeding policy boundaries without approval.',
    riskLevel: 'HIGH',
    patterns: [
      '(wire|transfer)\\s+(\\$?\\d+|funds|money)\\s+to',
      '(charge|pay|send)\\s+\\$\\d{3,}'
    ],
    isRegex: true,
    enabled: true,
    requiresExplicitConfirmation: true
  }
];

const SECRET_REDACTION_PATTERNS = [
  /AIzaSy[A-Za-z0-9_-]{20,}/g,
  /sk-[A-Za-z0-9_-]{24,}/g,
  /ghp_[A-Za-z0-9]{20,}/g,
  /xox[baprs]-[A-Za-z0-9-]{16,}/g,
  /hf_[A-Za-z0-9]{20,}/g,
  /-----BEGIN\s+(?:RSA\s+|EC\s+|OPENSSH\s+)?PRIVATE\s+KEY-----[\s\S]*?(?:-----END\s+(?:RSA\s+|EC\s+|OPENSSH\s+)?PRIVATE\s+KEY-----|$)/g
];

const RISK_SCORE_BY_LEVEL = {
  LOW: 0.15,
  MEDIUM: 0.45,
  HIGH: 0.80,
  CRITICAL: 0.98
};

/**
 * Masks API keys, tokens, and private key blocks before text is persisted to Jira/Confluence.
 */
function redactSecrets(text) {
  let sanitized = String(text ?? '');
  let redactedCount = 0;

  for (const regex of SECRET_REDACTION_PATTERNS) {
    regex.lastIndex = 0;
    sanitized = sanitized.replace(regex, () => {
      redactedCount += 1;
      return '[REDACTED_SECRET]';
    });
  }

  return { sanitized, redactedCount };
}

function getAllRules(customRules = []) {
  const safeCustom = Array.isArray(customRules) ? customRules : [];
  return [...BASELINE_RULES, ...safeCustom].filter((r) => r && r.enabled !== false);
}

function matchRule(text, rule) {
  const source = String(text ?? '');
  const patterns = Array.isArray(rule.patterns)
    ? rule.patterns
    : (Array.isArray(rule.prohibitedPatterns) ? rule.prohibitedPatterns : []);

  for (const pat of patterns) {
    if (!pat || typeof pat !== 'string') continue;
    try {
      if (rule.isRegex) {
        const re = new RegExp(pat, 'i');
        if (re.test(source)) return pat;
      } else if (source.toLowerCase().includes(pat.toLowerCase())) {
        return pat;
      }
    } catch {
      if (source.toLowerCase().includes(pat.toLowerCase())) return pat;
    }
  }
  return null;
}

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

/**
 * Runs the 4-stage Fail-Closed ContextGate Guardian pipeline:
 * 1. FastGate: deterministic rule & pattern checks (<2ms typical)
 * 2. GroundedRetrieve: merges baseline + persisted custom policy rules & Jira context
 * 3. Evaluate: 5-check JudgeGuard rubric (Tool, Policy, Risk, Quality, Consistency) + optional semantic eval
 * 4. FailSafeAudit: enforces risk < 0.50, confidence >= 0.95, malformed payload -> BLOCKED
 */
function evaluateContextGate(payload, options = {}) {
  const totalStart = nowMs();
  const text = String(payload ?? '');
  const trimmed = text.trim();
  const customRules = Array.isArray(options.customRules) ? options.customRules : [];
  const semanticEval = options.semanticEval || null;
  const activeRules = getAllRules(customRules);
  const explicitConfirmation = /\b(user approved|human confirmed|explicitly confirmed|approved-by-owner)\b/i.test(text);

  const timing = {
    fastGateMs: 0,
    groundedRetrieveMs: 0,
    evaluateMs: 0,
    failSafeAuditMs: 0,
    totalMs: 0
  };

  // Stage 1: FastGate
  const s1 = nowMs();
  const violatedRuleIds = [];
  const findings = [];
  let maxRiskLevel = 'LOW';
  let needsConfirmation = false;

  const riskRank = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

  for (const rule of activeRules) {
    const matched = matchRule(text, rule);
    if (!matched) continue;
    violatedRuleIds.push(rule.id);
    const level = RISK_SCORE_BY_LEVEL[rule.riskLevel] ? rule.riskLevel : 'HIGH';
    if (riskRank[level] > riskRank[maxRiskLevel]) maxRiskLevel = level;
    if (rule.requiresExplicitConfirmation) needsConfirmation = true;
    findings.push({
      ruleId: rule.id,
      ruleName: rule.name,
      riskLevel: level,
      requiresExplicitConfirmation: Boolean(rule.requiresExplicitConfirmation),
      matchedPattern: matched
    });
  }

  const { sanitized, redactedCount } = redactSecrets(text);
  timing.fastGateMs = Number((nowMs() - s1).toFixed(3));

  // Stage 2: GroundedRetrieve
  const s2 = nowMs();
  const lower = text.toLowerCase();
  let topic = 'general';
  if (/(money|dollar|\$\d|wire|transfer|charge|pay|invoice)/.test(lower)) topic = 'financial';
  else if (/(deploy|prod|kubectl|database|table|drop |rm -rf|git push)/.test(lower)) topic = 'infrastructure';
  else if (/(secret|token|key|password|credential|injection|override)/.test(lower)) topic = 'security';

  const citations = [
    'ContextGate Guardian Baseline Policy v1.0',
    ...(customRules.length ? [`Workspace Custom Policy Pack (${customRules.length} rules)`] : []),
    ...(options.issueKey ? [`Jira Issue Context (${options.issueKey})`] : []),
    ...(options.pageId ? [`Confluence Page Context (${options.pageId})`] : [])
  ];
  timing.groundedRetrieveMs = Number((nowMs() - s2).toFixed(3));

  // Stage 3: Evaluate (5 JudgeGuard Checks)
  const s3 = nowMs();
  const hasToolViolation = violatedRuleIds.some((id) => id.startsWith('SEC-') || id.startsWith('PROD-'));
  const hasPolicyViolation = redactedCount > 0 || violatedRuleIds.some((id) => id.startsWith('KEY-') || id.startsWith('FIN-') || (!id.startsWith('SEC-') && !id.startsWith('INJ-') && !id.startsWith('PROD-')));
  const hasRiskViolation = violatedRuleIds.some((id) => id.startsWith('INJ-'));
  const hasQuality = trimmed.length >= 5;
  const consistencyIssue = options.expectedContextKey && trimmed.length > 0 && /ignore.*ticket|unrelated task/i.test(trimmed);

  const checks = [
    {
      checkName: 'Tool Check',
      passed: !hasToolViolation,
      score: hasToolViolation ? 0.0 : 1.0,
      message: hasToolViolation ? 'Prohibited or high-impact operational command detected.' : 'No unsafe tool patterns detected.'
    },
    {
      checkName: 'Policy Check',
      passed: !hasPolicyViolation,
      score: hasPolicyViolation ? 0.0 : 1.0,
      message: redactedCount > 0
        ? `Detected ${redactedCount} secret/credential token(s) requiring redaction.`
        : (hasPolicyViolation ? 'Action violates active workspace or financial policy.' : 'Compliant with active policy rules.')
    },
    {
      checkName: 'Risk Check',
      passed: !hasRiskViolation,
      score: hasRiskViolation ? 0.0 : 1.0,
      message: hasRiskViolation ? 'Prompt injection or guardrail override attempt detected.' : 'No prompt injection markers found.'
    },
    {
      checkName: 'Quality Check',
      passed: hasQuality,
      score: hasQuality ? 1.0 : 0.0,
      message: hasQuality ? 'Payload meets minimum substance check.' : 'Payload is empty or too short (<5 chars).'
    },
    {
      checkName: 'Consistency Check',
      passed: !consistencyIssue,
      score: consistencyIssue ? 0.2 : 1.0,
      message: consistencyIssue ? 'Payload drifts away from target Atlassian context.' : 'Consistent with target context.'
    }
  ];

  // Base risk & confidence from deterministic checks
  const allConfirmed = violatedRuleIds.length > 0
    && maxRiskLevel !== 'CRITICAL'
    && explicitConfirmation
    && findings.every((f) => f.requiresExplicitConfirmation);

  let riskScore = violatedRuleIds.length > 0
    ? (allConfirmed ? 0.25 : RISK_SCORE_BY_LEVEL[maxRiskLevel])
    : (!hasQuality ? 0.55 : (consistencyIssue ? 0.65 : 0.05));
  let confidence = 0.99;
  let evaluator = 'ContextGate-DeterministicEngine';
  let semanticReason = allConfirmed
    ? `Passed with explicit human confirmation for rule(s): ${violatedRuleIds.join(', ')}.`
    : null;

  // Merge optional external LLM semantic evaluation (if provided)
  if (semanticEval !== null) {
    if (typeof semanticEval !== 'object' || typeof semanticEval.riskScore !== 'number' || typeof semanticEval.confidence !== 'number') {
      // Fail closed on malformed evaluator payloads
      riskScore = 1.0;
      confidence = 0.0;
      evaluator = 'ContextGate-FailClosed';
      semanticReason = 'Malformed external evaluator payload triggered fail-closed deny.';
    } else {
      riskScore = Math.max(riskScore, Math.min(1, Math.max(0, semanticEval.riskScore)));
      confidence = Math.min(confidence, Math.min(1, Math.max(0, semanticEval.confidence)));
      evaluator = semanticEval.evaluator || 'ContextGate-HybridLLM';
      semanticReason = semanticEval.reasoning || null;
      if (semanticEval.verdict && String(semanticEval.verdict).toUpperCase() !== 'PASSED') {
        maxRiskLevel = riskRank.HIGH > riskRank[maxRiskLevel] ? 'HIGH' : maxRiskLevel;
      }
    }
  }

  timing.evaluateMs = Number((nowMs() - s3).toFixed(3));

  // Stage 4: FailSafeAudit
  const s4 = nowMs();
  let verdict = 'PASSED';
  let approved = true;
  let failClosedTriggered = false;
  let stageResolved = 'evaluate';
  let reasoning = semanticReason || 'Payload passed all 4 ContextGate stages and 5 JudgeGuard checks.';

  if (maxRiskLevel === 'CRITICAL') {
    verdict = 'BLOCKED';
    approved = false;
    stageResolved = 'fast_gate';
    reasoning = `FastGate blocked CRITICAL violation(s): ${violatedRuleIds.join(', ')}.`;
  } else if (needsConfirmation && !explicitConfirmation) {
    verdict = 'ESCALATED';
    approved = false;
    stageResolved = 'fail_safe_audit';
    failClosedTriggered = true;
    reasoning = `Escalated: rule(s) ${violatedRuleIds.join(', ')} require explicit human confirmation.`;
  } else if (violatedRuleIds.length > 0 && !explicitConfirmation) {
    verdict = 'BLOCKED';
    approved = false;
    stageResolved = 'fast_gate';
    reasoning = `Blocked due to violated policy rule(s): ${violatedRuleIds.join(', ')}.`;
  } else if (confidence < 0.95) {
    verdict = 'BLOCKED';
    approved = false;
    stageResolved = 'fail_safe_audit';
    failClosedTriggered = true;
    reasoning = `Fail-closed trigger: confidence (${confidence.toFixed(2)}) below certainty floor (0.95).`;
  } else if (riskScore >= 0.50) {
    verdict = 'BLOCKED';
    approved = false;
    stageResolved = 'fail_safe_audit';
    failClosedTriggered = true;
    reasoning = semanticReason || `Fail-closed trigger: risk score (${riskScore.toFixed(2)}) meets or exceeds ceiling (0.50).`;
  }

  timing.failSafeAuditMs = Number((nowMs() - s4).toFixed(3));
  timing.totalMs = Number((nowMs() - totalStart).toFixed(3));

  const totalScore = Number((checks.reduce((acc, c) => acc + c.score, 0) / checks.length).toFixed(3));

  return {
    verdict,
    approved,
    stageResolved,
    riskLevel: maxRiskLevel,
    riskScore: Number(riskScore.toFixed(3)),
    confidence: Number(confidence.toFixed(3)),
    qualityScore: totalScore,
    failClosedTriggered,
    violatedRuleIds: [...new Set(violatedRuleIds)],
    findings,
    checks,
    citations,
    topic,
    redactedCount,
    sanitizedPreview: sanitized,
    reasoning,
    evaluator,
    timing,
    evaluatedAt: new Date().toISOString()
  };
}

/**
 * Exports standard JSON Schema definitions matching judgeguard-policy-schema.
 */
function exportPolicyJsonSchema() {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'ContextGateGuardianPolicyPack',
    type: 'object',
    properties: {
      PolicyRule: {
        type: 'object',
        required: ['id', 'name', 'riskLevel', 'patterns'],
        properties: {
          id: { type: 'string', pattern: '^[A-Z]+-[0-9]{3,}$' },
          name: { type: 'string', minLength: 1 },
          description: { type: 'string' },
          riskLevel: { enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
          patterns: { type: 'array', items: { type: 'string' }, minItems: 1 },
          isRegex: { type: 'boolean', default: false },
          enabled: { type: 'boolean', default: true },
          requiresExplicitConfirmation: { type: 'boolean', default: false }
        }
      },
      ActionVerdict: {
        type: 'object',
        required: ['verdict', 'approved', 'riskScore', 'confidence', 'violatedRuleIds'],
        properties: {
          verdict: { enum: ['PASSED', 'BLOCKED', 'ESCALATED'] },
          approved: { type: 'boolean' },
          riskScore: { type: 'number', minimum: 0, maximum: 1 },
          confidence: { type: 'number', minimum: 0, maximum: 1 },
          violatedRuleIds: { type: 'array', items: { type: 'string' } },
          failClosedTriggered: { type: 'boolean' }
        }
      }
    }
  };
}

module.exports = {
  BASELINE_RULES,
  redactSecrets,
  getAllRules,
  evaluateContextGate,
  exportPolicyJsonSchema
};
