/**
 * A stored file's path that has to sit under one owner's folder (a user, a child, a space).
 * A plain `startsWith("5/")` isn't enough: "5/../7/photo.jpg" starts with "5/", and the storage
 * client folds the ".." away when it builds the address, which opens someone else's file.
 * So the path also may not hold a "." or ".." step, an escaped character, a backslash,
 * an empty step, or anything that ends the path part of an address.
 */
export function ownedPath(p: unknown, prefix: string, max = 400): p is string {
  if (typeof p !== "string" || !prefix || p.length > max || !p.startsWith(prefix)) return false;
  if (/[%\\?#\u0000-\u001f\u007f]/.test(p)) return false;
  return p.split("/").every((step) => step !== "" && step !== "." && step !== "..");
}
