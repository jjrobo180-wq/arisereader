// Arise Arcade's Action and adventure games in the hubs (Dec 25, 2026; shared/arcade/adventure.ts): Arise Reader's
// premium games, each opened full screen over the hub, played alone against the computer, with Back to the hub.
import { lazy, Suspense, useEffect } from "react";
import { createPortal } from "react-dom";
import { ADVENTURE_INFO, STANDALONE_FILE, adventureKind } from "@shared/arcade/adventure";
import { lockPageScroll } from "@/lib/scrollLock";

const AuroraRally = lazy(() => import("@/pages/AuroraRally"));
const PaintballArena = lazy(() => import("@/pages/PaintballArena"));
const SkyboundSprint = lazy(() => import("@/pages/SkyboundSprint"));
const StandaloneGame = lazy(() => import("@/pages/StandaloneGame"));

export default function AdventureGame({ gameId, onExit }: { gameId: string; onExit?: () => void }) {
  const kind = adventureKind(gameId);
  const g = ADVENTURE_INFO[gameId];
  const exit = () => onExit?.();
  useEffect(() => {
    return lockPageScroll({ fixed: true }); // the shared lock: closing in any order never leaves the page locked
  }, []);
  const file = kind ? STANDALONE_FILE[kind] : undefined;
  const game = kind === "racing" ? <AuroraRally hub onExit={exit} />
    : kind === "paintball" ? <PaintballArena hub onExit={exit} />
    : kind === "skybound" ? <SkyboundSprint hub onExit={exit} />
    : file ? <StandaloneGame file={file} title={g?.title ?? ""} onExit={exit} />
    : null;
  const body = <div className="fixed inset-0 z-[700] overflow-y-auto overflow-x-hidden bg-[#0b0a16] text-white" style={{ overscrollBehavior: "contain" }} role="dialog" aria-modal="true" aria-label={g?.title ?? "Game"} data-testid={`adventure-${gameId}`}>
    {/* The standalone games bring their own Back; the others have Back on their first screen. This one is always there. */}
    {file && <button type="button" onClick={exit} className="fixed z-10 rounded-full bg-black/45 px-4 py-2 text-sm font-bold text-white backdrop-blur" style={{ top: "max(12px, calc(var(--sat,env(safe-area-inset-top)) + 8px))", left: "max(12px, env(safe-area-inset-left))" }} data-testid="adventure-back">← Back</button>}
    <Suspense fallback={<p className="grid h-[100dvh] place-items-center text-base font-semibold text-white/70">Opening {g?.title ?? "the game"}…</p>}>{game ?? <p className="grid h-[100dvh] place-items-center">That game isn't here.</p>}</Suspense>
  </div>;
  return createPortal(body, document.body);
}
