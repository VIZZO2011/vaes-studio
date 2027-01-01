// Keeps VAES light on After Effects.
// 1. ask(): a background question waits for its last answer, so they can't pile up while After Effects is busy.
// 2. rest: everything that moves in the panel stops when you're working somewhere else, and when After Effects isn't answering.
(function () {
  var host = window.__adobe_cep__, body = document.body, out = {}, next = {}, REST = 20000;
  var QUIET = /^FT_(info|updateStamp|trackStatus|trackerSetupStatus)\(|^vaesCapSig\(/; // asked over and over, so missing one never matters
  var easy = window.vaesEasy = { last: "", waiting: 0, rest: rest, wake: wake, ask: ask };
  function ask(script, cb) {
    var now = Date.now(), quiet = QUIET.test(script);
    if (quiet) {
      if (out[script] && now - out[script] < 180000 || now < (next[script] || 0)) return false;
      out[script] = now;
    } else easy.last = (/\b((?:FT_|vaes)\w+)\s*\(/.exec(script) || [0, "a script"])[1] + " at " + new Date().toTimeString().slice(0, 8);
    host.evalScript(script, function (r) {
      if (quiet) { var took = Date.now() - now; out[script] = 0; next[script] = took > 250 ? Date.now() + Math.min(20000, took * 8) : 0; }
      if (cb) cb(r);
    });
    return true;
  }
  var seen = Date.now(), resting = false, paused = [];
  function rest() {
    if (resting) return; resting = true; body.classList.add("rest");
    paused = Array.prototype.filter.call(document.querySelectorAll("video"), function (v) { return v.muted && !v.paused; }); paused.forEach(function (v) { v.pause(); });
  }
  function wake() {
    seen = Date.now(); if (!resting) return; resting = false; body.classList.remove("rest");
    paused.forEach(function (v) { if (v.offsetParent) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } }); paused = [];
  }
  ["pointermove", "pointerdown", "pointerenter", "wheel", "keydown", "focus"].forEach(function (n) { window.addEventListener(n, wake, { capture: true, passive: true }); });
  document.documentElement.addEventListener("mouseenter", wake);
  // A message or a new version always gets to move.
  if (window.MutationObserver) ["ping", "newver"].forEach(function (id) { var e = document.getElementById(id); if (e) new MutationObserver(function () { if (e.classList.contains("in")) wake(); }).observe(e, { attributes: true, attributeFilter: ["class"] }); });
  setInterval(function () {
    if (body.classList.contains("splashing")) { seen = Date.now(); return; }
    var now = Date.now(), slow = 0, k; for (k in out) if (out[k]) slow = Math.max(slow, now - out[k]); easy.waiting = slow;
    if (slow > 2500 && now - seen > 1500 || now - seen > REST) rest();
  }, 1000);
})();
