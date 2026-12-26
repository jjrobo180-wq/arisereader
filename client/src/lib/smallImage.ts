// Turns a picture from the device into a small square one (a data address) for a Marketplace icon or profile photo.
// It crops to the middle square and shrinks until it fits the size the server allows (ICON_IMG_MAX in shared/creatorStore.ts).
import { ICON_IMG_MAX } from "@shared/creatorStore";

const load = (file: File) => new Promise<HTMLImageElement>((ok, no) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); ok(img); };
  img.onerror = () => { URL.revokeObjectURL(url); no(new Error("That picture couldn't be opened. Try a PNG or JPG.")); };
  img.src = url;
});

export async function smallSquareImage(file: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp|gif|heic|heif)$/i.test(file.type) && !/\.(png|jpe?g|webp|gif|heic|heif)$/i.test(file.name)) throw new Error("Pick a picture (PNG, JPG or WebP).");
  const img = await load(file);
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  if (!side) throw new Error("That picture is empty.");
  const sx = (img.naturalWidth - side) / 2, sy = (img.naturalHeight - side) / 2;
  for (const [size, type, q] of [[192, "image/webp", 0.85], [160, "image/webp", 0.8], [128, "image/jpeg", 0.8], [96, "image/jpeg", 0.7]] as const) {
    const c = document.createElement("canvas"); c.width = c.height = size;
    const g = c.getContext("2d"); if (!g) break;
    g.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    const out = c.toDataURL(type, q);
    if (/^data:image\/(png|jpeg|webp);base64,/.test(out) && out.length <= ICON_IMG_MAX) return out;
  }
  throw new Error("That picture is too detailed to shrink. Try a simpler one.");
}
