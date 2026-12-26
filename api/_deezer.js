// Deezer catalog for /api/verify: free, no key and no Premium needed.
// Used when Spotify isn't set up or refuses. Deezer tells us whether a song
// (or its remix) really exists and gives album art; tapping the song still
// opens Spotify, on an exact "title artist" search.
//
// Deezer allows about 50 requests per 5 seconds per IP and reports errors
// (including that quota) as HTTP 200 with an `error` object.

import { CatalogUnavailable, REMIX_RE } from "./_match.js";

const SEARCH_URL = "https://api.deezer.com/search";

function spotifySearchUrl(q) {
  return `https://open.spotify.com/search/${encodeURIComponent(q.replace(/\s+/g, " ").trim())}`;
}

export async function searchDeezer(q) {
  let res;
  try {
    res = await fetch(`${SEARCH_URL}?${new URLSearchParams({ q, limit: "5" })}`);
  } catch {
    throw new CatalogUnavailable("Couldn't reach Deezer.");
  }
  if (!res.ok) throw new CatalogUnavailable(`Deezer search failed (HTTP ${res.status}).`);
  const data = await res.json().catch(() => null);
  if (!data) throw new CatalogUnavailable("Deezer sent an unreadable response.");
  if (data.error) {
    throw new CatalogUnavailable(data.error.code === 4
      ? "Deezer rate limit reached — try again in a few seconds."
      : `Deezer search failed: ${data.error.message || data.error.type || "unknown error"}.`);
  }
  return (data.data || []).map(t => {
    const artist = t.artist?.name || "";
    const short = t.title_short || t.title || "";
    // Keep "(Remix)"-style versions in the Spotify search, drop "(From "Movie")".
    const version = REMIX_RE.test(t.title_version || "") ? ` ${t.title_version.replace(/[()[\]]/g, " ")}` : "";
    return {
      id: String(t.id),
      name: t.title || short,
      artists: [{ name: artist }],
      image: t.album?.cover_medium || t.album?.cover || null,
      url: spotifySearchUrl(`${short}${version} ${artist}`),
    };
  });
}

export async function deezerHealth() {
  try {
    const items = await searchDeezer("Tum Hi Ho Arijit Singh");
    return { status: "connected", detail: `Search works (${items.length} results for a test song).` };
  } catch (e) {
    if (e instanceof CatalogUnavailable) return { status: "error", detail: e.message };
    throw e;
  }
}
