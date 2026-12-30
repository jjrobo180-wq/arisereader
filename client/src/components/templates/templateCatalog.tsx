// The gallery's templates (shared/hubTemplates.ts), from the server (server/hubTemplates.ts) so new ones arrive
// without an app update. The last list is kept on the phone for offline use; the starters are there before that.
import { useEffect, useState } from "react";
import {
  BookOpen, CalendarDays, CheckCircle2, ClipboardList, Coffee, Dumbbell, GraduationCap, Heart, Home, Columns3, LayoutGrid, ListChecks, Map as MapIcon, Music, Package,
  PiggyBank, Plane, Receipt, ShoppingCart, Sparkles, Star, Table, Target, Trophy, Users, UtensilsCrossed, Wallet, Briefcase, Car, Gift, Baby, Leaf, Lightbulb, TrendingUp, TrendingDown, type LucideIcon,
} from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { cleanTemplateDefs, type HubTemplateDef } from "@shared/hubTemplates";
import { STARTER_TEMPLATES } from "@shared/hubTemplatesStarter";

/** The icons a template can name. A name the app doesn't know shows a table. */
export const TEMPLATE_ICONS: Record<string, LucideIcon> = {
  BookOpen, CalendarDays, CheckCircle2, ClipboardList, Coffee, Dumbbell, GraduationCap, Heart, Home, Columns3, LayoutGrid, ListChecks, Map: MapIcon, Music, Package,
  PiggyBank, Plane, Receipt, ShoppingCart, Sparkles, Star, Table, Target, Trophy, Users, UtensilsCrossed, Wallet, Briefcase, Car, Gift, Baby, Leaf, Lightbulb, TrendingUp, TrendingDown,
};
export const templateIcon = (name: string): LucideIcon => TEMPLATE_ICONS[name] ?? Table;
export const TemplateIcon = ({ name, className = "h-5 w-5" }: { name: string; className?: string }) => { const I = TEMPLATE_ICONS[name] ?? Table; return <I className={className} aria-hidden />; };

const CACHE = "arise-templates-catalog";
const cached = (): HubTemplateDef[] => { try { const v = cleanTemplateDefs(JSON.parse(localStorage.getItem(CACHE) || "null")); return v.length ? v : STARTER_TEMPLATES; } catch { return STARTER_TEMPLATES; } };
let memo: HubTemplateDef[] | null = null;

export function useTemplateCatalog(): HubTemplateDef[] {
  const [list, setList] = useState<HubTemplateDef[]>(() => memo ?? cached());
  useEffect(() => {
    let gone = false;
    fetch(`${API_BASE}/api/templates`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const v = cleanTemplateDefs(d?.templates);
        if (!v.length || gone) return;
        memo = v;
        setList(v);
        try { localStorage.setItem(CACHE, JSON.stringify(v)); } catch { /* not kept */ }
      })
      .catch(() => { /* the last list, or the starters */ });
    return () => { gone = true; };
  }, []);
  return list;
}

/** The order templates show in a hub: the ones made for it first, then the rest, each by name. */
export const forHub = (list: HubTemplateDef[], hub: "life" | "family" | "work") =>
  [...list].sort((a, b) => Number(b.hubs.includes(hub)) - Number(a.hubs.includes(hub)) || a.name.localeCompare(b.name));
