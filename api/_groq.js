// Shared Groq call used by both the Vercel function (api/generate.js) and the
// local dev proxy (vite.config.js). Files in /api starting with "_" are not
// deployed as their own endpoint on Vercel.
//
// Groq retires models from time to time (llama-3.3-70b-versatile was shut down
// on 16 Aug 2026). To survive the next retirement without a code change:
//   - set GROQ_MODEL in Vercel / .env to pin any model you like, and
//   - if the chosen model is gone, we automatically fall back to the next one.

const FALLBACK_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

function isModelGone(error) {
  const code = error?.code || "";
  const msg = error?.message || "";
  return (
    code === "model_not_found" ||
    code === "model_decommissioned" ||
    /does not exist|decommissioned|no longer supported/i.test(msg)
  );
}

function buildBody(model, messages) {
  const body = {
    model,
    messages,
    // Reasoning models spend part of this budget "thinking", so leave headroom.
    max_completion_tokens: 2048,
  };
  if (model.startsWith("openai/gpt-oss")) {
    // A playlist doesn't need deep thought — keeps replies fast and cheap.
    body.reasoning_effort = "low";
  }
  return body;
}

export async function callGroq({ apiKey, messages, model }) {
  const preferred = model?.trim();
  const models = preferred
    ? [preferred, ...FALLBACK_MODELS.filter(m => m !== preferred)]
    : FALLBACK_MODELS;

  let lastError = null;
  for (const m of models) {
    const response = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(buildBody(m, messages)),
    });

    let data;
    try {
      data = await response.json();
    } catch {
      return { error: `Groq returned an unreadable response (HTTP ${response.status})` };
    }

    if (!data.error) return { data };

    lastError = data.error;
    if (!isModelGone(data.error)) break; // a real error (bad key, rate limit…) — don't retry
    console.warn(`Groq model "${m}" unavailable, trying next fallback…`);
  }

  return { error: lastError?.message || "Groq API error" };
}
