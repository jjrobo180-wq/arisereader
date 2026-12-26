// Charts and color palettes under an offline answer (shared/offlineAi/visual.ts), drawn here from plain data.
import { useState } from "react";
import type { Visual } from "@shared/offlineAi/visual";

const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
const ink = (hex: string) => { const n = parseInt(hex.slice(1), 16); const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l > 0.6 ? "#191919" : "#ffffff"; };

export default function AriVisual({ v }: { v: Visual }) {
  const [copied, setCopied] = useState("");
  if (v.type === "palette") return <figure className="mt-3" style={{ margin: "12px 0 0" }} data-testid="ari-visual-palette">
    <figcaption style={{ fontSize: 12.5, fontWeight: 600, color: "var(--a-muted)", marginBottom: 6 }}>{v.title} · tap a color to copy it</figcaption>
    <div className="flex overflow-hidden rounded-xl" style={{ boxShadow: "0 0 0 1px var(--a-line)" }}>
      {v.colors.map((c) => <button key={c.hex} type="button" onClick={() => { void navigator.clipboard?.writeText(c.hex).catch(() => {}); setCopied(c.hex); window.setTimeout(() => setCopied(""), 1400); }}
        className="flex min-w-0 flex-1 flex-col justify-end px-2 pb-2 pt-12 text-left" style={{ background: c.hex, color: ink(c.hex) }} aria-label={`${c.name} ${c.hex}, copy`}>
        <span className="truncate" style={{ fontSize: 11.5, fontWeight: 600 }}>{copied === c.hex ? "Copied" : c.name}</span>
        <span style={{ fontSize: 11, opacity: 0.85 }}>{c.hex}</span>
      </button>)}
    </div>
  </figure>;
  const max = Math.max(...v.items.map((i) => Math.abs(i.value)), 1);
  return <figure style={{ margin: "12px 0 0" }} data-testid="ari-visual-bars">
    <figcaption style={{ fontSize: 12.5, fontWeight: 600, color: "var(--a-muted)", marginBottom: 8 }}>{v.title}</figcaption>
    <div className="flex flex-col gap-1.5" role="list">
      {v.items.map((it, i) => <div key={i} role="listitem" className="grid items-center gap-2" style={{ gridTemplateColumns: "minmax(64px, 30%) 1fr auto" }}>
        <span className="truncate" style={{ fontSize: 12.5, color: "var(--a-text)" }} title={it.label}>{it.label}</span>
        <span className="h-3.5 rounded-full" style={{ background: "var(--a-raised)" }}><span className="block h-full rounded-full" style={{ width: `${Math.max(2, (Math.abs(it.value) / max) * 100)}%`, background: it.value < 0 ? "var(--a-bad)" : "var(--a-ink)" }} /></span>
        <span style={{ fontSize: 12.5, fontVariantNumeric: "tabular-nums", color: "var(--a-strong)", fontWeight: 600 }}>{fmt(it.value)}</span>
      </div>)}
    </div>
  </figure>;
}
