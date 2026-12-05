// The 15 Tasks designs (shared/taskDesigns.ts), picked in Customize beside the looks. Each lives in TaskDesignsA,
// B or C and gets the same props (TaskDesignParts.tsx), so every hub shows them the same way.
import { useEffect, type CSSProperties } from "react";
import { TASK_DESIGN_INFO, designTheme, type TaskDesign } from "@shared/taskDesigns";
import { useNight } from "@/lib/useNight";
import { TOKENS, type DesignProps } from "./TaskDesignParts";
import { FinderLists, LilacBoard, NightAgenda, QuietList, Ring } from "./TaskDesignsA";
import { Caseload, IpadWeek, Matrix, QuietDay, QuietTable } from "./TaskDesignsB";
import { Bells, Compact, Focus, Notes, Split } from "./TaskDesignsC";
import "./taskDesigns.css";

export type { DesignProps } from "./TaskDesignParts";

const VIEW: Record<TaskDesign, (x: { p: DesignProps }) => JSX.Element> = {
  quietList: QuietList, ring: Ring, finderLists: FinderLists, lilacBoard: LilacBoard, nightAgenda: NightAgenda,
  quietDay: QuietDay, matrix: Matrix, table: QuietTable, week: IpadWeek, caseload: Caseload,
  split: Split, focus: Focus, bells: Bells, compact: Compact, cards: Notes,
};

/** The design's surface for what sits around it: on a phone the whole page takes its background (taskDesigns.css),
 *  so the design fills the screen edge to edge and the sections under it carry on with no seam. */
export function useDesignPage(design: TaskDesign | null, night = false) {
  useEffect(() => {
    if (!design) return;
    const theme = designTheme(design, night);
    const k = TOKENS[theme];
    const html = document.documentElement;
    html.setAttribute("data-td-page", theme);
    if (k.dark) html.setAttribute("data-td-dark", ""); else html.removeAttribute("data-td-dark");
    html.style.setProperty("--td-page", k.bg);
    html.style.setProperty("--td-muted", k.muted);
    html.style.setProperty("--td-accent", k.accent);
    return () => { html.removeAttribute("data-td-page"); html.removeAttribute("data-td-dark"); html.style.removeProperty("--td-page"); html.style.removeProperty("--td-muted"); html.style.removeProperty("--td-accent"); };
  }, [design, night]);
}

export function TaskDesignView({ p: given }: { p: Omit<DesignProps, "night"> }) {
  const night = useNight(given.hubKey === "work" ? "work" : "life");
  const p: DesignProps = { ...given, night };
  const View = VIEW[p.design];
  const theme = designTheme(p.design, night);
  const k = TOKENS[theme];
  useDesignPage(p.design, night);
  // A light design keeps its own colors when the hub is in night mode (index.css: light islands).
  return <div data-task-design={p.design} data-td-theme={theme} data-light-island={theme === "night" ? undefined : ""}
    style={{ "--td-line": k.line, "--td-bg": k.bg, "--td-ink": k.ink } as CSSProperties}><View p={p} /></div>;
}

/** What shows under a design (the daily check-ins, the hub's extras): on the design's surface, at its size. */
export function DesignTail({ design, children }: { design: TaskDesign; children: React.ReactNode }) {
  const theme = TASK_DESIGN_INFO[design].theme;
  return <div className="task-design-tail" data-td-theme={theme} style={{ fontFamily: TOKENS[theme].font }}>{children}</div>;
}
