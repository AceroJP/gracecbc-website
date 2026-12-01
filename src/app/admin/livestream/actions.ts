"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminUser } from "@/lib/auth/server";
import {
  isFutureServiceDateTime,
  isValidYouTubeStreamUrl,
  livestreamDraftSchema,
  type LivestreamDraftInput,
  validateServiceFlowOrder,
  youtubeChannelUrlSchema,
} from "@/lib/livestreams";
import { createClient } from "@/lib/supabase/server";

type Result = { status: "success" | "error"; message: string };
const idSchema = z.string().uuid();

function refreshLivestreams() {
  revalidatePath("/");
  revalidatePath("/admin/livestream");
  revalidatePath("/landing-page-preview");
}

export type OembedLookupResult =
  | { ok: true; title: string; thumbnailUrl: string; authorName?: string }
  | { ok: false; message: string };

export async function fetchYoutubeOembedAction(
  youtubeUrl: string,
): Promise<OembedLookupResult> {
  await requireAdminUser();

  const trimmed = youtubeUrl.trim();
  if (!isValidYouTubeStreamUrl(trimmed)) {
    return {
      ok: false,
      message: "Enter a valid YouTube link (watch, youtu.be, live, or embed).",
    };
  }

  try {
    const endpoint = new URL("https://www.youtube.com/oembed");
    endpoint.searchParams.set("url", trimmed);
    endpoint.searchParams.set("format", "json");

    const response = await fetch(endpoint.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return {
        ok: false,
        message:
          "Could not fetch video details from YouTube (stream may be private or unlisted). You can still save and go live.",
      };
    }

    const json = (await response.json()) as {
      title?: unknown;
      thumbnail_url?: unknown;
      author_name?: unknown;
    };

    const title = typeof json.title === "string" ? json.title.trim() : "";
    const thumbnailUrl =
      typeof json.thumbnail_url === "string" ? json.thumbnail_url.trim() : "";
    const authorName =
      typeof json.author_name === "string" ? json.author_name.trim() : undefined;

    if (!title && !thumbnailUrl) {
      return {
        ok: false,
        message: "YouTube did not return video details. You can still enter the title manually.",
      };
    }

    return { ok: true, title, thumbnailUrl, authorName };
  } catch {
    return {
      ok: false,
      message:
        "YouTube lookup timed out or was unreachable. You can still enter the title manually and save.",
    };
  }
}

export async function saveLivestreamDraftAction(
  input: LivestreamDraftInput,
): Promise<{ status: "success"; id: string; updatedAt: string } | { status: "error"; message: string }> {
  await requireAdminUser();

  const parsed = livestreamDraftSchema.safeParse(input);
  if (!parsed.success) {
    const firstError =
      Object.values(parsed.error.flatten().fieldErrors)[0]?.[0] ??
      "Check the livestream fields and try again.";
    return { status: "error", message: firstError };
  }

  const flowError = validateServiceFlowOrder(parsed.data.service_flow);
  if (flowError) {
    return { status: "error", message: flowError };
  }

  const cleanedFlow = parsed.data.service_flow.filter(
    (item) => item.label.trim().length > 0 || item.time.trim().length > 0,
  );

  const now = new Date().toISOString();
  const payload = {
    title: parsed.data.title,
    youtube_url: parsed.data.youtube_url,
    service_date: parsed.data.service_date || null,
    service_time: parsed.data.service_time,
    speaker: parsed.data.speaker,
    passage: parsed.data.passage,
    passage_text: parsed.data.passage_text,
    duration_label: parsed.data.duration_label,
    service_flow: cleanedFlow,
    updated_at: now,
  };

  const supabase = await createClient();

  if (parsed.data.id) {
    const { data, error } = await supabase
      .from("livestreams")
      .update(payload)
      .eq("id", parsed.data.id)
      .is("archived_at", null)
      .select("id, is_live, is_published, service_date, service_time")
      .maybeSingle();

    if (error) {
      return { status: "error", message: "Unable to save draft." };
    }
    if (!data) {
      return { status: "error", message: "Stream was archived or removed. Refresh to continue." };
    }

    if (
      data.is_live ||
      data.is_published ||
      isFutureServiceDateTime(data.service_date, data.service_time)
    ) {
      refreshLivestreams();
    } else {
      revalidatePath("/admin/livestream");
    }
    return { status: "success", id: data.id, updatedAt: now };
  }

  const { data, error } = await supabase
    .from("livestreams")
    .insert(payload)
    .select("id, service_date, service_time")
    .single();

  if (error || !data) {
    return { status: "error", message: "Unable to create draft." };
  }

  if (isFutureServiceDateTime(data.service_date, data.service_time)) {
    refreshLivestreams();
  } else {
    revalidatePath("/admin/livestream");
  }
  return { status: "success", id: data.id, updatedAt: now };
}

