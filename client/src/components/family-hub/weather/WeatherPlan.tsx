// Weather (a Plugin Store add-on). Two styles the person flips between in the head (common.tsx): Simple, here, in the
// Quiet look: the forecast in one sentence, the best day outside and what to bring today, the next hours, today's
// details and the week as plain rows (on a computer, 760px or wider, the week sits in a column to the right); and
// Poster (WeatherPoster.tsx). The words come from shared/weatherPlan.ts.
import { Shirt, Snowflake, Sparkles, Umbrella } from "lucide-react";
import { bestDay, bring, dayName, hourName, sayForecast, weatherDetails, type BringKind } from "@shared/weatherPlan";
import type { SectionProps } from "../ui";
import type { WeatherPrefs } from "@shared/familyHub";
import { QpCard, QpRow, QpSection } from "../../quiet-plugin/QuietKit";
import { WeatherShell, WxIcon, type WeatherView } from "./common";
import WeatherPoster from "./WeatherPoster";
import { WeatherRadar } from "./WeatherRadar";

const GEAR: Record<BringKind, typeof Umbrella> = { umbrella: Umbrella, snow: Snowflake, coat: Shirt, jacket: Shirt, none: Sparkles };

/** WorkHub: the town and °F/°C live in the workspace (shared/teacherHub.ts weather), shaped like LifeHub's. */
export function workWeatherProps(prefs: WeatherPrefs | undefined, setPrefs: (p: WeatherPrefs) => void, say: (m: string) => void, today: string): SectionProps {
  const now = prefs ?? { place: "", unit: "F" as const };
  return {
    family: { weather: now } as unknown as SectionProps["family"], today, say, makeId: () => Math.random().toString(36).slice(2, 10),
    setFamily: ((fn: (f: { weather: WeatherPrefs }) => { weather: WeatherPrefs }) => setPrefs(fn({ weather: now }).weather)) as unknown as SectionProps["setFamily"],
  };
}

function SimpleWeather({ v }: { v: WeatherView }) {
  const { w } = v;
  const best = bestDay(w), gear = bring(w), Gear = GEAR[gear.kind];
  return <div className="qw-plan" data-testid="weather-simple"><div className="qw-plan-inner">
    <div className="qw-plan-main">
      <div className="qp-section"><p className="qw-say">{sayForecast(w)}</p></div>
      <div className="qp-section qp-grid is-2">
        {best && <QpCard raised><div className="qw-tip"><span className="qw-tip-icon"><WxIcon code={best.d.code} className="" /></span>
          <div><span className="qp-stat-label">Best day outside</span><span className="qp-strong">{dayName(best.d.date, best.i)} · {best.d.high}°, {best.d.rain}% rain</span></div></div></QpCard>}
        <QpCard raised><div className="qw-tip"><span className="qw-tip-icon"><Gear size={18} strokeWidth={1.6} /></span>
          <div><span className="qp-stat-label">Bring today</span><span className="qp-strong">{gear.text}</span></div></div></QpCard>
      </div>
      {!!w.hours?.length && <QpSection title="Next hours">
        <ul className="qw-hours" data-testid="weather-hours">{w.hours.slice(0, 12).map((h, i) => { const hour = Number(h.time.slice(11, 13));
          return <li key={h.time} className="qw-hour"><span className="qw-hour-name">{i === 0 ? "Now" : hourName(h.time)}</span>
            <WxIcon code={h.code} night={hour < 6 || hour >= 18} /><span className="qw-hour-temp">{h.temp}°</span><span className="qw-hour-rain">{h.rain >= 20 ? `${h.rain}%` : ""}</span></li>; })}</ul>
      </QpSection>}
      <WeatherRadar w={w} variant="simple" />
      <QpSection title="Today">
        <div className="qw-details">{weatherDetails(w).map((x) => <QpCard key={x.id} raised><span className="qp-stat-label">{x.label}</span><span className="qw-detail-value">{x.value}</span>{x.note && <span className="qw-detail-note">{x.note}</span>}</QpCard>)}</div>
      </QpSection>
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
}

export default function WeatherPlan(props: SectionProps) {
  return <WeatherShell {...props} testId="weather-plan">{(v) => v.style === "poster" ? <WeatherPoster v={v} /> : <SimpleWeather v={v} />}</WeatherShell>;
}
