import { Worker, Job } from "bullmq";
import Redis from "ioredis";
import ffmpeg from "fluent-ffmpeg";
import path from "path";
import { writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import { resolveFfprobePath, resolveFfmpegPath } from "../lib/ffmpegPaths";
import { readdirSync } from "fs";
import { loadEnvLocal } from "../lib/loadEnv";

loadEnvLocal();

const connection = new Redis({
  host: "localhost",
  port: 6379,
  maxRetriesPerRequest: null,
});

const ffmpegPath = resolveFfmpegPath();
const ffprobePath = resolveFfprobePath();
if (ffmpegPath) ffmpeg.setFfmpegPath(ffmpegPath);
if (ffprobePath) ffmpeg.setFfprobePath(ffprobePath);

console.log("[worker] cwd:", process.cwd());
console.log("[worker] FFMPEG_PATH:", process.env.FFMPEG_PATH || "(unset)");
console.log("[worker] FFPROBE_PATH:", process.env.FFPROBE_PATH || "(unset)");
console.log("[worker] resolved ffmpeg:", ffmpegPath || "(null)");
console.log("[worker] resolved ffprobe:", ffprobePath || "(null)");

function resolveUploadPath(id: string) {
  const uploadsDir = path.join(process.cwd(), "public", "uploads");

  const candidates = [
    path.join(uploadsDir, `${id}.mp4`),
    path.join(uploadsDir, `${id}.mov`),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }

  if (!existsSync(uploadsDir)) return null;
  const files = readdirSync(uploadsDir);
  const found = files.find((f) => f.startsWith(id + "."));
  if (!found) return null;
  const p = path.join(uploadsDir, found);
  return existsSync(p) ? p : null;
}

const worker = new Worker(
  "video-processing",
  async (job: Job) => {
    console.log(`Processing job ${job.id}`);

    const { videoIds, voiceId, musicId, captions, settings } = job.data as any;

    try {
      await job.updateProgress(10);

      const outputDir = path.join(process.cwd(), "public", "processed");
      if (!existsSync(outputDir)) {
        await mkdir(outputDir, { recursive: true });
      }

      const ext = settings?.format === "mov" ? "mov" : "mp4";
      const outputPath = path.join(outputDir, `${job.id}.${ext}`);

      await job.updateProgress(20);

      const videoPaths = (videoIds as string[])
        .map((id: string) => resolveUploadPath(id))
        .filter(Boolean) as string[];

      if (videoPaths.length !== (videoIds as string[]).length) {
        throw new Error("One or more uploaded videos were not found on disk");
      }

      const targetWidth = 1080;
      const targetHeight = 1920;

      let subtitlePath: string | null = null;
      if (captions && captions.length > 0) {
        subtitlePath = await createASSFile(
          job.id as string,
          captions,
          targetWidth,
          targetHeight
        );
      }

      await job.updateProgress(30);

      const infos = await getVideoInfos(videoPaths);
      const durationSeconds = Math.max(
        1,
        Number(settings?.duration || infos?.[0]?.duration || 10)
      );

      const voicePathResolved = voiceId ? resolveUploadPath(String(voiceId)) : null;
      const musicPathResolved = musicId ? resolveUploadPath(String(musicId)) : null;
      const audioPaths = [
        voicePathResolved || undefined,
        musicPathResolved || undefined,
      ];
      await processVideos(
        videoPaths,
        outputPath,
        subtitlePath,
        settings,
        job,
        durationSeconds,
        infos,
        audioPaths.some(Boolean) ? (audioPaths as any) : undefined
      );

      await job.updateProgress(100);

      return outputPath;
    } catch (error) {
      console.error("Worker error:", error);
      throw error;
    }
  },
  {
    connection,
    concurrency: 2,
  }
);

async function processVideos(
  videoPaths: string[],
  outputPath: string,
  subtitlePath: string | null,
  settings: any,
  job: Job,
  totalDurationSeconds: number,
  infos: Array<{ duration: number; width: number; height: number; hasAudio: boolean }>,
  audioPaths?: Array<string | undefined>
): Promise<void> {
  return new Promise((resolve, reject) => {
    let command = ffmpeg();
    let lastReported = -1;

    const duration = Math.max(1, Number(totalDurationSeconds || 10));
    const templateKind = String(settings?.templateKind || "video");
    const trimStart = Math.max(0, Number(settings?.trimStart || 0));

    const inputVideoPath = videoPaths[0];
    if (!inputVideoPath) {
      reject(new Error("No input specified"));
      return;
    }

    if (templateKind === "image") {
      command = command.input(inputVideoPath).inputOptions(["-loop", "1"]);
    } else {
      command = command
        .input(inputVideoPath)
        .inputOptions(["-stream_loop", "-1", "-ss", String(trimStart)]);
    }

    const voicePath = audioPaths?.[0];
    const musicPath = audioPaths?.[1];
    if (voicePath) {
      command = command.input(voicePath);
    }
    const loopMusic = Boolean(settings?.loopMusic);
    if (musicPath) {
      command = loopMusic
        ? command.input(musicPath).inputOptions(["-stream_loop", "-1"])
        : command.input(musicPath);
    }

    const targetWidth = 1080;
    const targetHeight = 1920;

    const filterParts: string[] = [];
    filterParts.push(
      `[0:v]scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease,` +
        `pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2,` +
        `setsar=1,fps=30,format=yuv420p[v0]`
    );

    let vIn = "[v0]";
    if (subtitlePath) {
      const escapedPath = subtitlePath.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
      const fontsDir = path.join(process.cwd(), "public", "fonts");
      const escapedFontsDir = fontsDir.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
      filterParts.push(`${vIn}subtitles='${escapedPath}':fontsdir='${escapedFontsDir}'[vsub]`);
      vIn = "[vsub]";
    }

    if (settings?.vignetteEnabled) {
      const opacity = Math.min(1, Math.max(0, Number(settings?.vignetteIntensity || 30) / 100));
      if (opacity <= 0) {
        filterParts.push(`${vIn}null[vout]`);
      } else {
        filterParts.push(`${vIn}split=2[vbase][vvigsrc]`);
        filterParts.push(`[vvigsrc]vignette=PI/2:eval=frame[vvig]`);
        filterParts.push(`[vbase][vvig]blend=all_mode=normal:all_opacity=${opacity.toFixed(2)}[vout]`);
      }
    } else {
      filterParts.push(`${vIn}null[vout]`);
    }

    const audioFilters: string[] = [];
    const audioLabels: string[] = [];
    let aIdx = 1;
    if (voicePath) {
      const voiceVolume = Math.max(0, Math.min(1, Number(settings?.voiceoverVolume ?? 100) / 100));
      audioFilters.push(
        `[${aIdx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,` +
          `aresample=async=1:first_pts=0,volume=${voiceVolume}[a_voice]`
      );
      audioLabels.push("[a_voice]");
      aIdx += 1;
    }
    if (musicPath) {
      const volume = Math.max(0, Math.min(1, Number(settings?.musicVolume ?? 40) / 100));
      const start = Math.max(0, Number(settings?.musicStart ?? 0));
      const base =
        `[${aIdx}:a]atrim=start=${start},asetpts=PTS-STARTPTS,` +
        `aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,` +
        `aresample=async=1:first_pts=0,volume=${volume}`;
      const pad = loopMusic ? "" : `,apad=pad_dur=${duration},atrim=0:${duration}`;
      audioFilters.push(`${base}${pad}[a_music]`);
      audioLabels.push("[a_music]");
      aIdx += 1;
    }

    if (audioFilters.length) {
      filterParts.push(...audioFilters);
      if (audioLabels.length === 1) {
        filterParts.push(`${audioLabels[0]}anull[aout]`);
      } else {
        filterParts.push(`${audioLabels.join("")}amix=inputs=${audioLabels.length}:duration=longest[aout]`);
      }
    } else {
      filterParts.push(`anullsrc=r=44100:cl=stereo,atrim=0:${duration}[aout]`);
    }

    command = command
      .complexFilter(filterParts.join(";"))
      .map("[vout]")
      .map("[aout]")
      .outputOptions(["-t", String(duration)]);

    const qualitySettings = getQualitySettings(settings.quality);
    const isMov = settings?.format === "mov" || outputPath.toLowerCase().endsWith(".mov");
    command = command.outputOptions([
      "-c:v libx264",
      `-preset ${qualitySettings.preset}`,
      `-crf ${qualitySettings.crf}`,
      "-c:a aac",
      "-b:a 192k",
      ...(isMov ? [] : ["-movflags +faststart"]),
    ]);

    command
      .on("start", (cmdLine: string) => {
        console.log("FFmpeg command:", cmdLine);
      })
      .on("progress", async (progress: any) => {
        const computed = computeProgressPercent(progress, duration);
        const percent = Math.min(99, 30 + computed * 0.69);
        const rounded = Math.round(percent);
        if (rounded !== lastReported) {
          lastReported = rounded;
          await job.updateProgress(rounded);
          console.log(`Processing: ${rounded}%`);
        }
      })
      .on("end", () => {
        console.log("Processing finished");
        resolve();
      })
      .on("error", (err: any, stdout: any, stderr: any) => {
        console.error("FFmpeg error:", err);
        if (stderr) {
          console.error("FFmpeg stderr:", String(stderr));
        }
        reject(err);
      })
      .save(outputPath);
  });
}

function computeProgressPercent(progress: any, totalDurationSeconds: number) {
  if (typeof progress?.percent === "number" && Number.isFinite(progress.percent)) {
    return Math.max(0, Math.min(100, progress.percent));
  }

  const mark = String(progress?.timemark || "");
  const t = parseTimemarkToSeconds(mark);
  if (
    !Number.isFinite(t) ||
    t <= 0 ||
    !Number.isFinite(totalDurationSeconds) ||
    totalDurationSeconds <= 0
  ) {
    return 0;
  }

  return Math.max(0, Math.min(100, (t / totalDurationSeconds) * 100));
}

function parseTimemarkToSeconds(timemark: string) {
  const parts = timemark.split(":").map((p) => p.trim());
  if (parts.length < 2) return NaN;

  let h = 0;
  let m = 0;
  let s = 0;
  if (parts.length === 3) {
    h = parseInt(parts[0] || "0", 10);
    m = parseInt(parts[1] || "0", 10);
    s = parseFloat(parts[2] || "0");
  } else {
    m = parseInt(parts[0] || "0", 10);
    s = parseFloat(parts[1] || "0");
  }

  if (![h, m].every(Number.isFinite) || !Number.isFinite(s)) return NaN;
  return h * 3600 + m * 60 + s;
}

async function getVideoInfo(videoPath: string): Promise<{
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
}> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(videoPath, (err: any, metadata: any) => {
      if (err) return reject(err);

      const vStream = (metadata.streams || []).find((s: any) => s.codec_type === "video");
      const aStream = (metadata.streams || []).find((s: any) => s.codec_type === "audio");

      const width = Number(vStream?.width || 1920);
      const height = Number(vStream?.height || 1080);
      const duration = Number(metadata?.format?.duration || 0);

      resolve({
        width: Number.isFinite(width) ? width : 1920,
        height: Number.isFinite(height) ? height : 1080,
        duration: Number.isFinite(duration) ? duration : 0,
        hasAudio: Boolean(aStream),
      });
    });
  });
}

