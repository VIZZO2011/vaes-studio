// Captions tab: listen to a clip, then add text that fades in and out.
(function () {
  var $ = function (id) { return document.getElementById("cap-" + id); };
  if (!$("go")) return;
  var cep = window.cep, host = window.__adobe_cep__, timer = 0, busy = false;
  function sys(k) { return decodeURIComponent(host.getSystemPath(k)).replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, ""); }
  function say(t, bad) { $("msg").textContent = t; $("msg").className = "note" + (bad ? " bad" : ""); }
  function bar(p) { $("go").style.setProperty("--done", (p || 0) + "%"); }
  function end(t, bad) { clearInterval(timer); busy = false; $("go").firstChild.textContent = "Caption"; bar(0); say(t, bad); look(); }
  // Show which layer is clicked; the button only works once there is one with sound.
  function look() {
    if (!host || busy || !$("pick").offsetParent) return;
    host.evalScript("vaesCaptionPick()", function (r) {
      if (busy) return;
      var ok = r.indexOf("ok|") === 0;
      $("pick").className = ok ? "ok" : ""; $("pick").textContent = /^(ok|no)\|/.test(r) ? r.slice(3) : "Click a clip in your timeline";
      $("go").disabled = !ok;
    });
  }
  function picked(name) { return document.querySelector("#tab-captions input[name=" + name + "]:checked").value; }
  function jsx(call, done) {
    host.evalScript("$.evalFile(" + JSON.stringify(sys("extension") + "/jsx/captions.jsx") + "); " + call, function (r) {
      done(/^EvalScript error/.test(r) ? "After Effects couldn't run that. Close any open dialog and try again." : r);
    });
  }
  // Any Python on this PC can do the one-time setup; the tracker's is tried first.
  function pythons() {
    var local = sys("userData").replace(/\/Roaming\/?$/, "/Local") + "/Programs/Python/", list = [sys("extension") + "/tracker/.venv/Scripts/pythonw.exe"];
    ["314", "313", "312", "311", "310"].forEach(function (v) { list.push(local + "Python" + v + "/pythonw.exe"); });
    return list.concat(local + "Launcher/pyw.exe", "C:/Windows/pyw.exe").filter(function (p) { return !cep.fs.stat(p).err; });
  }
  function group(words, per) {
    var out = [], cur = [];
    words.forEach(function (w, i) {
      cur.push(w);
      var next = words[i + 1];
      if (cur.length >= per || !next || next.start - w.end > 0.6 || /[.!?]["')]?$/.test(w.word)) {
        out.push({ text: cur.map(function (x) { return x.word; }).join(" "), start: cur[0].start, end: w.end }); cur = [];
      }
    });
    out.forEach(function (c, i) { // keep very quick captions up long enough to read, without overlapping the next
      var limit = out[i + 1] ? out[i + 1].start : Infinity;
      c.end = Math.max(c.end, Math.min(limit, Math.max(c.start + 0.5, c.end + 0.15)));
    });
    return out;
  }
  function add(src, words) {
    var heard = words.map(function (w) { return { word: w.word, start: Math.max(src.from, src.start + w.start * src.rate), end: Math.min(src.to, src.start + w.end * src.rate) }; })
      .filter(function (w) { return w.end > w.start; });
    if (!heard.length) return end("I couldn't hear any words in that clip.", true);
    var caps = group(heard, +picked("cap-words"));
    caps.forEach(function (c) { c.end = Math.min(c.end, src.to); if ($("caps").checked) c.text = c.text.toUpperCase(); });
    var data = JSON.stringify({ comp: src.comp, index: src.index, layerId: src.layerId, name: src.name, style: picked("cap-style"), captions: caps })
      .replace(/[\u007f-\uffff]/g, function (ch) { return "\\u" + ("000" + ch.charCodeAt(0).toString(16)).slice(-4); });
    jsx("vaesAddCaptions(" + data + ")", function (r) {
      if (r.indexOf("ok:") === 0) end("Added " + r.slice(3) + " captions to your clip. To fix a word, double-click its text layer."); else end(r, true);
    });
  }
  function listen(src) {
    var dir = sys("userData") + "/VAES", out = dir + "/captions.json", py = pythons()[0];
    if (!py) return end("Captions needs Python. Press Set up Tracker on the Tracker tab, then try again.", true);
    cep.fs.makedir(dir);
    cep.fs.writeFile(out, '{"state":"run","message":"Starting"}');
    var job = cep.process.createProcess(py, sys("extension") + "/py/captions.py", src.file, out, String((src.from - src.start) / src.rate), String((src.to - src.start) / src.rate));
    if (job.err) return end("Couldn't start the listener (error " + job.err + ").", true);
    var dead = 0;
    timer = setInterval(function () {
      var d; try { d = JSON.parse(cep.fs.readFile(out).data); } catch (e) { return; }
      if (d.state === "done") { clearInterval(timer); return add(src, d.words); }
      if (d.state === "error") return end("Captions stopped. " + d.message, true);
      say(d.message + (d.percent ? " " + d.percent + "%" : "…")); bar(d.percent);
      var alive = cep.process.isRunning(job.data);
      if (!alive.err && !alive.data && ++dead > 3) end("The listener closed without an answer. Last step: " + d.message + ".", true);
    }, 1000);
  }
  $("go").onclick = function () {
    if (!cep || !host) return say("Open this inside After Effects.", true);
    busy = true; $("go").disabled = true; $("go").firstChild.textContent = "Listening…";
    jsx("vaesCaptionSource()", function (r) {
      var p = r.split("|");
      if (p[0] !== "ok") return end(r, true);
      say("Listening to " + p.slice(9).join("|"));
      listen({ comp: +p[1], start: +p[2], rate: +p[3], from: +p[4], to: +p[5], file: p[6], index: +p[7], layerId: +p[8], name: p.slice(9).join("|") });
    });
  };
  $("remove").onclick = function () { if (host) jsx("vaesRemoveCaptions()", function (r) { say(r.replace(/^ok:/, ""), r.indexOf("ok:") !== 0); }); };
  document.querySelector('.tab[data-tab="captions"]').addEventListener("click", function () { if (host) jsx("1", function () { setTimeout(look, 50); }); });
  setInterval(look, 1000); // only asks After Effects while this tab is showing
  // Live sample of the chosen look.
  var text = "this is how your captions will look on your edit".split(" "), at = 0;
  function sample() {
    var n = +picked("cap-words"), s = $("sample"), line = text.slice(at, at + n).join(" ");
    if (at >= text.length) { at = 0; line = text.slice(0, n).join(" "); }
    at += n; s.textContent = $("caps").checked ? line.toUpperCase() : line; s.className = picked("cap-style");
    s.style.animation = "none"; s.offsetWidth; s.style.animation = "";
  }
  $("sample").addEventListener("animationend", sample);
  $("caps").onchange = sample;
  document.querySelectorAll("#tab-captions input[type=radio]").forEach(function (x) { x.onchange = function () { at = 0; sample(); }; });
  sample();
})();
