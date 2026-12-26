// News alerts (Dec 15–16, 2026), shared by LifeHub (shared/todoReminders.ts) and WorkHub (shared/hubReminders.ts).
import { spreadTimes, type NotifyPrefs, type Weekday } from "./todoNotify";

/** A news reminder: its headline is filled in by the server before it's sent. */
export type NewsReminder = { key: string; title: string; body: string; url: string; news: { topic: string; place: string; index: number; mode: "headline" | "brief" | "follow" } };

/** News alerts, for LifeHub and WorkHub alike (Dec 15–16, 2026): headlines spread through the day ("mine" takes
 *  turns through the topics picked in News; Local only once a town is set), the morning brief, and fresh stories about
 *  each word followed. The server fills in the headlines (server/pushNotifications.ts withHeadlines). */
export function newsReminders(alerts: NotifyPrefs["news"], news: { topics: string[]; place: string; follows?: string[] }, at: {
  date: string; weekday: Weekday; sent: Record<string, unknown>; now: (hm: string) => boolean; url: string; keyPrefix?: string;
}): NewsReminder[] {
  const out: NewsReminder[] = [];
  const k = at.keyPrefix ?? "todo:";
  if (!alerts.days.includes(at.weekday)) return out;
  if (alerts.on) {
    const mine = news.topics.filter((t) => t !== "local" || !!news.place);
    spreadTimes(alerts.from, alerts.until, alerts.perDay).forEach((time, index) => {
      const key = `${k}news:${at.date}:${index}`;
      if (at.sent[key] || !at.now(time)) return;
      const topic = alerts.topic === "mine" ? (mine[index % Math.max(1, mine.length)] || "top") : alerts.topic;
      out.push({ key, title: "News", body: "", url: at.url, news: { topic, place: news.place, index, mode: "headline" } });
    });
  }
  if (alerts.brief.on) {
    const key = `${k}newsbrief:${at.date}`;
    if (!at.sent[key] && at.now(alerts.brief.time)) out.push({ key, title: "Your morning news", body: "", url: at.url, news: { topic: "top", place: news.place, index: 0, mode: "brief" } });
  }
  if (alerts.follow.on) {
    for (const word of news.follows ?? []) {
      spreadTimes(alerts.from, alerts.until, alerts.follow.perDay).forEach((time, index) => {
        const key = `${k}newsfollow:${at.date}:${word.toLowerCase()}:${index}`;
        if (at.sent[key] || !at.now(time)) return;
        out.push({ key, title: word, body: "", url: at.url, news: { topic: "search", place: word, index, mode: "follow" } });
      });
    }
  }
  return out;
}

