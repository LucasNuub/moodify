// Pure helpers for turning the AI reply into the song list we show.
import { ANTAKSHARI_LETTERS, SHAADI_STAGES } from "./modes.js";

const STAGE_KEYS = SHAADI_STAGES.map(s => s.key);

// Lets a mode field be a plain value or a function of context ({ letter }).
export function resolve(value, ctx) {
  return typeof value === "function" ? value(ctx) : value;
}

export function normTitle(title) {
  return String(title || "")
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function startsWithLetter(title, en) {
  return normTitle(title).startsWith(en.toLowerCase());
}

export function randomLetter(current) {
  const pool = ANTAKSHARI_LETTERS.filter(l => l.en !== current?.en);
  return pool[Math.floor(Math.random() * pool.length)];
}

// Pull the JSON object out of the model's reply.
export function parsePlaylist(raw) {
  let clean = String(raw || "").replace(/```json|```/g, "").trim();
  const first = clean.indexOf("{");
  const last = clean.lastIndexOf("}");
  if (first !== -1 && last !== -1) clean = clean.slice(first, last + 1);
  const parsed = JSON.parse(clean);
  if (!parsed.songs || !Array.isArray(parsed.songs)) {
    throw new Error("Response missing songs array");
  }
  return parsed;
}

// Keep only well-formed songs; normalise the optional DJ-set stage.
export function cleanSongs(songs, { stages = false } = {}) {
  const list = songs
    .filter(s => s && typeof s.title === "string" && s.title.trim())
    .map(s => ({
      title: s.title.trim(),
      artist: String(s.artist || "").trim(),
      ...(stages ? { stage: String(s.stage || "").toLowerCase().trim() } : {}),
    }));
  if (!stages) return list;

  // If the model mostly skipped stages, don't pretend we have a DJ order.
  const valid = list.filter(s => STAGE_KEYS.includes(s.stage)).length;
  if (valid < list.length / 2) return list.map(s => ({ ...s, stage: undefined }));
  let prev = "warmup";
  return list.map(s => {
    const stage = STAGE_KEYS.includes(s.stage) ? s.stage : prev;
    prev = stage;
    return { ...s, stage };
  });
}

// Drop duplicates and anything already shown (shuffle memory).
export function dedupe(songs, avoid = []) {
  const seen = new Set(avoid.map(s => normTitle(s.title)));
  return songs.filter(s => {
    const key = normTitle(s.title);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function orderByStage(songs) {
  if (!songs.some(s => s.stage)) return songs;
  return songs
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (STAGE_KEYS.indexOf(a.s.stage) - STAGE_KEYS.indexOf(b.s.stage)) || (a.i - b.i))
    .map(x => x.s);
}

// Shape of a DJ set: for 10 songs that's 2 warm-up, 3 build-up, 3 peak, 2 finale.
const STAGE_SHARE = { warmup: 0.2, build: 0.3, peak: 0.3, finale: 0.2 };

// Cut the list down to `n`. For DJ sets, always trim the section that is
// furthest over its share, so the set keeps its warm-up → finale shape.
export function trimToCount(songs, n) {
  if (songs.length <= n) return songs;
  if (!songs.some(s => s.stage)) return songs.slice(0, n);
  const out = [...songs];
  while (out.length > n) {
    const counts = {};
    for (const s of out) counts[s.stage] = (counts[s.stage] || 0) + 1;
    let pick = null;
    for (const k of STAGE_KEYS) {
      if (!(counts[k] > 1)) continue;
      const excess = counts[k] - STAGE_SHARE[k] * n;
      if (!pick || excess > pick.excess) pick = { k, excess };
    }
    if (!pick) { out.length = n; break; }
    out.splice(out.map(s => s.stage).lastIndexOf(pick.k), 1);
  }
  return out;
}

// Plain-text playlist for WhatsApp / the share sheet.
export function buildShareText(result, link) {
  const lines = [`${result.emoji || "🎵"} ${result.playlistName}`];
  if (result.letter) lines.push(`🎤 Antakshari: "${result.letter.en}" (${result.letter.hi}) se gaane`);
  if (result.vibe) lines.push(result.vibe);
  lines.push("");
  let lastStage;
  result.songs.forEach((s, i) => {
    if (s.stage && s.stage !== lastStage) {
      lines.push(SHAADI_STAGES.find(x => x.key === s.stage)?.label || "");
      lastStage = s.stage;
    }
    lines.push(`${i + 1}. ${s.title}${s.artist ? ` — ${s.artist}` : ""}${s.remix ? " (remix)" : ""}`);
  });
  lines.push("", `🎧 Made with Moodify → ${link}`);
  return lines.join("\n");
}
