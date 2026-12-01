"use server";

import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { getTurnstileSecret } from "@/lib/env.server";
import {
  containsLinkOrPhone,
  prayerSubmissionSchema,
} from "@/lib/prayer-requests";
import { createPrivilegedClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { verifyRegistrationChallenge } from "@/lib/turnstile";

function getOptionalTurnstileSecret(): string | null {
  try {
    return getTurnstileSecret();
  } catch {
    return null;
  }
}

function getTrustedClientIp(
  forwardedFor: string | null,
  realIp: string | null,
): string | null {
  const candidates = [realIp, ...(forwardedFor?.split(",") ?? [])]
    .map((entry) => entry?.trim())
    .filter((entry): entry is string => Boolean(entry));

  for (const candidate of candidates) {
    if (isIP(candidate) !== 0) {
      return candidate;
    }
  }
  return null;
}

export type PrayerSubmissionState =
  | { status: "idle" }
  | { status: "success"; message: string; isPrivate: boolean }
  | { status: "error"; message: string };

const ONE_HOUR_MS = 60 * 60 * 1000;
const uuidSchema = z.string().uuid();

function getRateLimitSecret(): string {
  const turnstileSecret = getOptionalTurnstileSecret();
  if (turnstileSecret) return turnstileSecret;
  return process.env.SUPABASE_SERVICE_ROLE_KEY || "prayer-rate-limit-fallback";
}

async function checkPrayerRateLimit(
  actionKey: "submit" | "pray" | "report",
  limit: number,
  extraKey = "",
): Promise<{ allowed: boolean; error?: string }> {
  const requestHeaders = await headers();
  const clientIp =
    getTrustedClientIp(
      requestHeaders.get("x-forwarded-for"),
      requestHeaders.get("x-real-ip"),
    ) ?? "unknown";

  try {
    const privilegedClient = createPrivilegedClient();
    const bucketStart = new Date(
      Math.floor(Date.now() / ONE_HOUR_MS) * ONE_HOUR_MS,
    ).toISOString();
    const requestHash = createHmac("sha256", getRateLimitSecret())
      .update(`${actionKey}\u0000${extraKey}\u0000${clientIp}`)
      .digest("hex");

    const { data: allowed, error } = await privilegedClient.rpc(
      "consume_prayer_rate_limit",
      {
        p_action_key: actionKey,
        p_request_hash: requestHash,
        p_bucket_start: bucketStart,
        p_limit: limit,
      },
    );

    if (error) {
      return { allowed: false, error: "Unable to process request right now." };
    }
    return { allowed: Boolean(allowed) };
  } catch {
    return { allowed: false, error: "Unable to process request right now." };
  }
}

export async function submitPrayerRequestAction(
  _prevState: PrayerSubmissionState,
  formData: FormData,
): Promise<PrayerSubmissionState> {
  // Honeypot check
  const honeypot = String(formData.get("website") ?? "").trim();
  if (honeypot) {
    return {
      status: "success",
      isPrivate: true,
      message: "Your prayer request has been received.",
    };
  }

  const rateLimit = await checkPrayerRateLimit("submit", 3);
  if (rateLimit.error) {
    return { status: "error", message: rateLimit.error };
  }
  if (!rateLimit.allowed) {
    return {
      status: "error",
      message: "Too many prayer requests from your connection. Please wait an hour and try again.",
    };
  }

  const parsed = prayerSubmissionSchema.safeParse({
    request_text: String(formData.get("request_text") ?? ""),
    first_name: String(formData.get("first_name") ?? ""),
    is_private: formData.get("is_private") === "on",
  });

  if (!parsed.success) {
    const firstError =
      Object.values(parsed.error.flatten().fieldErrors)[0]?.[0] ??
      "Check your prayer request and try again.";
    return { status: "error", message: firstError };
  }

  if (!parsed.data.is_private && containsLinkOrPhone(parsed.data.request_text)) {
    return {
      status: "error",
      message:
        "Shared prayer requests cannot include links or phone numbers. Remove them or mark the request as private.",
    };
  }

  const turnstileSecret = getOptionalTurnstileSecret();
  if (turnstileSecret) {
    const requestHeaders = await headers();
    const clientIp = getTrustedClientIp(
      requestHeaders.get("x-forwarded-for"),
      requestHeaders.get("x-real-ip"),
    );
    const hostname = requestHeaders.get("host");
    const token = formData.get("cf-turnstile-response");
    if (typeof token !== "string" || !token.trim() || !clientIp || !hostname) {
      return {
        status: "error",
        message: "Please complete the verification check and try again.",
      };
    }
    const verified = await verifyRegistrationChallenge(
      token.trim(),
      hostname,
      clientIp,
    );
    if (!verified) {
      return {
        status: "error",
        message: "Verification failed. Please try again.",
      };
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.from("prayer_requests").insert({
    request_text: parsed.data.request_text,
    first_name: parsed.data.first_name,
    is_private: parsed.data.is_private,
    status: "pending",
  });

  if (error) {
    return {
      status: "error",
      message: "We couldn't submit your prayer request right now. Please try again.",
    };
  }

  revalidatePath("/admin/prayer-requests");
  revalidatePath("/admin", "layout");

  return {
    status: "success",
    isPrivate: parsed.data.is_private,
    message: parsed.data.is_private
      ? "Your private prayer request has been sent to our prayer team."
      : "Your prayer request has been received and will appear on the wall after review.",
  };
}

export async function prayForRequestAction(
  requestId: string,
): Promise<{ status: "success"; count: number | null } | { status: "error"; message: string }> {
  const id = uuidSchema.safeParse(requestId);
  if (!id.success) {
    return { status: "error", message: "Invalid prayer request." };
  }

  const rateLimit = await checkPrayerRateLimit("pray", 30, id.data);
  if (rateLimit.error || !rateLimit.allowed) {
    return { status: "error", message: "Please wait a moment before trying again." };
  }

  try {
    const privilegedClient = createPrivilegedClient();
    const { data, error } = await privilegedClient.rpc("increment_prayer_praying", {
      p_id: id.data,
    });
    if (error) {
      return { status: "error", message: "Unable to update prayer count." };
    }
    revalidatePath("/");
    revalidatePath("/landing-page-preview");
    return { status: "success", count: typeof data === "number" ? data : null };
  } catch {
    return { status: "error", message: "Unable to update prayer count." };
  }
}

export async function reportPrayerRequestAction(
  requestId: string,
): Promise<{ status: "success" | "error"; message: string }> {
  const id = uuidSchema.safeParse(requestId);
  if (!id.success) {
    return { status: "error", message: "Invalid prayer request." };
  }

  const rateLimit = await checkPrayerRateLimit("report", 10, id.data);
  if (rateLimit.error || !rateLimit.allowed) {
    return { status: "error", message: "Please wait a moment before trying again." };
  }

  try {
    const privilegedClient = createPrivilegedClient();
    const { error } = await privilegedClient.rpc("report_prayer_request", {
      p_id: id.data,
    });
    if (error) {
      return { status: "error", message: "Unable to submit report." };
    }
    revalidatePath("/admin/prayer-requests");
    return { status: "success", message: "Thank you. Our team will review this request." };
  } catch {
    return { status: "error", message: "Unable to submit report." };
  }
}
