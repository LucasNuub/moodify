// Spotify catalog for /api/verify: direct track links + album art.
//
// Needs SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET (Vercel env vars / .env).
// Uses the Client Credentials flow: the server logs in as the app, no user login.
// Since Feb 2026 Spotify only allows this when the account that owns the app
// has Premium; otherwise search is refused (403) and /api/verify uses Deezer.

import { CatalogUnavailable } from "./_match.js";

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const SEARCH_URL = "https://api.spotify.com/v1/search";

let cachedToken = null; // { token, expiresAt } — survives between warm invocations
let pendingToken = null; // shared by searches that start at the same time

export function spotifyConfigured(env = process.env) {
  return Boolean(env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET);
}

async function getToken(env) {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.token;
  if (!pendingToken) pendingToken = fetchToken(env).finally(() => { pendingToken = null; });
  return pendingToken;
}

async function fetchToken(env) {
  const basic = Buffer.from(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`).toString("base64");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new CatalogUnavailable(
      `Spotify login failed (HTTP ${res.status}${data.error_description ? `: ${data.error_description}` : data.error ? `: ${data.error}` : ""}). Check SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET.`
    );
  }
  cachedToken = { token: data.access_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 };
  return cachedToken.token;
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

function albumImage(t) {
  const imgs = [...(t.album?.images || [])].sort((x, y) => (x.width || 0) - (y.width || 0));
  return (imgs.find(i => (i.width || 0) >= 100) || imgs[imgs.length - 1])?.url || null;
}

export async function searchSpotify(q, env = process.env) {
  const token = await getToken(env);
  const params = new URLSearchParams({ q, type: "track", limit: "5", market: "IN" });
  const res = await fetch(`${SEARCH_URL}?${params}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) cachedToken = null;
  if (res.status === 429) throw new CatalogUnavailable("Spotify rate limit reached — try again in a minute.");
  if (!res.ok) {
    const reason = await errorReason(res);
    let hint = "";
    if (res.status === 403) {
      hint = /premium/i.test(reason)
        ? " The Spotify account that owns this app needs an active Premium plan (Spotify rule since Feb 2026). After upgrading, it can take a few hours to start working."
        : " Spotify blocked search for this app. Since Feb 2026 Spotify requires the app owner's account to have Premium; check that, and that \"Web API\" is ticked in the app's settings.";
    }
    throw new CatalogUnavailable(`Spotify search refused (HTTP ${res.status}${reason ? `: ${reason}` : ""}).${hint}`);
  }
  const data = await res.json();
  return (data.tracks?.items || []).map(t => ({
    id: t.id,
    name: t.name,
    artists: (t.artists || []).map(a => ({ name: a.name })),
    image: albumImage(t),
    url: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
    popular: (t.popularity || 0) >= 50,
  }));
}

export async function spotifyHealth(env = process.env) {
  if (!spotifyConfigured(env)) {
    return { status: "not configured", detail: "Optional. Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET (app owner needs Premium), then redeploy." };
  }
  try {
    const items = await searchSpotify("Tum Hi Ho Arijit Singh", env);
    return { status: "connected", detail: `Search works (${items.length} results for a test song).` };
  } catch (e) {
    if (e instanceof CatalogUnavailable) return { status: "error", detail: e.message };
    throw e;
  }
}
