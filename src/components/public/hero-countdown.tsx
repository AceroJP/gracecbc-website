"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { getNextServiceOccurrence } from "@/lib/service-countdown";

type HeroCountdownProps = {
  isLive: boolean;
  countdownEnabled: boolean;
  serviceDay: string;
  serviceTime: string;
  countdownCaption: string;
  initialNowMs: number;
};

export function HeroCountdown({
  isLive,
  countdownEnabled,
  serviceDay,
  serviceTime,
  countdownCaption,
  initialNowMs,
}: HeroCountdownProps) {
  const [nowMs, setNowMs] = useState(initialNowMs);

  useEffect(() => {
    if (isLive || !countdownEnabled || !serviceDay || !serviceTime) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(interval);
  }, [isLive, countdownEnabled, serviceDay, serviceTime]);

  if (isLive) {
    return (
      <div
        aria-live="polite"
        className="mt-7 flex flex-wrap items-center gap-3"
      >
        <span className="inline-flex items-center gap-2 rounded-full bg-red-600 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-white shadow-sm">
          <span className="size-2 animate-pulse rounded-full bg-white motion-reduce:animate-none" />
          LIVE NOW
        </span>
        <Link
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-brand transition-colors hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          href="/#livestream"
        >
          Watch live
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    );
  }

  if (!countdownEnabled) return null;
  const countdown = getNextServiceOccurrence(serviceDay, serviceTime, nowMs);
  if (!countdown) return null;

  return (
    <div className="mt-7">
      <div className="inline-flex items-center gap-2.5">
        {[
          { label: "DAYS", value: countdown.days },
          { label: "HRS", value: countdown.hours },
          { label: "MIN", value: countdown.minutes },
        ].map((unit) => (
          <div
            className="flex min-w-16 flex-col items-center rounded-xl border border-white/20 bg-white/10 px-3 py-2 backdrop-blur-xs"
            key={unit.label}
          >
            <span className="text-2xl font-bold tabular-nums leading-tight">
              {unit.value}
            </span>
            <span className="mt-0.5 text-[10px] font-semibold tracking-wider text-white/75 uppercase">
              {unit.label}
            </span>
          </div>
        ))}
      </div>
      {countdownCaption && (
        <p className="mt-2.5 text-xs font-medium text-white/80">
          {countdownCaption}
        </p>
      )}
    </div>
  );
}
