"use client";
import { BookOpenText, CalendarDays, Clock3, Cross, ArrowUpRight, MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { cn } from "cn";
import type { CSSProperties } from "react";
import { formatEventDateRange, formatEventTime } from "@/lib/events";
import { getAnnouncementCategoryLabel } from "@/lib/announcements";
import { parseRegistrationFields } from "@/lib/registration";
import { getLandingPageFontFamily, getLandingPageTypographyStyleVariables, landingPageContactKeys, type LandingPageBackgroundStyleVariables, type LandingPageSectionKey, type LandingPageTypographyStyleVariables, type LandingPageContent, type ScheduleTextStyle } from "@/lib/landing-page";
import type { getLandingPageData } from "@/lib/landing-page-data";
import { ContactDetails } from "@/components/public/contact-details";
import { LivestreamSlider } from "@/components/public/livestream-slider";
import { RegistrationForm } from "@/components/public/registration-form";
import { AnnouncementViewer } from "@/components/public/announcement-viewer";

type Props = { landingPage: LandingPageContent; imageUrls: Record<string, string | null>; data: Awaited<ReturnType<typeof getLandingPageData>>; show?: string };
export function LandingPageView({ landingPage, imageUrls, data, show }: Props) {
  const { events, schedules, publicAnnouncements, devotionals, devotionalCount, livestreams, livestreamChannelUrl, turnstileSiteKey, today } = data;
  const params = { show };
  const sortedAnnouncements = [...publicAnnouncements].sort((a, b) => {
    if (a.id === landingPage.announcements.pinnedId) return -1;
    if (b.id === landingPage.announcements.pinnedId) return 1;
    return 0;
  });
  const visibleAnnouncements =
    params.show === "announcements"
      ? sortedAnnouncements
      : sortedAnnouncements.slice(0, landingPage.announcements.count);
  const announcementCardSize = (id: string) => {
    const individual = landingPage.announcements.individualCardSizes[id];
    return {
      width: individual?.width ?? landingPage.announcements.cardSize.width,
      height: individual?.height ?? landingPage.announcements.cardSize.height,
    };
  };
  const customAnnouncementWidth = visibleAnnouncements.some((announcement) => announcementCardSize(announcement.id).width !== null);
  const customAnnouncementHeight = visibleAnnouncements.some((announcement) => announcementCardSize(announcement.id).height !== null);
  const visibleEvents =
    params.show === "events"
      ? events
      : events.slice(0, landingPage.events.count);
  const publicDevotionals = devotionals.slice(0, landingPage.devotionals.count);
  const imageUrl = (slot: string, path: string | null) => path ? imageUrls[slot] ?? null : null;
  const sectionBackgroundStyle = (
    section: LandingPageSectionKey,
  ): CSSProperties & LandingPageBackgroundStyleVariables & LandingPageTypographyStyleVariables => {
    const background = landingPage.sectionBackgrounds[section];
    const url = imageUrl(`background:${section}`, background.image.path);
    return {
      "--landing-section-background-image": url ? `url("${url}")` : "none",
      "--landing-section-background-opacity": background.imageOpacity / 100,
      "--landing-section-background-blur": `${background.imageBlur}px`,
      backgroundColor: background.color || undefined,
      minHeight: background.minHeight || undefined,
      color: background.textColor || undefined,
      textAlign: background.textAlign === "inherit" ? undefined : background.textAlign,
      fontFamily: getLandingPageFontFamily(background.fontFamily),
      ...getLandingPageTypographyStyleVariables(background.fontSizeScale),
    };
  };
  const sectionTypographyAttributes = (section: LandingPageSectionKey) => {
    const appearance = landingPage.sectionBackgrounds[section];
    return {
      "data-section-text-align": appearance.textAlign === "inherit" ? undefined : "true",
      "data-section-font-family": appearance.fontFamily === "inherit" ? undefined : "true",
      "data-section-font-size": appearance.fontSizeScale === 100 ? undefined : "true",
    };
  };
  const sectionContentStyle = (section: LandingPageSectionKey): CSSProperties => ({
    paddingBlock: landingPage.sectionBackgrounds[section].paddingY ?? undefined,
  });
  const scheduleTextStyle = (style: ScheduleTextStyle, fallback?: ScheduleTextStyle): CSSProperties => {
    const textColor = style.textColor || fallback?.textColor;
    const textAlign = style.textAlign !== "inherit" ? style.textAlign : fallback?.textAlign;
    const fontFamily = style.fontFamily !== "inherit" ? style.fontFamily : fallback?.fontFamily;
    const fontSizeScale = style.fontSizeScale ?? fallback?.fontSizeScale;
    return {
      color: textColor || (landingPage.sectionBackgrounds.schedule.textColor ? "inherit" : undefined),
      textAlign: textAlign && textAlign !== "inherit" ? textAlign : undefined,
      fontFamily: fontFamily ? getLandingPageFontFamily(fontFamily) : undefined,
      ...(fontSizeScale != null ? getLandingPageTypographyStyleVariables(fontSizeScale) : {}),
    };
  };
  const heroImageUrl = imageUrl("hero", landingPage.hero.image.path);
  const welcomeImageUrl = imageUrl("welcome", landingPage.welcome.image.path);
  const hasHero =
    landingPage.visibility.hero &&
    Boolean(
      landingPage.hero.headline ||
        landingPage.hero.subtext ||
        heroImageUrl ||
        landingPage.hero.buttons.length,
    );
  const hasWelcome =
    landingPage.visibility.welcome &&
    Boolean(landingPage.welcome.text || welcomeImageUrl);
  const hasSchedule =
    landingPage.visibility.schedule && schedules.length > 0;
  const hasLivestream =
    landingPage.visibility.livestream && landingPage.livestream.itemsToShow > 0 && livestreams.length > 0;
  const hasAnnouncements =
    landingPage.visibility.announcements && publicAnnouncements.length > 0;
  const hasEvents = landingPage.visibility.events && events.length > 0;
  const hasDevotionals =
    landingPage.visibility.devotionals && publicDevotionals.length > 0;
  const hasContact =
    landingPage.visibility.contact &&
    Boolean(
      landingPage.contact.address ||
        landingPage.contact.phone ||
        landingPage.contact.email ||
        landingPage.contact.facebookUrl ||
        landingPage.contact.mapUrl,
    );

  return (
    <main className="flex flex-col">
      {hasHero && <section
        id="landing-page"
        className="relative isolate overflow-hidden bg-brand text-white"
        data-section-background={landingPage.sectionBackgrounds.hero.image.path ? "true" : undefined}
        data-section-custom-text={landingPage.sectionBackgrounds.hero.textColor ? "true" : undefined}
        {...sectionTypographyAttributes("hero")}
        style={{ order: landingPage.sectionOrder.indexOf("hero"), ...sectionBackgroundStyle("hero") }}
      >
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_75%_15%,rgba(147,197,190,0.2),transparent_38%),linear-gradient(125deg,transparent_45%,rgba(10,31,38,0.32))]" />
        <div
          className={`mx-auto grid max-w-7xl items-center gap-14 px-6 py-24 sm:px-10 lg:px-12 lg:py-32 ${heroImageUrl ? "lg:grid-cols-[1.15fr_0.85fr]" : ""}`}
          style={{ minHeight: landingPage.sectionBackgrounds.hero.minHeight || undefined, ...sectionContentStyle("hero") }}
        >
          <div className="max-w-2xl">
            <h1 className="text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl lg:text-7xl">
              {landingPage.hero.headline}
            </h1>
            {landingPage.hero.subtext && (
              <p className="mt-6 max-w-xl text-base leading-7 text-white/75 sm:text-lg sm:leading-8">
                {landingPage.hero.subtext}
              </p>
            )}
            {landingPage.hero.buttons.length > 0 && (
              <div className="mt-9 flex flex-wrap gap-3">
              {landingPage.hero.buttons.map((button, index) => (
                <Link
                  className={
                    index === 0
                      ? "inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-brand transition-colors hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                      : "inline-flex min-h-12 items-center rounded-full border border-white/35 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                  }
                  href={button.url}
                  key={`${button.label}-${index}`}
                >
                  {button.label}
                  {index === 0 && <ArrowUpRight aria-hidden="true" className="size-4" />}
                </Link>
              ))}
              </div>
            )}
          </div>

          {heroImageUrl && (
            <div className="relative hidden min-h-80 overflow-hidden rounded-[2rem] border border-white/15 bg-white/5 shadow-2xl shadow-black/10 lg:block">
              <Image
                alt={landingPage.hero.image.alt}
                className="object-cover"
                fill
                sizes="(min-width: 1024px) 40vw, 100vw"
                src={heroImageUrl}
                unoptimized
              />
            </div>
          )}
        </div>
      </section>}

      {hasWelcome && (
        <section
          aria-labelledby="welcome-heading"
          className="w-full"
          data-section-background={landingPage.sectionBackgrounds.welcome.image.path ? "true" : undefined}
          data-section-custom-text={landingPage.sectionBackgrounds.welcome.textColor ? "true" : undefined}
          {...sectionTypographyAttributes("welcome")}
          id="welcome"
          style={{ order: landingPage.sectionOrder.indexOf("welcome"), ...sectionBackgroundStyle("welcome") }}
        >
          <div className={`mx-auto grid max-w-7xl gap-8 px-6 py-16 sm:px-10 lg:items-center lg:px-12 ${welcomeImageUrl ? "lg:grid-cols-2" : ""}`} style={sectionContentStyle("welcome")}>
            <div>
              <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl" id="welcome-heading">
                Welcome
              </h2>
              {landingPage.welcome.text && (
                <p className="mt-4 whitespace-pre-line text-base leading-7 text-muted-foreground">
                  {landingPage.welcome.text}
                </p>
              )}
            </div>
            {welcomeImageUrl && (
              <div className="relative min-h-64 overflow-hidden rounded-[2rem] border border-border bg-card">
                <Image
                  alt={landingPage.welcome.image.alt}
                  className="object-cover"
                  fill
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  src={welcomeImageUrl}
                  unoptimized
                />
              </div>
            )}
          </div>
        </section>
      )}

      {hasSchedule && (
        <section
          aria-labelledby="worship-schedule-heading"
          className="w-full"
          data-section-background={landingPage.sectionBackgrounds.schedule.image.path ? "true" : undefined}
          data-section-custom-text={landingPage.sectionBackgrounds.schedule.textColor ? "true" : undefined}
          {...sectionTypographyAttributes("schedule")}
          id="schedules"
          style={{ order: landingPage.sectionOrder.indexOf("schedule"), ...sectionBackgroundStyle("schedule") }}
        >
          <div className="mx-auto w-full max-w-7xl px-6 py-16 sm:px-10 lg:px-12" style={sectionContentStyle("schedule")}>
            <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl" data-schedule-typography id="worship-schedule-heading" style={scheduleTextStyle(landingPage.schedule.appearance.title)}>
              {landingPage.schedule.title}
            </h2>
            {landingPage.schedule.intro && <p className="mt-3 text-base leading-7 text-muted-foreground" data-schedule-typography style={scheduleTextStyle(landingPage.schedule.appearance.intro)}>{landingPage.schedule.intro}</p>}
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(params.show === "schedules" ? schedules : schedules.slice(0, landingPage.schedule.count)).map((row) => (
                <article className="rounded-2xl border border-border bg-card p-6" data-schedule-typography data-schedule-custom-text={landingPage.schedule.appearance.individualCards[row.id]?.textColor || landingPage.schedule.appearance.cards.textColor ? "true" : undefined} key={row.id} style={scheduleTextStyle(landingPage.schedule.appearance.individualCards[row.id] ?? landingPage.schedule.appearance.cards, landingPage.schedule.appearance.cards)}>
                  <p className="text-sm font-medium text-brand">{row.day}</p>
                  <h3 className="mt-2 text-lg font-semibold tracking-tight">{row.service_name}</h3>
                  <p className="mt-2 inline-flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock3 aria-hidden="true" className="size-4 shrink-0" />
                    {row.time}
                  </p>
                  {row.note && (
                    <p className="mt-3 whitespace-pre-line text-sm leading-6 text-muted-foreground">
                      {row.note}
                    </p>
                  )}
                </article>
              ))}
            </div>
            {params.show !== "schedules" && schedules.length > landingPage.schedule.count && (
              <p className="mt-6"><Link className="text-sm font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4" href="/?show=schedules#schedules">View all</Link></p>
            )}
          </div>
        </section>
      )}

      {hasLivestream && (
        <section
          aria-label="Livestreams and videos"
          className="w-full"
          data-section-background={landingPage.sectionBackgrounds.livestream.image.path ? "true" : undefined}
          data-section-custom-text={landingPage.sectionBackgrounds.livestream.textColor ? "true" : undefined}
          {...sectionTypographyAttributes("livestream")}
          id="livestream"
          style={{ order: landingPage.sectionOrder.indexOf("livestream"), ...sectionBackgroundStyle("livestream") }}
        >
          <div className="mx-auto w-full max-w-5xl px-6 py-8 sm:px-10 lg:px-12" style={sectionContentStyle("livestream")}>
            <LivestreamSlider channelUrl={livestreamChannelUrl} livestreams={livestreams} settings={landingPage.livestream} />
          </div>
        </section>
      )}

      {hasAnnouncements && <section
        aria-labelledby="announcements-heading"
        className="w-full"
        data-section-background={landingPage.sectionBackgrounds.announcements.image.path ? "true" : undefined}
        data-section-custom-text={landingPage.sectionBackgrounds.announcements.textColor ? "true" : undefined}
        {...sectionTypographyAttributes("announcements")}
        id="announcements"
        style={{ order: landingPage.sectionOrder.indexOf("announcements"), ...sectionBackgroundStyle("announcements") }}
      >
        <div className="mx-auto max-w-7xl px-6 py-16 sm:px-10 lg:px-12" style={sectionContentStyle("announcements")}>
          <div className="max-w-2xl">
          <h2
            className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
            id="announcements-heading"
          >
            {landingPage.announcements.title}
          </h2>
          {landingPage.announcements.intro && (
            <p className="mt-3 text-base leading-7 text-muted-foreground">
              {landingPage.announcements.intro}
            </p>
          )}
        </div>
          <div className={cn("mt-8 gap-6", customAnnouncementWidth ? "flex flex-wrap items-start" : "grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))]", !customAnnouncementWidth && (customAnnouncementHeight ? "items-start" : "items-stretch"))}>
            {visibleAnnouncements.map((announcement) => {
              const size = announcementCardSize(announcement.id);
              return (
              <div className="min-w-0" data-announcement-card key={announcement.id} style={customAnnouncementWidth ? { flex: size.width === null ? "1 1 280px" : `0 1 ${size.width}px`, maxWidth: "100%" } : undefined}>
              <AnnouncementViewer
                announcement={announcement}
              >
                <article className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-[transform,box-shadow] duration-200 group-hover/card:-translate-y-[3px] group-hover/card:shadow-[0_10px_24px_rgba(0,0,0,0.1)] motion-reduce:transition-none motion-reduce:group-hover/card:translate-y-0" style={size.height === null ? undefined : { height: size.height, minHeight: "min-content" }}>
                  <div className={cn("relative w-full overflow-hidden bg-brand/10", size.height === null ? "aspect-video shrink-0" : "min-h-12 flex-1")}>
                    {(announcement.background_url ||
                      announcement.slide_urls[0]) ? (
                      <>
                        <Image
                          alt=""
                          aria-hidden="true"
                          className="scale-125 object-cover blur-[20px]"
                          fill
                          sizes="(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 100vw"
                          src={
                            announcement.background_url ??
                            announcement.slide_urls[0]
                          }
                          unoptimized
                        />
                        <Image
                          alt={`${announcement.title} announcement flyer`}
                          className="object-contain transition-transform duration-200 group-hover/card:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover/card:scale-100"
                          fill
                          sizes="(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 100vw"
                          src={
                            announcement.background_url ??
                            announcement.slide_urls[0]
                          }
                          unoptimized
                        />
                      </>
                    ) : (
                      <div className="flex size-full items-center justify-center">
                        <Cross
                          aria-hidden="true"
                          className="size-8 text-brand/35"
                          strokeWidth={1.5}
                        />
                      </div>
                    )}
                    {announcement.categories.length > 0 && (
                      <div className="absolute inset-x-0 top-0 z-10 flex flex-wrap gap-2 p-3">
                        {announcement.categories.map((category) => (
                          <span
                            className="rounded-full bg-card/95 px-3 py-1 text-[11px] font-medium text-brand shadow-sm"
                            key={category}
                          >
                            {getAnnouncementCategoryLabel(category)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className={cn("flex flex-col p-4", size.height === null ? "flex-1" : "shrink-0")}>
                    <p className="text-xs font-medium text-brand">
                      {announcement.displayDate}
                    </p>
                    <h3 className={cn("mt-2 line-clamp-2 text-lg font-bold leading-7 tracking-tight", size.height === null && "min-h-14")}>
                      {announcement.title}
                    </h3>
                    <p className={cn("mt-2 line-clamp-2 whitespace-pre-line text-[15px] leading-6 text-muted-foreground", size.height === null && "min-h-12")}>
                      {announcement.body}
                    </p>
                    <p className="mt-auto pt-2 text-sm font-medium text-brand">
                      Read more →
                    </p>
                  </div>
                </article>
              </AnnouncementViewer>
              </div>
            ); })}
          </div>
        {params.show !== "announcements" &&
          publicAnnouncements.length > landingPage.announcements.count && (
          <div className="mt-8 text-right">
            <Link className="text-sm font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4" href="/?show=announcements#announcements">
              View all
            </Link>
          </div>
        )}
        </div>
      </section>}

      {hasEvents && <section
        aria-labelledby="upcoming-events-heading"
        className="w-full"
        data-section-background={landingPage.sectionBackgrounds.events.image.path ? "true" : undefined}
        data-section-custom-text={landingPage.sectionBackgrounds.events.textColor ? "true" : undefined}
        {...sectionTypographyAttributes("events")}
        id="events"
        style={{ order: landingPage.sectionOrder.indexOf("events"), ...sectionBackgroundStyle("events") }}
      >
        <div className="mx-auto max-w-7xl px-6 py-16 sm:px-10 lg:px-12" style={sectionContentStyle("events")}>
          <div className="max-w-2xl">
          <h2
            className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
            id="upcoming-events-heading"
          >
            {landingPage.events.title}
          </h2>
          {landingPage.events.intro && (
            <p className="mt-3 text-base leading-7 text-muted-foreground">
              {landingPage.events.intro}
            </p>
          )}
        </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visibleEvents.map((event) => (
              <article
                className="rounded-2xl border border-border bg-card p-6"
                key={event.id}
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/8 text-brand">
                    <CalendarDays aria-hidden="true" className="size-5" />
                  </span>
                  <div>
                    <p className="text-xs font-medium text-brand">
                      {formatEventDateRange(event.event_date, event.end_date)}
                    </p>
                    <h3 className="mt-1 text-lg font-semibold tracking-tight">
                      {event.title}
                    </h3>
                  </div>
                </div>
                <p className="mt-4 whitespace-pre-line text-sm leading-6 text-muted-foreground">
                  {event.description}
                </p>
                <div className="mt-5 flex flex-col gap-2 border-t border-border pt-4 text-sm text-muted-foreground">
                  <p className="inline-flex items-center gap-2">
                    <Clock3 aria-hidden="true" className="size-4 shrink-0" />
                    {formatEventTime(event.starts_at)}
                    {event.ends_at && ` – ${formatEventTime(event.ends_at)}`}
                  </p>
                  <p className="inline-flex items-center gap-2">
                    <MapPin aria-hidden="true" className="size-4 shrink-0" />
                    {event.location}
                  </p>
                </div>
                {event.registration_enabled && (
                  <RegistrationForm
                    deadline={event.registration_deadline}
                    eventId={event.id}
                    eventTitle={event.title}
                    fields={parseRegistrationFields(event.registration_fields)}
                    isClosed={
                      (event.end_date ?? event.event_date) <
                        today ||
                      (event.registration_deadline !== null &&
                        event.registration_deadline <
                          today)
                    }
                    siteKey={turnstileSiteKey}
                  />
                )}
              </article>
            ))}
          </div>
        {params.show !== "events" && events.length > landingPage.events.count && (
          <div className="mt-8 text-right">
            <Link className="text-sm font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4" href="/?show=events#events">
              View all
            </Link>
          </div>
        )}
        </div>
      </section>}

      {hasDevotionals && (
        <section
          aria-labelledby="devotionals-heading"
          className="w-full"
          data-section-background={landingPage.sectionBackgrounds.devotionals.image.path ? "true" : undefined}
          data-section-custom-text={landingPage.sectionBackgrounds.devotionals.textColor ? "true" : undefined}
          {...sectionTypographyAttributes("devotionals")}
          id="devotionals"
          style={{ order: landingPage.sectionOrder.indexOf("devotionals"), ...sectionBackgroundStyle("devotionals") }}
        >
          <div className="mx-auto w-full max-w-7xl px-6 py-16 sm:px-10 lg:px-12" style={sectionContentStyle("devotionals")}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl" id="devotionals-heading">
                Devotionals
              </h2>
            </div>
            <Link
              className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4"
              href="/devotionals"
            >
              View devotionals
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {publicDevotionals.map((devotional) => (
              <article className="rounded-2xl border border-border bg-card p-6" key={devotional.id}>
                <div className="flex size-10 items-center justify-center rounded-xl bg-brand/8 text-brand">
                  <BookOpenText aria-hidden="true" className="size-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold tracking-tight">
                  {devotional.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {devotional.bible_passage}
                </p>
                <Link
                  className="mt-5 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4"
                  href={`/devotionals/${devotional.slug}`}
                >
                  Read devotional
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </Link>
              </article>
            ))}
          </div>
          {(devotionalCount ?? 0) > publicDevotionals.length && (
            <p className="mt-6 text-right">
              <Link className="text-sm font-semibold text-brand underline-offset-4 hover:underline" href="/devotionals">
                View all devotionals
              </Link>
            </p>
          )}
          </div>
        </section>
      )}

      {hasContact && (
        <section
          aria-labelledby="contact-heading"
          className="w-full"
          data-section-background={landingPage.sectionBackgrounds.contact.image.path ? "true" : undefined}
          data-section-custom-text={landingPage.sectionBackgrounds.contact.textColor ? "true" : undefined}
          {...sectionTypographyAttributes("contact")}
          id="contact"
          style={{ order: landingPage.sectionOrder.indexOf("contact"), ...sectionBackgroundStyle("contact") }}
        >
          <div className="mx-auto w-full max-w-7xl px-6 py-16 sm:px-10 lg:px-12" style={sectionContentStyle("contact")}>
          <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl" id="contact-heading">
            Contact and location
          </h2>
          <ContactDetails
            contact={landingPage.contact}
            imageUrls={Object.fromEntries(landingPageContactKeys.map((field) => [
              `contact:${field}`,
              imageUrl(`contact:${field}`, landingPage.contact.appearance[field].image.path),
            ]))}
            sectionTextColor={landingPage.sectionBackgrounds.contact.textColor}
          />
          </div>
        </section>
      )}
    </main>
  );
}
