"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { business, nav } from "@/lib/content";
import { PhoneIcon } from "./Icons";

export default function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <header className={`header ${scrolled || open ? "header--scrolled" : ""}`}>
      <div className="container header__inner">
        <Link href="/" className="header__logo" aria-label="Tetnaz Grafix home">
          <Image src="/brand/logo.png" alt="Tetnaz Grafix" width={132} height={49} priority />
        </Link>

        <nav className={`header__nav ${open ? "is-open" : ""}`} aria-label="Main">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={isActive(n.href) ? "is-active" : ""} aria-current={isActive(n.href) ? "page" : undefined}>
              {n.label}
            </Link>
          ))}
          <a className="header__phone-mobile" href={`tel:${business.phoneE164}`}>
            <PhoneIcon /> {business.phoneDisplay}
          </a>
        </nav>

        <div className="header__actions">
          <a className="header__phone" href={`tel:${business.phoneE164}`}>
            <PhoneIcon size={16} /> {business.phoneDisplay}
          </a>
          <Link className="btn btn--primary btn--sm" href="/contact#quote">
            Get a quote
          </Link>
          <button
            className={`header__burger ${open ? "is-open" : ""}`}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            <span />
            <span />
          </button>
        </div>
      </div>
    </header>
  );
}
