"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Archive, Check, Copy, Download, MoreHorizontal, Search, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatEventTime, type ChurchEvent } from "@/lib/events";
import { closeRegistrationAction, duplicateEventAction, getEventRegistrationsAction, toggleCheckInAction } from "@/app/admin/events/actions";

type AdminEvent = ChurchEvent & { registrationCount: number; attendeeCount: number };
type Registration = { id: string; name: string; mobile: string; attendees: number; submittedAt: string; checkedInAt: string | null };

const churchToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());

function ended(event: ChurchEvent) {
  const date = event.end_date ?? event.event_date;
  return date < churchToday;
}

function statusFor(event: AdminEvent) {
  if (ended(event)) return event.registration_open ? ["Ended · registration still open", "amber"] : ["Ended", "gray"];
  if (!event.registration_enabled && !event.registration_open) return ["Draft", "gray"];
  if (event.registration_capacity !== null && event.attendeeCount >= event.registration_capacity) return ["Full", "gray"];
  if (event.registration_open) return ["Registration open", "green"];
  return ["Registration closed", "gray"];
}

function EventCard({ event, archived, onRefresh, onRegistrations }: { event: AdminEvent; archived?: boolean; onRefresh: () => void; onRegistrations: (event: AdminEvent, trigger: HTMLButtonElement) => void }) {
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status] = statusFor(event);
  const date = new Date(`${event.event_date}T00:00:00Z`);
  async function run(action: () => Promise<unknown>) { setBusy(true); try { await action(); onRefresh(); } finally { setBusy(false); } }
  return <Card className="overflow-visible"><CardContent className="grid gap-5 p-4 sm:grid-cols-[80px_1fr_auto] sm:items-center sm:p-5">
    <div className={cn("flex size-20 flex-col items-center justify-center rounded-xl bg-muted text-center", ended(event) && "text-muted-foreground")}><span className="text-xs font-medium uppercase">{new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(date)}</span><span className="text-3xl font-semibold leading-none">{date.getUTCDate()}</span></div>
    <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-semibold">{event.title}</h3><span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", status === "Registration open" ? "bg-emerald-100 text-emerald-800" : status.startsWith("Ended") ? "bg-amber-100 text-amber-800" : "bg-muted text-muted-foreground")}>{status}</span></div>
      <p className="mt-1 text-sm text-muted-foreground">{event.event_date}{event.end_date && event.end_date !== event.event_date ? ` – ${event.end_date}` : ""} · {formatEventTime(event.starts_at)}{event.ends_at ? ` – ${formatEventTime(event.ends_at)}` : ""}</p><p className="mt-1 text-sm text-muted-foreground">{event.location}</p>
      <div className="mt-4 max-w-md"><div className="flex justify-between text-xs text-muted-foreground"><span>{event.registration_capacity === null ? `${event.attendeeCount} participant${event.attendeeCount === 1 ? "" : "s"}` : `${event.attendeeCount} of ${event.registration_capacity} spots filled`}</span>{event.registration_capacity !== null && event.attendeeCount >= event.registration_capacity && <span className="font-semibold">Full</span>}</div>{event.registration_capacity !== null && <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (event.attendeeCount / event.registration_capacity) * 100)}%` }} /></div>}</div>
    </div>
    <div className="flex flex-wrap items-center gap-2 sm:justify-end"><Button onClick={(e) => onRegistrations(event, e.currentTarget)} size="sm" type="button" variant="outline">Registrations</Button><Link className={buttonVariants({ variant: "outline", size: "sm" })} href={`/admin/events?edit=${event.id}`}>Edit</Link><div className="relative"><Button aria-expanded={menu} aria-label={`More actions for ${event.title}`} disabled={busy} onClick={() => setMenu(!menu)} size="icon-sm" type="button" variant="outline"><MoreHorizontal /></Button>{menu && <div className="absolute right-0 z-20 mt-2 w-44 rounded-xl border bg-popover p-1 shadow-lg"><button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => void run(() => duplicateEventAction(event.id))}><Copy size={16} /> Duplicate</button>{!archived && <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => { if (confirm(`Archive “${event.title}”?`)) void run(() => closeRegistrationAction(event.id, "archive")); }}><Archive size={16} /> Archive</button>}<button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-destructive hover:bg-muted" onClick={() => { if (confirm(`Delete “${event.title}”?`)) void run(() => closeRegistrationAction(event.id, "delete")); }}>Delete</button></div>}</div></div>
  </CardContent></Card>;
}

export function EventHub({ events, archivedEvents }: { events: AdminEvent[]; archivedEvents: AdminEvent[] }) {
  const [tab, setTab] = useState<"upcoming" | "past" | "all" | "archived">(events.some((e) => !ended(e)) ? "upcoming" : "past");
  const [selected, setSelected] = useState<AdminEvent | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const filtered = tab === "archived" ? archivedEvents : events.filter((e) => tab === "all" || (tab === "past" ? ended(e) : !ended(e)));
  const attention = events.filter((e) => ended(e) && e.registration_open);
  const total = events.filter((e) => !ended(e)).reduce((sum, e) => sum + e.attendeeCount, 0);
  async function open(event: AdminEvent, trigger: HTMLButtonElement) { triggerRef.current = trigger; setSelected(event); setLoading(true); try { setRegistrations(await getEventRegistrationsAction(event.id)); } finally { setLoading(false); } }
  useEffect(() => { if (!selected) return; const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setSelected(null); triggerRef.current?.focus(); } }; document.addEventListener("keydown", onKey); return () => document.removeEventListener("keydown", onKey); }, [selected]);
  const visibleRegs = useMemo(() => registrations.filter((r) => r.name.toLowerCase().includes(query.toLowerCase())), [registrations, query]);
  return <>
    <div className="grid gap-3 sm:grid-cols-3">{[[events.filter((e) => !ended(e)).length, "Upcoming events"], [total, "Total registrations"], [attention.length, "Needs attention"]].map(([value, label]) => <Card key={label}><CardContent className="p-4"><p className="text-3xl font-semibold">{value}</p><p className="mt-1 text-sm text-muted-foreground">{label}</p></CardContent></Card>)}</div>
    {attention.length > 0 && <div className="mt-4 grid gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">{attention.map((event) => <div className="flex flex-wrap items-center justify-between gap-3" key={event.id}><span><strong>{event.title}</strong> ended on {event.end_date ?? event.event_date} but registration is still open.</span><span className="flex gap-2"><Button onClick={() => void closeRegistrationAction(event.id, "close")} size="sm" type="button" variant="outline">Close registration</Button><button className="font-medium underline" onClick={() => document.getElementById(`event-${event.id}`)?.scrollIntoView()}>View</button></span></div>)}</div>}
    <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Event views">{(["upcoming", "past", "all", ...(archivedEvents.length ? ["archived"] : [])] as Array<"upcoming" | "past" | "all" | "archived">).map((value) => <button aria-selected={tab === value} className={cn("rounded-lg border px-4 py-2 text-sm", tab === value ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted")} key={value} onClick={() => setTab(value)} role="tab" type="button">{value[0].toUpperCase() + value.slice(1)}</button>)}</div>
    <div className="mt-4 grid gap-4">{filtered.length === 0 ? <Card><CardContent className="py-12 text-center"><p className="font-medium">No {tab} events yet.</p><p className="mt-1 text-sm text-muted-foreground">Add one, or duplicate a past event to start from its details.</p></CardContent></Card> : filtered.map((event) => <div id={`event-${event.id}`} key={event.id}><div className="hidden"><button ref={selected?.id === event.id ? triggerRef : undefined} /></div><EventCard event={event} archived={tab === "archived"} onRefresh={() => location.reload()} onRegistrations={open} /></div>)}</div>
    {selected && <div aria-label="Event registrations" aria-modal="true" className="fixed inset-0 z-50 bg-foreground/30" role="dialog"><aside className="absolute right-0 top-0 flex h-full w-full max-w-xl flex-col bg-background shadow-xl"><div className="flex items-center justify-between border-b p-5"><div><h2 className="font-semibold">{selected.title}</h2><p className="text-sm text-muted-foreground">{registrations.filter((r) => r.checkedInAt).length} of {registrations.length} checked in</p></div><Button aria-label="Close registrations" onClick={() => { setSelected(null); triggerRef.current?.focus(); }} size="icon-sm" type="button" variant="ghost"><X /></Button></div><div className="border-b p-4"><div className="flex gap-2"><div className="relative flex-1"><Search className="absolute left-3 top-3 size-4 text-muted-foreground" /><input aria-label="Search registrants" className="h-10 w-full rounded-lg border bg-background pl-9 pr-3 text-sm" onChange={(e) => setQuery(e.target.value)} placeholder="Search by name" value={query} /></div><select aria-label="Sort registrants" className="rounded-lg border px-2 text-sm"><option>Newest</option><option>Name</option></select></div><div className="mt-3 flex flex-wrap gap-2"><a className={buttonVariants({ variant: "outline", size: "sm" })} href={`/admin/events/${selected.id}/registrations/export`}> <Download /> Export CSV</a><Button onClick={() => navigator.clipboard.writeText(`${location.origin}/events/${selected.id}`)} size="sm" type="button" variant="outline">Copy sign-up link</Button></div></div><div className="flex-1 overflow-y-auto p-4">{loading ? <p className="text-sm text-muted-foreground">Loading registrants…</p> : visibleRegs.map((registration) => <div className="flex items-center justify-between gap-3 border-b py-3" key={registration.id}><div className="min-w-0"><p className="truncate text-sm font-medium">{registration.name}</p><p className="text-xs text-muted-foreground">{registration.mobile} · {registration.attendees} attendee{registration.attendees === 1 ? "" : "s"}</p></div><Button aria-pressed={Boolean(registration.checkedInAt)} onClick={async () => { const previous = registration.checkedInAt; setRegistrations((current) => current.map((r) => r.id === registration.id ? { ...r, checkedInAt: previous ? null : new Date().toISOString() } : r)); const result = await toggleCheckInAction(selected.id, registration.id, !previous); if (!result) setRegistrations((current) => current.map((r) => r.id === registration.id ? { ...r, checkedInAt: previous } : r)); }} size="sm" type="button" variant={registration.checkedInAt ? "default" : "outline"}>{registration.checkedInAt && <Check />} {registration.checkedInAt ? "Checked in" : "Check in"}</Button></div>)}<p className="mt-5 text-xs text-muted-foreground">This list is for church admins only.</p></div></aside></div>}
  </>;
}
