import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  CodeBlock,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
  useProductContext
} from '@forge/react';
import { invoke } from '@forge/bridge';

function ConfluenceBylineApp() {
  const context = useProductContext();
  const pageId = context?.extension?.content?.id || '';

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [modelKey, setModelKey] = useState('');
  const [error, setError] = useState('');

  const load = async (overrideKey = null) => {
    if (!pageId) return;
    try {
      setLoading(true);
      setError('');
      const res = await invoke('getConfluenceAnalysis', {
        pageId,
        modelKey: overrideKey || null
      });
      setData(res);
      setModelKey(res.model?.key || '');
    } catch (err) {
      setError(err?.message || 'Could not analyze Confluence page.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [pageId]);

  if (loading && !data) {
    return (
      <Inline alignBlock="center" space="space.100">
        <Spinner size="medium" />
        <Text>Running Co-Thinker & ContextGate review…</Text>
      </Inline>
    );
  }

  const options = (data?.models || []).map((m) => ({ label: `${m.emoji} ${m.name}`, value: m.key }));

  return (
    <Stack space="space.150">
      <Heading as="h3">Co-Thinker & ContextGate Page Review</Heading>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {data && (
        <Stack space="space.100">
          <Inline space="space.100" alignBlock="center">
            <Lozenge appearance={data.gate?.verdict === 'PASSED' ? 'success' : 'removed'} isBold>
              ContextGate: {data.gate?.verdict}
            </Lozenge>
            <Text>Risk: {data.gate?.riskLevel} ({data.gate?.riskScore})</Text>
            <Text>Lens: {data.model?.emoji} {data.model?.name}</Text>
          </Inline>
          {data.gate?.redactedCount > 0 && (
            <SectionMessage appearance="warning">
              <Text>Detected {data.gate.redactedCount} secret(s) on this Confluence page! Rotate and remove exposed credentials.</Text>
            </SectionMessage>
          )}
          <Inline space="space.100" alignBlock="center">
            <Select
              options={options}
              value={options.find((o) => o.value === modelKey)}
              onChange={(opt) => setModelKey(opt?.value || '')}
            />
            <Button appearance="primary" onClick={() => load(modelKey)}>Re-Analyze Page</Button>
          </Inline>
          <CodeBlock language="markdown" text={data.analysis || ''} />
        </Stack>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <ConfluenceBylineApp />
  </React.StrictMode>
);
