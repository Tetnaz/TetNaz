"use client";

import { useRef, useState } from "react";

// Small SVG charts for the finance reports. Colours (validated for colour-blind
// readers with the dataviz palette checker): money in = brand green #00793E,
// money out = amber #d97706, and out is also drawn below the baseline so it
// never relies on colour alone. Brand red marks only a warning state (below zero),
// always together with a text label. Every value is also in the table under the chart.

const IN = "#00793E";
const OUT = "#d97706";
const WARN = "#c62828";
const GRID = "#e3e8e5";
const AXIS = "#9aa7a0";
const INK = "#1d2a24";
const MUTED = "#5b6b63";
const SURFACE = "#ffffff";

const compact = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M` : a >= 1e4 ? `${Math.round(a / 1e3)}K` : a >= 1e3 ? `${(a / 1e3).toFixed(1)}K` : `${Math.round(a)}`;
  return (n < 0 ? "−" : "") + s.replace(/\.0(?=[MK])/, "");
};
const kes = (n: number) => `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Clean tick values covering [min, max] (always including 0). */
function ticks(min: number, max: number, count = 4) {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  const span = hi - lo || 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  const out: number[] = [];
  for (let v = start; v <= hi + step * 0.001; v += step) out.push(Math.round(v * 100) / 100);
  if (out[out.length - 1] < hi) out.push(out[out.length - 1] + step);
  return out;
}

/** A column with a 4px rounded data end and a square baseline end. */
function column(x: number, w: number, y0: number, y1: number) {
  const up = y1 < y0;
  const h = Math.abs(y1 - y0);
  if (h < 0.5) return "";
  const r = Math.min(4, h, w / 2);
  if (up) return `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 + r} V${y0} Z`;
  return `M${x},${y0} V${y1 - r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 - r} V${y0} Z`;
}

type Tip = { x: number; y: number; title: string; rows: { label: string; value: string; color?: string; strong?: boolean }[] } | null;

function Tooltip({ tip }: { tip: Tip }) {
  if (!tip) return null;
  return (
    <div className="chart-tip" style={{ left: `${tip.x}%`, top: tip.y }} role="status">
      <div className="chart-tip-title">{tip.title}</div>
      {tip.rows.map((r) => (
        <div key={r.label} className="chart-tip-row">
          {r.color && <span className="chart-key" style={{ background: r.color }} />}
          <strong className={r.strong ? "" : "soft"}>{r.value}</strong>
          <span>{r.label}</span>
        </div>
      ))}
    </div>
  );
}

const W = 720;
const PAD = { l: 52, r: 16, t: 14, b: 30 };

