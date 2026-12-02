import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { parseRegistrationFields } from "@/lib/registration";
import type { ChurchEvent } from "@/lib/events";
import { EditEventDialogWrapper } from "@/components/admin/edit-event-dialog";
import { EventHub } from "@/components/admin/event-hub";
import { EventSaveForm } from "@/components/admin/event-save-form";
import { RegistrationFieldsEditor } from "@/components/admin/registration-fields-editor";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Events" };

function EventFields({ event, prefix }: { event?: ChurchEvent; prefix: string }) {
  return <FieldGroup className="grid gap-4 sm:grid-cols-2">
    <Field><FieldLabel htmlFor={`${prefix}-title`}>Event title</FieldLabel><Input defaultValue={event?.title} id={`${prefix}-title`} maxLength={120} name="title" required /></Field>
    <Field><FieldLabel htmlFor={`${prefix}-location`}>Location</FieldLabel><Input defaultValue={event?.location} id={`${prefix}-location`} maxLength={200} name="location" required /></Field>
    <Field><FieldLabel htmlFor={`${prefix}-date`}>Start date</FieldLabel><Input defaultValue={event?.event_date} id={`${prefix}-date`} name="event_date" required type="date" /></Field>
    <Field><FieldLabel htmlFor={`${prefix}-end-date`}>End date (optional)</FieldLabel><Input defaultValue={event?.end_date ?? ""} id={`${prefix}-end-date`} name="end_date" type="date" /></Field>
    <Field><FieldLabel htmlFor={`${prefix}-starts-at`}>Starts</FieldLabel><Input defaultValue={event?.starts_at.slice(0, 5)} id={`${prefix}-starts-at`} name="starts_at" required type="time" /></Field>
    <Field><FieldLabel htmlFor={`${prefix}-ends-at`}>Ends (optional)</FieldLabel><Input defaultValue={event?.ends_at?.slice(0, 5) ?? ""} id={`${prefix}-ends-at`} name="ends_at" type="time" /></Field>
    <Field className="sm:col-span-2"><FieldLabel htmlFor={`${prefix}-description`}>Description</FieldLabel><Textarea defaultValue={event?.description} id={`${prefix}-description`} maxLength={3000} name="description" required rows={4} /></Field>
    <div className="sm:col-span-2"><RegistrationFieldsEditor capacity={event?.registration_capacity ?? null} closesAt={event?.registration_closes_at ?? null} deadline={event?.registration_deadline ?? null} enabled={event?.registration_enabled ?? false} fields={event ? parseRegistrationFields(event.registration_fields) : []} prefix={prefix} /></div>
  </FieldGroup>;
}

function EditEventDialog({ event }: { event: ChurchEvent }) {
  return <EditEventDialogWrapper><DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl"><DialogHeader><DialogTitle>Edit event</DialogTitle><DialogDescription>Changes are published immediately.</DialogDescription></DialogHeader><EventSaveForm eventId={event.id}><EventFields event={event} prefix={`edit-${event.id}`} /></EventSaveForm></DialogContent></EditEventDialogWrapper>;
}

type AdminEvent = ChurchEvent & { registrationCount: number; attendeeCount: number };
async function getEvents(): Promise<AdminEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("events").select("*").order("event_date").order("starts_at");
  if (error) throw new Error("Unable to load events.", { cause: error });
  return Promise.all(data.map(async (event) => {
    const { data: registrations, error: countError } = await supabase.from("event_registrations").select("attendees").eq("event_id", event.id);
    if (countError) throw new Error("Unable to count event registrations.", { cause: countError });
    return { ...event, registrationCount: registrations.length, attendeeCount: registrations.reduce((sum, row) => sum + (row.attendees ?? 1), 0) };
  }));
}

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const all = await getEvents();
  const { edit } = await searchParams;
  const editing = all.find((event) => event.id === edit);
  const events = all.filter((event) => !event.archived_at);
  const archivedEvents = all.filter((event) => event.archived_at);
  return <>
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Events</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Plan events, track sign-ups, and check people in on the day. Saving publishes immediately.</p></div><Dialog><DialogTrigger render={<Button className="w-fit" type="button" />}><Plus data-icon="inline-start" /> Add event</DialogTrigger><DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl"><DialogHeader><DialogTitle>Add event</DialogTitle><DialogDescription>New events appear on the public website as soon as they are saved.</DialogDescription></DialogHeader><EventSaveForm><EventFields prefix="new-event" /></EventSaveForm></DialogContent></Dialog></div>
    <section className="mt-7"><EventHub archivedEvents={archivedEvents} events={events} /></section>
    {editing && <EditEventDialog event={editing} />}
  </>;
}
