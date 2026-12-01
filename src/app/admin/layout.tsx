import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdminUser } from "@/lib/auth/server";
import { isMissingPrayerRequestsTable } from "@/lib/prayer-requests";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: {
    default: "Admin workspace | GCBC",
    template: "%s | GCBC Admin",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <AdminContent>{children}</AdminContent>;
}

async function AdminContent({ children }: Readonly<{ children: ReactNode }>) {
  const user = await requireAdminUser();
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("prayer_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  const pendingPrayerCount =
    !error || isMissingPrayerRequestsTable(error) ? (count ?? 0) : 0;

  return (
    <AdminShell pendingPrayerCount={pendingPrayerCount} userEmail={user.email ?? ""}>
      {children}
    </AdminShell>
  );
}
