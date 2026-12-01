import type { Metadata } from "next";
import Link from "next/link";
import { PrayerRequestsManager } from "@/components/admin/prayer-requests-manager";
import { requireAdminUser } from "@/lib/auth/server";
import { isMissingPrayerRequestsTable } from "@/lib/prayer-requests";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Prayer Requests" };

export default async function PrayerRequestsPage() {
  await requireAdminUser();
  const supabase = await createClient();

  const { data: requests, error } = await supabase
    .from("prayer_requests")
    .select("*")
    .order("created_at", { ascending: false });

  const migrationPending = Boolean(error && isMissingPrayerRequestsTable(error));

  if (error && !migrationPending) {
    throw new Error("Unable to load prayer requests.", { cause: error });
  }

  return (
    <>
      <p className="text-xs font-medium text-muted-foreground">
        <Link className="hover:text-foreground" href="/admin/dashboard">
          Admin
        </Link>{" "}
        / Prayer Requests
      </p>
      <div className="mt-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Prayer Requests
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Review prayer requests before they appear on the public Prayer wall.
          Private requests are visible to the prayer team only.
        </p>
      </div>

      {migrationPending ? (
        <section className="mt-8 rounded-2xl border border-dashed border-border bg-card px-6 py-10 text-center">
          <p className="text-sm font-semibold">Database migration pending</p>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">
            Apply the <code className="rounded bg-muted px-1.5 py-0.5 text-xs">20261201020000_create_prayer_requests.sql</code>{" "}
            migration in Supabase to enable prayer request moderation.
          </p>
        </section>
      ) : (
        <PrayerRequestsManager requests={requests ?? []} />
      )}
    </>
  );
}
