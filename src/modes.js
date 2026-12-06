// Moods, one-tap special modes and their AI prompts.

export const MOODS = [
  { emoji: "🌧️", label: "Sad / Heartbroken", color: "#4A7FA5", hint: "missing someone, rainy night, alone" },
  { emoji: "🔥", label: "Hype / Energetic",   color: "#E8562A", hint: "gym, party, feeling unstoppable" },
  { emoji: "🌙", label: "Late Night Vibes",   color: "#7C5CBF", hint: "2am, overthinking, city lights" },
  { emoji: "☀️", label: "Happy / Feel Good",  color: "#F5A623", hint: "good day, road trip, smiling" },
  { emoji: "💭", label: "Deep / Reflective",  color: "#4CAF91", hint: "journaling, walks, self growth" },
  { emoji: "💕", label: "Romantic / Soft",    color: "#D4608A", hint: "crush, slow dancing, butterflies" },
];

// Songs shown per playlist. We ask the AI for a few extra so that songs
// Spotify can't find (or repeats) can be dropped without coming up short.
export const SONG_COUNT = { normal: 5, special: 10 };
export const EXTRA_SONGS = 3;

// Shaadi DJ sets are ordered like a real DJ night. Counts below add up to
// SONG_COUNT.special + EXTRA_SONGS (13); extras are trimmed from the middle.
export const SHAADI_STAGES = [
  { key: "warmup", label: "🌅 Warm-up" },
  { key: "build",  label: "📈 Build-up" },
  { key: "peak",   label: "🔥 Peak" },
  { key: "finale", label: "🎆 Finale" },
];

export const ANTAKSHARI_LETTERS = [
  { en: "A", hi: "अ" }, { en: "B", hi: "ब" }, { en: "Ch", hi: "च" }, { en: "D", hi: "द" },
  { en: "E", hi: "ए" }, { en: "G", hi: "ग" }, { en: "H", hi: "ह" }, { en: "I", hi: "इ" },
  { en: "J", hi: "ज" }, { en: "K", hi: "क" }, { en: "L", hi: "ल" }, { en: "M", hi: "म" },
  { en: "N", hi: "न" }, { en: "O", hi: "ओ" }, { en: "P", hi: "प" }, { en: "R", hi: "र" },
  { en: "S", hi: "स" }, { en: "T", hi: "त" }, { en: "Y", hi: "य" }, { en: "Z", hi: "ज़" },
];

// One-tap special modes — Hindi only, no typing needed.
// Each group is shown as its own panel; picking any option replaces the mood chips.
export const SPECIAL_GROUPS = {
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
    remix: true,      // song links go to the DJ remix
    djFloor: true,    // bass-pulse lights on the result screen
    stages: true,     // songs ordered warm-up → build-up → peak → finale
  },
};

const SHAADI_RULES = `SHAADI DJ MODE — you are the DJ at an Indian wedding.
Only Bollywood dance hits and Punjabi bhangra / dhol tracks. NO English, Haryanvi or Bhojpuri songs.
Pick songs that have popular DJ remix or bass-boosted versions (the versions wedding DJs actually play) and that get the whole family dancing.
For each song return the ORIGINAL title and original artist. Do not add "remix" to the title; the app finds the remix itself.
Order the songs like a real DJ set and give each one a "stage", in this order: 3 "warmup" (get people onto the floor), 4 "build" (energy rising), 4 "peak" (the biggest bhangra / dhol bangers), 2 "finale" (the all-time anthems everyone screams along to). No slow songs.
The searchQuery must include the word "remix" (e.g. "bollywood baraat dhol remix").`;

// `cta` and `prompt` may be functions of { letter } (used by Antakshari).
export const SPECIAL_MODES = {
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
  antakshari: {
    group: "drunk",
    antakshari: true,
    emoji: "🎤",
    label: "Antakshari",
    sub: "Atak gaye? Akshar chuno, gaane lo",
    color: "#FF7A59",
    loading: "Gaane yaad kar rahe hain...",
    cta: ({ letter }) => `🎤 "${letter.en}" se gaane do!`,
    prompt: ({ letter }) => `ANTAKSHARI MODE — help a group of friends playing antakshari.
The letter is "${letter.en}" (${letter.hi}). EVERY song's title, written in romanized Hindi, MUST start with "${letter.en}". Use the song's opening line (mukhda) as the title, since that is what people sing.
Classic Hindi film songs everyone can sing along to: golden era to 2000s, famous mukhdas only. Hindi songs only.`,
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
