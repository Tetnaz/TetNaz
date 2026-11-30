"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { work, workCategories, type WorkCategory, type WorkItem } from "@/lib/content";

export default function Gallery() {
  const [cat, setCat] = useState<WorkCategory>("All");
  const [active, setActive] = useState<WorkItem | null>(null);
  const items = cat === "All" ? work : work.filter((w) => w.category === cat);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setActive(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  return (
    <>
      <div className="filters" role="tablist" aria-label="Filter work">
        {workCategories.map((c) => (
          <button key={c} role="tab" aria-selected={cat === c} className={`chip ${cat === c ? "is-active" : ""}`} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>

      <ul className="gallery">
        {items.map((w) => (
          <li key={w.image + w.title}>
            <button className="gallery__item" onClick={() => setActive(w)}>
              <Image src={w.image} alt={w.title} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" />
              <span className="gallery__caption">
                <small>{w.category}</small>
                {w.title}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {active && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={active.title} onClick={() => setActive(null)}>
          <figure onClick={(e) => e.stopPropagation()}>
            <Image src={active.image} alt={active.title} width={1200} height={1200} sizes="90vw" />
            <figcaption>
              {active.title}
              <button onClick={() => setActive(null)} aria-label="Close">×</button>
            </figcaption>
          </figure>
        </div>
      )}
    </>
  );
}
