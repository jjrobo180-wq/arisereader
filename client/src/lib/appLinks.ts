// Where the Arise Reader iPhone app can be downloaded. The one place to set the link is
// client/public/app-links.json ({ "reader": "https://apps.apple.com/app/..." }); the public home page
// (public/reader-landing.html) reads the same file. While it is empty, no "Get the app" link shows anywhere.
import { useEffect, useState } from "react";
import { isNativeApp, nativeFlavor } from "@/lib/nativeApp";

// "todo" is Todo Super App's (shown by components/GetTodoApp.tsx and on the To Do home page, public/educator.html).
export type AppKey = "reader" | "todo";
let cached: Record<AppKey, string> | null = null;
let pending: Promise<Record<AppKey, string>> | null = null;
const link = (v: unknown) => (typeof v === "string" && /^https:\/\//.test(v.trim()) ? v.trim() : "");

function load(): Promise<Record<AppKey, string>> {
  if (cached !== null) return Promise.resolve(cached);
  pending ??= fetch("/app-links.json", { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : {}))
    .then((j: Record<string, unknown>) => (cached = { reader: link(j.reader), todo: link(j.todo) }))
    .catch(() => (cached = { reader: "", todo: "" }));
  return pending;
}

/** An app's download link, or "" when there is none yet or when this already is the app. */
export function useAppUrl(key: AppKey): string {
  const [url, setUrl] = useState(cached?.[key] ?? "");
  useEffect(() => {
    if (isNativeApp()) return;
    let live = true;
    void load().then((u) => { if (live) setUrl(u[key]); });
    return () => { live = false; };
  }, [key]);
  return isNativeApp() ? "" : url;
}

/** The Reader app's download link, or "" when there is none yet or when this already is the app. */
export const useReaderAppUrl = () => useAppUrl("reader");

/** Another of our apps' download link, also inside an iPhone app (Arise Reader shows parents the To Do app, Dec 31,
 *  2026); "" only inside that same app, or while there is no link yet. */
export function useOtherAppUrl(key: AppKey): string {
  const same = isNativeApp() && nativeFlavor() === key;
  const [url, setUrl] = useState(cached?.[key] ?? "");
  useEffect(() => {
    if (same) return;
    let live = true;
    void load().then((u) => { if (live) setUrl(u[key]); });
    return () => { live = false; };
  }, [key, same]);
  return same ? "" : url;
}
