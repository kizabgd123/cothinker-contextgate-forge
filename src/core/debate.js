/**
 * Multi-Role Consensus Debate Engine (Forge Serverless Port)
 * Ported from gemma_neki/debate/engine.py:
 *   Analyst -> Solution -> Critic -> Security -> Optimizer -> Weighted Vote + Veto Rules
 */

const { selectModel } = require('./cothinker');
const { evaluateContextGate } = require('./contextgate');

const ROLE_RELIABILITY = {
  Analyst: 0.90,
  Solution: 0.85,
  Critic: 0.92,
  Security: 1.00,
  Optimizer: 0.85
};

/**
 * Runs a deterministic 5-role structured debate anchored in ContextGate verdicts & Co-Thinker lenses.
 */
function runConsensusDebate(proposalText, options = {}) {
  const text = String(proposalText ?? '').trim();
  const issueKey = options.issueKey || 'DECISION';
  const gate = evaluateContextGate(text, {
    customRules: options.customRules || [],
    issueKey
  });
  const lens = selectModel(text, options.modelKey || null);

  const hasClearCriteria = /(done|criteria|test|verify|verifik|acceptance|kpi|metric|rollback)/i.test(text);
  const hasHighScope = text.length > 400 || /(migration|architecture|production|database|breaking|security|auth)/i.test(text);
  const hasCriticalSecurity = gate.riskLevel === 'CRITICAL' || gate.violatedRuleIds.some((id) => id.startsWith('SEC-') || id.startsWith('KEY-') || id.startsWith('INJ-'));
  const needsEscalation = gate.verdict === 'ESCALATED';

  const rounds = [
    {
      role: 'Analyst',
      summary: `Mapped ${issueKey} via ${lens.name} (${lens.key}). Complexity: ${hasHighScope ? 'High / Cross-cutting' : 'Moderate / Bounded'}. Context topic: ${gate.topic}.`
    },
    {
      role: 'Solution',
      summary: hasCriticalSecurity
        ? 'Proposed remediation: strip exposed secrets, remove destructive/override patterns, and re-submit through ContextGate.'
        : 'Proposed path: deliver minimal scoped change behind explicit verification checks and link decision to Confluence ADR.'
    },
    {
      role: 'Critic',
      summary: hasClearCriteria
        ? 'Verification criteria detected; logical plan appears falsifiable and testable.'
        : 'Logical flaw flagged: missing explicit Definition of Done, rollback plan, or measurable test gate.'
    },
    {
      role: 'Security',
      summary: hasCriticalSecurity
        ? `HIGH/CRITICAL risk veto triggered by rules: ${gate.violatedRuleIds.join(', ')}.`
        : (needsEscalation
          ? `Escalation required pending human sign-off for rules: ${gate.violatedRuleIds.join(', ')}.`
          : 'Zero critical policy violations, secrets, or prompt injection patterns detected.')
    },
    {
      role: 'Optimizer',
      summary: hasHighScope
        ? 'Split rollout into 2 reversible slices using feature flags and automated telemetry checks.'
        : 'Ship as a single atomic PR with ContextGate audit evidence attached to the Jira issue.'
    }
  ];

  const votes = {
    Analyst: {
      vote: text.length >= 15 ? 'Approved' : 'Rejected',
      confidence: text.length >= 15 ? 0.88 : 0.90,
      reason: text.length >= 15 ? 'Problem scope is coherent.' : 'Insufficient context to analyze.'
    },
    Solution: {
      vote: hasCriticalSecurity ? 'Rejected' : 'Approved',
      confidence: hasCriticalSecurity ? 0.95 : 0.82,
      reason: hasCriticalSecurity ? 'Proposal contains unsafe primitives.' : 'Executable incremental path available.'
    },
    Critic: {
      vote: hasClearCriteria ? 'Approved' : 'Rejected',
      confidence: hasClearCriteria ? 0.86 : 0.78,
      reason: hasClearCriteria ? 'Acceptance/verification signals present.' : 'Add explicit tests and rollback criteria.'
    },
    Security: {
      vote: gate.approved ? 'Approved' : 'Rejected',
      confidence: hasCriticalSecurity ? 1.0 : (needsEscalation ? 0.92 : 0.97),
      reason: gate.reasoning
    },
    Optimizer: {
      vote: 'Approved',
      confidence: 0.84,
      reason: hasHighScope ? 'Phased rollout reduces blast radius.' : 'Low overhead single-slice delivery.'
    }
  };

  // Veto & weighted aggregation (exact semantics from gemma_neki/debate/engine.py)
  const conflicts = [];
  if (hasCriticalSecurity && votes.Security.vote === 'Rejected' && votes.Security.confidence === 1.0) {
    return {
      decision: 'REJECTED_SECURITY_VETO',
      label: 'REJECTED: Security Veto (Critical violations detected)',
      confidence: 1.0,
      lens: lens.key,
      gateVerdict: gate,
      rounds,
      votes,
      conflicts: [`Security Veto: ${gate.violatedRuleIds.join(', ')}`]
    };
  }

  let totalWeight = 0;
  let weightedScore = 0;
  for (const [role, voteData] of Object.entries(votes)) {
    const reliability = ROLE_RELIABILITY[role] || 0.8;
    const weight = reliability * voteData.confidence;
    weightedScore += (voteData.vote === 'Approved' ? 1 : 0) * weight;
    totalWeight += weight;
    if (voteData.vote === 'Rejected') {
      conflicts.push(`${role}: ${voteData.reason}`);
    }
  }

  const finalScore = totalWeight > 0 ? weightedScore / totalWeight : 0;
  let decision = 'REJECTED';
  let label = 'REJECTED: Majority of weighted roles rejected.';
  if (needsEscalation) {
    decision = 'ESCALATED';
    label = 'ESCALATED: Human confirmation required before proceeding.';
  } else if (finalScore > 0.7) {
    decision = 'APPROVED';
    label = 'APPROVED: Strong multi-role consensus reached.';
  } else if (finalScore > 0.4) {
    decision = 'CONDITIONALLY_APPROVED';
    label = 'CONDITIONALLY APPROVED: Moderate consensus — resolve flagged conflicts.';
  }

  return {
    decision,
    label,
    confidence: Number(finalScore.toFixed(3)),
    lens: lens.key,
    gateVerdict: gate,
    rounds,
    votes,
    conflicts
  };
}

module.exports = {
  ROLE_RELIABILITY,
  runConsensusDebate
};
