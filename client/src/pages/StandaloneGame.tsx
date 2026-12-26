import { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/context/AuthContext";

/**
 * Shows one of the self-contained games from client/public/standalone (built
 * from client/standalone-games). The game fills the page and keeps each
 * reader's own save. Its "Back to Games" buttons post "arise-game-exit" to this
 * page, which then returns to the Games page.
 */
/** `onExit` (the hubs' Arise Arcade, shared/arcade/adventure.ts): where its "Back to Games" goes instead. */
export default function StandaloneGame({ file, title, onExit }: { file: string; title: string; onExit?: () => void }) {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data && e.data.type === "arise-game-exit") { if (onExit) onExit(); else navigate("/games"); }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [navigate, onExit]);

  // The game's own page can't see the phone's clock room (a frame has none), so its top row is told how much to leave:
  // in Todo Super App that's --sat (todo-app.css), the strip behind the clock.
  useEffect(() => {
    const tell = () => {
      const doc = frame.current?.contentDocument;
      if (!doc?.documentElement) return;
      const probe = document.createElement("div");
      probe.style.cssText = "position:fixed;top:0;left:0;width:0;height:var(--sat,env(safe-area-inset-top,0px));visibility:hidden;pointer-events:none";
      document.body.appendChild(probe);
      const h = probe.offsetHeight;
      probe.remove();
      doc.documentElement.style.setProperty("--host-sat", `${h}px`);
    };
    const el = frame.current;
    el?.addEventListener("load", tell);
    window.addEventListener("resize", tell);
    tell();
    return () => { el?.removeEventListener("load", tell); window.removeEventListener("resize", tell); };
  }, [file]);

  const src = `/standalone/${file}.html?host=arise&u=${encodeURIComponent(String(user?.id ?? ""))}`;
  return (
    <main className="club-world-root relative h-[100dvh] overflow-hidden bg-[#0b0a16]" aria-label={title}>
      <iframe
        ref={frame}
        src={src}
        title={title}
        allow="fullscreen; autoplay"
        // the game reads the keyboard, so it needs the focus as soon as it loads
        onLoad={() => frame.current?.contentWindow?.focus()}
        className="absolute inset-0 block h-full w-full border-0"
        data-testid={`frame-${file}`}
      />
    </main>
  );
}
