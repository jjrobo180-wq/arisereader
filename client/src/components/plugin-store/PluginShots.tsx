// The App Store-style screenshots on a plugin's page in the Plugin Store (every hub uses this page). The cards come
// from shared/pluginShots.ts: a headline over a phone that shows that part of the plugin, in the plugin's colours.
import { useMemo, type ReactNode } from "react";
import { mix } from "@shared/coachBrand";
import { pluginShots, type Shot } from "@shared/pluginShots";
import { pluginShotUrls } from "@shared/pluginShotFiles";
import type { Plugin } from "@shared/pluginStore";

const W = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const seed = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

function Screen({ s, color, icon, name }: { s: Shot; color: string; icon: ReactNode; name: string }) {
  const n = seed(s.caption + name);
  const ink = mix(color, "#000000", 0.35);
  const tint = mix(color, "#ffffff", 0.86);
  const bar = (i: number) => 28 + ((n >>> (i * 3)) % 60);
  const head = <div className="flex items-center gap-1.5 px-3 pt-2.5">
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] text-white [&_svg]:h-3 [&_svg]:w-3" style={{ background: color }}>{icon}</span>
    <span className="truncate text-[10px] font-black" style={{ color: ink }}>{s.layout === "cover" ? name : s.title}</span>
  </div>;
  const rows = s.lines.length ? s.lines : [name];
  let body: ReactNode;
  if (s.layout === "cover") body = <div className="space-y-1.5 px-3 pt-2">
    <div className="rounded-xl p-2.5 text-white" style={{ background: `linear-gradient(150deg, ${mix(color, "#ffffff", 0.15)}, ${color})` }}>
      <p className="text-[8px] font-bold uppercase tracking-wider opacity-80">Today</p>
      <p className="mt-0.5 text-[11px] font-black leading-tight">{rows[0]}</p>
    </div>
    {rows.slice(1, 3).map((l) => <div key={l} className="rounded-lg px-2 py-1.5 text-[8.5px] font-semibold leading-tight" style={{ background: tint, color: ink }}>{l}</div>)}
  </div>;
  else if (s.layout === "list") body = <ul className="space-y-1 px-3 pt-2">{rows.map((l, i) => <li key={l} className="flex items-center gap-1.5 rounded-lg bg-white px-1.5 py-1.5 shadow-[0_1px_2px_rgba(0,0,0,.06)]">
    <span className="h-3 w-3 shrink-0 rounded-full border-[1.5px]" style={{ borderColor: color, background: i < 2 ? color : "transparent" }} />
    <span className={`truncate text-[8.5px] font-semibold ${i < 2 ? "line-through opacity-50" : ""}`} style={{ color: ink }}>{l}</span>
  </li>)}</ul>;
  else if (s.layout === "stats") body = <div className="px-3 pt-2">
    <div className="grid grid-cols-2 gap-1.5">{[0, 1, 2, 3].map((i) => <div key={i} className="rounded-lg p-1.5" style={{ background: i === 0 ? color : tint }}>
      <p className="text-[13px] font-black" style={{ color: i === 0 ? "#fff" : ink }}>{[(n % 9) + 3, (n % 40) + 12, `${(n % 30) + 60}%`, (n % 6) + 1][i]}</p>
      <p className={`truncate text-[7px] font-bold ${i === 0 ? "text-white/80" : ""}`} style={i ? { color: mix(ink, "#ffffff", 0.3) } : undefined}>{["Streak", "This week", "On track", "New"][i]}</p>
    </div>)}</div>
    {rows.slice(0, 2).map((l) => <p key={l} className="mt-1.5 truncate rounded-lg bg-white px-2 py-1.5 text-[8.5px] font-semibold" style={{ color: ink }}>{l}</p>)}
  </div>;
  else if (s.layout === "chart") body = <div className="px-3 pt-2">
    <div className="rounded-xl bg-white p-2 shadow-[0_1px_2px_rgba(0,0,0,.06)]">
      <div className="flex h-16 items-end gap-1">{W.map((d, i) => <span key={d} className="flex-1 rounded-t-[3px]" style={{ height: `${bar(i)}%`, background: i === 6 ? color : mix(color, "#ffffff", 0.6) }} />)}</div>
      <div className="mt-1 flex gap-1">{W.map((d) => <span key={d} className="flex-1 text-center text-[6px] font-bold text-slate-400">{d[0]}</span>)}</div>
    </div>
    {rows.slice(0, 3).map((l) => <p key={l} className="mt-1.5 truncate text-[8.5px] font-semibold" style={{ color: ink }}>• {l}</p>)}
  </div>;
  else if (s.layout === "calendar") body = <div className="px-3 pt-2">
    <div className="grid grid-cols-7 gap-[3px] rounded-xl bg-white p-1.5">{Array.from({ length: 28 }, (_, i) => <span key={i} className="flex aspect-square items-center justify-center rounded-[4px] text-[6px] font-bold"
      style={(n >>> (i % 24)) & 1 ? { background: mix(color, "#ffffff", 0.35), color: "#fff" } : { color: "#94a3b8" }}>{i + 1}</span>)}</div>
    {rows.slice(0, 2).map((l, i) => <div key={l} className="mt-1.5 flex items-center gap-1.5 rounded-lg px-2 py-1.5" style={{ background: tint }}>
      <span className="text-[7px] font-black" style={{ color }}>{["9:00", "4:30"][i]}</span>
      <span className="truncate text-[8.5px] font-semibold" style={{ color: ink }}>{l}</span>
    </div>)}
  </div>;
  else body = <div className="grid grid-cols-2 gap-1.5 px-3 pt-2">{rows.slice(0, 4).map((l, i) => <div key={l} className="rounded-xl p-2" style={{ background: i % 3 === 0 ? color : "#fff" }}>
    <span className="block h-6 rounded-md" style={{ background: i % 3 === 0 ? "rgba(255,255,255,.25)" : tint }} />
    <p className="mt-1 line-clamp-3 text-[8px] font-bold leading-tight" style={{ color: i % 3 === 0 ? "#fff" : ink }}>{l}</p>
  </div>)}</div>;
  return <div className="h-full overflow-hidden rounded-t-[19px] bg-[#f6f6f9]">
    <div className="flex justify-between px-3.5 pt-1.5 text-[7px] font-bold text-slate-500"><span>9:41</span><span className="tracking-tight">▮▮▮ ▰</span></div>
    {head}
    {body}
  </div>;
}

