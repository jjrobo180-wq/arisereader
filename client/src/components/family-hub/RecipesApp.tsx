// Recipes (a Premium plugin, Dec 14, 2026): the recipe box, cookbooks, a recipe page that scales and shops, cook mode
// and a week of meals, in one app, in the To Do look (components/quiet-plugin). It replaces the Recipe box and the Meal
// planner screens. The logic is in shared/recipes.ts; recipes, meals and the Grocery list are the family workspace's,
// so LifeHub and FamilyHub share them. Photos: the dish's own photo when a recipe is saved from a link, or one you take.
// Dec 14, 2026: Discover, the 500-recipe library with photos and videos (RecipeLibrary.tsx, shared/recipeLibrary.ts).
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BookOpen, Camera, ChefHat, ChevronLeft, ChevronRight, Clock, Heart, Link2, Pencil, Play, Plus, Search, ShoppingCart, Sparkles, Timer, Trash2, Users, Utensils, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import type { Family, MealSlot, Recipe } from "@shared/familyHub";
import { RECIPE_TAGS, addDays, addToGroceries, cookbooks, fillWeek, findRecipes, ingredientsInStep, markCooked, minutesText, planMeal, scaleIngredient,
  stepMinutes, stepsOf, tagsOf, weekDays, weekLines, weekOf, type RecipeDraft, type RecipeFilter } from "@shared/recipes";
import type { SectionProps } from "./ui";
import { QpButton, QpCard, QpCheck, QpChips, QpEmpty, QpField, QpHead, QpIconButton, QpPage, QpRow, QpSection, QpSheet, QpTabs, QpTag } from "../quiet-plugin/QuietKit";
import { LibraryPage, LibraryTab } from "./RecipeLibrary";
import { LogToDiary, type DiaryRecipe } from "./LogToDiary";
import { HEALTHY_TAGS, healthyAsLibrary, healthyRecipes, healthyTagName, macrosOf } from "@shared/healthyRecipes";
import type { RecipeTag } from "@shared/fitRecipes";
import { libraryToDraft, type LibraryRecipe } from "@shared/recipeLibrary";
import "./recipes.css";

