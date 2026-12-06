import { callGroq } from "./_groq.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "API key not configured" });
  }

  try {
    const { messages } = req.body || {};
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Missing messages array" });
    }

    const { data, error } = await callGroq({
      apiKey,
      messages,
      model: process.env.GROQ_MODEL,
    });

    if (error) {
      return res.status(502).json({ error });
    }

    return res.status(200).json(data);
  } catch (e) {
    console.error("generate handler error:", e);
    return res.status(500).json({ error: "Internal server error" });
  }
}
