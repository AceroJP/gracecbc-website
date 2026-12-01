import { ExternalLink, Mail, MapPin, MessageCircle, Navigation, Phone } from "lucide-react";
import type { LandingPageContent } from "@/lib/landing-page";

type ContactDetailsProps = {
  contact: LandingPageContent["contact"];
  imageUrls?: Record<string, string | null>;
  sectionTextColor?: string;
};

export function ContactDetails({ contact, sectionTextColor }: ContactDetailsProps) {
  const cleanPhone = contact.phone.replace(/[^\d+]/g, "");
  const buttons = [
    {
      key: "mapUrl",
      label: "Get directions",
      href: contact.mapUrl,
      icon: Navigation,
      primary: true,
      external: true,
    },
    {
      key: "phone",
      label: "Call us",
      href: contact.phone ? `tel:${cleanPhone}` : "",
      icon: Phone,
      primary: false,
      external: false,
    },
    {
      key: "email",
      label: "Email us",
      href: contact.email ? `mailto:${contact.email}` : "",
      icon: Mail,
      primary: false,
      external: false,
    },
    {
      key: "facebookUrl",
      label: "Facebook",
      href: contact.facebookUrl,
      icon: MessageCircle,
      primary: false,
      external: true,
    },
  ].filter((btn) => Boolean(btn.href));

  return (
    <div className="mt-4 flex flex-col gap-5" style={{ color: sectionTextColor || undefined }}>
      {contact.address && (
        <p className="flex items-start gap-2 text-sm leading-6 text-muted-foreground sm:text-base">
          <MapPin aria-hidden="true" className="mt-1 size-4 shrink-0 text-brand" />
          <span>{contact.address}</span>
        </p>
      )}

      {contact.mapUrl && (
        <a
          className="group flex min-h-44 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-brand/10 p-6 text-center transition hover:border-brand/50 hover:bg-brand/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          href={contact.mapUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          <span className="flex size-11 items-center justify-center rounded-full bg-brand text-white shadow-sm transition-transform group-hover:scale-105">
            <MapPin aria-hidden="true" className="size-5" />
          </span>
          <span className="text-sm font-medium text-foreground">
            Map preview • Tap to open directions
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            Open in maps
            <ExternalLink aria-hidden="true" className="size-3" />
          </span>
        </a>
      )}

      {buttons.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {buttons.map(({ key, label, href, icon: Icon, primary, external }) => (
            <a
              className={
                primary
                  ? "inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  : "inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              }
              href={href}
              key={key}
              rel={external ? "noopener noreferrer" : undefined}
              target={external ? "_blank" : undefined}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