type Tab = "discover" | "healthy" | "recipes" | "books" | "week";
const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner"];
const SLOT_NAME: Record<MealSlot, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };
const TINTS = ["#fbecdd", "#e7f3f8", "#edf3ec", "#fbf3db", "#f6f3f9", "#fdebec", "#eeeae4"];
const tint = (s: string) => TINTS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
const at = (d: string) => new Date(`${d}T12:00:00`);
const dayShort = (d: string) => at(d).toLocaleDateString(undefined, { weekday: "short" });
const monthDay = (d: string) => at(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const metaOf = (r: Recipe) => [minutesText(r.minutes), r.servings ? `serves ${r.servings}` : "", r.book ?? ""].filter(Boolean).join(" · ");

/** The dish's photo, or a soft tile with its first letter. */
function Photo({ r, className = "", big }: { r: Recipe; className?: string; big?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (r.photo && !broken) return <img src={r.photo} alt="" className={`rcp-photo ${className}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  return <span className={`rcp-photo rcp-tile ${className}`} style={{ background: tint(r.title) }} aria-hidden="true">{big ? <ChefHat size={34} /> : r.title.slice(0, 1).toUpperCase()}</span>;
}

/** A photo from the phone, made small enough to keep (about 1200 px across, under the server's limit). */
async function shrinkPhoto(file: File): Promise<string> {
  if (!/^image\//.test(file.type) && !/\.(png|jpe?g|webp|heic|heif)$/i.test(file.name)) throw new Error("Pick a photo (JPG, PNG or WebP).");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That photo couldn't be opened. Try a JPG.")); i.src = url; });
    for (const [side, q] of [[1400, 0.82], [1200, 0.78], [1000, 0.74], [800, 0.7]] as const) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      let out = c.toDataURL("image/webp", q);
      if (!out.startsWith("data:image/webp")) out = c.toDataURL("image/jpeg", q);
      if (out.length * 0.75 < 650_000) return out;
    }
    throw new Error("That photo is too big. Try another.");
  } finally { URL.revokeObjectURL(url); }
}

export default function RecipesApp({ family, setFamily, makeId, say, today, start }: SectionProps & { start?: Tab }) {
  const { token } = useAuth() as { token?: string | null };
  // With nothing saved yet, Recipes opens on the library.
  const [tab, setTab] = useState<Tab>(start ?? (family.recipes.length ? "recipes" : "discover"));
  const [libOpen, setLibOpen] = useState<LibraryRecipe | null>(null);
  // Send a recipe to Food Diary (Dec 31, 2026): the two stay separate plugins.
  const [logging, setLogging] = useState<DiaryRecipe | null>(null);
  const [libCook, setLibCook] = useState<Recipe | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<RecipeFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [cookId, setCookId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<Recipe> | null>(null);
  const [planFor, setPlanFor] = useState<{ date: string; slot: MealSlot; recipeId?: string } | null>(null);
  const [monday, setMonday] = useState(() => weekOf(today));
  const api = async (path: string, body: unknown) => {
    const res = await fetch(`${API_BASE}/api/recipes/${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out?.message || "That didn't work. Try again.");
    return out;
  };
  const recipes = family.recipes;
  const open = recipes.find((r) => r.id === openId) ?? null;
  const cooking = recipes.find((r) => r.id === cookId) ?? null;
  const books = useMemo(() => cookbooks(recipes), [recipes]);
  const savedTitles = useMemo(() => new Set(recipes.map((r) => r.title.toLowerCase())), [recipes]);
  const saveFromLibrary = (r: LibraryRecipe) => {
    if (savedTitles.has(r.title.toLowerCase())) return;
    setFamily((f) => ({ ...f, recipes: [...f.recipes, { ...libraryToDraft(r), id: makeId() } as Recipe] }));
    say(`${r.title} is in your recipes.`);
  };
  const update = (id: string, fn: (r: Recipe) => Recipe) => setFamily((f) => ({ ...f, recipes: f.recipes.map((r) => (r.id === id ? fn(r) : r)) }));
  const shop = (lines: string[], what: string) => {
    let added = 0;
    setFamily((f) => { const out = addToGroceries(f, lines, makeId); added = out.added; return out.family; });
    window.setTimeout(() => say(added ? `Added ${added} item${added === 1 ? "" : "s"} for ${what} to your Grocery list.` : "Everything is already on your Grocery list."), 0);
  };

  return <QpPage testId="recipes-app" className="rcp">
    <QpHead trail="Plugins" title="Recipes" sub={recipes.length ? `${recipes.length} recipe${recipes.length === 1 ? "" : "s"}${books.length ? ` in ${books.length} cookbook${books.length === 1 ? "" : "s"}` : ""}` : undefined}
      actions={<QpButton kind="main" onClick={() => setEditing({})} testId="recipes-new"><Plus size={16} />New recipe</QpButton>} />
    <QpTabs value={tab} onChange={setTab} label="Recipes pages" tabs={[{ id: "discover", label: "Discover", testId: "recipes-tab-discover" }, { id: "healthy", label: "Healthy", testId: "recipes-tab-healthy" }, { id: "recipes", label: "My recipes", testId: "recipes-tab-recipes" }, { id: "books", label: "Cookbooks", testId: "recipes-tab-books" }, { id: "week", label: "This week", testId: "recipes-tab-week" }]} />

    {tab === "discover" && <LibraryTab token={token} today={today} savedTitles={savedTitles} onOpen={setLibOpen} />}
    {tab === "healthy" && <HealthyTab onOpen={setLibOpen} savedTitles={savedTitles} />}
    {tab === "recipes" && <RecipeList recipes={recipes} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} onOpen={setOpenId} onNew={() => setEditing({})} onLink={() => setEditing({ source: "" })} />}
    {tab === "books" && <Books recipes={recipes} books={books} onPick={(b) => { setFilter(`book:${b}`); setQuery(""); setTab("recipes"); }} onOpen={setOpenId} />}
    {tab === "week" && <Week family={family} today={today} monday={monday} setMonday={setMonday} onOpen={setOpenId} onPlan={(date, slot) => setPlanFor({ date, slot })}
      onFill={() => { const add = fillWeek(family, monday, makeId, monday < today ? today : monday); if (!add.length) { say(recipes.length ? "Every open dinner is planned, or every recipe was made lately." : "Add a few recipes first, and dinners can be picked from them."); return; } setFamily((f) => ({ ...f, meals: [...f.meals, ...add] })); say(`Planned ${add.length} dinner${add.length === 1 ? "" : "s"}.`); }}
      onShop={() => { const lines = weekLines(family, monday); if (!lines.length) { say("Plan a recipe this week first."); return; } shop(lines, "this week"); }} />}

    {open && !cooking && <RecipePage r={open} today={today} onClose={() => setOpenId(null)} onCook={() => setCookId(open.id)} onEdit={() => setEditing(open)}
      onShop={(lines) => shop(lines, open.title)} onFav={() => update(open.id, (r) => ({ ...r, fav: !r.fav || undefined }))}
      onPlan={() => setPlanFor({ date: today, slot: "dinner", recipeId: open.id })}
      onLog={() => setLogging({ title: open.title, tags: String(open.tags || "").split(",").map((t) => t.trim()).filter(Boolean), ingredients: open.ingredients, servings: open.servings || 1 })}
      onDelete={() => { setFamily((f) => ({ ...f, recipes: f.recipes.filter((r) => r.id !== open.id), meals: f.meals.filter((m) => m.recipeId !== open.id) })); setOpenId(null); say(`${open.title} deleted.`); }} />}
    {libOpen && !libCook && <LibraryPage r={libOpen} saved={savedTitles.has(libOpen.title.toLowerCase())} onClose={() => setLibOpen(null)} onSave={() => saveFromLibrary(libOpen)}
      onCook={() => setLibCook({ ...libraryToDraft(libOpen), id: `library-${libOpen.id}` } as Recipe)} onShop={(lines) => shop(lines, libOpen.title)}
      onLog={() => setLogging({ title: libOpen.title, tags: libOpen.tags, ingredients: libOpen.ingredients, servings: libOpen.servings })} />}
    {logging && <LogToDiary recipe={logging} token={token ?? null} onClose={() => setLogging(null)} say={say} />}
    {libCook && <CookMode r={libCook} onClose={() => setLibCook(null)} onDone={() => { setLibCook(null); say(`Nice. Save ${libCook.title} to your recipes to keep track of when you made it.`); }} />}
    {cooking && <CookMode r={cooking} onClose={() => setCookId(null)} onDone={() => { update(cooking.id, (r) => markCooked(r, today)); setCookId(null); say(`Nice. ${cooking.title} is marked as cooked today.`); }} />}
    {editing && <Editor start={editing} books={books.map((b) => b.name)} api={api} say={say} onClose={() => setEditing(null)}
      onSave={(r) => { const id = r.id || makeId(); setFamily((f) => ({ ...f, recipes: r.id ? f.recipes.map((x) => (x.id === r.id ? { ...x, ...r } as Recipe : x)) : [...f.recipes, { ...r, id } as Recipe] })); setEditing(null); setOpenId(id); say(`${r.title} saved.`); }} />}
    {planFor && <PlanSheet family={family} pick={planFor} monday={monday} onClose={() => setPlanFor(null)}
      onSave={(date, slot, choice) => { setFamily((f) => planMeal(f, date, slot, choice, makeId)); setPlanFor(null); say(choice.recipeId || choice.text ? `Planned for ${dayShort(date)} ${SLOT_NAME[slot].toLowerCase()}.` : "Cleared."); }} />}
  </QpPage>;
}

function RecipeList({ recipes, query, setQuery, filter, setFilter, onOpen, onNew, onLink }: {
  recipes: Recipe[]; query: string; setQuery: (q: string) => void; filter: RecipeFilter; setFilter: (f: RecipeFilter) => void;
  onOpen: (id: string) => void; onNew: () => void; onLink: () => void;
}) {
  const shown = findRecipes(recipes, query, filter);
  const tags = useMemo(() => [...new Set(recipes.flatMap(tagsOf))].filter((t) => RECIPE_TAGS.includes(t)).slice(0, 6), [recipes]);
  const options: [RecipeFilter, ReactNode][] = [["all", "All"], ["favorites", "Favorites"], ["quick", "30 min or less"], ...tags.map((t) => [`tag:${t}`, t] as [RecipeFilter, ReactNode]),
    ...(filter.startsWith("book:") ? [[filter, filter.slice(5)] as [RecipeFilter, ReactNode]] : [])];
  if (!recipes.length) return <div className="rcp-start">
    <QpEmpty title="Your recipe box is empty" action={<div className="rcp-row-btns"><QpButton kind="main" onClick={onLink} testId="recipes-start-link"><Link2 size={16} />Save from a link</QpButton><QpButton onClick={onNew}><Pencil size={15} />Write one</QpButton></div>}>
      Paste the link to any recipe page and Arise keeps just the recipe, with its photo. Or write down a family favorite.
    </QpEmpty>
  </div>;
  return <>
    <label className="rcp-search"><Search size={16} aria-hidden="true" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search recipes or ingredients" aria-label="Search recipes" data-testid="recipes-search" /></label>
    <div className="rcp-chips"><QpChips value={filter} onChange={setFilter} options={options} scroll label="Show" /></div>
    {shown.length ? <div className="rcp-grid" data-testid="recipes-list">
      {shown.map((r) => <button key={r.id} type="button" className="rcp-card" onClick={() => onOpen(r.id)} data-testid={`recipe-${r.id}`}>
        <span className="rcp-card-pic"><Photo r={r} />{r.fav && <span className="rcp-fav" aria-label="Favorite"><Heart size={13} fill="currentColor" /></span>}</span>
        <span className="rcp-card-title">{r.title}</span>
        <span className="rcp-card-meta">{metaOf(r) || "No time or servings yet"}</span>
      </button>)}
    </div> : <QpEmpty title="Nothing matches">Try another word, or <button type="button" className="qp-link" onClick={() => { setQuery(""); setFilter("all"); }}>show every recipe</button>.</QpEmpty>}
    <button type="button" className="rcp-linkcard" onClick={onLink} data-testid="recipes-link-card">
      <Link2 size={18} aria-hidden="true" /><span><b>Save a recipe from a link</b><span>Paste any recipe page and Arise keeps just the recipe, with its photo.</span></span><ChevronRight size={16} aria-hidden="true" />
    </button>
  </>;
}

function Books({ recipes, books, onPick, onOpen }: { recipes: Recipe[]; books: { name: string; count: number }[]; onPick: (b: string) => void; onOpen: (id: string) => void }) {
  const cooked = recipes.filter((r) => r.cooked?.length).sort((a, b) => (b.cooked![0] ?? "").localeCompare(a.cooked![0] ?? "")).slice(0, 6);
  return <>
    {books.length ? <div className="rcp-books" data-testid="recipes-books">
      {books.map((b) => { const first = recipes.filter((r) => r.book === b.name); const pic = first.find((r) => r.photo) ?? first[0];
        return <button key={b.name} type="button" className="rcp-book" onClick={() => onPick(b.name)} data-testid={`book-${b.name}`}>
          <span className="rcp-book-pic">{pic && <Photo r={pic} />}</span>
          <span className="rcp-book-name">{b.name}</span>
          <span className="rcp-card-meta">{b.count} recipe{b.count === 1 ? "" : "s"}</span>
        </button>; })}
    </div> : <QpEmpty title="No cookbooks yet">Give a recipe a cookbook (Weeknight dinners, Grandma's, Baking) when you write or edit it, and it shows here.</QpEmpty>}
    {cooked.length > 0 && <QpSection title="Cooked lately"><QpCard tight><div className="qp-list">
      {cooked.map((r) => <QpRow key={r.id} title={r.title} sub={`${monthDay(r.cooked![0])} · made ${r.cooked!.length} time${r.cooked!.length === 1 ? "" : "s"}`} start={<Photo r={r} className="rcp-thumb" />} onClick={() => onOpen(r.id)} />)}
    </div></QpCard></QpSection>}
  </>;
}

function Week({ family, today, monday, setMonday, onOpen, onPlan, onFill, onShop }: { family: Family; today: string; monday: string; setMonday: (d: string) => void;
  onOpen: (id: string) => void; onPlan: (date: string, slot: MealSlot) => void; onFill: () => void; onShop: () => void }) {
  const days = weekDays(monday);
  const planned = family.meals.filter((m) => days.includes(m.date));
  const lines = weekLines(family, monday);
  const [extra, setExtra] = useState(false);
  return <>
    <div className="rcp-weekbar">
      <QpIconButton onClick={() => setMonday(addDays(monday, -7))} label="Last week"><ChevronLeft size={17} /></QpIconButton>
      <span className="rcp-weekname">{monday === weekOf(today) ? "This week" : monday === addDays(weekOf(today), 7) ? "Next week" : `Week of ${monthDay(monday)}`}<small>{monthDay(days[0])} to {monthDay(days[6])}</small></span>
      <QpIconButton onClick={() => setMonday(addDays(monday, 7))} label="Next week"><ChevronRight size={17} /></QpIconButton>
    </div>
    <div className="rcp-chips" style={{ marginTop: 10 }}><QpChips value={extra ? "all" : "dinner"} onChange={(v) => setExtra(v === "all")} options={[["dinner", "Dinners"], ["all", "Every meal"]]} label="Meals shown" /></div>
    <QpCard tight className="rcp-week" testId="recipes-week">
      {days.map((d) => <div key={d} className={`rcp-day ${d === today ? "is-today" : ""} ${d < today ? "is-past" : ""}`}>
        <span className="rcp-dayname">{dayShort(d)}<small>{at(d).getDate()}</small></span>
        <div className="rcp-day-meals">
          {(extra ? SLOTS : (["dinner"] as MealSlot[])).map((slot) => {
            const m = planned.find((x) => x.date === d && x.slot === slot);
            const r = m?.recipeId ? family.recipes.find((x) => x.id === m.recipeId) : undefined;
            const label = r?.title || m?.text;
            return <div key={slot} className="rcp-meal">
              {extra && <span className="rcp-slot">{SLOT_NAME[slot]}</span>}
              {label ? <>
                {r && <button type="button" className="rcp-meal-pic" onClick={() => onOpen(r.id)} aria-label={`Open ${r.title}`}><Photo r={r} className="rcp-thumb" /></button>}
                <button type="button" className="rcp-meal-name" onClick={() => (r ? onOpen(r.id) : onPlan(d, slot))}>{label}{r && r.minutes > 0 && <small>{minutesText(r.minutes)}</small>}</button>
                <QpIconButton onClick={() => onPlan(d, slot)} label={`Change ${SLOT_NAME[slot].toLowerCase()} on ${dayShort(d)}`}><Pencil size={14} /></QpIconButton>
              </> : <button type="button" className="rcp-meal-add" onClick={() => onPlan(d, slot)} data-testid={`plan-${d}-${slot}`}><Plus size={14} />Add {SLOT_NAME[slot].toLowerCase()}</button>}
            </div>;
          })}
        </div>
      </div>)}
    </QpCard>
    <div className="rcp-row-btns" style={{ marginTop: 12 }}>
      <QpButton onClick={onFill} testId="recipes-fill"><Sparkles size={15} />Fill open dinners</QpButton>
    </div>
    <QpCard raised className="rcp-shopcard">
      <div><b>Groceries for the week</b><span>{lines.length ? `${lines.length} item${lines.length === 1 ? "" : "s"} from ${planned.filter((m) => m.recipeId).length} planned recipe${planned.filter((m) => m.recipeId).length === 1 ? "" : "s"}, the same ones added together.` : "Plan recipes and their ingredients show up here."}</span></div>
      <QpButton kind="main" onClick={onShop} disabled={!lines.length} testId="recipes-week-shop"><ShoppingCart size={15} />Add to Grocery list</QpButton>
    </QpCard>
  </>;
}

function RecipePage({ r, today, onClose, onCook, onEdit, onShop, onFav, onPlan, onDelete, onLog }: { r: Recipe; today: string; onClose: () => void; onCook: () => void; onEdit: () => void; onLog: () => void;
  onShop: (lines: string[]) => void; onFav: () => void; onPlan: () => void; onDelete: () => void }) {
  const [serves, setServes] = useState(r.servings || 4);
  const [have, setHave] = useState<Set<number>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const k = r.servings ? serves / r.servings : 1;
  const lines = r.ingredients.map((l) => scaleIngredient(l, k));
  const need = lines.filter((_, i) => !have.has(i));
  const steps = stepsOf(r.steps);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose]);
  return <div className="qp rcp-layer" role="dialog" aria-modal="true" aria-label={r.title} data-testid="recipe-page">
    <div className={`rcp-hero ${r.photo ? "" : "is-empty"}`}><Photo r={r} big />
      <div className="rcp-hero-btns">
        <button type="button" className="rcp-round" onClick={onClose} aria-label="Back to recipes" data-testid="recipe-back"><ChevronLeft size={19} /></button>
        <span style={{ flex: 1 }} />
        <button type="button" className={`rcp-round ${r.fav ? "is-on" : ""}`} onClick={onFav} aria-pressed={!!r.fav} aria-label="Favorite" data-testid="recipe-fav"><Heart size={17} fill={r.fav ? "currentColor" : "none"} /></button>
        <button type="button" className="rcp-round" onClick={onEdit} aria-label="Edit recipe" data-testid="recipe-edit"><Pencil size={16} /></button>
      </div>
    </div>
    <div className="rcp-body">
      {r.book && <p className="qp-muted rcp-book-line"><BookOpen size={13} aria-hidden="true" />{r.book}</p>}
      <h2 className="rcp-title">{r.title}</h2>
      <p className="qp-muted rcp-meta">{[r.minutes ? <span key="t"><Clock size={13} aria-hidden="true" />{minutesText(r.minutes)}</span> : null, r.cooked?.length ? <span key="c">Made {r.cooked.length} time{r.cooked.length === 1 ? "" : "s"}{r.cooked[0] === today ? ", today" : ""}</span> : null, ...tagsOf(r).slice(0, 3).map((t) => <QpTag key={t}>{t}</QpTag>)]}</p>
      <div className="rcp-row-btns">
        <QpButton kind="main" big onClick={onCook} disabled={!steps.length} testId="recipe-cook"><Play size={15} />Start cooking</QpButton>
        <QpButton big onClick={() => onShop(need)} disabled={!need.length} testId="recipe-shop"><ShoppingCart size={15} />{need.length ? `Add ${need.length} to Groceries` : "You have everything"}</QpButton>
        <QpButton big onClick={onLog} testId="recipe-log"><Utensils size={15} />Log to Food Diary</QpButton>
      </div>
      <div className="rcp-serves">
        <span><Users size={15} aria-hidden="true" />Serves <b data-testid="recipe-serves">{serves}</b>{r.servings && serves !== r.servings ? <small> (recipe makes {r.servings})</small> : null}</span>
        <span className="rcp-stepper">
          <button type="button" onClick={() => setServes(Math.max(1, serves - 1))} aria-label="Fewer servings" data-testid="recipe-less">−</button>
          <button type="button" onClick={() => setServes(Math.min(60, serves + 1))} aria-label="More servings" data-testid="recipe-more">+</button>
        </span>
      </div>
      <QpSection title={`Ingredients · ${lines.length}`} end={have.size ? <button type="button" className="qp-link" onClick={() => setHave(new Set())}>Clear</button> : <span className="qp-muted" style={{ fontSize: 12 }}>Tap what you have</span>}>
        <div className="qp-list rcp-ings" data-testid="recipe-ingredients">
          {lines.map((l, i) => <QpRow key={i} title={l} done={have.has(i)} start={<QpCheck on={have.has(i)} label={l} onClick={() => setHave((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; })} />} />)}
        </div>
      </QpSection>
      {steps.length > 0 && <QpSection title={`Steps · ${steps.length}`}>
        <ol className="rcp-steps">{steps.map((s, i) => <li key={i}><span className="rcp-stepnum">{i + 1}</span><p>{s}{stepMinutes(s) > 0 && <QpTag><Timer size={12} aria-hidden="true" />{minutesText(stepMinutes(s))}</QpTag>}</p></li>)}</ol>
      </QpSection>}
      {r.notes && <QpSection title="Notes"><p className="rcp-notes">{r.notes}</p></QpSection>}
      {r.source && <p className="qp-muted" style={{ fontSize: 12.5, marginTop: 14 }}>From <a href={r.source} target="_blank" rel="noopener noreferrer" className="qp-link">{(() => { try { return new URL(r.source).hostname.replace(/^www\./, ""); } catch { return "the web"; } })()}</a></p>}
      <div className="rcp-row-btns" style={{ marginTop: 18 }}>
        <QpButton onClick={onPlan} testId="recipe-plan"><Plus size={15} />Plan it</QpButton>
        {confirm ? <span className="rcp-confirm"><span>Delete {r.title}?</span><QpButton kind="danger" onClick={onDelete} testId="recipe-delete-yes">Delete</QpButton><QpButton kind="plain" onClick={() => setConfirm(false)}>Keep</QpButton></span>
          : <QpButton kind="plain" onClick={() => setConfirm(true)} testId="recipe-delete"><Trash2 size={15} />Delete</QpButton>}
      </div>
    </div>
  </div>;
}

/** Cook mode: one step at a time in big type, timers for the steps that wait, the screen kept on. */
function CookMode({ r, onClose, onDone }: { r: Recipe; onClose: () => void; onDone: () => void }) {
  const steps = stepsOf(r.steps);
  const [i, setI] = useState(0);
  const [timer, setTimer] = useState<{ step: number; ends: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const lock = useRef<any>(null);
  useEffect(() => {
    (navigator as any).wakeLock?.request?.("screen").then((l: any) => { lock.current = l; }).catch(() => {});
    return () => { lock.current?.release?.().catch?.(() => {}); };
  }, []);
  useEffect(() => { if (!timer) return; const t = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(t); }, [timer]);
  const left = timer ? Math.max(0, timer.ends - now) : 0;
  useEffect(() => { if (timer && left === 0) { try { navigator.vibrate?.([300, 150, 300]); } catch { /* none */ } } }, [timer, left]);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowRight") setI((x) => Math.min(steps.length - 1, x + 1)); if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1)); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose, steps.length]);
  const step = steps[i] ?? "";
  const mins = stepMinutes(step);
  const uses = ingredientsInStep(r.ingredients, step);
  const last = i === steps.length - 1;
  const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
  return <div className="rcp-cook" role="dialog" aria-modal="true" aria-label={`Cooking ${r.title}`} data-testid="cook-mode">
    <div className="rcp-cook-top">
      <button type="button" className="rcp-round is-dark" onClick={onClose} aria-label="Close cook mode" data-testid="cook-close"><X size={17} /></button>
      <span>{r.title}</span>
      <span className="rcp-cook-pos">{i + 1}/{steps.length}</span>
    </div>
    <div className="rcp-cook-dots" aria-hidden="true">{steps.map((_, j) => <i key={j} className={j <= i ? "is-on" : ""} />)}</div>
    <p className="rcp-cook-label">Step {i + 1}</p>
    <p className="rcp-cook-step" aria-live="polite" data-testid="cook-step">{step}</p>
    {mins > 0 && (timer?.step === i
      ? <button type="button" className={`rcp-timer ${left === 0 ? "is-done" : ""}`} onClick={() => setTimer(null)} data-testid="cook-timer"><Timer size={17} />{left === 0 ? "Time's up" : mmss(left)}<small>{left === 0 ? "Tap to clear" : "Tap to stop"}</small></button>
      : <button type="button" className="rcp-timer" onClick={() => { setNow(Date.now()); setTimer({ step: i, ends: Date.now() + mins * 60_000 }); }} data-testid="cook-timer-start"><Timer size={17} />Start {minutesText(mins)} timer</button>)}
    {timer && timer.step !== i && <p className="rcp-cook-other">Step {timer.step + 1} timer: {left === 0 ? "time's up" : mmss(left)}</p>}
    {uses.length > 0 && <div className="rcp-cook-uses"><p>For this step</p><div>{uses.map((u) => <span key={u}>{u}</span>)}</div></div>}
    <div style={{ flex: 1 }} />
    <div className="rcp-cook-nav">
      <button type="button" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} data-testid="cook-back">Back</button>
      <button type="button" className="is-main" onClick={() => (last ? onDone() : setI(i + 1))} data-testid="cook-next">{last ? "Done cooking" : "Next step"}</button>
    </div>
  </div>;
}

function Editor({ start, books, api, say, onClose, onSave }: { start: Partial<Recipe>; books: string[]; api: (path: string, body: unknown) => Promise<any>; say: (m: string) => void;
  onClose: () => void; onSave: (r: Partial<Recipe> & { title: string }) => void }) {
  const [d, setD] = useState({ title: "", book: "", tags: "", servings: 4, minutes: 30, photo: "", source: "", notes: "", ...start,
    ingredientText: (start.ingredients ?? []).join("\n"), stepText: start.steps ?? "" } as any);
  const [link, setLink] = useState(start.source ?? "");
  const [busy, setBusy] = useState<"" | "link" | "photo">("");
  const [problem, setProblem] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const isNew = !start.id;
  const set = (k: string, v: unknown) => setD((x: any) => ({ ...x, [k]: v }));
  const fromLink = async () => {
    if (!link.trim()) return;
    setBusy("link"); setProblem("");
    try {
      const { recipe } = await api("import", { url: link.trim() }) as { recipe: RecipeDraft };
      setD((x: any) => ({ ...x, title: recipe.title, tags: recipe.tags || x.tags, servings: recipe.servings || x.servings, minutes: recipe.minutes || x.minutes,
        photo: recipe.photo || x.photo, source: recipe.source || link.trim(), ingredientText: recipe.ingredients.join("\n"), stepText: recipe.steps }));
      say(`Got ${recipe.title}. Check it over, then save.`);
    } catch (e: any) { setProblem(e.message); } finally { setBusy(""); }
  };
  const addPhoto = async (f: File | undefined) => {
    if (!f) return;
    setBusy("photo"); setProblem("");
    try { const data = await shrinkPhoto(f); const { photo } = await api("photo", { data }); set("photo", photo); }
    catch (e: any) { setProblem(e.message); } finally { setBusy(""); if (file.current) file.current.value = ""; }
  };
  const tags = String(d.tags || "").split(",").map((t: string) => t.trim()).filter(Boolean);
  const toggleTag = (t: string) => set("tags", (tags.includes(t) ? tags.filter((x: string) => x !== t) : [...tags, t]).join(", "));
  const save = () => {
    const title = String(d.title || "").trim();
    if (!title) { setProblem("Give the recipe a name."); return; }
    const { ingredientText, stepText, ...rest } = d;
    onSave({ ...rest, title, book: String(d.book || "").trim() || undefined, photo: d.photo || undefined, source: d.source || undefined, notes: String(d.notes || "").trim() || undefined,
      servings: Math.max(0, Math.min(100, Number(d.servings) || 0)), minutes: Math.max(0, Math.min(2000, Number(d.minutes) || 0)),
      ingredients: String(ingredientText).split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 80), steps: String(stepText).trim() });
  };
  return <QpSheet title={isNew ? "New recipe" : "Edit recipe"} onClose={onClose} testId="recipe-editor" wide>
    <div className="qp-form">
      {isNew && <div className="rcp-import">
        <QpField label="Save from a link"><div className="rcp-inline">
          <input className="qp-field" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://… a recipe page" data-testid="recipe-link" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void fromLink(); } }} />
          <QpButton kind="main" onClick={() => void fromLink()} disabled={busy === "link" || !link.trim()} testId="recipe-link-go">{busy === "link" ? "Getting it…" : "Get recipe"}</QpButton>
        </div></QpField>
        <p className="qp-muted" style={{ fontSize: 12, margin: "6px 0 0" }}>Most recipe sites work. You get the ingredients, steps, time and the dish's photo, without the life story.</p>
      </div>}
      <div className="rcp-edit-photo">
        {d.photo ? <img src={d.photo} alt="" referrerPolicy="no-referrer" /> : <span className="rcp-tile" style={{ background: tint(d.title || "R") }}><Camera size={22} aria-hidden="true" /></span>}
        <div className="rcp-row-btns">
          <QpButton onClick={() => file.current?.click()} disabled={busy === "photo"} testId="recipe-photo">{busy === "photo" ? "Saving photo…" : d.photo ? "Change photo" : "Add a photo"}</QpButton>
          {d.photo && <QpButton kind="plain" onClick={() => set("photo", "")}>Remove</QpButton>}
        </div>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => void addPhoto(e.target.files?.[0])} />
      </div>
      <QpField label="Name"><input className="qp-field" value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="Lemon garlic chicken" maxLength={120} data-testid="recipe-title" /></QpField>
      <div className="qp-grid is-3">
        <QpField label="Minutes"><input className="qp-field" type="number" inputMode="numeric" min={0} value={d.minutes} onChange={(e) => set("minutes", e.target.value)} /></QpField>
        <QpField label="Serves"><input className="qp-field" type="number" inputMode="numeric" min={0} value={d.servings} onChange={(e) => set("servings", e.target.value)} /></QpField>
        <QpField label="Cookbook"><input className="qp-field" list="rcp-books" value={d.book} onChange={(e) => set("book", e.target.value)} placeholder="Weeknights" maxLength={60} data-testid="recipe-book" /></QpField>
      </div>
      <datalist id="rcp-books">{books.map((b) => <option key={b} value={b} />)}</datalist>
      <div><p className="qp-label" style={{ margin: "0 0 6px" }}>Tags</p>
        <div className="qp-chips is-wrap">{[...new Set([...RECIPE_TAGS, ...tags])].map((t) => <button key={t} type="button" className="qp-chip" aria-pressed={tags.includes(t)} onClick={() => toggleTag(t)}>{t}</button>)}</div></div>
      <QpField label="Ingredients, one per line"><textarea className="qp-field rcp-ta" value={d.ingredientText} onChange={(e) => set("ingredientText", e.target.value)} placeholder={"1½ lb chicken thighs\n2 lemons\n6 cloves garlic"} data-testid="recipe-ingredients-input" /></QpField>
      <QpField label="Steps, one per line"><textarea className="qp-field rcp-ta" value={d.stepText} onChange={(e) => set("stepText", e.target.value)} placeholder={"Season the chicken.\nSear it 6 minutes a side."} data-testid="recipe-steps-input" /></QpField>
      <QpField label="Notes"><textarea className="qp-field" value={d.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Grandma adds extra lemon" maxLength={4000} /></QpField>
      {problem && <p className="qp-note is-bad" role="alert">{problem}</p>}
      <QpButton kind="main" big wide onClick={save} testId="recipe-save">Save recipe</QpButton>
    </div>
  </QpSheet>;
}

