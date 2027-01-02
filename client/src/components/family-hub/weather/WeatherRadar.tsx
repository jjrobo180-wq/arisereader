// Live storm & rain radar map for Weather (uses free public RainViewer precipitation radar tiles + OpenStreetMap's own
// map tiles, zero API keys required: CARTO's basemaps started drawing "API KEY REQUIRED" over every tile, the owner,
// Jan 2, 2027; the OpenStreetMap tiles are the ones Family Safety's map uses, toned grey by day and dark at night here). Formats and themes distinctly for Simple (Quiet look) and Poster (deep sky poster card).
import { useEffect, useMemo, useState } from "react";
import { Minus, Pause, Play, Plus, Radar, RefreshCw } from "lucide-react";
import type { Forecast } from "@shared/lifePlugins";
import { QpCard, QpSection } from "../../quiet-plugin/QuietKit";

type RadarFrame = { time: number; path: string; kind: "past" | "nowcast" };
type RadarData = { host: string; frames: RadarFrame[] };

const TILE = 256;

function latLonToTile(lat: number, lon: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clampedLat * Math.PI) / 180;
  const x = ((lon + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  return { x, y };
}

function formatFrameTime(unixSec: number) {
  try {
    return new Date(unixSec * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function WeatherRadar({ w, variant }: { w: Forecast; variant: "simple" | "poster" }) {
  const [data, setData] = useState<RadarData | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(6);
  const [reload, setReload] = useState(0);

  // Fallback to geographic center of the contiguous US if an older cached forecast lacked coordinates.
  const lat = typeof w.lat === "number" && Number.isFinite(w.lat) ? w.lat : 39.74;
  const lon = typeof w.lon === "number" && Number.isFinite(w.lon) ? w.lon : -104.99;

  useEffect(() => {
    let live = true;
    setBusy(true);
    setError(false);
    fetch("https://api.rainviewer.com/public/weather-maps.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("radar status"))))
      .then((json) => {
        if (!live) return;
        const host = typeof json?.host === "string" && json.host.startsWith("https://") ? json.host : "https://tilecache.rainviewer.com";
        const past: RadarFrame[] = (json?.radar?.past ?? []).slice(-8).map((f: any) => ({ time: Number(f.time), path: String(f.path), kind: "past" as const }));
        const nowcast: RadarFrame[] = (json?.radar?.nowcast ?? []).slice(0, 4).map((f: any) => ({ time: Number(f.time), path: String(f.path), kind: "nowcast" as const }));
        const frames = [...past, ...nowcast].filter((f) => f.time > 0 && f.path.startsWith("/"));
        if (!frames.length) throw new Error("no frames");
        setData({ host, frames });
        // Default to the latest observed radar frame so users immediately see storms happening now.
        setIdx(Math.max(0, past.length - 1));
        setBusy(false);
      })
      .catch(() => {
        if (!live) return;
        setError(true);
        setBusy(false);
      });
    return () => { live = false; };
  }, [reload]);

  useEffect(() => {
    if (!playing || !data?.frames.length) return;
    const t = window.setInterval(() => setIdx((i) => (i + 1) % data.frames.length), 750);
    return () => window.clearInterval(t);
  }, [playing, data]);

  const active = data?.frames[Math.min(idx, Math.max(0, (data?.frames.length ?? 1) - 1))];
  const isPoster = variant === "poster";

  // 3×3 tile grid centered smoothly on the town's exact pixel offset.
  const grid = useMemo(() => {
    const center = latLonToTile(lat, lon, zoom);
    const cx = Math.floor(center.x);
    const cy = Math.floor(center.y);
    const offX = (center.x - cx) * TILE;
    const offY = (center.y - cy) * TILE;
    const maxTile = Math.pow(2, zoom);
    const tiles: Array<{ key: string; tx: number; ty: number; left: number; top: number }> = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ty = cy + dy;
        if (ty < 0 || ty >= maxTile) continue;
        const tx = ((cx + dx) % maxTile + maxTile) % maxTile;
        tiles.push({
          key: `${zoom}-${tx}-${ty}`,
          tx,
          ty,
          left: dx * TILE - offX,
          top: dy * TILE - offY,
        });
      }
    }
    return tiles;
  }, [lat, lon, zoom]);

  const basemap = isPoster ? "dark" : "light";
  // OpenStreetMap's colourful map, toned down so the radar's colours stand out: light grey, or dark for the poster.
  const baseTone = isPoster ? "grayscale(1) invert(1) brightness(.78) contrast(.88)" : "grayscale(1) brightness(1.06) contrast(.86)";
  const townLabel = w.place.split(",")[0] || "Your town";

  const mapContent = (
    <div
      className="relative w-full overflow-hidden"
      style={{
        height: isPoster ? 250 : 210,
        borderRadius: isPoster ? 16 : 12,
        background: isPoster ? "#09182c" : "#eef0f2",
      }}
      data-testid={`weather-radar-${variant}`}
    >
      {/* Centered 3×3 slippy map layer + RainViewer live radar layer */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0" aria-hidden="true">
        {grid.map((t) => (
          <img
            key={`base-${basemap}-${t.key}`}
            src={`https://tile.openstreetmap.org/${zoom}/${t.tx}/${t.ty}.png`}
            referrerPolicy="no-referrer"
            alt=""
            width={TILE}
            height={TILE}
            draggable={false}
            style={{
              position: "absolute",
              left: t.left,
              top: t.top,
              width: TILE,
              height: TILE,
              maxWidth: "none",
              opacity: isPoster ? 0.92 : 0.96,
              filter: baseTone,
            }}
          />
        ))}
        {data && active && grid.map((t) => (
          <img
            key={`rad-${active.time}-${t.key}`}
            src={`${data.host}${active.path}/${TILE}/${zoom}/${t.tx}/${t.ty}/2/1_1.png`}
            alt=""
            width={TILE}
            height={TILE}
            draggable={false}
            style={{
              position: "absolute",
              left: t.left,
              top: t.top,
              width: TILE,
              height: TILE,
              maxWidth: "none",
              opacity: isPoster ? 0.82 : 0.72,
              transition: "opacity 200ms ease",
            }}
          />
        ))}
      </div>

      {/* Town pin */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" aria-label={townLabel}>
        <span
          className="block h-3.5 w-3.5 rounded-full border-2 shadow-md"
          style={{
            background: isPoster ? "#6fb6f0" : "#191919",
            borderColor: "#ffffff",
            boxShadow: isPoster ? "0 0 0 6px rgba(111,182,240,.35)" : "0 0 0 5px rgba(25,25,25,.18)",
          }}
        />
      </div>

      {/* Top status badge */}
      <div className="absolute left-3 top-3 flex items-center gap-1.5">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold backdrop-blur-md"
          style={{
            background: isPoster ? "rgba(9,24,44,.78)" : "rgba(255,255,255,.9)",
            color: isPoster ? "#e8f2ff" : "#191919",
          }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: active?.kind === "nowcast" ? "#a78bfa" : "#38bdf8" }}
          />
          {busy ? "Loading radar…" : error ? "Radar unavailable" : active ? `${active.kind === "nowcast" ? "Forecast" : "Live"} · ${formatFrameTime(active.time)}` : "Live radar"}
        </span>
      </div>

      {/* Zoom controls */}
      <div className="absolute right-3 top-3 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(9, z + 1))}
          disabled={zoom >= 9}
          aria-label="Zoom in"
          className="grid h-8 w-8 place-items-center rounded-lg backdrop-blur-md disabled:opacity-40"
          style={{
            background: isPoster ? "rgba(9,24,44,.78)" : "rgba(255,255,255,.9)",
            color: isPoster ? "#fff" : "#191919",
          }}
        >
          <Plus size={14} />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(4, z - 1))}
          disabled={zoom <= 4}
          aria-label="Zoom out"
          className="grid h-8 w-8 place-items-center rounded-lg backdrop-blur-md disabled:opacity-40"
          style={{
            background: isPoster ? "rgba(9,24,44,.78)" : "rgba(255,255,255,.9)",
            color: isPoster ? "#fff" : "#191919",
          }}
        >
          <Minus size={14} />
        </button>
      </div>

      {/* Error retry overlay */}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/45 px-4 text-center text-white backdrop-blur-[2px]">
          <Radar size={22} />
          <p className="text-xs font-bold">Live radar couldn't load right now.</p>
          <button
            type="button"
            onClick={() => setReload((r) => r + 1)}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-zinc-900"
          >
            <RefreshCw size={12} />Retry
          </button>
        </div>
      )}

      {/* Precipitation legend */}
      <div
        className="pointer-events-none absolute bottom-2.5 right-3 flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-bold backdrop-blur-md"
        style={{
          background: isPoster ? "rgba(9,24,44,.78)" : "rgba(255,255,255,.88)",
          color: isPoster ? "#c7dcf7" : "#52525b",
        }}
      >
        <span>Light</span>
        <span
          className="block h-1.5 w-14 rounded-full"
          style={{ background: "linear-gradient(90deg, #60a5fa, #22c55e, #facc15, #f97316, #ef4444)" }}
        />
        <span>Heavy</span>
      </div>
    </div>
  );

  const controls = data && data.frames.length > 1 && (
    <div className="mt-2.5 flex items-center gap-2.5">
      <button
        type="button"
        onClick={() => setPlaying((p) => !p)}
        aria-label={playing ? "Pause radar" : "Play radar"}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full transition hover:opacity-90"
        style={isPoster
          ? { background: "#6fb6f0", color: "#09182c" }
          : { background: "var(--q-ink, #191919)", color: "var(--q-bg, #ffffff)" }}
      >
        {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" className="ml-0.5" />}
      </button>
      <input
        type="range"
        min={0}
        max={data.frames.length - 1}
        value={Math.min(idx, data.frames.length - 1)}
        onChange={(e) => { setPlaying(false); setIdx(Number(e.target.value)); }}
        aria-label="Radar timeline"
        className="h-1.5 min-w-0 flex-1 cursor-pointer"
        style={{ accentColor: isPoster ? "#6fb6f0" : "#191919" }}
      />
      <span
        className="shrink-0 text-[11px] font-bold tabular-nums"
        style={{ color: isPoster ? "#a8c7ea" : "var(--q-muted, #787774)" }}
      >
        {active ? formatFrameTime(active.time) : ""}
      </span>
    </div>
  );

  if (isPoster) {
    return (
      <section
        aria-label="Storm and rain radar"
        style={{
          marginTop: 18,
          borderRadius: 24,
          padding: 16,
          background: "#0f2340",
          color: "#eef5ff",
        }}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[.14em]" style={{ color: "#8fc5ee" }}>Storm &amp; rain radar</p>
            <h2 className="text-[19px] font-black leading-tight text-white">{townLabel} live track</h2>
          </div>
          <button
            type="button"
            onClick={() => setReload((r) => r + 1)}
            aria-label="Refresh radar"
            className="grid h-9 w-9 place-items-center rounded-full"
            style={{ background: "rgba(255,255,255,.12)", color: "#e8f2ff" }}
          >
            <RefreshCw size={15} className={busy ? "qp-spin" : ""} />
          </button>
        </div>
        {mapContent}
        {controls}
        <p className="mt-2 text-[10.5px]" style={{ color: "rgba(200,220,247,.62)" }}>Radar by RainViewer · Map © OpenStreetMap contributors</p>
      </section>
    );
  }

  return (
    <QpSection title="Storm & rain radar">
      <QpCard tight>
        <div className="p-2.5">
          {mapContent}
          {controls}
          <p className="mt-1.5 text-[10.5px]" style={{ color: "var(--q-muted, #787774)" }}>Radar by RainViewer · Map © OpenStreetMap contributors</p>
        </div>
      </QpCard>
    </QpSection>
  );
}
