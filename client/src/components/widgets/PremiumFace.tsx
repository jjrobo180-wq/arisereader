// A premium plugin's widget on Home, in every hub (the Widgets board): the same card its iPhone widget shows
// (shared/premiumWidgets.ts), in the widget's own theme. A tap opens the plugin, or its Plugin Store page if it isn't
// added. The iPhone's is native/widget-extension/DuoPremium.swift: change one, change the other.
import { hubOnScreen } from "@/lib/launchBoard";
import { pluginGoHash, usePremiumBoard } from "@/lib/premiumWidgets";
import type { CardRow } from "@shared/premiumWidgets";
import type { WidgetSize, WidgetTheme } from "@shared/widgets";

export function PremiumFace({ type, t, size, inert }: { type: string; t: WidgetTheme; size: WidgetSize; inert?: boolean }) {
  const hub = hubOnScreen(), key = type.replace(/^premium-/, "");
  const { defs, card } = usePremiumBoard(hub);
  const def = defs.find((d) => d.key === key), c = card(key);
  // Its plugin was taken away since: say so, rather than an empty tile.
  if (defs.length && !def) return <p className="my-auto text-[13px] font-medium" style={{ color: t.sub }}>This plugin isn't offered any more. Take this widget off when you like.</p>;
  if (!def || !c) return <span className="sr-only">Loading</span>;
  const small = size === "small", large = size === "large";
  const rows = (max: number) => <ul className={`w-full min-w-0 ${large ? "space-y-2" : "space-y-1.5"}`}>{(c.rows ?? []).slice(0, max).map((r: CardRow, i) => (
    <li key={i} className={`flex min-w-0 items-center gap-2 ${large ? "text-sm" : "text-[13px]"} font-medium`}>
      {typeof r.done === "boolean"
        ? <svg aria-label={r.done ? "Done" : "Not done"} width="15" height="15" viewBox="0 0 16 16" className="shrink-0"><circle cx="8" cy="8" r="7" fill={r.done ? t.accent : "none"} stroke={r.done ? t.accent : t.sub} strokeWidth="1.4" />{r.done && <path d="m5 8.2 2 2 4-4.2" fill="none" stroke={t.bg.startsWith("#") ? t.bg : "#fff"} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />}</svg>
        : <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: r.c ?? t.accent, opacity: r.c ? 1 : 0.55 }} />}
      <span className="min-w-0 flex-1 truncate" style={{ color: r.done ? t.sub : t.fg }}>{r.t}</span>
      {r.d && <span className="shrink-0 text-xs" style={{ color: t.sub }}>{r.d}</span>}
    </li>))}</ul>;
  const ring = (px: number, w: number) => { const v = Math.min(1, Math.max(0, c.progress ?? 0)), r = 18 - w / 2, len = 2 * Math.PI * r; return <svg aria-hidden width={px} height={px} viewBox="0 0 36 36" className="shrink-0 -rotate-90"><circle cx="18" cy="18" r={r} fill="none" stroke={t.soft} strokeWidth={w} /><circle cx="18" cy="18" r={r} fill="none" stroke={t.accent} strokeWidth={w} strokeLinecap="round" strokeDasharray={`${Math.max(0.01, v) * len} ${len}`} /></svg>; };
  const value = (cls: string) => c.value ? <p className={`flex min-w-0 gap-x-1.5 ${small && c.value.length > 4 ? "flex-col gap-y-1" : "items-baseline"}`}><span className={`max-w-full shrink-0 truncate font-bold tabular-nums leading-none ${cls}`}>{c.value}</span>{c.unit && <span className="truncate text-xs font-medium" style={{ color: t.sub }}>{c.unit}</span>}</p> : null;
  const words = <>{c.title && <p className={`${large ? "line-clamp-3 text-base" : "line-clamp-2 text-[13px]"} font-semibold leading-snug`}>{c.title}</p>}{c.detail && <p className="truncate text-xs" style={{ color: t.sub }}>{c.detail}</p>}</>;
  const bars = (h: string) => <div aria-hidden className={`flex w-full items-end gap-1.5 ${h}`}>{(c.bars ?? []).map((b, i) => <span key={i} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center"><span className="block rounded-[3px]" style={{ height: `${Math.max(5, b.v * 82)}%`, background: t.accent, opacity: b.on ? 1 : 0.38 }} /><span className="mt-1 block truncate text-[9px] leading-none" style={{ color: t.sub }}>{b.l}</span></span>)}</div>;
  const button = <span className="inline-flex min-h-8 items-center self-start rounded-full px-3 text-[13px] font-semibold" style={{ background: t.soft, color: t.fg }}>{c.action || def.action}</span>;

  let body;
  if (c.style === "launch") body = <div className="mt-auto flex flex-col gap-2">{c.title && <p className={`line-clamp-3 font-semibold leading-snug ${large ? "text-xl" : "text-[15px]"}`}>{c.title}</p>}{c.detail && !small && <p className="truncate text-xs" style={{ color: t.sub }}>{c.detail}</p>}{button}</div>;
  else if (c.style === "quote") body = <div className="mt-auto min-w-0 space-y-1">{c.value && c.unit !== "of your plan" && value(small ? "text-xl" : "text-2xl")}<p className={`font-medium leading-snug ${small ? (c.value ? "line-clamp-3 text-[13px]" : "line-clamp-5 text-[13px]") : large ? "line-clamp-6 text-lg" : c.value ? "line-clamp-2 text-[15px]" : "line-clamp-3 text-[15px]"}`} style={{ fontFamily: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif" }}>{c.title}</p><p className="truncate text-xs" style={{ color: t.sub }}>{c.detail}{c.unit === "of your plan" && !small ? ` · ${c.value} ${c.unit}` : ""}</p></div>;
  else if (small) body = <div className="mt-auto min-w-0 space-y-1">{c.value ? <>{value("text-3xl")}{c.bars?.length ? bars("h-10") : c.title ? words : c.rows?.[0] && <p className="line-clamp-2 text-[13px] font-semibold leading-snug">{c.rows[0].t}</p>}</> : c.title ? <><p className="line-clamp-4 text-[15px] font-semibold leading-snug">{c.title}</p>{c.detail && <p className="truncate text-xs" style={{ color: t.sub }}>{c.detail}</p>}</> : rows(4)}</div>;
  else if (large) body = <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden"><div className="flex items-center justify-between gap-3"><div className="min-w-0 space-y-1.5">{value("text-4xl")}{words}</div>{c.progress !== undefined && ring(72, 4)}</div>{!!c.bars?.length && bars("h-20")}{!!c.rows?.length && <div className="border-t pt-3" style={{ borderColor: t.soft }}>{rows(c.bars?.length ? 3 : 7)}</div>}</div>;
  else { const side = !!(c.rows?.length || c.bars?.length), left = !!(c.value || c.title);
    body = <div className="my-auto flex min-w-0 items-center gap-4">{left && <div className={`min-w-0 space-y-1 ${side ? "w-[42%] shrink-0" : "flex-1"}`}>{value("text-3xl")}{words}</div>}{c.bars?.length ? bars("h-20") : side ? rows(left ? 3 : 4) : c.progress !== undefined && ring(56, 4)}</div>; }

  return (
    <button type="button" disabled={inert} onClick={() => { window.location.hash = pluginGoHash(hub, key).slice(1); }} aria-label={`Open ${def.name}`}
      className="flex h-full w-full min-w-0 flex-col text-left" data-testid={`premium-face-${key}`}>
      <span className="flex w-full items-center justify-between gap-2"><span className="truncate text-xs font-semibold" style={{ color: t.sub }}>{def.name}</span>{small && c.progress !== undefined && c.style === "number" && ring(26, 5)}</span>
      {body}
    </button>
  );
}
