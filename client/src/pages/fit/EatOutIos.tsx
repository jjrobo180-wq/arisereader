// Eat Out in Food Diary's own look (the owner, Jan 1, 2027: "add this into the food diary plugin but make it match the
// other pages and look in the diary plugin, none of the ai looking purple"). The same places, chains, picks and "what
// should I order" as Health & Fitness's Eat Out (pages/fit/FitNearby.tsx), drawn with the shared iOS kit in the diary's
// green. Shown as the Eat Out page of Food Diary and as the Eat Out plugin on its own.
import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, LocateFixed, MapPin, Navigation, Plus, Search, Utensils } from "lucide-react";
import { dayKey, goals, type FitData } from "@shared/fit";
import { FOOD_CHAINS, cuisineTip, directionsUrl, type FoodChain, type Place } from "@shared/fitNearby";
import { amountText, DIET_BY_ID } from "@shared/fitNutrition";
import type { MenuPick } from "@shared/fitMenuAi";
import { searchFoods } from "@/lib/foodLookup";
import { useAuth } from "@/context/AuthContext";
import { IosButton, IosCard, IosChips, IosEmpty, IosGroup, IosHeader, IosRow, IosSeg, IosTile } from "@/components/ios/IosKit";
import { GOALS, NO_LIMITS, apple, away, logFood, matches, useNearby, type Filter, type Goal, type Limits, type Macro } from "./FitNearby";
import { latestKg, totals } from "./FitFood";
import { fitApi, type Update } from "./fitStore";
import { usePointsMode } from "./fitUi";
import { isPlusError, usePlus } from "./FitPlus";

type Page = "near" | "chains" | "match";
const mealNow = () => { const h = new Date().getHours(); return h < 10 ? "breakfast" : h < 15 ? "lunch" : h < 21 ? "dinner" : "snack"; };
const field = { width: "100%", height: 44, borderRadius: 10, border: 0, background: "var(--fill)", padding: "0 12px", fontSize: 17, outline: "none" } as const;

/** One menu item: what's in it, and a round button that logs it (a check once it's in). */
function Pick({ name, m, logName, update, say, how }: { name: string; m: Macro; logName: string; update: Update; say: (m: string) => void; how?: string }) {
  const [added, setAdded] = useState(false);
  const pts = usePointsMode();
  useEffect(() => { if (!added) return; const t = window.setTimeout(() => setAdded(false), 2500); return () => window.clearTimeout(t); }, [added]);
  return <IosRow chev={false} wrap testId="eo-pick" title={<span style={{ whiteSpace: "normal", lineHeight: 1.25 }}>{name}</span>}
    sub={<>{`About ${amountText(m, pts ? "points" : "calories")} · P ${Math.round(m.p)} · C ${Math.round(m.c)} · F ${Math.round(m.f)}`}{how ? <><br />{how}</> : null}</>}
    end={<button type="button" aria-label={added ? `${name} added` : `Add ${name}`} onClick={() => { logFood(update, { name: logName, kcal: m.kcal, p: m.p, c: m.c, f: m.f, serving: "1 order" }); setAdded(true); say(`Added to ${mealNow()}.`); }}
      style={{ width: 32, height: 32, borderRadius: 16, display: "grid", placeItems: "center", background: added ? "var(--fill)" : "var(--a)", color: added ? "var(--a)" : "var(--ona)" }}>{added ? <Check size={18} strokeWidth={2.6} /> : <Plus size={18} strokeWidth={2.6} />}</button>} />;
}

