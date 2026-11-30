"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { heroSlides, whatsappLink } from "@/lib/content";
import { ArrowIcon, WhatsAppIcon } from "./Icons";

const INTERVAL = 6000;

export default function HeroSlider() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const touchX = useRef<number | null>(null);
  const count = heroSlides.length;

  const go = useCallback((i: number) => setIndex(((i % count) + count) % count), [count]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    if (paused || reduced) return;
    const t = window.setTimeout(() => go(index + 1), INTERVAL);
    return () => window.clearTimeout(t);
  }, [index, paused, reduced, go]);

  // Pause while the tab is hidden.
  useEffect(() => {
    const on = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  return (
    <section
      className="slider"
      aria-roledescription="carousel"
      aria-label="Featured services"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(index + 1);
        if (e.key === "ArrowLeft") go(index - 1);
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
        touchX.current = null;
      }}
    >
      <div className="container slider__inner">
        <div className="slider__copy">
          {heroSlides.map((s, i) => {
            const Heading = i === 0 ? "h1" : "h2";
            return (
              <div
                key={s.title}
                className={`slide-copy ${i === index ? "is-active" : ""}`}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${count}`}
                aria-hidden={i !== index}
                inert={i !== index}
              >
                <p className="eyebrow">
                  <span className="cmyk" aria-hidden="true"><i /><i /><i /><i /></span>
                  {s.eyebrow}
                </p>
                <Heading className="slide-copy__title">
                  {s.title} <span className="hl">{s.highlight}</span>
                </Heading>
                <p className="lead">{s.body}</p>
                <div className="hero__ctas">
                  <a className="btn btn--primary btn--lg" href={whatsappLink(s.whatsapp)} target="_blank" rel="noopener">
                    <WhatsAppIcon /> Get a quote
                  </a>
                  <Link className="btn btn--ghost btn--lg" href={s.href}>
                    {s.cta} <ArrowIcon />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        <div className="slider__media">
          {heroSlides.map((s, i) => (
            <div
              key={s.image}
              className={`slide-media ${s.fit === "contain" ? "slide-media--contain" : ""} ${i === index ? "is-active" : ""}`}
              aria-hidden={i !== index}
            >
              <Image
                src={s.image}
                alt={s.alt}
                fill
                priority={i === 0}
                sizes="(max-width: 900px) 100vw, 50vw"
                style={s.position ? { objectPosition: s.position } : undefined}
              />
              <span className="slide-media__tag">{s.tag}</span>
            </div>
          ))}
        </div>

        <div className="slider__controls">
          <button className="slider__arrow" onClick={() => go(index - 1)} aria-label="Previous slide">‹</button>
          <div className="slider__dots" role="group" aria-label="Choose slide">
            {heroSlides.map((s, i) => (
              <button
                key={s.title}
                className={`slider__dot ${i === index ? "is-active" : ""}`}
                onClick={() => go(i)}
                aria-label={`Slide ${i + 1}: ${s.tag}`}
                aria-current={i === index}
              >
                <span key={i === index ? `on-${index}` : "off"} style={{ animationDuration: `${INTERVAL}ms`, animationPlayState: paused || reduced ? "paused" : "running" }} />
              </button>
            ))}
          </div>
          <button className="slider__arrow" onClick={() => go(index + 1)} aria-label="Next slide">›</button>
          <span className="slider__count" aria-hidden="true">
            {String(index + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
          </span>
        </div>
      </div>
    </section>
  );
}
