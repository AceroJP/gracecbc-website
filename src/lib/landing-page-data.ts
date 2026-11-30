import "server-only";
import { announcementBucket, formatAnnouncementDate, getAnnouncementPresentationType } from "@/lib/announcements";
import { getOptionalTurnstileSiteKey } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { landingPageContactKeys, landingPageSectionKeys, type LandingPageContent } from "@/lib/landing-page";
import type { PublicAnnouncement } from "@/components/public/announcement-viewer";
import { isMissingWorshipSchedulesTable, legacyScheduleRowsSchema } from "@/lib/worship-schedules";
import { isMissingLivestreamsTable, isStreamPubliclyVisible } from "@/lib/livestreams";

export async function getLandingPageData() {
  const turnstileSiteKey = getOptionalTurnstileSiteKey();
  const supabase = await createClient();
  const [
    { data: events, error: eventsError },
    { data: schedules, error: schedulesError },
    { data: announcements, error: announcementsError },
    { data: devotionals, count: devotionalCount, error: devotionalsError },
    { data: livestreams, error: livestreamsError },
    { data: livestreamSettings, error: livestreamSettingsError },
  ] = await Promise.all([
    supabase
      .from("events")
      .select(
        "id, title, description, event_date, end_date, starts_at, ends_at, location, registration_enabled, registration_fields, registration_deadline",
      )
      .is("archived_at", null)
      .order("event_date", { ascending: true })
      .order("starts_at", { ascending: true }),
    supabase
      .from("worship_schedules")
      .select("id, day, time, service_name, note")
      .is("archived_at", null)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("announcements")
      .select(
        "id, title, body, pdf_path, pdf_name, slide_paths, slide_names, categories, background_path, created_at",
      )
      .is("archived_at", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("devotionals")
      .select("id, slug, title, bible_passage, published_at", { count: "exact" })
      .eq("status", "published")
      .order("is_featured", { ascending: false })
      .order("published_at", { ascending: false })
      .limit(12),
    supabase
      .from("livestreams")
      .select(
        "id, title, youtube_url, service_date, service_time, speaker, passage, is_live, is_published, duration_label, sort_order",
      )
      .is("archived_at", null)
      .order("service_date", { ascending: false, nullsFirst: false })
      .order("service_time", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("livestream_settings")
      .select("youtube_channel_url")
      .eq("id", true)
      .maybeSingle(),
  ]);

  if (eventsError) {
    throw new Error("Unable to load public events.", { cause: eventsError });
  }
  if (schedulesError && !isMissingWorshipSchedulesTable(schedulesError)) {
    throw new Error("Unable to load public worship schedules.", { cause: schedulesError });
  }
  if (announcementsError) {
    throw new Error("Unable to load public announcements.", {
      cause: announcementsError,
    });
  }
  if (devotionalsError) {
    throw new Error("Unable to load public devotionals.", { cause: devotionalsError });
  }
  if (livestreamsError && !isMissingLivestreamsTable(livestreamsError)) {
    throw new Error("Unable to load public livestreams.", { cause: livestreamsError });
  }
  if (livestreamSettingsError && !isMissingLivestreamsTable(livestreamSettingsError)) {
    throw new Error("Unable to load livestream settings.", {
      cause: livestreamSettingsError,
    });
  }

  const publicLivestreams = (livestreams ?? []).filter((stream) =>
    isStreamPubliclyVisible(stream),
  );

  let publicSchedules = schedules ?? [];
  if (schedulesError) {
    const { data: published, error } = await supabase.from("landing_page_published").select("content").eq("id", true).maybeSingle();
    if (error) throw new Error("Unable to load the published worship schedules.", { cause: error });
    const content = published?.content;
    const schedule = content && typeof content === "object" && !Array.isArray(content) ? content.schedule : null;
    const rows = schedule && typeof schedule === "object" && !Array.isArray(schedule) ? schedule.rows : undefined;
    const parsedRows = legacyScheduleRowsSchema.safeParse(rows ?? []);
    if (!parsedRows.success) throw new Error("Published worship schedules are invalid.", { cause: parsedRows.error });
    publicSchedules = parsedRows.data.map((row) => ({ id: row.id, day: row.day, time: row.time, service_name: row.serviceName, note: row.note }));
  }

  const storage = supabase.storage.from(announcementBucket);
  const publicAnnouncements: (PublicAnnouncement & { created_at: string; displayDate: string })[] =
    announcements.map((announcement) => ({
      id: announcement.id,
      title: announcement.title,
      body: announcement.body,
      presentation_name: announcement.pdf_name,
      presentation_type:
        announcement.pdf_path || announcement.slide_paths.length > 0
          ? getAnnouncementPresentationType(
              announcement.pdf_path,
              announcement.slide_paths,
            )
          : null,
      presentation_url: announcement.pdf_path
        ? storage.getPublicUrl(announcement.pdf_path).data.publicUrl
        : null,
      slide_names: announcement.slide_names,
      slide_urls: announcement.slide_paths.map(
        (path) => storage.getPublicUrl(path).data.publicUrl,
      ),
      categories: announcement.categories,
      background_url: announcement.background_path
        ? storage.getPublicUrl(announcement.background_path).data.publicUrl
        : null,
      created_at: announcement.created_at,
      displayDate: formatAnnouncementDate(announcement.created_at),
    }));
  return {
    events,
    schedules: publicSchedules,
    publicAnnouncements,
    devotionals: devotionals ?? [],
    devotionalCount,
    livestreams: publicLivestreams,
    livestreamChannelUrl: livestreamSettings?.youtube_channel_url ?? "",
    turnstileSiteKey,
    today: new Date().toISOString().slice(0, 10),
  };
}

export async function getLandingPageImageUrls(content: LandingPageContent): Promise<Record<string, string | null>> {
  const supabase = await createClient();
  const imageUrl = (path: string | null) =>
    path
      ? supabase.storage.from("landing-page-images").getPublicUrl(path).data.publicUrl
      : null;

  return {
    hero: imageUrl(content.hero.image.path),
    welcome: imageUrl(content.welcome.image.path),
    "header-logo": imageUrl(content.header.logo.path),
    "about:whoWeAre": imageUrl(content.about.whoWeAre.photo.path),
    ...Object.fromEntries(
      content.about.leaders.map((leader) => [
        "about:leader:" + leader.id,
        imageUrl(leader.photo.path),
      ]),
    ),
    ...Object.fromEntries(
      landingPageSectionKeys.map((section) => [
        "background:" + section,
        imageUrl(content.sectionBackgrounds[section].image.path),
      ]),
    ),
    ...Object.fromEntries(
      landingPageContactKeys.map((field) => [
        "contact:" + field,
        imageUrl(content.contact.appearance[field].image.path),
      ]),
    ),
  };
}

