import { useState } from "react";

const MOODS = [
  { emoji: "🌧️", label: "Sad / Heartbroken", color: "#4A7FA5", hint: "missing someone, rainy night, alone" },
  { emoji: "🔥", label: "Hype / Energetic",   color: "#E8562A", hint: "gym, party, feeling unstoppable" },
  { emoji: "🌙", label: "Late Night Vibes",   color: "#7C5CBF", hint: "2am, overthinking, city lights" },
  { emoji: "☀️", label: "Happy / Feel Good",  color: "#F5A623", hint: "good day, road trip, smiling" },
  { emoji: "💭", label: "Deep / Reflective",  color: "#4CAF91", hint: "journaling, walks, self growth" },
  { emoji: "💕", label: "Romantic / Soft",    color: "#D4608A", hint: "crush, slow dancing, butterflies" },
];

// One-tap special modes — Hindi only, no typing needed.
// Each group is shown as its own panel; picking any option replaces the mood chips.
const SPECIAL_GROUPS = {
  drunk: {
    emoji: "🍻",
    title: "Drunk Mode",
    idleHint: "pick a vibe, no typing needed",
    iconClass: "wobble",
    nameHint: "fun, cheeky Hinglish playlist name (max 5 words)",
  },
  shaadi: {
    emoji: "🔊",
    title: "Shaadi DJ",
    idleHint: "remix bangers for every function",
    iconClass: "thump",
    nameHint: "fun Hinglish shaadi-DJ playlist name (max 5 words)",
    // Bollywood + Punjabi, so the generic "Hindi only" line would contradict the mode rules.
    langInstruction: "Use the common romanized/English title spelling artists use.",
    remix: true,      // song links search Spotify for the DJ remix
    djFloor: true,    // bass-pulse lights on the result screen
  },
};

const SHAADI_RULES = `SHAADI DJ MODE — you are the DJ at an Indian wedding.
Only Bollywood dance hits and Punjabi bhangra / dhol tracks. NO English, Haryanvi or Bhojpuri songs.
Pick songs that have popular DJ remix or bass-boosted versions (the versions wedding DJs actually play) and that get the whole family dancing.
For each song return the ORIGINAL title and original artist. Do not add "remix" to the title; the app finds the remix itself.
The searchQuery must include the word "remix" (e.g. "bollywood baraat dhol remix").`;

const SPECIAL_MODES = {
  retro: {
    group: "drunk",
    emoji: "📻",
    label: "90s Classics",
    sub: "Kishore, Rafi, Kumar Sanu…",
    color: "#D9A35B",
    loading: "Rewinding the cassette...",
    cta: "🍻 Purane gaane chalao!",
    prompt: `DRUNK MODE — old-school sing-along. Pick iconic old-school Hindi Bollywood songs that a group of slightly drunk friends would belt out together at a late-night mehfil or antakshari.
Mix eras: golden classics (Kishore Kumar, Mohammed Rafi, Lata Mangeshkar, Asha Bhosle, R.D. Burman, Mukesh) AND 90s hits (Kumar Sanu, Udit Narayan, Alka Yagnik, Abhijeet, Sonu Nigam).
Nostalgic, emotional, everyone-knows-the-lyrics energy. Nothing released after 2005. Hindi songs only.`,
  },
  party: {
    group: "drunk",
    emoji: "🪩",
    label: "Party / Dance",
    sub: "Honey Singh, Badshah, club bangers",
    color: "#22C3E6",
    loading: "Turning up the bass...",
    cta: "🍻 Party shuru karo!",
    prompt: `DRUNK MODE — party & dance. Pick high-energy Bollywood / desi party tracks that get everyone dancing: club night, wedding sangeet, baraat.
Punjabi-Hindi tracks (Yo Yo Honey Singh, Badshah, Diljit Dosanjh, Guru Randhawa, Neha Kakkar) are welcome. NO English-language songs.
Mix recent bangers with evergreen Bollywood dance anthems. Every song must be danceable.`,
  },
  baraat: {
    group: "shaadi",
    emoji: "🥁",
    label: "Baraat",
    sub: "Dhol, ghodi, road pe naach",
    color: "#F5B700",
    loading: "Dhol wale bhaiya aa rahe hain...",
    cta: "🥁 Baraat nikalo!",
    prompt: `${SHAADI_RULES}
FUNCTION: Baraat, the groom's procession on the road. Loud dhol-driven bhangra and Bollywood baraat anthems that everyone dances to in front of the ghodi. Non-stop, high energy.`,
  },
  sangeet: {
    group: "shaadi",
    emoji: "💃",
    label: "Sangeet",
    sub: "Family dance performances",
    color: "#FF5C8A",
    loading: "Choreography set ho rahi hai...",
    cta: "💃 Sangeet shuru karo!",
    prompt: `${SHAADI_RULES}
FUNCTION: Sangeet night. Bollywood dance hits that families and friends choreograph and perform on stage. Wedding-themed songs are welcome, mixed with Punjabi dance tracks.`,
  },
  mehendi: {
    group: "shaadi",
    emoji: "🌿",
    label: "Mehendi",
    sub: "Masti, giddha, rang-birangi",
    color: "#7BC950",
    loading: "Mehendi lag rahi hai...",
    cta: "🌿 Mehendi ki masti!",
    prompt: `${SHAADI_RULES}
FUNCTION: Mehendi. Fun, bouncy, colourful Bollywood and Punjabi wedding songs with folk flavour (giddha, boliyan energy) that cousins and aunties dance to.`,
  },
  djnight: {
    group: "shaadi",
    emoji: "🎛️",
    label: "DJ Night",
    sub: "Reception, full bass",
    color: "#A855F7",
    loading: "Bass drop loading...",
    cta: "🔊 DJ, bass badhao!",
    prompt: `${SHAADI_RULES}
FUNCTION: DJ Night (reception / cocktail party). The heaviest-bass, club-style Bollywood and Punjabi bangers that peak the dance floor late at night.`,
  },
};