/** Money in (up) and money out (down) per period on one shared axis. */
export function FlowColumns({ data, title }: { data: { label: string; in: number; out: number }[]; title: string }) {
  const [tip, setTip] = useState<Tip>(null);
  const H = 240;
  const max = Math.max(1, ...data.map((d) => d.in));
  const min = -Math.max(1, ...data.map((d) => d.out));
  const tk = ticks(min, max);
  const lo = tk[0];
  const hi = tk[tk.length - 1];
  const y = (v: number) => PAD.t + ((hi - v) / (hi - lo)) * (H - PAD.t - PAD.b);
  const band = (W - PAD.l - PAD.r) / data.length;
  const bw = Math.min(24, band * 0.55);
  const show = (i: number) => {
    const d = data[i];
    setTip({
      x: ((PAD.l + band * (i + 0.5)) / W) * 100,
      y: 4,
      title: d.label,
      rows: [
        { label: "Money in", value: kes(d.in), color: IN, strong: true },
        { label: "Money out", value: kes(d.out), color: OUT, strong: true },
        { label: "Net", value: kes(d.in - d.out) },
      ],
    });
  };
  return (
    <figure className="chart">
      <figcaption className="chart-legend">
        <span>
          <i style={{ background: IN }} /> Money in
        </span>
        <span>
          <i style={{ background: OUT }} /> Money out (below the line)
        </span>
      </figcaption>
      <div className="chart-box" onMouseLeave={() => setTip(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
          {tk.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke={v === 0 ? AXIS : GRID} strokeWidth={1} />
              <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fontSize={11} fill={MUTED}>
                {compact(v)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = PAD.l + band * (i + 0.5);
            return (
              <g key={d.label}>
                <path d={column(cx - bw / 2, bw, y(0), y(d.in))} fill={IN} opacity={tip && tip.title !== d.label ? 0.55 : 1} />
                <path d={column(cx - bw / 2, bw, y(0), y(-d.out))} fill={OUT} opacity={tip && tip.title !== d.label ? 0.55 : 1} />
                <text x={cx} y={H - 10} textAnchor="middle" fontSize={11} fill={MUTED}>
                  {d.label}
                </text>
                <rect
                  x={PAD.l + band * i}
                  y={PAD.t}
                  width={band}
                  height={H - PAD.t - PAD.b}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${d.label}: in ${kes(d.in)}, out ${kes(d.out)}`}
                  onMouseEnter={() => show(i)}
                  onFocus={() => show(i)}
                  onBlur={() => setTip(null)}
                />
              </g>
            );
          })}
        </svg>
        <Tooltip tip={tip} />
      </div>
    </figure>
  );
}

/** Projected cash balance over time, with a zero line; weeks below zero are flagged. */
export function BalanceLine({ data, title }: { data: { label: string; sub: string; value: number; inflow: number; outflow: number }[]; title: string }) {
  const [active, setActive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const H = 250;
  const tk = ticks(Math.min(...data.map((d) => d.value)), Math.max(...data.map((d) => d.value)));
  const lo = tk[0];
  const hi = tk[tk.length - 1];
  const y = (v: number) => PAD.t + ((hi - v) / (hi - lo || 1)) * (H - PAD.t - PAD.b);
  const step = (W - PAD.l - PAD.r - 40) / Math.max(1, data.length - 1);
  const x = (i: number) => PAD.l + 8 + i * step;
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.value)}`).join(" ");
  const area = `${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const last = data[data.length - 1];
  const pick = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const vx = ((clientX - r.left) / r.width) * W;
    setActive(Math.max(0, Math.min(data.length - 1, Math.round((vx - x(0)) / step))));
  };
  const a = active !== null ? data[active] : null;
  return (
    <figure className="chart">
      <div
        className="chart-box"
        ref={box}
        onMouseMove={(e) => pick(e.clientX)}
        onMouseLeave={() => setActive(null)}
        tabIndex={0}
        aria-label={`${title}. Use the left and right arrow keys to read each week.`}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setActive((v) => Math.min(data.length - 1, (v ?? -1) + 1));
          if (e.key === "ArrowLeft") setActive((v) => Math.max(0, (v ?? 1) - 1));
        }}
        onBlur={() => setActive(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
          {tk.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke={v === 0 ? AXIS : GRID} strokeWidth={1} />
              <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fontSize={11} fill={MUTED}>
                {compact(v)}
              </text>
            </g>
          ))}
          <path d={area} fill={IN} opacity={0.1} />
          <path d={line} fill="none" stroke={IN} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {data.map((d, i) =>
            i % 2 === 0 || data.length < 8 ? (
              <text key={i} x={x(i)} y={H - 10} textAnchor="middle" fontSize={11} fill={MUTED}>
                {d.label}
              </text>
            ) : null
          )}
          {data.map((d, i) =>
            d.value < 0 ? <circle key={i} cx={x(i)} cy={y(d.value)} r={5} fill={WARN} stroke={SURFACE} strokeWidth={2} /> : null
          )}
          <circle cx={x(data.length - 1)} cy={y(last.value)} r={5} fill={last.value < 0 ? WARN : IN} stroke={SURFACE} strokeWidth={2} />
          <text x={x(data.length - 1)} y={y(last.value) - 10} textAnchor="end" fontSize={12} fontWeight={700} fill={INK}>
            {compact(last.value)}
          </text>
          {a && active !== null && (
            <g>
              <line x1={x(active)} x2={x(active)} y1={PAD.t} y2={H - PAD.b} stroke={AXIS} strokeWidth={1} />
              <circle cx={x(active)} cy={y(a.value)} r={5} fill={a.value < 0 ? WARN : IN} stroke={SURFACE} strokeWidth={2} />
            </g>
          )}
        </svg>
        {a && active !== null && (
          <Tooltip
            tip={{
              x: (x(active) / W) * 100,
              y: 4,
              title: a.sub,
              rows: [
                { label: a.value < 0 ? "Closing balance – below zero" : "Closing balance", value: kes(a.value), color: a.value < 0 ? WARN : IN, strong: true },
                { label: "Coming in", value: kes(a.inflow) },
                { label: "Going out", value: kes(a.outflow) },
              ],
            }}
          />
        )}
      </div>
    </figure>
  );
}

/** Horizontal share bars for a ranked list (one series, so one colour; the value sits at the bar end). */
export function ShareBars({ rows, color = IN }: { rows: { label: string; value: number; note?: string }[]; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <ul className="share-bars">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${kes(r.value)}`}>
          <span className="share-label">
            {r.label}
            {r.note && <small>{r.note}</small>}
          </span>
          <span className="share-track">
            <span className="share-fill" style={{ width: `${Math.max(1, (Math.abs(r.value) / max) * 100)}%`, background: color }} />
          </span>
          <span className="share-value">{compact(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}
