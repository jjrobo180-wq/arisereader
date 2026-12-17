// The Ari page (client/src/components/LifeAssistant.tsx, Dec 16, 2026): the welcome line and the saved chats list,
// grouped Today / This week / Earlier like the prototype the owner picked ("4 with the sidebar of 2").

/** "Good morning" before noon, "Good afternoon" until 5 pm, then "Good evening". */
export function greeting(now: Date): string {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** The line under the welcome: how many to-dos are still open for today. */
export function todayLine(tasks: { done?: boolean; archived?: boolean; due?: string | null }[], today: string): string {
  const left = tasks.filter((t) => !t.done && !t.archived && t.due === today).length;
  if (!left) return "Nothing left on your list today.";
  return `You have ${left} to-do${left === 1 ? "" : "s"} left today.`;
}

export type ChatGroup<T> = { label: "Today" | "This week" | "Earlier"; chats: T[] };

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Saved chats (newest first) in the three groups the list shows; empty groups are left out. A search keeps the chats
 *  whose title has every word typed. */
export function groupChats<T extends { title: string; at: string }>(chats: T[], now: Date, search = ""): ChatGroup<T>[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const keep = chats.filter((c) => words.every((w) => c.title.toLowerCase().includes(w)));
  const sorted = [...keep].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const today = dayKey(now);
  const weekAgo = now.getTime() - 7 * 86_400_000;
  const groups: ChatGroup<T>[] = [{ label: "Today", chats: [] }, { label: "This week", chats: [] }, { label: "Earlier", chats: [] }];
  for (const c of sorted) {
    const at = new Date(c.at);
    if (Number.isNaN(at.getTime())) { groups[2].chats.push(c); continue; }
    if (dayKey(at) === today) groups[0].chats.push(c);
    else if (at.getTime() >= weekAgo) groups[1].chats.push(c);
    else groups[2].chats.push(c);
  }
  return groups.filter((g) => g.chats.length);
}

/** The line under the ask box: questions left from the plan (Unlimited: this month; Free: tries in all). */
export function usageLine(plan: { unlimited: boolean; ai: { left: number } } | null, perMonth: number, freeTries: number): string {
  const safe = "Ari asks before removing anything";
  if (!plan) return safe;
  const left = Math.max(0, plan.ai.left);
  return plan.unlimited ? `${left} of ${perMonth} questions left this month · ${safe}` : `${left} of ${freeTries} free tries left · ${safe}`;
}
