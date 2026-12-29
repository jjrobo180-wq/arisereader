// Mini app: Focus Timer (Dec 28, 2026). A focus and break timer with today's count and a week of history, kept with
// window.arise (its own saved data only). A single HTML page, as shared/webPlugins.ts describes.
export const FOCUS_TIMER = {
  app: { id: "focus-timer", name: "Focus Timer", tagline: "Work in focused blocks, rest, repeat.", description: "A focus timer with breaks: pick 15, 25 or 50 minutes, take a short break after each block, and see how many you've done today and this week. Works offline.", category: "Productivity", tier: "mini", shelf: "Work & planning", features: ["15, 25 or 50 minute focus blocks", "A short break after each one", "Today's count and a week of history", "Works offline"], icon: "Timer", color: "#e2553b", version: 1, age: "4+", hubs: ["life", "work", "family"], added: "2026-12-28" },
  html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Focus Timer</title>
<style>
:root{color-scheme:light dark;--bg:#fbf7f4;--card:#fff;--ink:#1d1b1a;--sub:#6e6763;--line:#ece5df;--acc:#e2553b;--rest:#2f9e75}
@media (prefers-color-scheme:dark){:root{--bg:#141212;--card:#1e1b1a;--ink:#f3efec;--sub:#a59d98;--line:#2c2826}}
*{box-sizing:border-box}body{margin:0;font:16px/1.4 -apple-system,system-ui,sans-serif;background:var(--bg);color:var(--ink);padding:20px 18px 32px;-webkit-user-select:none;user-select:none}
.wrap{max-width:420px;margin:0 auto}h1{font-size:22px;margin:0 0 4px}p.sub{margin:0 0 18px;color:var(--sub);font-size:14px}
.dial{position:relative;width:260px;height:260px;margin:8px auto 18px}svg{transform:rotate(-90deg)}.time{position:absolute;inset:0;display:grid;place-items:center;text-align:center}
.time b{font-size:54px;font-variant-numeric:tabular-nums;letter-spacing:-.02em;display:block}.time span{font-size:13px;color:var(--sub);text-transform:uppercase;letter-spacing:.12em;font-weight:700}
.row{display:flex;gap:8px;justify-content:center;margin-bottom:14px}button{font:inherit;border:0;border-radius:999px;padding:10px 18px;font-weight:700;cursor:pointer}
.chip{background:var(--card);color:var(--ink);box-shadow:0 0 0 1px var(--line)}.chip[aria-pressed=true]{background:var(--ink);color:var(--bg)}
.go{background:var(--acc);color:#fff;min-width:130px;font-size:17px;padding:13px 22px}.ghost{background:var(--card);color:var(--ink);box-shadow:0 0 0 1px var(--line)}
.card{background:var(--card);border-radius:18px;box-shadow:0 0 0 1px var(--line);padding:14px 16px;margin-top:18px}.card h2{font-size:15px;margin:0 0 10px}
.week{display:flex;gap:6px;align-items:flex-end;height:84px}.bar{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;color:var(--sub)}.bar i{display:block;width:100%;border-radius:6px;background:var(--acc);min-height:3px}
.big{font-size:28px;font-weight:800}
</style></head><body><div class="wrap">
<h1>Focus Timer</h1><p class="sub">Work in focused blocks, then take a short break.</p>
<div class="row" role="group" aria-label="Focus length"><button class="chip" data-m="15">15 min</button><button class="chip" data-m="25">25 min</button><button class="chip" data-m="50">50 min</button></div>
<div class="dial"><svg width="260" height="260" viewBox="0 0 260 260" aria-hidden="true"><circle cx="130" cy="130" r="116" fill="none" stroke="var(--line)" stroke-width="14"/><circle id="arc" cx="130" cy="130" r="116" fill="none" stroke="var(--acc)" stroke-width="14" stroke-linecap="round" stroke-dasharray="728.85" stroke-dashoffset="0"/></svg>
<div class="time"><div><b id="clock" aria-live="polite">25:00</b><span id="mode">Focus</span></div></div></div>
<div class="row"><button class="go" id="go">Start</button><button class="ghost" id="reset">Reset</button></div>
<div class="card"><h2>Today</h2><div class="big" id="today">0 blocks</div><div class="sub" id="mins" style="color:var(--sub);font-size:14px">0 minutes focused</div></div>
<div class="card"><h2>This week</h2><div class="week" id="week"></div></div>
</div>
<script>
var len=25,left=25*60,mode="focus",timer=null,endAt=0,log={};
var $=function(i){return document.getElementById(i)},C=728.85;
function day(d){d=d||new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function total(){return (mode==="focus"?len:(len>=50?10:5))*60}
function draw(){var m=Math.floor(left/60),s=left%60;$("clock").textContent=m+":"+String(s).padStart(2,"0");$("mode").textContent=mode==="focus"?"Focus":"Break";
$("arc").style.stroke=mode==="focus"?"var(--acc)":"var(--rest)";$("arc").setAttribute("stroke-dashoffset",String(C*(1-left/total())));
document.querySelectorAll(".chip").forEach(function(b){b.setAttribute("aria-pressed",String(Number(b.dataset.m)===len))});$("go").textContent=timer?"Pause":(left<total()?"Resume":"Start");
var t=log[day()]||{n:0,m:0};$("today").textContent=t.n+(t.n===1?" block":" blocks");$("mins").textContent=t.m+" minutes focused";
var w=$("week");w.innerHTML="";var max=1,days=[];for(var i=6;i>=0;i--){var d=new Date();d.setDate(d.getDate()-i);var k=day(d);days.push([d,(log[k]||{n:0}).n]);}
days.forEach(function(x){max=Math.max(max,x[1])});days.forEach(function(x){var b=document.createElement("div");b.className="bar";b.innerHTML='<i style="height:'+Math.round(60*x[1]/max)+'px"></i>'+"SMTWTFS"[x[0].getDay()];b.title=x[1]+" blocks";w.appendChild(b)});}
function tick(){left=Math.max(0,Math.round((endAt-Date.now())/1000));if(left<=0){clearInterval(timer);timer=null;done();}draw();}
function done(){if(mode==="focus"){var k=day();log[k]=log[k]||{n:0,m:0};log[k].n++;log[k].m+=len;var keep={};Object.keys(log).sort().slice(-60).forEach(function(x){keep[x]=log[x]});log=keep;arise.set("log",log);arise.toast("Nice work. Time for a break.");mode="break";}
else{arise.toast("Break's over. Ready to focus?");mode="focus";}left=total();}
$("go").onclick=function(){if(timer){clearInterval(timer);timer=null;draw();return;}endAt=Date.now()+left*1000;timer=setInterval(tick,250);draw();};
$("reset").onclick=function(){clearInterval(timer);timer=null;mode="focus";left=total();draw();};
document.querySelectorAll(".chip").forEach(function(b){b.onclick=function(){len=Number(b.dataset.m);arise.set("len",len);if(!timer){mode="focus";left=total();}draw();}});
Promise.all([arise.get("log"),arise.get("len")]).then(function(r){if(r[0]&&typeof r[0]==="object")log=r[0];if([15,25,50].indexOf(r[1])>=0)len=r[1];left=total();draw();});
draw();
</script></body></html>`,
};
