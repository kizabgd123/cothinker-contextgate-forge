/**
 * External LLM Adapter (Zero Paid Forge LLM APIs!)
 * Optional provider chain using encrypted Forge environment variables:
 *   - GEMINI_API_KEY (+ optional GEMINI_MODEL, default gemini-2.5-flash)
 *   - EXTERNAL_LLM_BASE_URL + EXTERNAL_LLM_API_KEY (+ optional EXTERNAL_LLM_MODEL)
 * When no external key is set, callers cleanly use native Rovo reasoning or Co-Thinker deterministic synthesis.
 */

const { parseModelOutput } = require('./cothinker');

async function callExternalLlm(systemPrompt, userPrompt, fetchImpl = null) {
  const httpFetch = fetchImpl || globalThis.fetch;
  if (typeof httpFetch !== 'function') {
    return { used: false, reason: 'fetch_unavailable' };
  }

  // 1. Optional Google Gemini API (user-configured via `forge variables set --encrypt GEMINI_API_KEY ...`)
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    try {
      const res = await httpFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 900 }
        })
      });
      if (res.ok) {
        const data = await res.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        let rawText = '';
        let extraReasoning = '';
        for (const p of parts) {
          if (typeof p?.text === 'string') {
            if (p.thought) extraReasoning += p.text;
            else rawText += p.text;
          }
        }
        const parsed = parseModelOutput(rawText, extraReasoning);
        if (parsed.answer) {
          return { used: true, provider: `gemini:${model}`, ...parsed };
        }
      }
    } catch (err) {
      console.warn('[LLM] Gemini call failed, falling back:', err?.message || err);
    }
  }

  // 2. Optional OpenAI-compatible external endpoint (e.g., OpenRouter / OpenAI / self-hosted gateway)
  const extBase = process.env.EXTERNAL_LLM_BASE_URL;
  const extKey = process.env.EXTERNAL_LLM_API_KEY;
  if (extBase && extKey) {
    const model = process.env.EXTERNAL_LLM_MODEL || 'gpt-4o-mini';
    const url = `${extBase.replace(/\/+$/, '')}/chat/completions`;
    try {
      const res = await httpFetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${extKey}`
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ],
          temperature: 0.3,
          max_tokens: 900
        })
      });
      if (res.ok) {
        const data = await res.json();
        const message = data?.choices?.[0]?.message || {};
        const parsed = parseModelOutput(message.content || '', message.reasoning_content || '');
        if (parsed.answer) {
          return { used: true, provider: `openai_compat:${model}`, ...parsed };
        }
      }
    } catch (err) {
      console.warn('[LLM] External OpenAI-compat call failed, falling back:', err?.message || err);
    }
  }

  return { used: false, reason: 'no_external_llm_configured' };
}

module.exports = { callExternalLlm };
