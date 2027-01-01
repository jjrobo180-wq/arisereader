// The Team page inside a hub, layout D "Focus" (the owner's pick, Jan 1, 2027; canvas section 18): the one bulletin
// that matters most, big and readable, with Open the link, Mark read and "read by 2 of 3"; the rest of the board and
// the team's pages (Today, Board, Messages, Calendar, More) in the sheet below. On the shared iOS kit.
import { Suspense, useState, type ReactNode } from "react";
import { BellRing, Check, ChevronRight, Link2, MoreHorizontal, Plus, Users } from "lucide-react";
import { IosEmpty, IosGroup, IosNav, IosPage, IosRow, IosSheet, IosTabs } from "@/components/ios/IosKit";
import { bulletinOtherLinks, bulletinReads, bulletinsOn, type ParaItem } from "@shared/paraTeam";
import { usePara, type Section } from "./kit";

const ACCENT = { day: "#5856D6", night: "#7D7AFF" };
const BAR: Record<string, string> = { yellow: "#F5A300", blue: "#0A84FF", green: "#34C759", pink: "#FF2D55", orange: "#FF9500" };
type SheetTab = "today" | "board" | "messages" | "calendar" | "more";
const MORE: [Section, string][] = [["tasks", "To-do"], ["schedule", "Schedule"], ["students", "Students"], ["data", "Data"], ["lessons", "Lessons"], ["docs", "Docs & files"], ["team", "Team"], ["store", "Team apps"]];
const FIRST_URL = /https?:\/\/[^\s)]+/;

