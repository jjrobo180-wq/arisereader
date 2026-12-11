// Arise Bank (Dec 5, 2026): bank and card accounts through Plaid, in every hub (#/pro?app=bank, shared/bankFeed.ts).
// Balances, transactions, subscriptions found in the charges (with Add as bill), and the switch that fills each hub's
// Budget & bills with real spending. People connect on Plaid's own page, opened in the browser; the app checks back
// when they return. The look follows the hub's theme, like Arise Mail.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Building2, Check, CreditCard, Landmark, Loader2, Plus, RefreshCw, Search, Settings, Trash2, Wallet, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { isNativeApp, openOutside } from "@/lib/nativeApp";
import { useHubSpaces } from "@/lib/hubSpaces";
import { BANK_UPDATED, timeZone, useBankBridge } from "@/lib/bankBridge";
import { categoryWord, isBill, monthly, type BankItemView, type BankSubscription, type BankTx } from "@shared/bankFeed";
import "./bank.css";

type Home = { ready: boolean; sandbox: boolean; admin: boolean; items: BankItemView[]; tx: BankTx[]; subscriptions: BankSubscription[]; feedHubs: string[]; waiting: boolean; syncing: boolean };
type Tab = "overview" | "activity" | "subscriptions" | "banks";

const usd = (n: number, cur = "USD") => n.toLocaleString(undefined, { style: "currency", currency: cur || "USD", maximumFractionDigits: 2 });
const when = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const FREQ: Record<BankSubscription["frequency"], string> = { weekly: "Every week", monthly: "Every month", yearly: "Every year" };

function useBankApi() {
  const { token } = useAuth();
  return useMemo(() => {
    const call = async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
      const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
      const j = await res.json().catch(() => null);
      if (!res.ok) throw new Error(j?.message || "That didn't work. Try again.");
      return j as T;
    };
    return {
      home: () => call<Home>("/api/bank"),
      link: (update?: string) => call<{ url: string }>("/api/bank/link", { method: "POST", body: JSON.stringify({ app: isNativeApp(), ...(update ? { update } : {}) }) }),
      finish: () => call<{ added: number }>("/api/bank/finish", { method: "POST", body: "{}" }),
      sync: (id: string) => call<{ ok: true; note?: string }>(`/api/bank/items/${encodeURIComponent(id)}/sync`, { method: "POST", body: JSON.stringify({ tz: timeZone() }) }),
      remove: (id: string) => call<{ ok: true }>(`/api/bank/items/${encodeURIComponent(id)}`, { method: "DELETE" }),
      feedHubs: (hubs: string[]) => call<{ feedHubs: string[] }>("/api/bank/feed-hubs", { method: "PUT", body: JSON.stringify({ hubs }) }),
      adminGet: () => call<{ set: boolean; env: string; fromEnv: boolean; clientId: string }>("/api/admin/plaid"),
      adminSet: (b: { clientId: string; secret: string; env: string }) => call<{ message: string }>("/api/admin/plaid", { method: "PUT", body: JSON.stringify(b) }),
    };
  }, [token]);
}

