// The old WorkHub Essentials page (#/office?kind=…). Essentials opens inside the hub now (components/office/Essentials.tsx,
// pages/ProApps.tsx), so this only sends an old link there, to the same app.
import { useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { backToHub } from "@/lib/hubs";

// "ai" is AI Files: every file Arise Intelligence made. "home" is the Launcher (components/office/EssentialsLauncher.tsx),
// where Essentials opens unless a link names an app (the owner picked prototype 1, Dec 6, 2026).
type Pane = "sheet" | "doc" | "slides" | "design" | "ai" | "home";
const readKind = (): Pane => { const k = new URLSearchParams(window.location.hash.split("?")[1] || "").get("kind"); return k === "sheet" || k === "doc" || k === "slides" || k === "design" || k === "ai" ? k : "home"; };

export default function AriseOffice() {
  const { user } = useAuth();
  // WorkHub Essentials opens inside the hub now, with its menu beside it (the owner, Dec 6, 2026: "the old WorkHub
  // Essentials still pops up"). An old link here (#/office?kind=…) goes into the hub, to the same app.
  useEffect(() => {
    const kind = readKind();
    window.location.replace(`${backToHub(user)}?go=pro&app=${kind === "home" ? "essentials" : `essentials-${kind}`}`);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <main className="min-h-screen bg-white" aria-busy="true" />;
}
