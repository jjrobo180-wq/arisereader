// One plugin with the old ones inside it as pages (shared/appBundles.ts): Health Lite, Journal & Inspiration, Kitchen.
// The first time it opens, "Pick your tools" lets the person choose their pages; a settings button changes it later.
import { BUNDLE_TAB_EVENT, takeBundleTab } from "@/lib/bundleTab";
import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Settings2, Sparkles, X } from "lucide-react";
import KitPlugin from "@/components/plugin-kit/KitPlugin";
import { isKitLifeId, kitDef } from "@shared/pluginKit";
import { bundleOf, bundleMembers, memberInfo, type BundleId } from "@shared/appBundles";
import type { FamilySection } from "@shared/familyHub";
import { LIFE_VIEWS } from "./lifeApps";
import { SECTION_INFO } from "./Members";
import KitchenShop from "./KitchenShop";
import KitchenPlan from "./KitchenPlan";
import { ModalPageCtx, plain, primary, type SectionProps } from "./ui";
import "./money-quiet.css";

/** Arise Bank (its own stylesheet and Plaid connection) is a page of the Money plugin. Loads only when opened. */
const BankApp = lazy(() => import("@/components/bank/BankApp"));

const labelOf = (bundle: NonNullable<ReturnType<typeof bundleOf>>, id: FamilySection) => memberInfo(bundle, id)?.label ?? SECTION_INFO[id]?.label ?? id;

