// Personal Training inside Todo Super App: the trainer's clients, inbox, schedule, library and business, signed in with
// the To Do account, in To Do's look. The row of pages shows what's waiting (new requests, unread messages).
import { useMemo } from "react";
import { superAppOf } from "@shared/superApps";
import TrainerApp, { type TrainerEmbed } from "@/pages/trainer/TrainerApp";
import { PageStrip, SuperHead } from "./SuperShell";
import { InDuoCtx } from "@/pages/fit/fitUi";

export default function CookedPtInDuo({ say, night, start }: { say: (m: string) => void; night: boolean; start?: string | null }) {
  const app = superAppOf("cookedpt")!;
  const embed = useMemo<TrainerEmbed>(() => ({
    night, say, start,
    // Its notifications are the bell on Clients and Schedule, as in the app.
    top: ({ tabs, tab, go }) => <>
      <SuperHead app={app} tabs={<PageStrip app={app} pages={tabs.map((t) => t.id)} current={tab} onPick={go} badges={Object.fromEntries(tabs.map((t) => [t.id, t.badge]))} />} />
    </>,
  }), [night, say, start]); // eslint-disable-line react-hooks/exhaustive-deps
  return <InDuoCtx.Provider value><div className="super-cookedpt" data-testid="super-app-cookedpt"><TrainerApp embed={embed} /></div></InDuoCtx.Provider>;
}
