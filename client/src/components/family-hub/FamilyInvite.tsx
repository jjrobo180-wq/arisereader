// FamilyHub's Home card for bringing people in (the owner, Jan 1, 2027: "fix it to where the code shows on my screen so
// I can easily add her"). Sharing with family is FamilyHub and nothing else: whoever types this code is in, and sees
// the same calendar, shopping list, chores, bills and everything else in it. Until someone else has joined, the code
// is right on Home with Share and Copy; once they have, and nobody's been added for chores and stars yet, it asks for
// that, with the code still there for the next person. Shown in every look's Home (FamilyHome, Marquee, the launcher).
import { useState } from "react";
import { Check, ChevronRight, Copy, Share2, UserPlus, Users } from "lucide-react";
import { inviteText } from "@shared/familySpace";

export type FamilyInviteInfo = { name: string; code: string; others: number };

export default function FamilyInvite({ info, noPeople, onAddPeople, onWho }: { info: FamilyInviteInfo; noPeople: boolean; onAddPeople: () => void; onWho?: () => void }) {
  const [copied, setCopied] = useState(false);
  if (info.others > 0 && !noPeople) return null;
  const copy = async () => { try { await navigator.clipboard.writeText(info.code); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* the code is on screen */ } };
  const share = async () => {
    const text = inviteText(info.name, info.code);
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch { return; } // closed
    await copy();
  };
  const alone = info.others === 0;
  return <section className="rounded-[1.5rem] bg-[#292446] p-5 text-white" data-testid="family-invite">
    <div className="flex items-start gap-3">
      <span className="rounded-2xl bg-white/10 p-3 text-[#bcb2ff]">{alone ? <Users size={24} /> : <UserPlus size={24} />}</span>
      <div className="min-w-0 flex-1">
        <p className="text-lg font-black">{alone ? "Invite your family" : "Set up your family"}</p>
        <p className="mt-1 text-sm text-slate-300">{alone
          ? "Everything in FamilyHub is shared with everyone in it: the calendar, shopping list, chores, bills and more. Have them open Family in the app and type this code."
          : "Add each person once. Then you can assign tasks and chores, track stars, and let everyone vote."}</p>
      </div>
    </div>
    <button type="button" onClick={() => void copy()} className="mt-4 flex w-full items-center justify-between rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15" aria-label={`Family code ${info.code.split("").join(" ")}. Copy`} data-testid="family-invite-code">
      <span className="font-mono text-2xl font-black tracking-[.35em]">{info.code}</span>
      <span className="inline-flex items-center gap-1 text-sm font-bold text-[#cfc6ff]">{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? "Copied" : "Copy"}</span>
    </button>
    <div className="mt-3 flex flex-wrap gap-2">
      {alone && <button type="button" onClick={() => void share()} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#a38cfa] px-5 text-sm font-bold text-[#1d1838] hover:bg-[#b6a4ff]" data-testid="family-invite-share"><Share2 size={16} /> Send the code</button>}
      {noPeople && <button type="button" onClick={onAddPeople} className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold ${alone ? "bg-white/10 text-white hover:bg-white/15" : "bg-[#a38cfa] text-[#1d1838] hover:bg-[#b6a4ff]"}`} data-testid="family-invite-add">Add kids and others <ChevronRight size={16} /></button>}
      {!alone && onWho && <button type="button" onClick={onWho} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-bold text-white hover:bg-white/15">Who's in it</button>}
    </div>
  </section>;
}
