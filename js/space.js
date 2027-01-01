// Home: how much room is left on the drive, how much of it is After Effects' preview cache, and a button to clear that.
(function () {
  var cep = window.cep, host = window.__adobe_cep__, $ = function (id) { return document.getElementById("sp-" + id); }, card = document.getElementById("hm-space"), ping = window.vaesPing;
  if (!card) return;
  var GB = 1073741824, info = { folder: "", max: 0 }, last = null, busy = false, asking = false, started = 0;
  function gb(n) { n = Math.max(0, n) / GB; return n >= 1000 ? (n / 1024).toFixed(1).replace(/\.0$/, "") + " TB" : n >= 10 ? Math.round(n) + " GB" : n >= 1 ? n.toFixed(1).replace(/\.0$/, "") + " GB" : Math.round(n * 1024) + " MB"; }
  function low(d) { return d.free < Math.max(20 * GB, Math.min(50 * GB, d.total * 0.05)); }
  function full(s) { return info.max > 0 && s.cache >= info.max * GB * 0.95; }
  function row(ask) {
    asking = ask; card.classList.toggle("asking", ask);
    $("text").textContent = ask ? "Clear " + (last ? gb(last.cache) + " of " : "the ") + "saved previews?" : last ? gb(last.cache) + " is After Effects’ cache" : "After Effects’ cache";
    $("note").textContent = ask ? "Your projects, clips and exports stay. After Effects makes new previews as you work." : last && full(last) ? "That’s its limit of " + info.max + " GB, which can slow it down." : "";
    $("clear").textContent = busy ? "Clearing…" : ask ? "Clear" : "Clear it"; $("keep").hidden = !ask; $("clear").disabled = busy || !ask && !!last && last.cache < 1048576;
  }
  function draw(s) {
    last = s; var d = s.drives[0]; card.hidden = false; card.classList.toggle("blind", !d); if (!d) return row(asking);
    $("free").textContent = gb(d.free) + " free"; $("of").textContent = "of " + gb(d.total) + " on " + d.name; card.classList.toggle("low", low(d)); card.classList.toggle("full", full(s));
    var c = Math.min(1, s.cache / d.total), u = Math.max(0, 1 - d.free / d.total - c);
    $("used").style.width = u * 100 + "%"; $("cache").style.width = (s.cache > 0 ? Math.max(1.2, c * 100) : 0) + "%";
    $("bar").setAttribute("aria-label", gb(d.total - d.free) + " of " + gb(d.total) + " used");
    var e = s.drives[1]; $("other").textContent = e ? "Your project’s drive, " + e.name + " has " + gb(e.free) + " free." : ""; $("other").hidden = !e; row(asking);
  }
  window.vaesSpace = { draw: draw, info: info };
  $("keep").onclick = function () { row(false); };
  if (!cep || !host) return;
  function sys(k) { return decodeURIComponent(host.getSystemPath(k)).replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, ""); }
  var dir = sys("userData") + "/VAES", out = dir + "/space.json"; cep.fs.makedir(dir);
  function jsx(call, done) { host.evalScript("$.evalFile(" + JSON.stringify(sys("extension") + "/jsx/space.jsx").replace(/[\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + "); " + call, done); }
  function read() { var r = cep.fs.readFile(out); if (r.err) return null; try { r = JSON.parse(r.data); return r.drives ? r : null; } catch (e) { return null; } }
  // Look at the disk, then hand over the answer. Without the tracker's Python there are no numbers, only the button.
  function measure(done) {
    var py = sys("extension") + "/tracker/.venv/Scripts/pythonw.exe", from = Date.now(), n = 0; started = from;
    if (cep.fs.stat(py).err) { card.hidden = false; card.classList.add("blind"); row(asking); return done && done(null); }
    var st = cep.fs.readFile(dir + "/rescue/state.json"), project = ""; if (!st.err) try { project = JSON.parse(st.data).path || ""; } catch (e) {}
    if (!/^[A-Za-z]:[\\/]/.test(project)) project = "";
    if (cep.process.createProcess(py, sys("extension") + "/py/space.py", out, info.folder, project).err) return done && done(null);
    (function wait() { var s = read(); if (s && s.t >= from - 1500) { draw(s); return done && done(s); } if (++n < 90) setTimeout(wait, 500); else if (done) done(null); })();
  }
  function clear() {
    var before = last ? last.cache : 0; busy = true; row(false);
    jsx("vaesSpaceClear()", function (r) {
      if (r !== "ok") { busy = false; row(false); return ping.show({ kind: "bad", title: "I couldn’t clear it", text: r === "busy" ? "After Effects is exporting. Try again when it’s done." : /^EvalScript/.test(r) ? "Close any open window in After Effects, then try again." : r }); }
      setTimeout(function () { measure(function (s) {
        busy = false; row(false); var freed = s ? before - s.cache : 0;
        if (!s || !before) ping.show({ kind: "ok", title: "Cache cleared", text: "After Effects will make new previews as you work." });
        else if (freed > before * 0.5) ping.show({ kind: "ok", title: "Freed up " + gb(freed), text: s.drives[0] ? gb(s.drives[0].free) + " free on " + s.drives[0].name + " now." : "" });
        else ping.show({ kind: "bad", title: "It didn’t all clear", text: gb(s.cache) + " is still there. Restart After Effects and try once more." });
      }); }, 2500);
    });
  }
  $("clear").onclick = function () { if (busy) return; if (asking) clear(); else row(true); };
  // Once a day at most: say so when the drive or the cache is nearly full.
  function warn(s) {
    if (!s || !s.drives[0] || s.cache < 2 * GB) return; var d = s.drives[0], l = low(d); if (!l && !full(s)) return;
    var day = new Date().toDateString(); try { if (localStorage.getItem("vaes.space") === day) return; } catch (e) {}
    if (ping.busy() || window.vaesAuto && window.vaesAuto.busy && window.vaesAuto.busy()) return;
    try { localStorage.setItem("vaes.space", day); } catch (e) {}
    ping.show({ kind: "space", title: l ? "Only " + gb(d.free) + " left on " + d.name : "After Effects’ cache is full", text: "Saved previews are using " + gb(s.cache) + ". You can clear them.", other: "Later", button: "Show me",
      action: function () { document.querySelector('.tab[data-tab="home"]').click(); row(true); var b = document.querySelector(".body"), r = card.getBoundingClientRect(), v = b.getBoundingClientRect(); b.scrollTop += r.top - v.top - (v.height - r.height) / 2; } });
  }
  var old = read(); if (old) draw(old);
  jsx("vaesSpaceInfo()", function (r) { var p = String(r).split("|"); if (p[0] === "ok") { info.folder = decodeURIComponent(p[1] || ""); info.max = +p[2] || 0; } setTimeout(function () { measure(warn); }, 1500); });
  setInterval(function () { var gap = Date.now() - started; if (!busy && !asking && (gap > 600000 || gap > 60000 && card.offsetParent)) measure(warn); }, 5000);
})();
