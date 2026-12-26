// The hubs' game covers. Dec 20, 2026: the owner asked for covers that "show the games, nothing too ai", saw five
// styles and picked the Poster, with "made by arise" in small letters: the game's name big and bold on its color, and
// the game itself (its board, cards, dice or a real question) sliding in from the corner, mid-play. The drawing is
// shared/arcade/covers.ts, plain SVG: sharp at any size and weighing nothing.
import { useMemo } from "react";
import { HUB_GAME_INFO as GAME_INFO } from "@shared/arcade/hubArcade";
import { coverScene, posterSvg } from "@shared/arcade/covers";

export const hasHubCover = (gameId: string) => !!coverScene(gameId);

/** A game's cover. `mini`: just the game on its color, for tiny spots where words can't be read. In a space that
 *  isn't 4:3 (a 16:9 banner) the whole poster shows at the top left, and the game carries on into the extra room. */
export default function HubCover({ gameId, className, mini }: { gameId: string; className?: string; mini?: boolean }) {
  const g = GAME_INFO[gameId];
  const markup = useMemo(() => posterSvg(gameId, { mini }), [gameId, mini]);
  return <svg viewBox="0 0 400 300" preserveAspectRatio={mini ? "xMidYMid slice" : "xMinYMin meet"} overflow="hidden" className={className} role="img"
    aria-label={g ? `${g.title} cover` : "Game cover"} style={{ display: "block", width: "100%", height: "100%", background: g?.color ?? "#5b4bd6" }}
    dangerouslySetInnerHTML={{ __html: markup }} />;
}
