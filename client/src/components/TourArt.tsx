// The animated pictures in the Todo Super App tour (AppWalkthrough.tsx): one small looping scene per step,
// drawn in HTML and CSS (no image files), so each idea is shown rather than explained. Calm and short;
// people who asked for less motion see the scene standing still.
import type { ReactNode } from "react";
import { Bell, BookOpen, CalendarDays, Check, Home, LayoutGrid, ListChecks, MoreHorizontal, Palette, Plus, Search, Sparkles, User } from "lucide-react";

const CSS = `
.ta{position:relative;height:150px;border-radius:22px;overflow:hidden;background:linear-gradient(160deg,var(--t1),var(--t2));color:#fff}
.ta *{box-sizing:border-box}
.ta-phone{position:absolute;left:50%;top:14px;width:118px;height:150px;margin-left:-59px;border-radius:22px;background:#fff;box-shadow:0 12px 30px -10px rgba(0,0,0,.45);overflow:hidden;color:#1e1b33}
.ta-bar{position:absolute;left:8px;right:8px;bottom:8px;height:24px;border-radius:12px;background:#1e1b33;display:flex;align-items:center;justify-content:space-around;color:#fff}
.ta-bar svg{width:12px;height:12px}
.ta-hi{position:absolute;bottom:10px;width:20px;height:20px;border-radius:8px;background:rgba(255,255,255,.28);animation:ta-hop 4s ease-in-out infinite}
@keyframes ta-hop{0%,15%{left:13px}25%,40%{left:35px}50%,65%{left:57px}75%,90%{left:80px}100%{left:13px}}
.ta-line{height:8px;border-radius:4px;background:#e7e5f2;margin:8px 10px 0}
.ta-pill{position:absolute;left:50%;top:40px;width:180px;height:44px;margin-left:-90px;border-radius:22px;background:rgba(255,255,255,.22);display:flex;align-items:center;padding:4px}
.ta-pill span{position:relative;z-index:1;flex:1;text-align:center;font:700 14px/36px system-ui}
.ta-knob{position:absolute;top:4px;left:4px;width:86px;height:36px;border-radius:18px;background:#fff;animation:ta-slide 3.2s ease-in-out infinite}
@keyframes ta-slide{0%,40%{transform:translateX(0)}50%,90%{transform:translateX(86px)}100%{transform:translateX(0)}}
.ta-pill .on1{animation:ta-c1 3.2s infinite}.ta-pill .on2{animation:ta-c2 3.2s infinite}
@keyframes ta-c1{0%,40%{color:#1e1b33}50%,90%{color:#fff}100%{color:#1e1b33}}@keyframes ta-c2{0%,40%{color:#fff}50%,90%{color:#1e1b33}100%{color:#fff}}
.ta-pill3{position:absolute;left:50%;top:44px;width:270px;height:44px;margin-left:-135px;border-radius:22px;background:rgba(255,255,255,.22);display:flex;align-items:center;padding:4px}
.ta-pill3 span{position:relative;z-index:1;flex:1;text-align:center;font:700 13px/36px system-ui;color:#fff}
.ta-knob3{position:absolute;top:4px;left:4px;width:87px;height:36px;border-radius:18px;background:#fff;animation:ta-slide3 4.8s ease-in-out infinite}
@keyframes ta-slide3{0%,26%{transform:translateX(0)}33%,59%{transform:translateX(87px)}66%,92%{transform:translateX(174px)}100%{transform:translateX(0)}}
.ta-pill3 .h1{animation:ta-h1 4.8s infinite}.ta-pill3 .h2{animation:ta-h2 4.8s infinite}.ta-pill3 .h3{animation:ta-h3 4.8s infinite}
@keyframes ta-h1{0%,26%{color:#1e1b33}33%,92%{color:#fff}100%{color:#1e1b33}}
@keyframes ta-h2{0%,26%{color:#fff}33%,59%{color:#1e1b33}66%,100%{color:#fff}}
@keyframes ta-h3{0%,59%{color:#fff}66%,92%{color:#1e1b33}100%{color:#fff}}
.ta-plus{position:absolute;left:50%;bottom:16px;width:40px;height:40px;margin-left:-20px;border-radius:20px;background:#fff;color:#1e1b33;display:grid;place-items:center;animation:ta-pulse 2.6s ease-in-out infinite}
@keyframes ta-pulse{0%,100%{transform:scale(1)}20%{transform:scale(.86)}30%{transform:scale(1.08)}}
.ta-card{position:absolute;left:50%;top:22px;width:200px;margin-left:-100px;border-radius:14px;background:#fff;color:#1e1b33;padding:10px 12px;font:600 13px/1.3 system-ui;display:flex;gap:8px;align-items:center;animation:ta-pop 2.6s ease-in-out infinite}
@keyframes ta-pop{0%,25%{opacity:0;transform:translateY(14px) scale(.96)}35%,85%{opacity:1;transform:none}100%{opacity:0}}
.ta-type{overflow:hidden;white-space:nowrap;animation:ta-typing 2.6s steps(22) infinite;width:0}
@keyframes ta-typing{0%,30%{width:0}70%,100%{width:150px}}
.ta-grid{position:absolute;left:50%;top:22px;width:168px;margin-left:-84px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.ta-tile{aspect-ratio:1;border-radius:11px;background:rgba(255,255,255,.25)}
.ta-tile.new{background:#fff;color:var(--t2);display:grid;place-items:center;animation:ta-in 3s ease-in-out infinite}
@keyframes ta-in{0%,30%{transform:scale(0)}42%{transform:scale(1.15)}50%,100%{transform:scale(1)}}
.ta-tile svg{width:16px;height:16px}
.ta-w{position:absolute;width:76px;height:44px;border-radius:12px;background:#fff;color:#1e1b33;font:700 11px/44px system-ui;text-align:center}
.ta-w.a{left:calc(50% - 82px);top:24px;animation:ta-swapA 3.6s ease-in-out infinite}
.ta-w.b{left:calc(50% + 6px);top:24px;background:rgba(255,255,255,.85);animation:ta-swapB 3.6s ease-in-out infinite}
@keyframes ta-swapA{0%,30%{transform:none}45%{transform:translate(44px,-8px) rotate(4deg);box-shadow:0 14px 24px -8px rgba(0,0,0,.4)}60%,100%{transform:translateX(88px)}}
@keyframes ta-swapB{0%,30%{transform:none}60%,100%{transform:translateX(-88px)}}
.ta-dots{position:absolute;left:50%;bottom:22px;margin-left:-60px;display:flex;gap:8px}
.ta-dots i{width:16px;height:16px;border-radius:8px;display:block;animation:ta-dot 3s ease-in-out infinite}
@keyframes ta-dot{0%,100%{transform:scale(1)}50%{transform:scale(1.35)}}
.ta-fly{position:absolute;top:56px;width:38px;height:38px;border-radius:11px;background:#fff;display:grid;place-items:center}
.ta-fly svg{width:20px;height:20px}
.ta-fly.l{left:16%;color:#0a84ff;animation:ta-flyL 3s ease-in-out infinite}.ta-fly.r{right:16%;color:#f59e0b;animation:ta-flyR 3s ease-in-out infinite}
@keyframes ta-flyL{0%,20%{transform:none;opacity:1}60%{transform:translateX(70px) scale(.5);opacity:0}100%{opacity:0}}
@keyframes ta-flyR{0%,20%{transform:none;opacity:1}60%{transform:translateX(-70px) scale(.5);opacity:0}100%{opacity:0}}
.ta-note{position:absolute;left:50%;top:-60px;width:210px;margin-left:-105px;border-radius:14px;background:rgba(255,255,255,.96);color:#1e1b33;padding:9px 11px;font:600 12px/1.3 system-ui;display:flex;gap:8px;align-items:center;animation:ta-drop 3.4s ease-in-out infinite}
.ta-note b{display:block;font-size:11px;color:#6b6879;font-weight:600}
@keyframes ta-drop{0%,15%{transform:translateY(0)}30%,80%{transform:translateY(84px)}95%,100%{transform:translateY(0)}}
.ta-split{position:absolute;left:50%;top:14px;width:96px;height:122px;margin-left:-48px;border-radius:18px;background:#1e1b33;padding:5px;display:flex;flex-direction:column;gap:5px}
.ta-split i{flex:1;border-radius:12px;display:grid;place-items:center;font:700 10px system-ui;font-style:normal;color:#1e1b33}
.ta-split i:first-child{background:#fff;animation:ta-grow1 3.4s ease-in-out infinite}.ta-split i:last-child{background:#ede9fe;animation:ta-grow2 3.4s ease-in-out infinite}
@keyframes ta-grow1{0%,20%{flex:1 1 100%}40%,85%{flex:1 1 0}100%{flex:1 1 100%}}
@keyframes ta-grow2{0%,20%{flex:0 0 0;opacity:0}40%,85%{flex:1 1 0;opacity:1}100%{flex:0 0 0;opacity:0}}
.ta-big{position:absolute;left:50%;top:50%;width:66px;height:66px;margin:-33px 0 0 -33px;border-radius:22px;background:#fff;color:var(--t2);display:grid;place-items:center;animation:ta-pulse 2.4s ease-in-out infinite}
.ta-big svg{width:34px;height:34px}
.ta-spark{position:absolute;width:8px;height:8px;border-radius:4px;background:#fff;opacity:.8;animation:ta-twinkle 2.2s ease-in-out infinite}
@keyframes ta-twinkle{0%,100%{opacity:.15;transform:scale(.6)}50%{opacity:.95;transform:scale(1.2)}}
.ta-bar6{position:absolute;left:6px;right:6px;bottom:7px;height:26px;border-radius:13px;background:#1e1b33;display:grid;grid-template-columns:repeat(6,1fr);align-items:center;justify-items:center;color:#fff}
.ta-bar6 svg{width:11px;height:11px}
.ta-bar6 .qa{width:18px;height:18px;border-radius:9px;background:var(--t1);display:grid;place-items:center}
.ta-hi6{position:absolute;bottom:9px;width:16px;height:22px;border-radius:8px;background:rgba(255,255,255,.3);animation:ta-hop6 6s cubic-bezier(.32,.72,0,1) infinite}
@keyframes ta-hop6{0%,12%{left:12px}16%,28%{left:30px}32%,44%{left:51px}48%,60%{left:69px}64%,76%{left:87px}80%,96%{left:106px}100%{left:12px}}
.ta-list{position:absolute;left:50%;top:18px;width:190px;margin-left:-95px;border-radius:14px;background:#fff;color:#1e1b33;padding:9px 11px;font:600 12px/1.25 system-ui;box-shadow:0 14px 30px -12px rgba(0,0,0,.45)}
.ta-list .r{display:flex;align-items:center;gap:7px;margin-top:6px}.ta-list .r:first-of-type{margin-top:8px}
.ta-list .r i{width:12px;height:12px;border-radius:6px;border:1.5px solid #c9c6d8;display:block}
.ta-list .r i.ok{background:#16a34a;border-color:#16a34a}
.ta-list .t{display:flex;align-items:center;justify-content:space-between;font-weight:800}
.ta-av{display:flex}.ta-av span{width:18px;height:18px;border-radius:9px;border:2px solid #fff;margin-left:-6px;display:grid;place-items:center;font:800 8px system-ui;color:#fff;animation:ta-join 4.2s cubic-bezier(.32,.72,0,1) infinite}
.ta-av span:nth-child(2){animation-delay:.25s}.ta-av span:nth-child(3){animation-delay:.5s}
@keyframes ta-join{0%,12%{transform:scale(0);opacity:0}24%,88%{transform:scale(1);opacity:1}100%{transform:scale(0);opacity:0}}
.ta-chip{position:absolute;left:50%;bottom:14px;margin-left:-38px;width:76px;height:24px;border-radius:12px;background:rgba(255,255,255,.95);color:var(--t2);font:800 11px/24px system-ui;text-align:center;animation:ta-in 4.2s cubic-bezier(.32,.72,0,1) infinite}
.ta-on{position:absolute;left:50%;bottom:14px;width:132px;height:28px;margin-left:-66px;border-radius:14px;background:rgba(255,255,255,.22);display:flex;padding:3px}
.ta-on span{position:relative;z-index:1;flex:1;text-align:center;font:700 11px/22px system-ui;color:#fff}
.ta-on .k{position:absolute;top:3px;left:3px;width:63px;height:22px;border-radius:11px;background:#fff;animation:ta-onoff 4s cubic-bezier(.32,.72,0,1) infinite}
@keyframes ta-onoff{0%,40%{transform:none}50%,90%{transform:translateX(63px)}100%{transform:none}}
.ta-on .a{animation:ta-c1 4s infinite}.ta-on .b{animation:ta-c2 4s infinite}
.ta-ai{top:42%!important}
.ta-chk{position:absolute;left:50%;top:50%;width:76px;height:76px;margin:-38px 0 0 -38px}
.ta-chk circle{fill:#fff;transform-origin:38px 38px;animation:ta-chk-pop 3.2s cubic-bezier(.32,.72,0,1) infinite}
.ta-chk path{fill:none;stroke:var(--t2);stroke-width:6;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:60;stroke-dashoffset:60;animation:ta-chk-draw 3.2s cubic-bezier(.32,.72,0,1) infinite}
@keyframes ta-chk-pop{0%{transform:scale(.4);opacity:0}14%{transform:scale(1.08);opacity:1}22%,92%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:0}}
@keyframes ta-chk-draw{0%,16%{stroke-dashoffset:60}36%,92%{stroke-dashoffset:0}100%{stroke-dashoffset:0}}
.ta-burst{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:3px;background:#fff;opacity:0;animation:ta-burst 3.2s cubic-bezier(.2,.8,.2,1) infinite}
@keyframes ta-burst{0%,16%{opacity:0;transform:rotate(var(--a)) translateY(0)}22%{opacity:1}44%,100%{opacity:0;transform:rotate(var(--a)) translateY(-58px)}}
@media (prefers-reduced-motion:reduce){.ta *{animation:none!important}.ta-chk path{stroke-dashoffset:0}.ta-chip,.ta-av span{transform:none;opacity:1}.ta-note{transform:translateY(84px)}.ta-card,.ta-tile.new{opacity:1;transform:none}.ta-type{width:150px}}
`;

