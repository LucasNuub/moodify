# Moodify 🎵

> Describe how you feel. Get the perfect songs for it.

🔗 **Live:** [moodify-five-eta.vercel.app](https://moodify-five-eta.vercel.app)

An AI-powered mood playlist curator built with React + Groq. Pick a mood category, describe your vibe in your own words, choose Hindi or English — and get a curated playlist in seconds. Each song links straight to Spotify.

---

## Features

- 6 mood categories — Sad, Hype, Late Night, Happy, Reflective, Romantic
- Hindi / English language toggle (Bollywood or English songs)
- 🍻 **Drunk Mode** (Hindi only) — one tap, no typing: **📻 90s Classics** (Kishore, Rafi, Kumar Sanu sing-alongs), **🪩 Party / Dance** (Bollywood & desi bangers) or **🎤 Antakshari** (pick the letter you're stuck on, get classics that start with it), 10 songs each
- 🔊 **Shaadi DJ** (Hindi only) — pick the function (🥁 Baraat, 💃 Sangeet, 🌿 Mehendi, 🎛️ DJ Night) and get 10 Bollywood + Punjabi dhol bangers ordered like a real DJ set (warm-up → build-up → peak → finale), with **DJ remix** links and bass-pulse party lights on screen
- ✅ **Real songs only** — every song is checked in a real music catalogue (Deezer's free one, no key needed; or Spotify if you have keys and Premium). Made-up songs are dropped, album art is shown, and each song opens on Spotify (the exact track with Spotify keys, otherwise an exact title + artist search; the DJ remix in Shaadi DJ)
- 🔀 **Shuffle never repeats** songs you've already seen
- 🕘 **Recent playlists**: your last 8 playlists are saved on your device, so you can reopen one in a tap with no new AI call
- 📤 **Share**: send a playlist (name, vibe, song list, DJ-set sections, Antakshari letter) straight to WhatsApp or any app from your phone's share sheet, or copy it on desktop; shared links show a preview image
- Powered by Groq's free tier (GPT-OSS 120B by default, with automatic fallback if a model is retired)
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

Optional extras for the same file:

```
GROQ_MODEL=openai/gpt-oss-120b       # pin a different Groq model
SPOTIFY_CLIENT_ID=xxxxxxxxxxxxxxxx   # direct Spotify track links (needs Premium, see below)
SPOTIFY_CLIENT_SECRET=xxxxxxxxxxxxxxxx
```

If `GROQ_MODEL` isn't set, or that model gets retired, the app falls back to `openai/gpt-oss-120b` and then `openai/gpt-oss-20b`.

### 3. Install & run

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### Deploying to Vercel

1. Push this repo to GitHub
2. Import the project on [vercel.com](https://vercel.com)
3. Add the `GROQ_API_KEY` environment variable in the Vercel dashboard (and optionally `GROQ_MODEL`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`)
4. Deploy — the `/api` serverless functions keep your keys safe

---

## Song check

Before a playlist is shown, `/api/verify` looks every AI-picked song up in a real catalogue. Songs that don't exist are dropped and album art is added.

- **Deezer** (default): free, no key, nothing to set up. Songs open on Spotify with an exact title + artist search.
- **Spotify** (optional): with Spotify keys, songs open the exact Spotify track. Since February 2026 Spotify only allows this when the Spotify account that **owns the app has Premium**; without it Spotify refuses (HTTP 403) and the app uses Deezer instead.

If neither catalogue answers, the app still works: songs aren't checked and link to a Spotify search.

### Optional: Spotify keys

**1. Create a Spotify app**

1. Go to [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) and log in with an account that has **Spotify Premium**.
2. Click **Create app**. Name: `Moodify`. Description: anything. Redirect URI: `https://moodify-five-eta.vercel.app/callback` (required by the form, not used). Tick **Web API**, accept the terms, **Save**.
3. Open the app → **Settings**. Copy the **Client ID**, then click **View client secret** and copy that too.

**2. Add the keys to Vercel**

1. Vercel → your **moodify** project → **Settings** → **Environment Variables**.
2. Add `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` (tick Production and Preview), **Save**.
3. Go to **Deployments** → latest deployment → **⋯** → **Redeploy**. New variables only apply to new deployments.

**3. Check it**

Open [moodify-five-eta.vercel.app/api/verify](https://moodify-five-eta.vercel.app/api/verify):

- `"songCheck"` says which catalogue is in use: `on (Spotify)`, `on (Deezer)` or `off`.
- `spotify.status`: `connected` (working), `not configured` (variables not set, or not redeployed) or `error` (the detail says what Spotify answered: wrong key, Premium missing, rate limit…).
- `deezer.status`: `connected` or `error`.

For local dev, put the same two lines in `.env` and restart `npm run dev`.

---

## Tech Stack

| Layer | Tool |
|-------|------|
| Framework | React 19 + Vite |
| AI | Groq API — GPT-OSS 120B (free tier, configurable via `GROQ_MODEL`) |
| Styling | Inline styles, no CSS framework |
| Music | Deezer API (free song check), Spotify Web API (optional), Spotify links |

---

## Project Structure

```
moodify/
├── api/
│   ├── generate.js   # Serverless proxy to Groq — keeps API key server-side
│   ├── verify.js     # Checks the songs are real (GET = status page)
│   ├── _groq.js      # Groq call + model fallback
│   ├── _match.js     # Hinglish-aware matching of AI songs to catalogue results
│   ├── _deezer.js    # Deezer search (free, no key)
│   └── _spotify.js   # Spotify login + search (optional)
├── src/
│   ├── App.jsx       # Main app — UI and playlist flow
│   ├── modes.js      # Moods, Drunk Mode / Shaadi DJ / Antakshari and their prompts
│   ├── songs.js      # Song list helpers (dedupe, DJ-set order, share text)
│   └── main.jsx      # React entry point
├── public/           # favicon, link preview image
├── index.html
├── vite.config.js    # Runs the /api functions locally during `npm run dev`
└── .env              # Your API keys (not committed)
```

---

made with ❤️ by Lucas
