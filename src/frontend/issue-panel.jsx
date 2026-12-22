import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  ButtonGroup,
  CodeBlock,
  DynamicTable,
  Heading,
  HelperMessage,
  Inline,
  Label,
  Lozenge,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Strong,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  Textfield,
  useProductContext,
  xcss
} from '@forge/react';
import { invoke } from '@forge/bridge';

const cardStyle = xcss({
  padding: 'space.150',
  backgroundColor: 'elevation.surface.sunken',
  borderRadius: 'border.radius'
});

const verdictAppearance = (verdict) => {
  if (verdict === 'PASSED') return 'success';
  if (verdict === 'ESCALATED') return 'moved';
  return 'removed';
};

function IssuePanelApp() {
  const context = useProductContext();
  const issueKey = context?.extension?.issue?.key || '';

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [issue, setIssue] = useState(null);
  const [models, setModels] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const [audit, setAudit] = useState([]);
  const [memory, setMemory] = useState([]);
  const [llmConfigured, setLlmConfigured] = useState(false);

  const [selectedModel, setSelectedModel] = useState('AUTO');
  const [lang, setLang] = useState('en');
  const [customInput, setCustomInput] = useState('');
  const [draftComment, setDraftComment] = useState('');
  const [adrTitle, setAdrTitle] = useState('');
  const [selectedSpaceId, setSelectedSpaceId] = useState('');

  const [analysisResult, setAnalysisResult] = useState(null);
  const [gateResult, setGateResult] = useState(null);
  const [debateResult, setDebateResult] = useState(null);

  useEffect(() => {
    if (!issueKey) return;
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const data = await invoke('getIssueWorkspace', { issueKey });
        if (!active) return;
        setIssue(data.issue);
        setModels(data.models || []);
        setSpaces(data.spaces || []);
        setAudit(data.audit || []);
        setMemory(data.memory || []);
        setLlmConfigured(Boolean(data.llmConfigured));
        setGateResult(data.initialGate || null);
        setSelectedSpaceId(data.spaces?.[0]?.id || '');
        if (data.issue) {
          setCustomInput(`${data.issue.summary}\n${data.issue.description || ''}`.trim());
          setAdrTitle(`${data.issue.key} — ADR: ${data.issue.summary}`.slice(0, 120));
        }
      } catch (err) {
        if (active) setError(err?.message || 'Failed to load Jira issue context.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [issueKey]);

  const handleAnalyze = async () => {
    setBusy(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await invoke('runCoThinker', {
        issueKey,
        text: customInput,
        modelKey: selectedModel,
        lang,
        summary: issue?.summary,
        status: issue?.status
      });
      setAnalysisResult(res);
      setGateResult(res.gate);
      setAudit(res.audit || []);
      setMemory(res.memory || []);
      setDraftComment(res.answer || '');
      if (res.extractedMemoryCount > 0) {
        setStatusMsg(`Saved ${res.extractedMemoryCount} new memory directive(s) to workspace storage.`);
      }
    } catch (err) {
      setError(err?.message || 'Co-Thinker analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEvaluateGate = async () => {
    setBusy(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await invoke('evaluateGate', {
        contextKey: issueKey,
        text: draftComment || customInput,
        source: 'jira_issue_panel'
      });
      setGateResult(res.gate);
      setAudit(res.audit || []);
    } catch (err) {
      setError(err?.message || 'ContextGate evaluation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDebate = async () => {
    setBusy(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await invoke('runDebate', {
        issueKey,
        text: customInput,
        modelKey: selectedModel
      });
      setDebateResult(res.debate);
      setGateResult(res.debate?.gateVerdict || null);
      setAudit(res.audit || []);
    } catch (err) {
      setError(err?.message || 'Consensus debate failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePostComment = async () => {
    const body = draftComment || analysisResult?.answer || customInput;
    if (!body.trim()) return;
    setBusy(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await invoke('postComment', { issueKey, text: body });
      setAudit(res.audit || []);
      if (res.blocked) {
        setGateResult(res.gate);
        setError(`BLOCKED by ContextGate (${res.gate.violatedRuleIds.join(', ')}): ${res.gate.reasoning}`);
      } else if (res.ok) {
        setStatusMsg(`Posted guarded Jira comment #${res.commentId}${res.redactedCount > 0 ? ` (${res.redactedCount} secret(s) redacted)` : ''}.`);
      } else {
        setError(res.error || 'Could not post comment.');
      }
    } catch (err) {
      setError(err?.message || 'Failed to post Jira comment.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishAdr = async () => {
    const body = draftComment || analysisResult?.answer || customInput;
    if (!body.trim()) return;
    setBusy(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await invoke('publishAdr', {
        issueKey,
        title: adrTitle,
        text: body,
        spaceId: selectedSpaceId || null
      });
      if (res.blocked) {
        setGateResult(res.gate);
        setError(`Confluence ADR BLOCKED by ContextGate (${res.gate.violatedRuleIds.join(', ')}).`);
      } else if (res.ok) {
        setAudit(res.audit || []);
        setStatusMsg(`Published Confluence ADR "${res.page.title}" (ID: ${res.page.id}).`);
      }
    } catch (err) {
      setError(err?.message || 'Failed to publish Confluence ADR.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Inline alignBlock="center" space="space.100">
        <Spinner size="medium" />
        <Text>Loading Co-Thinker & ContextGate Guardian…</Text>
      </Inline>
    );
  }

  const modelOptions = [
    { label: 'Auto-Select (Co-Thinker v3)', value: 'AUTO' },
    ...models.map((m) => ({ label: `${m.emoji} ${m.name}`, value: m.key }))
  ];
  const spaceOptions = spaces.map((s) => ({ label: `${s.name} (${s.key})`, value: s.id }));

  return (
    <Stack space="space.150">
      <Inline spread="space-between" alignBlock="center">
        <Inline space="space.100" alignBlock="center">
          <Heading as="h3">Co-Thinker × ContextGate Guardian</Heading>
          {gateResult && (
            <Lozenge appearance={verdictAppearance(gateResult.verdict)} isBold>
              {gateResult.verdict} · risk {gateResult.riskScore}
            </Lozenge>
          )}
        </Inline>
        <Badge appearance={llmConfigured ? 'added' : 'default'}>
          {llmConfigured ? 'Hybrid External LLM' : 'Zero-Cost Deterministic / Rovo'}
        </Badge>
      </Inline>

      {error && (
        <SectionMessage appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {statusMsg && (
        <SectionMessage appearance="success">
          <Text>{statusMsg}</Text>
        </SectionMessage>
      )}

      <Tabs id="cothinker-tabs">
        <TabList>
          <Tab>Co-Thinker</Tab>
          <Tab>ContextGate</Tab>
          <Tab>Debate</Tab>
          <Tab>Audit ({audit.length})</Tab>
        </TabList>

        <TabPanel>
          <Stack space="space.150">
            <Inline space="space.150" alignBlock="end">
              <Box>
                <Label labelFor="model-select">Mental Model Lens</Label>
                <Select
                  inputId="model-select"
                  options={modelOptions}
                  value={modelOptions.find((o) => o.value === selectedModel)}
                  onChange={(opt) => setSelectedModel(opt?.value || 'AUTO')}
                />
              </Box>
              <Box>
                <Label labelFor="lang-select">Language</Label>
                <Select
                  inputId="lang-select"
                  options={[
                    { label: 'English', value: 'en' },
                    { label: 'Srpski', value: 'sr' }
                  ]}
                  value={lang === 'sr' ? { label: 'Srpski', value: 'sr' } : { label: 'English', value: 'en' }}
                  onChange={(opt) => setLang(opt?.value || 'en')}
                />
              </Box>
            </Inline>

            <Box>
              <Label labelFor="context-input">Issue Context / Custom Prompt</Label>
              <TextArea
                id="context-input"
                minimumRows={3}
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
              />
              <HelperMessage>Tip: include "rule:", "decision:", or "fact:" lines to save persistent workspace memory.</HelperMessage>
            </Box>

            <ButtonGroup>
              <Button appearance="primary" isDisabled={busy} onClick={handleAnalyze}>
                {busy ? 'Running…' : 'Analyze with Co-Thinker'}
              </Button>
              <Button isDisabled={busy} onClick={handleDebate}>
                Run 5-Role Debate
              </Button>
            </ButtonGroup>

            {analysisResult && (
              <Box xcss={cardStyle}>
                <Stack space="space.100">
                  <Inline spread="space-between" alignBlock="center">
                    <Text><Strong>{analysisResult.model.emoji} {analysisResult.model.name}</Strong> ({analysisResult.model.selectionMode})</Text>
                    <Lozenge appearance="inprogress">{analysisResult.provider}</Lozenge>
                  </Inline>
                  <CodeBlock language="markdown" text={analysisResult.answer} />
                </Stack>
              </Box>
            )}

            <Box>
              <Label labelFor="draft-comment">Guarded Output (Jira Comment / Confluence ADR)</Label>
              <TextArea
                id="draft-comment"
                minimumRows={3}
                value={draftComment}
                onChange={(e) => setDraftComment(e.target.value)}
                placeholder="Analysis output or draft action to gate and publish…"
              />
            </Box>

            <Inline space="space.100" alignBlock="end">
              <Box>
                <Label labelFor="adr-title">ADR Page Title</Label>
                <Textfield id="adr-title" value={adrTitle} onChange={(e) => setAdrTitle(e.target.value)} />
              </Box>
              {spaceOptions.length > 0 && (
                <Box>
                  <Label labelFor="space-select">Space</Label>
                  <Select
                    inputId="space-select"
                    options={spaceOptions}
                    value={spaceOptions.find((o) => o.value === selectedSpaceId)}
                    onChange={(opt) => setSelectedSpaceId(opt?.value || '')}
                  />
                </Box>
              )}
            </Inline>

            <ButtonGroup>
              <Button appearance="primary" isDisabled={busy} onClick={handlePostComment}>
                Post Guarded Jira Comment
              </Button>
              <Button isDisabled={busy || spaceOptions.length === 0} onClick={handlePublishAdr}>
                Publish Confluence ADR
              </Button>
            </ButtonGroup>
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.150">
            <Button appearance="primary" isDisabled={busy} onClick={handleEvaluateGate}>
              Run 4-Stage Fail-Closed Gate
            </Button>

            {gateResult && (
              <Box xcss={cardStyle}>
                <Stack space="space.100">
                  <Inline space="space.100" alignBlock="center">
                    <Lozenge appearance={verdictAppearance(gateResult.verdict)} isBold>{gateResult.verdict}</Lozenge>
                    <Text>Risk: <Strong>{gateResult.riskLevel}</Strong> ({gateResult.riskScore})</Text>
                    <Text>Confidence: <Strong>{gateResult.confidence}</Strong></Text>
                    <Text>Total: <Strong>{gateResult.timing?.totalMs ?? 0} ms</Strong></Text>
                  </Inline>
                  <Text>{gateResult.reasoning}</Text>
                  {gateResult.violatedRuleIds?.length > 0 && (
                    <Text><Strong>Violated Rules:</Strong> {gateResult.violatedRuleIds.join(', ')}</Text>
                  )}
                  <DynamicTable
                    head={{
                      cells: [
                        { key: 'check', content: 'Check' },
                        { key: 'status', content: 'Status' },
                        { key: 'detail', content: 'Detail' }
                      ]
                    }}
                    rows={(gateResult.checks || []).map((c, idx) => ({
                      key: `chk-${idx}`,
                      cells: [
                        { key: 'check', content: c.checkName },
                        { key: 'status', content: <Lozenge appearance={c.passed ? 'success' : 'removed'}>{c.passed ? 'PASS' : 'FAIL'}</Lozenge> },
                        { key: 'detail', content: c.message }
                      ]
                    }))}
                  />
                  {gateResult.redactedCount > 0 && (
                    <SectionMessage appearance="warning">
                      <Text>Detected & redacted {gateResult.redactedCount} secret token(s). Preview:</Text>
                      <CodeBlock language="text" text={gateResult.sanitizedPreview} />
                    </SectionMessage>
                  )}
                </Stack>
              </Box>
            )}
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.150">
            <Button appearance="primary" isDisabled={busy} onClick={handleDebate}>
              Execute 5-Role Consensus Debate
            </Button>
            {debateResult && (
              <Box xcss={cardStyle}>
                <Stack space="space.100">
                  <Inline space="space.100" alignBlock="center">
                    <Lozenge appearance={debateResult.decision.startsWith('APPROVED') ? 'success' : (debateResult.decision === 'ESCALATED' ? 'moved' : 'removed')} isBold>
                      {debateResult.decision}
                    </Lozenge>
                    <Text>Score: <Strong>{debateResult.confidence}</Strong> · Lens: {debateResult.lens}</Text>
                  </Inline>
                  <Text>{debateResult.label}</Text>
                  <DynamicTable
                    head={{
                      cells: [
                        { key: 'role', content: 'Role' },
                        { key: 'vote', content: 'Vote' },
                        { key: 'summary', content: 'Assessment' }
                      ]
                    }}
                    rows={debateResult.rounds.map((r) => ({
                      key: r.role,
                      cells: [
                        { key: 'role', content: <Strong>{r.role}</Strong> },
                        {
                          key: 'vote',
                          content: (
                            <Lozenge appearance={debateResult.votes[r.role]?.vote === 'Approved' ? 'success' : 'removed'}>
                              {debateResult.votes[r.role]?.vote} ({debateResult.votes[r.role]?.confidence})
                            </Lozenge>
                          )
                        },
                        { key: 'summary', content: r.summary }
                      ]
                    }))}
                  />
                </Stack>
              </Box>
            )}
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.150">
            <DynamicTable
              emptyView={<Text>No ContextGate audit entries for {issueKey} yet.</Text>}
              head={{
                cells: [
                  { key: 'action', content: 'Action' },
                  { key: 'verdict', content: 'Verdict' },
                  { key: 'latency', content: 'ms' },
                  { key: 'summary', content: 'Summary' }
                ]
              }}
              rows={audit.map((e) => ({
                key: e.id,
                cells: [
                  { key: 'action', content: e.action },
                  { key: 'verdict', content: <Lozenge appearance={verdictAppearance(e.verdict)}>{e.verdict}</Lozenge> },
                  { key: 'latency', content: String(e.totalMs ?? 0) },
                  { key: 'summary', content: e.summary }
                ]
              }))}
            />
            {memory.length > 0 && (
              <Box xcss={cardStyle}>
                <Stack space="space.050">
                  <Text><Strong>Active Workspace Memory ({memory.length})</Strong></Text>
                  {memory.slice(0, 5).map((m) => (
                    <Text key={m.id}>• [{m.kind}] {m.text}</Text>
                  ))}
                </Stack>
              </Box>
            )}
          </Stack>
        </TabPanel>
      </Tabs>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <IssuePanelApp />
  </React.StrictMode>
);
