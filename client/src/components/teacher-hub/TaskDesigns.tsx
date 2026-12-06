// The Tasks designs (shared/taskDesigns.ts), the only ways Tasks looks, picked in Customize. Each lives in TaskDesignsA,
// B or C and gets the same props (TaskDesignParts.tsx), so every hub shows them the same way.
import { useEffect, type CSSProperties } from "react";
import { TASK_DESIGN_INFO, designTheme, type TaskDesign } from "@shared/taskDesigns";
import { useNight } from "@/lib/useNight";
import { TOKENS, tok, type DesignProps } from "./TaskDesignParts";
import { FinderLists, LilacBoard, NightAgenda, QuietList, Ring } from "./TaskDesignsA";
import { Caseload, IpadWeek, Matrix, QuietDay, QuietTable } from "./TaskDesignsB";
import { Compact, Focus, Notes, Split } from "./TaskDesignsC";
import "./taskDesigns.css";

export type { DesignProps } from "./TaskDesignParts";

const VIEW: Record<TaskDesign, (x: { p: DesignProps }) => JSX.Element> = {
  quietList: QuietList, ring: Ring, finderLists: FinderLists, lilacBoard: LilacBoard, nightAgenda: NightAgenda,
  quietDay: QuietDay, matrix: Matrix, table: QuietTable, week: IpadWeek, caseload: Caseload,
  split: Split, focus: Focus, compact: Compact, cards: Notes,
};

/** The design's surface for what sits around it: on a phone the whole page takes its background (taskDesigns.css),
 *  so the design fills the screen edge to edge and the sections under it carry on with no seam. */
export function useDesignPage(design: TaskDesign | null, night = false) {
  useEffect(() => {
    if (!design) return;
    const theme = designTheme(design, night);
    const k = tok(theme, night);
    const html = document.documentElement;
    html.setAttribute("data-td-page", theme);
    if (k.dark) html.setAttribute("data-td-dark", ""); else html.removeAttribute("data-td-dark");
    // Night mode: every design on its night colors (taskDesigns.css, the owner, Dec 5, 2026).
    if (night) html.setAttribute("data-td-night", ""); else html.removeAttribute("data-td-night");
    html.style.setProperty("--td-page", k.bg);
    html.style.setProperty("--td-muted", k.muted);
    html.style.setProperty("--td-accent", k.accent);
    return () => { html.removeAttribute("data-td-page"); html.removeAttribute("data-td-dark"); html.removeAttribute("data-td-night"); html.style.removeProperty("--td-page"); html.style.removeProperty("--td-muted"); html.style.removeProperty("--td-accent"); };
  }, [design, night]);
}

export function TaskDesignView({ p: given }: { p: Omit<DesignProps, "night"> }) {
  const night = useNight(given.hubKey === "work" ? "work" : "life");
  const p: DesignProps = { ...given, night };
  const View = VIEW[p.design];
  const theme = designTheme(p.design, night);
  const k = tok(theme, night);
  useDesignPage(p.design, night);
  // By day a design keeps its own colors (index.css: light islands); in night mode it is on its night colors
  // (NIGHT_TOKENS), so it counts as a night design here.
  return <div data-task-design={p.design} data-td-theme={night ? "night" : theme} data-light-island={night || theme === "night" ? undefined : ""}
    style={{ "--td-line": k.line, "--td-bg": k.bg, "--td-ink": k.ink } as CSSProperties}><View p={p} /></div>;
}

/** What shows under a design (the daily check-ins, the hub's extras): on the design's surface, at its size. */
export function DesignTail({ design, children }: { design: TaskDesign; children: React.ReactNode }) {
  const night = useNight("life");
  const theme = night ? "night" : TASK_DESIGN_INFO[design].theme;
  return <div className="task-design-tail" data-td-theme={theme} style={{ fontFamily: TOKENS[theme].font }}>{children}</div>;
}
