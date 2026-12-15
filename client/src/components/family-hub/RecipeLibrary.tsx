// The Recipes library in the Recipes plugin (Dec 14, 2026): 500 recipes in every category, each with a photo of the
// dish (from Wikimedia Commons, credited under it) and 30 with a video from a well-known cook. Browse by category,
// cuisine or diet, search by name or ingredient, open one to scale it, shop it, cook it, watch its video, or save it to
// your own recipes. The recipes and photos come from GET /api/recipes/library (shared/recipeLibrary.ts, server/recipes.ts).
import { useEffect, useMemo, useState } from "react";
import { ChefHat, ChevronLeft, Clock, Globe, Play, Plus, Search, ShoppingCart, Users, Video, Check } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { minutesText, scaleIngredient, stepMinutes } from "@shared/recipes";
import { LIBRARY_CATEGORIES, recipeOfTheDay, searchLibrary, type LibraryCategory, type LibraryRecipe } from "@shared/recipeLibrary";
import { QpButton, QpCheck, QpChips, QpEmpty, QpRow, QpSection, QpTag } from "../quiet-plugin/QuietKit";

type Loaded = { recipes: LibraryRecipe[]; cuisines: { name: string; count: number }[] };
let cache: Loaded | null = null;
let inflight: Promise<Loaded> | null = null;

