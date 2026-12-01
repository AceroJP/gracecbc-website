"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Cross } from "lucide-react";
import { cn } from "cn";
import {
  AnnouncementViewer,
  type PublicAnnouncement,
} from "@/components/public/announcement-viewer";
import { getAnnouncementCategoryLabel } from "@/lib/announcements";
import type { LandingPageContent } from "@/lib/landing-page";

export type HomepageAnnouncement = PublicAnnouncement & {
  created_at: string;
  displayDate: string;
};

type AnnouncementsSectionProps = {
  announcements: HomepageAnnouncement[];
  settings: LandingPageContent["announcements"];
  showAll: boolean;
};

export function AnnouncementsSection({
  announcements,
  settings,
  showAll,
}: AnnouncementsSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  const availableCategories = useMemo(() => {
    const seen = new Set<string>();
    for (const item of announcements) {
      for (const cat of item.categories) {
        seen.add(cat);
      }
    }
    return Array.from(seen);
  }, [announcements]);

  const sortedAnnouncements = useMemo(() => {
    return [...announcements].sort((a, b) => {
      if (a.id === settings.pinnedId) return -1;
      if (b.id === settings.pinnedId) return 1;
      return 0;
    });
  }, [announcements, settings.pinnedId]);

  const filteredAnnouncements = useMemo(() => {
    if (selectedCategory === "all") return sortedAnnouncements;
    return sortedAnnouncements.filter((item) =>
      item.categories.includes(selectedCategory),
    );
  }, [selectedCategory, sortedAnnouncements]);

  const visibleAnnouncements = showAll
    ? filteredAnnouncements
    : filteredAnnouncements.slice(0, settings.count);

  const announcementCardSize = (id: string) => ({
    width: settings.individualCardSizes[id]?.width ?? settings.cardSize.width,
    height: settings.individualCardSizes[id]?.height ?? settings.cardSize.height,
  });

  const customAnnouncementWidth = visibleAnnouncements.some(
    (announcement) => announcementCardSize(announcement.id).width !== null,
  );
  const customAnnouncementHeight = visibleAnnouncements.some(
    (announcement) => announcementCardSize(announcement.id).height !== null,
  );

  return (
    <>
      {settings.chipsEnabled && availableCategories.length > 0 && (
        <div
          aria-label="Filter announcements by category"
          className="mt-6 flex flex-wrap gap-2"
          role="group"
        >
          <button
            aria-pressed={selectedCategory === "all"}
            className={cn(
              "min-h-9 rounded-full border px-4 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              selectedCategory === "all"
                ? "border-brand bg-brand text-white"
                : "border-border bg-card text-foreground hover:bg-muted",
            )}
            onClick={() => setSelectedCategory("all")}
            type="button"
          >
            All
          </button>
          {availableCategories.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                aria-pressed={active}
                className={cn(
                  "min-h-9 rounded-full border px-4 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  active
                    ? "border-brand bg-brand text-white"
                    : "border-border bg-card text-foreground hover:bg-muted",
                )}
                key={category}
                onClick={() => setSelectedCategory(category)}
                type="button"
              >
                {getAnnouncementCategoryLabel(category)}
              </button>
            );
          })}
        </div>
      )}

      {visibleAnnouncements.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-border bg-card px-6 py-8 text-sm text-muted-foreground">
          No announcements match this category right now.
        </p>
      ) : (
        <div
          className={cn(
            "mt-8 gap-6",
            customAnnouncementWidth
              ? "flex flex-wrap items-start"
              : "grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))]",
            !customAnnouncementWidth &&
              (customAnnouncementHeight ? "items-start" : "items-stretch"),
          )}
        >
          {visibleAnnouncements.map((announcement) => {
            const size = announcementCardSize(announcement.id);
            return (
              <div
                className="min-w-0"
                data-announcement-card
                key={announcement.id}
                style={
                  customAnnouncementWidth
                    ? {
                        flex:
                          size.width === null
                            ? "1 1 280px"
                            : `0 1 ${size.width}px`,
                        maxWidth: "100%",
                      }
                    : undefined
                }
              >
                <AnnouncementViewer announcement={announcement}>
                  <article
                    className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-[transform,box-shadow] duration-200 group-hover/card:-translate-y-[3px] group-hover/card:shadow-[0_10px_24px_rgba(0,0,0,0.1)] motion-reduce:transition-none motion-reduce:group-hover/card:translate-y-0"
                    style={
                      size.height === null
                        ? undefined
                        : { height: size.height, minHeight: "min-content" }
                    }
                  >
                    <div
                      className={cn(
                        "relative w-full overflow-hidden bg-brand/10",
                        size.height === null
                          ? "aspect-video shrink-0"
                          : "min-h-12 flex-1",
                      )}
                    >
                      {announcement.background_url || announcement.slide_urls[0] ? (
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
                    <div
                      className={cn(
                        "flex flex-col p-4",
                        size.height === null ? "flex-1" : "shrink-0",
                      )}
                    >
                      <p className="text-xs font-medium text-brand">
                        {announcement.displayDate}
                      </p>
                      <h3
                        className={cn(
                          "mt-2 line-clamp-2 text-lg font-bold leading-7 tracking-tight",
                          size.height === null && "min-h-14",
                        )}
                      >
                        {announcement.title}
                      </h3>
                      <p
                        className={cn(
                          "mt-2 line-clamp-2 whitespace-pre-line text-[15px] leading-6 text-muted-foreground",
                          size.height === null && "min-h-12",
                        )}
                      >
                        {announcement.body}
                      </p>
                      <p className="mt-auto pt-2 text-sm font-medium text-brand">
                        Read more →
                      </p>
                    </div>
                  </article>
                </AnnouncementViewer>
              </div>
            );
          })}
        </div>
      )}

      {!showAll && filteredAnnouncements.length > settings.count && (
        <div className="mt-8 text-right">
          <Link
            className="text-sm font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4"
            href="/?show=announcements#announcements"
          >
            View all
          </Link>
        </div>
      )}
    </>
  );
}
