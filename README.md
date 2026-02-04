bu# LumenCut Studio

Local-first, single-page web app for creating faceless short-form videos (Shorts/Reels/TikTok) with captions, background music, and optional AI voiceover.

## Preview

![Dashboard preview](public/dashboard-preview.svg)

## Requirements

- Node.js (recommended: 20+)
- Redis (BullMQ uses Redis)
- FFmpeg + FFprobe available on PATH, or set `FFMPEG_PATH`/`FFPROBE_PATH`
- (Optional) OpenAI API key for script + OpenAI TTS
- (Optional) ElevenLabs API keys for ElevenLabs TTS

## Setup

1. Install dependencies

```bash
npm install
```

2. Configure environment

Create `.env.local`:

```bash
# Required for OpenAI script generation
OPENAI_API_KEY=...

# Optional: OpenAI TTS
# OPENAI_API_KEY=...

# Optional: ElevenLabs TTS (with fallback)
ELEVENLABS_API_KEY=...
ELEVENLABS_API_KEY_FALLBACK=...

# Optional: Explicit FFmpeg paths (Windows)
FFMPEG_PATH=C:\\path\\to\\ffmpeg.exe
FFPROBE_PATH=C:\\path\\to\\ffprobe.exe

# Optional: GitHub icon link in navbar
NEXT_PUBLIC_REPO_URL=https://github.com/your-org/video-generator
```

3. Start Redis

Run Redis locally on `localhost:6379`.

4. Run the app + worker

```bash
npm run dev
```

This starts:

- Next.js dev server
- BullMQ worker (`workers/videoWorker.ts`) in watch mode

## How export works

- The frontend uploads your selected template + audio to the server.
- The server stores them under `public/uploads/`.
- A BullMQ job is queued in Redis.
- The worker runs FFmpeg locally and writes the result to `public/processed/`.
- The UI shows progress and provides a Download button.