/** The library, fetched once per app session. */
export function useRecipeLibrary(token?: string | null) {
  const [data, setData] = useState<Loaded | null>(cache);
  const [error, setError] = useState("");
  const load = () => {
    setError("");
    inflight ??= fetch(`${API_BASE}/api/recipes/library`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(async (r) => { const out = await r.json().catch(() => null); if (!r.ok || !out?.recipes) throw new Error(out?.message || "The recipes couldn't load."); return out as Loaded; })
      .then((d) => { cache = d; return d; })
      .finally(() => { inflight = null; });
    inflight.then(setData, (e) => setError(e?.message || "The recipes couldn't load. Check your connection."));
  };
  useEffect(() => { if (!cache) load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, retry: load };
}

const metaOf = (r: LibraryRecipe) => [minutesText(r.minutes), r.cuisine].filter(Boolean).join(" · ");
const DIETS = ["Video", "30 minutes", "Vegetarian", "Vegan", "Gluten-free", "Dairy-free", "Kid-friendly", "Meal prep", "Holiday"] as const;

/** The dish's photo, or a soft tile while it loads or if there isn't one. */
export function LibPhoto({ r, className = "" }: { r: LibraryRecipe; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (r.photo && !broken) return <img src={r.photo.src} alt="" className={`rcp-photo ${className}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  return <span className={`rcp-photo rcp-tile ${className}`} aria-hidden="true"><ChefHat size={28} /></span>;
}

function Card({ r, onOpen, saved }: { r: LibraryRecipe; onOpen: (r: LibraryRecipe) => void; saved: boolean }) {
  return <button type="button" className="rcp-card" onClick={() => onOpen(r)} data-testid={`lib-${r.id}`}>
    <span className="rcp-card-pic"><LibPhoto r={r} />
      {r.video && <span className="rlib-badge" aria-label="Has a video"><Play size={11} fill="currentColor" />Video</span>}
      {saved && <span className="rcp-fav" aria-label="Saved to your recipes"><Check size={13} /></span>}
    </span>
    <span className="rcp-card-title">{r.title}</span>
    <span className="rcp-card-meta">{metaOf(r)}</span>
  </button>;
}

export function LibraryTab({ token, today, savedTitles, onOpen }: { token?: string | null; today: string; savedTitles: Set<string>; onOpen: (r: LibraryRecipe) => void }) {
  const { data, error, retry } = useRecipeLibrary(token);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<LibraryCategory | "All">("All");
  const [cuisine, setCuisine] = useState("");
  const [diet, setDiet] = useState<(typeof DIETS)[number] | "">("");
  const [limit, setLimit] = useState(24);
  useEffect(() => setLimit(24), [query, category, cuisine, diet]);
  const all = data?.recipes ?? [];
  const browsing = !query.trim() && category === "All" && !cuisine && !diet;
  const shown = useMemo(() => searchLibrary(all, { query, category, cuisine: cuisine || undefined, tag: diet && diet !== "Video" ? diet : undefined, video: diet === "Video" }), [all, query, category, cuisine, diet]);
  const isSaved = (r: LibraryRecipe) => savedTitles.has(r.title.toLowerCase());

  if (error && !data) return <QpEmpty title="The recipes couldn't load" action={<QpButton onClick={retry}>Try again</QpButton>}>{error}</QpEmpty>;
  if (!data) return <p className="qp-muted rlib-loading" role="status" data-testid="lib-loading">Loading 500 recipes…</p>;
  const day = recipeOfTheDay(all, today);
  const videos = all.filter((r) => r.video);
  return <div data-testid="recipes-library">
    <label className="rcp-search"><Search size={16} aria-hidden="true" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${all.length} recipes or ingredients`} aria-label="Search the recipe library" data-testid="lib-search" /></label>
    <div className="rcp-chips"><QpChips value={category} onChange={setCategory} options={[["All", "All"], ...LIBRARY_CATEGORIES.map((c) => [c, c] as [LibraryCategory, string])]} scroll label="Category" /></div>
    <div className="rlib-filters">
      <label className="rlib-select"><Globe size={14} aria-hidden="true" /><select value={cuisine} onChange={(e) => setCuisine(e.target.value)} aria-label="Cuisine" data-testid="lib-cuisine">
        <option value="">Every cuisine</option>{(data.cuisines ?? []).map((c) => <option key={c.name} value={c.name}>{c.name} ({c.count})</option>)}
      </select></label>
      <QpChips value={diet} onChange={(v) => setDiet(v === diet ? "" : v)} options={DIETS.map((d) => [d, d] as [(typeof DIETS)[number], string])} scroll label="Kind" />
    </div>

    {browsing ? <>
      {day && <button type="button" className="rlib-hero" onClick={() => onOpen(day)} data-testid="lib-today">
        <LibPhoto r={day} className="rlib-hero-pic" />
        <span className="rlib-hero-text"><small>Recipe of the day</small><b>{day.title}</b><span>{metaOf(day)}{day.video ? " · with video" : ""}</span></span>
      </button>}
      <QpSection title="Videos from great cooks" end={<button type="button" className="qp-link" onClick={() => setDiet("Video")}>See all {videos.length}</button>}>
        <div className="rlib-row" data-testid="lib-videos">{videos.slice(0, 12).map((r) => <Card key={r.id} r={r} onOpen={onOpen} saved={isSaved(r)} />)}</div>
      </QpSection>
      {LIBRARY_CATEGORIES.map((c) => { const list = all.filter((r) => r.category === c); return list.length ? <QpSection key={c} title={c} end={<button type="button" className="qp-link" onClick={() => setCategory(c)}>See all {list.length}</button>}>
        <div className="rlib-row">{list.slice(0, 10).map((r) => <Card key={r.id} r={r} onOpen={onOpen} saved={isSaved(r)} />)}</div>
      </QpSection> : null; })}
    </> : shown.length ? <>
      <p className="qp-muted rlib-count">{shown.length} recipe{shown.length === 1 ? "" : "s"}</p>
      <div className="rcp-grid" data-testid="lib-results">{shown.slice(0, limit).map((r) => <Card key={r.id} r={r} onOpen={onOpen} saved={isSaved(r)} />)}</div>
      {shown.length > limit && <div className="rlib-more"><QpButton onClick={() => setLimit((n) => n + 48)} testId="lib-more">Show more ({shown.length - limit} left)</QpButton></div>}
    </> : <QpEmpty title="Nothing matches">Try another word, or <button type="button" className="qp-link" onClick={() => { setQuery(""); setCategory("All"); setCuisine(""); setDiet(""); }}>show every recipe</button>.</QpEmpty>}
    <p className="qp-muted rlib-foot">Photos are from Wikimedia Commons; each recipe credits its photographer. Videos play from YouTube.</p>
  </div>;
}

/** One library recipe: photo and credit, its video, servings that rescale, what you have, the rest to Groceries, the steps. */
export function LibraryPage({ r, saved, onClose, onSave, onCook, onShop }: { r: LibraryRecipe; saved: boolean; onClose: () => void; onSave: () => void; onCook: () => void; onShop: (lines: string[]) => void }) {
  const [serves, setServes] = useState(r.servings);
  const [have, setHave] = useState<Set<number>>(new Set());
  const [watch, setWatch] = useState(false);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose]);
  const lines = r.ingredients.map((l) => scaleIngredient(l, serves / r.servings));
  const need = lines.filter((_, i) => !have.has(i));
  return <div className="qp rcp-layer" role="dialog" aria-modal="true" aria-label={r.title} data-testid="lib-page">
    <div className={`rcp-hero ${r.photo ? "" : "is-empty"}`}><LibPhoto r={r} />
      <div className="rcp-hero-btns">
        <button type="button" className="rcp-round" onClick={onClose} aria-label="Back to the library" data-testid="lib-back"><ChevronLeft size={19} /></button>
      </div>
    </div>
    {r.photo && <p className="rlib-credit">Photo: <a href={r.photo.page} target="_blank" rel="noopener noreferrer">{r.photo.by}</a> · {r.photo.license} · Wikimedia Commons</p>}
    <div className="rcp-body">
      <p className="qp-muted rcp-book-line">{r.category} · {r.cuisine}</p>
      <h2 className="rcp-title">{r.title}</h2>
      <p className="qp-muted rcp-meta"><span><Clock size={13} aria-hidden="true" />{minutesText(r.minutes)}</span>{r.tags.filter((t) => t !== "30 minutes").slice(0, 3).map((t) => <QpTag key={t}>{t}</QpTag>)}</p>
      <div className="rcp-row-btns">
        <QpButton kind="main" big onClick={onCook} testId="lib-cook"><Play size={15} />Start cooking</QpButton>
        <QpButton big onClick={onSave} disabled={saved} testId="lib-save">{saved ? <><Check size={15} />In your recipes</> : <><Plus size={15} />Save to my recipes</>}</QpButton>
      </div>
      {r.video && <QpSection title="Video">
        {watch ? <div className="rlib-video"><iframe src={`${API_BASE}/api/screen/player/${r.video.id}?mute=0`} title={`${r.title}: video by ${r.video.by}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen data-testid="lib-video" /></div>
          : <button type="button" className="rlib-watch" onClick={() => setWatch(true)} data-testid="lib-watch"><span className="rlib-watch-play"><Play size={20} fill="currentColor" /></span><span><b>Watch {r.video.by} make it</b><span>Plays from YouTube</span></span><Video size={16} aria-hidden="true" /></button>}
        <p className="qp-muted rlib-video-note">The video is {r.video.by}'s own version, so amounts may differ from this recipe.</p>
      </QpSection>}
      <div className="rcp-serves">
        <span><Users size={15} aria-hidden="true" />Serves <b data-testid="lib-serves">{serves}</b>{serves !== r.servings ? <small> (recipe makes {r.servings})</small> : null}</span>
        <span className="rcp-stepper">
          <button type="button" onClick={() => setServes(Math.max(1, serves - 1))} aria-label="Fewer servings">−</button>
          <button type="button" onClick={() => setServes(Math.min(60, serves + 1))} aria-label="More servings">+</button>
        </span>
      </div>
      <QpSection title={`Ingredients · ${lines.length}`} end={<QpButton kind="plain" onClick={() => onShop(need)} disabled={!need.length} testId="lib-shop"><ShoppingCart size={14} />{need.length ? `Add ${need.length} to Groceries` : "You have everything"}</QpButton>}>
        <div className="qp-list rcp-ings">
          {lines.map((l, i) => <QpRow key={i} title={l} done={have.has(i)} start={<QpCheck on={have.has(i)} label={l} onClick={() => setHave((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; })} />} />)}
        </div>
      </QpSection>
      <QpSection title={`Steps · ${r.steps.length}`}>
        <ol className="rcp-steps">{r.steps.map((s, i) => <li key={i}><span className="rcp-stepnum">{i + 1}</span><p>{s}{stepMinutes(s) > 0 && <QpTag>{minutesText(stepMinutes(s))}</QpTag>}</p></li>)}</ol>
      </QpSection>
      <p className="qp-muted" style={{ fontSize: 12.5, marginTop: 14 }}>From the Arise recipe library.</p>
    </div>
  </div>;
}
