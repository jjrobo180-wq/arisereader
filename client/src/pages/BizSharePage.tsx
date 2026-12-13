// A Business Hub page shared with "anyone with the link" (#/bshare/<token>, Dec 12, 2026): read only, no account
// needed, with a password box when the link has one. The server checks the link, its end date and the password, and
// the page's text was made safe when it was saved (shared/business/items.ts cleanItemHtml).
import { useEffect, useState, type FormEvent } from "react";
import { useRoute } from "wouter";
import { Loader2, Lock } from "lucide-react";
import { openBizLink } from "@/lib/business";
import { sanitizeHtml } from "@shared/office/docModel";
import type { BizLinkView } from "@shared/business/items";
import { BIZ_PROSE } from "@/components/business/BizPage";
import { FONT } from "@/components/business/ui";

export default function BizSharePage() {
  const [, params] = useRoute("/bshare/:token");
  const token = params?.token || "";
  const [page, setPage] = useState<BizLinkView | null>(null);
  const [state, setState] = useState<{ kind: "loading" | "password" | "error"; message?: string }>({ kind: "loading" });
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const open = async (password?: string) => {
    setBusy(true);
    const r = await openBizLink(token, password);
    setBusy(false);
    if (r.ok) { setPage(r.page); document.title = `${r.page.title} · ${r.page.workspace}`; return; }
    if (r.code === "password") setState({ kind: "password", message: password ? r.message : undefined });
    else setState({ kind: "error", message: r.message });
  };
  useEffect(() => { void open(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (e: FormEvent) => { e.preventDefault(); if (pw) void open(pw); };

  return <div className="min-h-[100dvh] bg-[#f4f5f9] text-[#0f1222]" style={{ fontFamily: FONT }} data-testid="biz-share-page">
    <style>{BIZ_PROSE}</style>
    {page ? <main className="mx-auto max-w-3xl px-5 pb-16 pt-[max(2rem,env(safe-area-inset-top))]">
      <p className="text-[13px] font-semibold uppercase tracking-[.05em] text-[#8d92a3]">{page.workspace}</p>
      <h1 className="mt-1 text-[32px] font-bold leading-tight tracking-[-.02em]">{page.title}</h1>
      <p className="mt-1 text-[13px] text-[#8d92a3]">Updated {new Date(page.updatedAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}</p>
      <article className="biz-prose mt-6 rounded-[18px] bg-white p-6 ring-1 ring-black/[.04]" dangerouslySetInnerHTML={{ __html: sanitizeHtml(page.html) || "<p>Nothing here yet.</p>" }} />
      <p className="mt-8 text-center text-[12.5px] text-[#8d92a3]">Shared from the Arise Business Hub · <a href="https://arisetodo.com" className="underline">arisetodo.com</a></p>
    </main>
    : <main className="mx-auto flex min-h-[100dvh] max-w-sm flex-col items-center justify-center px-6 text-center">
      {state.kind === "loading" && <Loader2 className="h-7 w-7 animate-spin text-[#8d92a3]" />}
      {state.kind === "error" && <><p className="text-[19px] font-bold">This link doesn't work</p><p className="mt-1.5 text-[15px] text-[#4b5267]">{state.message}</p></>}
      {state.kind === "password" && <form onSubmit={submit} className="w-full">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-[16px] bg-[#2f5bea] text-white"><Lock className="h-7 w-7" /></span>
        <p className="mt-4 text-[19px] font-bold">This page has a password</p>
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus placeholder="Password" aria-label="Password" className="mt-4 h-12 w-full rounded-[13px] bg-white px-4 text-[17px] outline-none ring-1 ring-black/[.08] focus:ring-2 focus:ring-[#2f5bea]" data-testid="biz-share-password" />
        {state.message && <p role="alert" className="mt-2 text-[14px] text-[#c81e2c]">{state.message}</p>}
        <button type="submit" disabled={busy || !pw} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-[13px] bg-[#2f5bea] text-[16px] font-semibold text-white disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Open</button>
      </form>}
    </main>}
  </div>;
}
