# Moodify 🎵

> Describe how you feel. Get the perfect songs for it.

🔗 **Live:** [moodify-five-eta.vercel.app](https://moodify-five-eta.vercel.app)

An AI-powered mood playlist curator built with React + Groq. Pick a mood category, describe your vibe in your own words, choose Hindi or English — and get a curated playlist in seconds. Each song links straight to Spotify.

---

## Features

- 6 mood categories — Sad, Hype, Late Night, Happy, Reflective, Romantic
- Hindi / English language toggle (Bollywood or English songs)
- 🍻 **Drunk Mode** (Hindi only) — one tap, no typing: **📻 90s Classics** (Kishore, Rafi, Kumar Sanu sing-alongs) or **🪩 Party / Dance** (Bollywood & desi bangers), 10 songs each
- 🔊 **Shaadi DJ** (Hindi only) — pick the function (🥁 Baraat, 💃 Sangeet, 🌿 Mehendi, 🎛️ DJ Night) and get 10 Bollywood + Punjabi dhol bangers; every song opens its **DJ remix** on Spotify, with bass-pulse party lights on screen
- 🕘 **Recent playlists**: your last 8 playlists are saved on your device, so you can reopen one in a tap with no new AI call
- 📤 **Share**: send a playlist (name, vibe and song list) straight to WhatsApp or any app from your phone's share sheet, or copy it on desktop
- Powered by Groq's free tier (GPT-OSS 120B by default, with automatic fallback if a model is retired)
- One-click search on Spotify for the full playlist or individual songs
- Dark UI with mood-reactive accent colours

---

## Getting Started

### 1. Get a free Groq API key

1. Go to [console.groq.com](https://console.groq.com)
2. Sign up for free (no credit card needed)
3. Click **API Keys** → **Create API Key**
4. Copy the key — it starts with `gsk_`

### 2. Create your `.env` file

In the root of the project, create a file named `.env`:

```
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxxxxxx
```

> This file is in `.gitignore` — it will never be committed.

Optional: add `GROQ_MODEL=<model id>` to use a different [Groq model](https://console.groq.com/docs/models). If it isn't set, or that model gets retired, the app falls back to `openai/gpt-oss-120b` and then `openai/gpt-oss-20b`.

### 3. Install & run

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### Deploying to Vercel

1. Push this repo to GitHub
2. Import the project on [vercel.com](https://vercel.com)
3. Add the `GROQ_API_KEY` environment variable in the Vercel dashboard (and optionally `GROQ_MODEL`)
4. Deploy — the `/api/generate` serverless function keeps your key safe

---

## Tech Stack

| Layer | Tool |
|-------|------|
| Framework | React 19 + Vite |
| AI | Groq API — GPT-OSS 120B (free tier, configurable via `GROQ_MODEL`) |
| Styling | Inline styles, no CSS framework |
| Music | Spotify deep links |

---

## Project Structure

```
moodify/
├── api/
│   ├── generate.js   # Serverless proxy — keeps API key server-side
│   └── _groq.js      # Shared Groq call + model fallback (used by Vercel & local dev)
├── src/
│   ├── App.jsx       # Main app — all UI logic
│   └── main.jsx      # React entry point
├── public/
├── index.html
├── vite.config.js
└── .env              # Your API key (not committed)
```

---

made with ❤️ by Lucas
