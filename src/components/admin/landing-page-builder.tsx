"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import Swal from "sweetalert2";
import {
  discardLandingPageDraftAction,
  publishLandingPageAction,
  saveLandingPageDraftAction,
  uploadLandingPageImageAction,
} from "@/app/admin/landing-page/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { LandingPagePreviewFrame } from "@/components/admin/landing-page-preview-frame";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { showLoadingAlert } from "@/lib/sweet-alert";
import {
  landingPageContactKeys,
  landingPageTextAlignments,
  landingPageThemeFonts,
  getDefaultLandingPageContent,
  defaultScheduleTextStyle,
  defaultAnnouncementCardSize,
  updateAnnouncementCardSize,
  updateScheduleAppearance,
  parseLandingPageContent,
  resetLandingPageSection,
  type LandingPageContent,
  type LandingPageContactKey,
  type LandingPageSectionKey,
  type LandingPageTextAlignment,
  type LandingPageThemeFont,
  type ScheduleTextStyle,
} from "@/lib/landing-page";

const sectionTitles: Record<LandingPageSectionKey, string> = {
  hero: "Hero",
  welcome: "Welcome message",
  schedule: "Worship schedule",
  livestream: "Livestream",
  announcements: "Announcements",
  events: "Events",
  devotionals: "Devotionals",
  prayerWall: "Prayer wall",
  contact: "Contact and location",
};

type Props = {
  draft: LandingPageContent;
  published: LandingPageContent;
  imageUrls: Record<string, string | null>;
  publishedImageUrls: Record<string, string | null>;
  announcements: Array<{ id: string; title: string }>;
  schedules: Array<{ id: string; day: string; service_name: string }>;
  schedulesUnavailable: boolean;
};

type ImageSlot =
  | "hero"
  | "welcome"
  | "header-logo"
  | "about:whoWeAre"
  | `about:leader:${string}`
  | `contact:${LandingPageContactKey}`
  | `background:${LandingPageSectionKey}`;
type BuilderPanelKey = LandingPageSectionKey | "footer" | "header" | "navigation" | "about";
type ActionResponse = Awaited<ReturnType<typeof saveLandingPageDraftAction>>;

function isActionError(result: ActionResponse): result is Extract<ActionResponse, { status: "error" }> {
  return result.status === "error";
}

function imageFieldPath(content: LandingPageContent, slot: ImageSlot) {
  if (slot === "hero" || slot === "welcome") return `${slot}.image`;
  if (slot === "header-logo") return "header.logo";
  if (slot === "about:whoWeAre") return "about.whoWeAre.photo";
  if (slot.startsWith("about:leader:")) {
    const id = slot.slice("about:leader:".length);
    const index = content.about.leaders.findIndex((leader) => leader.id === id);
    return `about.leaders.${Math.max(0, index)}.photo`;
  }
  if (slot.startsWith("contact:")) return `contact.appearance.${slot.slice("contact:".length)}.image`;
  return `sectionBackgrounds.${slot.slice("background:".length)}.image`;
}

function getSectionSnapshot(content: LandingPageContent, section: LandingPageSectionKey) {
  return JSON.stringify({
    content: content[section],
    visible: content.visibility[section],
    background: content.sectionBackgrounds[section],
    order: content.sectionOrder.indexOf(section),
  });
}

function FieldMessages({ messages }: { messages?: string[] }) {
  return messages?.length ? <FieldError>{messages.join(" ")}</FieldError> : null;
}

async function confirmAction(title: string, text: string, confirmButtonText: string) {
  const result = await Swal.fire({
    icon: "warning",
    title,
    text,
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText: "Cancel",
    reverseButtons: true,
    focusCancel: true,
  });

  return result.isConfirmed;
}

function TextStyleFields({
  idPrefix,
  fieldPrefix,
  textAlign,
  fontFamily,
  fontSizeScale,
  fieldErrors,
  onChange,
  onFontSizeScaleChange,
}: {
  idPrefix: string;
  fieldPrefix: string;
  textAlign: LandingPageTextAlignment;
  fontFamily: LandingPageThemeFont;
  fontSizeScale: number;
  fieldErrors: Record<string, string[]>;
  onChange: (
    field: "textAlign" | "fontFamily",
    value: LandingPageTextAlignment | LandingPageThemeFont,
  ) => void;
  onFontSizeScaleChange: (value: number) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field>
        <FieldLabel htmlFor={`${idPrefix}-text-align`}>Text alignment</FieldLabel>
        <select
          aria-invalid={Boolean(fieldErrors[`${fieldPrefix}.textAlign`])}
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
          id={`${idPrefix}-text-align`}
          onChange={(event) => {
            const value = landingPageTextAlignments.find(
              (alignment) => alignment === event.target.value,
            );
            if (value) onChange("textAlign", value);
          }}
          value={textAlign}
        >
          <option value="inherit">Theme default</option>
          <option value="left">Align Left</option>
          <option value="center">Center</option>
          <option value="right">Align Right</option>
          <option value="justify">Justify</option>
        </select>
        <FieldMessages messages={fieldErrors[`${fieldPrefix}.textAlign`]} />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${idPrefix}-font-family`}>Theme font</FieldLabel>
        <select
          aria-invalid={Boolean(fieldErrors[`${fieldPrefix}.fontFamily`])}
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
          id={`${idPrefix}-font-family`}
          onChange={(event) => {
            const value = landingPageThemeFonts.find(
              (font) => font === event.target.value,
            );
            if (value) onChange("fontFamily", value);
          }}
          value={fontFamily}
        >
          <option value="inherit">Theme default</option>
          <option value="theme-sans">Theme Sans (Geist)</option>
          <option value="theme-mono">Theme Mono (Geist Mono)</option>
        </select>
        <FieldDescription>Uses the fonts already loaded by this site theme.</FieldDescription>
        <FieldMessages messages={fieldErrors[`${fieldPrefix}.fontFamily`]} />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${idPrefix}-font-size-scale`}>Font size</FieldLabel>
        <Input
          aria-valuetext={`${fontSizeScale}%`}
          id={`${idPrefix}-font-size-scale`}
          max={150}
          min={75}
          onChange={(event) => onFontSizeScaleChange(Number(event.target.value))}
          step={5}
          type="range"
          value={fontSizeScale}
        />
        <FieldDescription>
          {fontSizeScale}% — scales the section text while preserving its size hierarchy.
        </FieldDescription>
        <FieldMessages messages={fieldErrors[`${fieldPrefix}.fontSizeScale`]} />
      </Field>
    </div>
  );
}

