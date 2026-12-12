// A tapped notification on a computer (public/sw.js notificationclick). The service worker brings an open Arise tab
// forward and moves it to the notification's page. It can't move a tab it doesn't control, and a hard refresh
// (Ctrl+Shift+R) leaves the tab uncontrolled, so the tap only brought the tab forward and opened nothing (Dec 12,
// 2026). Then the service worker sends the address here instead, and the page goes there itself.

export const OPEN_MESSAGE = "arise-open";

/** Where a tap's address leads on this page: the same-origin address, or null for anything else. */
export function tapTarget(data: unknown, origin: string): string | null {
  if (!data || typeof data !== "object") return null;
  const { type, url } = data as { type?: unknown; url?: unknown };
  if (type !== OPEN_MESSAGE || typeof url !== "string") return null;
  try {
    const u = new URL(url, origin);
    return u.origin === origin ? u.href : null;
  } catch { return null; }
}

/** Listens for the service worker's "open this" message. */
export function listenForNotificationTaps() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", (event) => {
    const href = tapTarget(event.data, window.location.origin);
    if (href && href !== window.location.href) window.location.assign(href);
  });
  navigator.serviceWorker.startMessages?.();
}
