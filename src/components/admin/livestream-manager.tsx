"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ExternalLink,
  ListOrdered,
  Pencil,
  Play,
  Plus,
  Radio,
  Trash2,
} from "lucide-react";
import Swal from "sweetalert2";
import {
  changeLivestreamAction,
  endLiveAction,
  fetchYoutubeOembedAction,
  goLiveAction,
  saveLivestreamDraftAction,
  saveLivestreamSettingsAction,
} from "@/app/admin/livestream/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getYouTubeVideoEmbedUrl } from "@/lib/landing-page";
import {
  formatServiceDate,
  getYouTubeThumbnailUrl,
  isFutureServiceDateTime,
  isValidYouTubeStreamUrl,
  parseServiceFlow,
  type Livestream,
  type ServiceFlowItem,
  validateServiceFlowOrder,
  youtubeChannelUrlSchema,
} from "@/lib/livestreams";

type ControlFormState = {
  id: string | null;
  youtube_url: string;
  title: string;
  service_date: string;
  service_time: string;
  speaker: string;
  passage: string;
  passage_text: string;
  service_flow: ServiceFlowItem[];
};

function emptyFormState(): ControlFormState {
  return {
    id: null,
    youtube_url: "",
    title: "",
    service_date: "",
    service_time: "",
    speaker: "",
    passage: "",
    passage_text: "",
    service_flow: [],
  };
}

function streamToFormState(stream: Livestream): ControlFormState {
  return {
    id: stream.id,
    youtube_url: stream.youtube_url,
    title: stream.title,
    service_date: stream.service_date ?? "",
    service_time: stream.service_time ?? "",
    speaker: stream.speaker ?? "",
    passage: stream.passage ?? "",
    passage_text: stream.passage_text ?? "",
    service_flow: parseServiceFlow(stream.service_flow),
  };
}

function pickInitialControlStream(streams: Livestream[]): Livestream | null {
  const active = streams.filter((s) => !s.archived_at);
  return (
    active.find((s) => s.is_live) ??
    active.find((s) => !s.is_published) ??
    active.find((s) => isFutureServiceDateTime(s.service_date, s.service_time)) ??
    null
  );
}

const Toast = Swal.mixin({
  toast: true,
  position: "bottom-end",
  showConfirmButton: false,
  timer: 4000,
  timerProgressBar: true,
});

