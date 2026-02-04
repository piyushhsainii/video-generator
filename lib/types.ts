export type VideoFile = {
  id: string;
  name: string;
  duration: number;
};

export type Caption = {
  text: string;
  startTime: number;
  endTime: number;
  color?: string;
  backgroundColor?: string;
  opacity?: number;
  fontFamily?: string;
  fontSize?: number;
  alignment?: "left" | "center" | "right";
  position?: {
    x: number;
    y: number;
  };
  borderWidth?: number;
  borderColor?: string;
};

export type ExportSettings = {
  quality: "high" | "medium" | "low";
  format: "mp4" | "mov";
  resolution: "original" | "1080p" | "720p" | "480p";
  durationMode?: "auto" | "custom";
  durationSeconds?: number;
};