/** A chain's picks, and more of its menu from the USDA database. */
function ChainMenu({ chain, filter, update, say }: { chain: FoodChain; filter: Filter; update: Update; say: (m: string) => void }) {
  const { token } = useAuth();
  const [st, setSt] = useState<"idle" | "busy" | "done" | "err">("idle");
  const [more, setMore] = useState<{ name: string; m: Macro }[]>([]);
  const picks = chain.picks.filter((p) => matches(p, filter));
  const load = () => {
    setSt("busy");
    searchFoods(token, chain.name).then((b) => {
      const seen = new Set<string>();
      setMore(b.foods.filter((f) => chain.match.test(`${f.brand || ""} ${f.name}`) && f.calories > 0).map((f) => ({ name: f.name.slice(0, 80), m: { kcal: f.calories, p: f.protein, c: f.carbs, f: f.fat } }))
        .filter((f) => { const k = f.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }));
      setSt("done");
    }).catch(() => setSt("err"));
  };
  const shown = more.filter((f) => matches(f.m, filter));
  return <>
    <p style={{ padding: "0 32px 8px", fontSize: 13, color: "var(--sec)" }}>{chain.tip}</p>
    <IosGroup>
      {picks.map((p) => <Pick key={p.name} name={p.name} m={p} logName={`${chain.name}: ${p.name}`} update={update} say={say} />)}
      {!picks.length && <IosRow title={<span style={{ color: "var(--sec)" }}>Nothing on the short list matches your goal.</span>} />}
      {st === "done" && shown.map((f, k) => <Pick key={`${f.name}-${k}`} name={f.name} m={f.m} logName={`${chain.name}: ${f.name}`} update={update} say={say} />)}
      {st === "idle" && <IosRow onClick={load} chev={false} testId={`eo-more-${chain.id}`} title={<span style={{ color: "var(--a)" }}>More from {chain.name}</span>} />}
      {st === "busy" && <IosRow title={<span style={{ color: "var(--sec)", display: "inline-flex", gap: 8, alignItems: "center" }}><Loader2 size={16} className="animate-spin" />Looking up the menu…</span>} />}
      {st === "err" && <IosRow onClick={load} chev={false} title={<span style={{ color: "var(--orange)" }}>Couldn't load the menu. Try again</span>} />}
      {st === "done" && !shown.length && <IosRow title={<span style={{ color: "var(--sec)" }}>{more.length ? "Nothing else matches your goal." : `No more ${chain.name} items found.`}</span>} />}
    </IosGroup>
  </>;
}

/** What to order at any restaurant, fit to what's left of today (Premium). Plain, in the diary's look. */
function AskOrder({ data, update, say, place, cuisine = "" }: { data: FitData; update: Update; say: (m: string) => void; place?: string; cuisine?: string }) {
  const { token } = useAuth();
  const { plus, ask } = usePlus();
  const pts = usePointsMode();
  const [name, setName] = useState(place ?? "");
  const [wants, setWants] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [picks, setPicks] = useState<MenuPick[] | null>(null);
  const run = async () => {
    const target = (place ?? name).trim();
    if (target.length < 2) { setErr("Type a restaurant's name."); return; }
    if (!plus) { ask("eat-out"); return; }
    setErr(""); setBusy(true);
    try {
      const g = goals(data.profile, latestKg(data));
      const t = totals(data.foods.filter((f) => f.date === dayKey()));
      const left = { kcal: Math.max(0, Math.round(g.kcal - t.kcal)), p: Math.max(0, Math.round(g.p - t.p)), c: Math.max(0, Math.round(g.c - t.c)), f: Math.max(0, Math.round(g.f - t.f)) };
      const r = await fitApi<{ picks: MenuPick[] }>(token, "/menu", { method: "POST", body: JSON.stringify({ place: target, cuisine, goal: data.profile.goal, diet: DIET_BY_ID.get(data.profile.dietPlan ?? "balanced")?.name ?? "balanced", mode: pts ? "points" : "calories", wants, left }) });
      setPicks(r.picks);
    } catch (e: any) { if (isPlusError(e)) ask("eat-out"); else setErr(e.message); } finally { setBusy(false); }
  };
  return <div data-testid="eo-ask">
    <div className="ios-stack"><IosCard>
      {!place && <div style={{ fontSize: 17, fontWeight: 600 }}>What should I order?</div>}
      <div style={{ fontSize: 13, color: "var(--sec)", margin: place ? "0 0 10px" : "2px 0 12px" }}>{place ? `Picks at ${place} that fit what's left of today.` : "Any restaurant, even one that isn't listed. Picks that fit what's left of today."}</div>
      {!place && <input value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} placeholder="Restaurant or kind of food" style={field} aria-label="Restaurant" data-testid="eo-ask-place" />}
      <input value={wants} onChange={(e) => setWants(e.target.value.slice(0, 160))} onKeyDown={(e) => { if (e.key === "Enter") void run(); }} placeholder="Anything specific? High protein, no dairy…" style={{ ...field, marginTop: place ? 0 : 8 }} aria-label="What you want" />
      <div style={{ marginTop: 12 }}><IosButton onClick={() => void run()} disabled={busy} testId="eo-ask-go" style={{ width: "100%" }}>{busy ? "Finding picks…" : picks ? "Try again" : "Show me what to order"}</IosButton></div>
      {err && <div role="alert" style={{ marginTop: 8, fontSize: 13, color: "var(--orange)" }}>{err}</div>}
      {!plus && <div style={{ marginTop: 8, fontSize: 12, color: "var(--sec)" }}>Part of Premium.</div>}
    </IosCard></div>
    {picks && <><IosHeader>Picks{place ? "" : ` at ${name}`}</IosHeader><IosGroup>
      {picks.map((m, k) => <Pick key={`${m.name}-${k}`} name={m.name} m={m} how={m.how} logName={`${place ?? name}: ${m.name}`} update={update} say={say} />)}
    </IosGroup><p style={{ padding: "6px 32px 0", fontSize: 12, color: "var(--sec)" }}>Estimates from typical menus, not the restaurant's own numbers.</p></>}
  </div>;
}

export function EatOutIos({ data, update, say }: { data: FitData; update: Update; say: (m: string) => void }) {
  const [page, setPage] = useState<Page>("near");
  const [goal, setGoal] = useState<Goal>("all");
  const [lim] = useState<Limits>(NO_LIMITS);
  const [open, setOpen] = useState<string | null>(null);
  const g = goals(data.profile, latestKg(data));
  const filter: Filter = { goal, lim, meal: { kcal: Math.max(250, g.kcal / 3), p: g.p / 3, c: g.c / 3, f: g.f / 3 } };
  const near = useNearby("food");
  const everything = useMemo(() => FOOD_CHAINS.flatMap((c) => c.picks.map((p) => ({ chain: c, p }))).filter((x) => matches(x.p, filter))
    .sort((a, b) => (goal === "lowcal" || goal === "lowcarb" || goal === "lowfat" ? a.p.kcal - b.p.kcal : b.p.p / Math.max(1, b.p.kcal) - a.p.p / Math.max(1, a.p.kcal))), [goal, g.kcal, g.p]); // eslint-disable-line react-hooks/exhaustive-deps
  const chainOf = (p: Place) => (p.chain ? FOOD_CHAINS.find((c) => c.id === p.chain) ?? null : null);
  const openPlace = open ? (near.list ?? []).find((p) => p.id === open) : undefined;
  const openChain = open && !openPlace ? FOOD_CHAINS.find((c) => c.id === open) : undefined;

  // One place or chain, opened from a list.
  if (openPlace || openChain) {
    const chain = openChain ?? chainOf(openPlace!);
    const title = openPlace?.name ?? chain!.name;
    return <div data-testid="eo-detail">
      <div style={{ padding: "4px 16px 10px" }}><button type="button" onClick={() => setOpen(null)} style={{ color: "var(--a)", fontSize: 17 }} data-testid="eo-back">‹ Eat Out</button></div>
      <div style={{ padding: "0 16px 12px" }}><div style={{ fontSize: 22, fontWeight: 700 }}>{title}</div>
        {openPlace && <div style={{ fontSize: 15, color: "var(--sec)" }}>{away(openPlace.km, data)}{openPlace.cuisine ? ` · ${openPlace.cuisine.replace(/[_;]/g, " ")}` : ""}</div>}</div>
      <IosChips value={goal} onChange={setGoal} label="Match a goal" options={GOALS.map((x) => [x.id, x.label] as [Goal, string])} />
      {chain ? <ChainMenu chain={chain} filter={filter} update={update} say={say} />
        : <div className="ios-stack"><IosCard><div style={{ fontSize: 15 }}>{cuisineTip(openPlace!.cuisine) || "Look for grilled protein, vegetables, and sauces on the side."}</div></IosCard></div>}
      {openPlace && <><IosHeader>Ask what to order here</IosHeader><AskOrder data={data} update={update} say={say} place={openPlace.name} cuisine={(openPlace.cuisine ?? "").replace(/[_;]/g, " ")} />
        <IosGroup><IosRow title={<a href={directionsUrl(openPlace, apple())} target="_blank" rel="noreferrer" style={{ color: "var(--a)", display: "inline-flex", gap: 8, alignItems: "center" }}><Navigation size={17} />Directions</a>} /></IosGroup></>}
    </div>;
  }

  return <div data-testid="eat-out-ios">
    <p style={{ padding: "0 16px 12px", fontSize: 15, color: "var(--sec)" }}>Healthier picks at places around you. Tap + to add one to today.</p>
    <IosSeg value={page} onChange={setPage} label="Eat Out" options={[["near", "Near Me"], ["chains", "Every Chain"], ["match", "Best Picks"]]} />
    <IosChips value={goal} onChange={setGoal} label="Match a goal" options={GOALS.map((x) => [x.id, x.label] as [Goal, string])} />

    {page === "near" && <>
      <AskOrder data={data} update={update} say={say} />
      <div style={{ display: "flex", gap: 8, alignItems: "center", margin: "14px 0 0" }}>
        <form className="ios-search" style={{ flex: 1, margin: "0 0 0 16px" }} role="search" onSubmit={(e) => { e.preventDefault(); void near.search(); }}>
          <Search size={17} /><input value={near.q} onChange={(e) => near.setQ(e.target.value)} placeholder="Town or zip code" aria-label="Search a town or zip code" data-testid="eo-town" />
        </form>
        <button type="button" onClick={() => near.here()} aria-label="Near me" style={{ marginRight: 16, width: 36, height: 36, borderRadius: 10, background: "var(--fill)", color: "var(--a)", display: "grid", placeItems: "center" }} data-testid="eo-here"><LocateFixed size={18} /></button>
      </div>
      <IosHeader>{near.busy ? "Finding places…" : near.from ? near.from.label : "Places"}</IosHeader>
      {near.err && <p role="alert" style={{ padding: "0 32px 8px", fontSize: 13, color: "var(--orange)" }}>{near.err}</p>}
      {near.list && near.list.length > 0 && <IosGroup>{near.list.slice(0, 40).map((p) => {
        const chain = chainOf(p);
        return <IosRow key={p.id} onClick={() => setOpen(p.id)} testId={`eo-place-${p.id}`}
          lead={<IosTile color={chain ? "var(--a)" : "#8E8E93"} size={36} radius={10}>{chain ? <span style={{ fontWeight: 700, fontSize: 16 }}>{chain.name[0]}</span> : <Utensils size={18} />}</IosTile>}
          title={p.name} sub={`${away(p.km, data)}${p.cuisine ? ` · ${p.cuisine.replace(/[_;]/g, " ")}` : ""}${chain ? ` · ${chain.picks.filter((x) => matches(x, filter)).length} picks` : ""}`} />;
      })}</IosGroup>}
      {near.list && !near.list.length && !near.busy && <IosEmpty title="No places found here">See Every Chain for what to order anywhere.</IosEmpty>}
      {!near.list && near.busy && <p style={{ padding: "0 32px", fontSize: 15, color: "var(--sec)", display: "flex", gap: 8, alignItems: "center" }}><Loader2 size={16} className="animate-spin" /><MapPin size={16} />Looking around you…</p>}
    </>}

    {page === "chains" && <IosGroup>{FOOD_CHAINS.map((c) => <IosRow key={c.id} onClick={() => setOpen(c.id)} testId={`eo-chain-${c.id}`}
      lead={<IosTile color="var(--a)" size={36} radius={10}><span style={{ fontWeight: 700, fontSize: 16 }}>{c.name[0]}</span></IosTile>}
      title={c.name} end={`${c.picks.filter((x) => matches(x, filter)).length} picks`} />)}</IosGroup>}

    {page === "match" && <div data-testid="eo-match">
      <IosHeader>{everything.length} {everything.length === 1 ? "pick" : "picks"}, best first</IosHeader>
      {everything.length ? <IosGroup>{everything.slice(0, 60).map(({ chain, p }) => <Pick key={`${chain.id}-${p.name}`} name={`${chain.name}: ${p.name}`} m={p} logName={`${chain.name}: ${p.name}`} update={update} say={say} />)}</IosGroup>
        : <IosEmpty title="Nothing matches">Pick another goal.</IosEmpty>}
    </div>}

    <p style={{ padding: "14px 32px 0", fontSize: 12, color: "var(--sec)" }}>Numbers are close to each chain's published nutrition and can change. More items come from the USDA food database. Places from OpenStreetMap.</p>
  </div>;
}
