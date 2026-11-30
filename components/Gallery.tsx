"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { workCategories, type WorkCategory, type WorkItem } from "@/lib/content";

export default function Gallery({ items, filters = true }: { items: WorkItem[]; filters?: boolean }) {
  const [cat, setCat] = useState<WorkCategory>("All");
  const [index, setIndex] = useState<number | null>(null);
  const shown = cat === "All" ? items : items.filter((w) => w.category === cat);
  const active = index === null ? null : shown[index];

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIndex(null);
      if (e.key === "ArrowRight") setIndex((i) => (i === null ? i : (i + 1) % shown.length));
      if (e.key === "ArrowLeft") setIndex((i) => (i === null ? i : (i - 1 + shown.length) % shown.length));
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [index, shown.length]);

  return (
    <>
      {filters && (
        <div className="filters" role="group" aria-label="Filter work">
          {workCategories.map((c) => (
            <button key={c} aria-pressed={cat === c} className={`chip ${cat === c ? "is-active" : ""}`} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      <ul className="gallery">
        {shown.map((w, i) => (
          <li key={w.image + w.title}>
            <button className="gallery__item" onClick={() => setIndex(i)} aria-label={`View ${w.title}`}>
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
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={active.title} onClick={() => setIndex(null)}>
          <figure onClick={(e) => e.stopPropagation()}>
            <Image src={active.image} alt={active.title} width={1200} height={1200} sizes="90vw" />
            <figcaption>
              <span>{active.title}</span>
              <span className="lightbox__nav">
                <button onClick={() => setIndex((index! - 1 + shown.length) % shown.length)} aria-label="Previous">‹</button>
                <button onClick={() => setIndex((index! + 1) % shown.length)} aria-label="Next">›</button>
                <button onClick={() => setIndex(null)} aria-label="Close">×</button>
              </span>
            </figcaption>
          </figure>
        </div>
      )}
    </>
  );
}
