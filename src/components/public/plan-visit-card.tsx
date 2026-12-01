"use client";

import { useState, type KeyboardEvent } from "react";
import { CalendarPlus, ExternalLink, MapPin } from "lucide-react";
import type { LandingPageContent } from "@/lib/landing-page";
import { buildServiceIcs, getNextServiceOccurrence } from "@/lib/service-countdown";

type PlanVisitCardProps = {
  planVisit: LandingPageContent["hero"]["planVisit"];
  contact: LandingPageContent["contact"];
  serviceDay: string;
  serviceTime: string;
  liveStreamUrl: string;
  channelUrl: string;
};

function hasOptionContent(option: {
  when: string;
  where: string;
  expect: string;
}): boolean {
  return Boolean(option.when.trim() || option.where.trim() || option.expect.trim());
}

export function PlanVisitCard({
  planVisit,
  contact,
  serviceDay,
  serviceTime,
  liveStreamUrl,
  channelUrl,
}: PlanVisitCardProps) {
  const inPersonWhere = planVisit.inPerson.where.trim() || contact.address.trim();
  const inPersonHref = planVisit.inPerson.buttonUrl.trim() || contact.mapUrl.trim();
  const onlineHref =
    planVisit.online.buttonUrl.trim() ||
    liveStreamUrl.trim() ||
    channelUrl.trim();

  const showInPerson = hasOptionContent({
    when: planVisit.inPerson.when,
    where: inPersonWhere,
    expect: planVisit.inPerson.expect,
  });
  const showOnline = hasOptionContent(planVisit.online);

  const [selectedTab, setSelectedTab] = useState<"inPerson" | "online">(
    showInPerson ? "inPerson" : "online",
  );

  if (!showInPerson && !showOnline) {
    return null;
  }

  const activeMode =
    selectedTab === "inPerson" && showInPerson
      ? "inPerson"
      : showOnline
        ? "online"
        : "inPerson";

  const nextService = getNextServiceOccurrence(serviceDay, serviceTime);

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!showInPerson || !showOnline) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      setSelectedTab((prev) => (prev === "inPerson" ? "online" : "inPerson"));
    }
  }

  function handleDownloadIcs() {
    if (!nextService) return;
    const location = activeMode === "inPerson" ? inPersonWhere : onlineHref;
    const description =
      activeMode === "inPerson"
        ? planVisit.inPerson.expect
        : planVisit.online.expect;
    const ics = buildServiceIcs({
      title: planVisit.heading || "Sunday Worship Service",
      location,
      description,
      startMs: nextService.targetMs,
    });
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sunday-service.ics";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const rows =
    activeMode === "inPerson"
      ? [
          { label: "When", value: planVisit.inPerson.when },
          { label: "Where", value: inPersonWhere },
          { label: "Expect", value: planVisit.inPerson.expect },
        ]
      : [
          { label: "When", value: planVisit.online.when },
          { label: "Where", value: planVisit.online.where },
          { label: "Expect", value: planVisit.online.expect },
        ];

  const primaryLabel =
    activeMode === "inPerson"
      ? planVisit.inPerson.buttonLabel.trim() || "Get directions"
      : planVisit.online.buttonLabel.trim() || "Watch on YouTube";
  const primaryHref = activeMode === "inPerson" ? inPersonHref : onlineHref;
  const isExternal = /^https?:\/\//i.test(primaryHref);

  return (
    <div
      className="scroll-mt-24 rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-lg"
      id="plan-visit"
    >
      <h2 className="text-lg font-semibold tracking-tight">
        {planVisit.heading || "Plan your visit"}
      </h2>

      {showInPerson && showOnline && (
        <div
          aria-label="Visit options"
          className="mt-4 grid grid-cols-2 rounded-xl border border-border bg-muted p-1"
          role="tablist"
        >
          <button
            aria-selected={activeMode === "inPerson"}
            className={`min-h-9 rounded-lg px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              activeMode === "inPerson"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
            id="plan-visit-tab-inperson"
            onClick={() => setSelectedTab("inPerson")}
            onKeyDown={handleTabKeyDown}
            role="tab"
            type="button"
          >
            In person
          </button>
          <button
            aria-selected={activeMode === "online"}
            className={`min-h-9 rounded-lg px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              activeMode === "online"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
            id="plan-visit-tab-online"
            onClick={() => setSelectedTab("online")}
            onKeyDown={handleTabKeyDown}
            role="tab"
            type="button"
          >
            Online
          </button>
        </div>
      )}

      <dl
        aria-labelledby={
          showInPerson && showOnline
            ? activeMode === "inPerson"
              ? "plan-visit-tab-inperson"
              : "plan-visit-tab-online"
            : undefined
        }
        className="mt-5 divide-y divide-border text-sm"
        role="tabpanel"
      >
        {rows
          .filter((row) => row.value.trim())
          .map((row) => (
            <div className="grid grid-cols-[4.5rem_1fr] gap-3 py-3 first:pt-0 last:pb-0" key={row.label}>
              <dt className="font-medium text-brand">{row.label}</dt>
              <dd className="text-muted-foreground">{row.value}</dd>
            </div>
          ))}
      </dl>

      {(primaryHref || nextService) && (
        <div className="mt-6 flex flex-wrap gap-2.5">
          {primaryHref && (
            <a
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              href={primaryHref}
              rel={isExternal ? "noopener noreferrer" : undefined}
              target={isExternal ? "_blank" : undefined}
            >
              {activeMode === "inPerson" ? (
                <MapPin aria-hidden="true" className="size-4" />
              ) : (
                <ExternalLink aria-hidden="true" className="size-4" />
              )}
              {primaryLabel}
            </a>
          )}
          {nextService && (
            <button
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              onClick={handleDownloadIcs}
              type="button"
            >
              <CalendarPlus aria-hidden="true" className="size-4" />
              Add to calendar
            </button>
          )}
        </div>
      )}
    </div>
  );
}
