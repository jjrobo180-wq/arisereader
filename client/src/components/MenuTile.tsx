// A plugin's icon in any hub menu (the computer's side menu, the phone menu and its editor): a colored tile with a
// white symbol, the same in every hub, on every account and device (the owner, Dec 2, 2026). The color comes from the
// one rule the app drawer and Plugin Store use (shared/appTileColor.ts), so a plugin is the same color everywhere.
// Arise Quizzes and Messenger keep their own symbols (AppMarks.tsx).
import { Children, isValidElement, useSyncExternalStore, type ReactNode } from "react";
import { ClipboardCheck, MessagesSquare } from "lucide-react";
import { tileColor } from "@shared/appTileColor";
import { isNewKey, subscribeNew } from "@/lib/newPlugins";

const SIZE = { sm: "h-6 w-6 rounded-md [&_svg]:h-3.5 [&_svg]:w-3.5", md: "h-7 w-7 rounded-lg [&_svg]:h-4 [&_svg]:w-4", lg: "h-9 w-9 rounded-xl [&_svg]:h-5 [&_svg]:w-5", xl: "h-12 w-12 rounded-2xl [&_svg]:h-6 [&_svg]:w-6" } as const;
const MARKS: Record<string, { icon: ReactNode; color: string }> = {
  quizzes: { icon: <ClipboardCheck strokeWidth={2.3} />, color: "#7c3aed" },
  teamchat: { icon: <MessagesSquare strokeWidth={2.3} />, color: "#4f46e5" },
};

/** The menu id without where it came from: "group:arise", "nested:notes", "x:office:work-docs" → the plugin. */
export function menuKey(id: string): string {
  return id.replace(/^(group|nested|l|g|app|x):/, "").replace(/^(notes|office|sheets|kit|table|learn):/, "");
}

/** `color` (a plugin's own chosen color, like a table's) wins over the id's color. */
export function MenuTile({ id, color, size = "md", children }: { id: string; color?: string; size?: keyof typeof SIZE; children?: ReactNode }) {
  const key = menuKey(id);
  const mark = MARKS[key];
  // An icon that is already a tile (an app mark) would sit inside this one: show its symbol instead.
  const kid = Children.toArray(children)[0];
  const already = isValidElement(kid) && typeof kid.type !== "string" && /Mark$/.test(String((kid.type as any).displayName || (kid.type as any).name || ""));
  const isNew = useSyncExternalStore(subscribeNew, () => isNewKey(key), () => false);
  const tile = (
    <span aria-hidden data-menu-tile={key}
      className={`inline-flex shrink-0 items-center justify-center text-white shadow-sm ring-1 ring-black/5 ${SIZE[size]} [&_svg]:shrink-0 [&_svg]:text-white`}
      style={{ background: tileColor({ id: key, background: color ?? mark?.color }) }}>
      {mark ? mark.icon : already ? null : children}
    </span>
  );
  if (!isNew) return tile;
  // Added from the Plugin Store and not opened yet (lib/newPlugins.ts): "New" on the tile's corner, gone after the first use.
  return (
    <span className="relative inline-flex shrink-0" data-testid={`menu-new-${key}`}>
      {tile}
      <span className="pointer-events-none absolute -right-2 -top-1.5 rounded-full bg-rose-500 px-1 py-px text-[8px] font-black uppercase leading-none tracking-wide text-white shadow-sm ring-2 ring-white">New</span>
    </span>
  );
}
