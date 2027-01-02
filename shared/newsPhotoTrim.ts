// News photos that come with bands of plain color baked in (a wide photo padded to a square with white or black,
// a screenshot with a blank strip). Shown edge to edge in Reels, those bands looked like a colored border at the top
// and bottom of the screen (the owner, Jan 2, 2027: "Their is a color issue at the top border the pic should be full
// screen and not have this issue"). contentBox finds the real picture inside the bands, so the app shows only that.

export type Box = { x: number; y: number; w: number; h: number };

/** How far a pixel may be from the band's color and still count as the band (0-255 per channel, summed). */
const NEAR = 42;
/** Share of a row's (or column's) pixels that must be the band's color for the row to be part of the band. */
const SHARE = 0.985;
/** Bands thinner than this share of the side are left alone (a thin frame isn't worth losing pixels over). */
const MIN_BAND = 0.02;
/** At most this share of the picture is cut from any one side, so a photo of a white wall isn't cut to nothing. */
const MAX_BAND = 0.42;

/** The part of an RGBA picture (width w, height h) that isn't plain bands along its edges; null when there are none. */
export function contentBox(data: ArrayLike<number>, w: number, h: number): Box | null {
  if (!w || !h || data.length < w * h * 4) return null;
  const px = (x: number, y: number) => { const i = (y * w + x) * 4; return [data[i], data[i + 1], data[i + 2]] as const; };
  const near = (a: readonly number[], b: readonly number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= NEAR;
  const rowIs = (y: number, c: readonly number[], x0: number, x1: number) => {
    let ok = 0; for (let x = x0; x < x1; x++) if (near(px(x, y), c)) ok++;
    return ok >= (x1 - x0) * SHARE;
  };
  const colIs = (x: number, c: readonly number[], y0: number, y1: number) => {
    let ok = 0; for (let y = y0; y < y1; y++) if (near(px(x, y), c)) ok++;
    return ok >= (y1 - y0) * SHARE;
  };
  const maxY = Math.floor(h * MAX_BAND), maxX = Math.floor(w * MAX_BAND);
  let top = 0, bottom = h, left = 0, right = w;
  const tc = px(Math.floor(w / 2), 0);
  while (top < maxY && rowIs(top, tc, 0, w)) top++;
  const bc = px(Math.floor(w / 2), h - 1);
  while (h - bottom < maxY && rowIs(bottom - 1, bc, 0, w)) bottom--;
  const lc = px(0, Math.floor((top + bottom) / 2));
  while (left < maxX && colIs(left, lc, top, bottom)) left++;
  const rc = px(w - 1, Math.floor((top + bottom) / 2));
  while (w - right < maxX && colIs(right - 1, rc, top, bottom)) right--;
  // A side that reached the limit is a plain picture, not a band: keep it.
  if (top >= maxY) top = 0;
  if (h - bottom >= maxY) bottom = h;
  if (left >= maxX) left = 0;
  if (w - right >= maxX) right = w;
  if (top < h * MIN_BAND) top = 0;
  if (h - bottom < h * MIN_BAND) bottom = h;
  if (left < w * MIN_BAND) left = 0;
  if (w - right < w * MIN_BAND) right = w;
  if (top === 0 && bottom === h && left === 0 && right === w) return null;
  return { x: left, y: top, w: right - left, h: bottom - top };
}
