import { readFileSync, existsSync } from "fs";
import path from "path";

export function loadEnvLocal() {
  const candidates = [".env.local", ".env"];
  const raws: string[] = [];
  for (const name of candidates) {
    const filePath = path.join(process.cwd(), name);
    if (existsSync(filePath)) {
      raws.push(readFileSync(filePath, "utf8"));
    }
  }
  if (raws.length === 0) {
    return;
  }

  const raw = raws.join("\n");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;

    const key = trimmed.slice(0, idx).trim();
    let val = trimmed.slice(idx + 1).trim();
    if (!key) continue;
    if (process.env[key] != null) continue;

    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }

    process.env[key] = val;
  }
}
