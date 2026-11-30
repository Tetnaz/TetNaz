import Image from "next/image";
import Link from "next/link";
import { business, mapUrl, nav, services } from "@/lib/content";
import { MailIcon, PhoneIcon, PinIcon } from "./Icons";

export default function Footer() {
  const socials = business.socials.filter((s) => s.href);
  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div className="footer__brand">
          <Image src="/brand/logo.png" alt="Tetnaz Grafix" width={120} height={44} />
          <p>{business.tagline}. Design, print and branding from Nairobi.</p>
          {socials.length > 0 && (
            <div className="footer__social">
              {socials.map((s) => (
                <a key={s.label} href={s.href} target="_blank" rel="noopener">
                  {s.label}
                </a>
              ))}
            </div>
          )}
        </div>
        <div>
          <h3>Services</h3>
          <ul>
            {services.map((s) => (
              <li key={s.slug}>
                <Link href={`/services/${s.slug}`}>{s.title}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Company</h3>
          <ul>
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href}>{n.label}</Link>
              </li>
            ))}
            <li>
              <Link href="/contact#quote">Get a quote</Link>
            </li>
            <li>
              {/* A full page load keeps the admin's styles separate from the site's. */}
              <a href="/admin">Staff login</a>
            </li>
          </ul>
        </div>
        <div>
          <h3>Visit or call</h3>
          <ul className="footer__contact">
            <li>
              <PinIcon size={16} />
              <a href={mapUrl} target="_blank" rel="noopener">{business.address}</a>
            </li>
            <li>
              <PhoneIcon size={16} />
              <a href={`tel:${business.phoneE164}`}>{business.phoneDisplay}</a>
            </li>
            <li>
              <MailIcon size={16} />
              <a href={`mailto:${business.email}`}>{business.email}</a>
            </li>
          </ul>
        </div>
      </div>
      <p className="container footer__copy">
        © {new Date().getFullYear()} {business.name}. All rights reserved.
      </p>
    </footer>
  );
}
