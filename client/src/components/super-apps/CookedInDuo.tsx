// Arise Health & Fitness inside Todo Super App (the Arise app's screens and data, signed in with the To Do account),
// in To Do's look, under To Do's heading and tab bar. Its tabs are Today and every part with a screen of its
// own; Edit (FitTabsEditor.tsx) turns tabs and Today's tools on and off and puts them in order.
import { useMemo } from "react";
import { superAppOf } from "@shared/superApps";
import { FIT_PLUGIN_BY_ID, fitPluginGroup } from "@shared/fitGroups";
import type { FitEmbed } from "@/pages/fit/FitApp";
import { FitInDuo } from "@/pages/fit/FitApp";
import { PageStrip, SuperHead } from "./SuperShell";
import { FitTitleCtx, InDuoCtx } from "@/pages/fit/fitUi";

export default function CookedInDuo({ say, night, start, coach }: { say: (m: string) => void; night: boolean; start?: string | null; coach?: string | null }) {
  const app = superAppOf("cooked")!;
  const embed = useMemo<FitEmbed>(() => ({
    night, start, coach,
    top: ({ tabs, tab, go, openSettings, editTabs, groupWaiting }) => {
      // Arise's own names for its pages, with the shorter To Do labels where they exist.
      const known = { ...app, pages: tabs.map((t) => ({ id: t.id, label: t.label, icon: app.pages.find((p) => p.id === t.id)?.icon ?? "Circle" })) };
      return <>
        <SuperHead app={app} onSettings={openSettings} settingsLabel="Health & Fitness settings" tabs={<PageStrip app={known} pages={tabs.map((t) => t.id)} current={tab} onPick={go} onEdit={editTabs} dots={Object.fromEntries(tabs.map((t) => [t.id, groupWaiting(t.id)]))} />} />
      </>;
    },
  }), [night, start, coach]); // eslint-disable-line react-hooks/exhaustive-deps
  return <InDuoCtx.Provider value><div className="super-cooked" data-testid="super-app-cooked"><FitInDuo say={say} embed={embed} /></div></InDuoCtx.Provider>;
}

// The trackers that draw their own page, title and all, in the iOS kit (pages/fit/*Ios.tsx): no hub heading over them.
// Mobility & Stretching was missing, so it said its name twice (the owner, Jan 2, 2027).
export const OWN_TITLE = new Set(["life-fit-food", "life-fit-yoga", "life-fit-period", "life-fit-breathe", "life-fit-hiit", "life-fit-running", "life-fit-mobility"]);
/** One Health & Fitness tracker as its own app in To Do's menu (Water, Sleep, Food Diary…, shared/fitGroups.ts
 *  FIT_PLUGINS): its own name at the top and only its own screens. The data is Health & Fitness's. */
export function FitTrackerInDuo({ id, say, night }: { id: string; say: (m: string) => void; night: boolean }) {
  const base = superAppOf("cooked")!;
  const t = FIT_PLUGIN_BY_ID.get(id);
  const embed = useMemo<FitEmbed | null>(() => (t ? {
    night, only: fitPluginGroup(t),
    // Food Diary draws its own title in its picked layout (pages/fit/FoodDiaryIos.tsx).
    top: OWN_TITLE.has(t.id) ? () => null : ({ openSettings }) => <SuperHead app={{ ...base, id: `fit-${t.id.slice(9)}` as any, name: t.name, tagline: t.tagline, color: t.color }} onSettings={openSettings} settingsLabel={`${t.name} settings`} />,
  } : null), [night, id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t || !embed) return null;
  return <InDuoCtx.Provider value><FitTitleCtx.Provider value={t.name}><div className="super-cooked" data-testid={`fit-tracker-${t.id}`}><FitInDuo say={say} embed={embed} /></div></FitTitleCtx.Provider></InDuoCtx.Provider>;
}
