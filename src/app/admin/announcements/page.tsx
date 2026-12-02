import type { Metadata } from "next";
import { AnnouncementManager } from "@/components/admin/announcement-manager";
import { announcementBucket } from "@/lib/announcements";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const metadata: Metadata = {
  title: "Announcements",
};

export default async function AnnouncementsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("announcements")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error("Unable to load announcements.", { cause: error });
  }

  const announcements = data.map((announcement) => {
    const storage = supabase.storage.from(announcementBucket);
    return {
      ...announcement,
      presentation_url: announcement.pdf_path
        ? storage.getPublicUrl(announcement.pdf_path).data.publicUrl
        : null,
      slide_urls: announcement.slide_paths.map(
        (path) => storage.getPublicUrl(path).data.publicUrl,
      ),
      background_url: announcement.background_path
        ? storage.getPublicUrl(announcement.background_path).data.publicUrl
        : null,
    };
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:h-[calc(100dvh-68px-4.5rem)] sm:overflow-hidden">
      <div className="min-h-0 flex-1">
        <AnnouncementManager announcements={announcements} />
      </div>
    </div>
  );
}
