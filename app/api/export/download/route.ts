import { promises as fs } from "fs";
import { getJobStatus } from "../../../../lib/queue";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const jobId = url.searchParams.get("jobId");
  if (!jobId) {
    return new Response("Missing jobId", { status: 400 });
  }

  const status = await getJobStatus(jobId);
  if (!status) {
    return new Response("Job not found", { status: 404 });
  }

  if (status.status !== "completed" || !status.outputPath) {
    return new Response("Output not ready", { status: 409 });
  }

  const outputPath = status.outputPath as string;

  const fileBuffer = await fs.readFile(outputPath);
  return new Response(fileBuffer, {
    headers: {
      "Content-Type": "video/mp4",
    },
  });
}