export default function BundleApp({ bundleId, ...p }: SectionProps & { bundleId: BundleId }) {
  const bundle = bundleOf(bundleId)!;
  const { family, setFamily } = p;
  const optional = bundle.groups.flatMap((g) => g.members.map((m) => m.id));
  const picked = optional.filter((id) => family.sections[id] === true);
  const pages: FamilySection[] = [...bundle.fixed, ...picked];
  const asked = family.bundleSet?.[bundleId] === true || picked.length > 0;
  const [first] = useState(() => takeBundleTab(pages) as FamilySection | null);
  const [picker, setPicker] = useState(!asked && bundle.fixed.length === 0 && !first);
  // Opened for one of its pages (Gift cards, a tip calculator…): that page first (lib/bundleTab.ts).
  const [tab, setTab] = useState<FamilySection | null>(first);
  const pagesKey = pages.join(",");
  useEffect(() => {
    const go = () => { const id = takeBundleTab(pagesKey.split(",")); if (id) { setPicker(false); setTab(id as FamilySection); } };
    window.addEventListener(BUNDLE_TAB_EVENT, go);
    return () => window.removeEventListener(BUNDLE_TAB_EVENT, go);
  }, [pagesKey]);
  const [draft, setDraft] = useState<Set<string>>(() => new Set(picked));
  const open = () => { setDraft(new Set(picked)); setPicker(true); };
  const save = () => {
    setFamily((f) => {
      const sections = { ...f.sections };
      for (const id of optional) sections[id] = draft.has(id);
      sections[bundleId] = true;
      return { ...f, sections, bundleSet: { ...(f.bundleSet ?? {}), [bundleId]: true } };
    });
    setPicker(false);
  };
  const current = tab && pages.includes(tab) ? tab : pages[0] ?? null;
  const tabRow = useRef<HTMLDivElement>(null);
  // The page open, scrolled into view along the row when it changes (a page opened from the store can be far along).
  useEffect(() => {
    const row = tabRow.current, el = current ? row?.querySelector<HTMLElement>(`[data-bundle-tab="${current}"]`) : null;
    if (row && el) { const r = row.getBoundingClientRect(), e = el.getBoundingClientRect(); row.scrollLeft = Math.max(0, row.scrollLeft + (e.left - r.left) - (r.width - e.width) / 2); }
  }, [current]);
  const body = (id: FamilySection): ReactNode => {
    if (id === "grocery") return <KitchenShop {...p} />;
    if (id === "meals") return <KitchenPlan {...p} />;
    if (id === "arise-bank") return <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening Linked accounts…</p>}><BankApp /></Suspense>;
    if (LIFE_VIEWS[id]) return LIFE_VIEWS[id]!(p);
    if (isKitLifeId(id) && kitDef(id)) return <KitPlugin key={id} def={kitDef(id)!} records={family.kit} setRecords={(update) => setFamily((f) => ({ ...f, kit: update(f.kit) }))} today={p.today} makeId={p.makeId} say={p.say} />;
    return null;
  };
  const tabLabel = (id: FamilySection) => id === "arise-bank" ? "Linked accounts" : id === "grocery" ? "Shopping list" : id === "meals" ? "Plan" : id === "recipes" ? "Recipes" : labelOf(bundle, id);

  /** Money is in the site's new look (Dec 7, 2026): quiet type and hairlines, underlined tabs, and every dialog opens
   *  as a page with Back (ModalPageCtx) instead of a pop-up. */
  const quiet = bundleId === "moneyhub";
  const [pageHost, setPageHost] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!pageHost) return;
    const seen = new MutationObserver(() => { if (pageHost.childElementCount) pageHost.scrollIntoView({ block: "start" }); });
    seen.observe(pageHost, { childList: true });
    return () => seen.disconnect();
  }, [pageHost]);
  const content = <div className="space-y-4" data-testid={`bundle-${bundleId}`}>
    {bundle.promo && <a href={bundle.promo.href} target="_blank" rel="noreferrer" data-testid="bundle-promo" className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-500 px-4 py-3 text-white shadow-sm">
      <Sparkles size={18} className="shrink-0" />
      <span className="min-w-0 flex-1 text-xs leading-snug"><b className="block text-sm">{bundle.promo.title}</b>{bundle.promo.body}</span>
      <span className="shrink-0 rounded-full bg-white/95 px-3 py-1.5 text-xs font-black text-violet-700">{bundle.promo.cta}</span>
    </a>}
    <div className="flex items-center gap-2">
      <div ref={tabRow} className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto" role="tablist" aria-label={bundle.name}>
        {pages.map((id) => <button key={id} type="button" role="tab" aria-selected={id === current} onClick={() => setTab(id)}
          // The page open is scrolled into view (a page opened from the store can be far along the row), and its pill keeps
          // white words on dark whatever the look (the audit, Dec 25, 2026: "Daily quote" was dark on dark).
          data-bundle-tab={id}
          style={!quiet && id === current ? { backgroundColor: "#0f172a", color: "#ffffff" } : undefined}
          className={quiet ? "money-tab" : `shrink-0 rounded-full px-3.5 py-2 text-sm font-bold transition ${id === current ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{tabLabel(id)}</button>)}
      </div>
      <button type="button" onClick={open} aria-label={`${bundle.name} settings`} data-testid="bundle-settings" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:bg-slate-50"><Settings2 size={17} /></button>
    </div>
    {/* The pages picker opens in the page itself, not as a pop-up over it: a pop-up inside the hub's page left a strip
        of the page uncovered at the top and bottom on the web (Dec 13, 2026). */}
    {picker ? <section aria-label={bundle.pickerTitle} data-testid="bundle-picker" className="rounded-[1.5rem] border border-slate-200 bg-white p-5 sm:p-7">
      <div className="mb-5 flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[.15em] text-violet-600">{bundle.name}</p><h2 className="mt-1 text-xl font-black">{bundle.pickerTitle}</h2></div><button type="button" onClick={() => (asked ? setPicker(false) : save())} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={20} /></button></div>
      <p className="mb-4 text-sm text-slate-500">{bundle.pickerIntro}</p>
      <div className="space-y-5">
        {bundle.groups.map((g) => <div key={g.title}>
          <p className="mb-1.5 text-[11px] font-black uppercase tracking-[.12em] text-slate-500">{g.title}</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {g.members.map((m) => { const on = draft.has(m.id); return <button key={m.id} type="button" aria-pressed={on} onClick={() => setDraft((d) => { const n = new Set(d); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })}
              className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition ${on ? "border-violet-500 bg-violet-50" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${on ? "bg-[#6e5ae0] text-white" : "border-2 border-slate-300 text-transparent"}`}><Check size={14} /></span>
              <span className="min-w-0"><span className="block text-sm font-bold text-slate-800">{labelOf(bundle, m.id)}</span>{m.detail && <span className="block text-xs text-slate-500">{m.detail}</span>}</span>
            </button>; })}
          </div>
        </div>)}
      </div>
      <div className="mt-6 flex gap-2">
        {asked && <button type="button" onClick={() => setPicker(false)} className={`${plain} flex-1`}><X size={16} />Cancel</button>}
        <button type="button" onClick={save} className={`${primary} flex-1`} data-testid="bundle-save">Done</button>
      </div>
    </section> : current ? <div key={current}>{body(current)}</div> : <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
      <p className="text-sm font-semibold text-slate-600">Nothing picked yet.</p>
      <button type="button" onClick={open} className={`${primary} mt-3`}>Pick your tools</button>
    </div>}
  </div>;
  return quiet ? <div className="money-quiet" data-money-quiet="">
    <ModalPageCtx.Provider value={pageHost}><div data-money-body="">{content}</div></ModalPageCtx.Provider>
    <div ref={setPageHost} data-money-pages="" />
  </div> : content;
}
export { bundleMembers };
