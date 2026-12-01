import "server-only";

import { createClient } from "@/lib/supabase/server";
import { isMissingWorshipSchedulesTable } from "@/lib/worship-schedules";
import { isMissingLivestreamsTable, isStreamPubliclyVisible } from "@/lib/livestreams";
import type { PublicNavigationAvailability } from "@/lib/public-navigation";

export async function getPublicNavigationAvailability(): Promise<PublicNavigationAvailability> {
  const supabase = await createClient();

  const [
    { data: announcements, error: announcementsError },
    { data: events, error: eventsError },
    { data: schedules, error: schedulesError },
    { data: livestreams, error: livestreamsError },
  ] = await Promise.all([
    supabase.from("announcements").select("id").is("archived_at", null).limit(1),
    supabase.from("events").select("id, event_date, end_date").is("archived_at", null),
    supabase.from("worship_schedules").select("id").is("archived_at", null).limit(1),
    supabase
      .from("livestreams")
      .select("id, is_live, is_published, service_date, service_time")
      .is("archived_at", null),
  ]);

  if (announcementsError) {
    throw new Error("Unable to check announcements for navigation.", { cause: announcementsError });
  }
  if (eventsError) {
    throw new Error("Unable to check events for navigation.", { cause: eventsError });
  }

  let schedulesAvailable = false;
  if (!schedulesError) {
    schedulesAvailable = (schedules ?? []).length > 0;
  } else if (isMissingWorshipSchedulesTable(schedulesError)) {
    schedulesAvailable = false;
  } else {
    throw new Error("Unable to check schedules for navigation.", { cause: schedulesError });
  }

  let livestreamsAvailable = false;
  if (!livestreamsError) {
    livestreamsAvailable = (livestreams ?? []).some((stream) =>
      isStreamPubliclyVisible(stream),
    );
  } else if (isMissingLivestreamsTable(livestreamsError)) {
    livestreamsAvailable = false;
  } else {
    throw new Error("Unable to check livestreams for navigation.", { cause: livestreamsError });
  }

  const manilaToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
  }).format(new Date());
  const upcomingEventsAvailable = (events ?? []).some(
    (event) => (event.end_date ?? event.event_date) >= manilaToday,
  );

  return {
    announcements: (announcements ?? []).length > 0,
    events: upcomingEventsAvailable,
    schedules: schedulesAvailable,
    livestreams: livestreamsAvailable,
  };
}