export default function BankApp() {
  const api = useBankApi();
  const bridge = useBankBridge();
  const { spaces } = useHubSpaces() as any;
  const [home, setHome] = useState<Home | null>(null);
  const [problem, setProblem] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState("");
  const say = (t: string) => { setToast(t); window.setTimeout(() => setToast((x) => (x === t ? "" : x)), 4500); };
  const load = useCallback(async () => {
    try { const h = await api.home(); setHome(h); setProblem(""); return h; } catch (e: any) { setProblem(e.message); return null; }
  }, [api]);
  useEffect(() => { void load(); }, [load]);
  // Back from Plaid's page (another tab, or Safari on iPhone): pick the connection up.
  const waitingRef = useRef(false);
  const feedRef = useRef<string[] | null>(null);
  useEffect(() => { feedRef.current = home?.feedHubs ?? null; }, [home?.feedHubs]);
  useEffect(() => { waitingRef.current = !!home?.waiting; }, [home?.waiting]);
  useEffect(() => {
    const check = async () => {
      if (!waitingRef.current || document.visibilityState !== "visible") return;
      try {
        const r = await api.finish();
        if (r.added) {
          say(`${r.added === 1 ? "Your bank is" : `${r.added} banks are`} connected`);
          // Connected from a hub's Money: that hub's Food, Gas and other spending fill in by themselves (Dec 7, 2026).
          const hubs = feedRef.current;
          if (bridge && hubs && !hubs.includes(bridge.space)) await api.feedHubs([...hubs, bridge.space]).catch(() => null);
          window.dispatchEvent(new Event(BANK_UPDATED));
        }
      } catch { /* next time */ }
      void load();
    };
    const t = window.setInterval(() => void check(), 4000);
    window.addEventListener("focus", check); document.addEventListener("visibilitychange", check);
    return () => { window.clearInterval(t); window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", check); };
  }, [api, load, bridge]);
  // While banks are being checked, look again shortly.
  useEffect(() => { if (!home?.syncing) return; const t = window.setTimeout(() => { void load().then(() => window.dispatchEvent(new Event(BANK_UPDATED))); }, 8000); return () => window.clearTimeout(t); }, [home?.syncing, load]);
  // A new bank sends its history over minutes to hours: look again every 30 seconds while it does (Dec 6, 2026).
  const pulling = !!home?.items.some((i) => i.pulling && !i.reconnect);
  useEffect(() => {
    if (!pulling) return;
    const t = window.setInterval(() => { if (document.visibilityState === "visible") void load().then(() => window.dispatchEvent(new Event(BANK_UPDATED))); }, 30_000);
    return () => window.clearInterval(t);
  }, [pulling, load]);

  const connect = async (update?: string) => {
    // A window opened right on the tap isn't blocked; Plaid's page goes into it.
    const w = isNativeApp() ? null : window.open("", "_blank");
    setBusy(update || "connect");
    try {
      const { url } = await api.link(update);
      if (w) w.location.href = url; else openOutside(url);
      setHome((h) => (h ? { ...h, waiting: true } : h));
    } catch (e: any) { w?.close(); say(e.message); } finally { setBusy(""); }
  };

  if (!home) return <div className="abank abank-center" data-testid="arise-bank">{problem ? <><p>{problem}</p><button type="button" className="ab-btn" onClick={() => void load()}>Try again</button></> : <><Loader2 className="ab-spin" size={22} /><p>Opening Arise Bank…</p></>}</div>;

  const accounts = home.items.flatMap((i) => i.accounts.map((a) => ({ ...a, institution: i.institution })));
  const cash = accounts.filter((a) => a.type === "depository").reduce((n, a) => n + (a.available ?? a.current ?? 0), 0);
  // A card or loan below zero is money the bank owes you (a credit), not a debt (Dec 5, 2026).
  const owed = accounts.filter((a) => a.type === "credit" || a.type === "loan").reduce((n, a) => n + Math.max(0, a.current ?? 0), 0);
  const month = new Date().toISOString().slice(0, 7);
  const spent = home.tx.filter((t) => t.date.startsWith(month) && t.amount > 0 && !t.pending && !["TRANSFER_IN", "TRANSFER_OUT", "LOAN_PAYMENTS", "INCOME"].includes(t.category));
  const byCat = Object.entries(spent.reduce<Record<string, number>>((m, t) => { m[t.category] = (m[t.category] || 0) + t.amount; return m; }, {})).sort((a, b) => b[1] - a[1]);
  const spentTotal = spent.reduce((n, t) => n + t.amount, 0);
  const subsTotal = home.subscriptions.reduce((n, s) => n + monthly(s), 0);

  return <div className="abank" data-testid="arise-bank">
    <header className="ab-head">
      <div><h2>Arise Bank</h2><p className="ab-muted">{home.items.length ? `${accounts.length} account${accounts.length === 1 ? "" : "s"} at ${home.items.length} bank${home.items.length === 1 ? "" : "s"}` : "Your bank and card accounts in one place"}</p></div>
      <span className="ab-grow" />
      {home.items.length > 0 && <button type="button" className="ab-icon" onClick={() => { setBusy("sync"); void Promise.all(home.items.filter((i) => !i.reconnect).map((i) => api.sync(i.id).then((r) => r?.note || "").catch((e) => String(e?.message || "That bank couldn't be reached.")))).then((notes) => load().then(() => notes)).then((notes) => { window.dispatchEvent(new Event(BANK_UPDATED)); say(notes.find(Boolean) || "Up to date"); }).finally(() => setBusy("")); }} aria-label="Refresh" title="Refresh">{busy === "sync" ? <Loader2 className="ab-spin" size={17} /> : <RefreshCw size={17} />}</button>}
      {home.ready && <button type="button" className="ab-btn ab-primary" onClick={() => void connect()} disabled={busy === "connect"} data-testid="bank-connect">{busy === "connect" ? <Loader2 className="ab-spin" size={15} /> : <Plus size={15} />}Connect a bank</button>}
    </header>
    {home.sandbox && <p className="ab-note" data-testid="bank-sandbox"><span>Test mode: banks here are Plaid's pretend ones. Pick any bank and log in with <b>user_good</b> and <b>pass_good</b>. Real banks work once Plaid approves the site for Production.</span></p>}
    {pulling && !home.waiting && <p className="ab-note ab-wait" data-testid="bank-pulling"><Loader2 className="ab-spin" size={14} /><span>{home.items.filter((i) => i.pulling).map((i) => i.institution).join(" and ")} {home.items.filter((i) => i.pulling).length > 1 ? "are" : "is"} still sending your transactions. New ones show up here by themselves, usually within a few minutes; older months can take a few hours.</span></p>}
    {home.waiting && <p className="ab-note ab-wait"><Loader2 className="ab-spin" size={14} /><span>Finish connecting on Plaid's page, then come back here. Your bank shows up by itself.</span></p>}
    {!home.ready ? <NotSetUp admin={home.admin} api={api} onSaved={() => void load()} />
      : !home.items.length ? <div className="ab-empty" data-testid="bank-empty">
        <Landmark size={30} />
        <h3>Connect your bank</h3>
        <p>See every balance, all your spending, the subscriptions you pay for{bridge ? ", and fill Budget & bills with real spending automatically" : ""}. It's read-only: nothing can move money.</p>
        <button type="button" className="ab-btn ab-primary" onClick={() => void connect()} disabled={busy === "connect"}><Plus size={15} />Connect a bank</button>
        <p className="ab-faint">Connected securely through Plaid, which banking apps like Venmo use. Arise never sees your bank password.</p>
      </div>
      : <>
        <div className="ab-tabs" role="tablist">
          {([["overview", "Overview"], ["activity", "Transactions"], ["subscriptions", "Subscriptions"], ["banks", "Banks & budget"]] as [Tab, string][]).map(([k, label]) =>
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} data-testid={`bank-tab-${k}`}>{label}</button>)}
        </div>
        {tab === "overview" && <section className="ab-body">
          <div className="ab-figures">
            <div><span>Cash</span><b>{usd(cash)}</b><em>in checking and savings</em></div>
            <div><span>Owed</span><b className={owed > 0 ? "ab-red" : ""}>{usd(owed)}</b><em>on cards and loans</em></div>
            <div><span>Spent this month</span><b>{usd(spentTotal)}</b><em>{spent.length} charges</em></div>
            <div><span>Subscriptions</span><b>{usd(subsTotal)}</b><em>a month, {home.subscriptions.length} found</em></div>
          </div>
          <h3>Accounts</h3>
          <ul className="ab-accounts">
            {home.items.map((i) => i.accounts.map((a) => <li key={a.id}>
              <span className="ab-acct-icon">{a.type === "credit" ? <CreditCard size={17} /> : a.type === "loan" ? <Building2 size={17} /> : <Wallet size={17} />}</span>
              <span className="ab-acct-name"><b>{a.name}{a.mask ? ` ••${a.mask}` : ""}</b><span className="ab-faint">{i.institution} · {a.subtype || a.type}</span></span>
              <span className="ab-acct-bal"><b className={a.type === "credit" || a.type === "loan" ? "" : (a.available ?? a.current ?? 0) < 0 ? "ab-red" : ""}>{a.current === null ? "—" : usd(a.type === "depository" ? (a.available ?? a.current) : Math.abs(a.current), a.currency)}</b>
                <span className="ab-faint">{(a.type === "credit" || a.type === "loan") && (a.current ?? 0) < 0 ? "credit" : a.type === "credit" ? (a.limit ? `of ${usd(a.limit)} limit` : "owed") : a.type === "loan" ? "owed" : a.available !== null && a.available !== a.current ? `${usd(a.current ?? 0)} with pending` : "available"}</span></span>
            </li>))}
          </ul>
          {home.items.filter((i) => i.reconnect || i.error).map((i) => <p key={i.id} className="ab-note ab-bad"><AlertCircle size={15} /><span>{i.institution}: {i.error || "needs you to log in again."} {i.reconnect && <button type="button" className="ab-link" onClick={() => void connect(i.id)}>Log in again</button>}</span></p>)}
          {byCat.length > 0 && <>
            <h3>Where it went this month</h3>
            <ul className="ab-bars">{byCat.slice(0, 8).map(([c, n]) => <li key={c}><span>{categoryWord(c)}</span><span className="ab-bar"><i style={{ width: `${Math.max(3, (n / byCat[0][1]) * 100)}%` }} /></span><b>{usd(n)}</b></li>)}</ul>
          </>}
        </section>}
        {tab === "activity" && <Activity tx={home.tx} accounts={accounts} />}
        {tab === "subscriptions" && <section className="ab-body" data-testid="bank-subscriptions">
          <p className="ab-muted">Charges that repeat every week, month or year for about the same amount. {home.subscriptions.length ? `Together about ${usd(subsTotal)} a month.` : ""}</p>
          {!home.subscriptions.length && <p className="ab-empty-line">{home.tx.length < 20 ? "Not enough history yet: subscriptions show once a charge has repeated." : "No repeating charges found."}</p>}
          <ul className="ab-subs">
            {home.subscriptions.map((s) => {
              const added = !!bridge && isBill(s, bridge.bills);
              return <li key={s.key}>
                {s.logo ? <img src={s.logo} alt="" className="ab-logo" /> : <span className="ab-logo ab-logo-letter">{s.name[0]?.toUpperCase()}</span>}
                <span className="ab-sub-name"><b>{s.name}</b><span className="ab-faint">{FREQ[s.frequency]} · next about {when(s.next)} · {s.count} charges seen</span></span>
                <b className="ab-sub-amt">{usd(s.amount)}</b>
                {bridge && (added ? <span className="ab-tag"><Check size={13} />In bills</span>
                  : <button type="button" className="ab-btn" onClick={() => { bridge.addBill({ name: s.name, amount: Math.round(monthly(s) * 100) / 100, dueDay: Math.min(28, s.dueDay), category: categoryWord(s.category), autopay: true }); say(`${s.name} added to ${bridge.hubName}'s bills`); }} data-testid="bank-add-bill"><Plus size={14} />Add as bill</button>)}
              </li>;
            })}
          </ul>
          {!bridge && home.subscriptions.length > 0 && <p className="ab-faint">Open Arise Bank in LifeHub or FamilyHub to add these to Budget & bills.</p>}
        </section>}
        {tab === "banks" && <section className="ab-body" data-testid="bank-banks">
          <h3>Connected banks</h3>
          <ul className="ab-accounts">
            {home.items.map((i) => <li key={i.id}>
              <span className="ab-acct-icon"><Landmark size={17} /></span>
              <span className="ab-acct-name"><b>{i.institution}</b><span className={i.error ? "ab-red" : "ab-faint"}>{i.error || (i.lastSync ? `Checked ${new Date(i.lastSync).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "Bringing in your accounts…")} · {i.accounts.length} account{i.accounts.length === 1 ? "" : "s"}</span></span>
              {i.reconnect ? <button type="button" className="ab-btn ab-primary" onClick={() => void connect(i.id)} disabled={busy === i.id}>Log in again</button>
                : <button type="button" className="ab-btn" onClick={() => { setBusy(i.id); api.sync(i.id).then(() => load()).then(() => window.dispatchEvent(new Event(BANK_UPDATED))).catch((e) => say(e.message)).finally(() => setBusy("")); }} disabled={busy === i.id}>{busy === i.id ? <Loader2 className="ab-spin" size={14} /> : <RefreshCw size={14} />}Refresh</button>}
              <button type="button" className="ab-icon" onClick={() => { if (window.confirm(`Disconnect ${i.institution}? Its accounts and transactions leave Arise Bank. Spending already in Budget & bills stays.`)) api.remove(i.id).then(() => { say(`${i.institution} disconnected`); void load(); }).catch((e) => say(e.message)); }} aria-label={`Disconnect ${i.institution}`} title="Disconnect"><Trash2 size={16} /></button>
            </li>)}
          </ul>
          <h3>Keep Money in step with your bank</h3>
          <p className="ab-muted">In each hub checked here, Money keeps itself up to date: your checking and savings balances are its Money in, pay that lands in your bank is logged as income, a charge that pays one of your bills marks that bill paid, and every other charge goes into spending in the category it fits (groceries, eating out, gas…). Moving money between your own accounts isn't counted. Each transaction is used once: delete one there and it stays deleted.</p>
          <FeedHubs home={home} spaces={spaces} here={bridge?.space} save={async (hubs) => { try { const r = await api.feedHubs(hubs); setHome((h) => (h ? { ...h, feedHubs: r.feedHubs } : h)); window.dispatchEvent(new Event(BANK_UPDATED)); say("Saved"); } catch (e: any) { say(e.message); } }} />
          {home.admin && <NotSetUp admin api={api} onSaved={() => void load()} compact />}
        </section>}
      </>}
    {toast && <div className="ab-toast" role="status">{toast}<button type="button" onClick={() => setToast("")} aria-label="Close"><X size={14} /></button></div>}
  </div>;
}

function FeedHubs({ home, spaces, here, save }: { home: Home; spaces: { id: string; name: string }[] | undefined; here?: string; save: (hubs: string[]) => Promise<void> }) {
  const hubs = [{ id: "life", name: "LifeHub" }, { id: "family", name: "FamilyHub" }, ...(Array.isArray(spaces) ? spaces.map((s) => ({ id: `custom:${s.id}`, name: s.name })) : [])];
  return <ul className="ab-feed">{hubs.map((h) => {
    const on = home.feedHubs.includes(h.id);
    return <li key={h.id}><label><input type="checkbox" checked={on} onChange={() => void save(on ? home.feedHubs.filter((x) => x !== h.id) : [...home.feedHubs, h.id])} data-testid={`bank-feed-${h.id}`} />{h.name}{h.id === here && <span className="ab-tag">This hub</span>}{h.id === "family" && <span className="ab-faint"> (everyone in your family sees it)</span>}</label></li>;
  })}</ul>;
}

function Activity({ tx, accounts }: { tx: BankTx[]; accounts: { id: string; name: string; mask: string; institution: string }[] }) {
  const [q, setQ] = useState("");
  const [acct, setAcct] = useState("");
  const [cat, setCat] = useState("");
  const [shown, setShown] = useState(200);
  const cats = useMemo(() => Array.from(new Set(tx.map((t) => t.category))).sort(), [tx]);
  const list = useMemo(() => tx.filter((t) => (!acct || t.accountId === acct) && (!cat || t.category === cat) && (!q || `${t.name} ${t.merchant} ${categoryWord(t.category)}`.toLowerCase().includes(q.toLowerCase()))), [tx, acct, cat, q]);
  const name = (id: string) => { const a = accounts.find((x) => x.id === id); return a ? `${a.name}${a.mask ? ` ••${a.mask}` : ""}` : ""; };
  let lastDay = "";
  return <section className="ab-body" data-testid="bank-activity">
    <div className="ab-filters">
      <label className="ab-search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search transactions" aria-label="Search transactions" /></label>
      <select value={acct} onChange={(e) => setAcct(e.target.value)} aria-label="Account"><option value="">All accounts</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.institution} · {a.name}{a.mask ? ` ••${a.mask}` : ""}</option>)}</select>
      <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="">All categories</option>{cats.map((c) => <option key={c} value={c}>{categoryWord(c)}</option>)}</select>
    </div>
    <ul className="ab-tx">
      {list.slice(0, shown).map((t) => {
        const head = t.date !== lastDay ? (lastDay = t.date) : "";
        return [head && <li key={`d${t.date}`} className="ab-day">{when(t.date)}</li>,
          <li key={t.id} className="ab-tx-row">
            {t.logo ? <img src={t.logo} alt="" className="ab-logo" /> : <span className="ab-logo ab-logo-letter">{(t.merchant || t.name)[0]?.toUpperCase()}</span>}
            <span className="ab-tx-name"><b>{t.merchant || t.name}</b><span className="ab-faint">{categoryWord(t.category)} · {name(t.accountId)}{t.pending ? " · Pending" : ""}</span></span>
            <b className={t.amount < 0 ? "ab-green" : ""}>{t.amount < 0 ? `+${usd(-t.amount, t.currency)}` : usd(-t.amount, t.currency)}</b>
          </li>];
      })}
    </ul>
    {!list.length && <p className="ab-empty-line">{tx.length ? "Nothing matches." : "Transactions show up here once your bank sends them, usually within a few minutes."}</p>}
    {list.length > shown && <button type="button" className="ab-btn" onClick={() => setShown((n) => n + 300)}>Show more</button>}
  </section>;
}

function NotSetUp({ admin, api, onSaved, compact }: { admin: boolean; api: ReturnType<typeof useBankApi>; onSaved: () => void; compact?: boolean }) {
  const [cfg, setCfg] = useState<{ set: boolean; env: string; fromEnv: boolean; clientId: string } | null>(null);
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [env, setEnv] = useState("sandbox");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (admin) api.adminGet().then((r) => { setCfg(r); setEnv(r.env); }).catch(() => undefined); }, [admin, api]);
  if (!admin) return <div className="ab-empty"><Landmark size={30} /><h3>Bank connections are coming soon</h3><p>They aren't turned on for the site yet. Check back soon.</p></div>;
  const form = <div className="ab-setup" data-testid="bank-admin">
    <h3><Settings size={16} />Plaid keys (admin)</h3>
    {cfg?.fromEnv ? <p className="ab-muted">The keys come from the server's settings ({cfg.env === "production" ? "Production" : "Sandbox"}).</p> : <>
      {!compact && <ol className="ab-steps">
        <li>Make a free account at <a href="https://dashboard.plaid.com/signup" target="_blank" rel="noreferrer noopener">dashboard.plaid.com</a>.</li>
        <li>Open Developers, then Keys. Copy the client_id and the Sandbox secret and paste them here.</li>
        <li>Try it with Plaid's pretend banks. For real banks, ask Plaid for Production access, then paste the Production secret and pick Production.</li>
      </ol>}
      {cfg?.set && <p className="ab-faint">Saved now: {cfg.clientId} ({cfg.env === "production" ? "Production" : "Sandbox"}).</p>}
      <label className="ab-field"><span>client_id</span><input value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" spellCheck={false} /></label>
      <label className="ab-field"><span>Secret</span><input value={secret} onChange={(e) => setSecret(e.target.value)} type="password" autoComplete="new-password" /></label>
      <label className="ab-field"><span>Which</span><select value={env} onChange={(e) => setEnv(e.target.value)}><option value="sandbox">Sandbox (pretend banks, free)</option><option value="production">Production (real banks)</option></select></label>
      <button type="button" className="ab-btn ab-primary" disabled={busy || !clientId || !secret} onClick={() => { setBusy(true); setMsg(""); api.adminSet({ clientId: clientId.trim(), secret: secret.trim(), env }).then((r) => { setMsg(r.message); setSecret(""); onSaved(); }).catch((e) => setMsg(e.message)).finally(() => setBusy(false)); }}>{busy ? <Loader2 className="ab-spin" size={15} /> : <Check size={15} />}Save keys</button>
      {msg && <p className="ab-faint">{msg}</p>}
    </>}
  </div>;
  return compact ? <details className="ab-admin"><summary>Site setup (admin)</summary>{form}</details> : <div className="ab-empty ab-left"><Landmark size={30} /><h3>Turn on bank connections</h3><p>Bank connections run through Plaid. Add the site's Plaid keys once and everyone can connect their bank.</p>{form}</div>;
}

