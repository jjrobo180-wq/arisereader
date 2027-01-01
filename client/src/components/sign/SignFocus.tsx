// Document Sign's top of the page in the owner's picks, "2 · Focus" and "5 · Timeline" (Dec 31, 2026, the minimal
// prototypes): the one document that needs you, large, in a soft blue wash with a single button (or, with nothing to
// sign, a plain "You're all caught up" and New document); then the latest from your documents as a timeline, from
// each one's own history (sent, opened, signed, completed), newest last, with what's still waiting in grey.
import type { AuditEvent } from "@shared/ariseSign";
import type { InboxItem, OwnerEnvelope } from "@/lib/signApi";

const BLUE = "#0a7cff", GREEN = "#2f9e6e", GREY = "#c7c7cc", MUTED = "#8e8e93";
const WORDS: Partial<Record<AuditEvent["what"], string>> = { sent: "sent", viewed: "opened", signed: "signed", declined: "declined", completed: "is complete", voided: "was voided", expired: "expired", reminded: "reminder sent for" };

export function SignFocus({ inbox, list, onOpen, onNew }: { inbox: InboxItem[]; list: OwnerEnvelope[]; onOpen: (i: InboxItem) => void; onNew: () => void }) {
  const mine = inbox.filter((i) => i.yourTurn);
  const first = mine[0];
  // The latest five things that happened, across every document you sent.
  const events = list.flatMap((e) => e.audit.filter((a) => WORDS[a.what]).map((a) => ({ at: a.at, text: a.what === "completed" || a.what === "voided" || a.what === "expired" ? `${e.title} ${WORDS[a.what]}` : a.what === "sent" ? `You sent ${e.title}` : a.what === "reminded" ? `Reminder sent for ${e.title}` : `${(a.who || "Someone").split(" ")[0]} ${WORDS[a.what]} ${e.title}`, tone: a.what === "declined" || a.what === "voided" || a.what === "expired" ? "bad" : "ok" })))
    .sort((a, b) => a.at.localeCompare(b.at)).slice(-5);
  const waiting = list.filter((e) => e.status === "sent").slice(0, 2);
  const when = (iso: string) => { const d = new Date(iso), today = new Date(); return d.toDateString() === today.toDateString() ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, "") : d.toLocaleDateString([], { month: "short", day: "numeric" }); };

  return <section className="sf" data-testid="sign-focus">
    <style>{`
      .sf{color:#1d1d1f;margin:0 -16px 8px;padding:0 16px}
      .sf .wash{text-align:center;padding:26px 16px 24px;border-radius:24px;background:linear-gradient(180deg,#e6f0ff,#fff)}
      .sf .wash small{font-size:14px;color:${MUTED}}.sf .wash strong{display:block;margin:6px 0 4px;font-size:clamp(30px,8vw,40px);font-weight:300;letter-spacing:-.02em;line-height:1.1}
      .sf .wash p{margin:0;font-size:14px;color:#6e6e73}.sf .wash button{margin-top:20px;min-height:48px;padding:0 30px;border-radius:999px;border:0;background:${BLUE};color:#fff;font:500 16px/1 inherit;cursor:pointer}
      .sf .more{margin-top:10px;font-size:14px;color:${BLUE}}
      .sf h4{margin:22px 2px 4px;font-size:13px;font-weight:500;color:${MUTED}}
      .sf .tl{position:relative}.sf .tl::before{content:"";position:absolute;left:62px;top:10px;bottom:10px;width:1.5px;background:#e5e5ea}
      .sf .ev{display:flex;align-items:center;gap:14px;padding:9px 0;position:relative}.sf .ev time{width:48px;text-align:right;font-size:13px;color:${MUTED};font-variant-numeric:tabular-nums}
      .sf .ev i{width:10px;height:10px;border-radius:50%;flex:none;position:relative;z-index:1;box-shadow:0 0 0 3px #fff}.sf .ev b{font-size:15px;font-weight:400}
      .sf .ev.later b{color:${MUTED}}
    `}</style>
    {first ? <div className="wash"><small>Needs your signature</small><strong>{first.title}</strong><p>From {first.sender}</p>
      <button type="button" onClick={() => onOpen(first)} data-testid="sign-focus-open">Review and sign</button>
      {mine.length > 1 && <p className="more">and {mine.length - 1} more to sign</p>}</div>
      : <div className="wash"><small>Needs your signature</small><strong>You're all caught up</strong><p>Nothing is waiting on you.</p>
        <button type="button" onClick={onNew} data-testid="sign-focus-new">New document</button></div>}
    {(events.length > 0 || waiting.length > 0) && <><h4>Latest</h4><div className="tl" data-testid="sign-timeline">
      {events.map((e, i) => <div key={i} className="ev"><time>{when(e.at)}</time><i style={{ background: e.tone === "bad" ? "#e5484d" : GREEN }} /><b>{e.text}</b></div>)}
      {waiting.map((e) => { const left = e.recipients.filter((r) => r.role === "signer" && r.status !== "signed"); return <div key={e.id} className="ev later"><time>Next</time><i style={{ background: GREY }} /><b>{e.title}: waiting on {left.map((r) => r.name.split(" ")[0]).join(", ") || "signers"}</b></div>; })}
    </div></>}
  </section>;
}
