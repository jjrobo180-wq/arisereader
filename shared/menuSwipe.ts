// Swiping a plugin's row left in the phone menu to remove it (components/family-hub/PhoneLookMenu.tsx SwipeRow,
// Dec 26, 2026), the iPhone's way: a short swipe does nothing, half the button's width or more leaves the red Remove
// showing, and most of the way across asks at once.

/** How far a row slides to show Remove. */
export const REMOVE_WIDTH = 88;

/** Which way a touch is going once it has moved 8 points: across (the swipe) or up and down (scrolling). */
export function swipeDirection(dx: number, dy: number): "across" | "down" | null {
  if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) return "across";
  if (Math.abs(dy) > 8) return "down";
  return null;
}

/** Where the row sits while it's being dragged: never right of its place, never all the way off. */
export function swipeOffset(start: number, dx: number, rowWidth: number): number {
  return Math.max(-rowWidth * 0.92, Math.min(0, start + dx));
}

/** What letting go does. */
export function swipeEnd(offset: number, rowWidth: number): "ask" | "open" | "close" {
  if (offset < -rowWidth * 0.6) return "ask";
  if (offset < -REMOVE_WIDTH / 2) return "open";
  return "close";
}
