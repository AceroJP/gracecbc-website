"use client";

import {
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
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
  | "is_live"
  | "is_published"
  | "duration_label"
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
      {/* Featured Stream (Live / Upcoming / Latest) */}
      <div className="mx-auto w-full" style={{ maxWidth: settings.videoWidth }}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {featured.is_live ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold tracking-wide text-white shadow-sm">
                <span className="size-2 animate-pulse rounded-full bg-white motion-reduce:animate-none" />
                LIVE NOW
              </span>
            ) : isFeaturedUpcoming ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1 text-xs font-semibold tracking-wide text-white">
                <Calendar className="size-3.5" />
                UPCOMING
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                Latest Service
              </span>
            )}
            <span className="text-sm text-muted-foreground">
              {formatServiceDate(featured.service_date, featured.service_time)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-background/80 px-3.5 text-xs font-medium text-foreground transition hover:bg-muted"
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
            <a
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-background/80 px-3.5 text-xs font-medium text-foreground transition hover:bg-muted"
              href={featured.youtube_url || fallbackLiveUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              <ExternalLink className="size-3.5" />
              Watch on YouTube
            </a>
            {cleanChannelUrl && (
              <a
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-semibold text-white transition hover:bg-brand/90"
                href={cleanChannelUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                Subscribe
              </a>
            )}
          </div>
        </div>

        <h2 className="mb-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          {featured.title}
        </h2>

        {(featured.speaker || featured.passage) && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {featured.speaker && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted/70 px-3 py-1 text-xs font-medium text-foreground">
                <User className="size-3.5" />
                {featured.speaker}
              </span>
            )}
            {featured.passage && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted/70 px-3 py-1 text-xs font-medium text-foreground">
                <BookOpen className="size-3.5" />
                {featured.passage}
              </span>
            )}
          </div>
        )}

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
          <div className="py-4">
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