export function LandingPageBuilder({
  draft,
  published,
  imageUrls,
  publishedImageUrls,
  announcements,
  schedules,
  schedulesUnavailable,
}: Props) {
  const router = useRouter();
  const [content, setContent] = useState(draft);
  const [savedDraftContent, setSavedDraftContent] = useState(draft);
  const [publishedContent, setPublishedContent] = useState(published);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState<string | null>(null);
  const [uploadedUrls, setUploadedUrls] = useState(imageUrls);
  const [publishedUrls, setPublishedUrls] = useState(publishedImageUrls);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [previewVersion, setPreviewVersion] = useState(0);
  const [scheduleStyleTarget, setScheduleStyleTarget] = useState("cards");
  const [announcementSizeTarget, setAnnouncementSizeTarget] = useState("all");
  const [openSection, setOpenSection] = useState<BuilderPanelKey | null>("header");
  const sectionHeaderRefs = useRef<Partial<Record<BuilderPanelKey, HTMLButtonElement | null>>>({});
  const hasDraftChanges = useMemo(
    () => JSON.stringify(content) !== JSON.stringify(publishedContent),
    [content, publishedContent],
  );

  const scheduleAppearance = content.schedule.appearance;
  const selectedAnnouncementSize = announcementSizeTarget === "all"
    ? content.announcements.cardSize
    : content.announcements.individualCardSizes[announcementSizeTarget] ?? defaultAnnouncementCardSize;
  const announcementSizeFieldPath = announcementSizeTarget === "all"
    ? "announcements.cardSize"
    : `announcements.individualCardSizes.${announcementSizeTarget}`;
  const selectedScheduleStyle = scheduleStyleTarget.startsWith("card:")
    ? scheduleAppearance.individualCards[scheduleStyleTarget.slice(5)] ?? defaultScheduleTextStyle
    : scheduleAppearance[scheduleStyleTarget as "title" | "intro" | "cards"];

  function updateScheduleStyle<K extends keyof ScheduleTextStyle>(field: K, value: ScheduleTextStyle[K]) {
    setContent((current) => ({ ...current, schedule: { ...current.schedule,
      appearance: updateScheduleAppearance(current.schedule.appearance, scheduleStyleTarget, field, value),
    } }));
  }

  useEffect(() => {
    if (!openSection) return;
    const header = sectionHeaderRefs.current[openSection];
    if (!header) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    header.scrollIntoView({
      behavior: prefersReducedMotion ? "instant" : "smooth",
      block: "start",
    });
  }, [openSection]);

  function clearFieldErrors() {
    setFieldErrors({});
  }

  function validateDraft() {
    const parsed = parseLandingPageContent(content);
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.map(String).join(".");
        errors[key] = [...(errors[key] ?? []), issue.message];
      }
      setFieldErrors(errors);
      return null;
    }

    setFieldErrors({});
    setContent(parsed.data);
    return parsed.data;
  }

  async function runAction(action: () => Promise<ActionResponse>, publish = false) {
    const validContent = validateDraft();
    if (!validContent) {
      await Swal.fire({
        icon: "error",
        title: "Check your content",
        text: "Review the highlighted fields before continuing.",
        confirmButtonText: "Okay",
      });
      return;
    }
    setBusy(true);
    showLoadingAlert(
      publish ? "Publishing homepage" : "Saving draft",
      "Please wait while we save your changes...",
    );
    try {
      const result = await action();
      Swal.close();
      if (isActionError(result)) {
        setFieldErrors(result.fieldErrors ?? {});
        await Swal.fire({
          icon: "error",
          title: publish ? "Unable to publish" : "Unable to save draft",
          text: result.message,
          confirmButtonText: "Okay",
        });
        return;
      }

      setSavedDraftContent(validContent);
      if (publish) {
        setPublishedContent(validContent);
        setPublishedUrls(uploadedUrls);
      }
      router.refresh();
      await Swal.fire({
        icon: "success",
        title: publish ? "Homepage published" : "Draft saved",
        text: result.message,
        confirmButtonText: "Okay",
      });
    } catch (error) {
      Swal.close();
      console.error("Landing page builder request failed.", error);
      await Swal.fire({
        icon: "error",
        title: publish ? "Unable to publish" : "Unable to save draft",
        text: "Something went wrong. Please try again.",
        confirmButtonText: "Okay",
      });
    } finally {
      setBusy(false);
    }
  }

  function setVisibility(section: LandingPageSectionKey, visible: boolean) {
    setContent((current) => ({
      ...current,
      visibility: { ...current.visibility, [section]: visible },
    }));
    clearFieldErrors();
  }

  function updateOrder(section: LandingPageSectionKey, direction: -1 | 1) {
    setContent((current) => {
      const index = current.sectionOrder.indexOf(section);
      const target = index + direction;
      if (target < 0 || target >= current.sectionOrder.length) {
        return current;
      }
      const sectionOrder = [...current.sectionOrder];
      [sectionOrder[index], sectionOrder[target]] = [
        sectionOrder[target],
        sectionOrder[index],
      ];
      return { ...current, sectionOrder };
    });
  }

  function addNavItem() {
    setContent((current) => ({
      ...current,
      header: {
        ...current.header,
        navigation: {
          ...current.header.navigation,
          items: [
            ...current.header.navigation.items,
            {
              id: crypto.randomUUID(),
              label: "",
              href: "/",
              hidden: false,
              children: [],
            },
          ].slice(0, 7),
        },
      },
    }));
    clearFieldErrors();
  }

  async function removeNavItem(id: string) {
    if (
      !(await confirmAction(
        "Remove this navigation item?",
        "This item will be removed from the navigation menu.",
        "Remove item",
      ))
    ) {
      return;
    }
    setContent((current) => ({
      ...current,
      header: {
        ...current.header,
        navigation: {
          ...current.header.navigation,
          items: current.header.navigation.items.filter((item) => item.id !== id),
        },
      },
    }));
    clearFieldErrors();
  }

  function moveNavItem(id: string, direction: -1 | 1) {
    setContent((current) => {
      const items = [...current.header.navigation.items];
      const index = items.findIndex((item) => item.id === id);
      if (index < 0) return current;
      const target = index + direction;
      if (target < 0 || target >= items.length) return current;
      [items[index], items[target]] = [items[target], items[index]];
      return {
        ...current,
        header: {
          ...current.header,
          navigation: { ...current.header.navigation, items },
        },
      };
    });
    clearFieldErrors();
  }

  function addNavChild(parentId: string) {
    setContent((current) => {
      const items = current.header.navigation.items.map((item) => {
        if (item.id !== parentId) return item;
        if (item.children.length >= 12) return item;
        return {
          ...item,
          children: [
            ...item.children,
            { id: crypto.randomUUID(), label: "", href: "/about", hidden: false },
          ],
        };
      });
      return {
        ...current,
        header: {
          ...current.header,
          navigation: { ...current.header.navigation, items },
        },
      };
    });
    clearFieldErrors();
  }

  async function removeNavChild(parentId: string, childId: string) {
    if (
      !(await confirmAction(
        "Remove this dropdown item?",
        "This dropdown link will be removed.",
        "Remove dropdown item",
      ))
    ) {
      return;
    }
    setContent((current) => {
      const items = current.header.navigation.items.map((item) => {
        if (item.id !== parentId) return item;
        return { ...item, children: item.children.filter((child) => child.id !== childId) };
      });
      return {
        ...current,
        header: { ...current.header, navigation: { ...current.header.navigation, items } },
      };
    });
    clearFieldErrors();
  }

  function moveNavChild(parentId: string, childId: string, direction: -1 | 1) {
    setContent((current) => {
      const items = current.header.navigation.items.map((item) => {
        if (item.id !== parentId) return item;
        const children = [...item.children];
        const index = children.findIndex((child) => child.id === childId);
        if (index < 0) return item;
        const target = index + direction;
        if (target < 0 || target >= children.length) return item;
        [children[index], children[target]] = [children[target], children[index]];
        return { ...item, children };
      });

      return {
        ...current,
        header: { ...current.header, navigation: { ...current.header.navigation, items } },
      };
    });
    clearFieldErrors();
  }

  function addLeader() {
    setContent((current) => ({
      ...current,
      about: {
        ...current.about,
        leaders: [
          ...current.about.leaders,
          { id: crypto.randomUUID(), name: "", role: "", photo: { path: null, alt: "" } },
        ],
      },
    }));
    clearFieldErrors();
  }

  function moveLeader(id: string, direction: -1 | 1) {
    setContent((current) => {
      const leaders = [...current.about.leaders];
      const index = leaders.findIndex((leader) => leader.id === id);
      if (index < 0) return current;
      const target = index + direction;
      if (target < 0 || target >= leaders.length) return current;
      [leaders[index], leaders[target]] = [leaders[target], leaders[index]];
      return { ...current, about: { ...current.about, leaders } };
    });
    clearFieldErrors();
  }

  async function removeLeader(id: string) {
    if (
      !(await confirmAction(
        "Remove this leader?",
        "This leader will be removed from the About page.",
        "Remove leader",
      ))
    ) {
      return;
    }
    setContent((current) => ({
      ...current,
      about: {
        ...current.about,
        leaders: current.about.leaders.filter((leader) => leader.id !== id),
      },
    }));
    setUploadedUrls((current) => ({ ...current, ["about:leader:" + id]: null }));
    clearFieldErrors();
  }

  function hasUnsavedPanelChanges(panel: BuilderPanelKey) {
    if (panel === "header") {
      return JSON.stringify(content.header) !== JSON.stringify(savedDraftContent.header);
    }
    if (panel === "navigation") {
      return (
        JSON.stringify(content.header.navigation) !==
        JSON.stringify(savedDraftContent.header.navigation)
      );
    }
    if (panel === "about") {
      return JSON.stringify(content.about) !== JSON.stringify(savedDraftContent.about);
    }
    if (panel === "footer") {
      return JSON.stringify(content.footer) !== JSON.stringify(savedDraftContent.footer);
    }
    return (
      getSectionSnapshot(content, panel as LandingPageSectionKey) !==
      getSectionSnapshot(savedDraftContent, panel as LandingPageSectionKey)
    );
  }

  async function togglePanel(panel: BuilderPanelKey) {
    if (openSection && hasUnsavedPanelChanges(openSection)) {
      const panelTitle =
        openSection === "header"
          ? "Navigation header"
          : openSection === "navigation"
            ? "Navigation"
            : openSection === "about"
              ? "About page"
              : openSection === "footer"
                ? "Footer"
                : sectionTitles[openSection as LandingPageSectionKey];
      const result = await Swal.fire({
        icon: "warning",
        title: "Unsaved section edits",
        text: `You have unsaved edits in ${panelTitle}. Close this section? Your changes will remain here, but are not saved to the draft yet.`,
        showCancelButton: true,
        confirmButtonText: "Close section",
        cancelButtonText: "Keep editing",
        reverseButtons: true,
        focusCancel: true,
      });
      if (!result.isConfirmed) return;
    }

    setOpenSection((current) => current === panel ? null : panel);
  }

  function updateImageAlt(slot: ImageSlot, alt: string) {
    setContent((current) => {
      if (slot === "hero" || slot === "welcome") {
        return {
          ...current,
          [slot]: { ...current[slot], image: { ...current[slot].image, alt } },
        };
      }
      if (slot === "header-logo") {
        return { ...current, header: { ...current.header, logo: { ...current.header.logo, alt } } };
      }
      if (slot === "about:whoWeAre") {
        return {
          ...current,
          about: {
            ...current.about,
            whoWeAre: {
              ...current.about.whoWeAre,
              photo: { ...current.about.whoWeAre.photo, alt },
            },
          },
        };
      }
      if (slot.startsWith("about:leader:")) {
        const id = slot.slice("about:leader:".length);
        const index = current.about.leaders.findIndex((leader) => leader.id === id);
        if (index < 0) return current;
        const leaders = [...current.about.leaders];
        leaders[index] = { ...leaders[index], photo: { ...leaders[index].photo, alt } };
        return { ...current, about: { ...current.about, leaders } };
      }
      if (slot.startsWith("contact:")) {
        const field = slot.slice("contact:".length) as LandingPageContactKey;
        return {
          ...current,
          contact: {
            ...current.contact,
            appearance: {
              ...current.contact.appearance,
              [field]: {
                ...current.contact.appearance[field],
                image: { ...current.contact.appearance[field].image, alt },
              },
            },
          },
        };
      }
      const section = slot.slice("background:".length) as LandingPageSectionKey;
      return {
        ...current,
        sectionBackgrounds: {
          ...current.sectionBackgrounds,
          [section]: {
            ...current.sectionBackgrounds[section],
            image: { ...current.sectionBackgrounds[section].image, alt },
          },
        },
      };
    });
  }


  function imageForSlot(slot: ImageSlot) {
    if (slot === "hero" || slot === "welcome") return content[slot].image;
    if (slot === "header-logo") return content.header.logo;
    if (slot === "about:whoWeAre") return content.about.whoWeAre.photo;
    if (slot.startsWith("about:leader:")) {
      const id = slot.slice("about:leader:".length);
      const leader = content.about.leaders.find((candidate) => candidate.id === id);
      return leader?.photo ?? { path: null, alt: "" };
    }
    if (slot.startsWith("contact:")) return content.contact.appearance[slot.slice("contact:".length) as LandingPageContactKey].image;
    const section = slot.slice("background:".length) as LandingPageSectionKey;
    return content.sectionBackgrounds[section].image;
  }


  async function resetSection(section: LandingPageSectionKey) {
    if (
      !(await confirmAction(
        `Reset ${sectionTitles[section]}?`,
        "This section will return to its default settings in the draft.",
        "Reset section",
      ))
    ) {
      return;
    }
    setContent((current) => resetLandingPageSection(current, section));
    setUploadedUrls((current) => ({ ...current, [`background:${section}`]: null }));
    if (section === "hero" || section === "welcome") {
      setUploadedUrls((current) => ({ ...current, [section]: null }));
    }
    if (section === "contact") {
      setUploadedUrls((current) => ({
        ...current,
        ...Object.fromEntries(landingPageContactKeys.map((field) => [`contact:${field}`, null])),
      }));
    }
    clearFieldErrors();
  }

  async function resetHeader() {
    if (
      !(await confirmAction(
        "Reset header settings?",
        "The name, logo, logo size, and navigation menu will return to their defaults in the draft.",
        "Reset header",
      ))
    ) {
      return;
    }
    setContent((current) => ({ ...current, header: getDefaultLandingPageContent().header }));
    setUploadedUrls((current) => ({ ...current, "header-logo": null }));
  }

  async function resetNavigation() {
    if (
      !(await confirmAction(
        "Reset navigation settings?",
        "The navigation menu and Plan a Visit button will return to their defaults in the draft.",
        "Reset navigation",
      ))
    ) {
      return;
    }
    const defaults = getDefaultLandingPageContent();
    setContent((current) => ({
      ...current,
      header: { ...current.header, navigation: defaults.header.navigation },
    }));
    clearFieldErrors();
  }

  async function resetAbout() {
    if (
      !(await confirmAction(
        "Reset About page settings?",
        "The About page content will return to its defaults in the draft.",
        "Reset About page",
      ))
    ) {
      return;
    }
    const defaults = getDefaultLandingPageContent();
    setContent((current) => ({ ...current, about: defaults.about }));
    setUploadedUrls((current) => {
      const next = { ...current };
      next["about:whoWeAre"] = null;
      for (const key of Object.keys(next)) {
        if (key.startsWith("about:leader:")) {
          next[key] = null;
        }
      }
      return next;
    });
    clearFieldErrors();
  }

  async function resetFooter() {
    if (
      !(await confirmAction(
        "Reset footer settings?",
        "The footer content, colors, and spacing will return to their defaults in the draft.",
        "Reset footer",
      ))
    ) {
      return;
    }
    setContent((current) => ({
      ...current,
      footer: getDefaultLandingPageContent().footer,
    }));
    clearFieldErrors();
  }

  async function discardDraft() {
    if (
      !(await confirmAction(
        "Discard unpublished edits?",
        "The draft will be restored to the currently published homepage.",
        "Discard draft",
      ))
    ) {
      return;
    }
    setBusy(true);
    showLoadingAlert("Discarding draft", "Restoring the published version...");
    try {
      const result = await discardLandingPageDraftAction();
      if (isActionError(result)) {
        Swal.close();
        setFieldErrors(result.fieldErrors ?? {});
        await Swal.fire({
          icon: "error",
          title: "Unable to discard draft",
          text: result.message,
          confirmButtonText: "Okay",
        });
        return;
      }
      Swal.close();
      setContent(published);
      setSavedDraftContent(published);
      setPublishedContent(published);
      setUploadedUrls(publishedUrls);
      setFieldErrors({});
      router.refresh();
      await Swal.fire({
        icon: "success",
        title: "Draft discarded",
        text: result.message,
        confirmButtonText: "Okay",
      });
    } catch (error) {
      Swal.close();
      console.error("Unable to discard the landing page draft.", error);
      await Swal.fire({
        icon: "error",
        title: "Unable to discard draft",
        text: "Please try again.",
        confirmButtonText: "Okay",
      });
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    await runAction(() => saveLandingPageDraftAction(content));
  }

  async function publishDraft() {
    if (
      !(await confirmAction(
        "Publish these changes?",
        "This will update the public homepage.",
        "Publish changes",
      ))
    ) {
      return;
    }
    await runAction(() => publishLandingPageAction(content), true);
  }

  async function uploadImage(slot: ImageSlot, form: HTMLFormElement) {
    const formData = new FormData(form);
    const file = formData.get("image");
    const alt = formData.get("alt");
    const imagePath = imageFieldPath(content, slot);
    if (!(file instanceof File) || !file.size) {
      setFieldErrors({ [imagePath]: ["Choose an image to upload."] });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFieldErrors({ [imagePath]: ["Image must be 5 MB or smaller."] });
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFieldErrors({ [imagePath]: ["Use a JPG, PNG, or WebP image."] });
      return;
    }
    if (typeof alt !== "string" || !alt.trim()) {
      setFieldErrors({ [`${imageFieldPath(content, slot)}.alt`]: ["Add alt text before uploading."] });
      return;
    }

    setImageBusy(slot);
    clearFieldErrors();
    showLoadingAlert("Uploading photo", "Please wait while your photo is uploaded...");
    try {
      const result = await uploadLandingPageImageAction(formData);
      Swal.close();
      if (result.status === "error") {
        setFieldErrors({ [imagePath]: [result.message] });
        await Swal.fire({
          icon: "error",
          title: "Photo upload failed",
          text: result.message,
          confirmButtonText: "Okay",
        });
        return;
      }
      if (slot === "hero" || slot === "welcome") {
        setContent((current) => ({
          ...current,
          [slot]: { ...current[slot], image: { path: result.path, alt: result.alt } },
        }));
      } else if (slot === "header-logo") {
        setContent((current) => ({
          ...current,
          header: { ...current.header, logo: { path: result.path, alt: result.alt } },
        }));
      } else if (slot === "about:whoWeAre") {
        setContent((current) => ({
          ...current,
          about: {
            ...current.about,
            whoWeAre: { ...current.about.whoWeAre, photo: { path: result.path, alt: result.alt } },
          },
        }));
      } else if (slot.startsWith("about:leader:")) {
        const id = slot.slice("about:leader:".length);
        setContent((current) => {
          const index = current.about.leaders.findIndex((leader) => leader.id === id);
          if (index < 0) return current;
          const leaders = [...current.about.leaders];
          leaders[index] = { ...leaders[index], photo: { path: result.path, alt: result.alt } };
          return { ...current, about: { ...current.about, leaders } };
        });
      } else if (slot.startsWith("contact:")) {
        const field = slot.slice("contact:".length) as LandingPageContactKey;
        setContent((current) => ({
          ...current,
          contact: { ...current.contact, appearance: {
            ...current.contact.appearance,
            [field]: { ...current.contact.appearance[field], image: { path: result.path, alt: result.alt } },
          } },
        }));
      } else {
        const section = slot.slice("background:".length) as LandingPageSectionKey;
        setContent((current) => ({
          ...current,
          sectionBackgrounds: {
            ...current.sectionBackgrounds,
            [section]: {
              ...current.sectionBackgrounds[section],
              image: { path: result.path, alt: result.alt },
            },
          },
        }));
      }
      setUploadedUrls((current) => ({ ...current, [slot]: result.url }));
      form.reset();
      await Swal.fire({
        icon: "success",
        title: "Photo uploaded",
        text: "The photo is added to your draft. Save or publish to apply the change.",
        confirmButtonText: "Okay",
      });
    } catch (error) {
      Swal.close();
      console.error("Landing page image upload failed.", error);
      setFieldErrors({ [imagePath]: ["Unable to upload this image. Please try again."] });
      await Swal.fire({
        icon: "error",
        title: "Photo upload failed",
        text: "Unable to upload this image. Please try again.",
        confirmButtonText: "Okay",
      });
    } finally {
      setImageBusy(null);
    }
  }

  async function removeImage(slot: ImageSlot) {
    if (
      !(await confirmAction(
        "Remove this photo?",
        "The photo will be removed from this draft.",
        "Remove photo",
      ))
    ) {
      return;
    }
    if (slot === "hero" || slot === "welcome") {
      setContent((current) => ({
        ...current,
        [slot]: { ...current[slot], image: { path: null, alt: "" } },
      }));
    } else if (slot === "header-logo") {
      setContent((current) => ({
        ...current,
        header: { ...current.header, logo: { path: null, alt: "" } },
      }));
    } else if (slot === "about:whoWeAre") {
      setContent((current) => ({
        ...current,
        about: {
          ...current.about,
          whoWeAre: { ...current.about.whoWeAre, photo: { path: null, alt: "" } },
        },
      }));
    } else if (slot.startsWith("about:leader:")) {
      const id = slot.slice("about:leader:".length);
      setContent((current) => {
        const index = current.about.leaders.findIndex((leader) => leader.id === id);
        if (index < 0) return current;
        const leaders = [...current.about.leaders];
        leaders[index] = { ...leaders[index], photo: { path: null, alt: "" } };
        return { ...current, about: { ...current.about, leaders } };
      });
    } else if (slot.startsWith("contact:")) {
      const field = slot.slice("contact:".length) as LandingPageContactKey;
      setContent((current) => ({ ...current, contact: { ...current.contact, appearance: {
        ...current.contact.appearance,
        [field]: { ...current.contact.appearance[field], image: { path: null, alt: "" } },
      } } }));
    } else {
      const section = slot.slice("background:".length) as LandingPageSectionKey;
      setContent((current) => ({
        ...current,
        sectionBackgrounds: {
          ...current.sectionBackgrounds,
          [section]: {
            ...current.sectionBackgrounds[section],
            image: { path: null, alt: "" },
          },
        },
      }));
    }
    setUploadedUrls((current) => ({ ...current, [slot]: null }));
  }

  function imageFields(slot: ImageSlot, recommendedSize: string, label = "Photo") {
    const image = imageForSlot(slot);
    const path = imageFieldPath(content, slot);
    return (
      <div className="flex flex-col gap-3">
        <Field>
          <FieldLabel htmlFor={`${slot}-alt`}>{label} alt text (required for upload)</FieldLabel>
          <Input
            aria-invalid={Boolean(fieldErrors[`${path}.alt`])}
            id={`${slot}-alt`}
            maxLength={250}
            required={Boolean(image.path)}
            onChange={(event) => updateImageAlt(slot, event.target.value)}
            value={image.alt}
          />
          <FieldMessages messages={fieldErrors[`${path}.alt`]} />
        </Field>
        {image.path ? (
          <div className="flex flex-wrap items-center gap-4">
            {uploadedUrls[slot] && (
              <div className={slot.startsWith("contact:") ? "relative size-20 overflow-hidden rounded-xl border border-border" : "relative aspect-video w-48 overflow-hidden rounded-xl border border-border"}>
                <Image
                  alt={image.alt}
                  className={slot.startsWith("contact:") ? "object-contain" : "object-cover"}
                  fill
                  sizes="192px"
                  src={uploadedUrls[slot]}
                  unoptimized
                />
              </div>
            )}
            <Button onClick={() => removeImage(slot)} type="button" variant="outline">
              Remove photo
            </Button>
          </div>
        ) : (
          <form
            className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              void uploadImage(slot, event.currentTarget);
            }}
          >
            <input name="section" type="hidden" value={slot} />
            <input name="alt" type="hidden" value={image.alt} />
            <Field className="min-w-0 flex-1">
              <FieldLabel htmlFor={`${slot}-image`}>Photo</FieldLabel>
              <Input
                accept="image/jpeg,image/png,image/webp"
                id={`${slot}-image`}
                name="image"
                required
                type="file"
              />
              <FieldDescription>
                JPG, PNG, or WebP; up to 5 MB. Recommended size: {recommendedSize}.
              </FieldDescription>
            </Field>
            <Button disabled={imageBusy === slot} type="submit" variant="outline">
              {imageBusy === slot ? "Uploading..." : "Upload photo"}
            </Button>
          </form>
        )}
        <FieldMessages messages={fieldErrors[path]} />
      </div>
    );
  }

  function backgroundFields(section: LandingPageSectionKey) {
    const slot = `background:${section}` as const;
    const background = content.sectionBackgrounds[section];
    return (
      <div className="mt-5 flex flex-col gap-4 rounded-xl border border-border p-4">
        <h3 className="text-sm font-semibold">Section size and background</h3>
        <Field>
          <FieldLabel htmlFor={`${section}-min-height`}>Minimum section height (px)</FieldLabel>
          <Input
            aria-describedby={`${section}-min-height-help`}
            id={`${section}-min-height`}
            max={10000}
            min={0}
            onChange={(event) => setContent((current) => ({
              ...current,
              sectionBackgrounds: {
                ...current.sectionBackgrounds,
                [section]: {
                  ...current.sectionBackgrounds[section],
                  minHeight: event.target.value === "" ? 0 : Number(event.target.value),
                },
              },
            }))}
            placeholder="Auto"
            step={1}
            type="number"
            value={background.minHeight || ""}
          />
          <FieldDescription id={`${section}-min-height-help`}>
            This sets the minimum, not an exact height. Enter 0 for automatic height. Content may need more space, especially on mobile. To make a section shorter, reduce its spacing{section === "livestream" ? " or video width" : ""}. Save and publish to update the live page.
          </FieldDescription>
          <FieldMessages messages={fieldErrors[`sectionBackgrounds.${section}.minHeight`]} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${section}-padding-y`}>Top and bottom spacing (px)</FieldLabel>
          <Input
            aria-describedby={`${section}-padding-y-help`}
            id={`${section}-padding-y`}
            max={256}
            min={0}
            onChange={(event) => setContent((current) => ({
              ...current,
              sectionBackgrounds: {
                ...current.sectionBackgrounds,
                [section]: {
                  ...current.sectionBackgrounds[section],
                  paddingY: event.target.value === "" ? null : Number(event.target.value),
                },
              },
            }))}
            placeholder="Default"
            step={1}
            type="number"
            value={background.paddingY ?? ""}
          />
          <FieldDescription id={`${section}-padding-y-help`}>
            Set the space above and below the content. Enter 0 for no extra spacing, or clear the field to restore the default.
          </FieldDescription>
          <FieldMessages messages={fieldErrors[`sectionBackgrounds.${section}.paddingY`]} />
        </Field>
        {section === "livestream" && (
          <Field>
            <FieldLabel htmlFor="livestream-video-width">Video maximum width (px)</FieldLabel>
            <Input
              aria-describedby="livestream-video-width-help"
              id="livestream-video-width"
              max={768}
              min={240}
              onChange={(event) => setContent((current) => ({
                ...current,
                livestream: { ...current.livestream, videoWidth: Number(event.target.value) },
              }))}
              step={8}
              type="range"
              value={content.livestream.videoWidth}
            />
            <FieldDescription id="livestream-video-width-help">
              {content.livestream.videoWidth} px maximum. A smaller video can make this section shorter; it still fits narrower screens.
            </FieldDescription>
            <FieldMessages messages={fieldErrors["livestream.videoWidth"]} />
          </Field>
        )}
        {imageFields(slot, "1920 × 1080 px", "Background image")}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={`${section}-image-opacity`}>Background image opacity</FieldLabel>
            <Input
              aria-describedby={`${section}-image-opacity-help`}
              aria-valuetext={`${background.imageOpacity}%`}
              id={`${section}-image-opacity`}
              max={100}
              min={0}
              onChange={(event) => setContent((current) => ({
                ...current,
                sectionBackgrounds: {
                  ...current.sectionBackgrounds,
                  [section]: {
                    ...current.sectionBackgrounds[section],
                    imageOpacity: Number(event.target.value),
                  },
                },
              }))}
              step={1}
              type="range"
              value={background.imageOpacity}
            />
            <FieldDescription id={`${section}-image-opacity-help`}>
              {background.imageOpacity}% — 0% transparent, 100% fully visible.
            </FieldDescription>
            <FieldMessages messages={fieldErrors[`sectionBackgrounds.${section}.imageOpacity`]} />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${section}-image-blur`}>Background image blur</FieldLabel>
            <Input
              aria-describedby={`${section}-image-blur-help`}
              aria-valuetext={`${background.imageBlur} pixels`}
              id={`${section}-image-blur`}
              max={20}
              min={0}
              onChange={(event) => setContent((current) => ({
                ...current,
                sectionBackgrounds: {
                  ...current.sectionBackgrounds,
                  [section]: {
                    ...current.sectionBackgrounds[section],
                    imageBlur: Number(event.target.value),
                  },
                },
              }))}
              step={1}
              type="range"
              value={background.imageBlur}
            />
            <FieldDescription id={`${section}-image-blur-help`}>
              {background.imageBlur} px blur.
            </FieldDescription>
            <FieldMessages messages={fieldErrors[`sectionBackgrounds.${section}.imageBlur`]} />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor={`${section}-background-color`}>Background color</FieldLabel>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              aria-label={`${sectionTitles[section]} background color`}
              className="h-11 w-16 p-1"
              id={`${section}-background-color`}
              onChange={(event) => setContent((current) => ({
                ...current,
                sectionBackgrounds: {
                  ...current.sectionBackgrounds,
                  [section]: {
                    ...current.sectionBackgrounds[section],
                    color: event.target.value,
                  },
                },
              }))}
              type="color"
              value={background.color || "#ffffff"}
            />
            <span className="text-sm text-muted-foreground">
              {background.color || "Using the current default"}
            </span>
            {background.color && (
              <Button
                onClick={() => setContent((current) => ({
                  ...current,
                  sectionBackgrounds: {
                    ...current.sectionBackgrounds,
                    [section]: { ...current.sectionBackgrounds[section], color: "" },
                  },
                }))}
                size="sm"
                type="button"
                variant="outline"
              >
                Clear color
              </Button>
            )}
          </div>
          <FieldMessages messages={fieldErrors[`sectionBackgrounds.${section}.color`]} />
          <FieldDescription>Used when no background image is set.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${section}-text-color`}>Section text color (optional)</FieldLabel>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              aria-label={`${sectionTitles[section]} text color`}
              className="h-11 w-16 p-1"
              id={`${section}-text-color`}
              onChange={(event) => setContent((current) => ({
                ...current,
                sectionBackgrounds: {
                  ...current.sectionBackgrounds,
                  [section]: {
                    ...current.sectionBackgrounds[section],
                    textColor: event.target.value,
                  },
                },
              }))}
              type="color"
              value={background.textColor || "#ffffff"}
            />
            <span className="text-sm text-muted-foreground">
              {background.textColor || "Using the current text colors"}
            </span>
            {background.textColor && (
              <Button
                onClick={() => setContent((current) => ({
                  ...current,
                  sectionBackgrounds: {
                    ...current.sectionBackgrounds,
                    [section]: { ...current.sectionBackgrounds[section], textColor: "" },
                  },
                }))}
                size="sm"
                type="button"
                variant="outline"
              >
                Clear text color
              </Button>
            )}
          </div>
          <FieldDescription>
            Applies to headings, body text, and links in this section. Choose a color with enough contrast against its background.
          </FieldDescription>
          <FieldMessages messages={fieldErrors[`sectionBackgrounds.${section}.textColor`]} />
        </Field>
        <TextStyleFields
          fieldErrors={fieldErrors}
          fieldPrefix={`sectionBackgrounds.${section}`}
          fontFamily={background.fontFamily}
          fontSizeScale={background.fontSizeScale}
          idPrefix={section}
          onChange={(field, value) => setContent((current) => ({
            ...current,
            sectionBackgrounds: {
              ...current.sectionBackgrounds,
              [section]: { ...current.sectionBackgrounds[section], [field]: value },
            },
          }))}
          textAlign={background.textAlign}
          onFontSizeScaleChange={(fontSizeScale) => setContent((current) => ({
            ...current,
            sectionBackgrounds: {
              ...current.sectionBackgrounds,
              [section]: { ...current.sectionBackgrounds[section], fontSizeScale },
            },
          }))}
        />
        <FieldDescription>
          When both are set, the image is shown over this color.
        </FieldDescription>
      </div>
    );
  }

  function draftActionButtons(compact = false) {
    return (
      <div className={`flex flex-wrap gap-2 ${compact ? "justify-end" : ""}`}>
        <Button
          disabled={busy || !hasDraftChanges}
          onClick={() => void discardDraft()}
          size={compact ? "sm" : undefined}
          type="button"
          variant="outline"
        >
          Discard draft
        </Button>
        <Button
          disabled={busy}
          onClick={() => void saveDraft()}
          size={compact ? "sm" : undefined}
          type="button"
          variant="outline"
        >
          Save draft
        </Button>
        <Button
          disabled={busy || !hasDraftChanges}
          onClick={() => void publishDraft()}
          size={compact ? "sm" : undefined}
          type="button"
        >
          Publish
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-8 grid items-start gap-8 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
      <div className="min-w-0">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {hasDraftChanges ? "Unpublished edits" : "Draft matches published content"}
          </p>
          {draftActionButtons()}
        </div>

        {Object.keys(fieldErrors).length > 0 && (
          <div
            aria-live="assertive"
            className="mb-5 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive"
            role="alert"
          >
            Review the highlighted fields. {Object.values(fieldErrors).flat().join(" ")}
          </div>
        )}

        <section
          aria-labelledby="header-editor-heading"
          className="mb-4 rounded-xl border border-border bg-card p-3 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              aria-controls="header-editor-panel"
              aria-expanded={openSection === "header"}
              className="scroll-mt-24 min-w-[140px] flex-1 justify-between px-2 text-left"
              id="header-editor-heading"
              onClick={() => void togglePanel("header")}
              ref={(element) => {
                sectionHeaderRefs.current.header = element;
              }}
              type="button"
              variant="ghost"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-semibold">Navigation header</span>
                {JSON.stringify(content.header) !== JSON.stringify(savedDraftContent.header) && (
                  <>
                    <span
                      aria-label="Unsaved changes"
                      className="size-2 shrink-0 rounded-full bg-primary"
                      title="Unsaved changes"
                    />
                    <span className="sr-only">Unsaved changes</span>
                  </>
                )}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                  openSection === "header" ? "rotate-180" : ""
                }`}
              />
            </Button>
            <Button onClick={() => void resetHeader()} size="sm" type="button" variant="ghost">
              Reset header to default
            </Button>
          </div>
          <div
            aria-hidden={openSection !== "header"}
            className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${
              openSection === "header" ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
            }`}
            id="header-editor-panel"
          >
            <div className="min-h-0 overflow-hidden" inert={openSection !== "header"}>
              <FieldGroup className="pb-2 pt-3">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="header-name">Church name</FieldLabel>
                    <Input
                      id="header-name"
                      maxLength={80}
                      onChange={(event) => setContent((current) => ({
                        ...current,
                        header: { ...current.header, name: event.target.value },
                      }))}
                      value={content.header.name}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="header-subtitle">Name second line (optional)</FieldLabel>
                    <Input
                      id="header-subtitle"
                      maxLength={80}
                      onChange={(event) => setContent((current) => ({
                        ...current,
                        header: { ...current.header, subtitle: event.target.value },
                      }))}
                      value={content.header.subtitle}
                    />
                  </Field>
                </div>
                <FieldDescription>
                  Edit the footer title separately in the Footer settings below.
                </FieldDescription>
                <Field>
                  <FieldLabel htmlFor="header-logo-size">Logo placeholder size</FieldLabel>
                  <Input
                    id="header-logo-size"
                    max={96}
                    min={28}
                    onChange={(event) => setContent((current) => ({
                      ...current,
                      header: { ...current.header, logoSize: Number(event.target.value) },
                    }))}
                    type="range"
                    value={content.header.logoSize}
                  />
                  <FieldDescription>{content.header.logoSize} × {content.header.logoSize} px</FieldDescription>
                </Field>
                {imageFields("header-logo", "512 × 512 px", "Logo")}
              </FieldGroup>
              <div className="mt-4 border-t border-border pt-3">
                {draftActionButtons(true)}
              </div>
            </div>
          </div>
        ﻿</section>

        <section
          aria-labelledby="navigation-editor-heading"
          className="mb-4 rounded-xl border border-border bg-card p-3 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              aria-controls="navigation-editor-panel"
              aria-expanded={openSection === "navigation"}
              className="scroll-mt-24 min-w-[140px] flex-1 justify-between px-2 text-left"
              id="navigation-editor-heading"
              onClick={() => void togglePanel("navigation")}
              ref={(element) => {
                sectionHeaderRefs.current.navigation = element;
              }}
              type="button"
              variant="ghost"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-semibold">Navigation</span>
                {JSON.stringify(content.header.navigation) !==
                  JSON.stringify(savedDraftContent.header.navigation) && (
                    <>
                      <span
                        aria-label="Unsaved changes"
                        className="size-2 shrink-0 rounded-full bg-primary"
                        title="Unsaved changes"
                      />
                      <span className="sr-only">Unsaved changes</span>
                    </>
                  )}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                  openSection === "navigation" ? "rotate-180" : ""
                }`}
              />
            </Button>
            <Button
              onClick={() => void resetNavigation()}
              size="sm"
              type="button"
              variant="ghost"
            >
              Reset navigation to default
            </Button>
          </div>

          <div
            aria-hidden={openSection !== "navigation"}
            className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${
              openSection === "navigation" ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
            }`}
            id="navigation-editor-panel"
          >
            <div className="min-h-0 overflow-hidden" inert={openSection !== "navigation"}>
              <FieldGroup className="pb-2 pt-3">
                <FieldDescription>
                  Controls the public header menu. (The Login link is always shown separately.)
                </FieldDescription>

                <div className="mt-4 flex flex-col gap-3">
                  {content.header.navigation.items.map((item, index) => (
                    <div className="rounded-xl border border-border p-4" key={item.id}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="grid w-full gap-3 md:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor={`nav-${item.id}-label`}>Label</FieldLabel>
                            <Input
                              aria-invalid={Boolean(fieldErrors[`header.navigation.items.${index}.label`])}
                              id={`nav-${item.id}-label`}
                              maxLength={60}
                              onChange={(event) =>
                                setContent((current) => {
                                  const items = [...current.header.navigation.items];
                                  items[index] = { ...items[index], label: event.target.value };
                                  return {
                                    ...current,
                                    header: {
                                      ...current.header,
                                      navigation: { ...current.header.navigation, items },
                                    },
                                  };
                                })
                              }
                              value={item.label}
                            />
                            <FieldMessages messages={fieldErrors[`header.navigation.items.${index}.label`]} />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor={`nav-${item.id}-href`}>Link</FieldLabel>
                            <Input
                              aria-invalid={Boolean(fieldErrors[`header.navigation.items.${index}.href`])}
                              id={`nav-${item.id}-href`}
                              maxLength={200}
                              onChange={(event) =>
                                setContent((current) => {
                                  const items = [...current.header.navigation.items];
                                  items[index] = { ...items[index], href: event.target.value };
                                  return {
                                    ...current,
                                    header: {
                                      ...current.header,
                                      navigation: { ...current.header.navigation, items },
                                    },
                                  };
                                })
                              }
                              placeholder="/about or https://..."
                              value={item.href}
                            />
                            <FieldDescription>Use a site path (starts with /) or an https URL.</FieldDescription>
                            <FieldMessages messages={fieldErrors[`header.navigation.items.${index}.href`]} />
                          </Field>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <label
                            className="inline-flex min-h-9 items-center gap-1.5 px-1 text-xs text-muted-foreground"
                            htmlFor={`nav-${item.id}-hidden`}
                          >
                            <input
                              checked={item.hidden}
                              className="size-4 accent-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                              id={`nav-${item.id}-hidden`}
                              onChange={(event) =>
                                setContent((current) => {
                                  const items = [...current.header.navigation.items];
                                  items[index] = { ...items[index], hidden: event.target.checked };
                                  return {
                                    ...current,
                                    header: {
                                      ...current.header,
                                      navigation: { ...current.header.navigation, items },
                                    },
                                  };
                                })
                              }
                              type="checkbox"
                            />
                            Hide
                          </label>
                          <Button
                            aria-label="Move navigation item up"
                            disabled={index === 0}
                            onClick={() => moveNavItem(item.id, -1)}
                            size="icon-sm"
                            type="button"
                            variant="outline"
                          >
                            <ArrowUp aria-hidden="true" data-icon="inline-start" />
                          </Button>
                          <Button
                            aria-label="Move navigation item down"
                            disabled={index === content.header.navigation.items.length - 1}
                            onClick={() => moveNavItem(item.id, 1)}
                            size="icon-sm"
                            type="button"
                            variant="outline"
                          >
                            <ArrowDown aria-hidden="true" data-icon="inline-start" />
                          </Button>
                          <Button
                            onClick={() => void removeNavItem(item.id)}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            Remove
                          </Button>
                        </div>
                      </div>

                      <details className="mt-4">
                        <summary className="cursor-pointer text-sm font-medium">Dropdown links (optional)</summary>
                        <div className="mt-3 flex flex-col gap-3">
                          {item.children.map((child, childIndex) => (
                            <div className="rounded-lg border border-border p-3" key={child.id}>
                              <div className="grid gap-3 md:grid-cols-2">
                                <Field>
                                  <FieldLabel htmlFor={`nav-child-${child.id}-label`}>Label</FieldLabel>
                                  <Input
                                    aria-invalid={Boolean(
                                      fieldErrors[`header.navigation.items.${index}.children.${childIndex}.label`],
                                    )}
                                    id={`nav-child-${child.id}-label`}
                                    maxLength={60}
                                    onChange={(event) =>
                                      setContent((current) => {
                                        const items = [...current.header.navigation.items];
                                        const parent = { ...items[index] };
                                        const children = [...parent.children];
                                        children[childIndex] = {
                                          ...children[childIndex],
                                          label: event.target.value,
                                        };
                                        parent.children = children;
                                        items[index] = parent;
                                        return {
                                          ...current,
                                          header: {
                                            ...current.header,
                                            navigation: { ...current.header.navigation, items },
                                          },
                                        };
                                      })
                                    }
                                    value={child.label}
                                  />
                                  <FieldMessages
                                    messages={
                                      fieldErrors[`header.navigation.items.${index}.children.${childIndex}.label`]
                                    }
                                  />
                                </Field>
                                <Field>
                                  <FieldLabel htmlFor={`nav-child-${child.id}-href`}>Link</FieldLabel>
                                  <Input
                                    aria-invalid={Boolean(
                                      fieldErrors[`header.navigation.items.${index}.children.${childIndex}.href`],
                                    )}
                                    id={`nav-child-${child.id}-href`}
                                    maxLength={200}
                                    onChange={(event) =>
                                      setContent((current) => {
                                        const items = [...current.header.navigation.items];
                                        const parent = { ...items[index] };
                                        const children = [...parent.children];
                                        children[childIndex] = {
                                          ...children[childIndex],
                                          href: event.target.value,
                                        };
                                        parent.children = children;
                                        items[index] = parent;
                                        return {
                                          ...current,
                                          header: {
                                            ...current.header,
                                            navigation: { ...current.header.navigation, items },
                                          },
                                        };
                                      })
                                    }
                                    placeholder="/about#beliefs"
                                    value={child.href}
                                  />
                                  <FieldMessages
                                    messages={
                                      fieldErrors[`header.navigation.items.${index}.children.${childIndex}.href`]
                                    }
                                  />
                                </Field>
                              </div>

                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                <label
                                  className="inline-flex min-h-9 items-center gap-1.5 px-1 text-xs text-muted-foreground"
                                  htmlFor={`nav-child-${child.id}-hidden`}
                                >
                                  <input
                                    checked={child.hidden}
                                    className="size-4 accent-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                    id={`nav-child-${child.id}-hidden`}
                                    onChange={(event) =>
                                      setContent((current) => {
                                        const items = [...current.header.navigation.items];
                                        const parent = { ...items[index] };
                                        const children = [...parent.children];
                                        children[childIndex] = {
                                          ...children[childIndex],
                                          hidden: event.target.checked,
                                        };
                                        parent.children = children;
                                        items[index] = parent;
                                        return {
                                          ...current,
                                          header: {
                                            ...current.header,
                                            navigation: { ...current.header.navigation, items },
                                          },
                                        };
                                      })
                                    }
                                    type="checkbox"
                                  />
                                  Hide
                                </label>

                                <div className="flex flex-wrap items-center gap-2">
                                  <Button
                                    aria-label="Move dropdown item up"
                                    disabled={childIndex === 0}
                                    onClick={() => moveNavChild(item.id, child.id, -1)}
                                    size="icon-sm"
                                    type="button"
                                    variant="outline"
                                  >
                                    <ArrowUp aria-hidden="true" data-icon="inline-start" />
                                  </Button>
                                  <Button
                                    aria-label="Move dropdown item down"
                                    disabled={childIndex === item.children.length - 1}
                                    onClick={() => moveNavChild(item.id, child.id, 1)}
                                    size="icon-sm"
                                    type="button"
                                    variant="outline"
                                  >
                                    <ArrowDown aria-hidden="true" data-icon="inline-start" />
                                  </Button>
                                  <Button
                                    onClick={() => void removeNavChild(item.id, child.id)}
                                    size="sm"
                                    type="button"
                                    variant="outline"
                                  >
                                    Remove
                                  </Button>
                                </div>
                              </div>
                            </div>
                          ))}

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Button
                              disabled={item.children.length >= 12}
                              onClick={() => addNavChild(item.id)}
                              type="button"
                              variant="outline"
                            >
                              Add dropdown link
                            </Button>
                            {item.children.length >= 12 && (
                              <span className="text-xs text-muted-foreground">Max 12 dropdown links.</span>
                            )}
                          </div>
                        </div>
                      </details>
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      disabled={content.header.navigation.items.length >= 7}
                      onClick={() => addNavItem()}
                      type="button"
                      variant="outline"
                    >
                      Add menu item
                    </Button>
                    {content.header.navigation.items.length >= 7 && (
                      <span className="text-xs text-muted-foreground">Max 7 top-level items.</span>
                    )}
                  </div>
                </div>

                <div className="mt-6 rounded-xl border border-border p-4">
                  <h3 className="text-sm font-semibold">Plan a Visit button</h3>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="plan-visit-label">Label</FieldLabel>
                      <Input
                        aria-invalid={Boolean(fieldErrors["header.navigation.planVisit.label"])}
                        id="plan-visit-label"
                        maxLength={40}
                        onChange={(event) =>
                          setContent((current) => ({
                            ...current,
                            header: {
                              ...current.header,
                              navigation: {
                                ...current.header.navigation,
                                planVisit: {
                                  ...current.header.navigation.planVisit,
                                  label: event.target.value,
                                },
                              },
                            },
                          }))
                        }
                        value={content.header.navigation.planVisit.label}
                      />
                      <FieldMessages messages={fieldErrors["header.navigation.planVisit.label"]} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="plan-visit-href">Link</FieldLabel>
                      <Input
                        aria-invalid={Boolean(fieldErrors["header.navigation.planVisit.href"])}
                        id="plan-visit-href"
                        maxLength={200}
                        onChange={(event) =>
                          setContent((current) => ({
                            ...current,
                            header: {
                              ...current.header,
                              navigation: {
                                ...current.header.navigation,
                                planVisit: {
                                  ...current.header.navigation.planVisit,
                                  href: event.target.value,
                                },
                              },
                            },
                          }))
                        }
                        placeholder="/#contact"
                        value={content.header.navigation.planVisit.href}
                      />
                      <FieldMessages messages={fieldErrors["header.navigation.planVisit.href"]} />
                    </Field>
                  </div>
                  <div className="mt-3">
                    <label
                      className="inline-flex min-h-9 items-center gap-1.5 px-1 text-xs text-muted-foreground"
                      htmlFor="plan-visit-hidden"
                    >
                      <input
                        checked={content.header.navigation.planVisit.hidden}
                        className="size-4 accent-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        id="plan-visit-hidden"
                        onChange={(event) =>
                          setContent((current) => ({
                            ...current,
                            header: {
                              ...current.header,
                              navigation: {
                                ...current.header.navigation,
                                planVisit: {
                                  ...current.header.navigation.planVisit,
                                  hidden: event.target.checked,
                                },
                              },
                            },
                          }))
                        }
                        type="checkbox"
                      />
                      Hide Plan a Visit button
                    </label>
                  </div>
                </div>
              </FieldGroup>

              <div className="mt-4 border-t border-border pt-3">
                {draftActionButtons(true)}
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="about-editor-heading"
          className="mb-4 rounded-xl border border-border bg-card p-3 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              aria-controls="about-editor-panel"
              aria-expanded={openSection === "about"}
              className="scroll-mt-24 min-w-[140px] flex-1 justify-between px-2 text-left"
              id="about-editor-heading"
              onClick={() => void togglePanel("about")}
              ref={(element) => {
                sectionHeaderRefs.current.about = element;
              }}
              type="button"
              variant="ghost"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-semibold">About page</span>
                {JSON.stringify(content.about) !== JSON.stringify(savedDraftContent.about) && (
                  <>
                    <span
                      aria-label="Unsaved changes"
                      className="size-2 shrink-0 rounded-full bg-primary"
                      title="Unsaved changes"
                    />
                    <span className="sr-only">Unsaved changes</span>
                  </>
                )}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                  openSection === "about" ? "rotate-180" : ""
                }`}
              />
            </Button>
            <Button onClick={() => void resetAbout()} size="sm" type="button" variant="ghost">
              Reset About page to default
            </Button>
          </div>

          <div
            aria-hidden={openSection !== "about"}
            className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${
              openSection === "about" ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
            }`}
            id="about-editor-panel"
          >
            <div className="min-h-0 overflow-hidden" inert={openSection !== "about"}>
              <FieldGroup className="pb-2 pt-3">
                <div className="flex flex-col gap-6">
                  <div>
                    <h3 className="text-sm font-semibold">Who We Are</h3>
                    <Field className="mt-3">
                      <FieldLabel htmlFor="about-who-we-are-text">Text</FieldLabel>
                      <Textarea
                        aria-invalid={Boolean(fieldErrors["about.whoWeAre.text"])}
                        id="about-who-we-are-text"
                        maxLength={1200}
                        onChange={(event) =>
                          setContent((current) => ({
                            ...current,
                            about: {
                              ...current.about,
                              whoWeAre: { ...current.about.whoWeAre, text: event.target.value },
                            },
                          }))
                        }
                        rows={5}
                        value={content.about.whoWeAre.text}
                      />
                      <FieldMessages messages={fieldErrors["about.whoWeAre.text"]} />
                    </Field>
                    <div className="mt-4">{imageFields("about:whoWeAre", "1600 x 900 px", "Who We Are photo")}</div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold">Our Beliefs</h3>
                    <Field className="mt-3">
                      <FieldLabel htmlFor="about-beliefs-text">Text</FieldLabel>
                      <Textarea
                        aria-invalid={Boolean(fieldErrors["about.beliefs.text"])}
                        id="about-beliefs-text"
                        maxLength={2000}
                        onChange={(event) =>
                          setContent((current) => ({
                            ...current,
                            about: {
                              ...current.about,
                              beliefs: { ...current.about.beliefs, text: event.target.value },
                            },
                          }))
                        }
                        rows={6}
                        value={content.about.beliefs.text}
                      />
                      <FieldMessages messages={fieldErrors["about.beliefs.text"]} />
                    </Field>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold">Service Times</h3>
                    <Field className="mt-3">
                      <FieldLabel htmlFor="about-service-times-intro">Intro text (optional)</FieldLabel>
                      <Textarea
                        aria-invalid={Boolean(fieldErrors["about.serviceTimes.intro"])}
                        id="about-service-times-intro"
                        maxLength={800}
                        onChange={(event) =>
                          setContent((current) => ({
                            ...current,
                            about: {
                              ...current.about,
                              serviceTimes: {
                                ...current.about.serviceTimes,
                                intro: event.target.value,
                              },
                            },
                          }))
                        }
                        rows={3}
                        value={content.about.serviceTimes.intro}
                      />
                      <FieldDescription>Service time cards come from the Worship schedules admin page.</FieldDescription>
                      <FieldMessages messages={fieldErrors["about.serviceTimes.intro"]} />
                    </Field>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">Our Leaders</h3>
                      <Button onClick={() => addLeader()} type="button" variant="outline">
                        Add leader
                      </Button>
                    </div>

                    {content.about.leaders.length === 0 ? (
                      <p className="mt-3 text-sm text-muted-foreground">No leaders added yet.</p>
                    ) : (
                      <div className="mt-3 flex flex-col gap-3">
                        {content.about.leaders.map((leader, index) => (
                          <div className="rounded-xl border border-border p-4" key={leader.id}>
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="grid w-full gap-3 md:grid-cols-2">
                                <Field>
                                  <FieldLabel htmlFor={`leader-${leader.id}-name`}>Name</FieldLabel>
                                  <Input
                                    aria-invalid={Boolean(fieldErrors[`about.leaders.${index}.name`])}
                                    id={`leader-${leader.id}-name`}
                                    maxLength={120}
                                    onChange={(event) =>
                                      setContent((current) => {
                                        const leaders = [...current.about.leaders];
                                        leaders[index] = {
                                          ...leaders[index],
                                          name: event.target.value,
                                        };
                                        return {
                                          ...current,
                                          about: { ...current.about, leaders },
                                        };
                                      })
                                    }
                                    value={leader.name}
                                  />
                                  <FieldMessages messages={fieldErrors[`about.leaders.${index}.name`]} />
                                </Field>
                                <Field>
                                  <FieldLabel htmlFor={`leader-${leader.id}-role`}>Role</FieldLabel>
                                  <Input
                                    aria-invalid={Boolean(fieldErrors[`about.leaders.${index}.role`])}
                                    id={`leader-${leader.id}-role`}
                                    maxLength={120}
                                    onChange={(event) =>
                                      setContent((current) => {
                                        const leaders = [...current.about.leaders];
                                        leaders[index] = {
                                          ...leaders[index],
                                          role: event.target.value,
                                        };
                                        return {
                                          ...current,
                                          about: { ...current.about, leaders },
                                        };
                                      })
                                    }
                                    value={leader.role}
                                  />
                                  <FieldMessages messages={fieldErrors[`about.leaders.${index}.role`]} />
                                </Field>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <Button
                                  aria-label="Move leader up"
                                  disabled={index === 0}
                                  onClick={() => moveLeader(leader.id, -1)}
                                  size="icon-sm"
                                  type="button"
                                  variant="outline"
                                >
                                  <ArrowUp aria-hidden="true" data-icon="inline-start" />
                                </Button>
                                <Button
                                  aria-label="Move leader down"
                                  disabled={index === content.about.leaders.length - 1}
                                  onClick={() => moveLeader(leader.id, 1)}
                                  size="icon-sm"
                                  type="button"
                                  variant="outline"
                                >
                                  <ArrowDown aria-hidden="true" data-icon="inline-start" />
                                </Button>
                                <Button
                                  onClick={() => void removeLeader(leader.id)}
                                  size="sm"
                                  type="button"
                                  variant="outline"
                                >
                                  Remove
                                </Button>
                              </div>
                            </div>

                            <div className="mt-4">{imageFields(`about:leader:${leader.id}`, "800 x 800 px", "Leader photo")}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold">Contact / Visit call to action</h3>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <Field className="sm:col-span-2">
                        <FieldLabel htmlFor="about-cta-heading">Heading (optional)</FieldLabel>
                        <Input
                          aria-invalid={Boolean(fieldErrors["about.callToAction.heading"])}
                          id="about-cta-heading"
                          maxLength={120}
                          onChange={(event) =>
                            setContent((current) => ({
                              ...current,
                              about: {
                                ...current.about,
                                callToAction: {
                                  ...current.about.callToAction,
                                  heading: event.target.value,
                                },
                              },
                            }))
                          }
                          value={content.about.callToAction.heading}
                        />
                        <FieldMessages messages={fieldErrors["about.callToAction.heading"]} />
                      </Field>
                      <Field className="sm:col-span-2">
                        <FieldLabel htmlFor="about-cta-text">Text (optional)</FieldLabel>
                        <Textarea
                          aria-invalid={Boolean(fieldErrors["about.callToAction.text"])}
                          id="about-cta-text"
                          maxLength={500}
                          onChange={(event) =>
                            setContent((current) => ({
                              ...current,
                              about: {
                                ...current.about,
                                callToAction: {
                                  ...current.about.callToAction,
                                  text: event.target.value,
                                },
                              },
                            }))
                          }
                          rows={3}
                          value={content.about.callToAction.text}
                        />
                        <FieldMessages messages={fieldErrors["about.callToAction.text"]} />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="about-cta-button-label">Button label (optional)</FieldLabel>
                        <Input
                          aria-invalid={Boolean(fieldErrors["about.callToAction.buttonLabel"])}
                          id="about-cta-button-label"
                          maxLength={40}
                          onChange={(event) =>
                            setContent((current) => ({
                              ...current,
                              about: {
                                ...current.about,
                                callToAction: {
                                  ...current.about.callToAction,
                                  buttonLabel: event.target.value,
                                },
                              },
                            }))
                          }
                          value={content.about.callToAction.buttonLabel}
                        />
                        <FieldMessages messages={fieldErrors["about.callToAction.buttonLabel"]} />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="about-cta-button-href">Button link (optional)</FieldLabel>
                        <Input
                          aria-invalid={Boolean(fieldErrors["about.callToAction.buttonHref"])}
                          id="about-cta-button-href"
                          maxLength={200}
                          onChange={(event) =>
                            setContent((current) => ({
                              ...current,
                              about: {
                                ...current.about,
                                callToAction: {
                                  ...current.about.callToAction,
                                  buttonHref: event.target.value,
                                },
                              },
                            }))
                          }
                          placeholder="/#contact or https://..."
                          value={content.about.callToAction.buttonHref}
                        />
                        <FieldMessages messages={fieldErrors["about.callToAction.buttonHref"]} />
                      </Field>
                    </div>
                  </div>
                </div>
              </FieldGroup>

              <div className="mt-4 border-t border-border pt-3">
                {draftActionButtons(true)}
              </div>
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-3">

          {content.sectionOrder.map((section, index) => {
            const sectionIsOpen = openSection === section;
            const hasUnsavedChanges =
              getSectionSnapshot(content, section) !==
              getSectionSnapshot(savedDraftContent, section);

            return (
            <section
              aria-labelledby={`${section}-editor-heading`}
              className="rounded-xl border border-border bg-card p-3 sm:p-4"
              key={section}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  aria-controls={`${section}-editor-panel`}
                  aria-expanded={sectionIsOpen}
                  className="scroll-mt-24 min-w-[140px] flex-1 justify-between px-2 text-left"
                  id={`${section}-editor-heading`}
                  onClick={() => void togglePanel(section)}
                  ref={(element) => {
                    sectionHeaderRefs.current[section] = element;
                  }}
                  type="button"
                  variant="ghost"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm font-semibold">
                      {sectionTitles[section]}
                    </span>
                    {hasUnsavedChanges && (
                      <span
                        aria-label="Unsaved changes"
                        className="size-2 shrink-0 rounded-full bg-primary"
                        title="Unsaved changes"
                      />
                    )}
                    {hasUnsavedChanges && (
                      <span className="sr-only">Unsaved changes</span>
                    )}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                      sectionIsOpen ? "rotate-180" : ""
                    }`}
                  />
                </Button>
                <label
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 px-1 text-xs text-muted-foreground"
                  htmlFor={`${section}-visibility`}
                >
                    <input
                      checked={content.visibility[section]}
                      className="size-4 accent-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      id={`${section}-visibility`}
                      onChange={(event) => setVisibility(section, event.target.checked)}
                      type="checkbox"
                    />
                    Show
                </label>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    aria-label={`Move ${sectionTitles[section]} up`}
                    disabled={index === 0}
                    onClick={() => updateOrder(section, -1)}
                    size="icon-sm"
                    type="button"
                    variant="outline"
                  >
                    <ArrowUp aria-hidden="true" data-icon="inline-start" />
                  </Button>
                  <Button
                    aria-label={`Move ${sectionTitles[section]} down`}
                    disabled={index === content.sectionOrder.length - 1}
                    onClick={() => updateOrder(section, 1)}
                    size="icon-sm"
                    type="button"
                    variant="outline"
                  >
                    <ArrowDown aria-hidden="true" data-icon="inline-start" />
                  </Button>
                </div>
              </div>

              <div
                aria-hidden={!sectionIsOpen}
                className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${
                  sectionIsOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                }`}
                id={`${section}-editor-panel`}
              >
                <div className="min-h-0 overflow-hidden" inert={!sectionIsOpen}>
                  <FieldMessages messages={fieldErrors[`visibility.${section}`]} />
                  <div className="flex justify-end pt-3">
                    <Button
                      onClick={() => void resetSection(section)}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      Reset section to default
                    </Button>
                  </div>
              <FieldGroup className="pb-2 pt-3">
                {backgroundFields(section)}
                {section === "hero" && (
                  <>
                    <Field>
                      <FieldLabel htmlFor="hero-eyebrow">Eyebrow label (optional)</FieldLabel>
                      <Input
                        aria-invalid={Boolean(fieldErrors["hero.eyebrow"])}
                        id="hero-eyebrow"
                        maxLength={80}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          hero: { ...current.hero, eyebrow: event.target.value },
                        }))}
                        value={content.hero.eyebrow}
                      />
                      <FieldMessages messages={fieldErrors["hero.eyebrow"]} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="hero-headline">Headline</FieldLabel>
                      <Input
                        aria-invalid={Boolean(fieldErrors["hero.headline"])}
                        id="hero-headline"
                        maxLength={160}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          hero: { ...current.hero, headline: event.target.value },
                        }))}
                        value={content.hero.headline}
                      />
                      <FieldMessages messages={fieldErrors["hero.headline"]} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="hero-subtext">Subtext</FieldLabel>
                      <Textarea
                        aria-invalid={Boolean(fieldErrors["hero.subtext"])}
                        id="hero-subtext"
                        maxLength={1000}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          hero: { ...current.hero, subtext: event.target.value },
                        }))}
                        rows={3}
                        value={content.hero.subtext}
                      />
                      <FieldMessages messages={fieldErrors["hero.subtext"]} />
                    </Field>
                    {imageFields("hero", "1920 × 1080 px")}
                    <div className="flex flex-col gap-3 rounded-xl border border-border p-4">
                      <h3 className="text-sm font-medium">Sunday countdown</h3>
                      <label className="inline-flex items-center gap-2 text-sm" htmlFor="hero-countdown-enabled">
                        <input
                          checked={content.hero.countdownEnabled}
                          className="size-4 accent-current"
                          id="hero-countdown-enabled"
                          onChange={(event) => setContent((current) => ({
                            ...current,
                            hero: { ...current.hero, countdownEnabled: event.target.checked },
                          }))}
                          type="checkbox"
                        />
                        Show countdown to next service (Asia/Manila)
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field>
                          <FieldLabel htmlFor="hero-service-day">Service day</FieldLabel>
                          <select
                            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                            id="hero-service-day"
                            onChange={(event) => setContent((current) => ({
                              ...current,
                              hero: {
                                ...current.hero,
                                serviceDay: event.target.value as typeof current.hero.serviceDay,
                              },
                            }))}
                            value={content.hero.serviceDay}
                          >
                            <option value="">Not set</option>
                            <option value="0">Sunday</option>
                            <option value="1">Monday</option>
                            <option value="2">Tuesday</option>
                            <option value="3">Wednesday</option>
                            <option value="4">Thursday</option>
                            <option value="5">Friday</option>
                            <option value="6">Saturday</option>
                          </select>
                        </Field>
                        <Field>
                          <FieldLabel htmlFor="hero-service-time">Service time</FieldLabel>
                          <Input
                            aria-invalid={Boolean(fieldErrors["hero.serviceTime"])}
                            id="hero-service-time"
                            onChange={(event) => setContent((current) => ({
                              ...current,
                              hero: { ...current.hero, serviceTime: event.target.value },
                            }))}
                            type="time"
                            value={content.hero.serviceTime}
                          />
                          <FieldMessages messages={fieldErrors["hero.serviceTime"]} />
                        </Field>
                      </div>
                      <Field>
                        <FieldLabel htmlFor="hero-countdown-caption">Countdown caption (optional)</FieldLabel>
                        <Input
                          id="hero-countdown-caption"
                          maxLength={120}
                          onChange={(event) => setContent((current) => ({
                            ...current,
                            hero: { ...current.hero, countdownCaption: event.target.value },
                          }))}
                          placeholder="until Sunday Service"
                          value={content.hero.countdownCaption}
                        />
                      </Field>
                    </div>

                    <div className="flex flex-col gap-4 rounded-xl border border-border p-4">
                      <h3 className="text-sm font-medium">Plan your visit card</h3>
                      <Field>
                        <FieldLabel htmlFor="hero-plan-visit-heading">Card heading</FieldLabel>
                        <Input
                          id="hero-plan-visit-heading"
                          maxLength={80}
                          onChange={(event) => setContent((current) => ({
                            ...current,
                            hero: {
                              ...current.hero,
                              planVisit: { ...current.hero.planVisit, heading: event.target.value },
                            },
                          }))}
                          value={content.hero.planVisit.heading}
                        />
                      </Field>

                      {(["inPerson", "online"] as const).map((mode) => {
                        const label = mode === "inPerson" ? "In person" : "Online";
                        const opt = content.hero.planVisit[mode];
                        const updateOption = (field: keyof typeof opt, value: string) =>
                          setContent((current) => ({
                            ...current,
                            hero: {
                              ...current.hero,
                              planVisit: {
                                ...current.hero.planVisit,
                                [mode]: { ...current.hero.planVisit[mode], [field]: value },
                              },
                            },
                          }));

                        return (
                          <div className="flex flex-col gap-3 rounded-lg border border-border/80 bg-muted/20 p-3.5" key={mode}>
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                {label}
                              </h4>
                              {mode === "inPerson" && (content.contact.address || content.contact.mapUrl) && (
                                <Button
                                  onClick={() =>
                                    setContent((current) => ({
                                      ...current,
                                      hero: {
                                        ...current.hero,
                                        planVisit: {
                                          ...current.hero.planVisit,
                                          inPerson: {
                                            ...current.hero.planVisit.inPerson,
                                            where: current.hero.planVisit.inPerson.where || current.contact.address,
                                            buttonUrl: current.hero.planVisit.inPerson.buttonUrl || current.contact.mapUrl,
                                          },
                                        },
                                      },
                                    }))
                                  }
                                  size="sm"
                                  type="button"
                                  variant="outline"
                                >
                                  Fill from Contact
                                </Button>
                              )}
                            </div>
                            <Field>
                              <FieldLabel htmlFor={`plan-visit-${mode}-when`}>When</FieldLabel>
                              <Input
                                id={`plan-visit-${mode}-when`}
                                maxLength={200}
                                onChange={(e) => updateOption("when", e.target.value)}
                                value={opt.when}
                              />
                            </Field>
                            <Field>
                              <FieldLabel htmlFor={`plan-visit-${mode}-where`}>Where</FieldLabel>
                              <Input
                                id={`plan-visit-${mode}-where`}
                                maxLength={200}
                                onChange={(e) => updateOption("where", e.target.value)}
                                placeholder={mode === "inPerson" && content.contact.address ? `Defaults to: ${content.contact.address}` : ""}
                                value={opt.where}
                              />
                            </Field>
                            <Field>
                              <FieldLabel htmlFor={`plan-visit-${mode}-expect`}>What to expect</FieldLabel>
                              <Textarea
                                id={`plan-visit-${mode}-expect`}
                                maxLength={300}
                                onChange={(e) => updateOption("expect", e.target.value)}
                                rows={2}
                                value={opt.expect}
                              />
                            </Field>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <Field>
                                <FieldLabel htmlFor={`plan-visit-${mode}-btn-label`}>Button label</FieldLabel>
                                <Input
                                  id={`plan-visit-${mode}-btn-label`}
                                  maxLength={60}
                                  onChange={(e) => updateOption("buttonLabel", e.target.value)}
                                  value={opt.buttonLabel}
                                />
                              </Field>
                              <Field>
                                <FieldLabel htmlFor={`plan-visit-${mode}-btn-url`}>Button link (optional)</FieldLabel>
                                <Input
                                  aria-invalid={Boolean(fieldErrors[`hero.planVisit.${mode}.buttonUrl`])}
                                  id={`plan-visit-${mode}-btn-url`}
                                  onChange={(e) => updateOption("buttonUrl", e.target.value)}
                                  placeholder={mode === "inPerson" ? "Defaults to Contact map link" : "Defaults to Livestream / YouTube"}
                                  value={opt.buttonUrl}
                                />
                                <FieldMessages messages={fieldErrors[`hero.planVisit.${mode}.buttonUrl`]} />
                              </Field>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex flex-col gap-3">
                      <h3 className="text-sm font-medium">Buttons (up to two)</h3>
                      {content.hero.buttons.map((button, buttonIndex) => (
                        <div className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-2" key={buttonIndex}>
                          <Field>
                            <FieldLabel htmlFor={`hero-button-${buttonIndex}-label`}>Button {buttonIndex + 1} label</FieldLabel>
                            <Input
                              id={`hero-button-${buttonIndex}-label`}
                              maxLength={60}
                              aria-invalid={Boolean(fieldErrors[`hero.buttons.${buttonIndex}.label`])}
                              onChange={(event) => setContent((current) => ({
                                ...current,
                                hero: {
                                  ...current.hero,
                                  buttons: current.hero.buttons.map((item, itemIndex) =>
                                    itemIndex === buttonIndex ? { ...item, label: event.target.value } : item,
                                  ),
                                },
                              }))}
                              value={button.label}
                            />
                            <FieldMessages messages={fieldErrors[`hero.buttons.${buttonIndex}.label`]} />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor={`hero-button-${buttonIndex}-url`}>Button {buttonIndex + 1} link</FieldLabel>
                            <Input
                              aria-invalid={Boolean(fieldErrors[`hero.buttons.${buttonIndex}.url`])}
                              id={`hero-button-${buttonIndex}-url`}
                              onChange={(event) => setContent((current) => ({
                                ...current,
                                hero: {
                                  ...current.hero,
                                  buttons: current.hero.buttons.map((item, itemIndex) =>
                                    itemIndex === buttonIndex ? { ...item, url: event.target.value } : item,
                                  ),
                                },
                              }))}
                              type="text"
                              value={button.url}
                            />
                            <FieldMessages messages={fieldErrors[`hero.buttons.${buttonIndex}.url`]} />
                          </Field>
                          <Button
                            className="sm:col-span-2 sm:justify-self-start"
                            onClick={async () => {
                              if (
                                !(await confirmAction(
                                  "Remove this hero button?",
                                  "The button will be removed from this draft.",
                                  "Remove button",
                                ))
                              ) {
                                return;
                              }
                              setContent((current) => ({
                                ...current,
                                hero: {
                                  ...current.hero,
                                  buttons: current.hero.buttons.filter((_, itemIndex) => itemIndex !== buttonIndex),
                                },
                              }));
                            }}
                            type="button"
                            variant="outline"
                          >
                            Remove button
                          </Button>
                        </div>
                      ))}
                      {content.hero.buttons.length < 2 && (
                        <Button
                          className="w-fit"
                          onClick={() => setContent((current) => ({
                            ...current,
                            hero: {
                              ...current.hero,
                              buttons: [...current.hero.buttons, { label: "", url: "" }],
                            },
                          }))}
                          type="button"
                          variant="outline"
                        >
                          Add button
                        </Button>
                      )}
                    </div>
                  </>
                )}

                {section === "welcome" && (
                  <>
                    <Field>
                      <FieldLabel htmlFor="welcome-text">Welcome message</FieldLabel>
                      <Textarea
                        aria-invalid={Boolean(fieldErrors["welcome.text"])}
                        id="welcome-text"
                        maxLength={2000}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          welcome: { ...current.welcome, text: event.target.value },
                        }))}
                        rows={5}
                        value={content.welcome.text}
                      />
                      <FieldMessages messages={fieldErrors["welcome.text"]} />
                    </Field>
                    {imageFields("welcome", "1200 × 800 px")}
                  </>
                )}

                {section === "schedule" && (
                  <>
                    <Field>
                      <FieldLabel htmlFor="schedule-title">Section title</FieldLabel>
                      <Input id="schedule-title" maxLength={120} value={content.schedule.title} onChange={(event) => setContent((current) => ({ ...current, schedule: { ...current.schedule, title: event.target.value } }))} />
                      <FieldMessages messages={fieldErrors["schedule.title"]} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="schedule-intro">Intro line</FieldLabel>
                      <Textarea id="schedule-intro" maxLength={500} rows={2} value={content.schedule.intro} onChange={(event) => setContent((current) => ({ ...current, schedule: { ...current.schedule, intro: event.target.value } }))} />
                      <FieldMessages messages={fieldErrors["schedule.intro"]} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="schedule-count">Items to show</FieldLabel>
                      <Input id="schedule-count" type="number" min={1} max={100} value={content.schedule.count} onChange={(event) => setContent((current) => ({ ...current, schedule: { ...current.schedule, count: Number(event.target.value) } }))} />
                      <FieldDescription>Choose how many schedules appear before the View all link.</FieldDescription>
                      <FieldMessages messages={fieldErrors["schedule.count"]} />
                    </Field>
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="schedule-style-target">Style which text?</FieldLabel>
                        <select className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" id="schedule-style-target" value={scheduleStyleTarget} onChange={(event) => setScheduleStyleTarget(event.target.value)}>
                          <option value="title">Section title</option>
                          <option value="intro">Intro line</option>
                          <option value="cards">All schedule cards</option>
                          {schedules.map((schedule) => <option key={schedule.id} value={`card:${schedule.id}`}>{schedule.service_name} - {schedule.day}</option>)}
                        </select>
                        <FieldDescription>Choose one card or all cards. Changing a setting for all cards replaces that setting on individual cards; other settings stay unchanged.</FieldDescription>
                        {schedulesUnavailable && <FieldDescription>Schedule entries could not be loaded. Check the schedules database migration and reload this page.</FieldDescription>}
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="schedule-style-color">Text color</FieldLabel>
                        <div className="flex flex-wrap items-center gap-3">
                          <Input className="h-11 w-16 p-1" id="schedule-style-color" type="color" value={selectedScheduleStyle.textColor || "#000000"} onChange={(event) => updateScheduleStyle("textColor", event.target.value)} />
                          <span className="text-sm text-muted-foreground">{selectedScheduleStyle.textColor || "Using inherited color"}</span>
                          <Button type="button" size="sm" variant="outline" onClick={() => updateScheduleStyle("textColor", "")}>Use inherited color</Button>
                        </div>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="schedule-style-align">Text alignment</FieldLabel>
                        <select className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" id="schedule-style-align" value={selectedScheduleStyle.textAlign} onChange={(event) => updateScheduleStyle("textAlign", event.target.value as LandingPageTextAlignment)}>
                          <option value="inherit">Use inherited alignment</option><option value="left">Align left</option><option value="center">Center</option><option value="right">Align right</option><option value="justify">Justify</option>
                        </select>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="schedule-style-font">Theme font</FieldLabel>
                        <select className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" id="schedule-style-font" value={selectedScheduleStyle.fontFamily} onChange={(event) => updateScheduleStyle("fontFamily", event.target.value as LandingPageThemeFont)}>
                          <option value="inherit">Use inherited font</option><option value="theme-sans">Theme Sans (Geist)</option><option value="theme-mono">Theme Mono (Geist Mono)</option>
                        </select>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="schedule-style-size">Font size</FieldLabel>
                        <select className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" id="schedule-style-size" value={selectedScheduleStyle.fontSizeScale ?? "inherit"} onChange={(event) => updateScheduleStyle("fontSizeScale", event.target.value === "inherit" ? null : Number(event.target.value))}>
                          <option value="inherit">Use inherited size</option>
                          {Array.from({ length: 16 }, (_, index) => 75 + index * 5).map((size) => <option key={size} value={size}>{size}%</option>)}
                        </select>
                        <FieldDescription>Individual cards inherit from all cards, then the section. The title stays inside its schedule card.</FieldDescription>
                      </Field>
                    </FieldGroup>
                    <p className="text-sm text-muted-foreground">Schedule entries are managed separately and changes go live immediately when this section is published and visible. Refresh the preview after making changes.</p>
                    <a className="w-fit text-sm font-semibold text-brand underline underline-offset-4" href="/admin/schedules" rel="noopener noreferrer" target="_blank">Manage schedules (opens a new tab)</a>
                  </>
                )}

                {section === "livestream" && (
                  <>
                    <Field>
                      <FieldLabel htmlFor="livestream-title">Section title</FieldLabel>
                      <Input
                        id="livestream-title"
                        maxLength={120}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          livestream: { ...current.livestream, title: event.target.value },
                        }))}
                        value={content.livestream.title}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="livestream-intro">Intro line (optional)</FieldLabel>
                      <Textarea
                        id="livestream-intro"
                        maxLength={500}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          livestream: { ...current.livestream, intro: event.target.value },
                        }))}
                        rows={2}
                        value={content.livestream.intro}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="livestream-items-to-show">Past services to show in carousel</FieldLabel>
                      <Input
                        aria-describedby="livestream-count-help"
                        aria-invalid={Boolean(fieldErrors["livestream.itemsToShow"])}
                        id="livestream-items-to-show"
                        min={1}
                        max={20}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          livestream: { ...current.livestream, itemsToShow: Number(event.target.value) },
                        }))}
                        type="number"
                        value={content.livestream.itemsToShow}
                      />
                      <FieldDescription id="livestream-count-help">
                        How many past Sunday services to display in the carousel below the active stream.
                      </FieldDescription>
                      <FieldMessages messages={fieldErrors["livestream.itemsToShow"]} />
                    </Field>
                    <div className="rounded-xl border border-border bg-muted/40 p-4">
                      <p className="text-sm font-medium">Sunday Livestreams</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Stream links, service details, and the live status are managed in the Livestream Hub. Changes go live immediately without re-publishing.
                      </p>
                      <a
                        className="mt-3 inline-block text-sm font-semibold text-brand underline underline-offset-4"
                        href="/admin/livestream"
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        Manage Sunday Livestreams (opens a new tab)
                      </a>
                    </div>
                  </>
                )}

                {(section === "announcements" || section === "events") && (
                  <>
                    <Field>
                      <FieldLabel htmlFor={`${section}-title`}>Section title</FieldLabel>
                      <Input
                        id={`${section}-title`}
                        maxLength={120}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          [section]: { ...current[section], title: event.target.value },
                        }))}
                        value={content[section].title}
                      />
                      <FieldMessages messages={fieldErrors[`${section}.title`]} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor={`${section}-intro`}>Intro line</FieldLabel>
                      <Textarea
                        aria-invalid={Boolean(fieldErrors[`${section}.intro`])}
                        id={`${section}-intro`}
                        maxLength={500}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          [section]: { ...current[section], intro: event.target.value },
                        }))}
                        rows={2}
                        value={content[section].intro}
                      />
                      <FieldMessages messages={fieldErrors[`${section}.intro`]} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor={`${section}-count`}>Items to show</FieldLabel>
                      <select
                        className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
                        id={`${section}-count`}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          [section]: { ...current[section], count: Number(event.target.value) as 3 | 6 | 9 },
                        }))}
                        value={content[section].count}
                      >
                        {[3, 6, 9].map((count) => (
                          <option key={count} value={count}>{count}</option>
                        ))}
                      </select>
                    </Field>
                    {section === "events" && (
                      <>
                        <Field>
                          <FieldLabel htmlFor="events-empty-message">No events message (optional)</FieldLabel>
                          <Input
                            id="events-empty-message"
                            maxLength={200}
                            onChange={(event) => setContent((current) => ({
                              ...current,
                              events: { ...current.events, emptyMessage: event.target.value },
                            }))}
                            placeholder="Leave empty to hide the section when there are no upcoming events"
                            value={content.events.emptyMessage}
                          />
                        </Field>
                        <div className="rounded-xl border border-border bg-muted/40 p-4">
                          <p className="text-sm font-medium">Church Events</p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            Create events, enable registration, and export participant lists in Events.
                          </p>
                          <a
                            className="mt-3 inline-block text-sm font-semibold text-brand underline underline-offset-4"
                            href="/admin/events"
                            rel="noopener noreferrer"
                            target="_blank"
                          >
                            Manage events (opens a new tab)
                          </a>
                        </div>
                      </>
                    )}
                    {section === "announcements" && (
                      <>
                      <label className="inline-flex items-center gap-2 text-sm" htmlFor="announcements-chips-enabled">
                        <input
                          checked={content.announcements.chipsEnabled}
                          className="size-4 accent-current"
                          id="announcements-chips-enabled"
                          onChange={(event) => setContent((current) => ({
                            ...current,
                            announcements: { ...current.announcements, chipsEnabled: event.target.checked },
                          }))}
                          type="checkbox"
                        />
                        Show category filter chips
                      </label>
                      <div className="rounded-xl border border-border bg-muted/40 p-4">
                        <p className="text-sm font-medium">Church Announcements</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Create, categorize, and set optional expiry dates in Announcements.
                        </p>
                        <a
                          className="mt-3 inline-block text-sm font-semibold text-brand underline underline-offset-4"
                          href="/admin/announcements"
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          Manage announcements (opens a new tab)
                        </a>
                      </div>
                      <Field>
                        <FieldLabel htmlFor="announcements-pinned">Pin announcement to top</FieldLabel>
                        <select
                          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
                          id="announcements-pinned"
                          onChange={(event) => setContent((current) => ({
                            ...current,
                            announcements: {
                              ...current.announcements,
                              pinnedId: event.target.value || null,
                            },
                          }))}
                          value={content.announcements.pinnedId ?? ""}
                        >
                          <option value="">No pinned announcement</option>
                          {announcements.map((announcement) => (
                            <option key={announcement.id} value={announcement.id}>
                              {announcement.title}
                            </option>
                          ))}
                        </select>
                        <FieldDescription>
                          Only active announcements can be pinned.
                        </FieldDescription>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="announcement-card-target">Resize cards</FieldLabel>
                        <select className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40" id="announcement-card-target" value={announcementSizeTarget} onChange={(event) => setAnnouncementSizeTarget(event.target.value)}>
                          <option value="all">All announcement cards</option>
                          {announcements.map((announcement) => <option key={announcement.id} value={announcement.id}>{announcement.title}</option>)}
                        </select>
                        <FieldDescription>Choose all cards or a specific announcement. Changing a dimension for all cards replaces individual settings for that dimension.</FieldDescription>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="announcement-card-width">Card maximum width (px)</FieldLabel>
                        <Input aria-invalid={Boolean(fieldErrors[`${announcementSizeFieldPath}.width`])} id="announcement-card-width" type="number" min={160} max={900} placeholder="Automatic" value={selectedAnnouncementSize.width ?? ""} onChange={(event) => setContent((current) => ({ ...current, announcements: updateAnnouncementCardSize(current.announcements, announcementSizeTarget, "width", event.target.value === "" ? null : Number(event.target.value)) }))} />
                        <FieldDescription>160-900 px. Leave blank to use {announcementSizeTarget === "all" ? "the automatic layout" : "the all-card setting"}. Cards shrink to fit small screens.</FieldDescription>
                        <FieldMessages messages={fieldErrors[`${announcementSizeFieldPath}.width`]} />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="announcement-card-height">Card height (px)</FieldLabel>
                        <Input aria-invalid={Boolean(fieldErrors[`${announcementSizeFieldPath}.height`])} id="announcement-card-height" type="number" min={220} max={1000} placeholder="Automatic" value={selectedAnnouncementSize.height ?? ""} onChange={(event) => setContent((current) => ({ ...current, announcements: updateAnnouncementCardSize(current.announcements, announcementSizeTarget, "height", event.target.value === "" ? null : Number(event.target.value)) }))} />
                        <FieldDescription>220-1000 px. Leave blank to use {announcementSizeTarget === "all" ? "the automatic layout" : "the all-card setting"}. Cards grow if their text needs more room.</FieldDescription>
                        <FieldMessages messages={fieldErrors[`${announcementSizeFieldPath}.height`]} />
                      </Field>
                      </>
                    )}
                  </>
                )}

                {section === "devotionals" && (
                  <Field>
                    <FieldLabel htmlFor="devotional-count">Devotionals to show</FieldLabel>
                    <Input
                      aria-invalid={Boolean(fieldErrors["devotionals.count"])}
                      id="devotional-count"
                      max={12}
                      min={1}
                      onChange={(event) => setContent((current) => ({
                        ...current,
                        devotionals: { count: Number(event.target.value) },
                      }))}
                      type="number"
                      value={content.devotionals.count}
                    />
                    <FieldMessages messages={fieldErrors["devotionals.count"]} />
                    <FieldDescription>
                      Published devotionals link to the existing devotionals page.
                    </FieldDescription>
                  </Field>
                )}

                {section === "prayerWall" && (
                  <>
                    <Field>
                      <FieldLabel htmlFor="prayer-wall-title">Section title</FieldLabel>
                      <Input
                        id="prayer-wall-title"
                        maxLength={120}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          prayerWall: { ...current.prayerWall, title: event.target.value },
                        }))}
                        value={content.prayerWall.title}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="prayer-wall-intro">Intro line (optional)</FieldLabel>
                      <Textarea
                        id="prayer-wall-intro"
                        maxLength={500}
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          prayerWall: { ...current.prayerWall, intro: event.target.value },
                        }))}
                        rows={2}
                        value={content.prayerWall.intro}
                      />
                    </Field>
                    <label className="inline-flex items-center gap-2 text-sm" htmlFor="prayer-wall-show-wall">
                      <input
                        checked={content.prayerWall.showWall}
                        className="size-4 accent-current"
                        id="prayer-wall-show-wall"
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          prayerWall: { ...current.prayerWall, showWall: event.target.checked },
                        }))}
                        type="checkbox"
                      />
                      Show approved prayer wall next to the form
                    </label>
                    <Field>
                      <FieldLabel htmlFor="prayer-wall-count">Requests to show</FieldLabel>
                      <select
                        className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
                        id="prayer-wall-count"
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          prayerWall: {
                            ...current.prayerWall,
                            count: Number(event.target.value) as 3 | 6 | 9 | 12,
                          },
                        }))}
                        value={content.prayerWall.count}
                      >
                        {[3, 6, 9, 12].map((count) => (
                          <option key={count} value={count}>{count}</option>
                        ))}
                      </select>
                    </Field>
                    <div className="rounded-xl border border-border bg-muted/40 p-4">
                      <p className="text-sm font-medium">Prayer Request Moderation</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Approve shared requests and review private or reported requests.
                      </p>
                      <a
                        className="mt-3 inline-block text-sm font-semibold text-brand underline underline-offset-4"
                        href="/admin/prayer-requests"
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        Manage prayer requests (opens a new tab)
                      </a>
                    </div>
                  </>
                )}

                {section === "contact" && (
                  <FieldGroup>
                    <FieldDescription>
                      Choose a text color and optional custom icon for each item. Clear a color to use the section text color. Use contrasting colors for readability.
                    </FieldDescription>
                    {([
                      ["address", "Address"],
                      ["phone", "Phone"],
                      ["email", "Email"],
                      ["facebookUrl", "Facebook link"],
                      ["mapUrl", "Map link"],
                    ] as const).map(([field, label]) => (
                      <div className="flex min-w-0 flex-col gap-4 rounded-xl border border-border p-4" key={field}>
                        <Field>
                          <FieldLabel htmlFor={`contact-${field}`}>{label}</FieldLabel>
                          <Input
                            aria-invalid={Boolean(fieldErrors[`contact.${field}`])}
                            id={`contact-${field}`}
                            maxLength={field === "address" ? 500 : field === "phone" ? 50 : field.endsWith("Url") ? 2048 : 254}
                            onChange={(event) => setContent((current) => ({
                              ...current,
                              contact: { ...current.contact, [field]: event.target.value },
                            }))}
                            type={field === "email" ? "email" : field.endsWith("Url") ? "url" : "text"}
                            value={content.contact[field]}
                          />
                          <FieldMessages messages={fieldErrors[`contact.${field}`]} />
                        </Field>
                        <Field>
                          <FieldLabel htmlFor={`contact-${field}-color`}>{label} text color</FieldLabel>
                          <div className="flex flex-wrap items-center gap-3">
                            <Input
                              className="h-11 w-16 p-1"
                              id={`contact-${field}-color`}
                              onChange={(event) => setContent((current) => ({
                                ...current, contact: { ...current.contact, appearance: {
                                  ...current.contact.appearance,
                                  [field]: { ...current.contact.appearance[field], textColor: event.target.value },
                                } },
                              }))}
                              type="color"
                              value={content.contact.appearance[field].textColor || content.sectionBackgrounds.contact.textColor || "#000000"}
                            />
                            <span className="text-sm text-muted-foreground">{content.contact.appearance[field].textColor || "Using section text color"}</span>
                            {content.contact.appearance[field].textColor && (
                              <Button onClick={() => setContent((current) => ({
                                ...current, contact: { ...current.contact, appearance: {
                                  ...current.contact.appearance,
                                  [field]: { ...current.contact.appearance[field], textColor: "" },
                                } },
                              }))} size="sm" type="button" variant="outline">Clear color</Button>
                            )}
                          </div>
                          <FieldMessages messages={fieldErrors[`contact.appearance.${field}.textColor`]} />
                        </Field>
                        <details>
                          <summary className="cursor-pointer text-sm font-medium">Custom {label.toLowerCase()} icon (optional)</summary>
                          <div className="mt-3">{imageFields(`contact:${field}`, "128 x 128 px", `${label} icon`)}</div>
                        </details>
                      </div>
                    ))}
                  </FieldGroup>
                )}
              </FieldGroup>
                  <div className="mt-4 border-t border-border pt-3">
                    {draftActionButtons(true)}
                  </div>
                </div>
              </div>
            </section>
            );
          })}
          <section
            aria-labelledby="footer-editor-heading"
            className="rounded-xl border border-border bg-card p-3 sm:p-4"
          >
            <Button
              aria-controls="footer-editor-panel"
              aria-expanded={openSection === "footer"}
              className="scroll-mt-24 w-full justify-between px-2 text-left"
              id="footer-editor-heading"
              onClick={() => void togglePanel("footer")}
              ref={(element) => {
                sectionHeaderRefs.current.footer = element;
              }}
              type="button"
              variant="ghost"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-semibold">Footer</span>
                {JSON.stringify(content.footer) !== JSON.stringify(savedDraftContent.footer) && (
                  <>
                    <span
                      aria-label="Unsaved changes"
                      className="size-2 shrink-0 rounded-full bg-primary"
                      title="Unsaved changes"
                    />
                    <span className="sr-only">Unsaved changes</span>
                  </>
                )}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                  openSection === "footer" ? "rotate-180" : ""
                }`}
              />
            </Button>
            <div
              aria-hidden={openSection !== "footer"}
              className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${
                openSection === "footer" ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
              }`}
              id="footer-editor-panel"
            >
              <div className="min-h-0 overflow-hidden" inert={openSection !== "footer"}>
                <div className="flex justify-end pt-3">
                  <Button
                    onClick={() => void resetFooter()}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    Reset footer to default
                  </Button>
                </div>
                <FieldGroup className="pb-2 pt-3">
                  <Field>
                    <FieldLabel htmlFor="footer-title">Footer title</FieldLabel>
                    <Input
                      aria-invalid={Boolean(fieldErrors["footer.title"])}
                      id="footer-title"
                      maxLength={120}
                      onChange={(event) => setContent((current) => ({
                        ...current,
                        footer: { ...current.footer, title: event.target.value },
                      }))}
                      value={content.footer.title}
                    />
                    <FieldMessages messages={fieldErrors["footer.title"]} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="footer-text">Footer text (optional)</FieldLabel>
                    <Textarea
                      aria-invalid={Boolean(fieldErrors["footer.text"])}
                      id="footer-text"
                      maxLength={500}
                      onChange={(event) => setContent((current) => ({
                        ...current,
                        footer: { ...current.footer, text: event.target.value },
                      }))}
                      placeholder="Add a copyright or other short footer message"
                      rows={2}
                      value={content.footer.text}
                    />
                    <FieldDescription>
                      Leave empty to show no additional footer message.
                    </FieldDescription>
                    <FieldMessages messages={fieldErrors["footer.text"]} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="footer-background-color">Footer background color (optional)</FieldLabel>
                    <div className="flex flex-wrap items-center gap-3">
                      <Input
                        className="h-11 w-16 p-1"
                        id="footer-background-color"
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          footer: { ...current.footer, backgroundColor: event.target.value },
                        }))}
                        type="color"
                        value={content.footer.backgroundColor || "#00525d"}
                      />
                      <span className="text-sm text-muted-foreground">
                        {content.footer.backgroundColor || "Using the theme background color"}
                      </span>
                      {content.footer.backgroundColor && (
                        <Button
                          onClick={() => setContent((current) => ({
                            ...current,
                            footer: { ...current.footer, backgroundColor: "" },
                          }))}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          Use theme color
                        </Button>
                      )}
                    </div>
                    <FieldDescription>Choose a background with enough contrast against the footer text.</FieldDescription>
                    <FieldMessages messages={fieldErrors["footer.backgroundColor"]} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="footer-text-color">Footer text color (optional)</FieldLabel>
                    <div className="flex flex-wrap items-center gap-3">
                      <Input
                        aria-label="Footer text color"
                        className="h-11 w-16 p-1"
                        id="footer-text-color"
                        onChange={(event) => setContent((current) => ({
                          ...current,
                          footer: { ...current.footer, textColor: event.target.value },
                        }))}
                        type="color"
                        value={content.footer.textColor || "#ffffff"}
                      />
                      <span className="text-sm text-muted-foreground">
                        {content.footer.textColor || "Using the current footer text color"}
                      </span>
                      {content.footer.textColor && (
                        <Button
                          onClick={() => setContent((current) => ({
                            ...current,
                            footer: { ...current.footer, textColor: "" },
                          }))}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          Clear color
                        </Button>
                      )}
                    </div>
                    <FieldDescription>
                      Applies to the footer title and message. Choose a color with enough contrast against the footer background.
                    </FieldDescription>
                    <FieldMessages messages={fieldErrors["footer.textColor"]} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="footer-padding">Footer vertical spacing</FieldLabel>
                    <Input
                      aria-valuetext={`${content.footer.paddingY} pixels above and below`}
                      id="footer-padding"
                      max={48}
                      min={0}
                      onChange={(event) => setContent((current) => ({
                        ...current,
                        footer: { ...current.footer, paddingY: Number(event.target.value) },
                      }))}
                      step={2}
                      type="range"
                      value={content.footer.paddingY}
                    />
                    <FieldDescription>
                      {content.footer.paddingY}px above and below. Reduce this to make the public footer more compact.
                    </FieldDescription>
                    <FieldMessages messages={fieldErrors["footer.paddingY"]} />
                  </Field>
                  <TextStyleFields
                    fieldErrors={fieldErrors}
                    fieldPrefix="footer"
                    fontFamily={content.footer.fontFamily}
                    fontSizeScale={content.footer.fontSizeScale}
                    idPrefix="footer"
                    onChange={(field, value) => setContent((current) => ({
                      ...current,
                      footer: { ...current.footer, [field]: value },
                    }))}
                    textAlign={content.footer.textAlign}
                    onFontSizeScaleChange={(fontSizeScale) => setContent((current) => ({
                      ...current,
                      footer: { ...current.footer, fontSizeScale },
                    }))}
                  />
                </FieldGroup>
                <div className="mt-4 border-t border-border pt-3">
                  {draftActionButtons(true)}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      <aside className="xl:sticky xl:top-24">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Live preview</h2>
            <p className="text-sm text-muted-foreground">Shows your draft using the real landing page at the selected screen width.</p>
          </div>
          <div aria-label="Preview size" className="flex gap-2">
            <Button aria-pressed={previewDevice === "desktop"} onClick={() => setPreviewDevice("desktop")} size="sm" type="button" variant={previewDevice === "desktop" ? "default" : "outline"}>Desktop</Button>
            <Button aria-pressed={previewDevice === "mobile"} onClick={() => setPreviewDevice("mobile")} size="sm" type="button" variant={previewDevice === "mobile" ? "default" : "outline"}>Mobile</Button>
            <Button onClick={() => setPreviewVersion((version) => version + 1)} size="sm" type="button" variant="outline">Refresh preview</Button>
          </div>
        </div>
        <LandingPagePreviewFrame key={previewVersion} content={content} imageUrls={uploadedUrls} device={previewDevice} />
        <Dialog>
          <DialogTrigger render={<Button className="mt-3" type="button" variant="outline" />}>Enlarge preview</DialogTrigger>
          <DialogContent className="h-[90dvh] w-[96vw] max-w-none grid-rows-[auto_auto_1fr] sm:max-w-none">
            <DialogHeader>
              <DialogTitle>Landing page preview</DialogTitle>
              <DialogDescription>Preview your unpublished changes at the selected screen width.</DialogDescription>
            </DialogHeader>
            <div aria-label="Preview size" className="flex gap-2">
              <Button aria-pressed={previewDevice === "desktop"} onClick={() => setPreviewDevice("desktop")} size="sm" type="button" variant={previewDevice === "desktop" ? "default" : "outline"}>Desktop</Button>
              <Button aria-pressed={previewDevice === "mobile"} onClick={() => setPreviewDevice("mobile")} size="sm" type="button" variant={previewDevice === "mobile" ? "default" : "outline"}>Mobile</Button>
              <Button onClick={() => setPreviewVersion((version) => version + 1)} size="sm" type="button" variant="outline">Refresh preview</Button>
            </div>
            <LandingPagePreviewFrame key={previewVersion} content={content} imageUrls={uploadedUrls} device={previewDevice} expanded />
          </DialogContent>
        </Dialog>
      </aside>
    </div>
  );
}
