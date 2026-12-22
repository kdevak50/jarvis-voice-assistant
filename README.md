# Jarvis — Personal Voice AI Assistant

A calm, precise personal voice AI assistant web application built with **Next.js (App Router)**, **Google Gemini (`gemini-3.5-flash-lite`)**, **ElevenLabs Text-to-Speech**, and the **Web Speech API**.

## Features

- **Central Reactive Voice Visualizer**: Concentric rings, orbiting points, and a glowing core that respond to `Standby`, `Listening`, `Processing`, `Speaking`, and `Confirmed` states, with **Reduced Motion** and **Static Visualizer** accessibility options.
- **Voice & Text Controls**:
  - Push-to-Talk microphone button (or `Space` keyboard shortcut)
  - Optional `"Hey Jarvis"` wake-phrase listener (Web Speech API)
  - Text command input fallback
  - Audio mute toggle and settings modal
- **Gemini Brain with Tool Calling**:
  - Refined, concise butler-inspired persona
  - Long-term memory (`remember_fact`, `forget_fact`) recalled in every conversation
  - Reminders (`add_reminder`, `complete_reminder`), Calendar (`add_calendar_event`), Weather (`get_weather` sample telemetry), and Connected Devices (`control_device` with explicit confirmation before consequential security actions)
- **ElevenLabs TTS**: Natural voice synthesis via `/api/tts`, with automatic browser `speechSynthesis` fallback if unavailable.
- **Modular Dashboard Panels**: Weather (sample), Calendar, Reminders, Connected Devices (simulated), and Recent Activity — hideable, rearrangeable, and responsive across desktop, tablet, and mobile.

## Environment Variables

Copy `.env.example` to `.env.local` and provide your keys:

```bash
cp .env.example .env.local
```

- `GEMINI_KEY` — Google Gemini API key
- `ELEVENLABS_KEY` — ElevenLabs API key
- `ELEVENLABS_VOICE_ID` — ElevenLabs voice ID (default: `pNInz6obpgDQGcFmaJgB`)

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in a Chromium-based browser for full Web Speech API support.

## Deploying to Vercel

1. Push this repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Add `GEMINI_KEY`, `ELEVENLABS_KEY`, and `ELEVENLABS_VOICE_ID` in **Project Settings → Environment Variables**.
4. Deploy. Long-term memory is persisted in `/tmp/jarvis-memory.json` on serverless instances and mirrored in browser `localStorage` so facts are recalled across sessions.
