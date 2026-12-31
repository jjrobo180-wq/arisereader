// Family Photos' Photos, Albums and Memories pages (Dec 31, 2026, brought up to standard): every photo and video in
// the feed as a grid by month, with a filter for who posted and your hearts; albums, each with its cover; and On this
// day, the family's photos from today's date in earlier years. The lists come from GET /api/family-photos/library
// (shared/familyPhotos.ts libraryOf); the small copies are signed only as each month scrolls into view.
import { useEffect, useMemo, useRef, useState } from "react";
import { FolderOpen, Heart, Images, Play, Sparkles } from "lucide-react";
import { albumsOf, byMonth, onThisDay, postersOf, thisWeekBefore, type FpLibItem, type FpMedia } from "@shared/familyPhotos";
import { QpChips, QpEmpty, QpSection } from "@/components/quiet-plugin/QuietKit";
import { shortName } from "./fpParts";

export type LibTab = "photos" | "albums" | "memories";
type Open = (list: FpMedia[], index: number, title?: string) => void;

/** Asks for the small copies of what's on screen, 120 at a time (the server's limit for one ask). */
function useThumbs(items: FpLibItem[], want: (paths: string[]) => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const paths = items.map((it) => it.media.thumbPath || it.media.path);
    const ask = () => { for (let i = 0; i < paths.length; i += 120) want(paths.slice(i, i + 120)); };
    if (typeof IntersectionObserver === "undefined") { ask(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { ask(); io.disconnect(); } }, { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [items, want]);
  return ref;
}

function Tile({ it, urls, onClick }: { it: FpLibItem; urls: Record<string, string>; onClick: () => void }) {
  const src = urls[it.media.thumbPath || it.media.path] || "";
  return <button type="button" className="fp-tile" onClick={onClick} aria-label={`${it.media.kind === "video" ? "Video" : "Photo"} from ${shortName(it.by)}`} data-testid="fp-tile">
    {src ? <img src={src} alt="" loading="lazy" decoding="async" draggable={false} /> : <span className="fp-tile-wait" />}
    {it.media.kind === "video" && <span className="fp-tile-play"><Play size={12} fill="currentColor" /></span>}
    {it.hearted && <span className="fp-tile-heart"><Heart size={11} fill="currentColor" /></span>}
  </button>;
}

function Grid({ items, urls, want, onOpen, title }: { items: FpLibItem[]; urls: Record<string, string>; want: (p: string[]) => void; onOpen: Open; title?: string }) {
  const ref = useThumbs(items, want);
  const media = items.map((it) => it.media);
  return <div ref={ref} className="fp-grid">{items.map((it, i) => <Tile key={`${it.post}-${it.media.id}`} it={it} urls={urls} onClick={() => onOpen(media, i, title)} />)}</div>;
}

export function FpLibrary({ tab, items, loading, error, urls, want, onOpen, today }: {
  tab: LibTab; items: FpLibItem[] | null; loading: boolean; error: string; urls: Record<string, string>; want: (p: string[]) => void; onOpen: Open; today: string;
}) {
  const [who, setWho] = useState("");
  const [faves, setFaves] = useState(false);
  const [album, setAlbum] = useState<string | null>(null);
  const all = items ?? [];
  const shown = useMemo(() => all.filter((it) => (!who || it.by === who) && (!faves || it.hearted)), [all, who, faves]);
  const months = useMemo(() => byMonth(shown), [shown]);
  const albums = useMemo(() => albumsOf(all), [all]);
  const posters = useMemo(() => postersOf(all), [all]);
  const days = useMemo(() => onThisDay(all, today), [all, today]);
  const week = useMemo(() => (days.length ? [] : thisWeekBefore(all, today)), [all, today, days.length]);
  const coverRef = useThumbs(albums.map((a) => a.cover), want);

  if (!items) return loading ? <p className="qp-muted" style={{ padding: "40px 0", textAlign: "center" }}>Opening your photos…</p>
    : <QpEmpty title="Your photos couldn't open just now.">{error || "Try again in a minute."}</QpEmpty>;
  if (!all.length) return <QpEmpty title="No photos yet">Post photos and videos, and they all show here by month, in albums and as memories.</QpEmpty>;

  if (tab === "albums") {
    if (album) {
      const list = all.filter((it) => it.album?.toLowerCase() === album.toLowerCase());
      return <div data-testid="fp-album-page">
        <button type="button" className="qp-link" onClick={() => setAlbum(null)} style={{ margin: "4px 0 10px" }}>‹ All albums</button>
        <QpSection title={`${list[0]?.album ?? album} · ${list.length}`}><Grid items={list} urls={urls} want={want} onOpen={onOpen} title={list[0]?.album} /></QpSection>
      </div>;
    }
    return albums.length ? <div ref={coverRef} className="fp-albums" data-testid="fp-albums">{albums.map((a) => {
      const src = urls[a.cover.media.thumbPath || a.cover.media.path] || "";
      return <button key={a.name} type="button" className="fp-album" onClick={() => setAlbum(a.name)} data-testid="fp-album-card">
        <span className="fp-album-cover">{src ? <img src={src} alt="" loading="lazy" /> : <FolderOpen size={26} />}</span>
        <span className="fp-album-name">{a.name}</span><span className="fp-album-count">{a.count} {a.count === 1 ? "item" : "items"}</span>
      </button>; })}</div>
      : <QpEmpty title={<><FolderOpen size={20} style={{ display: "block", margin: "0 auto 8px" }} />No albums yet</>}>Open a post's ⋯ and pick “Add to an album”. Albums are shared with everyone in the feed.</QpEmpty>;
  }

  if (tab === "memories") {
    return <div data-testid="fp-memories">
      {days.length ? days.map((d) => <QpSection key={d.years} title={<span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Sparkles size={15} />{d.label}</span>}>
        <Grid items={d.items} urls={urls} want={want} onOpen={onOpen} title={d.label} />
      </QpSection>)
        : week.length ? <QpSection title={<span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Sparkles size={15} />This week in years past</span>}><Grid items={week} urls={urls} want={want} onOpen={onOpen} title="This week in years past" /></QpSection>
        : <QpEmpty title={<><Sparkles size={20} style={{ display: "block", margin: "0 auto 8px" }} />No memories for today yet</>}>Photos posted on this date in earlier years show here, so a year from now today's photos come back.</QpEmpty>}
      {all.length > 0 && <QpSection title="A year at a glance">{byMonth(all).slice(0, 12).map((m) => <p key={m.key} className="qp-muted" style={{ margin: "2px 2px" }}>{m.label}: {m.items.length} {m.items.length === 1 ? "photo" : "photos and videos"}</p>)}</QpSection>}
    </div>;
  }

  return <div data-testid="fp-photos">
    <div style={{ margin: "4px 0 12px" }}>
      <QpChips scroll label="Show" value={faves ? "♥" : who || "all"} onChange={(v) => { if (v === "♥") { setFaves(!faves); setWho(""); } else { setFaves(false); setWho(v === "all" ? "" : v); } }}
        options={[["all", <span key="a" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><Images size={14} />All {all.length}</span>], ["♥", <span key="h" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><Heart size={14} />Your hearts</span>], ...posters.map((p) => [p.name, `${shortName(p.name)} · ${p.count}`] as [string, string])]} />
    </div>
    {months.length ? months.map((m) => <QpSection key={m.key} title={`${m.label} · ${m.items.length}`}><Grid items={m.items} urls={urls} want={want} onOpen={onOpen} title={m.label} /></QpSection>)
      : <QpEmpty title="Nothing here">{faves ? "Heart a post and its photos show here." : "Nothing from them yet."}</QpEmpty>}
  </div>;
}
