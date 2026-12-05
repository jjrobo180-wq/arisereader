// The 15 Tasks designs (shared/taskDesigns.ts), picked in Customize beside the looks. Each lives in TaskDesignsA,
// B or C and gets the same props (TaskDesignParts.tsx), so every hub shows them the same way.
import { TASK_DESIGN_INFO, type TaskDesign } from "@shared/taskDesigns";
import type { DesignProps } from "./TaskDesignParts";
import { FinderLists, LilacBoard, NightAgenda, QuietList, Ring } from "./TaskDesignsA";
import { Caseload, IpadWeek, Matrix, QuietDay, QuietTable } from "./TaskDesignsB";
import { Bells, Compact, Focus, Notes, Split } from "./TaskDesignsC";

export type { DesignProps } from "./TaskDesignParts";

const VIEW: Record<TaskDesign, (x: { p: DesignProps }) => JSX.Element> = {
  quietList: QuietList, ring: Ring, finderLists: FinderLists, lilacBoard: LilacBoard, nightAgenda: NightAgenda,
  quietDay: QuietDay, matrix: Matrix, table: QuietTable, week: IpadWeek, caseload: Caseload,
  split: Split, focus: Focus, bells: Bells, compact: Compact, cards: Notes,
};

export function TaskDesignView({ p }: { p: DesignProps }) {
  const View = VIEW[p.design];
  // A light design keeps its own colors when the hub is in night mode (index.css: light islands).
  return <div data-task-design={p.design} data-light-island={TASK_DESIGN_INFO[p.design].theme === "night" ? undefined : ""}><View p={p} /></div>;
}