/** `page`: the team's own section, drawn in the sheet (Today, Messages, Calendar, the whole board, or one from More). */
export function TeamFocus({ teams, teamId, onPick, onNew, section, go, page, badge }: {
  teams: Array<{ id: string; name: string }>; teamId: string; onPick: (id: string) => void; onNew: () => void;
  section: Section; go: (s: Section, f?: string) => void; page: ReactNode; badge: (s: Section) => number;
}) {
  const p = usePara(), team = p.team;
  const board = bulletinsOn(team.items, p.today);
  const [picked, setPicked] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const focus = board.find((b) => b.id === picked) ?? board[0] ?? null;
  const rest = board.filter((b) => b !== focus);
  // Which tab of the sheet is showing: the board's list, or the team's own section.
  const tab: SheetTab = section === "today" ? "today" : section === "messages" ? "messages" : section === "calendar" ? "calendar" : section === "bulletin" ? "board" : "more";
  const [list, setList] = useState(section === "today");
  const sheetTab: SheetTab = list ? "board" : tab;
  const pick = (t: SheetTab) => {
    if (t === "board") { setList(true); return; }
    setList(false);
    if (t === "more") { if (["today", "messages", "calendar", "bulletin"].includes(section)) go("tasks"); return; }
    go(t);
  };
  const open = (b: ParaItem<"bulletin">) => { setPicked(b.id); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const members = team.members.filter((m) => !m.left).length;

  return <IosPage accent={ACCENT} testId="team-focus">
    <IosNav back={!!picked && picked !== board[0]?.id} left={picked && picked !== board[0]?.id ? "Board" : undefined} onLeft={() => setPicked(null)} title={team.name}
      right={<button type="button" className="tf-round" aria-label="More" onClick={() => setMenu(true)} data-testid="team-menu"><MoreHorizontal size={20} /></button>} />
    <section className="tf-focus" data-testid="team-focus-note">
      {focus ? <FocusNote b={focus} /> : <>
        <p className="tf-kicker">{members} on the team · {p.lead ? "you're a lead" : "you're a para"}</p>
        <h1 className="tf-title">Nothing on the board</h1>
        <p className="tf-body">Post a note for the whole team: plans, duties, a link everyone needs.</p>
        <div className="tf-acts"><button type="button" className="ios-pill is-tint" onClick={() => { setList(false); go("bulletin", "new"); }}><Plus size={16} />Post to the board</button></div>
      </>}
    </section>
    <div style={{ height: 36 }} />
    <IosSheet testId="team-sheet">
      <IosTabs value={sheetTab} onChange={pick} label={team.name} tabs={([["today", "Today"], ["board", "Board"], ["messages", "Messages"], ["calendar", "Calendar"], ["more", "More"]] as [SheetTab, string][])
        .map(([id, label]) => { const n = id === "board" ? 0 : id === "more" ? 0 : badge(id as Section); return { id, label: n ? <>{label} <span className="tf-badge">{n}</span></> : label, testId: `team-tab-${id}` }; })} />
      {sheetTab === "board" ? <div data-testid="team-board">
        {rest.length ? <IosGroup>{rest.map((b) => <IosRow key={b.id} onClick={() => open(b)} lead={<span className="tf-bar" style={{ background: BAR[b.data.color] ?? "var(--a)" }} />}
          title={b.data.title || b.data.body.split("\n")[0]} sub={b.data.title ? b.data.body.replace(/\s+/g, " ").slice(0, 90) : undefined} testId={`team-note-${b.id}`} />)}</IosGroup>
          : <p className="tf-none">{focus ? "That's the only note on the board." : ""}</p>}
        <div className="tf-board-btns">
          <button type="button" className="ios-pill is-tint" onClick={() => { setList(false); go("bulletin", "new"); }} data-testid="team-post"><Plus size={16} />Post</button>
          <button type="button" className="ios-pill" onClick={() => { setList(false); go("bulletin"); }}>The whole board<ChevronRight size={15} /></button>
        </div>
      </div> : <>
        {tab === "more" && <IosGroup>{MORE.map(([id, label]) => <IosRow key={id} title={label} onClick={() => go(id)} end={badge(id) ? String(badge(id)) : section === id ? "Open" : undefined} testId={`team-more-${id}`} />)}</IosGroup>}
        <div className="tf-page"><Suspense fallback={null}>{page}</Suspense></div>
      </>}
      <div style={{ height: 24 }} />
    </IosSheet>
    {menu && <div className="tf-menu" role="dialog" aria-label="Team" onClick={() => setMenu(false)}>
      <div className="tf-menu-card" onClick={(e) => e.stopPropagation()}>
        {teams.length > 1 && <IosGroup>{teams.map((t) => <IosRow key={t.id} title={t.name} end={t.id === teamId ? <Check size={18} color="var(--a)" /> : undefined} onClick={() => { setMenu(false); onPick(t.id); }} />)}</IosGroup>}
        <IosGroup>
          {p.lead && <IosRow lead={<Users size={20} color="var(--a)" />} title="Invite paras" onClick={() => { setMenu(false); setList(false); go("team"); }} testId="team-invite" />}
          <IosRow lead={<Plus size={20} color="var(--a)" />} title="Start or join another team" onClick={() => { setMenu(false); onNew(); }} />
        </IosGroup>
        <button type="button" className="ios-pill" style={{ alignSelf: "center" }} onClick={() => setMenu(false)}>Done</button>
      </div>
    </div>}
    <style>{TF_CSS}</style>
  </IosPage>;

  function FocusNote({ b }: { b: ParaItem<"bulletin"> }) {
    const reads = bulletinReads(b.data, team.members), mine = (b.data.readBy ?? []).includes(p.me);
    const link = bulletinOtherLinks(b.data)[0]?.url ?? FIRST_URL.exec(b.data.body)?.[0] ?? null;
    const until = b.data.until ? `until ${new Date(`${b.data.until}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}` : "until it's taken down";
    const body = b.data.body.replace(FIRST_URL, (u) => (u === link ? "" : u)).trim();
    return <>
      <span className={`tf-chip${b.data.important ? " is-red" : ""}`}>{b.data.important && <BellRing size={14} />}{b.data.important ? "Important" : "On the board"} · {until}</span>
      <h1 className="tf-title">{b.data.title || b.data.body.split("\n")[0]}</h1>
      {body && body !== b.data.title && <p className="tf-body">{body}</p>}
      <div className="tf-acts">
        {link && <a className="ios-pill is-tint" href={link} target="_blank" rel="noreferrer" data-testid="team-open-link"><Link2 size={16} />{/docs\.google\.com\/spreadsheets/.test(link) ? "Open the sheet" : /docs\.google\.com\/document/.test(link) ? "Open the doc" : "Open the link"}</a>}
        <button type="button" className="ios-pill" aria-pressed={mine} disabled={mine} onClick={() => p.act(() => p.api.update<"bulletin">(b.id, { read: true } as any), "Marked read.")} data-testid="team-mark-read"><Check size={16} />{mine ? "Read" : "Mark read"}</button>
      </div>
      <p className="tf-meta">{p.nameOf(b.createdBy)} · {new Date(b.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })} · read by {reads.read} of {reads.of}</p>
    </>;
  }
}

const TF_CSS = `
.ios .tf-round{width:32px;height:32px;border-radius:16px;display:grid;place-items:center;background:var(--fill);color:var(--a)}
.ios .tf-focus{padding:8px 20px 0;display:flex;flex-direction:column;align-items:flex-start;gap:12px;min-height:280px}
.ios .tf-chip{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 12px;border-radius:14px;background:var(--fill);color:var(--sec);font-size:14px;font-weight:600}
.ios .tf-chip.is-red{background:color-mix(in srgb,var(--red) 14%,transparent);color:var(--red)}
.ios .tf-kicker{font-size:15px;color:var(--sec);margin:0}
.ios .tf-title{margin:0;font-size:32px;line-height:1.12;font-weight:800;letter-spacing:-.4px;color:var(--label)}
.ios .tf-body{margin:0;font-size:19px;line-height:1.42;color:var(--sec);white-space:pre-line;word-break:break-word}
.ios .tf-acts{display:flex;gap:8px;flex-wrap:wrap}
.ios .tf-acts .ios-pill{height:36px;padding:0 14px!important;text-decoration:none}
.ios .tf-meta{margin:0;font-size:14px;color:var(--ter)}
.ios .tf-bar{width:4px;height:36px;border-radius:2px;display:block}
.ios .tf-none{padding:16px;color:var(--sec);font-size:15px}
.ios .tf-board-btns{display:flex;gap:8px;padding:12px 16px 0}
.ios .tf-page{padding:8px 16px 0}
.ios .tf-badge{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--red);color:#fff;font-size:11px;font-weight:700;vertical-align:1px}
.tf-menu{position:fixed;inset:0;z-index:95;background:rgba(0,0,0,.4);display:flex;align-items:flex-end;justify-content:center}
.ios .tf-menu-card{width:100%;max-width:520px;background:var(--bg);border-radius:22px 22px 0 0;padding:16px 0 calc(24px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:12px}
`;
