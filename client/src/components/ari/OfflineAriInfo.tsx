// The ⓘ sheet in Ari's chat (Dec 24, 2026): what offline Ari can do, laid out to read at a glance instead of long chat
// messages. Each item opens to say more, with examples to tap that go straight into the message box.
import { useEffect, useState } from "react";
import { Check, ChevronDown, CircleDashed, Cloud, X } from "lucide-react";
import { ABILITIES, STATUS_LABEL, type AbilityStatus } from "@shared/offlineAi/abilities";

const TONE: Record<AbilityStatus, { fg: string; bg: string; Icon: typeof Check }> = {
  yes: { fg: "var(--a-ok)", bg: "var(--a-ok-soft)", Icon: Check },
  partly: { fg: "var(--a-warn)", bg: "var(--a-warn-soft)", Icon: CircleDashed },
  online: { fg: "var(--a-muted)", bg: "var(--a-raised)", Icon: Cloud },
};

export default function OfflineAriInfo({ onClose, onTry }: { onClose: () => void; onTry: (text: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    // Escape closes this sheet only, not the whole chat behind it.
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); onClose(); } };
    document.addEventListener("keydown", esc, true);
    return () => document.removeEventListener("keydown", esc, true);
  }, [onClose]);
  const groups: AbilityStatus[] = ["yes", "partly", "online"];
  return <div className="fixed inset-0 z-[95] flex items-end justify-center sm:items-center kb-sheet" style={{ background: "rgb(0 0 0 / .32)" }} onClick={onClose} data-testid="offline-info">
    <div role="dialog" aria-modal="true" aria-labelledby="offline-info-title" onClick={(e) => e.stopPropagation()}
      className="flex max-h-[88%] w-full flex-col overflow-hidden rounded-t-2xl sm:max-w-[560px] sm:rounded-2xl"
      style={{ background: "var(--a-bg)", boxShadow: "0 20px 60px rgb(0 0 0 / .25)", animation: "ari-info-up .22s ease-out" }}>
      <div className="flex items-start gap-3 px-5 pb-3 pt-5" style={{ borderBottom: "1px solid var(--a-line)" }}>
        <div className="min-w-0 flex-1">
          <h2 id="offline-info-title" style={{ margin: 0, fontSize: 19, fontWeight: 700, letterSpacing: "-.01em", color: "var(--a-strong)" }}>What offline Ari can do</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--a-muted)" }}>Everything here runs on your phone. Nothing you ask or attach leaves it.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" data-testid="offline-info-close" className="ari-ib" style={{ width: 34, height: 34, borderRadius: 999 }}><X className="h-4 w-4" /></button>
      </div>
      <div className="overflow-y-auto px-4 pb-6 pt-2" style={{ overscrollBehavior: "contain" }}>
        {groups.map((g) => {
          const tone = TONE[g];
          return <section key={g} className="mt-3">
            <div className="mb-1.5 flex items-center gap-2 px-1">
              <span className="grid h-5 w-5 place-items-center rounded-full" style={{ background: tone.bg, color: tone.fg }}><tone.Icon className="h-3 w-3" strokeWidth={2.6} /></span>
              <h3 style={{ margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: tone.fg }}>{STATUS_LABEL[g]}</h3>
            </div>
            <div className="overflow-hidden rounded-xl" style={{ boxShadow: "0 0 0 1px var(--a-line)" }}>
              {ABILITIES.filter((a) => a.status === g).map((a, i) => {
                const isOpen = open === a.id;
                return <div key={a.id} style={{ borderTop: i ? "1px solid var(--a-line)" : undefined, background: isOpen ? "var(--a-raised)" : "var(--a-card)" }}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : a.id)} aria-expanded={isOpen} data-testid={`offline-info-${a.id}`} className="flex w-full items-center gap-3 px-3.5 py-3 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block" style={{ fontSize: 14.5, fontWeight: 600, color: "var(--a-strong)" }}>{a.title}</span>
                      <span className="mt-0.5 block" style={{ fontSize: 13, color: "var(--a-muted)" }}>{a.line}</span>
                    </span>
                    <ChevronDown className="h-4 w-4 shrink-0 transition-transform" style={{ color: "var(--a-muted)", transform: isOpen ? "rotate(180deg)" : undefined }} />
                  </button>
                  {isOpen && <div className="px-3.5 pb-3.5">
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--a-text)" }}>{a.detail}</p>
                    {a.tries.length > 0 && <div className="mt-3">
                      <p style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 600, color: "var(--a-muted)" }}>Try saying</p>
                      <div className="flex flex-wrap gap-1.5">
                        {a.tries.map((t) => <button key={t} type="button" onClick={() => onTry(t)} className="rounded-full px-3 py-1.5 text-left" style={{ fontSize: 13, fontWeight: 500, color: "var(--a-text)", background: "var(--a-card)", boxShadow: "0 0 0 1px var(--a-line)" }}>{t}</button>)}
                      </div>
                    </div>}
                  </div>}
                </div>;
              })}
            </div>
          </section>;
        })}
        <p className="mt-5 px-1" style={{ fontSize: 12.5, lineHeight: 1.5, color: "var(--a-muted)" }}>Offline Ari finds and works things out from what it knows and what you give it. It can be wrong, so check what matters. Go online for Ari's full AI.</p>
      </div>
    </div>
  </div>;
}
