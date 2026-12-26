// Spotify lookup used by /api/verify: checks that the songs the AI picked
// really exist and returns direct track links (and DJ remixes for Shaadi DJ).
//
// Needs SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET (Vercel env vars / .env).
// Uses the Client Credentials flow: the server logs in as the app, no user login.
// Anything that goes wrong is reported as { enabled: false, reason } and the
// app falls back to plain Spotify search links.

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const SEARCH_URL = "https://api.spotify.com/v1/search";
const MAX_SONGS = 15;
const CONCURRENCY = 4;

export class SpotifyUnavailable extends Error {}

let cachedToken = null; // { token, expiresAt } — survives between warm invocations

export function spotifyConfigured(env = process.env) {
  return Boolean(env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET);
}

async function getToken(env = process.env) {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.token;
  const basic = Buffer.from(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`).toString("base64");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new SpotifyUnavailable(
      `Spotify login failed (HTTP ${res.status}${data.error_description ? `: ${data.error_description}` : data.error ? `: ${data.error}` : ""}). Check SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET.`
    );
  }
  cachedToken = { token: data.access_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 };
  return cachedToken.token;
}

async function searchTracks(q, token) {
  const params = new URLSearchParams({ q, type: "track", limit: "5", market: "IN" });
  const res = await fetch(`${SEARCH_URL}?${params}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) cachedToken = null;
  if (res.status === 429) throw new SpotifyUnavailable("Spotify rate limit reached — try again in a minute.");
  if (!res.ok) {
    const reason = await errorReason(res);
    let hint = "";
    if (res.status === 403) {
      hint = /premium/i.test(reason)
        ? " The Spotify account that owns this app needs an active Premium plan (Spotify rule since Feb 2026). After upgrading, it can take a few hours to start working."
        : " Spotify blocked search for this app. Since Feb 2026 Spotify requires the app owner's account to have Premium; check that, and that \"Web API\" is ticked in the app's settings.";
    }
    throw new SpotifyUnavailable(`Spotify search refused (HTTP ${res.status}${reason ? `: ${reason}` : ""}).${hint}`);
  }
  const data = await res.json();
  return data.tracks?.items || [];
}

// Spotify error bodies are usually JSON ({ error: { message } }) but some are plain text.
async function errorReason(res) {
  const text = (await res.text().catch(() => "")).trim();
  if (!text) return "";
  try {
    const data = JSON.parse(text);
    return String(data.error?.message || data.error_description || data.error || data.message || "").slice(0, 200);
  } catch {
    return text.replace(/\s+/g, " ").slice(0, 200);
  }
}

// ---------- matching (Hinglish spellings vary a lot) ----------

function baseName(name) {
  return String(name || "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")   // (From "Movie"), [Remix]
    .replace(/\s+-\s+.*$/, " ")          // " - From Movie", " - Remix"
    .replace(/\s+/g, " ")
    .trim();
}

function words(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

// "Consonant skeleton": kabhi/kabhie, pehla/pahla, toh/to, ishq/ishk, zindagi/jindagi all match.
function skeleton(word) {
  const w = word.replace(/q/g, "k").replace(/z/g, "j").replace(/w/g, "v").replace(/f/g, "p");
  const rest = w.slice(1).replace(/[aeiouyh]/g, "");
  return (w[0] + rest).replace(/(.)\1+/g, "$1");
}

function skeletons(s) {
  return words(s).map(skeleton);
}

function titleMatch(aiTitle, spotifyName) {
  const a = skeletons(aiTitle);
  const b = skeletons(baseName(spotifyName));
  if (!a.length || !b.length) return { ok: false, exact: false };
  const pool = [...b];
  let matched = 0;
  for (const t of a) {
    const i = pool.indexOf(t);
    if (i !== -1) { matched++; pool.splice(i, 1); }
  }
  const coverage = matched / Math.min(a.length, b.length); // one title can be the mukhda of the other
  const overall = matched / Math.max(a.length, b.length);
  return { ok: coverage >= 0.8 && overall >= 0.4, exact: matched === a.length && a.length === b.length };
}

function artistMatch(aiArtist, track) {
  const ai = new Set(skeletons(aiArtist).filter(t => t.length >= 3));
  if (!ai.size) return false;
  return (track.artists || []).some(a => skeletons(a.name).some(t => ai.has(t)));
}

function bestMatch(song, tracks) {
  let best = null;
  for (const t of tracks) {
    const tm = titleMatch(song.title, t.name);
    if (!tm.ok) continue;
    const am = artistMatch(song.artist, t);
    if (!am && !tm.exact) continue;
    const score = (am ? 2 : 0) + (tm.exact ? 1 : 0);
    if (!best || score > best.score) best = { track: t, score };
  }
  return best?.track || null;
}

const REMIX_RE = /\b(remix|mix|dj|bass|club)\b/i;

function bestRemix(song, tracks, originalId) {
  return tracks.find(t =>
    t.id !== originalId &&
    REMIX_RE.test(t.name) &&
    titleMatch(song.title, t.name).ok
  ) || null;
}

function trackUrl(t) {
  return t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`;
}

function albumImage(t) {
  const imgs = [...(t.album?.images || [])].sort((x, y) => (x.width || 0) - (y.width || 0));
  return (imgs.find(i => (i.width || 0) >= 100) || imgs[imgs.length - 1])?.url || null;
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

async function verifyOne(song, { remix }, token) {
  const title = String(song.title || "").trim();
  const firstArtist = String(song.artist || "").split(/,|&| and | feat\.? | ft\.? /i)[0].trim();
  if (!title) return { found: false };

  let track = bestMatch(song, await searchTracks(`${title} ${firstArtist}`.trim(), token));
  if (!track) track = bestMatch(song, await searchTracks(title, token));
  if (!track) return { found: false };

  const result = {
    found: true,
    name: baseName(track.name) || track.name,
    artists: (track.artists || []).map(a => a.name).join(", "),
    url: trackUrl(track),
    image: albumImage(track),
  };

  if (remix) {
    const r = bestRemix(song, await searchTracks(`${title} remix`, token), track.id);
    if (r) result.remixUrl = trackUrl(r);
  }
  return result;
}

// Returns { enabled: true, results: [...] } aligned with `songs`, or { enabled: false, reason }.
export async function verifySongs(songs, { remix = false } = {}, env = process.env) {
  if (!spotifyConfigured(env)) return { enabled: false, reason: "Spotify keys not set" };
  try {
    const token = await getToken(env);
    const list = songs.slice(0, MAX_SONGS);
    const results = await mapLimit(list, CONCURRENCY, s => verifyOne(s, { remix }, token));
    return { enabled: true, results };
  } catch (e) {
    if (e instanceof SpotifyUnavailable) return { enabled: false, reason: e.message };
    throw e;
  }
}

// Used by GET /api/verify so you can check the connection in a browser.
export async function spotifyHealth(env = process.env) {
  if (!spotifyConfigured(env)) {
    return { spotify: "not configured", detail: "Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET, then redeploy." };
  }
  try {
    const token = await getToken(env);
    const items = await searchTracks("Tum Hi Ho Arijit Singh", token);
    return { spotify: "connected", detail: `Search works (${items.length} results for a test song).` };
  } catch (e) {
    if (e instanceof SpotifyUnavailable) return { spotify: "error", detail: e.message };
    throw e;
  }
}

// Exposed for tests.
export const _internal = { titleMatch, skeleton, baseName, bestMatch, bestRemix };
