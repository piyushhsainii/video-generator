"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ExportPanel from "./components/ExportPanel";
import type { ExportSettings, VideoFile, Caption } from "@/lib/types";
import { Github, Pause, Play, RotateCcw } from "lucide-react";

type Template = {
  id: string;
  name: string;
  category: string;
  tags: string[];
  preview: string;
  kind: "gradient" | "image" | "video";
  source?: string;
  file?: File;
};

type AudioTrack = {
  id: string;
  name: string;
  mood: string;
  bpm: number;
  duration: string;
  durationSeconds?: number;
  source?: string;
  file?: File;
};

type ManualCaption = {
  id: string;
  text: string;
  start: number;
  end: number;
};

const initialTemplates: Template[] = [];
const initialTracks: AudioTrack[] = [];

const captionStyles = ["Cinematic", "Minimal", "Bold Mono", "Vibrant Shadow", "Neon Pop"];
const captionPositions = ["Top", "Center", "Bottom", "Custom"];
const captionFonts = [
  { label: "Manrope", value: "Manrope" },
  { label: "Space Grotesk", value: "Space Grotesk" },
  { label: "Sora", value: "Sora" },
  { label: "Oswald", value: "Oswald" },
  { label: "Bebas Neue", value: "Bebas Neue" },
  { label: "DM Serif Display", value: "DM Serif Display" },
  { label: "JetBrains Mono", value: "JetBrains Mono" },
];
const captionAnimations = [
  { label: "None", value: "" },
  { label: "Blur Fade", value: "caption-anim-blur" },
  { label: "Soft Fade", value: "caption-anim-fade" },
];
const voiceProviders = [
  { label: "OpenAI", value: "openai" },
  { label: "ElevenLabs", value: "elevenlabs" },
];
const openAiVoices = ["alloy", "aria", "sage", "verse", "ember", "nova", "ocean"];
const elevenLabsVoices = [
  { label: "Deep voice story narrator", value: "N2lVS1w4EtoT3dr4eOWO" },
  { label: "Social media influencer", value: "JBFqnCBsd6RMkjVDRZzb" },
  { label: "Calm and warm voice", value: "pqHfZKP75CvOlQylNhV4" },
];
const videoModes = [
  { label: "Voiceover", value: "voiceover" },
  { label: "Text Only", value: "text" },
];
const scriptTags = [
  "Neuroscience",
  "Deep philosophy",
  "Absurd facts",
  "Heartbroken",
  "I miss her",
  "Existential crisis",
  "Dystopian sad thoughts",
  "Motivational",
  "Uplifting",
  "Get rich",
  "Grind hard lifestyle",
];
const maxCharacters = 720;

