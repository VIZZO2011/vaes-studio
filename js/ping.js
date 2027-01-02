// The message at the top: a new version, "you're up to date", or a problem with updating.
(function () {
  var box = document.getElementById("ping"); if (!box) return;
  var $ = function (id) { return document.getElementById("ping-" + id); }, chip = document.getElementById("version-button"), now = null, waiting = null, timer = 0, KEY = "vaes.pingSound";
  function sound() { try { return localStorage.getItem(KEY) !== "off"; } catch (e) { return true; } }
  // Two soft bell notes. Stays quiet if the browser doesn't allow sound yet.
  function chime() {
    if (!sound()) return;
    try {
      var A = new (window.AudioContext || window.webkitAudioContext)(); if (A.state !== "running") { A.close(); return; }
      [[1318.5, 0], [1975.5, 0.11]].forEach(function (n) { [[1, 0.05], [2.01, 0.014]].forEach(function (h) {
        var o = A.createOscillator(), g = A.createGain(), t = A.currentTime + 0.05 + n[1]; o.frequency.value = n[0] * h[0]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(h[1], t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); o.connect(g); g.connect(A.destination); o.start(t); o.stop(t + 1);
      }); });
      setTimeout(function () { A.close(); }, 1600);
    } catch (e) {}
  }
  function hide(kept) { var gone = now && kept !== true && now.away; clearTimeout(timer); box.classList.remove("in"); box.setAttribute("aria-hidden", "true"); $("more").setAttribute("aria-expanded", "false"); $("notes").classList.remove("open"); now = null; if (gone) gone(); }
  // p: {kind: "update"|"ok"|"info"|"bad", title, text, notes, button, action}
  function show(p) {
    if (document.body.classList.contains("splashing")) { waiting = setTimeout(function () { show(p); }, 400); return; }
    clearTimeout(waiting); clearTimeout(timer); if (now && now !== p && now.away) now.away(); now = p;
    box.className = p.kind; $("title").textContent = p.title; $("text").textContent = p.text || "";
    var list = $("notes").firstElementChild, notes = (p.notes || []).filter(function (n) { return typeof n === "string"; }).slice(0, 8); list.innerHTML = "";
    notes.forEach(function (n) { var li = document.createElement("li"); li.textContent = n; list.appendChild(li); });
    $("more").hidden = !notes.length; $("go").hidden = !p.button; $("go").textContent = p.button || ""; $("other").hidden = !p.other; $("other").textContent = p.other || ""; $("row").hidden = !p.button && !notes.length;
    void box.offsetWidth; box.classList.add("in"); box.setAttribute("aria-hidden", "false");
    if (p.kind !== "update" && !p.stay) timer = setTimeout(hide, p.kind === "ok" ? 4200 : 9000);
  }
  $("go").onclick = function () { var a = now && now.action; hide(true); if (a) a(); };
  $("other").onclick = $("x").onclick = function () { hide(); }; $("more").onclick = function () { var o = !$("notes").classList.contains("open"); $("notes").classList.toggle("open", o); this.setAttribute("aria-expanded", o); };
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && now) hide(); });

  // A new version takes over the whole panel: it opens out of the version number and folds back into it on "Later".
  var full = document.getElementById("newver"), big = function (id) { return document.getElementById("newver-" + id); }, back = null;
  // Everything behind stops while the screen is up, and isn't drawn at all once it's hidden.
  var hid = 0, held = [];
  function cover(on) {
    var b = document.body; clearTimeout(hid); b.classList.toggle("covered", on); b.classList.remove("hid");
    if (on) { held = Array.prototype.filter.call(document.querySelectorAll("video"), function (v) { return v.muted && !v.paused; }); held.forEach(function (v) { v.pause(); }); hid = setTimeout(function () { b.classList.add("hid"); }, 900); }
    else { held.forEach(function (v) { if (v.offsetParent) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } }); held = []; }
  }
  function opened() { return full.classList.contains("in"); }
  function announce(v, notes) {
    if (document.body.classList.contains("splashing")) { clearTimeout(waiting); waiting = setTimeout(function () { announce(v, notes); }, 400); return; }
    hide(); var r = chip.getBoundingClientRect(), list = big("notes"); full.style.setProperty("--x", r.left + r.width / 2 + "px"); full.style.setProperty("--y", r.top + r.height / 2 + "px");
    big("v").textContent = v; list.innerHTML = ""; (notes || []).filter(function (n) { return typeof n === "string"; }).slice(0, 8).forEach(function (n, i) { var li = document.createElement("li"); li.textContent = n; li.style.setProperty("--i", i); list.appendChild(li); });
    back = document.activeElement; full.classList.remove("go"); cover(true); full.classList.add("in"); full.setAttribute("aria-hidden", "false"); full.focus({ preventScroll: true }); chime();
  }
  function later() { if (!opened()) return; cover(false); full.classList.remove("in"); full.setAttribute("aria-hidden", "true"); if (back && back.focus) back.focus(); }
  big("later").onclick = later; big("go").onclick = function () { chip.classList.remove("new"); full.classList.add("go"); setTimeout(reload, document.body.classList.contains("calm") ? 0 : 540); };
  full.addEventListener("keydown", function (e) { if (e.key === "Escape") later(); if (e.key === "Tab") { e.preventDefault(); (document.activeElement === big("go") ? big("later") : big("go")).focus(); } });

  function reload() { document.getElementById("reload-button").click(); }
  var last = null; // the version already announced, so the same update never pings twice
  window.vaesPing = {
    update: function (v, notes) { if (v && v === last) return; last = v; this.again = function () { announce(v, notes); }; chip.classList.add("new"); this.again(); },
    current: function (v) { show({ kind: "ok", title: "You're up to date", text: "Version " + v }); },
    failed: function (m) { show({ kind: "bad", title: "Couldn't check for updates", text: /fetch|network/i.test(m) ? "Check your internet, then try again." : m, button: "Try again", action: reload }); },
    version: function (v) { if (now) return hide(); if (this.again) return this.again(); show({ kind: "info", title: "VAES " + v, text: "See if there's anything newer.", button: "Check", action: reload }); },
    again: null, show: show, hide: function () { hide(); }, busy: function () { return !!now || opened(); }
  };
  var box2 = document.getElementById("set-ping"); if (box2) { box2.checked = sound(); box2.onchange = function () { try { localStorage.setItem(KEY, this.checked ? "on" : "off"); } catch (e) {} if (this.checked) chime(); }; document.getElementById("set-reset").addEventListener("click", function () { box2.checked = true; try { localStorage.removeItem(KEY); } catch (e) {} }); }
})();
