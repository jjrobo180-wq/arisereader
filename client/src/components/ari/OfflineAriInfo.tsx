// The ⓘ sheet in Ari's chat (Dec 24, 2026): what offline Ari can do, laid out to read at a glance instead of long chat
// messages. Each item opens to say more, with examples to tap that go straight into the message box.
// Styled like an iPhone Settings list (the owner, Dec 24, 2026: the first version was "ugly"): a grabber, grouped
// rounded lists with a coloured symbol for each item, and room around every row. Spacing is set inline, so the chat's
// own button styles (ari.css) can't squash it.
import { useEffect, useState, type CSSProperties } from "react";
import { BarChart3, Calculator, Check, ChevronDown, CircleDashed, Cloud, FileQuestion, FileText, Gamepad2, Globe, Image, ListChecks, MessageCircle, PenLine, Scissors, Sheet, SpellCheck, Sparkles, Wand2, X, type LucideIcon } from "lucide-react";
import { ABILITIES, STATUS_LABEL, type AbilityStatus } from "@shared/offlineAi/abilities";

const TONE: Record<AbilityStatus, { fg: string; Icon: typeof Check; note: string }> = {
  yes: { fg: "#248a3d", Icon: Check, note: "Right on your device, no internet needed." },
  partly: { fg: "#c26a00", Icon: CircleDashed, note: "Good for everyday things. Go online for more." },
  online: { fg: "#6e6e73", Icon: Cloud, note: "These need Ari's full AI. Switch to Online." },
};
/** Each item's symbol and colour, like the rows in iPhone Settings. */
const LOOK: Record<string, { Icon: LucideIcon; tint: string }> = {
  questions: { Icon: Sparkles, tint: "#5856d6" }, files: { Icon: FileText, tint: "#007aff" }, "ask-files": { Icon: FileQuestion, tint: "#32ade6" },
  sheets: { Icon: Sheet, tint: "#34c759" }, actions: { Icon: ListChecks, tint: "#ff9500" }, commands: { Icon: Check, tint: "#6d3df5" },
  math: { Icon: Calculator, tint: "#8e8e93" }, talk: { Icon: MessageCircle, tint: "#ff2d55" }, charts: { Icon: BarChart3, tint: "#30b0c7" },
  games: { Icon: Gamepad2, tint: "#af52de" }, write: { Icon: PenLine, tint: "#ff9f0a" }, fix: { Icon: SpellCheck, tint: "#00c7be" },
  tone: { Icon: Scissors, tint: "#a2845e" }, translate: { Icon: Globe, tint: "#0a84ff" }, summaries: { Icon: Wand2, tint: "#bf5af2" },
  photos: { Icon: Image, tint: "#8e8e93" }, writing: { Icon: PenLine, tint: "#8e8e93" }, images: { Icon: Image, tint: "#8e8e93" },
};
const reset: CSSProperties = { margin: 0, border: 0, background: "transparent", font: "inherit", color: "inherit", textAlign: "left", cursor: "pointer" };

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
      className="flex max-h-[90%] w-full flex-col overflow-hidden sm:max-w-[560px]"
      style={{ background: "#f2f2f7", color: "#000", borderRadius: "28px 28px 0 0", boxShadow: "0 20px 60px rgb(0 0 0 / .25)", animation: "ari-info-up .28s cubic-bezier(.32,.72,0,1)", colorScheme: "light" }}>
      <div style={{ padding: "8px 20px 14px", position: "relative" }}>
        <div aria-hidden style={{ width: 36, height: 5, borderRadius: 3, background: "rgba(60,60,67,.3)", margin: "0 auto 14px" }} />
        <button type="button" onClick={onClose} aria-label="Close" data-testid="offline-info-close"
          style={{ ...reset, position: "absolute", top: 16, right: 16, width: 30, height: 30, borderRadius: 15, display: "grid", placeItems: "center", background: "rgba(118,118,128,.16)", color: "#3c3c43" }}><X style={{ width: 14, height: 14 }} strokeWidth={2.8} /></button>
        <h2 id="offline-info-title" style={{ margin: 0, paddingRight: 40, fontSize: 24, fontWeight: 700, letterSpacing: "-.015em", lineHeight: 1.2 }}>What offline Ari can do</h2>
        <p style={{ margin: "6px 0 0", fontSize: 15, lineHeight: 1.4, color: "#6e6e73" }}>Everything here runs on your device. Nothing you ask or attach leaves it.</p>
      </div>
      <div className="overflow-y-auto" style={{ padding: "0 16px 28px", overscrollBehavior: "contain" }}>
        {groups.map((g) => {
          const tone = TONE[g];
          const items = ABILITIES.filter((a) => a.status === g);
          return <section key={g} style={{ marginTop: 18 }}>
            <h3 style={{ margin: "0 0 7px 16px", display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, letterSpacing: ".02em", textTransform: "uppercase", color: tone.fg }}>
              <tone.Icon style={{ width: 14, height: 14 }} strokeWidth={2.6} />{STATUS_LABEL[g]}
            </h3>
            <div style={{ background: "#fff", borderRadius: 14, overflow: "hidden" }}>
              {items.map((a, i) => {
                const isOpen = open === a.id;
                const look = LOOK[a.id] ?? { Icon: Sparkles, tint: "#8e8e93" };
                const last = i === items.length - 1;
                return <div key={a.id}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : a.id)} aria-expanded={isOpen} data-testid={`offline-info-${a.id}`}
                    style={{ ...reset, display: "flex", width: "100%", alignItems: "center", gap: 14, padding: "0 14px 0 16px", background: isOpen ? "#f7f7fa" : "#fff" }}>
                    <span aria-hidden style={{ width: 32, height: 32, borderRadius: 8, flexShrink: 0, display: "grid", placeItems: "center", background: look.tint, color: "#fff" }}><look.Icon style={{ width: 18, height: 18 }} strokeWidth={2.2} /></span>
                    <span style={{ minWidth: 0, flex: 1, display: "flex", alignItems: "center", gap: 10, padding: "12px 0", boxShadow: !last || isOpen ? "inset 0 -0.5px 0 rgba(60,60,67,.22)" : "none" }}>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span style={{ display: "block", fontSize: 16, fontWeight: 600, lineHeight: 1.3, letterSpacing: "-.01em" }}>{a.title}</span>
                        <span style={{ display: "block", marginTop: 2, fontSize: 13.5, lineHeight: 1.35, color: "#6e6e73" }}>{a.line}</span>
                      </span>
                      <ChevronDown style={{ width: 17, height: 17, flexShrink: 0, color: "#c7c7cc", transition: "transform .25s cubic-bezier(.32,.72,0,1)", transform: isOpen ? "rotate(180deg)" : undefined }} strokeWidth={2.4} />
                    </span>
                  </button>
                  {isOpen && <div style={{ padding: "12px 16px 16px 62px", background: "#f7f7fa", boxShadow: last ? "none" : "inset 0 -0.5px 0 rgba(60,60,67,.22)" }}>
                    <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "#3c3c43" }}>{a.detail}</p>
                    {a.tries.length > 0 && <div style={{ marginTop: 12 }}>
                      <p style={{ margin: "0 0 8px", fontSize: 12, fontWeight: 600, letterSpacing: ".04em", textTransform: "uppercase", color: "#8e8e93" }}>Try saying</p>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {a.tries.map((t) => <button key={t} type="button" onClick={() => onTry(t)}
                          style={{ ...reset, padding: "8px 13px", borderRadius: 16, fontSize: 14, fontWeight: 500, lineHeight: 1.25, color: "#5a2de0", background: "#ece7fe" }}>{t}</button>)}
                      </div>
                    </div>}
                  </div>}
                </div>;
              })}
            </div>
            <p style={{ margin: "7px 16px 0", fontSize: 13, lineHeight: 1.4, color: "#6e6e73" }}>{tone.note}</p>
          </section>;
        })}
        <p style={{ margin: "22px 16px 0", fontSize: 13, lineHeight: 1.45, color: "#6e6e73" }}>Offline Ari works things out from what it knows and what you give it. It can be wrong, so check what matters. Go online for Ari's full AI.</p>
      </div>
    </div>
  </div>;
}
