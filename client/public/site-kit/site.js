/* The Todo Super App site kit's script (see site.css): the same header, reading bar, reveals and App Store links as the
   home page (client/public/educator.html), for every page under it. Text only, never HTML. */
(function () {
  "use strict";
  var d = document, root = d.documentElement;
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!still && "IntersectionObserver" in window) root.classList.add("js");

  // Headings marked data-r="words" come in a word at a time, as on the home page.
  if (!still) d.querySelectorAll("h1[data-r=words],h2[data-r=words]").forEach(function (h) {
    var n = 0;
    Array.prototype.slice.call(h.childNodes).forEach(function (nd) {
      if (nd.nodeType !== 3) return;
      var f = d.createDocumentFragment();
      nd.textContent.split(/(\s+)/).forEach(function (w) {
        if (!w) return;
        if (/^\s+$/.test(w)) { f.append(w); return; }
        var sp = d.createElement("span"); sp.className = "wd"; sp.textContent = w; sp.style.transitionDelay = (n++ * 70) + "ms"; f.append(sp);
      });
      nd.replaceWith(f);
    });
  });

  var all = d.querySelectorAll("[data-r]");
  if (root.classList.contains("js")) {
    var watch = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); watch.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    all.forEach(function (el) {
      if (!el.style.transitionDelay) {
        var sibs = Array.prototype.filter.call(el.parentElement.children, function (x) { return x.hasAttribute("data-r"); });
        el.style.transitionDelay = Math.min(sibs.indexOf(el), 6) * 90 + "ms";
      }
      watch.observe(el);
    });
  } else all.forEach(function (el) { el.classList.add("in"); });

  // The header: a line under it once the page scrolls, out of the way going down, back going up; the reading bar.
  var nav = d.getElementById("nav"), bar = d.getElementById("bar"), lastY = 0, ticking = false;
  function onScroll() {
    ticking = false;
    var y = window.scrollY, h = root.scrollHeight - window.innerHeight;
    if (bar) bar.style.transform = "scaleX(" + (h > 0 ? y / h : 0) + ")";
    if (nav) { nav.classList.toggle("stuck", y > 8); nav.classList.toggle("hide", y > lastY && y > 400 && !menu()); }
    lastY = y;
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  // The menu on a phone.
  var tog = d.getElementById("mtog"), links = d.getElementById("navLinks");
  function menu() { return !!links && links.classList.contains("show"); }
  if (tog && links) {
    tog.addEventListener("click", function () { var o = links.classList.toggle("show"); tog.setAttribute("aria-expanded", o ? "true" : "false"); });
    links.addEventListener("click", function (e) { if (e.target.closest("a")) { links.classList.remove("show"); tog.setAttribute("aria-expanded", "false"); } });
  }

  // Every [data-app-link] goes to the App Store link in client/public/app-links.json ("todo"; the one place to set it).
  if (d.querySelector("[data-app-link]") && window.fetch) fetch("/app-links.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) {
    var u = j && typeof j.todo === "string" ? j.todo.trim() : "";
    if (!/^https:\/\//.test(u)) return;
    d.querySelectorAll("[data-app-link]").forEach(function (a) { a.href = u; });
  }).catch(function () {});
})();