export async function goLiveAction(streamId: string): Promise<Result> {
  await requireAdminUser();

  const id = idSchema.safeParse(streamId);
  if (!id.success) return { status: "error", message: "Invalid stream ID." };

  const supabase = await createClient();
  const { data: current, error: fetchError } = await supabase
    .from("livestreams")
    .select("id, title, youtube_url")
    .eq("id", id.data)
    .is("archived_at", null)
    .maybeSingle();

  if (fetchError) {
    return { status: "error", message: "Unable to verify stream before going live." };
  }
  if (!current) {
    return { status: "error", message: "Stream not found. Refresh and try again." };
  }
  if (!isValidYouTubeStreamUrl(current.youtube_url)) {
    return { status: "error", message: "Add a valid YouTube link before going live." };
  }
  if (!current.title.trim()) {
    return { status: "error", message: "Add a service title before going live." };
  }

  const now = new Date().toISOString();

  // Ensure no other stream remains live
  const { error: clearError } = await supabase
    .from("livestreams")
    .update({ is_live: false, updated_at: now })
    .eq("is_live", true)
    .neq("id", id.data);

  if (clearError) {
    return { status: "error", message: "Unable to switch off previous live stream." };
  }

  const { data, error } = await supabase
    .from("livestreams")
    .update({ is_live: true, is_published: true, updated_at: now })
    .eq("id", id.data)
    .is("archived_at", null)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { status: "error", message: "Unable to go live. Please try again." };
  }

  refreshLivestreams();
  return {
    status: "success",
    message: "You are LIVE. Visitors on the homepage now see this stream.",
  };
}

export async function endLiveAction(streamId: string): Promise<Result> {
  await requireAdminUser();

  const id = idSchema.safeParse(streamId);
  if (!id.success) return { status: "error", message: "Invalid stream ID." };

  const supabase = await createClient();
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("livestreams")
    .update({ is_live: false, is_published: true, updated_at: now })
    .eq("id", id.data)
    .is("archived_at", null)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { status: "error", message: "Unable to end live stream. Please try again." };
  }

  refreshLivestreams();
  return {
    status: "success",
    message: "Live stream ended. The homepage has switched to the replay.",
  };
}

export async function changeLivestreamAction(
  streamId: string,
  operation: "archive" | "restore" | "delete",
): Promise<Result> {
  await requireAdminUser();

  const id = idSchema.safeParse(streamId);
  if (!id.success || !["archive", "restore", "delete"].includes(operation)) {
    return { status: "error", message: "Invalid action." };
  }

  const supabase = await createClient();
  const now = new Date().toISOString();

  const query =
    operation === "delete"
      ? supabase.from("livestreams").delete().eq("id", id.data)
      : operation === "archive"
        ? supabase
            .from("livestreams")
            .update({ archived_at: now, is_live: false, updated_at: now })
            .eq("id", id.data)
            .is("archived_at", null)
        : supabase
            .from("livestreams")
            .update({ archived_at: null, updated_at: now })
            .eq("id", id.data)
            .not("archived_at", "is", null);

  const { data, error } = await query.select("id").maybeSingle();
  if (error) return { status: "error", message: "Unable to update stream." };
  if (!data) {
    return { status: "error", message: "Stream was already changed. Refresh and try again." };
  }

  refreshLivestreams();
  const messages: Record<typeof operation, string> = {
    archive: "Stream archived and hidden from the homepage.",
    restore: "Stream restored.",
    delete: "Stream deleted permanently.",
  };
  return { status: "success", message: messages[operation] };
}

export async function saveLivestreamSettingsAction(
  youtubeChannelUrl: string,
): Promise<Result> {
  await requireAdminUser();

  const parsed = youtubeChannelUrlSchema.safeParse(youtubeChannelUrl);
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Invalid YouTube channel URL.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("livestream_settings")
    .upsert(
      {
        id: true,
        youtube_channel_url: parsed.data,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );

  if (error) {
    return { status: "error", message: "Unable to save YouTube channel URL." };
  }

  refreshLivestreams();
  return { status: "success", message: "Church YouTube channel URL saved." };
}
