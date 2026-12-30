// The page a Family Safety link opens (server/familySafety.ts, GET /where/:token), with no app and no sign-in (the
// owner, Dec 29, 2026: "send a message with link & the person receiving shouldn't have to log in"). It shows where the
// person who sent the link is on a real map (OpenStreetMap), and lets the one who opened it share where they are back,
// while the page is open. Everything it needs is inside the page; it only talks to this server (and the map pictures).
// The link's secret stays out of the page's text: the script reads it from the address.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function linkPage(_token: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc("Family Safety")}</title>
<style>
:root{color-scheme:light dark;--bg:#f6f7f9;--card:#fff;--ink:#14171f;--muted:#5f6675;--line:#e3e6ec;--accent:#0f766e;--danger:#be123c}
@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#181b22;--ink:#f1f3f7;--muted:#a3a9b6;--line:#2a2f3a;--accent:#2dd4bf;--danger:#fb7185}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;padding:max(16px,env(safe-area-inset-top)) 16px 32px}
main{max-width:560px;margin:0 auto}h1{font-size:26px;line-height:1.2;margin:4px 0 4px;font-weight:800}p{margin:0}
.muted{color:var(--muted)}.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:16px;margin-top:14px}
.map{position:relative;height:300px;overflow:hidden;border-radius:16px;background:#dfe5ea;touch-action:none}
.map img.t{position:absolute;width:256px;height:256px;user-select:none;-webkit-user-drag:none}
.pin{position:absolute;transform:translate(-50%,-50%);width:34px;height:34px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:800;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35)}
.tag{position:absolute;transform:translate(-50%,-150%);background:var(--card);color:var(--ink);font-size:12px;font-weight:700;padding:2px 8px;border-radius:99px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.2)}
.zoom{position:absolute;right:8px;top:8px;display:flex;flex-direction:column;gap:6px}.zoom button{width:38px;height:38px;border-radius:12px;border:0;background:var(--card);color:var(--ink);font-size:20px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.25)}
.credit{position:absolute;right:6px;bottom:4px;font-size:10px;background:rgba(255,255,255,.8);color:#333;padding:1px 5px;border-radius:6px}.credit a{color:#333}
.btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;border-radius:16px;border:0;font:inherit;font-weight:800;cursor:pointer;text-decoration:none}
.primary{background:var(--accent);color:#fff}.ghost{background:transparent;color:var(--ink);border:1px solid var(--line)}.row{display:flex;gap:10px;margin-top:12px}.row>*{flex:1}
.status{display:flex;gap:10px;align-items:center;font-weight:700}.dot{width:12px;height:12px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 5px color-mix(in srgb,var(--accent) 25%,transparent);flex:none}
.err{color:var(--danger);font-weight:700;margin-top:10px}
.person{display:flex;gap:12px;align-items:center}.av{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:800;font-size:18px;flex:none}
.pills{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.pill{font-size:12px;font-weight:700;padding:3px 9px;border-radius:99px;background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--ink)}
.pill.low{background:color-mix(in srgb,#f59e0b 25%,transparent)}.pill.sos{background:var(--danger);color:#fff}
.dir{margin-left:auto;flex:none;padding:10px 14px;border-radius:14px;border:1px solid var(--line);color:var(--ink);text-decoration:none;font-weight:800;font-size:14px}
</style></head><body><main>
<p class="muted" id="eyebrow">Family Safety</p>
<h1 id="title">Loading…</h1>
<p class="muted" id="sub"></p>
<div id="people"></div>
<div class="card" id="mapCard" hidden><div class="map" id="map"><div class="zoom"><button type="button" id="zin" aria-label="Zoom in">+</button><button type="button" id="zout" aria-label="Zoom out">−</button></div><span class="credit">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a></span></div>
</div>
<div class="card" id="shareCard" hidden>
<p id="shareText" style="font-weight:700"></p>
<div class="row"><button type="button" class="btn primary" id="share">Share where I am</button></div>
<p class="err" id="err" hidden></p></div>
<p class="muted" style="font-size:13px;margin-top:18px">Your location is shared only after you tap Share, only with the person who sent this link, and only while this page is open. Close the page or tap Stop to stop.</p>
</main><script>
(function(){
var token=location.pathname.split("/").pop()||"", api="/api/safety-link/"+encodeURIComponent(token), $=function(i){return document.getElementById(i)};
var data=null, zoomAdj=0, watch=null, sending=false, lastSent=0, mine=null, battery=null, COLORS=["#0f766e","#7c3aed","#e11d48","#ea580c","#2563eb","#ca8a04"];
try{if(navigator.getBattery)navigator.getBattery().then(function(b){battery=b})}catch(e){}
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function people(){return data&&Array.isArray(data.people)?data.people:(data&&data.them?[{name:data.from,sender:true,sharing:true,lat:data.them.lat,lng:data.them.lng,at:data.them.at}]:[])}
function ago(t,now){var s=Math.max(0,Math.round((now-t)/1000));if(s<60)return"just now";if(s<3600)return Math.round(s/60)+" min ago";if(s<86400)return Math.round(s/3600)+" h ago";return Math.round(s/86400)+" days ago"}
function proj(lat,lng,z){var n=256*Math.pow(2,z),sin=Math.sin(lat*Math.PI/180);return{x:(lng+180)/360*n,y:(0.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*n}}
function draw(){
  var pins=[];people().forEach(function(p,i){if(p.sharing)pins.push({lat:p.lat,lng:p.lng,name:p.name.split(" ")[0],c:COLORS[i%COLORS.length]})});if(mine)pins.push({lat:mine.lat,lng:mine.lng,name:"You",c:"#14171f"});
  $("mapCard").hidden=!pins.length;if(!pins.length)return;
  var el=$("map"),W=el.clientWidth,H=el.clientHeight,z=16;
  if(pins.length>1){for(z=17;z>2;z--){var q=pins.map(function(p){return proj(p.lat,p.lng,z)}),xs=q.map(function(p){return p.x}),ys=q.map(function(p){return p.y});if(Math.max.apply(0,xs)-Math.min.apply(0,xs)<W*0.75&&Math.max.apply(0,ys)-Math.min.apply(0,ys)<H*0.7)break}}
  z=Math.max(2,Math.min(18,z+zoomAdj));
  var ps=pins.map(function(p){return proj(p.lat,p.lng,z)}),cx=ps.reduce(function(s,p){return s+p.x},0)/ps.length,cy=ps.reduce(function(s,p){return s+p.y},0)/ps.length;
  var left=cx-W/2,top=cy-H/2,n=Math.pow(2,z);
  Array.prototype.slice.call(el.querySelectorAll(".t,.pin,.tag")).forEach(function(x){x.remove()});
  for(var tx=Math.floor(left/256);tx<=Math.floor((left+W)/256);tx++)for(var ty=Math.floor(top/256);ty<=Math.floor((top+H)/256);ty++){if(ty<0||ty>=n)continue;
    var img=document.createElement("img");img.className="t";img.alt="";img.referrerPolicy="no-referrer";img.src="https://tile.openstreetmap.org/"+z+"/"+(((tx%n)+n)%n)+"/"+ty+".png";img.style.left=(tx*256-left)+"px";img.style.top=(ty*256-top)+"px";el.insertBefore(img,el.firstChild)}
  pins.forEach(function(p,i){var q=ps[i],d=document.createElement("div");d.className="pin";d.style.background=p.c;d.style.left=(q.x-left)+"px";d.style.top=(q.y-top)+"px";d.textContent=(p.name||"?").charAt(0).toUpperCase();el.appendChild(d);
    var t=document.createElement("div");t.className="tag";t.style.left=(q.x-left)+"px";t.style.top=(q.y-top)+"px";t.textContent=p.name;el.appendChild(t)});
}
function show(){
  var ps=people(),list=$("people");
  $("title").textContent=data.them?(ps.filter(function(p){return p.sharing}).length>1?"Here's where everyone is":"Here's where "+data.from+" is"):data.from+" isn't sharing right now";
  $("sub").textContent=(data.them?"":"When "+data.from+" turns on location sharing, they'll show here. ")+(data.endsAt?"This link ends at "+new Date(data.endsAt).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})+".":data.untilName?"This link ends when "+data.from+" gets to "+data.untilName+".":"");
  list.innerHTML="";
  ps.forEach(function(p,i){if(!p.sharing&&!p.sender)return;var c=el("div","card person"),av=el("div","av",(p.name||"?").charAt(0).toUpperCase());av.style.background=COLORS[i%COLORS.length];c.appendChild(av);
    var t=el("div");t.style.minWidth="0";t.appendChild(el("p",null,p.name)).style.fontWeight="800";
    t.appendChild(el("p","muted",!p.sharing?"Not sharing right now":p.driving?"Driving":p.place?"At "+p.place:"Updated "+ago(p.at,data.now)));
    var pills=el("div","pills");if(p.sos)pills.appendChild(el("span","pill sos","SOS"));
    if(p.sharing&&typeof p.battery==="number")pills.appendChild(el("span","pill"+(p.battery<=0.15?" low":""),"🔋 "+Math.round(p.battery*100)+"%"));
    if(p.sharing&&(p.driving||p.place))pills.appendChild(el("span","pill",ago(p.at,data.now)));
    if(pills.childNodes.length)t.appendChild(pills);
    if(p.info){var inf=el("div","muted");inf.style.marginTop="6px";inf.style.fontSize="14px";[["Allergies",p.info.allergies],["Medicines",p.info.meds],["Conditions",p.info.conditions],["Blood type",p.info.blood]].forEach(function(r){if(r[1])inf.appendChild(el("p",null,r[0]+": "+r[1]))});
      (p.info.contacts||[]).forEach(function(k){var q=el("p");q.appendChild(document.createTextNode("Contact: "+k.name+" "));if(k.phone){var a=el("a",null,k.phone);a.href="tel:"+k.phone.replace(/[^0-9+]/g,"");q.appendChild(a)}inf.appendChild(q)});t.appendChild(inf)}
    c.appendChild(t);
    if(p.sharing){var a=el("a","dir","Directions");a.href="https://maps.apple.com/?daddr="+p.lat+","+p.lng;a.target="_blank";a.rel="noreferrer";c.appendChild(a)}
    list.appendChild(c)});
  $("shareCard").hidden=false;
  $("shareText").textContent=watch!==null?"You're sharing where you are with "+data.from+". Keep this page open.":"Want "+data.from+" to see where you are too?";
  $("share").textContent=watch!==null?"Stop sharing":"Share where I am";$("share").className="btn "+(watch!==null?"ghost":"primary");
  draw();
}
function load(){fetch(api,{cache:"no-store"}).then(function(r){return r.json().then(function(b){if(!r.ok)throw new Error(b&&b.message||"This link isn't working.");data=b;show()})}).catch(function(e){$("title").textContent="This link isn't working";$("sub").textContent=e.message;$("shareCard").hidden=true;$("mapCard").hidden=true})}
function post(p){var now=Date.now();if(sending||now-lastSent<15000)return;sending=true;lastSent=now;
  fetch(api+"/location",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy,speed:p.coords.speed,battery:battery?battery.level:null})}).catch(function(){}).then(function(){sending=false})}
$("share").onclick=function(){
  $("err").hidden=true;lastSent=0;
  if(watch!==null){navigator.geolocation.clearWatch(watch);watch=null;mine=null;fetch(api+"/stop",{method:"POST"}).catch(function(){});show();return}
  if(!navigator.geolocation){$("err").textContent="This browser can't share a location.";$("err").hidden=false;return}
  watch=navigator.geolocation.watchPosition(function(p){mine={lat:p.coords.latitude,lng:p.coords.longitude};post(p);show()},function(e){if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;$("err").textContent=e.code===1?"Location is blocked for this page. Allow location for this website in your settings, then tap Share again.":"Your location couldn't be found. Try again.";$("err").hidden=false;show()},{enableHighAccuracy:true,maximumAge:10000,timeout:20000});
  show();
};
$("zin").onclick=function(){zoomAdj++;draw()};$("zout").onclick=function(){zoomAdj--;draw()};
window.addEventListener("resize",draw);
load();setInterval(function(){if(document.visibilityState==="visible")load()},30000);
})();
</script></body></html>`;
}
