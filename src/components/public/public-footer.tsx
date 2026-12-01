import Link from "next/link";
import {
  getLandingPageFontFamily,
  getLandingPageTypographyStyleVariables,
  type LandingPageContent,
} from "@/lib/landing-page";
import type { PublicNavigation } from "@/lib/public-navigation";

type Props = {
  footer: LandingPageContent["footer"];
  contact?: LandingPageContent["contact"];
  navigation?: PublicNavigation;
};

export function PublicFooter({ footer, contact, navigation }: Props) {
  const contactItems = contact
    ? [
        contact.address ? { label: contact.address, href: "" } : null,
        contact.phone
          ? {
              label: contact.phone,
              href: `tel:${contact.phone.replace(/[^\d+]/g, "")}`,
            }
          : null,
        contact.email
          ? { label: contact.email, href: `mailto:${contact.email}` }
          : null,
      ].filter((item): item is { label: string; href: string } => Boolean(item))
    : [];

  const links = navigation?.items ?? [];

  return (
    <footer
      className="bg-brand text-white"
      style={{ backgroundColor: footer.backgroundColor || undefined }}
    >
      <div
        className="mx-auto flex max-w-7xl flex-col gap-6 px-6 sm:flex-row sm:items-center sm:justify-between sm:px-10 lg:px-12"
        data-section-text-align={footer.textAlign === "inherit" ? undefined : "true"}
        data-section-font-family={footer.fontFamily === "inherit" ? undefined : "true"}
        data-section-font-size={footer.fontSizeScale === 100 ? undefined : "true"}
        style={{
          paddingBlock: footer.paddingY,
          textAlign: footer.textAlign === "inherit" ? undefined : footer.textAlign,
          fontFamily: getLandingPageFontFamily(footer.fontFamily),
          ...getLandingPageTypographyStyleVariables(footer.fontSizeScale),
        }}
      >
        <div className="min-w-0">
          {footer.title && (
            <p
              className="text-base font-semibold tracking-tight"
              style={{ color: footer.textColor || undefined }}
            >
              {footer.title}
            </p>
          )}
          {footer.text && (
            <p
              className="mt-1.5 text-sm leading-6 text-white/80"
              style={{ color: footer.textColor || undefined }}
            >
              {footer.text}
            </p>
          )}
          {contactItems.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/75">
              {contactItems.map((item) =>
                item.href ? (
                  <a
                    className="underline-offset-4 hover:underline"
                    href={item.href}
                    key={item.label}
                    style={{ color: footer.textColor || undefined }}
                  >
                    {item.label}
                  </a>
                ) : (
                  <span key={item.label} style={{ color: footer.textColor || undefined }}>
                    {item.label}
                  </span>
                ),
              )}
            </div>
          )}
        </div>

        {links.length > 0 && (
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {links.map((item) => (
              <Link
                className="text-white/85 underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                href={item.href}
                key={item.id}
                style={{ color: footer.textColor || undefined }}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </footer>
  );
}
