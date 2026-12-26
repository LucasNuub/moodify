// Shared song matching for /api/verify. A "catalog" (Spotify or Deezer) only
// has to provide search(q) → tracks in this shape:
//   { id, name, artists: [{ name }], image, url }
// and this file decides which result really is the song the AI picked.

const MAX_SONGS = 15;

// Thrown by a catalog when it can't be used right now (bad key, refused, rate limit…).
export class CatalogUnavailable extends Error {}

export function baseName(name) {
  return String(name || "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")   // (From "Movie"), [Remix]
    .replace(/\s+-\s+.*$/, " ")          // " - From Movie", " - Remix"
    .replace(/\s+/g, " ")
    .trim();
}

function words(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

// "Consonant skeleton": kabhi/kabhie, pehla/pahla, toh/to, ishq/ishk, zindagi/jindagi all match.
export function skeleton(word) {
  const w = word.replace(/q/g, "k").replace(/z/g, "j").replace(/w/g, "v").replace(/f/g, "p");
  const rest = w.slice(1).replace(/[aeiouyh]/g, "");
  return (w[0] + rest).replace(/(.)\1+/g, "$1");
}

function skeletons(s) {
  return words(s).map(skeleton);
}

export function titleMatch(aiTitle, catalogName) {
  const a = skeletons(aiTitle);
  const b = skeletons(baseName(catalogName));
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

export function bestMatch(song, tracks) {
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

export const REMIX_RE = /\b(remix|mix|dj|bass|club)\b/i;

export function bestRemix(song, tracks, originalId) {
  return tracks.find(t =>
    t.id !== originalId &&
    REMIX_RE.test(t.name) &&
    titleMatch(song.title, t.name).ok
  ) || null;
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

async function verifyOne(song, { remix }, search) {
  const title = String(song.title || "").trim();
  const firstArtist = String(song.artist || "").split(/,|&| and | feat\.? | ft\.? /i)[0].trim();
  if (!title) return { found: false };

  let track = bestMatch(song, await search(`${title} ${firstArtist}`.trim()));
  if (!track) track = bestMatch(song, await search(title));
  if (!track) return { found: false };

  const result = {
    found: true,
    name: baseName(track.name) || track.name,
    artists: (track.artists || []).map(a => a.name).filter(Boolean).join(", "),
    url: track.url,
    image: track.image || null,
  };

  if (remix) {
    const r = bestRemix(song, await search(`${title} remix`), track.id);
    if (r) result.remixUrl = r.url;
  }
  return result;
}

// Look every song up in one catalog. Results line up with `songs`.
// Throws CatalogUnavailable if the catalog can't be used.
export async function verifyWith(search, songs, { remix = false, concurrency = 4 } = {}) {
  const list = songs.slice(0, MAX_SONGS);
  return mapLimit(list, concurrency, s => verifyOne(s, { remix }, search));
}
