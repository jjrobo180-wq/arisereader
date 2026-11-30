// The Daily Check-in plugin's page (LifeHub, FamilyHub, WorkHub): the 60-second check-in card on its own. It's a plugin
// people add from the Plugin Gallery (off for every account until they do, Nov 30, 2026); once added, the same card
// also shows at the top of Today in Tasks.
import { WithDaily } from "./WithDaily";
import { RiseCard } from "./Rise";
import type { DailyInput } from "./useDailyCheckins";

export default function DailyCheckinPage({ input }: { input: DailyInput }) {
  return <div className="mx-auto max-w-2xl" data-testid="daily-checkin-page">
    <WithDaily input={input}>{(d) => (d ? <RiseCard d={d} /> : null)}</WithDaily>
  </div>;
}
