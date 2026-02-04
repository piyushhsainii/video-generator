export const runtime = "nodejs";

import { promises as fs } from "fs";
import path from "path";
import { addVideoJob } from "../../../lib/queue";

type ExportMeta = {
  mode: "voiceover" | "text";
  script: string;
  captionStyle: string;
  captionPosition: string;
  captionX?: number;
  captionY?: number;
  captionAlignment?: "left" | "center" | "right";
  captionMaxLines?: number;
  captionSize: number;
  captionColor: string;
  captionBgColor: string;
  captionBgOpacity: number;
  captionFont: string;
  vignetteEnabled: boolean;
  vignetteIntensity: number;
  trimStart: number;
  manualCaptions: Array<{ text: string; start: number; end: number }>;
  musicVolume: number;
  musicStart?: number;
  voiceoverVolume?: number;
  loopMusic?: boolean;
  templateKind: "image" | "video" | "gradient";
  exportSettings?: {
    quality: "high" | "medium" | "low";
    format: "mp4" | "mov";
    resolution: "original" | "1080p" | "720p" | "480p";
    durationMode?: "auto" | "custom";
    durationSeconds?: number;
  };
};

const chunkScript = (input: string) => {
  const cleaned = input.replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return [];
  }
  const phrases = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks: string[] = [];
  phrases.forEach((phrase) => {
    const words = phrase.split(" ");
    let current: string[] = [];
    words.forEach((word) => {
      current.push(word);
      if (current.length >= 6) {
        chunks.push(current.join(" "));
        current = [];
      }
    });
    if (current.length) {
      chunks.push(current.join(" "));
    }
  });
  return chunks.length ? chunks : [cleaned];
};

const probeDuration = async (filePath: string) => {
  let output = "";
  await new Promise<void>((resolve, reject) => {
    const proc = spawn("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ]);
    proc.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    proc.on("error", reject);
    proc.on("close", (code: number) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error("ffprobe failed"));
      }
    });
  });
  return Number.parseFloat(output.trim()) || 0;
};

const captionStyleDecor = (style: string) => {
  if (style === "Vibrant Shadow") {
    return {
      outlineColor: "#0b6b63",
      shadowColor: "#c58b2c",
      outlineOpacity: 0.95,
      shadowOpacity: 0.85,
      borderWidth: 3,
      shadow: 6,
      assBorderStyle: 1,
    };
  }

  if (style === "Neon Pop") {
    return {
      outlineColor: "#00e5ff",
      shadowColor: "#ff2bd6",
      outlineOpacity: 0.95,
      shadowOpacity: 0.85,
      borderWidth: 3,
      shadow: 6,
      assBorderStyle: 1,
    };
  }

  return {
    outlineColor: undefined as string | undefined,
    shadowColor: undefined as string | undefined,
    outlineOpacity: undefined as number | undefined,
    shadowOpacity: undefined as number | undefined,
    borderWidth: undefined as number | undefined,
    shadow: undefined as number | undefined,
    assBorderStyle: undefined as number | undefined,
  };
};