export function LivestreamManager({
  livestreams: initialLivestreams,
  initialChannelUrl,
}: {
  livestreams: Livestream[];
  initialChannelUrl: string;
}) {
  const router = useRouter();
  const [optimisticStreams, setOptimisticStreams] = useState<Livestream[] | null>(null);
  const streams = optimisticStreams ?? initialLivestreams;
  const initialStream = pickInitialControlStream(initialLivestreams);

  const [form, setForm] = useState<ControlFormState>(() =>
    initialStream ? streamToFormState(initialStream) : emptyFormState(),
  );
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string>("");

  // YouTube validation & oEmbed state
  const [oembedStatus, setOembedStatus] = useState<
    "idle" | "checking" | "verified" | "warning"
  >(() =>
    initialStream && isValidYouTubeStreamUrl(initialStream.youtube_url)
      ? "verified"
      : "idle",
  );
  const [oembedMessage, setOembedMessage] = useState<string | null>(null);
  const [oembedThumb, setOembedThumb] = useState<string | null>(null);
  const [showEmbedPlayer, setShowEmbedPlayer] = useState(false);

  // Live toggle optimistic/busy state
  const [liveBusy, setLiveBusy] = useState(false);

  // Church YouTube channel URL setting
  const [channelUrl, setChannelUrl] = useState(initialChannelUrl);
  const [savedChannelUrl, setSavedChannelUrl] = useState(initialChannelUrl);
  const [channelSaving, setChannelSaving] = useState(false);
  const [channelError, setChannelError] = useState<string | null>(null);

  // Service flow collapsible state (collapsed & empty by default)
  const [flowExpanded, setFlowExpanded] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastLookupUrlRef = useRef<string>(initialStream?.youtube_url ?? "");

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const currentStream = form.id
    ? streams.find((s) => s.id === form.id && !s.archived_at) ?? null
    : null;
  const isLive = Boolean(currentStream?.is_live);
  const isUpcoming =
    !isLive && isFutureServiceDateTime(form.service_date, form.service_time);

  const trimmedUrl = form.youtube_url.trim();
  const urlIsValid = isValidYouTubeStreamUrl(trimmedUrl);
  const embedUrl = urlIsValid ? getYouTubeVideoEmbedUrl(trimmedUrl) : null;
  const previewThumbUrl =
    oembedThumb ?? (urlIsValid ? getYouTubeThumbnailUrl(trimmedUrl) : null);

  const flowValidationError = validateServiceFlowOrder(form.service_flow);

  // Past services: active streams that are published or in the past (not currently live), ordered by date descending
  const activeStreams = streams.filter((s) => !s.archived_at);
  const pastServices = activeStreams
    .filter(
      (s) =>
        !s.is_live &&
        (s.is_published ||
          (Boolean(s.service_date) &&
            !isFutureServiceDateTime(s.service_date, s.service_time))),
    )
    .sort((a, b) => {
      const dateA = `${a.service_date ?? "0000-00-00"}T${a.service_time || "00:00"}`;
      const dateB = `${b.service_date ?? "0000-00-00"}T${b.service_time || "00:00"}`;
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return b.created_at.localeCompare(a.created_at);
    });

  // Sunday checklist calculations (4 required + 1 optional)
  const hasLink = trimmedUrl.length > 0 && urlIsValid;
  const hasTitleAndDate = form.title.trim().length > 0 && form.service_date.trim().length > 0;
  const linkEmbeddable = urlIsValid && Boolean(embedUrl) && oembedStatus !== "idle";
  const hasChannelSaved =
    savedChannelUrl.trim().length > 0 &&
    youtubeChannelUrlSchema.safeParse(savedChannelUrl).success;
  const hasOptionalDetails =
    form.speaker.trim().length > 0 || form.passage.trim().length > 0;

  const checklistItems = [
    {
      id: "link",
      label: "YouTube link added",
      done: hasLink,
      required: true,
      targetId: "control-youtube-url",
    },
    {
      id: "title-date",
      label: "Service title and date set",
      done: hasTitleAndDate,
      required: true,
      targetId: form.title.trim() ? "control-service-date" : "control-title",
    },
    {
      id: "embeddable",
      label: "Link checked and embeddable",
      done: linkEmbeddable,
      required: true,
      targetId: "control-youtube-url",
    },
    {
      id: "channel",
      label: "Church YouTube channel URL saved",
      done: hasChannelSaved,
      required: true,
      targetId: "channel-url-input",
    },
    {
      id: "optional",
      label: "Speaker & scripture passage (optional)",
      done: hasOptionalDetails,
      required: false,
      targetId: "control-speaker",
    },
  ];
  const requiredItems = checklistItems.filter((i) => i.required);
  const readyCount = requiredItems.filter((i) => i.done).length;
  const totalRequired = requiredItems.length;

  async function persistDraft(nextForm: ControlFormState): Promise<string | null> {
    const flowErr = validateServiceFlowOrder(nextForm.service_flow);
    if (flowErr) {
      setSaveStatus("error");
      setSaveError(flowErr);
      return nextForm.id;
    }

    // Do not create a completely blank DB row if nothing was entered yet
    const hasAnyContent = Boolean(
      nextForm.id ||
        nextForm.youtube_url.trim() ||
        nextForm.title.trim() ||
        nextForm.service_date.trim() ||
        nextForm.service_time.trim() ||
        nextForm.speaker.trim() ||
        nextForm.passage.trim() ||
        nextForm.passage_text.trim() ||
        nextForm.service_flow.length > 0,
    );
    if (!hasAnyContent) return null;

    setSaveStatus("saving");
    setSaveError(null);

    const result = await saveLivestreamDraftAction({
      id: nextForm.id,
      title: nextForm.title,
      youtube_url: nextForm.youtube_url,
      service_date: nextForm.service_date,
      service_time: nextForm.service_time,
      speaker: nextForm.speaker,
      passage: nextForm.passage,
      passage_text: nextForm.passage_text,
      service_flow: nextForm.service_flow,
    });

    if (result.status === "error") {
      setSaveStatus("error");
      setSaveError(result.message);
      setAnnouncement(result.message);
      return nextForm.id;
    }

    setSaveStatus("saved");
    setAnnouncement("Draft saved.");
    setForm((prev) => (prev.id === result.id ? prev : { ...prev, id: result.id }));
    router.refresh();
    return result.id;
  }

  function scheduleDraftSave(nextForm: ControlFormState) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void persistDraft(nextForm);
    }, 350);
  }

  async function runYoutubeLookup(urlValue: string, currentTitle: string) {
    const clean = urlValue.trim();
    if (!clean) {
      setOembedStatus("idle");
      setOembedMessage(null);
      setOembedThumb(null);
      lastLookupUrlRef.current = "";
      return;
    }

    if (!isValidYouTubeStreamUrl(clean)) {
      setOembedStatus("warning");
      setOembedMessage("Enter a valid YouTube link (watch, youtu.be, live, or embed).");
      setOembedThumb(null);
      return;
    }

    if (clean === lastLookupUrlRef.current && oembedStatus === "verified") {
      return;
    }

    lastLookupUrlRef.current = clean;
    setOembedStatus("checking");
    setOembedMessage("Checking YouTube link...");

    const lookup = await fetchYoutubeOembedAction(clean);
    if (lookup.ok) {
      setOembedStatus("verified");
      setOembedMessage("Link works");
      setOembedThumb(lookup.thumbnailUrl || null);
      setAnnouncement("YouTube link verified.");

      // Pre-fill title if empty
      if (!currentTitle.trim() && lookup.title) {
        const updated = { ...form, youtube_url: clean, title: lookup.title };
        setForm(updated);
        scheduleDraftSave(updated);
      }
    } else {
      setOembedStatus("warning");
      setOembedMessage(lookup.message);
      setOembedThumb(null);
      setAnnouncement(lookup.message);
    }
  }

  function handleAddNewLivestream() {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setForm(emptyFormState());
    setSaveStatus("idle");
    setSaveError(null);
    setOembedStatus("idle");
    setOembedMessage(null);
    setOembedThumb(null);
    setShowEmbedPlayer(false);
    lastLookupUrlRef.current = "";
    setAnnouncement("Started a new empty livestream draft.");
    document.getElementById("control-youtube-url")?.focus();
  }

  function handleLoadIntoControlRoom(stream: Livestream) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setForm(streamToFormState(stream));
    setSaveStatus("idle");
    setSaveError(null);
    setOembedThumb(null);
    setShowEmbedPlayer(false);
    lastLookupUrlRef.current = stream.youtube_url;
    if (isValidYouTubeStreamUrl(stream.youtube_url)) {
      setOembedStatus("verified");
      setOembedMessage("Link works");
    } else {
      setOembedStatus("idle");
      setOembedMessage(null);
    }
    setAnnouncement(`Loaded "${stream.title || "draft"}" into the control room.`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleGoOrEndLive() {
    if (isLive && currentStream) {
      const confirmation = await Swal.fire({
        icon: "warning",
        title: "End live stream?",
        text: "The homepage will switch to the replay.",
        showCancelButton: true,
        confirmButtonText: "End live",
        cancelButtonText: "Keep live",
        confirmButtonColor: "#dc2626",
      });
      if (!confirmation.isConfirmed) return;

      const previousStreams = streams;
      setLiveBusy(true);
      // Optimistic update
      setOptimisticStreams(
        streams.map((s) =>
          s.id === currentStream.id ? { ...s, is_live: false, is_published: true } : s,
        ),
      );
      setAnnouncement("Ending live stream...");

      const result = await endLiveAction(currentStream.id);
      setLiveBusy(false);

      if (result.status === "error") {
        setOptimisticStreams(previousStreams);
        setAnnouncement(result.message);
        await Toast.fire({ icon: "error", title: result.message });
        return;
      }

      setOptimisticStreams(null);
      setAnnouncement(result.message);
      router.refresh();
      await Toast.fire({ icon: "success", title: "Live stream ended" });
      return;
    }

    // Going live
    if (!urlIsValid) {
      setOembedStatus("warning");
      setOembedMessage("Add a valid YouTube link before going live.");
      document.getElementById("control-youtube-url")?.focus();
      return;
    }
    if (!form.title.trim()) {
      setSaveStatus("error");
      setSaveError("Add a service title before going live.");
      document.getElementById("control-title")?.focus();
      return;
    }

    setLiveBusy(true);
    const savedId = await persistDraft(form);
    if (!savedId) {
      setLiveBusy(false);
      await Toast.fire({ icon: "error", title: "Could not save draft before going live." });
      return;
    }

    const previousStreams = streams;
    // Optimistic update
    const exists = streams.some((s) => s.id === savedId);
    const updated = streams.map((s) =>
      s.id === savedId
        ? { ...s, is_live: true, is_published: true }
        : { ...s, is_live: false },
    );
    setOptimisticStreams(
      exists
        ? updated
        : [
            {
              id: savedId,
              title: form.title,
              youtube_url: form.youtube_url,
              service_date: form.service_date || null,
              service_time: form.service_time,
              speaker: form.speaker,
              passage: form.passage,
              passage_text: form.passage_text,
              is_live: true,
              is_published: true,
              duration_label: "",
              service_flow: form.service_flow,
              sort_order: 0,
              archived_at: null,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            ...updated,
          ],
    );

    const result = await goLiveAction(savedId);
    setLiveBusy(false);

    if (result.status === "error") {
      setOptimisticStreams(previousStreams);
      setAnnouncement(result.message);
      await Toast.fire({ icon: "error", title: result.message });
      return;
    }

    setOptimisticStreams(null);
    setAnnouncement(result.message);
    router.refresh();
    await Toast.fire({ icon: "success", title: "Stream is now LIVE" });
  }

  async function handleSetPastLive(stream: Livestream) {
    if (!isValidYouTubeStreamUrl(stream.youtube_url) || !stream.title.trim()) {
      await Toast.fire({
        icon: "error",
        title: "This service needs a valid YouTube link and title before going live.",
      });
      return;
    }

    const previousStreams = streams;
    setLiveBusy(true);
    setOptimisticStreams(
      streams.map((s) =>
        s.id === stream.id
          ? { ...s, is_live: true, is_published: true }
          : { ...s, is_live: false },
      ),
    );
    setForm(streamToFormState(stream));

    const result = await goLiveAction(stream.id);
    setLiveBusy(false);

    if (result.status === "error") {
      setOptimisticStreams(previousStreams);
      await Toast.fire({ icon: "error", title: result.message });
      return;
    }

    setOptimisticStreams(null);
    setAnnouncement(`"${stream.title}" is now live.`);
    router.refresh();
    await Toast.fire({ icon: "success", title: "Stream is now LIVE" });
  }

  async function handleArchive(stream: Livestream) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Archive this service?",
      text: `"${stream.title || "Untitled service"}" will be removed from the public homepage.`,
      showCancelButton: true,
      confirmButtonText: "Archive",
      cancelButtonText: "Cancel",
    });
    if (!confirmation.isConfirmed) return;

    const previousStreams = streams;
    setOptimisticStreams(
      streams.map((s) =>
        s.id === stream.id
          ? { ...s, archived_at: new Date().toISOString(), is_live: false }
          : s,
      ),
    );
    if (form.id === stream.id) {
      setForm(emptyFormState());
    }

    const result = await changeLivestreamAction(stream.id, "archive");
    if (result.status === "error") {
      setOptimisticStreams(previousStreams);
      await Toast.fire({ icon: "error", title: result.message });
      return;
    }

    setOptimisticStreams(null);
    setAnnouncement("Service archived.");
    router.refresh();

    // Archive toast with Undo button
    const undoResult = await Swal.fire({
      toast: true,
      position: "bottom-end",
      icon: "info",
      title: "Service archived",
      showConfirmButton: true,
      confirmButtonText: "Undo",
      showCancelButton: false,
      timer: 6000,
      timerProgressBar: true,
    });

    if (undoResult.isConfirmed) {
      const restoreRes = await changeLivestreamAction(stream.id, "restore");
      if (restoreRes.status === "success") {
        setAnnouncement("Service restored.");
        router.refresh();
        await Toast.fire({ icon: "success", title: "Service restored" });
      } else {
        await Toast.fire({ icon: "error", title: restoreRes.message });
      }
    }
  }

  async function handleSaveChannelUrl() {
    const parsed = youtubeChannelUrlSchema.safeParse(channelUrl);
    if (!parsed.success) {
      setChannelError(parsed.error.issues[0]?.message ?? "Invalid YouTube channel URL.");
      return;
    }
    setChannelError(null);
    setChannelSaving(true);
    const result = await saveLivestreamSettingsAction(parsed.data);
    setChannelSaving(false);

    if (result.status === "error") {
      setChannelError(result.message);
      await Toast.fire({ icon: "error", title: result.message });
      return;
    }

    setSavedChannelUrl(parsed.data);
    setAnnouncement("Church YouTube channel URL saved.");
    router.refresh();
    await Toast.fire({ icon: "success", title: "Channel URL saved" });
  }

  function handleFlowChange(nextFlow: ServiceFlowItem[], saveNow = false) {
    const nextForm = { ...form, service_flow: nextFlow };
    setForm(nextForm);
    if (saveNow) {
      scheduleDraftSave(nextForm);
    }
  }

  function focusField(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus();
    }
  }

  return (
    <div className="mt-2 flex flex-col gap-6">
      {/* Screen reader status announcements */}
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>

      {/* 1. Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Livestream
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Run Sunday&apos;s stream from here. Changes appear on the public site instantly.
          </p>
        </div>
        <Button onClick={handleAddNewLivestream} type="button">
          <Plus data-icon="inline-start" />
          Add livestream
        </Button>
      </div>

      {/* 2. Control Room Card (55/45 split on desktop, stacked preview-first on mobile) */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left (~55% -> 7 cols): 16:9 Preview */}
          <div className="flex flex-col gap-3 lg:col-span-7">
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-muted">
              {/* Top-left Status Chip */}
              <div className="absolute left-3 top-3 z-10">
                {isLive ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold tracking-wide text-white shadow">
                    <span className="size-2 animate-pulse rounded-full bg-white motion-reduce:animate-none" />
                    LIVE NOW
                  </span>
                ) : isUpcoming ? (
                  <span className="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold tracking-wide text-blue-900 shadow-sm dark:bg-blue-950/90 dark:text-blue-100">
                    UPCOMING
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-zinc-800/85 px-3 py-1 text-xs font-semibold tracking-wide text-zinc-100 shadow-sm">
                    OFFLINE
                  </span>
                )}
              </div>

              {/* Video or Thumbnail Preview (embed loads on demand) */}
              {showEmbedPlayer && embedUrl ? (
                <iframe
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="size-full"
                  referrerPolicy="strict-origin-when-cross-origin"
                  src={embedUrl}
                  title={form.title || "Livestream preview"}
                />
              ) : previewThumbUrl ? (
                <div className="relative size-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    alt={form.title || "YouTube livestream preview"}
                    className="size-full object-cover"
                    src={previewThumbUrl}
                  />
                  {embedUrl && (
                    <button
                      aria-label="Load interactive YouTube player"
                      className="absolute inset-0 flex items-center justify-center bg-black/30 transition hover:bg-black/40 focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                      onClick={() => setShowEmbedPlayer(true)}
                      type="button"
                    >
                      <span className="inline-flex items-center gap-2 rounded-full bg-background/95 px-4 py-2 text-xs font-semibold text-foreground shadow-lg">
                        <Play className="size-4 fill-current" />
                        Load preview player
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex size-full flex-col items-center justify-center px-6 text-center">
                  <Radio className="mb-2 size-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-muted-foreground">
                    No livestream selected yet
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                    Paste a YouTube link on the right to preview what visitors will see.
                  </p>
                </div>
              )}

              {/* Subtle animated audio-bar strip when live (decorative only) */}
              {isLive && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex h-6 items-end justify-center gap-1 bg-gradient-to-t from-black/65 to-transparent px-4 pb-1.5"
                >
                  {[45, 80, 55, 95, 65, 85, 40, 75, 90, 50, 70, 60].map((height, idx) => (
                    <span
                      className="w-1 animate-pulse rounded-full bg-red-400/90 motion-reduce:animate-none"
                      key={idx}
                      style={{
                        height: `${height}%`,
                        animationDelay: `${idx * 90}ms`,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Preview of what visitors will see</span>
              <a
                className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4 hover:text-brand"
                href="/#livestream"
                rel="noopener noreferrer"
                target="_blank"
              >
                Open public page
                <ExternalLink className="size-3.5" />
              </a>
            </div>
          </div>

          {/* Right (~45% -> 5 cols): This Sunday fields + Go Live / End Live */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">This Sunday</h2>
              <span className="text-xs text-muted-foreground" aria-live="polite">
                {saveStatus === "saving" && "Saving..."}
                {saveStatus === "saved" && "Saved"}
                {saveStatus === "error" && (
                  <span className="text-destructive">{saveError ?? "Save failed"}</span>
                )}
              </span>
            </div>

            <div className="flex flex-col gap-3.5">
              <Field>
                <FieldLabel htmlFor="control-youtube-url">YouTube link</FieldLabel>
                <Input
                  id="control-youtube-url"
                  maxLength={2048}
                  onBlur={() => {
                    void runYoutubeLookup(form.youtube_url, form.title);
                    scheduleDraftSave(form);
                  }}
                  onChange={(e) => {
                    const value = e.target.value;
                    setShowEmbedPlayer(false);
                    setOembedThumb(null);
                    setForm((prev) => ({ ...prev, youtube_url: value }));
                    if (isValidYouTubeStreamUrl(value)) {
                      void runYoutubeLookup(value, form.title);
                    } else if (!value.trim()) {
                      setOembedStatus("idle");
                      setOembedMessage(null);
                    }
                  }}
                  placeholder="https://www.youtube.com/watch?v=..."
                  type="url"
                  value={form.youtube_url}
                />
                {oembedStatus === "verified" && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="size-3.5 shrink-0" />
                    {oembedMessage ?? "Link works"}
                  </p>
                )}
                {oembedStatus === "checking" && (
                  <p className="mt-1 text-xs text-muted-foreground">{oembedMessage}</p>
                )}
                {oembedStatus === "warning" && oembedMessage && (
                  <p className="mt-1 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    <span>{oembedMessage}</span>
                  </p>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="control-title">Service title</FieldLabel>
                <Input
                  id="control-title"
                  maxLength={200}
                  onBlur={() => scheduleDraftSave(form)}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="Sunday Morning Worship Service"
                  value={form.title}
                />
              </Field>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="control-service-date">Date</FieldLabel>
                  <Input
                    id="control-service-date"
                    onBlur={() => scheduleDraftSave(form)}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, service_date: e.target.value }))
                    }
                    type="date"
                    value={form.service_date}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="control-service-time">Time</FieldLabel>
                  <Input
                    id="control-service-time"
                    onBlur={() => scheduleDraftSave(form)}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, service_time: e.target.value }))
                    }
                    type="time"
                    value={form.service_time}
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="control-speaker">Speaker (optional)</FieldLabel>
                  <Input
                    id="control-speaker"
                    maxLength={150}
                    onBlur={() => scheduleDraftSave(form)}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, speaker: e.target.value }))
                    }
                    placeholder="Pastor ..."
                    value={form.speaker}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="control-passage">
                    Scripture passage (optional)
                  </FieldLabel>
                  <Input
                    id="control-passage"
                    maxLength={200}
                    onBlur={() => scheduleDraftSave(form)}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, passage: e.target.value }))
                    }
                    placeholder="John 3:16-21"
                    value={form.passage}
                  />
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor="control-passage-text">
                  Today&apos;s passage text (optional)
                </FieldLabel>
                <Textarea
                  id="control-passage-text"
                  maxLength={4000}
                  onBlur={() => scheduleDraftSave(form)}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, passage_text: e.target.value }))
                  }
                  placeholder="Paste the verse text if you want visitors to tap to read along"
                  rows={3}
                  value={form.passage_text}
                />
              </Field>
            </div>

            <div className="mt-1 flex flex-col gap-2">
              <Button
                className="w-full"
                disabled={liveBusy}
                onClick={() => void handleGoOrEndLive()}
                size="lg"
                type="button"
                variant={isLive ? "destructive" : "default"}
              >
                <Radio data-icon="inline-start" />
                {isLive ? "End live" : "Go live"}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                {isLive
                  ? "Ends the live broadcast and switches the public homepage to the replay."
                  : "Publishes this stream as LIVE NOW on the homepage and ends any other live stream."}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. Two Cards Below: Sunday Checklist (left, narrower) & Past Services (right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sunday Checklist + Channel URL Setting */}
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">Sunday checklist</CardTitle>
              <span className="text-xs font-medium text-muted-foreground">
                {readyCount} of {totalRequired} ready
              </span>
            </div>
            <div
              aria-label={`Sunday checklist progress: ${readyCount} of ${totalRequired} ready`}
              aria-valuemax={totalRequired}
              aria-valuemin={0}
              aria-valuenow={readyCount}
              className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
            >
              <div
                className="h-full bg-brand transition-all duration-300"
                style={{ width: `${(readyCount / totalRequired) * 100}%` }}
              />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <ul className="flex flex-col gap-2.5 text-sm">
              {checklistItems.map((item) => (
                <li key={item.id}>
                  <button
                    className="flex w-full items-center gap-2.5 rounded-md px-1 py-0.5 text-left transition hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2"
                    onClick={() => focusField(item.targetId)}
                    type="button"
                  >
                    {item.done ? (
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle className="size-4 shrink-0 text-muted-foreground" />
                    )}
                    <span
                      className={
                        item.done
                          ? "text-foreground"
                          : item.required
                            ? "font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-4"
                            : "text-muted-foreground"
                      }
                    >
                      {item.label}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="border-t border-border pt-4">
              <Field>
                <FieldLabel htmlFor="channel-url-input">
                  Church YouTube channel URL
                </FieldLabel>
                <div className="flex gap-2">
                  <Input
                    id="channel-url-input"
                    maxLength={2048}
                    onChange={(e) => {
                      setChannelUrl(e.target.value);
                      setChannelError(null);
                    }}
                    placeholder="https://www.youtube.com/@yourchurch"
                    type="url"
                    value={channelUrl}
                  />
                  <Button
                    disabled={channelSaving}
                    onClick={() => void handleSaveChannelUrl()}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    {channelSaving ? "Saving..." : "Save"}
                  </Button>
                </div>
                <FieldDescription>
                  Used for the public Subscribe button and /live fallback.
                </FieldDescription>
                {channelError && (
                  <p className="mt-1 text-xs text-destructive">{channelError}</p>
                )}
              </Field>
            </div>
          </CardContent>
        </Card>

        {/* Past Services */}
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Past services</CardTitle>
          </CardHeader>
          <CardContent>
            {pastServices.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No past services yet. Streams appear here after going live or once a
                service date has passed.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {pastServices.map((stream, index) => {
                  const thumb = getYouTubeThumbnailUrl(stream.youtube_url);
                  return (
                    <li
                      className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      key={stream.id}
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              alt={stream.title || "Service thumbnail"}
                              className="size-full object-cover"
                              loading="lazy"
                              src={thumb}
                            />
                          ) : (
                            <div className="flex size-full items-center justify-center text-[10px] text-muted-foreground">
                              No preview
                            </div>
                          )}
                          {stream.duration_label && (
                            <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[10px] font-medium text-white">
                              {stream.duration_label}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold">
                              {stream.title || "Untitled service"}
                            </p>
                            {index === 0 && (
                              <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[11px] font-semibold text-brand">
                                Latest
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {formatServiceDate(stream.service_date, stream.service_time)}
                            {stream.speaker ? ` • ${stream.speaker}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <Button
                          onClick={() => handleLoadIntoControlRoom(stream)}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          <Pencil data-icon="inline-start" />
                          Edit
                        </Button>
                        <Button
                          disabled={liveBusy}
                          onClick={() => void handleSetPastLive(stream)}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          <Radio data-icon="inline-start" />
                          Set live
                        </Button>
                        <Button
                          aria-label={`Archive ${stream.title || "service"}`}
                          onClick={() => void handleArchive(stream)}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          <Archive className="size-3.5" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 4. Collapsed Service Flow (optional) row */}
      <Card>
        <div className="px-6 py-4">
          <button
            aria-controls="service-flow-panel"
            aria-expanded={flowExpanded}
            className="flex w-full items-center justify-between gap-2 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-4"
            onClick={() => setFlowExpanded((prev) => !prev)}
            type="button"
          >
            <span className="flex items-center gap-2">
              <ListOrdered className="size-4 text-muted-foreground" />
              Service flow (optional)
              {form.service_flow.length > 0 && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {form.service_flow.length}
                </span>
              )}
            </span>
            {flowExpanded ? (
              <ChevronDown className="size-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="size-4 text-muted-foreground" />
            )}
          </button>

          {flowExpanded && (
            <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4" id="service-flow-panel">
              <p className="text-xs text-muted-foreground">
                Add optional timestamped segments (e.g. Worship, Sermon) in ascending{" "}
                <code className="rounded bg-muted px-1 py-0.5">mm:ss</code> order.
              </p>

              {form.service_flow.length === 0 ? (
                <p className="text-sm text-muted-foreground">No segments added yet.</p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {form.service_flow.map((segment, index) => (
                    <div
                      className="flex flex-col gap-2 sm:flex-row sm:items-center"
                      key={segment.id}
                    >
                      <Input
                        aria-label={`Segment ${index + 1} label`}
                        className="flex-1"
                        maxLength={100}
                        onBlur={() => scheduleDraftSave(form)}
                        onChange={(e) => {
                          const next = form.service_flow.map((item) =>
                            item.id === segment.id
                              ? { ...item, label: e.target.value }
                              : item,
                          );
                          handleFlowChange(next);
                        }}
                        placeholder="Segment label (e.g. Opening Prayer)"
                        value={segment.label}
                      />
                      <Input
                        aria-label={`Segment ${index + 1} time in mm:ss`}
                        className="w-full sm:w-28"
                        maxLength={10}
                        onBlur={() => scheduleDraftSave(form)}
                        onChange={(e) => {
                          const next = form.service_flow.map((item) =>
                            item.id === segment.id
                              ? { ...item, time: e.target.value }
                              : item,
                          );
                          handleFlowChange(next);
                        }}
                        placeholder="05:30"
                        value={segment.time}
                      />
                      <Button
                        aria-label={`Remove segment ${index + 1}`}
                        onClick={() => {
                          const next = form.service_flow.filter(
                            (item) => item.id !== segment.id,
                          );
                          handleFlowChange(next, true);
                        }}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {flowValidationError && (
                <p className="text-xs text-destructive">{flowValidationError}</p>
              )}

              <div>
                <Button
                  onClick={() =>
                    handleFlowChange([
                      ...form.service_flow,
                      { id: crypto.randomUUID(), label: "", time: "" },
                    ])
                  }
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <Plus data-icon="inline-start" />
                  Add segment
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
