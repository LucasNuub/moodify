// Shared song matching for /api/verify. A "catalog" (Spotify or Deezer) only
// has to provide search(q) → tracks in this shape:
//   { id, name, artists: [{ name }], image, url?, popular? }
// and this file decides which result really is the song the AI picked.
// A track without `url` (Deezer) gets a Spotify search link built here.

const MAX_SONGS = 15;

// Thrown by a catalog when it can't be used right now (bad key, refused, rate limit…).
export class CatalogUnavailable extends Error {}

export function baseName(name) {
  let s = String(name || "");
  // (From "Movie"), [Remix], and nested ones: (From "Kapoor & Sons (Since 1921)")
  for (let prev = ""; prev !== s;) {
    prev = s;
    s = s.replace(/\([^()]*\)|\[[^[\]]*\]/g, " ");
  }
  return s
    .replace(/[()[\]]/g, " ")             // unmatched leftovers
    .replace(/\s+-\s+.*$/, " ")          // " - From Movie", " - Remix"
    .replace(/\btitle (track|song)\b/gi, " ") // "Laung Laachi Title Track"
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

// Words that only describe a remix ("Kala Chashma Afro House Mix" → "Kala Chashma").
const REMIX_WORDS = new Set(["remix", "remixed", "mix", "dj", "bass", "club", "edit", "version", "house", "afro", "bootleg", "mashup", "boosted", "extended", "vip"]);

// The song's own name, without "(From …)", "- Remix", "Afro House Mix"…
export function coreTitle(name) {
  return baseName(name).split(" ").filter(w => !REMIX_WORDS.has(w.toLowerCase())).join(" ").trim();
}

// "MERE SAPNON KI RANI" → "Mere Sapnon Ki Rani"; other names are left alone.
export function tidyName(name) {
  const s = String(name || "");
  if (!/[a-z]/.test(s) && /[A-Z]{2}/.test(s)) {
    return s.toLowerCase().replace(/(^|[\s(-])([a-z])/g, (m, sep, c) => sep + c.toUpperCase());
  }
  return s;
}

function compareSkeletons(a, b) {
  if (!a.length || !b.length) return { ok: false, exact: false, overall: 0 };
  // Same title written with words joined or split: "Rachne Wali" / "Rachnewali".
  if (a.join("") === b.join("")) return { ok: true, exact: true, overall: 1 };
  const pool = [...b];
  let matched = 0;
  for (const t of a) {
    const i = pool.indexOf(t);
    if (i !== -1) { matched++; pool.splice(i, 1); }
  }
  const coverage = matched / Math.min(a.length, b.length); // one title can be the mukhda of the other
  const overall = matched / Math.max(a.length, b.length);
  return { ok: coverage >= 0.8 && overall >= 0.4, exact: matched === a.length && a.length === b.length, overall };
}

export function titleMatch(aiTitle, catalogName) {
  return compareSkeletons(skeletons(aiTitle), skeletons(baseName(catalogName)));
}

// Stricter check for remixes, which are often of *other* songs with a shared word
// ("Tareefan" must not match "Sohniya Tareefan (Afro Remix)").
function remixTitleMatch(aiTitle, catalogName) {
  const a = skeletons(coreTitle(aiTitle));
  const m = compareSkeletons(a, skeletons(coreTitle(catalogName)));
  return m.exact || (a.length >= 2 && m.ok && m.overall >= 0.6);
}

// 2 = an artist's full name matches ("Badshah" = "Badshah"),
// 1 = only part of a name ("Badshah" vs "Kitu Badshah"), 0 = no match.
function artistScore(aiArtist, track) {
  const aiNames = String(aiArtist || "").split(/,|&| and | feat\.? | ft\.? | x /i).map(skeletons).filter(n => n.length);
  const aiTokens = new Set(aiNames.flat().filter(t => t.length >= 3));
  let score = 0;
  for (const a of track.artists || []) {
    const cat = skeletons(a.name);
    if (!cat.length) continue;
    const same = aiNames.some(n => n.length === cat.length && n.every(t => cat.includes(t)));
    if (same) return 2;
    if (cat.some(t => aiTokens.has(t))) score = 1;
  }
  return score;
}

function sameSpelling(aiTitle, catalogName) {
  return words(aiTitle).join(" ") === words(baseName(catalogName)).join(" ");
}

export const REMIX_RE = /\b(remix|mix|dj|bass|club)\b/i;

export function bestMatch(song, tracks) {
  const wantsRemix = REMIX_RE.test(song.title);
  let best = null;
  for (const t of tracks) {
    const tm = titleMatch(song.title, t.name);
    if (!tm.ok) continue;
    const artist = artistScore(song.artist, t);
    if (!artist && !tm.exact) continue;
    // Deezer lists only the main artist, so the real song can miss the artist
    // points; exact spelling and popularity help it beat look-alikes. A plain
    // song beats a remix of it unless the AI asked for a remix.
    const score = artist
      + (tm.exact ? 2 : 0)
      + (sameSpelling(song.title, t.name) ? 1 : 0)
      + (t.popular ? 1 : 0)
      - (!wantsRemix && REMIX_RE.test(t.name) ? 3 : 0);
    if (!best || score > best.score) best = { track: t, score };
  }
  return best?.track || null;
}

export function bestRemix(song, tracks, originalId) {
  return tracks.find(t =>
    t.id !== originalId &&
    REMIX_RE.test(t.name) &&
    remixTitleMatch(song.title, t.name)
  ) || null;
}

// Hinglish spellings the catalogs don't treat as the same: Jindagi/Zindagi, Woh/Voh.
const SWAP_START = { j: "z", z: "j", v: "w", w: "v" };
function spellingVariant(title) {
  return title.replace(/\b([jzvwJZVW])/g, c => {
    const lower = c.toLowerCase();
    const out = SWAP_START[lower];
    return c === lower ? out : out.toUpperCase();
  });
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

export function spotifySearchUrl(q) {
  return `https://open.spotify.com/search/${encodeURIComponent(String(q).replace(/\s+/g, " ").trim())}`;
}

// Catalog extras ("(From "Movie")", a remixer's name) may not exist on Spotify,
// so search there for the clean title + artist, or "title remix" for a remix.
function spotifyLink(track, artist) {
  if (track.url) return track.url;
  const name = track.name || "";
  return spotifySearchUrl(REMIX_RE.test(name)
    ? `${coreTitle(name) || baseName(name)} remix`
    : `${baseName(name)} ${artist || ""}`);
}

async function verifyOne(song, { remix }, search) {
  const title = String(song.title || "").trim();
  const firstArtist = String(song.artist || "").split(/,|&| and | feat\.? | ft\.? /i)[0].trim();
  if (!title) return { found: false };

  let track = bestMatch(song, await search(`${title} ${firstArtist}`.trim()));
  if (!track) track = bestMatch(song, await search(title));
  if (!track) {
    const variant = spellingVariant(title);
    if (variant !== title) track = bestMatch(song, await search(`${variant} ${firstArtist}`.trim()));
  }
  if (!track) return { found: false };

  const catalogArtists = (track.artists || []).map(a => tidyName(a.name)).filter(Boolean);
  // Deezer often lists the composer (or a cover act) as the artist. If that isn't
  // who the AI named, show and search the AI's singer: the title is confirmed
  // and Spotify lists singers. (A direct Spotify track link keeps its own artists.)
  const useAiArtist = !track.url && artistScore(song.artist, track) === 0 && song.artist;
  const result = {
    found: true,
    name: tidyName(baseName(track.name) || track.name),
    artists: useAiArtist ? String(song.artist) : catalogArtists.join(", "),
    url: spotifyLink(track, useAiArtist ? firstArtist : catalogArtists[0]),
    image: track.image || null,
  };

  if (remix) {
    const r = bestRemix(song, await search(`${coreTitle(title) || title} remix`), track.id);
    if (r) result.remixUrl = spotifyLink(r);
  }
  return result;
}

// Look every song up in one catalog. Results line up with `songs`.
// Throws CatalogUnavailable if the catalog can't be used.
export async function verifyWith(search, songs, { remix = false, concurrency = 4 } = {}) {
  const list = songs.slice(0, MAX_SONGS);
  return mapLimit(list, concurrency, s => verifyOne(s, { remix }, search));
}
