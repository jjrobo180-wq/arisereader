// Weather (a Plugin Store add-on), in the Quiet look: the forecast said in one sentence, then the two things a to-do
// app cares about, the best day to be outside this week and what to bring today, and the week as plain rows. On a
// computer (the page 760px or wider) the week sits in a column to the right. The words come from shared/weatherPlan.ts.
import { Shirt, Snowflake, Sparkles, Umbrella } from "lucide-react";
import { bestDay, bring, dayName, sayForecast, type BringKind } from "@shared/weatherPlan";
import type { SectionProps } from "../ui";
import type { WeatherPrefs } from "@shared/familyHub";
import { QpCard, QpRow, QpSection } from "../../quiet-plugin/QuietKit";
import { WeatherShell, WxIcon } from "./common";

const GEAR: Record<BringKind, typeof Umbrella> = { umbrella: Umbrella, snow: Snowflake, coat: Shirt, jacket: Shirt, none: Sparkles };

/** WorkHub: the town and °F/°C live in the workspace (shared/teacherHub.ts weather), shaped like LifeHub's. */
export function workWeatherProps(prefs: WeatherPrefs | undefined, setPrefs: (p: WeatherPrefs) => void, say: (m: string) => void, today: string): SectionProps {
  const now = prefs ?? { place: "", unit: "F" as const };
  return {
    family: { weather: now } as unknown as SectionProps["family"], today, say, makeId: () => Math.random().toString(36).slice(2, 10),
    setFamily: ((fn: (f: { weather: WeatherPrefs }) => { weather: WeatherPrefs }) => setPrefs(fn({ weather: now }).weather)) as unknown as SectionProps["setFamily"],
  };
}

export default function WeatherPlan(props: SectionProps) {
  return <WeatherShell {...props} testId="weather-plan">{(w) => {
    const best = bestDay(w), gear = bring(w), Gear = GEAR[gear.kind];
    return <div className="qw-plan"><div className="qw-plan-inner">
      <div className="qw-plan-main">
        <div className="qp-section"><p className="qw-say">{sayForecast(w)}</p></div>
        <div className="qp-section qp-grid is-2">
          {best && <QpCard raised><div className="qw-tip"><span className="qw-tip-icon"><WxIcon code={best.d.code} className="" /></span>
            <div><span className="qp-stat-label">Best day outside</span><span className="qp-strong">{dayName(best.d.date, best.i)} · {best.d.high}°, {best.d.rain}% rain</span></div></div></QpCard>}
          <QpCard raised><div className="qw-tip"><span className="qw-tip-icon"><Gear size={18} strokeWidth={1.6} /></span>
            <div><span className="qp-stat-label">Bring today</span><span className="qp-strong">{gear.text}</span></div></div></QpCard>
        </div>
      </div>
      <div className="qw-plan-week">
        <QpSection title="The week">
          <QpCard tight>{w.days.map((d, i) =>
            <QpRow key={d.date} start={<WxIcon code={d.code} />} title={dayName(d.date, i)}
              end={<>{d.rain >= 30 && <span className="qw-rain">{d.rain}% · </span>}<span className="qw-hi">{d.high}°</span><span className="qw-lo">{d.low}°</span></>} />)}
          </QpCard>
        </QpSection>
      </div>
    </div></div>;
  }}</WeatherShell>;
}