async function getVideoInfos(videoPaths: string[]) {
  return Promise.all(videoPaths.map((p) => getVideoInfo(p)));
}

function resolveTargetDimensions(
  infos: Array<{ width: number; height: number }>,
  settings: any
): { width: number; height: number } {
  const map: Record<string, { width: number; height: number }> = {
    "1080p": { width: 1920, height: 1080 },
    "720p": { width: 1280, height: 720 },
    "480p": { width: 854, height: 480 },
  };

  const forced = map[String(settings?.resolution || "")];
  if (forced) return forced;

  const first = infos[0] || { width: 1920, height: 1080 };
  return {
    width: Number.isFinite(first.width) ? first.width : 1920,
    height: Number.isFinite(first.height) ? first.height : 1080,
  };
}

function getQualitySettings(quality: string) {
  const settings = {
    high: { crf: 18, preset: "slow" },
    medium: { crf: 23, preset: "medium" },
    low: { crf: 28, preset: "fast" },
  };
  return settings[quality as keyof typeof settings] || settings.high;
}

async function getVideoDimensions(videoPath: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(videoPath, (err: any, metadata: any) => {
      if (err) return reject(err);

      const stream = (metadata.streams || []).find((s: any) => s.codec_type === "video");
      const width = Number(stream?.width || 1920);
      const height = Number(stream?.height || 1080);
      resolve({ width, height });
    });
  });
}

