"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { defaultSelection, formatPrice, priceLine, type PricingConfig, type Selection } from "@/lib/pricing";
import { whatsappLink } from "@/lib/content";
import { WhatsAppIcon } from "@/components/Icons";
import { cart, useCart } from "./cart";

export default function Configurator({ slug, name, config }: { slug: string; name: string; config: PricingConfig }) {
  const [sel, setSel] = useState<Selection>(() => defaultSelection(config));
  const [added, setAdded] = useState(false);
  const entries = useCart();
  const quote = useMemo(() => priceLine(config, sel), [config, sel]);
  const unit = config.unitLabel ?? "pcs";

  const setOpt = (key: string, value: string | number) => {
    setAdded(false);
    setSel((s) => ({ ...s, options: { ...s.options, [key]: value } }));
  };
  const setQty = (qty: number) => {
    setAdded(false);
    setSel((s) => ({ ...s, qty }));
  };

  return (
    <div className="config">
      <div className="config__options">
        {config.options.map((o) => (
          <div className="field field--full" key={o.key}>
            <label htmlFor={`opt-${o.key}`}>{o.label}</label>
            {o.type === "select" ? (
              o.choices.length <= 4 ? (
                <div className="choice-row" role="radiogroup" aria-label={o.label}>
                  {o.choices.map((c) => (
                    <button
                      type="button"
                      key={c.label}
                      role="radio"
                      aria-checked={sel.options[o.key] === c.label}
                      className={`choice ${sel.options[o.key] === c.label ? "is-active" : ""}`}
                      onClick={() => setOpt(o.key, c.label)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              ) : (
                <select id={`opt-${o.key}`} value={String(sel.options[o.key])} onChange={(e) => setOpt(o.key, e.target.value)}>
                  {o.choices.map((c) => (
                    <option key={c.label}>{c.label}</option>
                  ))}
                </select>
              )
            ) : (
              <div className="num-input">
                <input
                  id={`opt-${o.key}`}
                  type="number"
                  inputMode="decimal"
                  min={o.min}
                  max={o.max}
                  step={o.step}
                  value={String(sel.options[o.key] ?? "")}
                  onChange={(e) => setOpt(o.key, e.target.value === "" ? "" : Number(e.target.value))}
                />
                {o.unit && <span>{o.unit}</span>}
              </div>
            )}
            {o.help && <small className="field__help">{o.help}</small>}
          </div>
        ))}

        <div className="field field--full">
          <label htmlFor="qty">Quantity ({unit})</label>
          {config.qtyPresets && config.qtyPresets.length > 0 && (
            <div className="choice-row">
              {config.qtyPresets.map((q) => (
                <button type="button" key={q} className={`choice ${sel.qty === q ? "is-active" : ""}`} onClick={() => setQty(q)}>
                  {q.toLocaleString("en-KE")}
                </button>
              ))}
            </div>
          )}
          <div className="num-input">
            <input id="qty" type="number" inputMode="numeric" min={config.minQty} max={config.maxQty} step={config.qtyStep} value={sel.qty || ""} onChange={(e) => setQty(Number(e.target.value))} />
            <span>{unit}</span>
          </div>
          {config.tiers.length > 0 && (
            <small className="field__help">
              Bulk savings: {config.tiers.map((t) => `${t.discount}% off ${t.min.toLocaleString("en-KE")}+`).join(" · ")}
            </small>
          )}
        </div>
      </div>

      <aside className="config__price" aria-live="polite">
        <span className="config__label">Your price</span>
        {quote.ok ? (
          <>
            <strong className="config__total">{formatPrice(quote.total)}</strong>
            <span className="config__unit">
              {formatPrice(quote.unitPrice)} each × {quote.qty.toLocaleString("en-KE")} {unit}
              {quote.discountPct > 0 && <em> · {quote.discountPct}% bulk discount</em>}
            </span>
            <ul className="config__summary">
              {quote.summary.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            <button
              type="button"
              className="btn btn--primary btn--lg"
              onClick={() => {
                cart.add({ slug, name, selection: sel, summary: quote.summary, total: quote.total });
                setAdded(true);
              }}
            >
              Add to order
            </button>
            {added && (
              <p className="config__added" role="status">
                Added. <Link href="/shop/checkout">Go to checkout ({entries.length}) →</Link>
              </p>
            )}
            {!added && entries.length > 0 && (
              <Link href="/shop/checkout" className="text-link">
                Checkout ({entries.length} item{entries.length === 1 ? "" : "s"}) →
              </Link>
            )}
          </>
        ) : (
          <>
            <p className="config__error">{quote.error}</p>
            <a className="btn btn--ghost" href={whatsappLink(`Hi Tetnaz Grafix, I'd like a quote for ${name}.`)} target="_blank" rel="noopener">
              <WhatsAppIcon /> Ask on WhatsApp
            </a>
          </>
        )}
      </aside>
    </div>
  );
}