// Recent playlists live on this device only (localStorage), so reopening one
// costs no API call and works with a weak connection.
const HISTORY_KEY = "moodify:recent";
const HISTORY_MAX = 8;

function loadHistory() {
  try {
    const list = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(list)
      ? list.filter(h => h && h.result && Array.isArray(h.result.songs)).slice(0, HISTORY_MAX)
      : [];
  } catch {
    return [];
  }
}

function saveHistory(list) {
  try {
    if (list.length) localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    else localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Storage full or blocked (private mode): history just won't persist.
  }
}

function timeAgo(ts) {
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days}d ago`;
}

function playlistText(result) {
  const songs = (result.songs || []).map((s, i) => `${i + 1}. ${s.title} - ${s.artist}`).join("\n");
  return `${result.emoji || "🎵"} ${result.playlistName}\n${result.vibe || ""}\n\n${songs}\n\nMade on Moodify: ${window.location.origin}`;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers / non-secure context fallback.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
}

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
        {modes.map(([key, m]) => {
          const on = activeKey === key;
          return (
            <button key={key} onClick={() => onToggle(key)} aria-pressed={on}
              style={{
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

export default function MoodPlaylistCurator() {
  const [mood, setMood] = useState("");
  const [selectedMood, setSelectedMood] = useState(null);
  const [language, setLanguage] = useState("english");
  const [step, setStep] = useState("input");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [specialMode, setSpecialMode] = useState(null); // key of SPECIAL_MODES, Hindi only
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
    // A special mode replaces the mood category; drop the chip's auto-filled hint
    // but keep anything the user typed themselves.
    if (selectedMood && mood === selectedMood.hint) setMood("");
    setSelectedMood(null);
  }

  async function shuffle() {
    await generate(true);
  }

  async function generate(isShuffle = false) {
    if (!canGenerate) return;
    setStep("loading");
    setError("");
    const songCount = special ? 10 : 5;
    const langInstruction = group?.langInstruction || (language === "hindi"
      ? "Songs must be in Hindi (Bollywood or Hindi indie). Return actual popular Hindi songs. Use the common romanized/English title spelling artists use."
      : "Songs must be in English.");
    const songTemplate = Array.from({ length: songCount }, () => `    { "title": "Song Title", "artist": "Artist Name" }`).join(",\n");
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
Return exactly ${songCount} real, existing songs. Songs should perfectly match the mood. Be specific, not generic. ${langInstruction}${special ? `\n\n${special.prompt}` : ""}`;
    const userContent = special
      ? `${group.title}: ${special.label}.${mood.trim() ? ` Extra context: "${mood.trim()}".` : ""} Language: Hindi.`
      : `Mood: "${mood}"${selectedMood ? ` — category: ${selectedMood.label}` : ""}. Language: ${language === "hindi" ? "Hindi" : "English"}.`;
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `${userContent}${isShuffle ? ` Give me a completely different fresh set of ${songCount} songs — avoid obvious or common picks, surprise me.` : ""}` }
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
      let clean = raw.replace(/```json|```/g, "").trim();
      // Extract just the JSON object in case there's extra text around it
      const firstBrace = clean.indexOf("{");
      const lastBrace = clean.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace !== -1) {
        clean = clean.slice(firstBrace, lastBrace + 1);
      }
      const parsed = JSON.parse(clean);
      if (!parsed.songs || !Array.isArray(parsed.songs)) {
        throw new Error("Response missing songs array");
      }
      setResult(parsed);
      setShareState("");
      setStep("result");
      const entry = {
        id: Date.now(),
        createdAt: Date.now(),
        result: parsed,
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
      setStep("input");
    }
  }

  function openSpotify() {
    const q = encodeURIComponent(result.searchQuery);
    window.open(`https://open.spotify.com/search/${q}`, "_blank");
  }

  function searchSong(title, artist) {
    // Shaadi DJ: open the DJ remix instead of the original.
    const q = encodeURIComponent(`${title} ${artist}${group?.remix ? " remix" : ""}`);
    window.open(`https://open.spotify.com/search/${q}`, "_blank");
  }

  function openRecent(h) {
    setLanguage(h.language === "hindi" ? "hindi" : "english");
    setSpecialMode(h.language === "hindi" && SPECIAL_MODES[h.specialMode] ? h.specialMode : null);
    setSelectedMood(MOODS.find(m => m.label === h.moodLabel) || null);
    setMood(typeof h.mood === "string" ? h.mood : "");
    setResult(h.result);
    setError("");
    setShareState("");
    setStep("result");
  }

  function clearHistory() {
    setHistory([]);
    saveHistory([]);
  }

  async function sharePlaylist() {
    const text = playlistText(result);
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
    setStep("input"); setMood(""); setSelectedMood(null); setResult(null); setError(""); setLanguage("english"); setSpecialMode(null);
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

            <textarea
              value={mood}
              onChange={e => setMood(e.target.value)}
              placeholder={special
                ? (group.djFloor
                  ? "Optional — add anything extra, e.g. 'Punjabi shaadi, dhol must'"
                  : "Optional — add anything extra, e.g. 'terrace pe dosto ke saath'")
                : "Describe your mood... e.g. 'missing someone at 2am, city lights outside, can't sleep'"}
              rows={4}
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
              {special ? special.cta : "✦ Find My Songs"}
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
                    ? `${SPECIAL_GROUPS[sm.group].title} · ${sm.label}`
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
            <p style={{ color: "#5A5770", marginTop: "18px", fontSize: "14px" }}>{special ? special.loading : "Reading your vibe..."}</p>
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
              <div style={{ fontSize: "44px", marginBottom: "10px" }}>{result.emoji}</div>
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
                {group?.remix ? "Tap a song for its DJ remix" : "Songs to start with"}
              </p>
              {result.songs?.map((s, i) => (
                <div key={i} className="song-row" onClick={() => searchSong(s.title, s.artist)}
                  style={{
                    display: "flex", alignItems: "center", gap: "12px",
                    padding: "10px 12px", borderRadius: "10px",
                    cursor: "pointer", transition: "background 0.15s",
                    background: "transparent", marginBottom: "2px",
                  }}>
                  <span style={{ color: "#2E2D3E", fontSize: "12px", width: "16px", textAlign: "right", flexShrink: 0 }}>{i + 1}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "14px", fontWeight: "500", color: "#EDEAF5", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {s.title}
                    </div>
                    <div style={{ fontSize: "12px", color: "#4A4860", marginTop: "1px" }}>{s.artist}</div>
                  </div>
                  {group?.remix && (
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
              ))}
            </div>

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
