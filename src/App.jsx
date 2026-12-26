import { Fragment, useState } from "react";
import {
  MOODS, SPECIAL_GROUPS, SPECIAL_MODES, ANTAKSHARI_LETTERS, SHAADI_STAGES, SONG_COUNT, EXTRA_SONGS,
} from "./modes.js";
import {
  resolve, startsWithLetter, randomLetter, parsePlaylist, cleanSongs, dedupe, orderByStage, trimToCount, buildShareText,
} from "./songs.js";
import { HISTORY_MAX, loadHistory, saveHistory, timeAgo, copyText } from "./history.js";

const MAX_SEEN = 40; // how many already-shown songs shuffle remembers

function PulsingDots({ color }) {
  return (
    <div style={{ display: "flex", gap: "6px", justifyContent: "center", alignItems: "center", height: "32px" }}>
      {[0, 1, 2].map(i => (
        <div key={i} style={{
          width: "8px", height: "8px", borderRadius: "50%",
          background: color,
          animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite`,
        }} />
      ))}
    </div>
  );
}

function Equalizer({ color, bars = 9, height = 28 }) {
  return (
    <div aria-hidden="true" style={{ display: "flex", gap: "4px", alignItems: "flex-end", justifyContent: "center", height: `${height}px` }}>
      {Array.from({ length: bars }, (_, i) => (
        <span key={i} className="eq-bar" style={{
          width: "4px", height: "100%", borderRadius: "2px",
          background: `linear-gradient(to top, ${color}, ${color}66)`,
          animationDuration: `${0.42 + ((i * 3) % 5) * 0.07}s`,
          animationDelay: `${-((i * 5) % 7) * 0.06}s`,
        }} />
      ))}
    </div>
  );
}

function SpecialPanel({ groupKey, activeKey, onToggle }) {
  const group = SPECIAL_GROUPS[groupKey];
  const modes = Object.entries(SPECIAL_MODES).filter(([, m]) => m.group === groupKey);
  const active = activeKey && SPECIAL_MODES[activeKey]?.group === groupKey ? SPECIAL_MODES[activeKey] : null;
  return (
    <div className="fade-up" style={{
      marginBottom: "14px",
      padding: "12px",
      borderRadius: "14px",
      background: active ? active.color + "0D" : "#0C0B14",
      border: `1px solid ${active ? active.color + "45" : "#1C1B28"}`,
      transition: "background 0.3s, border-color 0.3s",
    }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "8px", marginBottom: "10px" }}>
        <span style={{ fontSize: "13px", fontWeight: "600", color: active ? active.color : "#8A87A0" }}>
          <span className={active ? group.iconClass : ""} style={{ display: "inline-block" }}>{group.emoji}</span> {group.title}
        </span>
        <span style={{ fontSize: "11px", color: "#4A475E" }}>
          {active ? "tap again to turn off" : group.idleHint}
        </span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
        {modes.map(([key, m], idx) => {
          const on = activeKey === key;
          const lastAlone = modes.length % 2 === 1 && idx === modes.length - 1;
          return (
            <button key={key} onClick={() => onToggle(key)} aria-pressed={on}
              style={{
                gridColumn: lastAlone ? "1 / -1" : undefined,
                textAlign: "left",
                background: on ? m.color + "20" : "#15141F",
                border: `1px solid ${on ? m.color + "90" : "#22202E"}`,
                borderRadius: "12px",
                padding: "10px 12px",
                cursor: "pointer", fontFamily: "inherit", transition: "all 0.2s",
              }}>
              <div style={{ fontSize: "13px", fontWeight: "600", color: on ? m.color : "#B5B2C8" }}>
                {m.emoji} {m.label}
              </div>
              <div style={{ fontSize: "11px", color: on ? m.color + "B0" : "#4A475E", marginTop: "2px" }}>
                {m.sub}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LetterPicker({ value, onPick, color }) {
  const chip = on => ({
    minWidth: "36px", padding: "5px 6px", borderRadius: "9px",
    background: on ? color + "25" : "#15141F",
    border: `1px solid ${on ? color + "90" : "#22202E"}`,
    color: on ? color : "#8A87A0",
    cursor: "pointer", fontFamily: "inherit", lineHeight: 1.15, transition: "all 0.15s",
  });
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "5px", justifyContent: "center" }}>
      {ANTAKSHARI_LETTERS.map(l => {
        const on = value?.en === l.en;
        return (
          <button key={l.en} onClick={() => onPick(l)} aria-pressed={on} aria-label={`Letter ${l.en}`} style={chip(on)}>
            <div style={{ fontSize: "14px", fontWeight: "600" }}>{l.hi}</div>
            <div style={{ fontSize: "10px", opacity: 0.75 }}>{l.en}</div>
          </button>
        );
      })}
      <button onClick={() => onPick(randomLetter(value))} aria-label="Random letter" title="Random letter"
        style={{ ...chip(false), fontSize: "16px" }}>
        🎲
      </button>
    </div>
  );
}

// Ask the server to check the songs really exist (Spotify, or Deezer when
// Spotify refuses). Never throws: if no catalog can be used, the songs come
// back unchanged with Spotify search links.
async function checkSongsOnline(songs, remix) {
  const unverified = { songs: songs.map(s => ({ ...s, remix })), verified: false };
  try {
    const res = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ songs: songs.map(({ title, artist }) => ({ title, artist })), remix }),
    });
    const data = await res.json();
    if (!data.enabled || !Array.isArray(data.results)) {
      if (data.reason) console.info("Song check skipped:", data.reason);
      return unverified;
    }
    const found = songs.map((s, i) => {
      const r = data.results[i];
      if (!r?.found) return null;
      return {
        ...s,
        title: r.name || s.title,
        artist: r.artists || s.artist,
        image: r.image || null,
        url: r.remixUrl || r.url,
        remix: Boolean(r.remixUrl),
      };
    }).filter(Boolean);
    // If almost nothing matched, our matching is probably off; don't show an empty list.
    if (found.length < Math.min(3, songs.length)) return unverified;
    return { songs: found, verified: true, checkedBy: data.provider === "deezer" ? "Deezer" : "Spotify" };
  } catch (e) {
    console.info("Song check unavailable:", e);
    return unverified;
  }
}

export default function MoodPlaylistCurator() {
  const [mood, setMood] = useState("");
  const [selectedMood, setSelectedMood] = useState(null);
  const [language, setLanguage] = useState("english");
  const [step, setStep] = useState("input");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [specialMode, setSpecialMode] = useState(null); // key of SPECIAL_MODES, Hindi only
  const [letter, setLetter] = useState(null);           // Antakshari letter
  const [seen, setSeen] = useState([]);                 // songs already shown, for shuffle
  const [loadingMsg, setLoadingMsg] = useState("");
  const [history, setHistory] = useState(loadHistory);
  const [shareState, setShareState] = useState(""); // "", "copied", "failed"

  const special = language === "hindi" && specialMode ? SPECIAL_MODES[specialMode] : null;
  const group = special ? SPECIAL_GROUPS[special.group] : null;
  const accent = special?.color || selectedMood?.color || "#A78BFA";
  const canGenerate = Boolean(mood.trim() || special);

  function pickMood(m) {
    setSelectedMood(m);
    setMood(m.hint);
    setSpecialMode(null);
  }

  function pickLanguage(value) {
    setLanguage(value);
    if (value !== "hindi") setSpecialMode(null);
  }

  function toggleSpecial(key) {
    if (specialMode === key) {
      setSpecialMode(null);
      return;
    }
    setSpecialMode(key);
    if (SPECIAL_MODES[key].antakshari && !letter) setLetter(randomLetter());
    // A special mode replaces the mood category; drop the chip's auto-filled hint
    // but keep anything the user typed themselves.
    if (selectedMood && mood === selectedMood.hint) setMood("");
    setSelectedMood(null);
  }

  async function shuffle() {
    await generate({ isShuffle: true });
  }

  async function generate({ isShuffle = false, nextLetter = null } = {}) {
    if (!canGenerate) return;
    const activeLetter = special?.antakshari ? (nextLetter || letter || randomLetter()) : null;
    if (activeLetter) setLetter(activeLetter);
    const avoid = isShuffle ? seen : [];
    const ctx = { letter: activeLetter };

    setStep("loading");
    setError("");
    setLoadingMsg(special ? special.loading : "Reading your vibe...");

    const songCount = special ? SONG_COUNT.special : SONG_COUNT.normal;
    const askCount = songCount + EXTRA_SONGS;
    const langInstruction = group?.langInstruction || (language === "hindi"
      ? "Songs must be in Hindi (Bollywood or Hindi indie). Return actual popular Hindi songs. Use the common romanized/English title spelling artists use."
      : "Songs must be in English.");
    const songLine = group?.stages
      ? `    { "title": "Song Title", "artist": "Artist Name", "stage": "warmup | build | peak | finale" }`
      : `    { "title": "Song Title", "artist": "Artist Name" }`;
    const songTemplate = Array.from({ length: askCount }, () => songLine).join(",\n");
    const systemPrompt = `You are a music curator. Given a mood, return ONLY valid JSON (no markdown, no backticks, no explanation):
{
  "playlistName": "${group ? group.nameHint : "creative evocative playlist name (max 5 words)"}",
  "vibe": "one sentence describing the feeling of this playlist",
  "emoji": "single emoji",
  "searchQuery": "spotify search query to find matching songs (e.g. sad indie heartbreak 2020s)",
  "songs": [
${songTemplate}
  ]
}
Return exactly ${askCount} real, existing songs. Songs should perfectly match the mood. Be specific, not generic. ${langInstruction}${special ? `\n\n${resolve(special.prompt, ctx)}` : ""}`;
    const userContent = special
      ? `${group.title}: ${special.label}${activeLetter ? ` — letter "${activeLetter.en}"` : ""}.${mood.trim() ? ` Extra context: "${mood.trim()}".` : ""} Language: Hindi.`
      : `Mood: "${mood}"${selectedMood ? ` — category: ${selectedMood.label}` : ""}. Language: ${language === "hindi" ? "Hindi" : "English"}.`;
    const shuffleText = isShuffle
      ? ` Give me a completely different fresh set of ${askCount} songs — avoid obvious or common picks, surprise me.${avoid.length ? ` Do NOT repeat any of these songs: ${avoid.map(s => `"${s.title}"`).join(", ")}.` : ""}`
      : "";

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userContent + shuffleText },
          ],
        })
      });
      const data = await res.json();
      if (data.error) {
        throw new Error(data.error || "API error");
      }
      const raw = data.choices?.[0]?.message?.content || "";
      if (!raw) {
        throw new Error("Empty response from API");
      }
      const parsed = parsePlaylist(raw);

      let songs = dedupe(cleanSongs(parsed.songs, { stages: group?.stages }), avoid);
      if (activeLetter) songs = songs.filter(s => startsWithLetter(s.title, activeLetter.en));
      if (!songs.length) {
        throw new Error(activeLetter
          ? `Couldn't find songs starting with "${activeLetter.en}" — try again or pick another letter`
          : "No new songs found — try again");
      }

      setLoadingMsg("Checking the songs are real...");
      const checked = await checkSongsOnline(songs, Boolean(group?.remix));
      // The catalog's spelling can reveal repeats the AI spelled differently.
      songs = dedupe(checked.songs, avoid);
      if (group?.stages) songs = orderByStage(songs);
      songs = trimToCount(songs, songCount);
      if (!songs.length) throw new Error("No new songs found — try again");

      const finalResult = { ...parsed, songs, verified: checked.verified, checkedBy: checked.checkedBy || null, letter: activeLetter };
      setResult(finalResult);
      setSeen(prev => [...(isShuffle ? prev : []), ...songs.map(({ title, artist }) => ({ title, artist }))].slice(-MAX_SEEN));
      setShareState("");
      setStep("result");
      const entry = {
        id: Date.now(),
        createdAt: Date.now(),
        result: finalResult,
        language,
        specialMode: special ? specialMode : null,
        moodLabel: selectedMood?.label || null,
        mood,
      };
      const nextHistory = [entry, ...history].slice(0, HISTORY_MAX);
      setHistory(nextHistory);
      saveHistory(nextHistory);
    } catch (e) {
      console.error("Playlist generation error:", e);
      setError("Error: " + (e.message || String(e)));
      setStep(isShuffle || nextLetter ? "result" : "input");
    }
  }

  function openSpotify() {
    const q = encodeURIComponent(result.searchQuery);
    window.open(`https://open.spotify.com/search/${q}`, "_blank");
  }

  function openSong(s) {
    if (s.url) {
      window.open(s.url, "_blank");
      return;
    }
    // Not checked online: search Spotify instead (the DJ remix for Shaadi DJ).
    const q = encodeURIComponent(`${s.title} ${s.artist}${s.remix ? " remix" : ""}`);
    window.open(`https://open.spotify.com/search/${q}`, "_blank");
  }

  function openRecent(h) {
    const mode = h.language === "hindi" && SPECIAL_MODES[h.specialMode] ? h.specialMode : null;
    const remixGroup = mode ? Boolean(SPECIAL_GROUPS[SPECIAL_MODES[mode].group].remix) : false;
    // Playlists saved before the song check have no links: keep their remix search.
    const songs = h.result.songs.map(s => (s.url || s.remix !== undefined ? s : { ...s, remix: remixGroup }));
    setLanguage(h.language === "hindi" ? "hindi" : "english");
    setSpecialMode(mode);
    setSelectedMood(MOODS.find(m => m.label === h.moodLabel) || null);
    setMood(typeof h.mood === "string" ? h.mood : "");
    setLetter(h.result.letter || null);
    setSeen(songs.map(({ title, artist }) => ({ title, artist })));
    setResult({ ...h.result, songs });
    setError("");
    setShareState("");
    setStep("result");
  }

  function clearHistory() {
    setHistory([]);
    saveHistory([]);
  }

  // Native share sheet on phones (WhatsApp etc.), copy to clipboard on desktop.
  async function sharePlaylist() {
    const text = buildShareText(result, window.location.origin);
    if (navigator.share) {
      try {
        await navigator.share({ title: result.playlistName, text });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return; // user closed the share sheet
      }
    }
    const ok = await copyText(text);
    setShareState(ok ? "copied" : "failed");
    setTimeout(() => setShareState(""), 2500);
  }

  function reset() {
    setStep("input"); setMood(""); setSelectedMood(null); setResult(null); setError("");
    setLanguage("english"); setSpecialMode(null); setLetter(null); setSeen([]);
  }

  return (
    <div style={{
      minHeight: "100vh",
      background: "#080810",
      color: "#EDEAF5",
      fontFamily: "'Inter', system-ui, sans-serif",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      padding: "32px 16px 48px",
    }}>
      <style>{`
        * { box-sizing: border-box; }
        textarea:focus { outline: none; }
        button:active { transform: scale(0.98); }
        @keyframes pulse {
          0%, 100% { opacity: 0.2; transform: scale(0.8); }
          50% { opacity: 1; transform: scale(1.2); }
        }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes wobble {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(-12deg); }
          75% { transform: rotate(12deg); }
        }
        @keyframes thump {
          0%, 100% { transform: scale(1); }
          12% { transform: scale(1.3); }
        }
        @keyframes eq {
          from { transform: scaleY(0.15); }
          to   { transform: scaleY(1); }
        }
        /* ~124 BPM kick: sharp glow on the beat, fast decay */
        @keyframes bassThump {
          0%   { box-shadow: 0 0 0 1px color-mix(in srgb, var(--dj) 70%, transparent), 0 0 70px 4px color-mix(in srgb, var(--dj) 45%, transparent); }
          30%  { box-shadow: 0 0 0 1px color-mix(in srgb, var(--dj) 30%, transparent), 0 0 40px -6px color-mix(in srgb, var(--dj) 20%, transparent); }
          100% { box-shadow: 0 0 0 1px color-mix(in srgb, var(--dj) 25%, transparent), 0 0 30px -10px color-mix(in srgb, var(--dj) 12%, transparent); }
        }
        @keyframes lights {
          from { background-position: 0% 50%; }
          to   { background-position: 200% 50%; }
        }
        .fade-up { animation: fadeUp 0.4s ease forwards; }
        .wobble { animation: wobble 1.6s ease-in-out infinite; transform-origin: 50% 80%; }
        .thump { animation: thump 0.48s ease-out infinite; }
        .eq-bar { transform-origin: bottom; animation: eq 0.5s ease-in-out infinite alternate; }
        .dj-floor { animation: bassThump 0.48s ease-out infinite; }
        .dj-lights {
          background: linear-gradient(90deg, #F5B700, #FF5C8A, #A855F7, #22C3E6, #7BC950, #F5B700);
          background-size: 200% 100%;
          animation: lights 2.4s linear infinite;
        }
        .song-row:hover { background: #1E1D2A !important; }
        @media (prefers-reduced-motion: reduce) {
          .wobble, .fade-up, .thump, .dj-floor, .dj-lights { animation: none; }
          .eq-bar { animation: none; transform: scaleY(0.6); }
        }
      `}</style>

      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: "36px", maxWidth: "480px" }}>
        <p style={{ fontSize: "11px", letterSpacing: "5px", color: "#3D3A52", textTransform: "uppercase", margin: "0 0 14px" }}>
          AI Playlist Curator
        </p>
        <h1 style={{
          fontSize: "clamp(30px, 6vw, 52px)",
          fontWeight: "800",
          margin: "0 0 10px",
          lineHeight: 1.05,
          // backgroundImage (not the `background` shorthand): updating the shorthand
          // when the accent changes resets background-clip and the title turns into a solid bar.
          backgroundImage: `linear-gradient(140deg, #fff 30%, ${accent})`,
          backgroundClip: "text",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
        }}>
          How are you feeling?
        </h1>
        <p style={{ color: "#4A475E", fontSize: "14px", margin: "0 0 14px" }}>
          Describe your mood → get song picks → open in Spotify
        </p>
        <span style={{
          display: "inline-block",
          background: "#10101A",
          border: "1px solid #2A2840",
          borderRadius: "100px",
          padding: "5px 14px",
          fontSize: "11px",
          color: "#5A5770",
          letterSpacing: "0.4px",
          boxShadow: `0 0 12px ${accent}22`,
        }}>
          made with <span style={{ color: "#D4608A" }}>❤️</span> by <span style={{ color: accent, fontWeight: "600" }}>Lucas</span>
        </span>
      </div>

      {/* Main card */}
      <div className={step === "result" && group?.djFloor ? "dj-floor" : undefined} style={{
        "--dj": accent,
        width: "100%",
        maxWidth: "500px",
        background: "#10101A",
        borderRadius: "24px",
        border: `1px solid ${step === "result" ? accent + "35" : "#1C1B28"}`,
        padding: "28px",
        transition: "border-color 0.6s, box-shadow 0.6s",
        boxShadow: step === "result" ? `0 0 60px ${accent}18` : "none",
      }}>

        {/* INPUT */}
        {step === "input" && (
          <div className="fade-up">
            <div style={{ display: "flex", flexWrap: "wrap", gap: "7px", marginBottom: "18px" }}>
              {MOODS.map(m => (
                <button key={m.label} onClick={() => pickMood(m)}
                  style={{
                    background: selectedMood?.label === m.label ? m.color + "20" : "#15141F",
                    border: `1px solid ${selectedMood?.label === m.label ? m.color + "80" : "#22202E"}`,
                    borderRadius: "100px",
                    color: selectedMood?.label === m.label ? m.color : "#5A5770",
                    padding: "6px 13px",
                    fontSize: "12px",
                    cursor: "pointer",
                    fontFamily: "inherit",
                    transition: "all 0.2s",
                  }}>
                  {m.emoji} {m.label}
                </button>
              ))}
            </div>

            <div style={{ display: "flex", gap: "6px", marginBottom: "14px" }}>
              {[{ label: "EN  English", value: "english" }, { label: "हिं  Hindi", value: "hindi" }].map(({ label, value }) => (
                <button key={value} onClick={() => pickLanguage(value)}
                  style={{
                    background: language === value ? accent + "20" : "#15141F",
                    border: `1px solid ${language === value ? accent + "80" : "#22202E"}`,
                    borderRadius: "100px",
                    color: language === value ? accent : "#5A5770",
                    padding: "6px 14px", fontSize: "12px",
                    cursor: "pointer", fontFamily: "inherit", transition: "all 0.2s",
                    fontWeight: language === value ? "600" : "400",
                  }}>
                  {label}
                </button>
              ))}
            </div>

            {/* ONE-TAP SPECIAL MODES — Hindi only */}
            {language === "hindi" && Object.keys(SPECIAL_GROUPS).map(g => (
              <SpecialPanel key={g} groupKey={g} activeKey={specialMode} onToggle={toggleSpecial} />
            ))}

            {special?.antakshari && letter && (
              <div className="fade-up" style={{ marginBottom: "14px" }}>
                <p style={{ fontSize: "12px", color: "#8A87A0", margin: "0 0 8px", textAlign: "center" }}>
                  Kaunsa akshar? Tap the letter you're stuck on
                </p>
                <LetterPicker value={letter} onPick={setLetter} color={accent} />
              </div>
            )}

            <textarea
              value={mood}
              onChange={e => setMood(e.target.value)}
              placeholder={special
                ? (group.djFloor
                  ? "Optional — add anything extra, e.g. 'Punjabi shaadi, dhol must'"
                  : "Optional — add anything extra, e.g. 'terrace pe dosto ke saath'")
                : "Describe your mood... e.g. 'missing someone at 2am, city lights outside, can't sleep'"}
              rows={special ? 2 : 4}
              style={{
                width: "100%", background: "#0C0B14",
                border: `1px solid ${mood ? accent + "45" : "#1C1B28"}`,
                borderRadius: "14px", color: "#EDEAF5",
                padding: "14px 16px", fontSize: "14px",
                fontFamily: "inherit", resize: "none",
                lineHeight: 1.6, transition: "border-color 0.3s",
              }}
            />

            {error && <p style={{ color: "#E8562A", fontSize: "12px", margin: "8px 0 0" }}>{error}</p>}

            <button onClick={() => generate()} disabled={!canGenerate} style={{
              marginTop: "14px", width: "100%", padding: "14px",
              borderRadius: "14px", border: "none",
              background: canGenerate ? `linear-gradient(135deg, ${accent}, ${accent}99)` : "#15141F",
              color: canGenerate ? "#fff" : "#3A3850",
              fontSize: "15px", fontWeight: "600",
              cursor: canGenerate ? "pointer" : "not-allowed",
              fontFamily: "inherit", transition: "all 0.3s",
            }}>
              {special ? resolve(special.cta, { letter: letter || ANTAKSHARI_LETTERS[0] }) : "✦ Find My Songs"}
            </button>

            {/* RECENT PLAYLISTS — saved on this device */}
            {history.length > 0 && (
              <div style={{ marginTop: "22px" }}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "8px" }}>
                  <p style={{ fontSize: "11px", letterSpacing: "3px", color: "#3A3850", textTransform: "uppercase", margin: 0 }}>
                    Your recent playlists
                  </p>
                  <button onClick={clearHistory} style={{
                    background: "none", border: "none", padding: 0,
                    color: "#4A475E", fontSize: "11px", cursor: "pointer", fontFamily: "inherit",
                  }}>
                    clear
                  </button>
                </div>
                {history.map(h => {
                  const sm = h.specialMode ? SPECIAL_MODES[h.specialMode] : null;
                  const tag = sm
                    ? `${SPECIAL_GROUPS[sm.group].title} · ${sm.label}${h.result.letter ? ` "${h.result.letter.en}"` : ""}`
                    : h.moodLabel || (h.language === "hindi" ? "Hindi" : "English");
                  return (
                    <button key={h.id} className="song-row" onClick={() => openRecent(h)}
                      style={{
                        display: "flex", alignItems: "center", gap: "12px", width: "100%",
                        padding: "9px 12px", borderRadius: "10px", border: "none",
                        background: "transparent", cursor: "pointer", fontFamily: "inherit",
                        textAlign: "left", marginBottom: "2px", transition: "background 0.15s",
                      }}>
                      <span style={{ fontSize: "20px", flexShrink: 0 }}>{h.result.emoji || "🎵"}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: "13px", fontWeight: "500", color: "#B5B2C8", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {h.result.playlistName}
                        </div>
                        <div style={{ fontSize: "11px", color: "#4A475E", marginTop: "1px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {tag} · {h.result.songs.length} songs · {timeAgo(h.createdAt)}
                        </div>
                      </div>
                      <span style={{ fontSize: "11px", color: "#2E2D3E", flexShrink: 0 }}>↺</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* LOADING */}
        {step === "loading" && (
          <div style={{ textAlign: "center", padding: "28px 0" }}>
            {group?.djFloor ? <Equalizer color={accent} bars={11} height={36} /> : <PulsingDots color={accent} />}
            <p style={{ color: "#5A5770", marginTop: "18px", fontSize: "14px" }}>{loadingMsg}</p>
          </div>
        )}

        {/* RESULT */}
        {step === "result" && result && (
          <div className="fade-up">
            {group?.djFloor && (
              <div className="dj-lights" aria-hidden="true" style={{ height: "3px", borderRadius: "3px", margin: "-10px 0 20px" }} />
            )}
            {/* Playlist header */}
            <div style={{ textAlign: "center", marginBottom: "22px" }}>
              {special && (
                <span style={{
                  display: "inline-block", marginBottom: "12px",
                  padding: "4px 12px", borderRadius: "100px",
                  background: special.color + "18", border: `1px solid ${special.color}50`,
                  color: special.color, fontSize: "11px", fontWeight: "600", letterSpacing: "0.4px",
                }}>
                  {group.emoji} {group.title} · {special.label}
                </span>
              )}
              {result.letter ? (
                <div style={{ display: "flex", justifyContent: "center", marginBottom: "12px" }}>
                  <div style={{
                    display: "flex", alignItems: "center", gap: "12px",
                    padding: "10px 18px", borderRadius: "16px",
                    background: accent + "14", border: `1px solid ${accent}45`,
                  }}>
                    <span style={{ fontSize: "34px", fontWeight: "800", color: accent, lineHeight: 1 }}>{result.letter.hi}</span>
                    <span style={{ textAlign: "left" }}>
                      <span style={{ display: "block", fontSize: "14px", fontWeight: "700", color: "#EDEAF5" }}>"{result.letter.en}" se gaane</span>
                      <span style={{ display: "block", fontSize: "11px", color: "#5A5770" }}>chalo, gaana shuru karo!</span>
                    </span>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: "44px", marginBottom: "10px" }}>{result.emoji}</div>
              )}
              {group?.djFloor && <div style={{ margin: "20px 0 14px" }}><Equalizer color={accent} /></div>}
              <h2 style={{ fontSize: "20px", fontWeight: "700", margin: "0 0 6px", color: "#EDEAF5" }}>
                {result.playlistName}
              </h2>
              <p style={{ color: "#5A5770", fontSize: "13px", margin: 0, lineHeight: 1.5 }}>
                {result.vibe}
              </p>
            </div>

            {/* Song list */}
            <div style={{ marginBottom: "18px" }}>
              <p style={{ fontSize: "11px", letterSpacing: "3px", color: "#3A3850", textTransform: "uppercase", marginBottom: "10px" }}>
                {group?.remix
                  ? (result.verified ? "Tap to play · Remix = DJ version" : "Tap a song for its DJ remix")
                  : "Songs to start with"}
              </p>
              {result.songs.map((s, i) => {
                const stage = s.stage && s.stage !== result.songs[i - 1]?.stage
                  ? SHAADI_STAGES.find(x => x.key === s.stage)
                  : null;
                return (
                  <Fragment key={`${s.title}-${i}`}>
                    {stage && (
                      <p style={{
                        fontSize: "11px", fontWeight: "700", letterSpacing: "1.5px", textTransform: "uppercase",
                        color: accent, opacity: 0.85, textAlign: "left",
                        margin: i === 0 ? "4px 0 4px 12px" : "14px 0 4px 12px",
                      }}>
                        {stage.label}
                      </p>
                    )}
                    <div className="song-row" onClick={() => openSong(s)}
                      style={{
                        display: "flex", alignItems: "center", gap: "12px",
                        padding: "10px 12px", borderRadius: "10px",
                        cursor: "pointer", transition: "background 0.15s",
                        background: "transparent", marginBottom: "2px",
                      }}>
                      <span style={{ color: "#2E2D3E", fontSize: "12px", width: "16px", textAlign: "right", flexShrink: 0 }}>{i + 1}</span>
                      {s.image && (
                        <img src={s.image} alt="" width={38} height={38} loading="lazy"
                          style={{ borderRadius: "6px", flexShrink: 0, objectFit: "cover", background: "#15141F" }} />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: "14px", fontWeight: "500", color: "#EDEAF5", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {s.title}
                        </div>
                        <div style={{ fontSize: "12px", color: "#4A4860", marginTop: "1px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.artist}</div>
                      </div>
                      {s.remix && (
                        <span style={{
                          fontSize: "10px", fontWeight: "700", letterSpacing: "0.6px", textTransform: "uppercase",
                          color: accent, background: accent + "18", border: `1px solid ${accent}40`,
                          borderRadius: "6px", padding: "2px 6px", flexShrink: 0,
                        }}>
                          Remix
                        </span>
                      )}
                      <span style={{ fontSize: "11px", color: "#2E2D3E", flexShrink: 0 }}>↗</span>
                    </div>
                  </Fragment>
                );
              })}
            </div>

            {result.verified && result.checkedBy && (
              <p style={{ fontSize: "11px", color: "#3A3850", margin: "-8px 0 16px" }}>
                ✓ Songs checked on {result.checkedBy}
              </p>
            )}

            {error && <p style={{ color: "#E8562A", fontSize: "12px", margin: "0 0 12px" }}>{error}</p>}

            {/* Antakshari: jump to the next letter */}
            {result.letter && (
              <div style={{ marginBottom: "16px" }}>
                <p style={{ fontSize: "12px", color: "#8A87A0", margin: "0 0 8px" }}>
                  Agla akshar? Tap the letter you got
                </p>
                <LetterPicker value={result.letter} onPick={l => generate({ nextLetter: l })} color={accent} />
              </div>
            )}

            {/* Shuffle */}
            <button onClick={shuffle} style={{
              width: "100%", padding: "13px",
              borderRadius: "12px", border: `1px solid ${accent}40`,
              background: accent + "12",
              color: accent, fontSize: "14px", fontWeight: "600",
              cursor: "pointer", fontFamily: "inherit",
              marginBottom: "10px", transition: "all 0.2s",
            }}>
              🔀 Shuffle — get different songs
            </button>

            {/* Open Spotify */}
            <button onClick={openSpotify} style={{
              width: "100%", padding: "13px",
              borderRadius: "12px", border: "none",
              background: "linear-gradient(135deg, #1DB954, #17a349)",
              color: "#fff", fontSize: "14px", fontWeight: "600",
              cursor: "pointer", fontFamily: "inherit",
              marginBottom: "10px",
            }}>
              {group?.remix ? "🎵 Find shaadi remixes on Spotify" : "🎵 Search this mood on Spotify"}
            </button>

            {/* Share — native share sheet on phones (WhatsApp etc.), copy on desktop */}
            <button onClick={sharePlaylist} style={{
              width: "100%", padding: "12px",
              borderRadius: "12px", border: "1px solid #2A2840",
              background: "#15141F",
              color: shareState === "failed" ? "#E8562A" : shareState === "copied" ? accent : "#B5B2C8",
              fontSize: "14px", fontWeight: "600",
              cursor: "pointer", fontFamily: "inherit",
              marginBottom: "10px", transition: "color 0.2s",
            }}>
              {shareState === "copied" ? "✓ Copied, paste it anywhere"
                : shareState === "failed" ? "Couldn't copy, try again"
                : "📤 Share this playlist"}
            </button>

            <button onClick={reset} style={{
              width: "100%", padding: "11px", borderRadius: "12px",
              border: "1px solid #1C1B28", background: "transparent",
              color: "#3A3850", fontSize: "13px",
              cursor: "pointer", fontFamily: "inherit",
            }}>
              ← Try another mood
            </button>
          </div>
        )}
      </div>

      <p style={{ color: "#1C1B28", fontSize: "11px", marginTop: "24px" }}>
        Powered by Claude AI
      </p>
    </div>
  );
}
