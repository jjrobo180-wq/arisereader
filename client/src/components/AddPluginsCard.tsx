// The "Add plugins" card on Home (shared/addPluginsCard.ts says when it shows). Same card in LifeHub, FamilyHub and WorkHub.
import { useState } from "react";
import { Puzzle, X } from "lucide-react";
import { ADD_PLUGINS_LINE, ADD_PLUGINS_PICKS, showAddPlugins, type AddPluginsHub, type AddPluginsState } from "@shared/addPluginsCard";
import { PLUGINS } from "@shared/pluginStore";
import { ICONS } from "@/components/plugin-store/PluginStore";
import { KIT_ICONS } from "@/components/plugin-kit/kitIcons";
import { haptic } from "@/lib/haptics";
import { readAddPlugins, todayStr, writeAddPlugins } from "@/lib/addPlugins";

export default function AddPluginsCard({ userId, hub, onStore, className = "" }: {
  userId: number | string | null | undefined; hub: AddPluginsHub;
  /** Opens the Plugin Store; with an id, at that plugin's page. */
  onStore: (pluginId?: string) => void; className?: string;
}) {
  const [, redraw] = useState(0);
  if (userId == null) return null;
  const state = readAddPlugins(userId);
  if (!showAddPlugins(state, todayStr())) return null;
  const hide = () => { haptic("light"); writeAddPlugins(userId, { ...(state as AddPluginsState), hidden: true }); redraw((n) => n + 1); };
  const picks = ADD_PLUGINS_PICKS[hub].map((pick) => ({ ...pick, plugin: PLUGINS.find((p) => p.id === pick.id) })).filter((p) => !!p.plugin);
  return <section className={`apc ${className}`} aria-label="Add plugins" data-testid="add-plugins-card">
    <div className="apc-head">
      <span className="apc-mark" aria-hidden><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#5b45d6" strokeWidth="2" strokeLinecap="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><path d="M16.75 13.5v6.5M13.5 16.75h6.5" /></svg></span>
      <div className="apc-words"><h2 className="apc-title">Add plugins</h2><p className="apc-line">{ADD_PLUGINS_LINE[hub]}</p></div>
      <button type="button" className="apc-x" onClick={hide} aria-label="Hide this card" data-testid="add-plugins-hide"><X size={15} strokeWidth={2.4} aria-hidden /></button>
    </div>
    <div className="apc-picks">
      {picks.map(({ id, label, plugin }) => { const Icon = ICONS[plugin!.icon] ?? KIT_ICONS[plugin!.icon] ?? Puzzle;
        return <button key={id} type="button" className="apc-pick" onClick={() => { haptic("selection"); onStore(id); }} data-testid={`add-plugins-${id}`}>
          <span className="apc-pick-icon" style={{ background: plugin!.color }} aria-hidden><Icon size={20} color="#ffffff" strokeWidth={2} /></span>{label}</button>; })}
    </div>
    <button type="button" className="apc-open" onClick={() => { haptic("selection"); onStore(); }} data-testid="add-plugins-open">Open the Plugin Store</button>
  </section>;
}
