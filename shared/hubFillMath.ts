// The phone math of client/src/lib/hubFill.ts (Arise Mail and Arise Messenger filling the page), kept here so it has tests.
/** How far past its page's padding the app reaches on a phone to meet the screen's edges (or the side strip), in the
 *  page's own px: the smaller of what its parent says and what its own place right now says (it may already be pulled
 *  out by the current margins), and never more than the screen is wide. */
export function phoneMargins(a: { z: number; screenW: number; edgeL: number; inLeft: number; inRight: number; self: { left: number; right: number; width: number }; curL: number; curR: number }) {
  const fromParentL = (a.inLeft - a.edgeL) / a.z, fromParentR = (a.screenW - a.inRight) / a.z;
  const fromSelfL = a.self.width > 0 ? a.curL + (a.self.left - a.edgeL) / a.z : fromParentL;
  const fromSelfR = a.self.width > 0 ? a.curR + (a.screenW - a.self.right) / a.z : fromParentR;
  const cap = a.screenW / a.z;
  const clamp = (n: number) => Math.max(0, Math.min(n, cap));
  return { ml: clamp(Math.min(fromParentL, fromSelfL)), mr: clamp(Math.min(fromParentR, fromSelfR)) };
}