function assTime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const cs = Math.floor((seconds % 1) * 100);
  return `${h}:${pad(m)}:${pad(s)}.${pad(cs)}`;
}

function hexToAssColor(hex: string, opacity: number) {
  const s = (hex || "").trim().replace("#", "");
  const r = s.length === 6 ? parseInt(s.slice(0, 2), 16) : 255;
  const g = s.length === 6 ? parseInt(s.slice(2, 4), 16) : 255;
  const b = s.length === 6 ? parseInt(s.slice(4, 6), 16) : 255;

  const a = Math.round((1 - Math.max(0, Math.min(1, opacity))) * 255);
  const to2 = (v: number) => v.toString(16).padStart(2, "0").toUpperCase();

  return `&H${to2(a)}${to2(b)}${to2(g)}${to2(r)}`;
}

function escapeAssText(text: string) {
  return String(text || "")
    .replace(/\r\n|\r|\n/g, "\\N")
    .replace(/{/g, "\\{")
    .replace(/}/g, "\\}");
}

function wrapCaptionLines(text: string, maxCharsPerLine: number = 34, maxLines: number = 0) {
  const limit = Math.max(20, Math.floor(maxCharsPerLine));
  const words = String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  if (!words.length) return "";

  const lines: string[] = [];
  let current: string[] = [];
  let currentLen = 0;

  const flush = () => {
    if (current.length) {
      lines.push(current.join(" "));
      current = [];
      currentLen = 0;
    }
  };

  for (const word of words) {
    let nextLen = currentLen ? currentLen + 1 + word.length : word.length;
    if (current.length > 0 && nextLen > limit) {
      flush();
      if (maxLines > 0 && lines.length >= maxLines) {
        lines[maxLines - 1] = `${lines[maxLines - 1]} ${word}`;
        continue;
      }
      nextLen = word.length;
    }
    current.push(word);
    currentLen = nextLen;
  }

  flush();
  return lines.join("\n");
}

