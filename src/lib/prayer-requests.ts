import { z } from "zod";
import type { Database } from "@/types/database.types";

export type PrayerRequest = Database["public"]["Tables"]["prayer_requests"]["Row"];

export function isMissingPrayerRequestsTable(error: { code?: string; message?: string }) {
  return (
    error.code === "PGRST205" &&
    Boolean(error.message?.includes("'public.prayer_requests'"))
  );
}

const sanitizePlainText = (value: string) =>
  value
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim();

export function containsLinkOrPhone(text: string): boolean {
  // Block http(s) URLs, www. links, or domain-like strings
  if (/(https?:\/\/|www\.)/i.test(text)) return true;
  if (/\b[a-z0-9-]+\.(com|net|org|ph|io|co|me|info|biz)\b/i.test(text)) return true;
  // Block phone numbers (7+ digits with optional spaces/dashes/parens)
  const digitsOnly = text.replace(/[^\d]/g, "");
  if (digitsOnly.length >= 7 && /(?:\+?\d[\d\s().-]{5,}\d)/.test(text)) return true;
  return false;
}

export const prayerSubmissionSchema = z.object({
  request_text: z
    .string()
    .transform(sanitizePlainText)
    .pipe(
      z
        .string()
        .min(1, "Enter your prayer request.")
        .max(500, "Keep your prayer request within 500 characters."),
    ),
  first_name: z
    .string()
    .transform(sanitizePlainText)
    .pipe(z.string().max(60, "First name is too long.")),
  is_private: z.boolean(),
});

export function formatRelativeTime(isoDate: string, nowMs: number = Date.now()): string {
  const diffSeconds = Math.max(0, Math.floor((nowMs - new Date(isoDate).getTime()) / 1000));
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(isoDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