const sparks = (n = 6) => Array.from({ length: n }, (_, i) => <span key={i} className="ta-spark" style={{ left: `${10 + ((i * 37) % 80)}%`, top: `${12 + ((i * 53) % 70)}%`, animationDelay: `${i * 0.35}s` }} />);

export function TourArt({ id, tint }: { id: string; tint: string }) {
  let scene: ReactNode;
  switch (id) {
    case "welcome": scene = <><div className="ta-pill3"><div className="ta-knob3" /><span className="h1">LifeHub</span><span className="h2">FamilyHub</span><span className="h3">WorkHub</span></div>{sparks(5)}</>; break;
    // Ari's Online | Offline switch (Dec 23, 2026): it keeps working with no signal.
    case "ai": scene = <><div className="ta-big ta-ai"><Sparkles /></div><div className="ta-on"><span className="k" /><span className="a">Online</span><span className="b">Offline</span></div>{sparks(7)}</>; break;
    // The phone's tab bar as it is (Dec 21, 2026): Home, Tasks, the Quick add circle, Plugins, AI and You.
    case "tabs": scene = <div className="ta-phone" style={{ width: 132, marginLeft: -66 }}><div className="ta-line" style={{ width: "60%" }} /><div className="ta-line" /><div className="ta-line" style={{ width: "75%" }} />
      <div className="ta-bar6"><Home /><ListChecks /><span className="qa"><Plus /></span><LayoutGrid /><Sparkles /><User /></div><span className="ta-hi6" /></div>; break;
    case "share": scene = <><div className="ta-list"><div className="t">Weekend groceries<span className="ta-av"><span style={{ background: "#f97316" }}>M</span><span style={{ background: "#0ea5e9" }}>J</span><span style={{ background: "#8b5cf6" }}>T</span></span></div>
      <div className="r"><i className="ok" />Eggs and milk</div><div className="r"><i />Pancake mix</div></div><span className="ta-chip">Shared</span></>; break;
    case "add": scene = <><div className="ta-card"><Check size={16} color="#16a34a" /><span className="ta-type">Dentist tomorrow 3pm</span></div><div className="ta-plus"><Plus size={22} /></div></>; break;
    case "gallery": scene = <div className="ta-grid">{Array.from({ length: 8 }, (_, i) => i === 5 ? <span key={i} className="ta-tile new"><Sparkles /></span> : <span key={i} className="ta-tile" />)}</div>; break;
    case "customize": scene = <><span className="ta-w a">Calendar</span><span className="ta-w b">To-dos</span>
      <div className="ta-dots">{["#f87171", "#fbbf24", "#34d399", "#a78bfa"].map((c, i) => <i key={c} style={{ background: c, animationDelay: `${i * 0.3}s` }} />)}<Palette size={16} style={{ marginLeft: 4 }} /></div></>; break;
    case "connect": scene = <><span className="ta-fly l"><CalendarDays /></span><span className="ta-fly r"><ListChecks /></span><div className="ta-big" style={{ width: 54, height: 54, margin: "-27px 0 0 -27px" }}><Sparkles /></div></>; break;
    case "notify": scene = <><div className="ta-note"><Bell size={18} color="#e11d48" /><span><b>Todo Super App · now</b>Soccer practice in 30 min</span></div>{sparks(4)}</>; break;
    case "split": scene = <div className="ta-split"><i>LifeHub</i><i>WorkHub</i></div>; break;
    case "arise": scene = <><div className="ta-big"><BookOpen /></div>{sparks(6)}</>; break;
    case "done": scene = <><svg className="ta-chk" viewBox="0 0 76 76"><circle cx="38" cy="38" r="34" /><path d="M24 39l9 9 19-20" /></svg>
      {Array.from({ length: 10 }, (_, k) => <span key={k} className="ta-burst" style={{ ["--a" as string]: `${k * 36}deg` }} />)}{sparks(6)}</>; break;
    case "search": scene = <div className="ta-big"><Search /></div>; break;
    default: scene = <><div className="ta-big"><MoreHorizontal /></div>{sparks(4)}</>;
  }
  return <div className="ta" aria-hidden style={{ ["--t1" as string]: tint, ["--t2" as string]: `color-mix(in srgb, ${tint} 60%, #000)` }} data-testid={`tour-art-${id}`}><style>{CSS}</style>{scene}</div>;
}