function PlanSheet({ family, pick, monday, onClose, onSave }: { family: Family; pick: { date: string; slot: MealSlot; recipeId?: string }; monday: string; onClose: () => void;
  onSave: (date: string, slot: MealSlot, choice: { recipeId?: string; text?: string; serves?: number }) => void }) {
  const [date, setDate] = useState(pick.date);
  const [slot, setSlot] = useState<MealSlot>(pick.slot);
  const [q, setQ] = useState("");
  const [text, setText] = useState("");
  const current = family.meals.find((m) => m.date === date && m.slot === slot);
  const list = findRecipes(family.recipes, q, "all");
  const fixed = !!pick.recipeId;
  const choose = (r: Recipe) => onSave(date, slot, { recipeId: r.id, ...(r.servings ? { serves: r.servings } : {}) });
  return <QpSheet title={fixed ? "Plan it" : `${SLOT_NAME[slot]} on ${dayShort(date)}`} onClose={onClose} testId="recipes-plan">
    <div className="qp-form">
      <div className="qp-grid is-2">
        <QpField label="Day"><input className="qp-field" type="date" value={date} min={addDays(monday, -28)} onChange={(e) => e.target.value && setDate(e.target.value)} /></QpField>
        <QpField label="Meal"><select className="qp-field" value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)}>{SLOTS.map((s) => <option key={s} value={s}>{SLOT_NAME[s]}</option>)}</select></QpField>
      </div>
      {fixed ? <QpButton kind="main" big wide onClick={() => { const r = family.recipes.find((x) => x.id === pick.recipeId); if (r) choose(r); }} testId="recipes-plan-save">Plan for {dayShort(date)} {SLOT_NAME[slot].toLowerCase()}</QpButton> : <>
        {family.recipes.length > 0 && <>
          <label className="rcp-search"><Search size={15} aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pick a recipe" aria-label="Find a recipe" /></label>
          <div className="qp-list rcp-pick">{list.slice(0, 40).map((r) => <QpRow key={r.id} title={r.title} sub={metaOf(r)} start={<Photo r={r} className="rcp-thumb" />} onClick={() => choose(r)} testId={`plan-pick-${r.id}`} />)}</div>
        </>}
        <form className="rcp-inline" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSave(date, slot, { text }); }}>
          <input className="qp-field" value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type it: Leftovers, Pizza night…" maxLength={120} data-testid="recipes-plan-text" />
          <QpButton type="submit" disabled={!text.trim()}>Add</QpButton>
        </form>
        {current && <QpButton kind="plain" onClick={() => onSave(date, slot, {})}>Clear this meal</QpButton>}
      </>}
    </div>
  </QpSheet>;
}