export async function POST(request: Request) {
  const formData = await request.formData();
  const metaRaw = formData.get("meta");
  const templateFile = formData.get("template") as File | null;
  const musicFile = formData.get("music") as File | null;
  const voiceFile = formData.get("voiceover") as File | null;

  if (!metaRaw || typeof metaRaw !== "string" || !templateFile) {
    return new Response("Invalid request", { status: 400 });
  }

  const meta = JSON.parse(metaRaw) as ExportMeta;
  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  await fs.mkdir(uploadsDir, { recursive: true });

  const templateId = crypto.randomUUID();
  const templateExt = path.extname(templateFile.name) || ".mp4";
  const templatePath = path.join(uploadsDir, `${templateId}${templateExt}`);
  await fs.writeFile(templatePath, Buffer.from(await templateFile.arrayBuffer()));

  const musicId = musicFile ? crypto.randomUUID() : null;
  const musicPath = musicFile && musicId
    ? path.join(uploadsDir, `${musicId}${path.extname(musicFile.name) || ".mp3"}`)
    : null;
  if (musicFile && musicPath) {
    await fs.writeFile(musicPath, Buffer.from(await musicFile.arrayBuffer()));
  }

  const voiceId = voiceFile ? crypto.randomUUID() : null;
  const voicePath = voiceFile && voiceId
    ? path.join(uploadsDir, `${voiceId}${path.extname(voiceFile.name) || ".mp3"}`)
    : null;
  if (voiceFile && voicePath) {
    await fs.writeFile(voicePath, Buffer.from(await voiceFile.arrayBuffer()));
  }

  const voiceDuration = voicePath ? await probeDuration(voicePath) : 0;
  const templateDuration =
    meta.templateKind === "video" ? await probeDuration(templatePath) : 0;
  const manualDuration = meta.manualCaptions.reduce(
    (max, caption) => Math.max(max, caption.end),
    0
  );

  const requestedDuration =
    meta.exportSettings?.durationMode === "custom"
      ? Number(meta.exportSettings.durationSeconds || 0)
      : 0;

  const baseDuration =
    meta.mode === "voiceover"
      ? voiceDuration
      : meta.templateKind === "video"
        ? Math.max(0, templateDuration - Math.max(0, meta.trimStart || 0))
        : manualDuration;

  const outputDuration = Math.min(
    50,
    Math.max(1, requestedDuration > 0 ? requestedDuration : baseDuration || 10, manualDuration || 0)
  );

  const placement = {
    x: Number.isFinite(meta.captionX) ? Number(meta.captionX) : 50,
    y: Number.isFinite(meta.captionY)
      ? Number(meta.captionY)
      : meta.captionPosition === "Top"
        ? 15
        : meta.captionPosition === "Center"
          ? 50
          : 85,
  };

  const decor = captionStyleDecor(meta.captionStyle);
  const alignment = meta.captionAlignment ?? "center";
  const maxLines = Number(meta.captionMaxLines || 0);
  const fontFamily = meta.captionFont || "Manrope";

  const captions = meta.mode === "text"
    ? meta.manualCaptions.map((caption) => ({
        text: caption.text,
        startTime: caption.start,
        endTime: caption.end,
        color: meta.captionColor,
        backgroundColor: meta.captionBgColor,
        opacity: 1,
        backgroundOpacity: meta.captionBgOpacity / 100,
        fontFamily,
        fontSize: meta.captionSize,
        alignment,
        maxLines,
        outlineColor: decor.outlineColor,
        shadowColor: decor.shadowColor,
        outlineOpacity: decor.outlineOpacity,
        shadowOpacity: decor.shadowOpacity,
        borderWidth: decor.borderWidth,
        shadow: decor.shadow,
        assBorderStyle: decor.assBorderStyle,
        position: {
          x: placement.x,
          y: placement.y,
        },
      }))
    : (() => {
        const chunks = chunkScript(meta.script);
        if (!chunks.length) {
          return [];
        }
        const chunkDuration = outputDuration / chunks.length;
        return chunks.map((text, index) => ({
          text,
          startTime: index * chunkDuration,
          endTime: (index + 1) * chunkDuration,
          color: meta.captionColor,
          backgroundColor: meta.captionBgColor,
          opacity: 1,
          backgroundOpacity: meta.captionBgOpacity / 100,
          fontFamily,
          fontSize: meta.captionSize,
          alignment,
          maxLines,
          outlineColor: decor.outlineColor,
          shadowColor: decor.shadowColor,
          outlineOpacity: decor.outlineOpacity,
          shadowOpacity: decor.shadowOpacity,
          borderWidth: decor.borderWidth,
          shadow: decor.shadow,
          assBorderStyle: decor.assBorderStyle,
          position: {
            x: placement.x,
            y: placement.y,
          },
        }));
      })();

  const jobId = crypto.randomUUID();
  await addVideoJob(jobId, {
    videoIds: [templateId],
    voiceId,
    musicId,
    captions,
    settings: {
      format: meta.exportSettings?.format ?? "mp4",
      resolution: meta.exportSettings?.resolution ?? "original",
      quality: meta.exportSettings?.quality ?? "high",
      musicVolume: meta.musicVolume,
      musicStart: Number(meta.musicStart || 0),
      voiceoverVolume: Number(meta.voiceoverVolume ?? 100),
      loopMusic: Boolean(meta.loopMusic),
      duration: outputDuration,
      trimStart: meta.trimStart,
      vignetteEnabled: meta.vignetteEnabled,
      vignetteIntensity: meta.vignetteIntensity,
      templateKind: meta.templateKind === "image" ? "image" : "video",
      // used by worker to find the actual file
      templateExt,
    },
  });

  return Response.json({ jobId });
}
import { spawn } from "child_process";