/** The screenshots row: tall cards that scroll sideways, like a listing in the App Store. Each card keeps its full
 *  size and the whole screenshot, about one and a half to a phone's width (the owner, Dec 13, 2026: three were squeezed
 *  side by side and cut off at the edges, because the cards could shrink). Real screenshots of the
 *  plugin when there are some (Dec 11, 2026; the owner: "i want all my plugins screenshots pics to actually be real
 *  screenshots of the plugins"); the drawn cards only for one that has none yet (a creator's template, say). */
export default function PluginShots({ plugin, icon }: { plugin: Plugin; icon: ReactNode }) {
  const real = useMemo(() => pluginShotUrls(plugin.id), [plugin.id]);
  const shots = useMemo(() => pluginShots(plugin), [plugin]);
  const c = plugin.color;
  if (real.length) return <section aria-label={`${plugin.name} screenshots`} data-testid="plugin-shots" className="-mx-5 sm:-mx-6">
    <ul className="flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:scroll-px-6 sm:px-6 [&::-webkit-scrollbar]:hidden">
      {real.map((src, i) => <li key={src} className="shrink-0 snap-start">
        <img src={src} alt={`${plugin.name}, screen ${i + 1} of ${real.length}`} loading={i ? "lazy" : "eager"} decoding="async" width={520} height={1125} data-testid="plugin-shot-real"
          className="block aspect-[520/1125] h-auto w-[min(64vw,240px)] rounded-[22px] bg-[#f6f6f9] object-contain shadow-[0_10px_24px_-14px_rgba(0,0,0,.5)] ring-1 ring-black/10 sm:w-[200px]" />
      </li>)}
    </ul>
  </section>;
  return <section aria-label={`${plugin.name} screenshots`} data-testid="plugin-shots" className="-mx-5 sm:-mx-6">
    <ul className="flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:scroll-px-6 sm:px-6 [&::-webkit-scrollbar]:hidden">
      {shots.map((s, i) => <li key={i} className="shrink-0 snap-start">
        <div className="flex h-[340px] w-[172px] shrink-0 flex-col overflow-hidden rounded-[22px] p-3 pb-0 shadow-[0_10px_24px_-14px_rgba(0,0,0,.5)]"
          style={{ background: `linear-gradient(165deg, ${mix(c, i % 2 ? "#000000" : "#ffffff", i % 2 ? 0.1 : 0.12)}, ${c} 45%, ${mix(c, "#000000", 0.38)})` }}>
          <p className="min-h-[46px] text-[14.5px] font-black leading-[1.15] tracking-tight text-white [text-wrap:balance]">{s.caption}</p>
          <div className="mx-auto mt-2 w-[136px] flex-1 rounded-t-[24px] border-[4px] border-b-0 border-[#111] bg-[#111] pt-0.5 shadow-[0_-4px_14px_rgba(0,0,0,.25)]" aria-hidden>
            <Screen s={s} color={c} icon={icon} name={plugin.name} />
          </div>
        </div>
      </li>)}
    </ul>
  </section>;
}
