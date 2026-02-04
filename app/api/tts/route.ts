export const runtime = "nodejs";

import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

type TtsRequest = {
  text?: string;
  voice?: string;
  model?: string;
  provider?: "openai" | "elevenlabs";
};

export async function POST(request: Request) {
  const body = (await request.json()) as TtsRequest;

  const text = body.text?.trim();
  if (!text) {
    return new Response("Missing text", { status: 400 });
  }

  const provider = body.provider ?? "openai";

  /* ---------------- ELEVENLABS ---------------- */
  if (provider === "elevenlabs") {
    const apiKey =
      process.env.ELEVENLABS_API_KEY || process.env.ELEVENLABS_API_KEY_FALLBACK;

    if (!apiKey) {
      return new Response("Missing ELEVENLABS_API_KEY", { status: 500 });
    }

    const voiceId = body.voice?.trim();
    if (!voiceId) {
      return new Response("Missing voiceId (must be from My Voices)", {
        status: 400,
      });
    }

    const elevenlabs = new ElevenLabsClient({ apiKey });

    try {
      const audioStream = await elevenlabs.textToSpeech.convert(voiceId, {
        text,
        modelId: "eleven_multilingual_v2",
        outputFormat: "mp3_44100_128",
      });

      const audioBuffer = Buffer.from(await new Response(audioStream).arrayBuffer());

      return new Response(audioBuffer, {
        headers: {
          "Content-Type": "audio/mpeg",
          "Content-Length": audioBuffer.length.toString(),
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : undefined;
      return new Response(message ?? "ElevenLabs TTS failed", {
        status: 500,
      });
    }
  }

  /* ---------------- OPENAI FALLBACK ---------------- */
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return new Response("Missing OPENAI_API_KEY", { status: 500 });
  }

  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: body.model ?? "gpt-4o-mini-tts",
      voice: body.voice ?? "alloy",
      input: text,
      format: "mp3",
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    return new Response(errorText, { status: response.status });
  }

  const audioBuffer = await response.arrayBuffer();
  return new Response(audioBuffer, {
    headers: { "Content-Type": "audio/mpeg" },
  });
}
