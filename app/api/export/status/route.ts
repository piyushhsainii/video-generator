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

  return Response.json({
    jobId,
    state: status.status,
    progress: status.progress,
    outputPath: status.outputPath ?? null,
    error: status.error ?? null,
  });
}
