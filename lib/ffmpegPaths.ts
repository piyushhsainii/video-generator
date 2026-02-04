import { existsSync } from "fs";
import { spawnSync } from "child_process";

function fromEnv(name: "FFMPEG_PATH" | "FFPROBE_PATH") {
  const p = process.env[name];
  if (!p) return null;
  const trimmed = p.trim().replace(/^"|"$/g, "").replace(/^'|'$/g, "");
  return trimmed.length ? trimmed : null;
}

function fromWhere(cmd: string) {
  if (process.platform !== "win32") return null;
  const res = spawnSync("where", [cmd], { encoding: "utf8" });
  if (res.status !== 0 || !res.stdout) return null;
  const first = res.stdout
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)[0];
  if (first && existsSync(first)) return first;
  return null;
}

function fromCommonLocations(file: "ffmpeg.exe" | "ffprobe.exe") {
  if (process.platform !== "win32") return null;
  const candidates = [
    `C:\\ffmpeg\\bin\\${file}`,
    `C:\\Program Files\\ffmpeg\\bin\\${file}`,
    `C:\\Program Files (x86)\\ffmpeg\\bin\\${file}`,
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

export function resolveFfmpegPath() {
  return fromEnv("FFMPEG_PATH") || fromWhere("ffmpeg") || fromCommonLocations("ffmpeg.exe");
}

export function resolveFfprobePath() {
  return (
    fromEnv("FFPROBE_PATH") ||
    fromWhere("ffprobe") ||
    fromCommonLocations("ffprobe.exe")
  );
}
