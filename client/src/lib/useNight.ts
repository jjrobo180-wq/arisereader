// Night mode right now (Day, Night or Automatic), kept up to date: for things outside a hub's page, like the chat
// (lib/sharedLook.ts keeps the choice).
import { useEffect, useState } from "react";
import { SHARED_LOOK_EVENT, readNight, type Hub } from "./sharedLook";

export function useNight(hub: Hub): boolean {
  const [on, setOn] = useState(() => readNight(hub));
  useEffect(() => {
    const f = () => setOn(readNight(hub));
    window.addEventListener(SHARED_LOOK_EVENT, f); window.addEventListener("storage", f);
    return () => { window.removeEventListener(SHARED_LOOK_EVENT, f); window.removeEventListener("storage", f); };
  }, [hub]);
  return on;
}