const formatDuration = (seconds: number) => {
  if (Number.isNaN(seconds) || seconds <= 0) {
    return "0:00";
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
};

const hexToRgba = (hex: string, alpha: number) => {
  const cleaned = hex.replace("#", "");
  const normalized = cleaned.length === 3
    ? cleaned
      .split("")
      .map((char) => char + char)
      .join("")
    : cleaned;
  const int = Number.parseInt(normalized, 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const wrapCaptionLines = (
  text: string,
  maxCharsPerLine: number = 34,
  maxLines: number = 0
) => {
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
        // If caller caps lines, keep adding without truncation to last line.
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

export default function Home() {
  const adminView = false;
  const [templates, setTemplates] = useState(initialTemplates);
  const [tracks, setTracks] = useState(initialTracks);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [script, setScript] = useState(
    "She kept the letter folded in her coat, reading it every winter like a promise that time still owed her."
  );
  const [captionStyle, setCaptionStyle] = useState(captionStyles[0]);
  const [captionPosition, setCaptionPosition] = useState(captionPositions[1]);
  const [captionAlignment, setCaptionAlignment] = useState<"left" | "center" | "right">("center");
  const [captionX, setCaptionX] = useState(50);
  const [captionY, setCaptionY] = useState(50);
  const [captionMaxLines, setCaptionMaxLines] = useState(0);
  const [captionSize, setCaptionSize] = useState(26);
  const [captionColor, setCaptionColor] = useState("#ffffff");
  const [captionBgColor, setCaptionBgColor] = useState("#000000");
  const [captionBgOpacity, setCaptionBgOpacity] = useState(55);
  const [captionFont, setCaptionFont] = useState(captionFonts[0].value);
  const [captionAnimation, setCaptionAnimation] = useState(captionAnimations[1].value);
  const [voiceProvider, setVoiceProvider] = useState(voiceProviders[0].value);
  const [voiceOption, setVoiceOption] = useState(openAiVoices[0]);
  const [vignetteEnabled, setVignetteEnabled] = useState(true);
  const [vignetteIntensity, setVignetteIntensity] = useState(35);
  const [selectedTag, setSelectedTag] = useState(scriptTags[0]);
  const [scriptStatus, setScriptStatus] = useState<"idle" | "loading" | "error">("idle");
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [voiceSampleStatus, setVoiceSampleStatus] = useState<"idle" | "loading" | "ready" | "error">(
    "idle"
  );
  const [voiceSampleUrl, setVoiceSampleUrl] = useState<string | null>(null);
  const [videoTrimStart, setVideoTrimStart] = useState(0);
  const [videoMode, setVideoMode] = useState(videoModes[0].value);
  const [voiceoverBlob, setVoiceoverBlob] = useState<Blob | null>(null);
  const [exportSettings, setExportSettings] = useState<ExportSettings>({
    quality: "high",
    format: "mp4",
    resolution: "original",
    durationMode: "auto",
    durationSeconds: 15,
  });
  const [manualCaptions, setManualCaptions] = useState<ManualCaption[]>([
    {
      id: crypto.randomUUID(),
      text: "Add your first caption",
      start: 0,
      end: 3,
    },
  ]);
  const [trackId, setTrackId] = useState<string | null>(null);
  const [musicVolume, setMusicVolume] = useState(35);
  const [musicStart, setMusicStart] = useState(0);
  const [musicDurationSeconds, setMusicDurationSeconds] = useState(0);
  const [voiceoverVolume, setVoiceoverVolume] = useState(100);
  const [autoMode, setAutoMode] = useState(false);
  const [voiceoverUrl, setVoiceoverUrl] = useState<string | null>(null);
  const [voiceoverStatus, setVoiceoverStatus] = useState<"idle" | "loading" | "ready" | "error">(
    "idle"
  );
  const [voiceoverError, setVoiceoverError] = useState<string | null>(null);
  const [voiceDuration, setVoiceDuration] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [captionIndex, setCaptionIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewBoxRef = useRef<HTMLDivElement | null>(null);

  const captionDragPointerRef = useRef<number | null>(null);

  const rafRef = useRef<number | null>(null);
  const playStartRef = useRef<number>(0);

  const [previewScale, setPreviewScale] = useState(0.35);

  const selectedTemplate = useMemo(
    () => templates.find((template) => template.id === templateId) ?? null,
    [templateId, templates]
  );

  const selectedTrack = useMemo(
    () => tracks.find((track) => track.id === trackId) ?? null,
    [trackId, tracks]
  );

  const captionChunks = useMemo(() => chunkScript(script), [script]);
  const manualCaptionDuration = useMemo(
    () =>
      manualCaptions.reduce((max, caption) => Math.max(max, caption.end), 0),
    [manualCaptions]
  );
  const activeManualCaption = useMemo(() => {
    const index = manualCaptions.findIndex(
      (caption) => currentTime >= caption.start && currentTime <= caption.end
    );
    return {
      index,
      caption: index >= 0 ? manualCaptions[index] : null,
    };
  }, [currentTime, manualCaptions]);

  const charsRemaining = maxCharacters - script.length;
  const charPercent = Math.min(100, (script.length / maxCharacters) * 100);

  useEffect(() => {
    setCaptionIndex(0);
  }, [voiceoverUrl, script]);

  useEffect(() => {
    if (videoMode === "text") {
      setCaptionIndex(0);
    }
  }, [videoMode]);

  useEffect(() => {
    pauseAll();
    setCurrentTime(0);
  }, [templateId, trackId, voiceoverUrl]);

  useEffect(() => {
    if (!selectedTemplate || selectedTemplate.kind !== "video") {
      setVideoDuration(0);
    }
  }, [selectedTemplate]);

  useEffect(() => {
    setVideoTrimStart(0);
  }, [templateId]);

  useEffect(() => {
    if (bgAudioRef.current) {
      bgAudioRef.current.volume = musicVolume / 100;
    }
  }, [musicVolume, trackId]);

  useEffect(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.volume = voiceoverVolume / 100;
    }
  }, [voiceoverVolume, voiceoverUrl]);

  useEffect(() => {
    if (!previewBoxRef.current) {
      return;
    }
    const element = previewBoxRef.current;
    const update = () => {
      const width = element.getBoundingClientRect().width;
      if (width > 0) {
        setPreviewScale(width / 1080);
      }
    };
    update();

    const ro = new ResizeObserver(() => update());
    ro.observe(element);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setMusicStart(0);
  }, [trackId]);

  const handleTemplateUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isVideo && !isImage) {
      event.target.value = "";
      return;
    }
    const source = URL.createObjectURL(file);
    const name = file.name.replace(/\.[^/.]+$/, "");
    const newTemplate: Template = {
      id: crypto.randomUUID(),
      name,
      category: "Custom",
      tags: ["uploaded"],
      preview: source,
      kind: isVideo ? "video" : "image",
      source,
      file,
    };
    setTemplates((current) => [newTemplate, ...current]);
    setTemplateId(newTemplate.id);
    event.target.value = "";
  };

  const handleAudioUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      event.target.value = "";
      return;
    }
    const nameLower = file.name.toLowerCase();
    const isAudioMime = file.type.startsWith("audio/");
    const isWebmAudio = file.type === "video/webm" || file.type === "audio/webm";
    const isAudioExt =
      nameLower.endsWith(".mp3") ||
      nameLower.endsWith(".wav") ||
      nameLower.endsWith(".m4a") ||
      nameLower.endsWith(".ogg") ||
      nameLower.endsWith(".webm");

    if (!isAudioMime && !isWebmAudio && !isAudioExt) {
      event.target.value = "";
      return;
    }
    const source = URL.createObjectURL(file);
    const name = file.name.replace(/\.[^/.]+$/, "");
    const audio = new Audio(source);
    audio.onloadedmetadata = () => {
      const newTrack: AudioTrack = {
        id: crypto.randomUUID(),
        name,
        mood: "Custom",
        bpm: 0,
        duration: formatDuration(audio.duration),
        durationSeconds: audio.duration,
        source,
        file,
      };
      setTracks((current) => [newTrack, ...current]);
      setTrackId(newTrack.id);
      setMusicStart(0);
    };
    audio.onerror = () => {
      const newTrack: AudioTrack = {
        id: crypto.randomUUID(),
        name,
        mood: "Custom",
        bpm: 0,
        duration: "0:00",
        durationSeconds: undefined,
        source,
        file,
      };
      setTracks((current) => [newTrack, ...current]);
      setTrackId(newTrack.id);
      setMusicStart(0);
    };
    event.target.value = "";
  };

  const handleAutoMode = () => {
    setAutoMode((current) => {
      const next = !current;
      if (next) {
        if (templates[0]) {
          setTemplateId(templates[0].id);
        }
        setCaptionStyle("Minimal");
        setCaptionPosition("Bottom");
        if (tracks[0]) {
          setTrackId(tracks[0].id);
        }
        setMusicVolume(30);
      }
      return next;
    });
  };

  const handleGenerateVoiceover = async () => {
    if (videoMode === "text") {
      return;
    }
    const text = script.trim();
    if (!text) {
      return;
    }
    setVoiceoverStatus("loading");
    setVoiceoverError(null);
    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text, voice: voiceOption, provider: voiceProvider }),
      });
      if (!response.ok) {
        throw new Error("Voiceover request failed");
      }
      const buffer = await response.arrayBuffer();
      const blob = new Blob([buffer], { type: "audio/mpeg" });
      const url = URL.createObjectURL(blob);
      setVoiceoverUrl(url);
      setVoiceoverBlob(blob);
      setVoiceoverStatus("ready");
    } catch {
      setVoiceoverStatus("error");
      setVoiceoverError("Unable to generate voiceover.");
    }
  };

  const handleGenerateScript = async () => {
    setScriptStatus("loading");
    setScriptError(null);
    try {
      const response = await fetch("/api/script", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ tag: selectedTag }),
      });
      if (!response.ok) {
        throw new Error("Script generation failed");
      }
      const data = (await response.json()) as { script?: string };
      const nextScript = data.script?.trim();
      if (!nextScript) {
        throw new Error("Script generation failed");
      }
      setScript(nextScript.slice(0, maxCharacters));
      setScriptStatus("idle");
    } catch {
      setScriptStatus("error");
      setScriptError("Unable to generate script. Try again.");
    }
  };

  const handleAddCaption = () => {
    setManualCaptions((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        text: "New caption",
        start: current.length ? current[current.length - 1].end : 0,
        end: current.length ? current[current.length - 1].end + 3 : 3,
      },
    ]);
  };

  const updateManualCaption = (
    id: string,
    updates: Partial<ManualCaption>
  ) => {
    setManualCaptions((current) =>
      current.map((caption) =>
        caption.id === id ? { ...caption, ...updates } : caption
      )
    );
  };

  const removeManualCaption = (id: string) => {
    setManualCaptions((current) => current.filter((caption) => caption.id !== id));
  };

  const handleVoiceSample = async () => {
    setVoiceSampleStatus("loading");
    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: "Here is a quick sample of this voice. Calm, cinematic, and clear.",
          voice: voiceOption,
          provider: voiceProvider,
        }),
      });
      if (!response.ok) {
        throw new Error("Sample failed");
      }
      const buffer = await response.arrayBuffer();
      const blob = new Blob([buffer], { type: "audio/mpeg" });
      const url = URL.createObjectURL(blob);
      setVoiceSampleUrl(url);
      setVoiceSampleStatus("ready");
    } catch {
      setVoiceSampleStatus("error");
    }
  };

  const handleExport = async (settings: ExportSettings) => {
    if (!selectedTemplate?.file) {
      throw new Error("Upload a video or image template first.");
    }
    try {
      const payload = {
        mode: videoMode,
        script,
        captionStyle,
        captionPosition,
        captionX,
        captionY,
        captionAlignment,
        captionMaxLines,
        captionSize,
        captionColor,
        captionBgColor,
        captionBgOpacity,
        captionFont,
        vignetteEnabled,
        vignetteIntensity,
        trimStart: videoTrimStart,
        manualCaptions,
        musicVolume,
        musicStart,
        voiceoverVolume,
        loopMusic: videoMode === "voiceover",
        templateKind: selectedTemplate.kind,
        exportSettings: settings,
      };

      const formData = new FormData();
      formData.append("meta", JSON.stringify(payload));
      formData.append("template", selectedTemplate.file);
      if (selectedTrack?.file) {
        formData.append("music", selectedTrack.file);
      }
      if (videoMode === "voiceover" && voiceoverBlob) {
        formData.append("voiceover", voiceoverBlob, "voiceover.mp3");
      }

      const response = await fetch("/api/export", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Export failed");
      }
      const { jobId } = (await response.json()) as { jobId: string };
      return { jobId };
    } catch {
      throw new Error("Export failed");
    }
  };

  // Download handled by ExportPanel

  const effectiveVideoDuration = Math.max(0, videoDuration - videoTrimStart);
  const effectiveMusicDuration = selectedTrack?.durationSeconds ?? musicDurationSeconds;
  const playbackDuration =
    videoMode === "voiceover"
      ? voiceDuration
      : Math.max(effectiveVideoDuration, manualCaptionDuration);

  const timelineMaxDuration = Math.max(1, playbackDuration, voiceDuration, effectiveMusicDuration);

  const captionAnchorX = captionAlignment === "left" ? 0 : captionAlignment === "right" ? 100 : 50;
  const captionGlowPx = Math.max(1, Math.round(7 * previewScale));
  const captionOutlinePx = Math.max(1, Math.round(2 * previewScale));

  const updateCaptionFromClientPoint = (clientX: number, clientY: number) => {
    const box = previewBoxRef.current;
    if (!box) return;

    const rect = box.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;

    const nextX = Math.min(100, Math.max(0, x));
    const nextY = Math.min(100, Math.max(0, y));

    setCaptionX(nextX);
    setCaptionY(nextY);
    setCaptionPosition("Custom");
  };

  const handleCaptionPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    captionDragPointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateCaptionFromClientPoint(event.clientX, event.clientY);
  };

  const handleCaptionPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (captionDragPointerRef.current !== event.pointerId) return;
    updateCaptionFromClientPoint(event.clientX, event.clientY);
  };

  const handleCaptionPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (captionDragPointerRef.current !== event.pointerId) return;
    captionDragPointerRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
  };

  const syncTo = (time: number) => {
    if (previewVideoRef.current && effectiveVideoDuration > 0) {
      previewVideoRef.current.currentTime =
        videoTrimStart + (time % effectiveVideoDuration);
    }
    if (bgAudioRef.current) {
      const dur = bgAudioRef.current.duration;
      const target = musicStart + time;
      const canLoop = videoMode === "voiceover";
      if (Number.isFinite(dur) && dur > 0) {
        if (canLoop) {
          bgAudioRef.current.currentTime = target % dur;
        } else {
          if (target >= dur) {
            bgAudioRef.current.currentTime = Math.max(0, dur - 0.01);
            bgAudioRef.current.pause();
          } else {
            bgAudioRef.current.currentTime = target;
          }
        }
      } else {
        bgAudioRef.current.currentTime = target;
      }
    }
    if (voiceAudioRef.current) {
      voiceAudioRef.current.currentTime = time;
    }
    setCurrentTime(time);
  };

  const playAll = async () => {
    if (!selectedTemplate) {
      return;
    }
    setIsPlaying(true);
    try {
      // Voiceover mode uses voice audio as the clock.
      if (videoMode === "voiceover") {
        await Promise.allSettled([
          previewVideoRef.current?.play(),
          bgAudioRef.current?.play(),
          voiceoverUrl ? voiceAudioRef.current?.play() : Promise.resolve(),
        ]);
        return;
      }

      // Text-only mode uses an internal clock so music doesn't reset when the video loops.
      playStartRef.current = performance.now() - currentTime * 1000;
      await Promise.allSettled([
        previewVideoRef.current?.play(),
        bgAudioRef.current?.play(),
      ]);

      const tick = () => {
        if (!isPlaying) {
          rafRef.current = null;
          return;
        }
        const elapsed = (performance.now() - playStartRef.current) / 1000;
        setCurrentTime(elapsed);

        if (previewVideoRef.current && effectiveVideoDuration > 0) {
          previewVideoRef.current.currentTime =
            videoTrimStart + (elapsed % effectiveVideoDuration);
        }

        if (bgAudioRef.current) {
          const dur = bgAudioRef.current.duration;
          const target = musicStart + elapsed;
          if (Number.isFinite(dur) && dur > 0) {
            if (target >= dur) {
              bgAudioRef.current.pause();
            } else if (Math.abs(bgAudioRef.current.currentTime - target) > 0.2) {
              bgAudioRef.current.currentTime = target;
            }
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setIsPlaying(false);
    }
  };

  const pauseAll = () => {
    previewVideoRef.current?.pause();
    bgAudioRef.current?.pause();
    voiceAudioRef.current?.pause();
    setIsPlaying(false);

    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const handleRestart = () => {
    syncTo(0);
    playAll();
  };

  const handleSeek = (event: React.ChangeEvent<HTMLInputElement>) => {
    const duration = playbackDuration;
    if (!duration) {
      return;
    }
    const nextTime = Number(event.target.value) * duration;
    syncTo(nextTime);

    if (videoMode === "text") {
      playStartRef.current = performance.now() - nextTime * 1000;
    }
  };

  const handleVoiceTimeUpdate = (event: React.SyntheticEvent<HTMLAudioElement>) => {
    const nextTime = event.currentTarget.currentTime;
    setCurrentTime(nextTime);
    if (videoMode === "voiceover" && voiceDuration > 0 && captionChunks.length > 0) {
      const nextIndex = Math.min(
        captionChunks.length - 1,
        Math.floor((nextTime / voiceDuration) * captionChunks.length)
      );
      if (nextIndex !== captionIndex) {
        setCaptionIndex(nextIndex);
      }
    }
    if (previewVideoRef.current && effectiveVideoDuration > 0) {
      previewVideoRef.current.currentTime =
        videoTrimStart + (nextTime % effectiveVideoDuration);
    }
    if (bgAudioRef.current) {
      const dur = bgAudioRef.current.duration;
      const target = musicStart + nextTime;
      const canLoop = videoMode === "voiceover";
      const nextBg =
        Number.isFinite(dur) && dur > 0
          ? canLoop
            ? target % dur
            : Math.min(target, Math.max(0, dur - 0.01))
          : target;
      if (Math.abs(bgAudioRef.current.currentTime - nextBg) > 0.15) {
        bgAudioRef.current.currentTime = nextBg;
      }
      if (!canLoop && Number.isFinite(dur) && dur > 0 && target >= dur) {
        bgAudioRef.current.pause();
      }
    }
  };

  const handleVideoTimeUpdate = (event: React.SyntheticEvent<HTMLVideoElement>) => {
    if (videoMode === "text") {
      return;
    }
    if (voiceoverUrl || effectiveVideoDuration <= 0) {
      return;
    }
    const nextTime = Math.max(0, event.currentTarget.currentTime - videoTrimStart);
    setCurrentTime(nextTime);
    if (videoMode === "voiceover" && captionChunks.length > 0) {
      const nextIndex = Math.min(
        captionChunks.length - 1,
        Math.floor((nextTime / effectiveVideoDuration) * captionChunks.length)
      );
      if (nextIndex !== captionIndex) {
        setCaptionIndex(nextIndex);
      }
    }
    if (bgAudioRef.current) {
      const dur = bgAudioRef.current.duration;
      const target = musicStart + nextTime;
      const canLoop = videoMode === "voiceover";
      const nextBg =
        Number.isFinite(dur) && dur > 0
          ? canLoop
            ? target % dur
            : Math.min(target, Math.max(0, dur - 0.01))
          : target;
      if (Math.abs(bgAudioRef.current.currentTime - nextBg) > 0.15) {
        bgAudioRef.current.currentTime = nextBg;
      }
      if (!canLoop && Number.isFinite(dur) && dur > 0 && target >= dur) {
        bgAudioRef.current.pause();
      }
    }
  };

  return (
    <div className="min-h-screen bg-[color:var(--background)] text-[color:var(--foreground)]">
      <header className="sticky top-0 z-30 border-b border-[color:var(--border)] bg-white/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-screen-2xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[color:var(--surface)] p-2 shadow-lg shadow-black/20">
              <div className="h-full w-full rounded-xl bg-[color:var(--accent)]"></div>
            </div>
            <div>
              <p className="text-sm uppercase tracking-[0.3em] text-[color:var(--muted)]">
                LumenCut
              </p>
              <p className="text-lg font-semibold">Studio</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm text-[color:var(--muted)]">
            <a
              href={
                process.env.NEXT_PUBLIC_REPO_URL ||
                "https://github.com/your-org/video-generator"
              }
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center rounded-full border border-[color:var(--border)] bg-white px-3 py-2 text-[color:var(--foreground)] transition hover:bg-[color:var(--surface-muted)]"
              title="View on GitHub"
            >
              <Github className="h-4 w-4" />
            </a>
            <button className="rounded-full bg-[color:var(--accent)] px-4 py-2 font-medium text-white">
              New Render
            </button>
          </div>
        </div>
      </header>

      <main
        className={
          adminView
            ? "mx-auto flex w-full max-w-screen-2xl flex-col gap-12 px-6 pb-10 pt-8"
            : "mx-auto flex h-[calc(100vh-88px)] w-full max-w-screen-2xl flex-col gap-6 px-6 pb-4 pt-4"
        }
      >
        {adminView ? (
          <>
            <section className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="space-y-6">
                <p className="text-xs uppercase tracking-[0.4em] text-[color:var(--accent-2)]">
                  Admin Console
                </p>
                <h1 className="text-4xl font-semibold leading-tight tracking-tight md:text-5xl">
                  Curate templates, audio, and metadata in one place.
                </h1>
                <p className="max-w-xl text-base leading-relaxed text-[color:var(--muted)]">
                  Upload visuals and sound packs, tag them by niche and mood, then publish
                  instantly to creators. Everything stays local and ready for rendering.
                </p>
                <div className="flex flex-wrap gap-4">
                  <label className="cursor-pointer rounded-full bg-[color:var(--accent)] px-6 py-3 text-sm font-semibold text-white">
                    Upload Template
                    <input
                      type="file"
                      accept="video/*,image/*"
                      onChange={handleTemplateUpload}
                      className="hidden"
                    />
                  </label>
                  <label className="cursor-pointer rounded-full border border-[color:var(--border)] px-6 py-3 text-sm text-[color:var(--foreground)]">
                    Upload Audio
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
                      onChange={handleAudioUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <div className="grid gap-4">
                {[
                  {
                    label: "Active Templates",
                    value: "18",
                  },
                  {
                    label: "Audio Packs",
                    value: "12",
                  },
                  {
                    label: "Latest Upload",
                    value: "2 hours ago",
                  },
                  {
                    label: "Render Queue",
                    value: "Idle",
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface)] px-5 py-4"
                  >
                    <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                      {stat.label}
                    </p>
                    <p className="text-lg font-semibold">{stat.value}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface)] p-10">
              <div className="flex flex-wrap items-center justify-between gap-6">
                <div>
                  <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                    Admin Panel
                  </p>
                  <h2 className="mt-3 text-2xl font-semibold">Curate the library</h2>
                  <p className="mt-3 max-w-xl text-sm text-[color:var(--muted)]">
                    Upload new templates and audio without leaving the same SPA. Every update is
                    instantly available to creators.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <label className="cursor-pointer rounded-full bg-[color:var(--accent-2)] px-6 py-3 text-sm font-semibold text-black">
                    Upload Template
                    <input
                      type="file"
                      accept="video/*,image/*"
                      onChange={handleTemplateUpload}
                      className="hidden"
                    />
                  </label>
                  <label className="cursor-pointer rounded-full border border-[color:var(--border)] px-6 py-3 text-sm">
                    Upload Audio
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
                      onChange={handleAudioUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="mt-10 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Template Library</h3>
                  <div className="grid gap-3">
                    {templates.map((template) => (
                      <div
                        key={`${template.id}-admin`}
                        className="flex items-center justify-between rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3 text-sm"
                      >
                        <div>
                          <p className="font-medium">{template.name}</p>
                          <p className="text-xs text-[color:var(--muted)]">
                            {template.category} · {template.tags.join(" · ")}
                          </p>
                        </div>
                        <span className="text-xs uppercase tracking-[0.2em] text-[color:var(--accent)]">
                          Active
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Audio Catalog</h3>
                  <div className="space-y-3">
                    {tracks.map((track) => (
                      <div
                        key={`${track.id}-admin`}
                        className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3 text-sm"
                      >
                        <p className="font-medium">{track.name}</p>
                        <p className="text-xs text-[color:var(--muted)]">
                          Mood: {track.mood} · {track.bpm} BPM · {track.duration}
                        </p>
                      </div>
                    ))}
                  </div>
                  <label className="flex cursor-pointer items-center justify-center rounded-2xl border border-dashed border-[color:var(--border)] px-4 py-6 text-center text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                    Drag or click to upload audio
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
                      onChange={handleAudioUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </section>
          </>
        ) : (
          <>
            <section className="flex h-full min-h-0 overflow-hidden">
              <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-6">
                  <div>
                    <p className="text-xs uppercase tracking-[0.4em] text-[color:var(--muted)]">
                      Project Setup
                    </p>
                    <h2 className="text-2xl font-semibold">Live Studio</h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <p className="text-sm text-[color:var(--muted)]">Auto Mode</p>
                    <button
                      className={`h-8 w-14 rounded-full border border-[color:var(--border)] p-1 transition ${autoMode ? "bg-[color:var(--accent)]" : "bg-[color:var(--surface-muted)]"
                        }`}
                      onClick={handleAutoMode}
                    >
                      <span
                        className={`block h-6 w-6 rounded-full bg-[color:var(--foreground)] transition ${autoMode ? "translate-x-6" : "translate-x-0"
                          }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid min-h-0 flex-1 gap-6 lg:grid-cols-[1.15fr_0.85fr]">
                  <div className="min-h-0 space-y-4 overflow-y-auto pr-2">
                    <div className="space-y-2">
                      <label className="text-sm uppercase tracking-[0.3em] text-[color:var(--muted)]">
                        Template Select
                      </label>
                      <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                        {templates.length === 0 ? (
                          <div className="rounded-2xl border border-dashed border-[color:var(--border)] px-4 py-4 text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                            No templates uploaded
                          </div>
                        ) : (
                          templates.map((template) => (
                            <button
                              key={template.id}
                              onClick={() => setTemplateId(template.id)}
                              className={`w-full rounded-2xl border px-4 py-3 text-left transition ${template.id === templateId
                                ? "border-[color:var(--accent)] bg-[color:var(--surface-muted)]"
                                : "border-[color:var(--border)]"
                                }`}
                            >
                              <div className="flex items-center justify-between">
                                <div>
                                  <p className="font-medium">{template.name}</p>
                                  <p className="text-xs text-[color:var(--muted)]">
                                    {template.category}
                                  </p>
                                </div>
                                <span className="text-xs uppercase tracking-[0.2em] text-[color:var(--muted)]">
                                  {template.tags.join(" · ")}
                                </span>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                      <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-dashed border-[color:var(--border)] px-4 py-3 text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                        Upload video or image
                        <input
                          type="file"
                          accept="video/*,image/*"
                          onChange={handleTemplateUpload}
                          className="hidden"
                        />
                      </label>
                      {selectedTemplate?.kind === "video" ? (
                        <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3">
                          <div className="flex items-center justify-between text-xs text-[color:var(--muted)]">
                            <span>Trim start</span>
                            <span>{formatDuration(videoTrimStart)}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(0, Math.floor(videoDuration - 1))}
                            value={videoTrimStart}
                            onChange={(event) => setVideoTrimStart(Number(event.target.value))}
                            className="mt-2 w-full accent-[color:var(--accent-2)]"
                            disabled={videoDuration <= 1}
                          />
                        </div>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm uppercase tracking-[0.3em] text-[color:var(--muted)]">
                        Script
                      </label>
                      <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface)] px-4 py-3">
                        <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                          Video Mode
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {videoModes.map((mode) => (
                            <button
                              key={mode.value}
                              onClick={() => setVideoMode(mode.value)}
                              className={`rounded-full border px-3 py-1.5 text-xs transition ${videoMode === mode.value
                                ? "border-transparent bg-[color:var(--accent)] text-white"
                                : "border-[color:var(--border)]"
                                }`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface)] px-4 py-3">
                        <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                          Script Template
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {scriptTags.map((tag) => (
                            <button
                              key={tag}
                              onClick={() => setSelectedTag(tag)}
                              className={`rounded-full border px-3 py-1.5 text-xs transition ${selectedTag === tag
                                ? "border-transparent bg-[color:var(--accent)] text-white"
                                : "border-[color:var(--border)]"
                                }`}
                            >
                              {tag}
                            </button>
                          ))}
                        </div>
                        <button
                          className={`mt-3 w-full rounded-full px-4 py-2 text-sm font-semibold text-white transition ${scriptStatus === "loading"
                            ? "bg-[color:var(--accent)] opacity-70"
                            : "bg-[color:var(--accent)]"
                            }`}
                          onClick={handleGenerateScript}
                          disabled={scriptStatus === "loading"}
                        >
                          {scriptStatus === "loading"
                            ? "Generating script..."
                            : "Generate Script"}
                        </button>
                        {scriptError ? (
                          <p className="mt-2 text-xs text-[color:var(--accent-2)]">{scriptError}</p>
                        ) : null}
                        <p className="mt-2 text-xs text-[color:var(--muted)]">
                          Target length: 15-35 seconds.
                        </p>
                      </div>
                      <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                        <textarea
                          value={script}
                          onChange={(event) => setScript(event.target.value.slice(0, maxCharacters))}
                          rows={6}
                          className="w-full resize-none bg-transparent text-sm leading-relaxed text-[color:var(--foreground)] outline-none"
                        />
                        <div className="mt-4 flex items-center justify-between text-xs text-[color:var(--muted)]">
                          <span>{charsRemaining} characters remaining</span>
                          <span className="text-[color:var(--accent-2)]">Max 50s voiceover</span>
                        </div>
                        <div className="mt-2 h-1 w-full rounded-full bg-[color:var(--border)]">
                          <div
                            className="h-1 rounded-full bg-[color:var(--accent-2)]"
                            style={{ width: `${charPercent}%` }}
                          />
                        </div>
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        <button className="rounded-full border border-[color:var(--border)] px-4 py-2 text-sm">
                          AI Enhance Script
                        </button>
                        <button
                          className={`rounded-full px-4 py-2 text-sm font-semibold text-white transition ${voiceoverStatus === "loading"
                            ? "bg-[color:var(--accent)] opacity-70"
                            : "bg-[color:var(--accent)]"
                            }`}
                          onClick={handleGenerateVoiceover}
                          disabled={voiceoverStatus === "loading" || videoMode === "text"}
                        >
                          {videoMode === "text"
                            ? "Voiceover Disabled"
                            : voiceoverStatus === "loading"
                              ? "Generating..."
                              : "Generate Voiceover"}
                        </button>
                      </div>
                      {videoMode === "text" ? (
                        <p className="text-xs text-[color:var(--muted)]">
                          Text-only mode: captions are manually timed below.
                        </p>
                      ) : null}
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                          Caption Style
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {captionStyles.map((style) => (
                            <button
                              key={style}
                              onClick={() => setCaptionStyle(style)}
                              className={`rounded-full border px-3 py-2 text-xs transition ${captionStyle === style
                                ? "border-transparent bg-[color:var(--accent)] text-white"
                                : "border-[color:var(--border)]"
                                }`}
                            >
                              {style}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                          Caption Placement
                        </p>
                        <div className="space-y-3">
                          <div className="flex flex-wrap gap-2">
                            {captionPositions.map((position) => (
                              <button
                                key={position}
                                onClick={() => {
                                  setCaptionPosition(position);
                                  if (position === "Top") {
                                    setCaptionX(50);
                                    setCaptionY(15);
                                  } else if (position === "Center") {
                                    setCaptionX(50);
                                    setCaptionY(50);
                                  } else if (position === "Bottom") {
                                    setCaptionX(50);
                                    setCaptionY(85);
                                  }
                                }}
                                className={`rounded-full border px-3 py-2 text-xs transition ${captionPosition === position
                                  ? "border-transparent bg-[color:var(--accent)] text-white"
                                  : "border-[color:var(--border)]"
                                  }`}
                              >
                                {position}
                              </button>
                            ))}
                          </div>

                          <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-4">
                            <div className="flex items-center justify-between text-xs text-[color:var(--muted)]">
                              <span>Alignment</span>
                              <span className="uppercase tracking-[0.2em]">{captionAlignment}</span>
                            </div>
                            <div className="mt-3 grid grid-cols-3 gap-2">
                              {([
                                ["left", "Left"],
                                ["center", "Center"],
                                ["right", "Right"],
                              ] as const).map(([value, label]) => (
                                <button
                                  key={value}
                                  type="button"
                                  onClick={() => setCaptionAlignment(value)}
                                  className={`rounded-xl border px-3 py-2 text-xs transition ${captionAlignment === value
                                    ? "border-transparent bg-[color:var(--accent)] text-white"
                                    : "border-[color:var(--border)] bg-[color:var(--surface)]"
                                    }`}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-4">
                            <div className="flex items-center justify-between text-xs text-[color:var(--muted)]">
                              <span>X</span>
                              <span>{Math.round(captionX)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={captionX}
                              onChange={(event) => {
                                setCaptionX(Number(event.target.value));
                                setCaptionPosition("Custom");
                              }}
                              className="mt-3 w-full accent-[color:var(--accent)]"
                            />
                          </div>

                          <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-4">
                            <div className="flex items-center justify-between text-xs text-[color:var(--muted)]">
                              <span>Y</span>
                              <span>{Math.round(captionY)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={captionY}
                              onChange={(event) => {
                                setCaptionY(Number(event.target.value));
                                setCaptionPosition("Custom");
                              }}
                              className="mt-3 w-full accent-[color:var(--accent-2)]"
                            />
                            <p className="mt-2 text-xs text-[color:var(--muted)]">
                              Drag the caption in the preview to position it.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {videoMode === "text" ? (
                      <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface)] p-5">
                        <div className="flex items-center justify-between">
                          <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                            Manual Captions
                          </p>
                          <button
                            className="rounded-full border border-[color:var(--border)] px-3 py-1 text-xs"
                            onClick={handleAddCaption}
                          >
                            Add Caption
                          </button>
                        </div>
                        <div className="mt-3 space-y-3">
                          {manualCaptions.map((caption) => (
                            <div
                              key={caption.id}
                              className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-3"
                            >
                              <div className="flex items-center justify-between">
                                <p className="text-xs text-[color:var(--muted)]">Caption</p>
                                <button
                                  className="text-xs text-[color:var(--muted)]"
                                  onClick={() => removeManualCaption(caption.id)}
                                >
                                  Remove
                                </button>
                              </div>
                              <input
                                value={caption.text}
                                onChange={(event) =>
                                  updateManualCaption(caption.id, { text: event.target.value })
                                }
                                className="mt-2 w-full rounded-xl border border-[color:var(--border)] bg-transparent px-3 py-2 text-sm text-[color:var(--foreground)]"
                              />
                              <div className="mt-3 grid gap-3 md:grid-cols-2">
                                <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--surface)] px-3 py-2">
                                  <p className="text-xs text-[color:var(--muted)]">Start (s)</p>
                                  <input
                                    type="number"
                                    min={0}
                                    step={0.1}
                                    value={caption.start}
                                    onChange={(event) =>
                                      updateManualCaption(caption.id, {
                                        start: Number(event.target.value),
                                      })
                                    }
                                    className="mt-1 w-full bg-transparent text-sm text-[color:var(--foreground)] outline-none"
                                  />
                                </div>
                                <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--surface)] px-3 py-2">
                                  <p className="text-xs text-[color:var(--muted)]">End (s)</p>
                                  <input
                                    type="number"
                                    min={0}
                                    step={0.1}
                                    value={caption.end}
                                    onChange={(event) =>
                                      updateManualCaption(caption.id, {
                                        end: Number(event.target.value),
                                      })
                                    }
                                    className="mt-1 w-full bg-transparent text-sm text-[color:var(--foreground)] outline-none"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                          Caption Font
                        </p>
                        <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3">
                          <select
                            value={captionFont}
                            onChange={(event) => setCaptionFont(event.target.value)}
                            className="w-full bg-transparent text-sm text-[color:var(--foreground)] outline-none"
                          >
                            {captionFonts.map((font) => (
                              <option
                                key={font.value}
                                value={font.value}
                                className="bg-[color:var(--surface)] text-[color:var(--foreground)]"
                              >
                                {font.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                          Caption Animation
                        </p>
                        <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3">
                          <select
                            value={captionAnimation}
                            onChange={(event) => setCaptionAnimation(event.target.value)}
                            className="w-full bg-transparent text-sm text-[color:var(--foreground)] outline-none"
                          >
                            {captionAnimations.map((animation) => (
                              <option
                                key={animation.value || "none"}
                                value={animation.value}
                                className="bg-[color:var(--surface)] text-[color:var(--foreground)]"
                              >
                                {animation.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                          Caption Size
                        </p>
                        <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3">
                          <div className="flex items-center justify-between text-xs text-[color:var(--muted)]">
                            <span>Size</span>
                            <span>{captionSize}px</span>
                          </div>
                          <input
                            type="range"
                            min={10}
                            max={100}
                            value={captionSize}
                            onChange={(event) => setCaptionSize(Number(event.target.value))}
                            className="mt-2 w-full accent-[color:var(--accent-2)]"
                          />

                          <div className="mt-3 flex items-center justify-between text-xs text-[color:var(--muted)]">
                            <span>Lines</span>
                            <span>
                              {captionMaxLines === 0 ? "Auto" : `${captionMaxLines}`}
                            </span>
                          </div>
                          <select
                            value={captionMaxLines}
                            onChange={(event) => setCaptionMaxLines(Number(event.target.value))}
                            className="mt-2 w-full rounded-xl border border-[color:var(--border)] bg-[color:var(--surface)] px-3 py-2 text-sm text-[color:var(--foreground)]"
                          >
                            <option value={0}>Auto</option>
                            <option value={1}>1 line</option>
                            <option value={2}>2 lines</option>
                            <option value={3}>3 lines</option>
                          </select>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                          Caption Colors
                        </p>
                        <div className="flex items-center justify-between rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3 text-xs text-[color:var(--muted)]">
                          <span>Text</span>
                          <input
                            type="color"
                            value={captionColor}
                            onChange={(event) => setCaptionColor(event.target.value)}
                            className="h-8 w-12 cursor-pointer rounded-lg border border-[color:var(--border)] bg-transparent"
                          />
                        </div>
                        <div className="flex items-center justify-between rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3 text-xs text-[color:var(--muted)]">
                          <span>Background</span>
                          <input
                            type="color"
                            value={captionBgColor}
                            onChange={(event) => setCaptionBgColor(event.target.value)}
                            className="h-8 w-12 cursor-pointer rounded-lg border border-[color:var(--border)] bg-transparent"
                          />
                        </div>
                        <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3">
                          <div className="flex items-center justify-between text-xs text-[color:var(--muted)]">
                            <span>Background Opacity</span>
                            <span>{captionBgOpacity}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={captionBgOpacity}
                            onChange={(event) => setCaptionBgOpacity(Number(event.target.value))}
                            className="mt-2 w-full accent-[color:var(--accent-2)]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                          Voiceover
                        </p>
                        <span className="text-xs uppercase tracking-[0.2em] text-[color:var(--muted)]">
                          {voiceoverStatus === "loading"
                            ? "Generating"
                            : voiceoverStatus === "ready"
                              ? "Ready"
                              : voiceoverStatus === "error"
                                ? "Error"
                                : "Idle"}
                        </span>
                      </div>
                      <div className="mt-3 grid gap-2">
                        <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface)] px-4 py-2">
                          <select
                            value={voiceProvider}
                            onChange={(event) => {
                              const nextProvider = event.target.value;
                              setVoiceProvider(nextProvider);
                              setVoiceOption(
                                nextProvider === "elevenlabs"
                                  ? elevenLabsVoices[0].value
                                  : openAiVoices[0]
                              );
                            }}
                            className="w-full bg-transparent text-sm text-[color:var(--foreground)] outline-none"
                          >
                            {voiceProviders.map((provider) => (
                              <option
                                key={provider.value}
                                value={provider.value}
                                className="bg-[color:var(--surface)] text-[color:var(--foreground)]"
                              >
                                {provider.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface)] px-4 py-2">
                          {voiceProvider === "elevenlabs" ? (
                            <select
                              value={voiceOption}
                              onChange={(event) => setVoiceOption(event.target.value)}
                              className="w-full bg-transparent text-sm text-[color:var(--foreground)] outline-none"
                            >
                              {elevenLabsVoices.map((voice) => (
                                <option
                                  key={voice.value}
                                  value={voice.value}
                                  className="bg-[color:var(--surface)] text-[color:var(--foreground)]"
                                >
                                  {voice.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <select
                              value={voiceOption}
                              onChange={(event) => setVoiceOption(event.target.value)}
                              className="w-full bg-transparent text-sm text-[color:var(--foreground)] outline-none"
                            >
                              {openAiVoices.map((voice) => (
                                <option
                                  key={voice}
                                  value={voice}
                                  className="bg-[color:var(--surface)] text-[color:var(--foreground)]"
                                >
                                  {voice}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                      <button
                        className="mt-3 w-full rounded-full border border-[color:var(--border)] px-4 py-2 text-xs uppercase tracking-[0.2em]"
                        onClick={handleVoiceSample}
                        disabled={voiceSampleStatus === "loading"}
                      >
                        {voiceSampleStatus === "loading" ? "Loading sample..." : "Play Voice Sample"}
                      </button>
                      {voiceSampleStatus === "ready" ? (
                        <audio className="mt-3 w-full" controls src={voiceSampleUrl ?? ""} />
                      ) : null}
                      {voiceoverError ? (
                        <p className="mt-2 text-xs text-[color:var(--accent-2)]">{voiceoverError}</p>
                      ) : null}
                      {voiceoverStatus === "ready" ? (
                        <p className="mt-2 text-xs text-[color:var(--muted)]">
                          Voiceover ready. Captions sync to playback.
                        </p>
                      ) : null}

                      <div className="mt-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface)] px-4 py-4">
                        <div className="flex items-center justify-between text-xs text-[color:var(--muted)]">
                          <span>Voiceover volume</span>
                          <span>{voiceoverVolume}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={voiceoverVolume}
                          onChange={(event) => setVoiceoverVolume(Number(event.target.value))}
                          className="mt-3 w-full accent-[color:var(--accent)]"
                        />
                      </div>

                      <audio
                        ref={voiceAudioRef}
                        className="hidden"
                        src={voiceoverUrl ?? ""}
                        onLoadedMetadata={(event) => {
                          setVoiceDuration(event.currentTarget.duration || 0);
                          if (previewVideoRef.current) {
                            previewVideoRef.current.currentTime = 0;
                          }
                        }}
                        onTimeUpdate={handleVoiceTimeUpdate}
                        onEnded={pauseAll}
                      />
                    </div>

                    <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface)] p-5">
                      <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                        Background Music
                      </p>
                      <div className="mt-3 max-h-40 space-y-2 overflow-y-auto pr-1">
                        {tracks.length === 0 ? (
                          <div className="rounded-2xl border border-dashed border-[color:var(--border)] px-4 py-4 text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                            No audio uploaded
                          </div>
                        ) : (
                          tracks.map((track) => (
                            <button
                              key={track.id}
                              onClick={() => setTrackId(track.id)}
                              className={`w-full rounded-2xl border px-4 py-3 text-left text-sm transition ${track.id === trackId
                                ? "border-[color:var(--accent)] bg-[color:var(--surface-muted)]"
                                : "border-[color:var(--border)]"
                                }`}
                            >
                              <div className="flex items-center justify-between">
                                <div>
                                  <p className="font-medium">{track.name}</p>
                                  <p className="text-xs text-[color:var(--muted)]">
                                    {track.mood} · {track.bpm} BPM · {track.duration}
                                  </p>
                                </div>
                                <span className="text-xs uppercase tracking-[0.2em] text-[color:var(--muted)]">
                                  {track.id === trackId ? "Selected" : ""}
                                </span>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                      <div className="mt-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-4">
                        <div className="flex items-center justify-between text-xs text-[color:var(--muted)]">
                          <span>Volume</span>
                          <span>{musicVolume}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={musicVolume}
                          onChange={(event) => setMusicVolume(Number(event.target.value))}
                          className="mt-3 w-full accent-[color:var(--accent-2)]"
                        />
                      </div>

                      <div className="mt-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-4">
                        <div className="flex items-center justify-between text-xs text-[color:var(--muted)]">
                          <span>Music start</span>
                          <span>{formatDuration(musicStart)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={
                            selectedTrack?.durationSeconds && selectedTrack.durationSeconds > 1
                              ? Math.min(50, Math.floor(selectedTrack.durationSeconds - 1))
                              : 50
                          }
                          value={musicStart}
                          onChange={(event) => setMusicStart(Number(event.target.value))}
                          className="mt-3 w-full accent-[color:var(--accent)]"
                        />
                        <p className="mt-2 text-xs text-[color:var(--muted)]">
                          Offset into the music track before looping.
                        </p>
                      </div>
                      <label className="mt-3 flex cursor-pointer items-center justify-between rounded-2xl border border-dashed border-[color:var(--border)] px-4 py-3 text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                        Upload audio clip
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
                          onChange={handleAudioUpload}
                          className="hidden"
                        />
                      </label>
                      <audio
                        ref={bgAudioRef}
                        className="hidden"
                        src={selectedTrack?.source ?? ""}
                        onLoadedMetadata={(event) => setMusicDurationSeconds(event.currentTarget.duration || 0)}
                        onError={() => setMusicDurationSeconds(0)}
                      />
                    </div>

                    <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-5">
                      <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                        Vignette
                      </p>
                      <div className="mt-3 flex items-center justify-between text-xs text-[color:var(--muted)]">
                        <span>Enabled</span>
                        <button
                          className={`h-7 w-12 rounded-full border border-[color:var(--border)] p-1 transition ${vignetteEnabled ? "bg-[color:var(--accent)]" : "bg-[color:var(--surface)]"
                            }`}
                          onClick={() => setVignetteEnabled((prev) => !prev)}
                        >
                          <span
                            className={`block h-5 w-5 rounded-full bg-[color:var(--foreground)] transition ${vignetteEnabled ? "translate-x-5" : "translate-x-0"
                              }`}
                          />
                        </button>
                      </div>
                      <div className="mt-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface)] px-4 py-3">
                        <div className="flex items-center justify-between text-xs text-[color:var(--muted)]">
                          <span>Intensity</span>
                          <span>{vignetteIntensity}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={80}
                          value={vignetteIntensity}
                          onChange={(event) => setVignetteIntensity(Number(event.target.value))}
                          className="mt-2 w-full accent-[color:var(--accent-2)]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="min-h-0 space-y-4 overflow-y-auto pr-2">
                    <div className="space-y-2">
                      <p className="text-sm uppercase tracking-[0.3em] text-[color:var(--muted)]">
                        Live Preview
                      </p>
                      <div
                        ref={previewBoxRef}
                        className="relative mx-auto w-full max-w-[min(38vh,440px)] overflow-hidden rounded-3xl border border-[color:var(--border)]"
                        style={{ aspectRatio: "9 / 16" }}
                      >
                        {selectedTemplate ? (
                          selectedTemplate.kind === "video" ? (
                            <video
                              ref={previewVideoRef}
                              className="absolute inset-0 h-full w-full object-cover"
                              src={selectedTemplate.source}
                              muted
                              // We handle looping manually in text-only mode
                              loop={videoMode === "voiceover"}
                              playsInline
                              onTimeUpdate={handleVideoTimeUpdate}
                              onLoadedMetadata={(event) =>
                                setVideoDuration(event.currentTarget.duration || 0)
                              }
                              onEnded={pauseAll}
                              onPlay={() => setIsPlaying(true)}
                              onPause={() => setIsPlaying(false)}
                            />
                          ) : (
                            <div
                              className="absolute inset-0"
                              style={{
                                background:
                                  selectedTemplate.kind === "gradient"
                                    ? selectedTemplate.preview
                                    : `url(${selectedTemplate.preview}) center/cover`,
                              }}
                            />
                          )
                        ) : (
                          <div className="absolute inset-0 flex items-center justify-center bg-[color:var(--surface-muted)] text-xs uppercase tracking-[0.3em] text-[color:var(--muted)]">
                            Upload a template to preview
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/20" />
                        {vignetteEnabled ? (
                          <div
                            className="absolute inset-0"
                            style={{
                              background: `radial-gradient(circle at center, rgba(0,0,0,0) 55%, rgba(0,0,0,${vignetteIntensity / 100
                                }) 100%)`,
                            }}
                          />
                        ) : null}
                        <div className="absolute inset-0 pointer-events-none">
                          <div
                            className="absolute pointer-events-auto select-none text-white drop-shadow"
                            style={{
                              left: `${captionX}%`,
                              top: `${captionY}%`,
                              transform: `translate(-${captionAnchorX}%, -50%)`,
                              width: "88%",
                              color: captionColor,
                              fontSize: `${Math.max(10, Math.round(captionSize * previewScale))}px`,
                              fontFamily: captionFont,
                              textAlign: captionAlignment,
                              touchAction: "none",
                              cursor: "grab",
                            }}
                            onPointerDown={handleCaptionPointerDown}
                            onPointerMove={handleCaptionPointerMove}
                            onPointerUp={handleCaptionPointerUp}
                            onPointerCancel={handleCaptionPointerUp}
                          >
                            {captionStyle === "Bold Mono" ? (
                              <span
                                key={
                                  videoMode === "text"
                                    ? `${activeManualCaption.index}-${captionAnimation}`
                                    : `${captionIndex}-${captionAnimation}`
                                }
                                className={`inline-flex font-mono uppercase tracking-[0.2em] ${captionAnimation}`}
                                style={{
                                  backgroundColor: hexToRgba(captionBgColor, captionBgOpacity / 100),
                                  fontFamily: captionFont,
                                  padding: `${Math.max(4, Math.round(8 * previewScale))}px ${Math.max(
                                    6,
                                    Math.round(14 * previewScale)
                                  )}px`,
                                  borderRadius: `${Math.max(8, Math.round(16 * previewScale))}px`,
                                  whiteSpace: "pre-wrap",
                                }}
                              >
                                {wrapCaptionLines(
                                  videoMode === "text"
                                    ? activeManualCaption.caption?.text ?? ""
                                    : voiceoverUrl
                                      ? captionChunks[captionIndex] ?? captionChunks[0]
                                      : script.split(" ").slice(0, 8).join(" "),
                                  34,
                                  captionMaxLines
                                )}
                              </span>
                            ) : (
                              <span
                                key={
                                  videoMode === "text"
                                    ? `${activeManualCaption.index}-${captionAnimation}`
                                    : `${captionIndex}-${captionAnimation}`
                                }
                                className={`inline-flex ${captionStyle === "Minimal" ? "font-light" : "font-semibold"}
                                  ${captionAnimation}`}
                                style={{
                                  backgroundColor:
                                    captionStyle === "Vibrant Shadow" || captionStyle === "Neon Pop"
                                      ? "transparent"
                                      : hexToRgba(captionBgColor, captionBgOpacity / 100),
                                  fontFamily: captionFont,
                                  padding: `${Math.max(4, Math.round(8 * previewScale))}px ${Math.max(
                                    6,
                                    Math.round(14 * previewScale)
                                  )}px`,
                                  borderRadius: `${Math.max(8, Math.round(16 * previewScale))}px`,
                                  whiteSpace: "pre-wrap",
                                  textShadow:
                                    captionStyle === "Vibrant Shadow"
                                      ? `0 ${captionOutlinePx}px 0 rgba(11,107,99,0.95), ${captionGlowPx}px ${captionGlowPx}px 0 rgba(197,139,44,0.85), ${Math.round(
                                        captionGlowPx * 0.6
                                      )}px ${Math.round(captionGlowPx * 1.1)}px 12px rgba(197,139,44,0.35)`
                                      : captionStyle === "Neon Pop"
                                        ? `0 ${captionOutlinePx}px 0 rgba(0,229,255,0.95), ${captionGlowPx}px ${captionGlowPx}px 0 rgba(255,43,214,0.85), 0 0 14px rgba(0,229,255,0.35)`
                                        : undefined,
                                }}
                              >
                                {wrapCaptionLines(
                                  videoMode === "text"
                                    ? activeManualCaption.caption?.text ?? ""
                                    : voiceoverUrl
                                      ? captionChunks[captionIndex] ?? captionChunks[0]
                                      : script.split(" ").slice(0, 10).join(" "),
                                  34,
                                  captionMaxLines
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-[10px] uppercase tracking-[0.3em] text-white/70">
                          <span>{selectedTrack?.name ?? "No audio"}</span>
                          <span>{captionStyle}</span>
                        </div>
                      </div>
                      <div className="mx-auto w-full max-w-[min(38vh,440px)] rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3">
                        <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--surface)] px-3 py-3">
                          <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.3em] text-[color:var(--muted)]">
                            <span>Timeline</span>
                            <span>{formatDuration(timelineMaxDuration)}</span>
                          </div>

                          <div className="relative mt-2 space-y-2">
                            <div className="flex items-center gap-2">
                              <span className="w-20 shrink-0 text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">
                                Total
                              </span>
                              <div className="h-2 flex-1 rounded-full bg-[color:var(--surface-muted)]">
                                <div
                                  className="h-2 rounded-full bg-[color:var(--accent)]"
                                  style={{ width: `${(playbackDuration / timelineMaxDuration) * 100}%` }}
                                />
                              </div>
                              <span className="w-12 text-right text-[10px] text-[color:var(--muted)]">
                                {formatDuration(playbackDuration)}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="w-20 shrink-0 text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">
                                Voice
                              </span>
                              <div className="h-2 flex-1 rounded-full bg-[color:var(--surface-muted)]">
                                <div
                                  className="h-2 rounded-full bg-[color:var(--accent-2)]"
                                  style={{ width: `${(voiceDuration / timelineMaxDuration) * 100}%` }}
                                />
                              </div>
                              <span className="w-12 text-right text-[10px] text-[color:var(--muted)]">
                                {formatDuration(voiceDuration)}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="w-20 shrink-0 text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">
                                Music
                              </span>
                              <div className="h-2 flex-1 rounded-full bg-[color:var(--surface-muted)]">
                                <div
                                  className="h-2 rounded-full bg-[color:var(--foreground)]"
                                  style={{
                                    width: `${(effectiveMusicDuration / timelineMaxDuration) * 100}%`,
                                    opacity: 0.7,
                                  }}
                                />
                              </div>
                              <span className="w-12 text-right text-[10px] text-[color:var(--muted)]">
                                {formatDuration(effectiveMusicDuration)}
                              </span>
                            </div>

                            <div
                              className="pointer-events-none absolute left-0 top-0 h-full w-px bg-[color:var(--foreground)]"
                              style={{
                                left: `${Math.min(
                                  100,
                                  Math.max(0, (currentTime / timelineMaxDuration) * 100)
                                )}%`,
                                opacity: 0.7,
                              }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs text-[color:var(--muted)]">
                          <span>{formatDuration(currentTime)}</span>
                          <span>{formatDuration(playbackDuration)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.001}
                          value={
                            playbackDuration > 0
                              ? currentTime / playbackDuration
                              : 0
                          }
                          onChange={handleSeek}
                          className="mt-2 w-full accent-[color:var(--accent-2)]"
                          disabled={
                            !(voiceoverUrl ? voiceDuration > 0 : videoDuration > 0) || !selectedTemplate
                          }
                        />
                        <div className="mt-3 flex items-center justify-center gap-2">
                          <button
                            type="button"
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-[color:var(--accent-strong)] text-black transition disabled:opacity-40"
                            onClick={playAll}
                            disabled={!selectedTemplate || isPlaying}
                            aria-label="Play"
                            title="Play"
                          >
                            <Play size={18} />
                          </button>
                          <button
                            type="button"
                            className="flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] text-[color:var(--foreground)] transition disabled:opacity-40"
                            onClick={pauseAll}
                            disabled={!selectedTemplate || !isPlaying}
                            aria-label="Pause"
                            title="Pause"
                          >
                            <Pause size={18} />
                          </button>
                          <button
                            type="button"
                            className="flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] text-[color:var(--foreground)] transition disabled:opacity-40"
                            onClick={handleRestart}
                            disabled={!selectedTemplate}
                            aria-label="Restart"
                            title="Restart"
                          >
                            <RotateCcw size={18} />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="mx-auto w-full max-w-[min(38vh,440px)]">
                      <ExportPanel
                        videos={
                          selectedTemplate
                            ? ([
                              {
                                id: selectedTemplate.id,
                                name: selectedTemplate.name,
                                duration: playbackDuration || 0,
                              },
                            ] as VideoFile[])
                            : ([] as VideoFile[])
                        }
                        captions={
                          (videoMode === "text"
                            ? manualCaptions.map((caption) => ({
                              text: caption.text,
                              startTime: caption.start,
                              endTime: caption.end,
                            }))
                            : captionChunks.map((text, index) => ({
                              text,
                              startTime:
                                playbackDuration > 0
                                  ? (index / Math.max(1, captionChunks.length)) *
                                  playbackDuration
                                  : 0,
                              endTime:
                                playbackDuration > 0
                                  ? ((index + 1) / Math.max(1, captionChunks.length)) *
                                  playbackDuration
                                  : 0,
                            }))) as Caption[]
                        }
                        settings={exportSettings}
                        onSettingsChange={setExportSettings}
                        onExport={handleExport}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>

          </>
        )}
      </main>
    </div>
  );
}
