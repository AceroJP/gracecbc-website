"use client";

import {
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ListOrdered,
  Play,
  Share2,
  User,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getYouTubeVideoEmbedUrl, type LandingPageContent } from "@/lib/landing-page";
import {
  formatServiceDate,
  getYouTubeThumbnailUrl,
  isFutureServiceDateTime,
  parseServiceFlow,
  type Livestream,
} from "@/lib/livestreams";

export type PublicLivestream = Pick<
  Livestream,
  | "id"
  | "title"
  | "youtube_url"
  | "service_date"
  | "service_time"
  | "speaker"
  | "passage"
  | "passage_text"
  | "is_live"
  | "is_published"
  | "duration_label"
  | "service_flow"
  | "sort_order"
>;

const desktopQuery = "(min-width: 48rem)";

function subscribeToDesktopWidth(onChange: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function isDesktopWidth() {
  return window.matchMedia(desktopQuery).matches;
}

export function LivestreamSlider({
  settings,
  livestreams,
  channelUrl = "",
}: {
  settings: LandingPageContent["livestream"];
  livestreams: PublicLivestream[];
  channelUrl?: string;
}) {
  const [startIndex, setStartIndex] = useState(0);
  const [selectedStream, setSelectedStream] = useState<PublicLivestream | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [passageOpen, setPassageOpen] = useState(false);
  const isDesktop = useSyncExternalStore(
    subscribeToDesktopWidth,
    isDesktopWidth,
    () => false,
  );

  if (!livestreams.length) return null;

  // Featured stream: active live stream first, else first upcoming, else newest
  const liveStream = livestreams.find((stream) => stream.is_live);
  const upcomingStream = livestreams.find((stream) =>
    isFutureServiceDateTime(stream.service_date, stream.service_time),
  );
  const featured = liveStream ?? upcomingStream ?? livestreams[0];
  const featuredEmbedUrl = getYouTubeVideoEmbedUrl(featured.youtube_url);
  const isFeaturedUpcoming =
    !featured.is_live &&
    isFutureServiceDateTime(featured.service_date, featured.service_time);

  const serviceFlow = parseServiceFlow(featured.service_flow).filter(
    (seg) => seg.label.trim() && seg.time.trim(),
  );
  const hasPassageCard = Boolean(featured.passage.trim());
  const hasPassageText = Boolean(featured.passage_text.trim());
  const hasSideCards = hasPassageCard || serviceFlow.length > 0;

  // Past services carousel (excluding the featured stream)
  const pastStreams = livestreams
    .filter((stream) => stream.id !== featured.id)
    .slice(0, settings.itemsToShow);

  const visibleCount = isDesktop ? 3 : 1;
  const maxStart = Math.max(
    0,
    Math.floor((pastStreams.length - 1) / visibleCount) * visibleCount,
  );
  const currentIndex = Math.min(startIndex, maxStart);
  const visiblePast = pastStreams.slice(currentIndex, currentIndex + visibleCount);

  const cleanChannelUrl = channelUrl.trim().replace(/\/+$/, "");
  const fallbackLiveUrl = cleanChannelUrl ? `${cleanChannelUrl}/live` : featured.youtube_url;

  async function handleShare(stream: PublicLivestream) {
    try {
      const shareUrl = `${window.location.origin}/#livestream`;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(stream.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === stream.id ? null : current));
      }, 2000);
    } catch {
      // Ignore if clipboard is unavailable
    }
  }

  const selectedEmbedUrl = selectedStream
    ? getYouTubeVideoEmbedUrl(selectedStream.youtube_url)
    : null;

  return (
    <div className="flex w-full flex-col gap-10">
      {/* Section Header */}
      {(settings.title || settings.intro) && (
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.14em] text-brand uppercase">
            {featured.is_live
              ? "Live now"
              : isFeaturedUpcoming
                ? "Upcoming service"
                : "Latest service"}{" "}
            • {formatServiceDate(featured.service_date, featured.service_time)}
          </p>
          {settings.title && (
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              {settings.title}
            </h2>
          )}
          {settings.intro && (
            <p className="mt-2 text-base leading-7 text-muted-foreground">
              {settings.intro}
            </p>
          )}
        </div>
      )}

      {/* Featured Player Stage + Side Cards */}
      <div
        className={`grid grid-cols-1 gap-6 ${hasSideCards ? "lg:grid-cols-[1.35fr_0.65fr]" : ""}`}
      >
        <div className="w-full" style={{ maxWidth: hasSideCards ? undefined : settings.videoWidth }}>
          <div className="relative">
            {featuredEmbedUrl ? (
              <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-lg">
                <iframe
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="size-full"
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                  src={featuredEmbedUrl}
                  title={featured.title}
                />
              </div>
            ) : (
              <div className="flex aspect-video w-full items-center justify-center rounded-2xl border border-border bg-muted/40 p-6 text-center">
                <a
                  className="inline-flex min-h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-4"
                  href={fallbackLiveUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Watch livestream on YouTube
                </a>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {featured.is_live ? (
                <span
                  aria-live="polite"
                  className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold tracking-wide text-white shadow-sm"
                >
                  <span className="size-2 animate-pulse rounded-full bg-white motion-reduce:animate-none" />
                  LIVE NOW
                </span>
              ) : isFeaturedUpcoming ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1 text-xs font-semibold tracking-wide text-white">
                  <Calendar className="size-3.5" />
                  Upcoming
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                  Latest replay
                </span>
              )}
              <h3 className="text-lg font-semibold tracking-tight sm:text-xl">
                {featured.title}
              </h3>
            </div>

            {(featured.speaker || featured.passage) && (
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                {featured.speaker && (
                  <span className="inline-flex items-center gap-1.5">
                    <User className="size-3.5" />
                    {featured.speaker}
                  </span>
                )}
                {featured.passage && (
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen className="size-3.5" />
                    {featured.passage}
                  </span>
                )}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-white transition hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                href={featured.youtube_url || fallbackLiveUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                <ExternalLink className="size-3.5" />
                Watch on YouTube
              </a>
              {cleanChannelUrl && (
                <a
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-background/80 px-4 text-xs font-medium text-foreground transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  href={cleanChannelUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Subscribe
                </a>
              )}
              <button
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-background/80 px-4 text-xs font-medium text-foreground transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onClick={() => void handleShare(featured)}
                type="button"
              >
                {copiedId === featured.id ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    Link copied
                  </>
                ) : (
                  <>
                    <Share2 className="size-3.5" />
                    Share
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Side Cards: Today's passage & Service flow */}
        {hasSideCards && (
          <div className="flex flex-col gap-4">
            {hasPassageCard && (
              <div className="rounded-2xl border border-border bg-card p-5">
                {hasPassageText ? (
                  <>
                    <button
                      aria-expanded={passageOpen}
                      className="flex w-full items-start justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      onClick={() => setPassageOpen((open) => !open)}
                      type="button"
                    >
                      <div>
                        <p className="text-[11px] font-semibold tracking-wider text-brand uppercase">
                          Today&apos;s passage • {featured.passage}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {passageOpen
                            ? "Tap to hide verse text."
                            : "Tap to read along while you watch."}
                        </p>
                      </div>
                      <ChevronDown
                        aria-hidden="true"
                        className={`mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform ${
                          passageOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {passageOpen && (
                      <p className="mt-3 border-t border-border pt-3 whitespace-pre-line text-sm leading-6 text-foreground">
                        {featured.passage_text}
                      </p>
                    )}
                  </>
                ) : (
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-brand uppercase">
                      Today&apos;s passage
                    </p>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      {featured.passage}
                    </p>
                  </div>
                )}
              </div>
            )}

            {serviceFlow.length > 0 && (
              <div className="rounded-2xl border border-border bg-card p-5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-brand uppercase">
                  <ListOrdered aria-hidden="true" className="size-3.5" />
                  Service flow
                </p>
                <ol className="mt-3 flex flex-col gap-2 text-sm">
                  {serviceFlow.map((segment) => (
                    <li className="flex items-baseline gap-2.5" key={segment.id}>
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {segment.time}
                      </span>
                      <span className="text-foreground">{segment.label}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Past Services Carousel */}
      {pastStreams.length > 0 && (
        <div
          aria-label="Past Sunday services"
          aria-roledescription="carousel"
          className="w-full"
          role="region"
        >
          <div className="mb-4 flex items-center justify-between gap-4">
            <h3 className="text-lg font-semibold tracking-tight">Past Services</h3>
            {pastStreams.length > visibleCount && (
              <div className="flex gap-2">
                <button
                  aria-label="Previous services"
                  className="flex size-9 items-center justify-center rounded-full border border-border bg-background/80 text-foreground transition hover:bg-muted disabled:opacity-40"
                  disabled={currentIndex === 0}
                  onClick={() =>
                    setStartIndex(Math.max(0, currentIndex - visibleCount))
                  }
                  type="button"
                >
                  <ChevronLeft aria-hidden="true" className="size-4" />
                </button>
                <button
                  aria-label="Next services"
                  className="flex size-9 items-center justify-center rounded-full border border-border bg-background/80 text-foreground transition hover:bg-muted disabled:opacity-40"
                  disabled={currentIndex + visibleCount >= pastStreams.length}
                  onClick={() => setStartIndex(currentIndex + visibleCount)}
                  type="button"
                >
                  <ChevronRight aria-hidden="true" className="size-4" />
                </button>
              </div>
            )}
          </div>

          <div
            aria-live="polite"
            className="grid grid-cols-1 gap-5 md:grid-cols-3"
          >
            {visiblePast.map((stream) => {
              const thumbnail = getYouTubeThumbnailUrl(stream.youtube_url);
              return (
                <button
                  className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card text-left transition hover:border-brand/50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2"
                  key={stream.id}
                  onClick={() => setSelectedStream(stream)}
                  type="button"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-muted">
                    {thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        alt={stream.title}
                        className="size-full object-cover transition duration-300 group-hover:scale-105"
                        loading="lazy"
                        src={thumbnail}
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
                        Watch service
                      </div>
                    )}
                    {stream.duration_label && (
                      <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium text-white">
                        {stream.duration_label}
                      </span>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition group-hover:opacity-100">
                      <span className="flex size-12 items-center justify-center rounded-full bg-brand text-white shadow-lg">
                        <Play className="ml-0.5 size-5 fill-current" />
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-4">
                    <p className="text-xs text-muted-foreground">
                      {formatServiceDate(stream.service_date, stream.service_time)}
                    </p>
                    <h4 className="line-clamp-2 font-semibold leading-snug text-foreground">
                      {stream.title}
                    </h4>
                    {(stream.speaker || stream.passage) && (
                      <p className="mt-auto pt-1 text-xs text-muted-foreground">
                        {[stream.speaker, stream.passage]
                          .filter(Boolean)
                          .join(" • ")}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Past Service Video Lightbox Dialog */}
      <Dialog
        onOpenChange={(open) => {
          if (!open) setSelectedStream(null);
        }}
        open={Boolean(selectedStream)}
      >
        <DialogContent className="max-w-3xl">
          {selectedStream && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedStream.title}</DialogTitle>
                <DialogDescription>
                  {[
                    formatServiceDate(selectedStream.service_date, selectedStream.service_time),
                    selectedStream.speaker,
                    selectedStream.passage,
                  ]
                    .filter(Boolean)
                    .join(" • ")}
                </DialogDescription>
              </DialogHeader>
              {selectedEmbedUrl ? (
                <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
                  <iframe
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    className="size-full"
                    referrerPolicy="strict-origin-when-cross-origin"
                    src={selectedEmbedUrl}
                    title={selectedStream.title}
                  />
                </div>
              ) : (
                <a
                  className="inline-flex min-h-10 w-fit items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-white"
                  href={selectedStream.youtube_url}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <ExternalLink className="size-4" />
                  Watch on YouTube
                </a>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
