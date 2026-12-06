import { verifySongs, spotifyHealth } from "./_spotify.js";

// GET  /api/verify  → is Spotify connected? (open it in a browser to check your keys)
// POST /api/verify  { songs: [{ title, artist }], remix?: boolean }
//                   → { enabled: true, results: [...] } or { enabled: false, reason }
export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      return res.status(200).json(await spotifyHealth());
    }
    if (req.method !== "POST") {
      return res.status(405).json({ error: "Method not allowed" });
    }

    const { songs, remix } = req.body || {};
    if (!Array.isArray(songs)) {
      return res.status(400).json({ error: "Missing songs array" });
    }
    const clean = songs
      .filter(s => s && typeof s.title === "string")
      .map(s => ({ title: s.title.slice(0, 200), artist: String(s.artist || "").slice(0, 200) }));

    return res.status(200).json(await verifySongs(clean, { remix: Boolean(remix) }));
  } catch (e) {
    console.error("verify handler error:", e);
    // Never break the app over Spotify: the client falls back to search links.
    return res.status(200).json({ enabled: false, reason: "Spotify check failed" });
  }
}