function alignmentToAss(alignment: string, yPercent: number) {
  const row = yPercent < 33 ? 7 : yPercent < 66 ? 4 : 1;
  const col = alignment === "left" ? 0 : alignment === "right" ? 2 : 1;
  return String(row + col);
}

async function createASSFile(
  jobId: string,
  captions: any[],
  width: number,
  height: number
): Promise<string> {
  const outDir = path.join(process.cwd(), "public", "processed");
  if (!existsSync(outDir)) {
    await mkdir(outDir, { recursive: true });
  }

  const assPath = path.join(outDir, `${jobId}.ass`);

  let content = "";
  content += `[Script Info]\n`;
  content += `ScriptType: v4.00+\n`;
  content += `PlayResX: ${Math.round(width)}\n`;
  content += `PlayResY: ${Math.round(height)}\n`;
  content += `WrapStyle: 2\n`;
  content += `ScaledBorderAndShadow: yes\n`;
  content += `\n`;
  content += `[V4+ Styles]\n`;
  content +=
    `Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n`;

  captions.forEach((c, i) => {
    const name = `S${i}`;
    const textOpacity = typeof c.opacity === "number" ? c.opacity : 1;
    const bgOpacity =
      typeof c.backgroundOpacity === "number"
        ? c.backgroundOpacity
        : Math.min(textOpacity, 0.85);

    const primary = hexToAssColor(c.color || "#FFFFFF", textOpacity);

    const outlineSrc = c.outlineColor || c.backgroundColor || c.borderColor || "#000000";
    const shadowSrc = c.shadowColor || outlineSrc;
    const outlineOpacity = typeof c.outlineOpacity === "number" ? c.outlineOpacity : bgOpacity;
    const shadowOpacity = typeof c.shadowOpacity === "number"
      ? c.shadowOpacity
      : Math.min(bgOpacity, 0.85);

    const outline = hexToAssColor(outlineSrc, outlineOpacity);
    const back = hexToAssColor(shadowSrc, shadowOpacity);

    const font = c.fontFamily || "Arial";
    const size = Number(c.fontSize || 24);
    const align = alignmentToAss(c.alignment || "center", Number(c.position?.y ?? 85));
    const outlineW = Math.max(0, Number(c.borderWidth ?? 2));
    const shadowW = Math.max(0, Number(c.shadow ?? 0));
    const borderStyle = Number(c.assBorderStyle ?? 3);

    content +=
      `Style: ${name},${font},${size},${primary},${primary},${outline},${back},0,0,0,0,100,100,0,0,${borderStyle},${outlineW},${shadowW},${align},10,10,10,1\n`;
  });

  content += `\n`;
  content += `[Events]\n`;
  content += `Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;

  captions.forEach((c, i) => {
    const start = assTime(Number(c.startTime || 0));
    const end = assTime(Number(c.endTime || 0));
    const style = `S${i}`;

    const xPercent = Math.max(0, Math.min(100, Number(c.position?.x ?? 50)));
    const yPercent = Math.max(0, Math.min(100, Number(c.position?.y ?? 85)));
    const x = Math.round((xPercent / 100) * width);
    const y = Math.round((yPercent / 100) * height);

    const text = escapeAssText(wrapCaptionLines(c.text, 34, Number(c.maxLines || 0)));
    content += `Dialogue: 0,${start},${end},${style},,0,0,0,,{\\pos(${x},${y})}${text}\n`;
  });

  await writeFile(assPath, content, "utf-8");
  return assPath;
}

function pad(num: number, size: number = 2): string {
  return num.toString().padStart(size, "0");
}

worker.on("completed", (job: any) => {
  console.log(`Job ${job.id} completed`);
});

worker.on("failed", (job: any, err: any) => {
  console.error(`Job ${job?.id} failed:`, err);
});

console.log("Video worker started");
