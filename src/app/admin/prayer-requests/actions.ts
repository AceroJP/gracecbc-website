"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminUser } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";

const idSchema = z.string().uuid();

function refreshPrayerPaths() {
  revalidatePath("/");
  revalidatePath("/landing-page-preview");
  revalidatePath("/admin/prayer-requests");
  revalidatePath("/admin", "layout");
}

export async function moderatePrayerRequestAction(
  requestId: string,
  operation: "approve" | "make_private" | "delete",
): Promise<{ status: "success" | "error"; message: string }> {
  await requireAdminUser();

  const id = idSchema.safeParse(requestId);
  if (!id.success || !["approve", "make_private", "delete"].includes(operation)) {
    return { status: "error", message: "Invalid moderation action." };
  }

  const supabase = await createClient();
  const now = new Date().toISOString();

  const query =
    operation === "delete"
      ? supabase.from("prayer_requests").delete().eq("id", id.data)
      : operation === "approve"
        ? supabase
            .from("prayer_requests")
            .update({
              status: "approved",
              is_private: false,
              reported_count: 0,
              updated_at: now,
            })
            .eq("id", id.data)
        : supabase
            .from("prayer_requests")
            .update({
              status: "approved",
              is_private: true,
              reported_count: 0,
              updated_at: now,
            })
            .eq("id", id.data);

  const { data, error } = await query.select("id").maybeSingle();
  if (error) {
    return { status: "error", message: "Unable to update prayer request." };
  }
  if (!data) {
    return { status: "error", message: "Prayer request not found. Refresh and try again." };
  }

  refreshPrayerPaths();

  const messages: Record<typeof operation, string> = {
    approve: "Prayer request approved for the public wall.",
    make_private: "Prayer request marked private (prayer team only).",
    delete: "Prayer request deleted permanently.",
  };
  return { status: "success", message: messages[operation] };
}
