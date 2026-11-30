import type { Metadata } from "next";
import Link from "next/link";
import { LivestreamManager } from "@/components/admin/livestream-manager";
import { requireAdminUser } from "@/lib/auth/server";
import { isMissingLivestreamsTable } from "@/lib/livestreams";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Livestream" };

export default async function LivestreamPage() {
  await requireAdminUser();
  const supabase = await createClient();

  const [
    { data: livestreams, error: streamsError },
    { data: settings, error: settingsError },
  ] = await Promise.all([
    supabase
      .from("livestreams")
      .select("*")
      .order("service_date", { ascending: false, nullsFirst: true })
      .order("service_time", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("livestream_settings")
      .select("*")
      .eq("id", true)
      .maybeSingle(),
  ]);

  const migrationPending = Boolean(
    (streamsError && isMissingLivestreamsTable(streamsError)) ||
      (settingsError && isMissingLivestreamsTable(settingsError)),
  );

  if (streamsError && !migrationPending) {
    throw new Error("Unable to load livestreams.", { cause: streamsError });
  }
  if (settingsError && !migrationPending) {
    throw new Error("Unable to load livestream settings.", { cause: settingsError });
  }

  return (
    <>
      <p className="text-xs font-medium text-muted-foreground">
        <Link className="hover:text-foreground" href="/admin/dashboard">
          Admin
        </Link>{" "}
        / Livestream
      </p>

      {migrationPending ? (
        <div className="mt-2">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Livestream
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Run Sunday&apos;s stream from here. Changes appear on the public site instantly.
          </p>
          <section className="mt-8 rounded-2xl border border-dashed border-border bg-card px-6 py-10 text-center">
            <p className="text-sm font-semibold">Database migration pending</p>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">
              Apply the livestream migrations in Supabase to enable the Sunday
              control room.
            </p>
          </section>
        </div>
      ) : (
        <LivestreamManager
          initialChannelUrl={settings?.youtube_channel_url ?? ""}
          livestreams={livestreams ?? []}
        />
      )}
    </>
  );
}
