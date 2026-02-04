export const runtime = "nodejs";

type ScriptRequest = {
  tag?: string;
};

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return new Response("Missing OPENAI_API_KEY", { status: 500 });
  }

  const body = (await request.json()) as ScriptRequest;
  const tag = body.tag?.trim();
  if (!tag) {
    return new Response("Missing tag", { status: 400 });
  }

  const prompt = `Write a short-form video script in the niche: ${tag}.
Rules:
- Output ONLY the script text, no labels, no quotes.
- Duration: 15-35 seconds.
- Start with a curiosity hook in the first sentence.
- Keep it punchy, cinematic, and emotionally clear.
- End with full closure within the time limit.
- 3 to 6 lines max.`;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.8,
      messages: [
        {
          role: "system",
          content:
            "You write short-form narration scripts that feel cinematic, emotional, and complete.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    return new Response(errorText, { status: response.status });
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const script = data.choices?.[0]?.message?.content?.trim();

  if (!script) {
    return new Response("No script returned", { status: 500 });
  }

  return Response.json({ script });
}
