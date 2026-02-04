"use client";

import { useMemo, useState } from "react";
import type { VideoFile, Caption, ExportSettings } from "@/lib/types";
import { Download, Loader2, CheckCircle, XCircle } from "lucide-react";

type ExportPanelProps = {
  videos: VideoFile[];
  captions: Caption[];
  settings: ExportSettings;
  onSettingsChange: (settings: ExportSettings) => void;
  onExport: (settings: ExportSettings) => Promise<{ jobId: string }>;
};

export default function ExportPanel({
  videos,
  captions,
  settings,
  onSettingsChange,
  onExport,
}: ExportPanelProps) {
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "processing" | "completed" | "failed">(
    "idle"
  );
  const [error, setError] = useState<string | null>(null);

  const totalDuration = useMemo(
    () => videos.reduce((sum, v) => sum + (Number.isFinite(v.duration) ? v.duration : 0), 0),
    [videos]
  );

  const durationMode = settings.durationMode ?? "auto";
  const durationSeconds = settings.durationSeconds ?? 10;

  const handleExport = async () => {
    if (videos.length === 0) {
      setStatus("failed");
      setError("Please add at least one video or image template.");
      return;
    }

    setProcessing(true);
    setStatus("processing");
    setProgress(0);
    setError(null);

    try {
      const { jobId: nextJobId } = await onExport(settings);
      setJobId(nextJobId);

      const pollInterval = setInterval(async () => {
        const statusResponse = await fetch(`/api/export/status?jobId=${nextJobId}`);
        const statusData = (await statusResponse.json()) as {
          state: "queued" | "processing" | "completed" | "failed";
          progress: number;
          error?: string | null;
        };

        setProgress(statusData.progress || 0);

        if (statusData.state === "completed") {
          clearInterval(pollInterval);
          setStatus("completed");
          setProcessing(false);
        } else if (statusData.state === "failed") {
          clearInterval(pollInterval);
          setStatus("failed");
          setError(statusData.error || "Processing failed");
          setProcessing(false);
        }
      }, 1000);
    } catch (err) {
      setStatus("failed");
      setError(err instanceof Error ? err.message : "Export failed");
      setProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!jobId) {
      return;
    }
    window.open(`/api/export/download?jobId=${jobId}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-6 shadow-sm">
      <h2 className="mb-4 text-lg font-semibold tracking-tight text-[color:var(--foreground)]">
        Export
      </h2>

      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-4">
        <div>
          <label className="mb-2 block text-sm text-[color:var(--muted)]">Quality</label>
          <select
            value={settings.quality}
            onChange={(e) =>
              onSettingsChange({
                ...settings,
                quality: e.target.value as ExportSettings["quality"],
              })
            }
            className="w-full rounded-lg border border-[color:var(--border)] bg-white/70 px-4 py-2 text-[color:var(--foreground)] outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
            disabled={processing}
          >
            <option value="high" className="bg-[color:var(--surface)]">High (CRF 18)</option>
            <option value="medium" className="bg-[color:var(--surface)]">Medium (CRF 23)</option>
            <option value="low" className="bg-[color:var(--surface)]">Low (CRF 28)</option>
          </select>
        </div>

        <div>
          <label className="mb-2 block text-sm text-[color:var(--muted)]">Format</label>
          <select
            value={settings.format}
            onChange={(e) =>
              onSettingsChange({
                ...settings,
                format: e.target.value as ExportSettings["format"],
              })
            }
            className="w-full rounded-lg border border-[color:var(--border)] bg-white/70 px-4 py-2 text-[color:var(--foreground)] outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
            disabled={processing}
          >
            <option value="mp4" className="bg-[color:var(--surface)]">MP4</option>
            <option value="mov" className="bg-[color:var(--surface)]">MOV</option>
          </select>
        </div>

        <div>
          <label className="mb-2 block text-sm text-[color:var(--muted)]">Resolution</label>
          <select
            value={settings.resolution}
            onChange={(e) =>
              onSettingsChange({
                ...settings,
                resolution: e.target.value as ExportSettings["resolution"],
              })
            }
            className="w-full rounded-lg border border-[color:var(--border)] bg-white/70 px-4 py-2 text-[color:var(--foreground)] outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
            disabled={processing}
          >
            <option value="original" className="bg-[color:var(--surface)]">Original</option>
            <option value="1080p" className="bg-[color:var(--surface)]">1080p</option>
            <option value="720p" className="bg-[color:var(--surface)]">720p</option>
            <option value="480p" className="bg-[color:var(--surface)]">480p</option>
          </select>
        </div>

        <div>
          <label className="mb-2 block text-sm text-[color:var(--muted)]">Duration</label>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={durationMode}
              onChange={(e) =>
                onSettingsChange({
                  ...settings,
                  durationMode: e.target.value as ExportSettings["durationMode"],
                })
              }
              className="w-full rounded-lg border border-[color:var(--border)] bg-white/70 px-3 py-2 text-[color:var(--foreground)] outline-none focus:ring-2 focus:ring-[color:var(--accent)]"
              disabled={processing}
            >
              <option value="auto" className="bg-[color:var(--surface)]">
                Auto
              </option>
              <option value="custom" className="bg-[color:var(--surface)]">
                Custom
              </option>
            </select>
            <input
              type="number"
              min={1}
              max={50}
              value={durationSeconds}
              onChange={(e) =>
                onSettingsChange({
                  ...settings,
                  durationSeconds: Number(e.target.value),
                })
              }
              className="w-full rounded-lg border border-[color:var(--border)] bg-white/70 px-3 py-2 text-[color:var(--foreground)] outline-none focus:ring-2 focus:ring-[color:var(--accent)] disabled:opacity-60"
              disabled={processing || durationMode !== "custom"}
            />
          </div>
          <p className="mt-1 text-xs text-[color:var(--muted)]">Seconds (max 50)</p>
        </div>
      </div>

      {processing ? (
        <div className="mb-6">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-[color:var(--muted)]">Processing…</span>
            <span className="text-sm text-[color:var(--muted)]">{progress.toFixed(0)}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full border border-[color:var(--border)] bg-white/60">
            <div
              className="h-full bg-[color:var(--accent)] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        </div>
      ) : null}

      {status === "completed" ? (
        <div className="mb-6 flex items-center gap-3 rounded-lg border border-[color:var(--accent-2)]/40 bg-[color:var(--accent-2)]/10 p-4">
          <CheckCircle className="h-5 w-5 text-[color:var(--accent-2)]" />
          <span className="text-[color:var(--accent-2)]">Ready to download</span>
        </div>
      ) : null}

      {status === "failed" ? (
        <div className="mb-6 flex items-center gap-3 rounded-lg border border-red-500/40 bg-red-500/10 p-4">
          <XCircle className="h-5 w-5 text-red-400" />
          <span className="text-red-300">{error || "Processing failed"}</span>
        </div>
      ) : null}

      <div className="flex gap-3">
        <button
          onClick={handleExport}
          disabled={processing || videos.length === 0}
          className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[color:var(--accent)] px-6 py-3 font-medium text-white transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:bg-gray-700"
        >
          {processing ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <Download className="h-5 w-5" />
              Export Video
            </>
          )}
        </button>

        {status === "completed" ? (
          <button
            onClick={handleDownload}
            className="flex items-center gap-2 rounded-lg bg-[color:var(--accent-2)] px-6 py-3 font-medium text-black transition-colors hover:brightness-110"
          >
            <Download className="h-5 w-5" />
            Download
          </button>
        ) : null}
      </div>

      <div className="mt-4 text-sm text-[color:var(--muted)]">
        <p>
          • {videos.length} video(s) selected
        </p>
        <p>
          • {captions.length} caption(s) added
        </p>
        <p>
          • Total duration: {Math.floor(totalDuration / 60)}m {Math.floor(totalDuration % 60)}s
        </p>
      </div>
    </div>
  );
}
