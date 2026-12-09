import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "campustrace-data")
  : path.join(process.cwd(), "data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

export function ensureUploadDir(): string {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  return UPLOADS_DIR;
}

export async function saveUploadedImage(file: File): Promise<string> {
  ensureUploadDir();
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const extFromName = path.extname(file.name || "").toLowerCase();
  const allowedExts = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"];
  let ext = allowedExts.includes(extFromName) ? extFromName : "";

  if (!ext) {
    if (file.type === "image/png") ext = ".png";
    else if (file.type === "image/jpeg") ext = ".jpg";
    else if (file.type === "image/webp") ext = ".webp";
    else if (file.type === "image/gif") ext = ".gif";
    else if (file.type === "image/svg+xml") ext = ".svg";
    else ext = ".png";
  }

  const safeId = `${Date.now()}-${crypto.randomBytes(5).toString("hex")}${ext}`;
  const destPath = path.join(UPLOADS_DIR, safeId);
  fs.writeFileSync(destPath, buffer);
  return `/api/uploads/${safeId}`;
}

export function resolveImageFilePath(imageUrl: string | null): string | null {
  if (!imageUrl) return null;
  if (imageUrl.startsWith("/api/uploads/")) {
    const filename = path.basename(imageUrl);
    const full = path.join(UPLOADS_DIR, filename);
    return fs.existsSync(full) ? full : null;
  }
  if (imageUrl.startsWith("/demo-images/")) {
    const filename = path.basename(imageUrl);
    const full = path.join(process.cwd(), "public", "demo-images", filename);
    return fs.existsSync(full) ? full : null;
  }
  return null;
}

export interface LocalImageFingerprint {
  exists: boolean;
  format: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  aspectRatio: number | null;
  dominantColors: string[];
  visualTags: string[];
  sha256Short: string;
}

function extractPngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (buf.toString("hex", 0, 8) !== "89504e470d0a1a0a") return null;
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function extractJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker >= 0xc0 && marker <= 0xc3) {
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
      };
    }
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2) break;
    offset += 2 + segLen;
  }
  return null;
}

function classifyHexColor(hex: string): string | null {
  const clean = hex.replace("#", "").toLowerCase();
  if (clean.length !== 6) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 55) return "black/charcoal";
  if (min > 215) return "white/silver";
  if (max - min < 22) return max > 140 ? "silver/grey" : "dark-grey";
  if (b > r + 25 && b >= g) return r < 60 && g < 90 ? "navy/dark-blue" : "blue";
  if (g > r + 15 && g >= b) return "green/sage";
  if (r > g + 30 && r > b + 30) return g > 100 ? "amber/gold" : "red/burgundy";
  if (r > 130 && g > 90 && b < 90) return "tan/brown";
  return null;
}

export function inspectLocalImage(imageUrl: string | null): LocalImageFingerprint {
  const filePath = resolveImageFilePath(imageUrl);
  if (!filePath) {
    return {
      exists: false,
      format: "none",
      byteSize: 0,
      width: null,
      height: null,
      aspectRatio: null,
      dominantColors: [],
      visualTags: [],
      sha256Short: "",
    };
  }

  const buf = fs.readFileSync(/*turbopackIgnore: true*/ filePath);
  const ext = path.extname(filePath).toLowerCase().replace(".", "");
  const sha256Short = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 12);

  let width: number | null = null;
  let height: number | null = null;
  const dominantColors = new Set<string>();
  const visualTags = new Set<string>();

  if (ext === "svg") {
    const text = buf.toString("utf8");
    const vbMatch = text.match(/viewBox=["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)["']/i);
    if (vbMatch) {
      width = Math.round(Number(vbMatch[1]));
      height = Math.round(Number(vbMatch[2]));
    }
    const hexMatches = text.match(/#[0-9a-fA-F]{6}/g) || [];
    for (const hex of hexMatches) {
      const label = classifyHexColor(hex);
      if (label && label !== "white/silver") {
        dominantColors.add(label);
      }
    }
    const labelMatch = text.match(/data-visual-tags=["']([^"']+)["']/i);
    if (labelMatch) {
      for (const tag of labelMatch[1].split(",")) {
        const clean = tag.trim().toLowerCase();
        if (clean) visualTags.add(clean);
      }
    }
  } else if (ext === "png") {
    const dims = extractPngDimensions(buf);
    if (dims) {
      width = dims.width;
      height = dims.height;
    }
    // Sample byte brightness heuristic across payload
    let sum = 0;
    const step = Math.max(1, Math.floor(buf.length / 256));
    let count = 0;
    for (let i = 32; i < buf.length; i += step) {
      sum += buf[i];
      count++;
    }
    const avg = count > 0 ? sum / count : 128;
    dominantColors.add(avg < 90 ? "dark-toned" : avg > 170 ? "light-toned" : "mid-toned");
    visualTags.add("raster-photo");
  } else if (ext === "jpg" || ext === "jpeg") {
    const dims = extractJpegDimensions(buf);
    if (dims) {
      width = dims.width;
      height = dims.height;
    }
    visualTags.add("raster-photo");
  } else {
    visualTags.add("uploaded-image");
  }

  const aspectRatio =
    width && height && height > 0 ? Math.round((width / height) * 100) / 100 : null;

  return {
    exists: true,
    format: ext.toUpperCase(),
    byteSize: buf.length,
    width,
    height,
    aspectRatio,
    dominantColors: [...dominantColors],
    visualTags: [...visualTags],
    sha256Short,
  };
}
