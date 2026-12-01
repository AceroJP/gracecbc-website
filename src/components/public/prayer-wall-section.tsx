"use client";

import Script from "next/script";
import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Flag, Heart } from "lucide-react";
import {
  prayForRequestAction,
  reportPrayerRequestAction,
  submitPrayerRequestAction,
  type PrayerSubmissionState,
} from "@/app/(public)/prayer-actions";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { LandingPageContent } from "@/lib/landing-page";
import { formatRelativeTime } from "@/lib/prayer-requests";
import { cn } from "cn";

export type PublicPrayerRequest = {
  id: string;
  request_text: string;
  first_name: string;
  praying_count: number;
  created_at: string;
};

const initialState: PrayerSubmissionState = { status: "idle" };

function subscribePrayerStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("gcbc-prayer-updated", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("gcbc-prayer-updated", onChange);
  };
}

function getPrayedSet(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem("gcbc_prayed_ids");
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, boolean>)
      : {};
  } catch {
    return {};
  }
}

function PrayerTurnstile({
  siteKey,
  onToken,
  resetKey,
}: {
  siteKey: string;
  onToken: (token: string) => void;
  resetKey: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const turnstile = window.turnstile;
    if (!scriptReady || !container || !turnstile || widgetIdRef.current) return;

    widgetIdRef.current = turnstile.render(container, {
      sitekey: siteKey,
      action: "prayer_request",
      theme: "auto",
      callback: (token) => onToken(token),
      "expired-callback": () => onToken(""),
      "error-callback": () => onToken(""),
    });

    return () => {
      if (widgetIdRef.current) {
        turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [onToken, scriptReady, siteKey]);

  useEffect(() => {
    if (resetKey > 0 && widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [resetKey]);

  return (
    <>
      <Script
        onReady={() => setScriptReady(true)}
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
      />
      <div aria-label="Security verification" ref={containerRef} />
    </>
  );
}

export function PrayerWallSection({
  settings,
  requests,
  turnstileSiteKey,
  nowMs,
}: {
  settings: LandingPageContent["prayerWall"];
  requests: PublicPrayerRequest[];
  turnstileSiteKey: string | null;
  nowMs: number;
}) {
  const formId = useId();
  const [state, formAction, pending] = useActionState(
    submitPrayerRequestAction,
    initialState,
  );
  const [requestText, setRequestText] = useState("");
  const [firstName, setFirstName] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [token, setToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [countOverrides, setCountOverrides] = useState<Record<string, number>>({});
  const [reportedIds, setReportedIds] = useState<Record<string, boolean>>({});
  const [wallStatusMessage, setWallStatusMessage] = useState("");
  const prevStateRef = useRef(state);

  const prayedMapJson = useSyncExternalStore(
    subscribePrayerStorage,
    () => {
      try {
        return window.localStorage.getItem("gcbc_prayed_ids") ?? "{}";
      } catch {
        return "{}";
      }
    },
    () => "{}",
  );
  const prayedMap: Record<string, boolean> = (() => {
    try {
      const parsed = JSON.parse(prayedMapJson) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, boolean>)
        : {};
    } catch {
      return {};
    }
  })();

  useEffect(() => {
    if (prevStateRef.current === state) return;
    prevStateRef.current = state;

    if (state.status === "success") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRequestText("");
      setFirstName("");
      setIsPrivate(false);
      setToken("");
      setResetKey((k) => k + 1);
    } else if (state.status === "error") {
      setToken("");
      setResetKey((k) => k + 1);
    }
  }, [state]);

  const visibleRequests = requests.slice(0, settings.count);

  async function handlePray(request: PublicPrayerRequest) {
    if (prayedMap[request.id]) return;

    const current = countOverrides[request.id] ?? request.praying_count;
    setCountOverrides((prev) => ({ ...prev, [request.id]: current + 1 }));
    try {
      const next = { ...getPrayedSet(), [request.id]: true };
      window.localStorage.setItem("gcbc_prayed_ids", JSON.stringify(next));
      window.dispatchEvent(new Event("gcbc-prayer-updated"));
    } catch {
      // Ignore storage errors
    }

    const result = await prayForRequestAction(request.id);
    if (result.status === "success" && result.count !== null) {
      setCountOverrides((prev) => ({ ...prev, [request.id]: result.count! }));
      setWallStatusMessage("Prayer count updated.");
    } else if (result.status === "error") {
      setCountOverrides((prev) => ({ ...prev, [request.id]: current }));
      setWallStatusMessage(result.message);
    }
  }

  async function handleReport(requestId: string) {
    if (reportedIds[requestId]) return;
    setReportedIds((prev) => ({ ...prev, [requestId]: true }));
    const result = await reportPrayerRequestAction(requestId);
    setWallStatusMessage(result.message);
  }

  return (
    <div
      className={cn(
        "mt-8 grid gap-6",
        settings.showWall ? "lg:grid-cols-[0.95fr_1.05fr]" : "max-w-xl",
      )}
    >
      {/* Prayer Submission Form */}
      <form
        action={formAction}
        className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6"
      >
        <input aria-hidden="true" className="hidden" name="website" tabIndex={-1} type="text" />
        {turnstileSiteKey && (
          <input name="cf-turnstile-response" type="hidden" value={token} />
        )}

        <Field>
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor={`${formId}-text`}>
              How can we pray for you?
            </FieldLabel>
            <span className="text-xs text-muted-foreground tabular-nums">
              {requestText.length}/500
            </span>
          </div>
          <Textarea
            id={`${formId}-text`}
            maxLength={500}
            name="request_text"
            onChange={(e) => setRequestText(e.target.value)}
            placeholder="Share a prayer request..."
            required
            rows={4}
            value={requestText}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor={`${formId}-name`}>
            First name (optional)
          </FieldLabel>
          <Input
            id={`${formId}-name`}
            maxLength={60}
            name="first_name"
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="Optional"
            value={firstName}
          />
        </Field>

        <label
          className="inline-flex items-center gap-2.5 text-sm text-foreground"
          htmlFor={`${formId}-private`}
        >
          <input
            checked={isPrivate}
            className="size-4 accent-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            id={`${formId}-private`}
            name="is_private"
            onChange={(e) => setIsPrivate(e.target.checked)}
            type="checkbox"
          />
          Keep private (prayer team only)
        </label>

        {turnstileSiteKey && (
          <PrayerTurnstile
            onToken={setToken}
            resetKey={resetKey}
            siteKey={turnstileSiteKey}
          />
        )}

        <Button className="w-fit" disabled={pending} type="submit">
          {pending ? "Sending..." : "Send prayer request"}
        </Button>

        <div aria-live="polite">
          {state.status === "success" && (
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
              {state.message}
            </p>
          )}
          {state.status === "error" && (
            <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {state.message}
            </p>
          )}
        </div>
      </form>

      {/* Public Prayer Wall */}
      {settings.showWall && (
        <div className="flex flex-col gap-3">
          <div aria-live="polite" className="sr-only">
            {wallStatusMessage}
          </div>
          {visibleRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
              Shared prayer requests will appear here once approved.
            </div>
          ) : (
            visibleRequests.map((item) => {
              const count = countOverrides[item.id] ?? item.praying_count;
              const hasPrayed = Boolean(prayedMap[item.id]);
              const hasReported = Boolean(reportedIds[item.id]);

              return (
                <article
                  className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-5"
                  key={item.id}
                >
                  <p className="whitespace-pre-line text-sm leading-6 text-foreground">
                    {item.request_text}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {item.first_name ? `${item.first_name} • ` : ""}
                      {formatRelativeTime(item.created_at, nowMs)}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        aria-pressed={hasPrayed}
                        className={cn(
                          "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                          hasPrayed
                            ? "border-brand bg-brand/10 text-brand"
                            : "border-border bg-background text-foreground hover:bg-muted",
                        )}
                        disabled={hasPrayed}
                        onClick={() => void handlePray(item)}
                        type="button"
                      >
                        <Heart
                          aria-hidden="true"
                          className={cn("size-3.5", hasPrayed && "fill-current")}
                        />
                        {hasPrayed ? "Praying" : "I'm praying"}
                        {count > 0 && <span className="tabular-nums">({count})</span>}
                      </button>
                      <button
                        aria-label="Report prayer request"
                        className="inline-flex min-h-8 items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
                        disabled={hasReported}
                        onClick={() => void handleReport(item.id)}
                        type="button"
                      >
                        <Flag aria-hidden="true" className="size-3" />
                        {hasReported ? "Reported" : "Report"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
