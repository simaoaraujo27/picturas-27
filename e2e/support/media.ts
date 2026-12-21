import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface RawImage {
  width: number;
  height: number;
  data: Buffer;
}

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DiffStats {
  meanAbs: number;
  changedRatio: number;
  changedPixels: number;
  maxAbs: number;
  meanDelta: [number, number, number];
}

export interface VideoInfo {
  duration: number;
  width: number;
  height: number;
  videoCodec: string;
  audioCodec: string | null;
  formatName: string;
}

interface ProbeOutput {
  format?: { duration?: string; format_name?: string };
  streams?: Array<{
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
    duration?: string;
  }>;
}

function withTempFile<T>(buffer: Buffer, extension: string, fn: (file: string) => T): T {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "picturas-e2e-"));
  const file = path.join(dir, `media${extension}`);
  fs.writeFileSync(file, buffer);
  try {
    return fn(file);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function probe(file: string): ProbeOutput {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file],
    { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
  );
  return JSON.parse(out) as ProbeOutput;
}

function decodeFrame(file: string, extraArgs: string[]): Buffer {
  return execFileSync(
    "ffmpeg",
    ["-v", "error", ...extraArgs, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
    { maxBuffer: 50 * 1024 * 1024 },
  );
}

export function probeVideo(buffer: Buffer, extension = ".mp4"): VideoInfo {
  return withTempFile(buffer, extension, (file) => {
    const info = probe(file);
    const video = info.streams?.find((stream) => stream.codec_type === "video");
    const audio = info.streams?.find((stream) => stream.codec_type === "audio");
    const duration = Number(info.format?.duration ?? video?.duration);
    if (!video || !Number.isFinite(duration)) {
      throw new Error("Could not probe video media");
    }
    return {
      duration,
      width: video.width ?? 0,
      height: video.height ?? 0,
      videoCodec: video.codec_name ?? "",
      audioCodec: audio?.codec_name ?? null,
      formatName: info.format?.format_name ?? "",
    };
  });
}

export function decodeImage(buffer: Buffer, extension = ".png"): RawImage {
  return withTempFile(buffer, extension, (file) => {
    const info = probe(file);
    const video = info.streams?.find((stream) => stream.codec_type === "video");
    if (!video?.width || !video.height) throw new Error("Could not probe image media");
    const data = decodeFrame(file, ["-i", file]);
    const expected = video.width * video.height * 3;
    if (data.length !== expected) {
      throw new Error(`Decoded ${data.length} image bytes, expected ${expected}`);
    }
    return { width: video.width, height: video.height, data };
  });
}

export function extractVideoFrame(buffer: Buffer, time: number, extension = ".mp4"): RawImage {
  const info = probeVideo(buffer, extension);
  return withTempFile(buffer, extension, (file) => {
    const data = decodeFrame(file, ["-ss", String(time), "-i", file]);
    const expected = info.width * info.height * 3;
    if (data.length !== expected) {
      throw new Error(`Decoded ${data.length} video frame bytes, expected ${expected}`);
    }
    return { width: info.width, height: info.height, data };
  });
}

function regionBounds(image: RawImage, region?: Region) {
  const x0 = Math.max(0, Math.floor((region?.x ?? 0) * image.width));
  const y0 = Math.max(0, Math.floor((region?.y ?? 0) * image.height));
  const x1 = Math.min(image.width, Math.ceil(((region?.x ?? 0) + (region?.width ?? 1)) * image.width));
  const y1 = Math.min(image.height, Math.ceil(((region?.y ?? 0) + (region?.height ?? 1)) * image.height));
  return { x0, y0, x1, y1 };
}

export function diffImages(base: RawImage, edited: RawImage, region?: Region): DiffStats {
  if (base.width !== edited.width || base.height !== edited.height) {
    throw new Error(`Image dimensions differ: ${base.width}x${base.height} vs ${edited.width}x${edited.height}`);
  }
  const { x0, y0, x1, y1 } = regionBounds(base, region);
  let pixels = 0;
  let sumAbs = 0;
  let maxAbs = 0;
  let changed = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * base.width + x) * 3;
      const dr = edited.data[i] - base.data[i];
      const dg = edited.data[i + 1] - base.data[i + 1];
      const db = edited.data[i + 2] - base.data[i + 2];
      const abs = [Math.abs(dr), Math.abs(dg), Math.abs(db)];
      sumR += dr;
      sumG += dg;
      sumB += db;
      sumAbs += abs[0] + abs[1] + abs[2];
      maxAbs = Math.max(maxAbs, ...abs);
      if (Math.max(...abs) > 8) changed++;
      pixels++;
    }
  }
  if (pixels === 0) throw new Error("Diff region is empty");
  return {
    meanAbs: sumAbs / (pixels * 3),
    changedRatio: changed / pixels,
    changedPixels: changed,
    maxAbs,
    meanDelta: [sumR / pixels, sumG / pixels, sumB / pixels],
  };
}

export function meanRgb(image: RawImage): [number, number, number] {
  const pixels = image.width * image.height;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < image.data.length; i += 3) {
    r += image.data[i];
    g += image.data[i + 1];
    b += image.data[i + 2];
  }
  return [r / pixels, g / pixels, b / pixels];
}

export function meanLuma(image: RawImage): number {
  const [r, g, b] = meanRgb(image);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function channelSpread(image: RawImage): number {
  const pixels = image.width * image.height;
  let total = 0;
  for (let i = 0; i < image.data.length; i += 3) {
    const r = image.data[i];
    const g = image.data[i + 1];
    const b = image.data[i + 2];
    total += Math.max(r, g, b) - Math.min(r, g, b);
  }
  return total / pixels;
}

export function nearBinaryRatio(image: RawImage, low = 20, high = 235): number {
  const pixels = image.width * image.height;
  let count = 0;
  for (let i = 0; i < image.data.length; i += 3) {
    const r = image.data[i];
    const g = image.data[i + 1];
    const b = image.data[i + 2];
    if ((r <= low && g <= low && b <= low) || (r >= high && g >= high && b >= high)) {
      count++;
    }
  }
  return count / pixels;
}
