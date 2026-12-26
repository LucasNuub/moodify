import { CatalogUnavailable, verifyWith } from "./_match.js";
import { spotifyConfigured, searchSpotify, spotifyHealth } from "./_spotify.js";
import { searchDeezer, deezerHealth } from "./_deezer.js";

// Checks that the AI's songs really exist before they're shown.
// Spotify first (direct track links) when its keys are set and it allows
// search; otherwise Deezer (free, no key).
//
// GET  /api/verify  → which catalog is in use, and each one's status
// POST /api/verify  { songs: [{ title, artist }], remix?: boolean }
//                   → { enabled: true, provider, results: [...] } or { enabled: false, reason }

const SPOTIFY_RETRY_MS = 15 * 60 * 1000;
let spotifyBlockedUntil = 0; // after Spotify refuses, skip it for a while (per warm instance)

async function checkSongs(songs, remix) {
  if (spotifyConfigured() && Date.now() >= spotifyBlockedUntil) {
    try {
      const results = await verifyWith(q => searchSpotify(q), songs, { remix, concurrency: 4 });
      return { enabled: true, provider: "spotify", results };
    } catch (e) {
      if (!(e instanceof CatalogUnavailable)) throw e;
      spotifyBlockedUntil = Date.now() + SPOTIFY_RETRY_MS;
      console.info("Spotify unavailable, using Deezer:", e.message);
    }
  }
  try {
    const results = await verifyWith(searchDeezer, songs, { remix, concurrency: 3 });
    return { enabled: true, provider: "deezer", results };
  } catch (e) {
    if (e instanceof CatalogUnavailable) return { enabled: false, reason: e.message };
    throw e;
  }
}

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const [spotify, deezer] = await Promise.all([spotifyHealth(), deezerHealth()]);
      const songCheck = spotify.status === "connected" ? "on (Spotify)"
        : deezer.status === "connected" ? "on (Deezer)"
        : "off (song links fall back to Spotify search)";
      return res.status(200).json({ songCheck, spotify, deezer });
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

    return res.status(200).json(await checkSongs(clean, Boolean(remix)));
  } catch (e) {
    console.error("verify handler error:", e);
    // Never break the app over the song check: the client falls back to search links.
    return res.status(200).json({ enabled: false, reason: "Song check failed" });
  }
}
