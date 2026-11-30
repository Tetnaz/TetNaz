"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { business, nav, whatsappLink } from "@/lib/content";
import { PhoneIcon } from "./Icons";

export default function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`header ${scrolled ? "header--scrolled" : ""}`}>
      <div className="container header__inner">
        <a href="#top" className="header__logo" aria-label="Tetnaz Grafix home">
          <Image src="/brand/logo.png" alt="Tetnaz Grafix" width={132} height={49} priority />
        </a>

        <nav className={`header__nav ${open ? "is-open" : ""}`} aria-label="Main">
          {nav.map((n) => (
            <a key={n.href} href={n.href} onClick={() => setOpen(false)}>
              {n.label}
            </a>
          ))}
          <a className="header__phone-mobile" href={`tel:${business.phoneE164}`}>
            <PhoneIcon /> {business.phoneDisplay}
          </a>
        </nav>

        <div className="header__actions">
          <a className="header__phone" href={`tel:${business.phoneE164}`}>
            <PhoneIcon size={16} /> {business.phoneDisplay}
          </a>
          <a className="btn btn--primary btn--sm" href={whatsappLink("Hi Tetnaz Grafix, I'd like a quote.")} target="_blank" rel="noopener">
            Get a quote
          </a>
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
