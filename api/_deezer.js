// Deezer catalog for /api/verify: free, no key and no Premium needed.
// Used when Spotify isn't set up or refuses. Deezer tells us whether a song
// (or its remix) really exists and gives album art; tapping the song still
// opens Spotify, on an exact "title artist" search (built in _match.js).
//
// Deezer allows about 50 requests per 5 seconds per IP and reports errors
// (including that quota) as HTTP 200 with an `error` object.

import { CatalogUnavailable } from "./_match.js";

const SEARCH_URL = "https://api.deezer.com/search";
const POPULAR_RANK = 150_000; // Deezer rank runs to ~1,000,000; unknown tracks sit at 100,000

export async function searchDeezer(q) {
  let res;
  try {
    res = await fetch(`${SEARCH_URL}?${new URLSearchParams({ q, limit: "10" })}`);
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
  return (data.data || []).map(t => ({
    id: String(t.id),
    name: t.title || t.title_short || "",
    artists: [{ name: t.artist?.name || "" }],
    image: t.album?.cover_medium || t.album?.cover || null,
    popular: (t.rank || 0) >= POPULAR_RANK,
  }));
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
