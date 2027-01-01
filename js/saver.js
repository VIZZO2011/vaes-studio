// Reminds you to save, and looks after the project when After Effects freezes.
(function () {
  var cep = window.cep, host = window.__adobe_cep__, $ = function (id) { return document.getElementById(id); }, KEY = "vaes.saver", ping = window.vaesPing;
  var st = { every: 10, rescue: true, was: null, seen: 0, told: 0 };
  try { var o = JSON.parse(localStorage.getItem(KEY) || "{}"); for (var k in st) if (o[k] !== undefined) st[k] = o[k]; } catch (e) {}
  function keep() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function face() {
    Array.prototype.forEach.call($("set-every").children, function (b) { var on = +b.getAttribute("data-v") === st.every; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    $("set-rescue").checked = st.rescue;
  }
  $("set-every").onclick = function (e) { var v = e.target.getAttribute("data-v"); if (v === null) return; st.every = +v; since = 0; if (asking) ping.hide(); keep(); face(); };
  $("set-rescue").onchange = function () { st.rescue = this.checked; keep(); auto(); };
  $("set-reset").addEventListener("click", function () { st.every = 10; if (!st.rescue) { st.rescue = true; auto(); } keep(); face(); });
  var since = 0, next = 0, asking = false, saving = false, easy = window.vaesEasy || {}, dirs = [], started = 0, good = 0, slow = Date.now();
  face();
  if (!cep || !host) { window.vaesSaver = { st: st }; return; }
  function sys(k) { return decodeURIComponent(host.getSystemPath(k)).replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, ""); }
  var dir = sys("userData") + "/VAES/rescue"; cep.fs.makedir(sys("userData") + "/VAES"); cep.fs.makedir(dir);
  function code(v) { return JSON.stringify(v).replace(/[\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }); }
  function jsx(call, done) { easy.last = call.split("(")[0] + " at " + new Date().toTimeString().slice(0, 8); host.evalScript("$.evalFile(" + code(sys("extension") + "/jsx/saver.jsx") + "); " + call, done); }
  function name(p) { return p.split(/[\\/]/).pop().replace(/\.aepx?$/i, ""); }
  // After Effects' own copies: every 3 minutes while this is on, and back to your setting when it's off.
  function auto() {
    jsx("vaesSaverAuto(" + (st.rescue ? 3 : 0) + "," + code(st.was) + ")", function (r) {
      var p = String(r).split("|"); if (p[0] !== "ok") return;
      if (p[1] && !st.was) st.was = p[1].split(",").map(Number); if (!st.rescue) st.was = null;
      dirs = p[2] ? [decodeURIComponent(p[2])] : []; keep(); tell();
    });
  }
  function tell() { cep.fs.writeFile(dir + "/ctl.json", JSON.stringify({ rescue: st.rescue, dirs: dirs, n: Date.now(), last: easy.last || "", tab: (document.querySelector(".tab.active") || { getAttribute: function () { return ""; } }).getAttribute("data-tab") })); }
  function save(after) {
    if (saving) return; saving = true;
    jsx("vaesSaverSave(" + (after ? "true" : "false") + "," + code(dir) + ")", function (r) {
      saving = false; var p = String(r).split("|");
      if (p[0] === "ok") { since = 0; ping.show({ kind: "ok", title: after ? "It's back, and it's saved" : "Saved", text: decodeURIComponent(p[1]) + (after ? ". The version from before is in VAES's rescue folder." : "") }); }
      else if (p[0] === "cancel") next = Date.now() + st.every * 60000;
      else ping.show({ kind: "bad", title: "That didn't save", text: /^(no$|EvalScript)/.test(r) ? "Close any open window in After Effects, then try again." : r, button: "Try again", action: function () { save(after); } });
    });
  }
  function ask(path, frozen) {
    var fresh = !/[\\/]/.test(path), m = Math.max(1, Math.round((Date.now() - since) / 60000));
    asking = true;
    ping.show({ kind: "save", stay: true, title: frozen ? "Save now?" : "Save your project?", text: frozen ? "After Effects froze for a moment and came back." : fresh ? "This project has never been saved." : name(path) + " has had unsaved changes for " + m + (m === 1 ? " minute." : " minutes."),
      button: "Save project", action: function () { asking = false; save(); }, other: "Later", away: function () { asking = false; next = Date.now() + Math.max(5, st.every) * 60000; } });
  }
  function look(s) {
    var t = Date.now();
    if (!s.dirty) { since = 0; if (asking) { asking = false; ping.hide(); } return; }
    if (!since) { since = t; next = t + st.every * 60000; }
    if (st.every && t >= next && !asking && !saving && !s.hung && !ping.busy() && !(window.vaesAuto && window.vaesAuto.busy && window.vaesAuto.busy())) ask(s.path);
  }
  function python() { var r = sys("extension") + "/tracker/.venv/Scripts/pythonw.exe"; return cep.fs.stat(r).err ? "" : r; }
  function tick() {
    tell(); var r = cep.fs.readFile(dir + "/state.json"), s = null, t = Date.now(); if (!r.err) try { s = JSON.parse(r.data); } catch (e) {}
    if (s && !s.error && t - s.t < 9000) {
      good = t;
      if (s.froze && s.froze !== st.seen) { st.seen = s.froze; keep(); if (t - s.froze < 120000 && st.rescue && s.dirty) return /[\\/]/.test(s.path) ? save(true) : ask(s.path, true); }
      if (s.title) return look(s);
    } else if (t - started > 15000) { started = t; var p = python(); if (p) cep.process.createProcess(p, sys("extension") + "/py/rescue.py", dir); }
    // No helper, or a window title it can't read: ask After Effects itself, but rarely, so it never gets in the way.
    if (t - slow > 60000 && t - good > 20000 || s && s.title === false && t - slow > 60000) { slow = t; jsx("vaesSaverState()", function (q) { var p = String(q).split("|"); if (p.length === 2) look({ dirty: p[0] === "1", path: decodeURIComponent(p[1]) }); }); }
  }
  // If After Effects crashed last time, say so once, with what Windows said about it.
  function crashed() {
    var r = cep.fs.readFile(dir + "/history.json"), l = [], e; if (r.err) return; try { l = JSON.parse(r.data); } catch (x) { return; }
    e = l.filter(function (x) { return x.what === "crash"; }).pop(); if (!e || e.t === st.told || Date.now() - e.t > 86400000) return;
    st.told = e.t; keep(); var ram = e.free < 1.5 ? " Your PC was nearly out of memory." : "";
    ping.show({ kind: "info", title: "After Effects crashed last time", text: "It had been open for " + (e.mins < 2 ? "a minute" : e.mins + " minutes") + "." + ram + " I've kept a note of it, so tell Claude to read it." });
  }
  auto(); tick(); setInterval(tick, 3000); setTimeout(crashed, 6000);
  window.vaesSaver = { st: st, look: look, save: save };
})();
