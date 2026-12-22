/**
 * Forge Function Entrypoint
 */

const { resolverHandler } = require('./handlers/resolvers');
const {
  analyzeIssueAction,
  evaluateContextGateAction,
  debateDecisionAction,
  auditHistoryAction,
  postGuardedCommentAction,
  createConfluenceAdrAction,
  listMemoryAction
} = require('./handlers/actions');
const { onJiraIssueEvent } = require('./handlers/triggers');

module.exports = {
  resolverHandler,
  analyzeIssueAction,
  evaluateContextGateAction,
  debateDecisionAction,
  auditHistoryAction,
  postGuardedCommentAction,
  createConfluenceAdrAction,
  listMemoryAction,
  onJiraIssueEvent
};
