/**
 * Real Atlassian Cloud REST Helpers (@forge/api)
 * Uses asUser() for interactive user/Rovo calls and asApp() for automated triggers.
 */

const api = require('@forge/api');
const { route } = api;

function extractAdfText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(extractAdfText).filter(Boolean).join(' ');
  const parts = [];
  if (typeof node.text === 'string') parts.push(node.text);
  if (Array.isArray(node.content)) {
    const child = node.content.map(extractAdfText).filter(Boolean).join(node.type === 'doc' ? '\n' : ' ');
    if (child) parts.push(child);
  }
  return parts.join(' ').replace(/\s+\n/g, '\n').trim();
}

function buildAdfFromText(text) {
  const lines = String(text ?? '').split(/\r?\n/);
  const content = [];
  let paragraphBuf = [];

  const flushParagraph = () => {
    const joined = paragraphBuf.join('\n').trim();
    if (joined) {
      content.push({
        type: 'paragraph',
        content: [{ type: 'text', text: joined.slice(0, 8000) }]
      });
    }
    paragraphBuf = [];
  };

  for (const line of lines) {
    if (!line.trim()) {
      flushParagraph();
    } else {
      paragraphBuf.push(line);
    }
  }
  flushParagraph();

  if (content.length === 0) {
    content.push({ type: 'paragraph', content: [{ type: 'text', text: '(empty)' }] });
  }

  return { type: 'doc', version: 1, content };
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function textToStorageHtml(text) {
  const escaped = escapeHtml(text);
  const paragraphs = escaped
    .split(/\n\n+/)
    .map((block) => `<p>${block.replace(/\n/g, '<br/>')}</p>`)
    .join('');
  return paragraphs || '<p></p>';
}

async function fetchJiraIssue(issueKey, { useApp = false } = {}) {
  const client = useApp ? api.asApp() : api.asUser();
  const res = await client.requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,status,priority,issuetype,project,labels,comment`
  );
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Failed to load Jira issue ${issueKey} (HTTP ${res.status}): ${body.slice(0, 180)}`);
  }
  const data = await res.json();
  const f = data.fields || {};
  const comments = (f.comment?.comments || []).slice(-5).map((c) => ({
    author: c.author?.displayName || 'Unknown',
    body: extractAdfText(c.body),
    created: c.created
  }));

  return {
    key: data.key,
    id: data.id,
    summary: f.summary || '',
    description: extractAdfText(f.description),
    status: f.status?.name || 'Unknown',
    priority: f.priority?.name || 'None',
    issueType: f.issuetype?.name || 'Task',
    projectKey: f.project?.key || '',
    labels: f.labels || [],
    comments
  };
}

async function postJiraComment(issueKey, bodyText, { useApp = false } = {}) {
  const client = useApp ? api.asApp() : api.asUser();
  const res = await client.requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: buildAdfFromText(bodyText) })
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Failed to post comment on ${issueKey} (HTTP ${res.status}): ${body.slice(0, 180)}`);
  }
  return res.json();
}

async function listConfluenceSpaces() {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?limit=25`);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Failed to list Confluence spaces (HTTP ${res.status}): ${body.slice(0, 180)}`);
  }
  const data = await res.json();
  return (data.results || []).map((s) => ({ id: s.id, key: s.key, name: s.name }));
}

async function fetchConfluencePage(pageId) {
  const res = await api.asUser().requestConfluence(
    route`/wiki/api/v2/pages/${pageId}?body-format=storage`
  );
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Failed to fetch Confluence page ${pageId} (HTTP ${res.status}): ${body.slice(0, 180)}`);
  }
  const data = await res.json();
  const rawHtml = data.body?.storage?.value || '';
  const plainText = rawHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    id: data.id,
    title: data.title || '',
    spaceId: data.spaceId || '',
    status: data.status || 'current',
    text: plainText
  };
}

async function createConfluencePage({ spaceId, title, bodyText }) {
  let targetSpaceId = spaceId;
  if (!targetSpaceId) {
    const spaces = await listConfluenceSpaces();
    if (spaces.length === 0) {
      throw new Error('No accessible Confluence space found to publish ADR.');
    }
    targetSpaceId = spaces[0].id;
  }

  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      spaceId: String(targetSpaceId),
      status: 'current',
      title: String(title || 'Co-Thinker ADR').slice(0, 200),
      body: {
        representation: 'storage',
        value: textToStorageHtml(bodyText)
      }
    })
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Failed to create Confluence page (HTTP ${res.status}): ${body.slice(0, 180)}`);
  }
  const page = await res.json();
  return {
    id: page.id,
    title: page.title,
    spaceId: page.spaceId,
    webUi: page._links?.webui || ''
  };
}

module.exports = {
  extractAdfText,
  buildAdfFromText,
  textToStorageHtml,
  fetchJiraIssue,
  postJiraComment,
  listConfluenceSpaces,
  fetchConfluencePage,
  createConfluencePage
};
