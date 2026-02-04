export const runtime = "nodejs";

import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

export async function GET() {
  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!apiKey) {
    return new Response("Missing ELEVENLABS_API_KEY", { status: 500 });
  }

  try {
    const elevenlabs = new ElevenLabsClient({ apiKey });

    const voices = await elevenlabs.voices.getAll();

    return new Response(
      JSON.stringify(
        voices.voices.map((v) => ({
          voice_id: v.voiceId,
          name: v.name,
          category: v.category,
          description: v.description,
        })),
        null,
        2,
      ),
      {
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : undefined;
    return new Response(
      JSON.stringify(
        {
          error: "Failed to fetch voices",
          message,
        },
        null,
        2,
      ),
      { status: 500 },
    );
  }
}
