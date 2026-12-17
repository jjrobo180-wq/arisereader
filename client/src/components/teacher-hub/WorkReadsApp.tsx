// News, Today in history, What's trending and Dictionary inside WorkHub (the owner, Dec 16, 2026: every hub gets
// them). The same pages as LifeHub's, on WorkHub's own copy: topics, town and followed words, saved reads and My words
// in workspace.reads, News alerts in WorkHub's Notifications (workspace.notify.news). shared/workReads.ts.
import { useCallback, useMemo, type Dispatch, type SetStateAction } from "react";
import { emptyFamily, type Family } from "@shared/familyHub";
import { cleanHubNotify } from "@shared/hubNotify";
import type { Workspace } from "@shared/teacherHub";
import { defaultNotify } from "@shared/todoNotify";
import { cleanWorkReads, type WorkRead } from "@shared/workReads";
import News from "@/components/family-hub/News";
import TodayInHistory from "@/components/family-hub/TodayInHistory";
import Trending from "@/components/family-hub/Trending";
import Dictionary from "@/components/family-hub/Dictionary";

const VIEWS = { news: News, history: TodayInHistory, trending: Trending, dictionary: Dictionary } as const;
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const makeId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);

/** The family-shaped copy the pages read: WorkHub's reads, and its News alerts as `notify.news`. */
export function workFamily(w: Workspace, blank: Family): Family {
  const reads = cleanWorkReads((w as any).reads);
  return { ...blank, ...reads, notify: { ...blank.notify, news: cleanHubNotify(w.notify).news } };
}

export default function WorkReadsApp({ id, workspace, setWorkspace, say }: { id: WorkRead; workspace: Workspace; setWorkspace: Dispatch<SetStateAction<Workspace>>; say: (m: string) => void }) {
  const blank = useMemo(() => { const f = emptyFamily(); return { ...f, notify: { ...defaultNotify(), ...f.notify } }; }, []);
  const family = useMemo(() => workFamily(workspace, blank), [workspace, blank]);
  const setFamily = useCallback((update: (f: Family) => Family) => setWorkspace((w) => {
    const next = update(workFamily(w, blank));
    return { ...w, reads: { news: next.news, reads: next.reads, savedWords: next.savedWords }, notify: { ...cleanHubNotify(w.notify), news: next.notify.news } } as Workspace;
  }), [setWorkspace, blank]);
  const View = VIEWS[id];
  return <div className="mx-auto w-full max-w-5xl" data-testid={`work-read-${id}`}><View family={family} setFamily={setFamily as any} today={localToday()} makeId={makeId} say={say} /></div>;
}
