/* The website editor (shared/siteEdits.ts, server/siteEdits.ts), Dec 22, 2026.
 * For everyone: puts the admin's saved edits on this landing page as it loads (window.__SITE_EDITS, put in by the
 * server). For an admin who opens the page with ?edit: click any words to change them, change links and pictures,
 * move, hide or add sections, then Save. Everything typed is set as plain text (textContent), never as code. */
(function () {
  "use strict";
  var DATA = window.__SITE_EDITS || null;
  if (!DATA || !DATA.page) return;
  var PAGE = DATA.page;
  var E = norm(DATA.edits);
  var EDIT = /[?&]edit(=|&|$)/.test(location.search);
  // Nothing saved and not editing: leave the page exactly as it is.
  if (!EDIT && !E.texts.length && !E.links.length && !E.images.length && !E.hidden.length && !E.order.length && !E.blocks.length) return;
  var CAND = "h1,h2,h3,h4,h5,h6,p,li,a,button,span,small,strong,b,em,i,label,figcaption,td,th,blockquote,dt,dd,summary,img";
  var LABELS = { text: "Heading and text", cta: "Call to action", features: "Three features", image: "Picture and text", banner: "Announcement bar", faq: "Questions and answers" };
  var FIELDS = { text: ["title", "body"], cta: ["title", "body", "button", "link"], features: ["title", "f1", "f1body", "f2", "f2body", "f3", "f3body"], image: ["title", "body", "image", "alt"], banner: ["body", "button", "link"], faq: ["title", "q1", "a1", "q2", "a2", "q3", "a3"] };
  var STARTERS = {
    text: { title: "A new heading", body: "Write what this section says." },
    cta: { title: "Ready to get organized?", body: "Make your free account in a minute.", button: "Get started", link: "/app#/signin?create" },
    features: { title: "Why people love it", f1: "First thing", f1body: "A line about it.", f2: "Second thing", f2body: "A line about it.", f3: "Third thing", f3body: "A line about it." },
    image: { title: "A heading for the picture", body: "A line or two about it.", image: "", alt: "" },
    banner: { body: "Something new: tell people here.", button: "See it", link: "/plugin-store/" },
    faq: { title: "Questions", q1: "A question people ask?", a1: "The answer.", q2: "Another question?", a2: "The answer.", q3: "One more?", a3: "The answer." },
  };

  function norm(e) {
    e = e || {};
    return { texts: e.texts || [], links: e.links || [], images: e.images || [], hidden: e.hidden || [], order: e.order || [], blocks: e.blocks || [] };
  }
  function pathOf(el) {
    var p = [];
    while (el && el !== document.body) { var i = 0, s = el; while ((s = s.previousElementSibling)) i++; p.unshift(i); el = el.parentElement; }
    return p.join(".");
  }
  function textOnly(el) {
    if (el.tagName === "IMG") return false;
    for (var i = 0; i < el.children.length; i++) if (el.children[i].tagName !== "BR") return false;
    return !!(el.textContent || "").trim();
  }
  function inUi(el) { return !!(el && el.closest && el.closest("[data-se-ui]")); }
  function container() { return document.querySelector("main") || document.body; }

  // 1. Mark the page as it came from the server: each piece's place and its own words.
  var all = document.body.querySelectorAll(CAND);
  for (var i = 0; i < all.length; i++) {
    var el = all[i];
    if (inUi(el)) continue;
    el.setAttribute("data-se-path", pathOf(el));
    if (el.tagName === "IMG") el.setAttribute("data-se-orig", el.getAttribute("src") || "");
    else if (textOnly(el)) el.setAttribute("data-se-orig", el.textContent);
    if (el.hasAttribute("href")) el.setAttribute("data-se-href", el.getAttribute("href") || "");
  }
  function sectionKey(el) { return el.id ? "#" + el.id : pathOf(el); }
  var kids = container().children;
  for (var k = 0; k < kids.length; k++) {
    var c = kids[k];
    if (/^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT)$/.test(c.tagName) || inUi(c)) continue;
    c.setAttribute("data-se-key", sectionKey(c));
  }
  function byPath(p) { return document.querySelector('[data-se-path="' + p + '"]'); }
  function byKey(key) { return document.querySelector('[data-se-key="' + (window.CSS && CSS.escape ? CSS.escape(key) : key) + '"]'); }
  function findText(from) {
    var list = document.querySelectorAll("[data-se-orig]");
    for (var j = 0; j < list.length; j++) if (list[j].tagName !== "IMG" && list[j].getAttribute("data-se-orig") === from) return list[j];
    return null;
  }
  function setText(el, to) { el.textContent = to; if (to.indexOf("\n") >= 0) el.style.whiteSpace = "pre-line"; }

  // 2. Put the saved edits on the page.
  function applyAll() {
    E.texts.forEach(function (t) {
      if (t.path.indexOf("~") > 0) return applyRun(t);
      var el = byPath(t.path);
      if (!el || el.getAttribute("data-se-orig") !== t.from) el = findText(t.from); // the page changed since: find the same words
      if (el && textOnly(el) || (el && el.getAttribute("data-se-orig") === t.from)) setText(el, t.to);
    });
    E.links.forEach(function (l) {
      var el = byPath(l.path);
      if (!el || el.getAttribute("data-se-href") !== l.from) el = document.querySelector('[data-se-href="' + l.from.replace(/"/g, "") + '"]');
      if (el) el.setAttribute("href", l.to);
    });
    E.images.forEach(function (m) {
      var el = byPath(m.path);
      if (el && el.tagName === "IMG") { el.setAttribute("src", m.to); el.removeAttribute("srcset"); }
    });
    E.blocks.forEach(function (b) { insertBlock(b); });
    E.hidden.forEach(function (key) { var el = byKey(key); if (el) el.setAttribute("data-se-hidden", ""); });
    if (E.order.length) { var box = container(); E.order.forEach(function (key) { var el = byKey(key); if (el && el.parentElement === box) box.appendChild(el); }); }
  }

  // One run of words inside an element ("0.4.2~0": the element's first text), for headings that mix plain and coloured words.
  function runOf(path) {
    var at = path.split("~"), el = byPath(at[0]);
    var n = el && el.childNodes[Number(at[1])];
    return n && n.nodeType === 3 ? n : null;
  }
  function applyRun(t) {
    var n = runOf(t.path);
    if (!n || n.nodeValue !== t.from) n = findRun(t.from);
    if (n) { n.__seOrig = t.from; n.nodeValue = t.to; }
  }
  function findRun(from) {
    var w = document.createTreeWalker(container(), NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) if (n.nodeValue === from && !inUi(n.parentElement)) return n;
    return null;
  }

  // Ready-made sections. Every field is set with textContent.
  function make(tag, cls, field, b) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (field) { el.setAttribute("data-se-field", field); el.textContent = b.fields[field] || ""; if ((b.fields[field] || "").indexOf("\n") >= 0) el.style.whiteSpace = "pre-line"; if (!b.fields[field]) el.setAttribute("data-se-empty", ""); }
    return el;
  }
  function renderBlock(b) {
    var s = document.createElement("section");
    s.className = "se-blk se-t-" + (b.theme || "light") + " se-k-" + b.type;
    s.setAttribute("data-se-key", "b:" + b.id);
    s.setAttribute("data-se-block", b.id);
    var inner = document.createElement("div"); inner.className = "se-in"; s.appendChild(inner);
    var add = function (el) { inner.appendChild(el); return el; };
    if (b.type === "text") { add(make("h2", "", "title", b)); add(make("p", "", "body", b)); }
    else if (b.type === "cta") { add(make("h2", "", "title", b)); add(make("p", "", "body", b)); var a = add(make("a", "se-btn", "button", b)); a.setAttribute("href", b.fields.link || "#"); }
    else if (b.type === "features") {
      add(make("h2", "", "title", b));
      var g = add(document.createElement("div")); g.className = "se-grid";
      ["1", "2", "3"].forEach(function (n) { var card = document.createElement("div"); card.className = "se-card"; card.appendChild(make("h3", "", "f" + n, b)); card.appendChild(make("p", "", "f" + n + "body", b)); g.appendChild(card); });
    }
    else if (b.type === "image") {
      inner.classList.add("se-split");
      var fig = add(document.createElement("div")); fig.className = "se-pic"; fig.setAttribute("data-se-field-image", "");
      if (b.fields.image) { var im = document.createElement("img"); im.src = b.fields.image; im.alt = b.fields.alt || ""; fig.appendChild(im); }
      else fig.textContent = EDIT ? "Click to add a picture" : "";
      var tx = add(document.createElement("div")); tx.appendChild(make("h2", "", "title", b)); tx.appendChild(make("p", "", "body", b));
    }
    else if (b.type === "banner") { inner.classList.add("se-row"); add(make("p", "", "body", b)); var a2 = add(make("a", "se-btn", "button", b)); a2.setAttribute("href", b.fields.link || "#"); }
    else if (b.type === "faq") {
      add(make("h2", "", "title", b));
      ["1", "2", "3"].forEach(function (n) { var d = document.createElement("details"); d.open = EDIT; d.appendChild(make("summary", "", "q" + n, b)); d.appendChild(make("p", "", "a" + n, b)); inner.appendChild(d); });
    }
    return s;
  }
  function insertBlock(b) {
    var el = renderBlock(b), box = container(), after = b.after ? byKey(b.after) : null;
    if (after && after.parentElement === box) box.insertBefore(el, after.nextSibling); else box.appendChild(el);
    return el;
  }

  var css = document.createElement("style");
  css.setAttribute("data-se-ui", "");
  css.textContent = [
    "[data-se-hidden]{display:none!important}",
    ".se-blk{padding:72px 24px;font-family:Inter,-apple-system,system-ui,sans-serif}",
    ".se-blk .se-in{max-width:1080px;margin:0 auto}",
    ".se-blk h2{margin:0 0 12px;font-size:clamp(28px,4vw,44px);line-height:1.1;font-weight:800;letter-spacing:-.02em}",
    ".se-blk h3{margin:0 0 6px;font-size:19px;font-weight:700}",
    ".se-blk p{margin:0 0 12px;font-size:17px;line-height:1.55;opacity:.85;max-width:720px}",
    ".se-t-light{background:#fff;color:#14131a}.se-t-dark{background:#0f0e17;color:#f5f5f7}.se-t-violet{background:linear-gradient(135deg,#6d28d9,#4f46e5);color:#fff}.se-t-warm{background:#fff7ed;color:#1c1917}",
    ".se-btn{display:inline-flex;align-items:center;min-height:48px;padding:0 22px;border-radius:999px;background:#5b4fe0;color:#fff!important;font-weight:700;text-decoration:none;margin-top:8px}",
    ".se-t-violet .se-btn{background:#fff;color:#4c1d95!important}",
    ".se-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-top:20px}",
    ".se-card{padding:22px;border-radius:18px;background:rgba(127,127,127,.08)}",
    ".se-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:32px;align-items:center}",
    ".se-pic{min-height:220px;border-radius:20px;overflow:hidden;background:rgba(127,127,127,.12);display:grid;place-items:center;font-weight:600;opacity:.9}",
    ".se-pic img{width:100%;height:100%;object-fit:cover;display:block}",
    ".se-k-banner{padding:16px 24px}.se-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px 20px;text-align:center}.se-row p{margin:0}.se-row .se-btn{margin:0}",
    ".se-k-faq details{border-top:1px solid rgba(127,127,127,.25);padding:14px 0}.se-k-faq summary{cursor:pointer;font-weight:700;font-size:17px}",
  ].join("\n");
  document.head.appendChild(css);
  if (!EDIT) { var empty = "[data-se-empty]{display:none!important}"; css.textContent += "\n" + empty; }

  applyAll();
  if (!EDIT) return;

  // 3. The editor (?edit).
  function token() {
    try {
      var m = /(?:^|;\s*)arise_session=([^;]+)/.exec(document.cookie);
      var raw = (m && decodeURIComponent(m[1])) || localStorage.getItem("arise_session_backup");
      return raw ? JSON.parse(atob(raw)).token || null : null;
    } catch (e) { return null; }
  }
  var TOKEN = token(), BASE, dirty = false;
  function api(method, path, body) {
    return fetch(path, { method: method, credentials: "include", headers: Object.assign({ "Content-Type": "application/json" }, TOKEN ? { Authorization: "Bearer " + TOKEN } : {}), body: body ? JSON.stringify(body) : undefined, cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d.__ok = r.ok; d.__status = r.status; return d; }); });
  }
  function ui(tag, cls, text) { var el = document.createElement(tag); el.setAttribute("data-se-ui", ""); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; }
  css.textContent += "\n" + [
    "[data-se-hidden]{display:block!important;opacity:.35;outline:3px dashed #f59e0b;outline-offset:-3px}",
    "body.se-on [data-se-orig]:not(img):hover,body.se-on [data-se-field]:hover,body.se-on [data-se-path]:hover{outline:2px dashed #7c3aed;outline-offset:2px;cursor:text}",
    "body.se-on img[data-se-orig]:hover,body.se-on [data-se-field-image]:hover{outline:3px dashed #7c3aed;cursor:pointer}",
    "body.se-on [contenteditable]{outline:2px solid #7c3aed!important;background:rgba(124,58,237,.08)}",
    "body.se-on [data-se-key].se-cur{box-shadow:inset 0 0 0 3px rgba(124,58,237,.6)}",
    ".se-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483000;display:flex;flex-wrap:wrap;align-items:center;gap:8px;max-width:calc(100vw - 24px);padding:10px 12px;border-radius:18px;background:#14121f;color:#fff;font:600 14px Inter,system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.45)}",
    ".se-bar b{padding:0 6px}.se-bar .se-st{opacity:.75;font-weight:500;padding:0 6px}",
    ".se-b{min-height:40px;padding:0 14px;border:0;border-radius:12px;background:rgba(255,255,255,.12);color:#fff;font:700 14px Inter,system-ui,sans-serif;cursor:pointer}.se-b:hover{background:rgba(255,255,255,.2)}",
    ".se-b.se-p{background:#7c3aed}.se-b.se-p:hover{background:#6d28d9}.se-b.se-r{background:#b91c1c}",
    ".se-tools{position:absolute;z-index:2147482999;display:flex;gap:6px;padding:6px;border-radius:14px;background:#14121f;box-shadow:0 10px 30px rgba(0,0,0,.35)}",
    ".se-tools .se-b{min-height:36px;padding:0 10px;font-size:13px}",
    ".se-panel{position:fixed;z-index:2147483001;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,calc(100vw - 24px));max-height:80vh;overflow:auto;padding:18px;border-radius:20px;background:#fff;color:#14131a;font:500 14px Inter,system-ui,sans-serif;box-shadow:0 30px 80px rgba(0,0,0,.45)}",
    ".se-panel h3{margin:0 0 10px;font-size:17px;font-weight:800}.se-panel label{display:block;margin:10px 0 4px;font-weight:700}",
    ".se-panel input,.se-panel select{width:100%;box-sizing:border-box;min-height:42px;padding:0 12px;border:1px solid #d4d4dc;border-radius:10px;font:500 15px Inter,system-ui,sans-serif}",
    ".se-panel .se-acts{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}.se-panel .se-b{background:#ececf2;color:#14131a}.se-panel .se-b.se-p{background:#7c3aed;color:#fff}",
    ".se-pick{display:grid;grid-template-columns:1fr 1fr;gap:8px}.se-pick .se-b{min-height:56px;text-align:left}",
  ].join("\n");

  var bar = ui("div", "se-bar");
  var label = ui("b", "", "Editing this page");
  var status = ui("span", "se-st", "Checking you're an admin…");
  bar.appendChild(label); bar.appendChild(status);
  document.body.appendChild(bar);
  function say(t) { status.textContent = t; }
  function mark() { dirty = true; say("Unsaved changes"); }
  window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  api("GET", "/api/me").then(function (me) {
    var user = me && (me.user || me);
    if (!me.__ok || !user || !user.isAdmin) {
      say("Sign in as an admin to edit this page.");
      var a = ui("a", "se-b se-p", "Sign in"); a.href = "/app#/signin"; bar.appendChild(a);
      return;
    }
    return api("GET", "/api/site-edits/" + PAGE).then(function (d) { BASE = d.updatedAt || null; start(); });
  }).catch(function () { say("Couldn't check your account. Reload to try again."); });

  function button(text, cls, onClick) { var b = ui("button", "se-b" + (cls ? " " + cls : ""), text); b.type = "button"; b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); onClick(b); }); return b; }

  function start() {
    document.body.classList.add("se-on");
    label.textContent = "Editing this page";
    say("Click words to change them. Hover a section to move, hide or add.");
    bar.appendChild(button("Save", "se-p", save));
    bar.appendChild(button("Undo last save", "", function () { api("POST", "/api/admin/site-edits/" + PAGE + "/undo").then(function (d) { if (d.__ok) { dirty = false; location.reload(); } else say(d.message || "Nothing to undo."); }); }));
    bar.appendChild(button("Start over", "", function (b) {
      if (b.textContent !== "Sure? Remove all edits") { b.textContent = "Sure? Remove all edits"; b.classList.add("se-r"); setTimeout(function () { b.textContent = "Start over"; b.classList.remove("se-r"); }, 4000); return; }
      api("POST", "/api/admin/site-edits/" + PAGE + "/reset").then(function (d) { if (d.__ok) { dirty = false; location.reload(); } else say(d.message || "That didn't work."); });
    }));
    bar.appendChild(button("Done", "", function () { if (dirty && !confirmLeave()) return; location.href = location.pathname + location.hash; }));

    // Clicks edit instead of following links while editing.
    document.addEventListener("click", onClick, true);
    document.addEventListener("mouseover", onHover, true);
  }
  function confirmLeave() { say("You have unsaved changes: Save first, or press Done again to leave without them."); var was = dirty; dirty = false; setTimeout(function () { dirty = was; }, 3000); return false; }

  function save() {
    say("Saving…");
    api("PUT", "/api/admin/site-edits/" + PAGE, { edits: E, base: BASE }).then(function (d) {
      if (!d.__ok) { say(d.message || "Couldn't save. Try again."); return; }
      BASE = d.updatedAt; dirty = false; E = norm(d.edits);
      say("Saved. Everyone sees it now.");
    }).catch(function () { say("Couldn't save. Check your connection and try again."); });
  }

  // Words
  function onClick(e) {
    var t = e.target;
    if (inUi(t)) return;
    if (t.isContentEditable || (t.closest && t.closest("[contenteditable]"))) return; // moving the cursor in what's being edited
    var img = t.closest && t.closest("img[data-se-orig],[data-se-field-image]");
    var field = t.closest && t.closest("[data-se-field]");
    var word = t.closest && t.closest("[data-se-orig]:not(img)");
    var link = t.closest && t.closest("a[href],[data-se-href]");
    e.preventDefault();
    if (img) return editImage(img);
    if (field) return editField(field);
    if (word && textOnly(word)) return editWords(word, link);
    var run = runAt(e);
    if (run) return editRun(run, link);
    if (link) return editLink(link);
  }
  function runAt(e) {
    var n = null;
    if (document.caretRangeFromPoint) { var r = document.caretRangeFromPoint(e.clientX, e.clientY); n = r && r.startContainer; }
    else if (document.caretPositionFromPoint) { var c = document.caretPositionFromPoint(e.clientX, e.clientY); n = c && c.offsetNode; }
    if (!n || n.nodeType !== 3 || !(n.nodeValue || "").trim()) return null;
    var parent = n.parentElement;
    return parent && parent.hasAttribute("data-se-path") && !inUi(parent) ? n : null;
  }
  function editRun(n, link) {
    var parent = n.parentElement, path = parent.getAttribute("data-se-path") + "~" + Array.prototype.indexOf.call(parent.childNodes, n);
    var from = n.__seOrig != null ? n.__seOrig : n.nodeValue;
    n.__seOrig = from;
    var lead = (from.match(/^\s*/) || [""])[0], trail = (from.match(/\s*$/) || [""])[0];
    var span = document.createElement("span");
    parent.replaceChild(span, n); span.appendChild(n);
    if (link && link.hasAttribute("href")) showLinkChip(link);
    editable(span, function (typed) {
      var to = lead + typed.trim() + trail;
      n.nodeValue = to;
      if (span.parentNode) span.parentNode.replaceChild(n, span);
      E.texts = E.texts.filter(function (x) { return x.path !== path; });
      if (to !== from) E.texts.push({ path: path, from: from, to: to });
      mark();
    });
  }
  function editable(el, done) {
    if (el.isContentEditable) return;
    try { el.contentEditable = "plaintext-only"; } catch (x) { el.contentEditable = "true"; }
    if (el.contentEditable !== "plaintext-only") el.contentEditable = "true";
    el.focus();
    var finish = function () { el.removeEventListener("blur", finish); el.removeAttribute("contenteditable"); done((el.innerText || "").replace(/\u00a0/g, " ").replace(/\n+$/, "")); };
    el.addEventListener("blur", finish);
    el.addEventListener("keydown", function (k) { if (k.key === "Escape" || (k.key === "Enter" && !k.shiftKey && el.tagName !== "P")) { k.preventDefault(); el.blur(); } });
  }
  function editWords(el, link) {
    var path = el.getAttribute("data-se-path"), from = el.getAttribute("data-se-orig");
    if (link && link.hasAttribute("href")) showLinkChip(link);
    editable(el, function (to) {
      E.texts = E.texts.filter(function (x) { return x.path !== path; });
      if (to !== from) E.texts.push({ path: path, from: from, to: to });
      if (!to.trim()) setText(el, to);
      mark();
    });
  }
  function editField(el) {
    var id = el.closest("[data-se-block]").getAttribute("data-se-block"), f = el.getAttribute("data-se-field");
    var b = E.blocks.filter(function (x) { return x.id === id; })[0];
    if (f === "button" && b.fields.link !== undefined) showLinkChip(el, b);
    editable(el, function (to) { b.fields[f] = to; el.toggleAttribute("data-se-empty", !to); mark(); });
  }
  // Links: a small button beside the words, so the address can be changed too.
  var chip;
  function showLinkChip(el, block) {
    if (chip) chip.remove();
    var r = el.getBoundingClientRect();
    chip = ui("div", "se-tools");
    chip.style.left = Math.max(8, r.left + scrollX) + "px"; chip.style.top = (r.bottom + scrollY + 6) + "px";
    chip.appendChild(button("Change link", "", function () { block ? editBlockLink(block, el) : editLink(el); }));
    document.body.appendChild(chip);
    setTimeout(function () { if (chip) { chip.remove(); chip = null; } }, 6000);
  }
  function panel(title, fields, onOk) {
    var p = ui("div", "se-panel"); p.appendChild(ui("h3", "", title));
    var inputs = {};
    fields.forEach(function (f) { p.appendChild(ui("label", "", f.label)); var i = ui("input"); i.value = f.value || ""; i.placeholder = f.placeholder || ""; inputs[f.key] = i; p.appendChild(i); });
    var acts = ui("div", "se-acts");
    acts.appendChild(button("Cancel", "", function () { p.remove(); }));
    acts.appendChild(button("Use it", "se-p", function () { var v = {}; Object.keys(inputs).forEach(function (k) { v[k] = inputs[k].value.trim(); }); p.remove(); onOk(v); }));
    p.appendChild(acts); document.body.appendChild(p);
    var first = p.querySelector("input"); if (first) first.focus();
    return p;
  }
  var okLink = function (v) { return /^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)\S*$/i.test(v) && !/^(javascript|data):/i.test(v); };
  var okImg = function (v) { return /^(https:\/\/|\/(?!\/))\S*$/i.test(v); };
  function editLink(el) {
    var path = el.getAttribute("data-se-path"), from = el.getAttribute("data-se-href") || "";
    panel("Where this goes", [{ key: "to", label: "Link", value: el.getAttribute("href") || "", placeholder: "https://… or /app#/signin" }], function (v) {
      if (!okLink(v.to)) { say("That link won't work. Use https://…, a page like /plugin-store/, or #section."); return; }
      el.setAttribute("href", v.to);
      E.links = E.links.filter(function (x) { return x.path !== path; });
      if (v.to !== from) E.links.push({ path: path, from: from, to: v.to });
      mark();
    });
  }
  function editBlockLink(b, el) {
    panel("Where the button goes", [{ key: "to", label: "Link", value: b.fields.link || "", placeholder: "https://… or /app#/signin" }], function (v) {
      if (!okLink(v.to)) { say("That link won't work. Use https://…, a page like /plugin-store/, or #section."); return; }
      b.fields.link = v.to; el.setAttribute("href", v.to); mark();
    });
  }
  function editImage(el) {
    var blockEl = el.closest("[data-se-block]");
    if (blockEl) {
      var b = E.blocks.filter(function (x) { return x.id === blockEl.getAttribute("data-se-block"); })[0];
      return panel("Picture", [{ key: "image", label: "Picture address", value: b.fields.image, placeholder: "https://…/photo.jpg" }, { key: "alt", label: "What it shows (for screen readers)", value: b.fields.alt }], function (v) {
        if (v.image && !okImg(v.image)) { say("Use a picture address that starts with https://"); return; }
        b.fields.image = v.image; b.fields.alt = v.alt; replaceBlock(b); mark();
      });
    }
    var path = el.getAttribute("data-se-path"), from = el.getAttribute("data-se-orig") || "";
    panel("Picture", [{ key: "to", label: "Picture address", value: el.getAttribute("src") || "", placeholder: "https://…/photo.jpg" }], function (v) {
      if (!okImg(v.to)) { say("Use a picture address that starts with https://"); return; }
      el.setAttribute("src", v.to); el.removeAttribute("srcset");
      E.images = E.images.filter(function (x) { return x.path !== path; });
      if (v.to !== from) E.images.push({ path: path, from: from, to: v.to });
      mark();
    });
  }

  // Sections: move, hide, add, and a block's own colours and delete.
  var tools, cur;
  function onHover(e) {
    if (inUi(e.target)) return;
    var s = e.target.closest && e.target.closest("[data-se-key]");
    if (!s || s === cur) return;
    if (cur) cur.classList.remove("se-cur");
    cur = s; s.classList.add("se-cur");
    if (tools) tools.remove();
    var r = s.getBoundingClientRect();
    tools = ui("div", "se-tools");
    tools.style.top = (r.top + scrollY + 8) + "px"; tools.style.left = Math.max(8, r.right + scrollX - 8 - 420) + "px";
    var key = s.getAttribute("data-se-key"), hidden = E.hidden.indexOf(key) >= 0;
    tools.appendChild(button("↑ Up", "", function () { move(s, -1); }));
    tools.appendChild(button("↓ Down", "", function () { move(s, 1); }));
    tools.appendChild(button(hidden ? "Show" : "Hide", "", function () { toggleHide(s); }));
    tools.appendChild(button("+ Add section", "se-p", function () { pickBlock(key); }));
    var bid = s.getAttribute("data-se-block");
    if (bid) {
      tools.appendChild(button("Colours", "", function () { cycleTheme(bid); }));
      tools.appendChild(button("Delete", "se-r", function () { E.blocks = E.blocks.filter(function (x) { return x.id !== bid; }); E.order = E.order.filter(function (k) { return k !== "b:" + bid; }); s.remove(); tools.remove(); tools = null; cur = null; mark(); }));
    }
    document.body.appendChild(tools);
  }
  function sections() { return Array.prototype.filter.call(container().children, function (c) { return c.hasAttribute("data-se-key"); }); }
  function move(s, dir) {
    var list = sections(), i = list.indexOf(s), j = i + dir;
    if (j < 0 || j >= list.length) return;
    var box = container();
    if (dir < 0) box.insertBefore(s, list[j]); else box.insertBefore(s, list[j].nextSibling);
    E.order = sections().map(function (c) { return c.getAttribute("data-se-key"); });
    if (tools) { tools.remove(); tools = null; } cur = null;
    s.scrollIntoView({ block: "center" });
    mark();
  }
  function toggleHide(s) {
    var key = s.getAttribute("data-se-key");
    if (E.hidden.indexOf(key) >= 0) { E.hidden = E.hidden.filter(function (k) { return k !== key; }); s.removeAttribute("data-se-hidden"); }
    else { E.hidden.push(key); s.setAttribute("data-se-hidden", ""); }
    if (tools) { tools.remove(); tools = null; } cur = null;
    mark();
  }
  function pickBlock(afterKey) {
    var p = ui("div", "se-panel"); p.appendChild(ui("h3", "", "Add a section"));
    var grid = ui("div", "se-pick");
    Object.keys(LABELS).forEach(function (type) {
      grid.appendChild(button(LABELS[type], "", function () {
        p.remove();
        var b = { id: Math.random().toString(36).slice(2, 10), type: type, after: afterKey, theme: type === "cta" ? "violet" : type === "banner" ? "dark" : "light", fields: {} };
        FIELDS[type].forEach(function (f) { b.fields[f] = STARTERS[type][f] || ""; });
        E.blocks.push(b);
        var el = insertBlock(b);
        E.order = sections().map(function (c) { return c.getAttribute("data-se-key"); });
        el.scrollIntoView({ block: "center" });
        say("Added. Click its words to change them.");
        mark();
      }));
    });
    p.appendChild(grid);
    var acts = ui("div", "se-acts"); acts.appendChild(button("Cancel", "", function () { p.remove(); })); p.appendChild(acts);
    document.body.appendChild(p);
  }
  var THEMES = ["light", "dark", "violet", "warm"];
  function cycleTheme(id) {
    var b = E.blocks.filter(function (x) { return x.id === id; })[0];
    b.theme = THEMES[(THEMES.indexOf(b.theme) + 1) % THEMES.length];
    replaceBlock(b); mark();
  }
  function replaceBlock(b) {
    var old = byKey("b:" + b.id), fresh = renderBlock(b);
    if (old) old.parentElement.replaceChild(fresh, old);
    if (tools) { tools.remove(); tools = null; } cur = null;
  }
})();
