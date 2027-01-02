// Todo Super App on a parent's Home in Arise Reader (the owner, Dec 31, 2026, picked designs 1 and 4 of "Todo Super App on
// the parent Home screen"): a slim banner under the greeting, always there, and a sheet that slides up once per parent
// on each device. Both open the To Do app's App Store page (client/public/app-links.json, "todo"); neither shows inside
// the To Do app itself.
import { useEffect, useState } from "react";
import { useOtherAppUrl } from "@/lib/appLinks";

const ICON = "/todo-app-icon.png";
export const TODO_SHEET_SEEN = (userId: number | string) => `arise-todo-sheet-seen-v1:${userId}`;

/** Design 1: the slim banner. */
export function TodoBanner() {
  const url = useOtherAppUrl("todo");
  if (!url) return null;
  return (
    <section aria-label="Todo Super App" data-testid="reader-todo-banner" className="flex items-center gap-3 rounded-[18px] border p-3"
      style={{ background: "#ffffff", borderColor: "#e3dfee", boxShadow: "0 4px 16px rgba(21,19,31,0.06)" }}>
      <img src={ICON} alt="" className="h-12 w-12 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-extrabold leading-tight" style={{ color: "#15131f" }}>Get Todo Super App</p>
        <p className="mt-0.5 text-[12.5px] leading-snug" style={{ color: "#4a4560" }}>Family to-dos, calendar and lists. Free.</p>
      </div>
      <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Get Todo Super App on the App Store" data-testid="reader-todo-banner-get"
        className="inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 text-[13px] font-extrabold" style={{ background: "#6d3df5", color: "#ffffff" }}>Get</a>
    </section>
  );
}

/** Design 4: the sheet, once per parent on this device, a moment after their Home opens. */
export function TodoSheet({ userId }: { userId: number | string }) {
  const url = useOtherAppUrl("todo");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!url) return;
    let seen = true;
    try { seen = localStorage.getItem(TODO_SHEET_SEEN(userId)) === "1"; } catch { seen = true; }
    if (seen) return;
    const t = window.setTimeout(() => setOpen(true), 1200);
    return () => window.clearTimeout(t);
  }, [url, userId]);
  if (!open || !url) return null;
  const close = () => { try { localStorage.setItem(TODO_SHEET_SEEN(userId), "1"); } catch { /* shows again next visit */ } setOpen(false); };
  return (
    <div className="fixed inset-0 kb-sheet z-[120] flex items-end justify-center" data-testid="reader-todo-sheet">
      <button type="button" aria-label="Close" onClick={close} className="absolute inset-0 cursor-default" style={{ background: "rgba(21,19,31,0.45)" }} />
      <section role="dialog" aria-modal="true" aria-labelledby="reader-todo-sheet-title"
        className="relative flex w-full max-w-md flex-col items-center rounded-t-[28px] bg-white px-6 pt-3 text-center"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 28px)", boxShadow: "0 -10px 40px rgba(21,19,31,0.2)" }}>
        <span aria-hidden="true" className="h-[5px] w-10 rounded-full" style={{ background: "#d9d4e6" }} />
        <img src={ICON} alt="" className="mt-5 h-[72px] w-[72px] rounded-[17px]" />
        <h2 id="reader-todo-sheet-title" className="mt-4 text-[23px] font-black leading-tight tracking-[-0.02em]" style={{ color: "#15131f" }}>One more free app for your family</h2>
        <p className="mt-2.5 max-w-[300px] text-[15px] leading-normal" style={{ color: "#4a4560" }}>Todo Super App keeps your family's to-dos, calendar and shopping lists together. Sign in with the account you use here.</p>
        <a href={url} target="_blank" rel="noopener noreferrer" onClick={close} data-testid="reader-todo-sheet-get"
          className="mt-5 flex min-h-[50px] w-full items-center justify-center rounded-[14px] text-base font-extrabold" style={{ background: "#6d3df5", color: "#ffffff" }}>Get Todo Super App</a>
        <button type="button" onClick={close} className="mt-2 min-h-11 px-4 text-[15px] font-bold" style={{ color: "#4a4560" }}>Not now</button>
      </section>
    </div>
  );
}
