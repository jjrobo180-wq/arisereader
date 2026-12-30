// Marquee's plugin drawer (client/src/components/family-hub/PhoneLookMenu.tsx): two ways to show the plugins, which the
// person flips between with the switch at the top of the drawer (the owner, Dec 30, 2026: "3 & 4 that the user can
// easily switch", drawers 3 and 4 of the canvas "Arise To Do poster theme").
//   Shelves  each group is a row of color posters that swipes sideways, like the Plugin Store
//   Grid     square icons four across, with chips to show one group
export type MarqueeView = "shelves" | "grid";
export const MARQUEE_DRAWER_VIEWS: readonly { id: MarqueeView; label: string }[] = [
  { id: "shelves", label: "Shelves" },
  { id: "grid", label: "Grid" },
];
/** The view kept on this device, or Shelves when there's none (or it's something else). */
export const readMarqueeView = (saved: string | null | undefined): MarqueeView => (saved === "grid" ? "grid" : "shelves");
