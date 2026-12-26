import { env } from '../config/env.js';

const modelCooldowns = new Map();

function isCoolingDown(key) {
  const until = modelCooldowns.get(key) || 0;
  return Date.now() < until;
}

function markCooldown(key, ms) {
  modelCooldowns.set(key, Date.now() + ms);
}

function buildProviderCandidates() {
  const geminiModels = [
    env.geminiModel,
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
    'gemini-3-flash-preview',
    'gemma-4-26b-a4b-it',
  ].filter(Boolean);

  const groqModels = [
    env.groqModel,
    'openai/gpt-oss-20b',
    'openai/gpt-oss-safeguard-20b',
    'allam-2-7b',
  ].filter(Boolean);

  const candidates = [];
  const addGemini = () => {
    if (!env.geminiApiKey) return;
    for (const model of [...new Set(geminiModels)]) {
      candidates.push({ provider: 'gemini', model });
    }
  };
  const addGroq = () => {
    if (!env.groqApiKey) return;
    for (const model of [...new Set(groqModels)]) {
      candidates.push({ provider: 'groq', model });
    }
  };

  if (env.llmProvider === 'none') return [];
  if (env.llmProvider === 'groq') {
    addGroq();
    addGemini();
  } else {
    addGemini();
    addGroq();
  }
  return candidates;
}

async function callGemini(model, { systemPrompt, userPrompt, temperature, maxOutputTokens, jsonMode }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.llmTimeoutMs);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
    const isGemma = /^gemma/i.test(model);
    const body = isGemma
      ? {
          contents: [
            {
              role: 'user',
              parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }],
            },
          ],
          generationConfig: {
            temperature,
            maxOutputTokens,
          },
        }
      : {
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature,
            maxOutputTokens,
            ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
            ...(/(2\.5|3|flash)/i.test(model)
              ? { thinkingConfig: { thinkingBudget: 0 } }
              : {}),
          },
        };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const err = new Error(`Gemini HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }

    const data = await res.json();
    const text =
      data?.candidates?.[0]?.content?.parts
        ?.filter((p) => !p.thought)
        .map((p) => p.text || '')
        .join('')
        .trim() || '';
    if (!text) throw new Error('Empty Gemini response');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function callGroq(model, { systemPrompt, userPrompt, temperature, maxOutputTokens, jsonMode }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.llmTimeoutMs);
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.groqApiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxOutputTokens,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const err = new Error(`Groq HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }

    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim() || '';
    if (!text) throw new Error('Empty Groq response');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export function hasConfiguredLlm() {
  return buildProviderCandidates().length > 0;
}

/**
 * Execute an LLM text/JSON completion across configured Gemini/Groq providers
 * with per-model rate-limit cooldowns and bounded timeout. Returns null on total fallback.
 */
export async function generateLlmCompletion({
  systemPrompt,
  userPrompt,
  temperature = 0.2,
  maxOutputTokens = 220,
  jsonMode = false,
}) {
  const candidates = buildProviderCandidates();
  for (const { provider, model } of candidates) {
    const key = `${provider}:${model}`;
    if (isCoolingDown(key)) continue;

    try {
      const text =
        provider === 'gemini'
          ? await callGemini(model, {
              systemPrompt,
              userPrompt,
              temperature,
              maxOutputTokens,
              jsonMode,
            })
          : await callGroq(model, {
              systemPrompt,
              userPrompt,
              temperature,
              maxOutputTokens,
              jsonMode,
            });
      return { text, provider, model };
    } catch (err) {
      const status = err?.status;
      markCooldown(key, status === 429 ? 60_000 : 15_000);
      if (env.nodeEnv !== 'test') {
        console.warn(`[llm:${key}] ${err.message}`);
      }
    }
  }
  return null;
}
