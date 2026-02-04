import { Queue, type Job } from "bullmq";
import Redis from "ioredis";

let connection: InstanceType<typeof Redis> | null = null;
let queue: Queue | null = null;

function getConnection() {
  if (!connection) {
    connection = new Redis({
      host: "localhost",
      port: 6379,
      maxRetriesPerRequest: null,
    });
  }
  return connection;
}

function getQueue() {
  if (!queue) {
    queue = new Queue("video-processing", {
      connection: getConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 2000,
        },
      },
    });
  }
  return queue;
}

export async function addVideoJob(jobId: string, data: unknown) {
  await getQueue().add("process-video", data, {
    jobId,
  });
}

export async function getJobStatus(jobId: string) {
  const job = await getQueue().getJob(jobId);
  if (!job) {
    return null;
  }

  const state = await job.getState();
  const progress = job.progress || 0;

  return {
    id: job.id,
    status:
      state === "completed"
        ? "completed"
        : state === "failed"
          ? "failed"
          : state === "active"
            ? "processing"
            : "queued",
    progress: typeof progress === "number" ? progress : 0,
    outputPath: (job as Job).returnvalue as unknown,
    error: (job as Job).failedReason,
  };
}
