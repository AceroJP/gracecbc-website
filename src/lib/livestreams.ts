import { z } from "zod";
import { getYouTubeVideoEmbedUrl } from "@/lib/landing-page";
import type { Database, Json } from "@/types/database.types";

export type Livestream = Database["public"]["Tables"]["livestreams"]["Row"];
export type LivestreamSettings = Database["public"]["Tables"]["livestream_settings"]["Row"];

export type ServiceFlowItem = {
  id: string;
  label: string;
  time: string;
};

export function isMissingLivestreamsTable(error: { code?: string; message?: string }) {
  return (
    error.code === "PGRST205" &&
    Boolean(
      error.message?.includes("'public.livestreams'") ||
        error.message?.includes("'public.livestream_settings'"),
    )
  );
}

const sanitizePlainText = (value: string) =>
  value
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim();

const plainText = (max: number) =>
  z.string().trim().max(max).transform(sanitizePlainText);

export function isValidYouTubeStreamUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return false;
  return getYouTubeVideoEmbedUrl(trimmed) !== null;
}

export function extractYouTubeVideoId(value: string): string | null {
  const embedUrl = getYouTubeVideoEmbedUrl(value);
  if (!embedUrl) return null;
  return embedUrl.split("/embed/")[1] ?? null;
}

export function getYouTubeThumbnailUrl(value: string): string | null {
  const videoId = extractYouTubeVideoId(value);
  return videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : null;
}

export function parseMmSsToSeconds(value: string): number | null {
  const match = value.trim().match(/^(\d{1,3}):([0-5]\d)$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export const serviceFlowItemSchema = z.object({
  id: z.string().min(1).max(64),
  label: plainText(100),
  time: z
    .string()
    .trim()
    .max(10)
    .refine(
      (v) => v === "" || parseMmSsToSeconds(v) !== null,
      "Use mm:ss format (e.g. 05:30).",
    ),
});

export function validateServiceFlowOrder(items: ServiceFlowItem[]): string | null {
  let prevSeconds = -1;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const hasLabel = item.label.trim().length > 0;
    const hasTime = item.time.trim().length > 0;
    if (!hasLabel && !hasTime) continue;
    if (!hasLabel) return `Segment ${i + 1}: enter a label.`;
    const seconds = parseMmSsToSeconds(item.time);
    if (seconds === null) return `Segment ${i + 1}: enter time as mm:ss (e.g. 05:30).`;
    if (seconds <= prevSeconds) {
      return `Segment ${i + 1}: timestamp must be after the previous segment.`;
    }
    prevSeconds = seconds;
  }
  return null;
}

export function parseServiceFlow(raw: Json | null | undefined): ServiceFlowItem[] {
  if (!Array.isArray(raw)) return [];
  const items: ServiceFlowItem[] = [];
  for (const entry of raw) {
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      const id = typeof entry.id === "string" && entry.id ? entry.id : crypto.randomUUID();
      const label = typeof entry.label === "string" ? sanitizePlainText(entry.label) : "";
      const time = typeof entry.time === "string" ? entry.time.trim() : "";
      items.push({ id, label, time });
    }
  }
  return items;
}

export const livestreamDraftSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  title: plainText(200),
  youtube_url: z
    .string()
    .trim()
    .max(2048, "Link is too long.")
    .refine(
      (value) => value === "" || isValidYouTubeStreamUrl(value),
      "Enter a valid YouTube link (watch, youtu.be, live, or embed).",
    ),
  service_date: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value),
      "Enter a valid date (YYYY-MM-DD).",
    ),
  service_time: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^\d{2}:\d{2}$/.test(value),
      "Enter a valid time (HH:MM).",
    ),
  speaker: plainText(150),
  passage: plainText(200),
  passage_text: plainText(4000).optional().default(""),
  duration_label: plainText(20).optional().default(""),
  service_flow: z.array(serviceFlowItemSchema).max(50).optional().default([]),
});

export type LivestreamDraftInput = z.input<typeof livestreamDraftSchema>;

export const youtubeChannelUrlSchema = z
  .string()
  .trim()
  .max(2048, "URL is too long.")
  .refine((value) => {
    if (value === "") return true;
    try {
      const url = new URL(value);
      if (!/^https?:$/i.test(url.protocol)) return false;
      const host = url.hostname.toLowerCase();
      return host === "youtube.com" || host.endsWith(".youtube.com");
    } catch {
      return false;
    }
  }, "Enter a valid YouTube channel URL (e.g. https://www.youtube.com/@yourchurch).");

export function isFutureServiceDateTime(
  serviceDate: string | null | undefined,
  serviceTime?: string | null,
  now = new Date(),
): boolean {
  if (!serviceDate) return false;
  const timePart = serviceTime && /^\d{2}:\d{2}$/.test(serviceTime) ? serviceTime : "23:59";
  const [year, month, day] = serviceDate.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  const target = new Date(year, month - 1, day, hour, minute, 0, 0);
  return target.getTime() > now.getTime();
}

export function isStreamPubliclyVisible(
  stream: Pick<Livestream, "is_live" | "is_published" | "service_date" | "service_time">,
  now = new Date(),
): boolean {
  return (
    stream.is_live ||
    stream.is_published ||
    isFutureServiceDateTime(stream.service_date, stream.service_time, now)
  );
}

/** Format a YYYY-MM-DD date (and optional HH:MM time) into a human-readable string */
export function formatServiceDate(
  dateString: string | null | undefined,
  timeString?: string | null,
): string {
  if (!dateString) return "Date not set";
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const formattedDate = date.toLocaleDateString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  if (!timeString || !/^\d{2}:\d{2}$/.test(timeString)) {
    return formattedDate;
  }
  const [hour, minute] = timeString.split(":").map(Number);
  const timeDate = new Date(year, month - 1, day, hour, minute);
  const formattedTime = timeDate.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${formattedDate} at ${formattedTime}`;
}