/** Healthy (Dec 31, 2026): recipes with calories and macros a serving, once the Healthy Recipes plugin. */
function HealthyTab({ onOpen, savedTitles }: { onOpen: (r: LibraryRecipe) => void; savedTitles: Set<string> }) {
  const [tag, setTag] = useState<RecipeTag | "">("");
  const list = healthyRecipes(tag);
  return <div data-testid="recipes-healthy">
    <p className="qp-muted" style={{ margin: "12px 2px 4px" }}>Recipes with their calories and macros for one serving. Open one to cook it, shop for it or save it to your recipes.</p>
    <div className="rcp-chips"><QpChips value={tag} onChange={(v) => setTag(v === tag ? "" : v)} options={HEALTHY_TAGS.map((t) => [t, healthyTagName(t)] as [RecipeTag, string])} scroll label="Kind" /></div>
    <QpSection title={`${list.length} healthy recipes`}>
      {list.map((r) => <QpRow key={r.id} title={r.name} sub={`${r.mins} min · ${macrosOf(r)}`} onClick={() => onOpen(healthyAsLibrary(r))} testId={`healthy-${r.id}`}
        end={savedTitles.has(r.name.toLowerCase()) ? <QpTag tone="ok">Saved</QpTag> : undefined} />)}
    </QpSection>
  </div>;
}
