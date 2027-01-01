// The Tasks design (shared/taskDesigns.ts): Simple list, the only way Tasks looks since the owner's pick on Dec 13, 2026.
// It gets the same props in every hub (TaskDesignParts.tsx), so every hub shows it the same way.
import { useEffect, useRef, type CSSProperties } from "react";
import { useMarqueeHere } from "@/lib/useMarqueeHere";
import { useTileHere } from "@/lib/useTileHere";
import { TASK_DESIGN_INFO, designTheme, type TaskDesign } from "@shared/taskDesigns";
import { useNight } from "@/lib/useNight";
import { TOKENS, tileTok, tok, type DesignProps } from "./TaskDesignParts";
import { QuietList } from "./TaskDesignsA";
import { MarqueeList } from "./TaskDesignMarquee";
import { MARQUEE_TASK_TOKENS } from "@shared/marquee";
import "./taskDesignMarquee.css";
import "./taskDesigns.css";

export type { DesignProps } from "./TaskDesignParts";

const VIEW: Record<TaskDesign, (x: { p: DesignProps }) => JSX.Element> = { quietList: QuietList };

/** The design's surface for what sits around it: on a phone the whole page takes its background (taskDesigns.css),
 *  so the design fills the screen edge to edge and the sections under it carry on with no seam. */
export function useDesignPage(design: TaskDesign | null, night = false, pageBg?: string) {
  useEffect(() => {
    if (!design) return;
    const theme = designTheme(design, night);
    const k = tok(theme, night);
    const html = document.documentElement;
    html.setAttribute("data-td-page", theme);
    if (k.dark) html.setAttribute("data-td-dark", ""); else html.removeAttribute("data-td-dark");
    // Night mode: every design on its night colors (taskDesigns.css, the owner, Dec 5, 2026).
    if (night) html.setAttribute("data-td-night", ""); else html.removeAttribute("data-td-night");
    html.style.setProperty("--td-page", pageBg ?? k.bg);
    html.style.setProperty("--td-muted", k.muted);
    html.style.setProperty("--td-accent", k.accent);
    return () => { html.removeAttribute("data-td-page"); html.removeAttribute("data-td-dark"); html.removeAttribute("data-td-night"); html.style.removeProperty("--td-page"); html.style.removeProperty("--td-muted"); html.style.removeProperty("--td-accent"); };
  }, [design, night, pageBg]);
}

export function TaskDesignView({ p: given }: { p: Omit<DesignProps, "night"> }) {
  const box = useRef<HTMLDivElement>(null);
  // The Tile theme: Tasks on Tile's own colors, its white page by day and its black one at night (Jan 1, 2027: Tile
  // follows the app's day/night switch), never a white island on its black page.
  const tile = useTileHere(box);
  const night = useNight(given.hubKey === "work" ? "work" : "life");
  const p: DesignProps = { ...given, night, tile };
  // Marquee draws Tasks its own way (TaskDesignMarquee.tsx), on its black or white page.
  const marquee = useMarqueeHere(box);
  const View = marquee ? MarqueeList : VIEW[p.design];
  const theme = designTheme(p.design, night);
  const k = tile ? tileTok(night) : tok(theme, night);
  useDesignPage(p.design, night, marquee ? MARQUEE_TASK_TOKENS[night ? "night" : "day"].bg : tile ? tileTok(night).bg : undefined);
  // By day a design keeps its own colors (index.css: light islands); in night mode it is on its night colors
  // (NIGHT_TOKENS), so it counts as a night design here.
  return <div ref={box} data-task-design={marquee ? "marquee" : p.design} data-td-theme={night ? "night" : theme} data-td-tile={tile ? "" : undefined} data-light-island={night || theme === "night" ? undefined : ""}
    style={{ "--td-line": k.line, "--td-bg": k.bg, "--td-ink": k.ink } as CSSProperties}><View p={p} /></div>;
}

/** What shows under a design (the daily check-ins, the hub's extras): on the design's surface, at its size. */
export function DesignTail({ design, children }: { design: TaskDesign; children: React.ReactNode }) {
  const night = useNight("life");
  const theme = night ? "night" : TASK_DESIGN_INFO[design].theme;
  return <div className="task-design-tail" data-td-theme={theme} style={{ fontFamily: TOKENS[theme].font }}>{children}</div>;
}
