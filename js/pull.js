// The black hole's behaviour: it spins on Home, pulls in what you remove, and swallows your clips while an edit is being made.
(function () {
  var body = document.body, vid = document.getElementById("hm-loop"), seen = false, SRC = "img/hole.webm", feast = null, timer = 0;
  function on() { return body.classList.contains("bh"); }
  function still() { return body.classList.contains("calm"); }
  function play(v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  function sync() {
    if (!vid) return; if (!on()) { vid.pause(); return; }
    if (!vid.getAttribute("src")) vid.src = SRC;
    if (seen && !still() && !body.classList.contains("rest") && !body.classList.contains("covered")) play(vid); else vid.pause();
  }
  if (vid) {
    vid.muted = true; if (window.IntersectionObserver) new IntersectionObserver(function (l) { seen = l[l.length - 1].isIntersecting; sync(); }).observe(vid); else seen = true;
    var orb = vid.closest(".orb"); orb.addEventListener("pointerenter", function () { vid.playbackRate = 2.4; }); orb.addEventListener("pointerleave", function () { vid.playbackRate = 1; });
  }
  // Something spirals into a small black hole that opens in the middle of it (or at x, y).
  function pull(e, x, y) {
    if (!on() || still() || !e.animate) return; var r = e.getBoundingClientRect(); if (!r.width) return; if (x === undefined) { x = r.left + r.width / 2; y = r.top + r.height / 2; }
    var g = e.cloneNode(true), m = document.createElement("i"), v = e.querySelector("video"), i; g.className += " bh-gone"; g.removeAttribute("id"); g.style.cssText = "left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px;transform-origin:" + (x - r.left) + "px " + (y - r.top) + "px";
    if (v) { var c = shot(v, r.width, r.height), o = g.querySelector("video"); if (c && o) o.parentNode.replaceChild(c, o); }
    m.className = "bh-mini"; m.style.left = x + "px"; m.style.top = y + "px"; body.appendChild(g); body.appendChild(m);
    g.animate([{ transform: "none", filter: "brightness(1)" }, { transform: "rotate(70deg) scale(.62,.5)", filter: "brightness(1.3)", offset: 0.5 }, { transform: "rotate(330deg) scale(.02,0)", filter: "brightness(3)" }], { duration: 620, easing: "cubic-bezier(.5,.05,.8,.5)", fill: "forwards" }).onfinish = function () { g.remove(); };
    m.animate([{ transform: "scale(0)" }, { transform: "scale(5.4)", offset: 0.35 }, { transform: "scale(4.6)", offset: 0.82 }, { transform: "scale(7)", offset: 0.9 }, { transform: "scale(0)" }], { duration: 840, easing: "ease-out", fill: "forwards" }).onfinish = function () { m.remove(); };
  }
  function shot(v, w, h) { try { if (v.readyState < 2) return null; var c = document.createElement("canvas"), k = Math.max(w / v.videoWidth, h / v.videoHeight); c.width = w * 2; c.height = h * 2; c.getContext("2d").drawImage(v, w - v.videoWidth * k, h - v.videoHeight * k, v.videoWidth * k * 2, v.videoHeight * k * 2); return c; } catch (e) { return null; } }
  // While an edit is made: your clips circle the hole and fall in one after another.
  function start() {
    if (!on() || still() || feast) return; feast = document.createElement("div"); feast.id = "bh-feast"; feast.setAttribute("aria-hidden", "true"); var bt = document.getElementById("au-go").getBoundingClientRect(); if (bt.height && bt.top > innerHeight * 0.55) feast.style.bottom = innerHeight - bt.top + 4 + "px"; // the progress stays readable
    var v = document.createElement("video"), pics = [], n = 0; v.muted = v.loop = v.playsInline = true; v.src = SRC; v.playbackRate = 1.8; feast.appendChild(v);
    Array.prototype.slice.call(document.querySelectorAll("#au-clips video"), 0, 12).forEach(function (q) { var c = shot(q, 72, 72); if (c) { pics.push(c); feast.appendChild(c); } });
    body.appendChild(feast); body.classList.add("feasting"); play(v); void feast.offsetWidth; feast.classList.add("in");
    function fall() {
      if (!feast || !pics.length) return; var c = pics[n++ % pics.length], a0 = Math.random() * 6.28, R = Math.max(innerWidth, 300) * 0.62, k = [], i;
      for (i = 0; i <= 24; i++) { var u = i / 24, a = a0 + 7.4 * Math.pow(u, 1.5), q = R * Math.pow(1 - u, 0.8), x = Math.cos(a) * q, y = Math.sin(a) * q * 0.34 - Math.cos(a) * q * 0.27; k.push({ transform: "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) rotate(" + (a * 24).toFixed(0) + "deg) scale(" + (1 - 0.96 * Math.pow(u, 1.6)).toFixed(3) + "," + (1 - 0.98 * Math.pow(u, 1.25)).toFixed(3) + ")", opacity: u < 0.06 ? 0 : 1, filter: "brightness(" + (1 + 1.6 * u * u).toFixed(2) + ")" }); }
      c.animate(k, { duration: 2600, easing: "linear" });
    }
    fall(); timer = setInterval(fall, Math.max(520, 2700 / Math.max(1, Math.min(4, pics.length))));
  }
  function stop() { if (!feast) return; var f = feast; feast = null; clearInterval(timer); f.classList.add("pop"); body.classList.remove("feasting"); setTimeout(function () { f.classList.remove("in"); }, 260); setTimeout(function () { f.remove(); }, 1000); }
  window.vaesPull = { sync: sync, pull: pull, start: start, stop: stop };
  if (window.MutationObserver) { var was = ""; new MutationObserver(function () { var k = [on(), still(), body.classList.contains("rest"), body.classList.contains("covered")].join(); if (k !== was) { was = k; sync(); } }).observe(body, { attributes: true, attributeFilter: ["class"] }); }
  // The cache really does disappear into it.
  var clear = document.getElementById("sp-clear"); if (clear) clear.addEventListener("click", function () { var c = document.getElementById("sp-cache"), b = document.getElementById("sp-bar"); setTimeout(function () { if (/clearing/i.test(document.getElementById("hm-space").textContent) && c) { var r = b.getBoundingClientRect(); pull(c, r.right - 6, r.top + r.height / 2); } }, 30); });
  sync();
})();
