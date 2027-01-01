// Captions tab: listen to a clip, then caption it in The Classic style.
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
  // Short phrases: break at pauses, at the end of a sentence, at commas, or after 6 words.
  function group(words) {
    var out = [], cur = [];
    words.forEach(function (w, i) {
      cur.push(w);
      var next = words[i + 1];
      if (cur.length >= 6 || !next || next.start - w.end > 0.5 || /[.!?]["')]?$/.test(w.word) || (cur.length >= 3 && /[,;:]$/.test(w.word))) {
        out.push({ text: cur.map(function (x) { return x.word; }).join(" "), start: cur[0].start, end: w.end }); cur = [];
      }
    });
    return out;
  }
  function add(src, words) {
    var heard = words.map(function (w) { return { word: w.word, start: Math.max(src.from, src.start + w.start * src.rate), end: Math.min(src.to, src.start + w.end * src.rate) }; })
      .filter(function (w) { return w.end > w.start; });
    if (!heard.length) return end("I couldn't hear any words in that clip.", true);
    var caps = group(heard);
    // Hold each caption into the gap after it, so the outro plays after the words are said.
    caps.forEach(function (c, i) { c.end = Math.max(c.end, Math.min(c.end + 0.9, caps[i + 1] ? caps[i + 1].start : Infinity, src.to)); });
    build(src, caps);
  }
  // ---- building: one step at a time, each written down first, so a crash leaves a note of where it was ----
  var LOG = function () { return sys("userData") + "/VAES/captions-log.json"; }, SET = function () { return sys("userData") + "/VAES/captions-settings.json"; };
  var NAMES = { text: "adding the text", animate: "animating the text", a: "the first compose", p2: "adding text 2", b: "the second compose", p3: "adding the shake and blur", show: "showing the finished caption" };
  function note(d) { d.at = new Date().toISOString(); cep.fs.writeFile(LOG(), JSON.stringify(d)); }
  function code(v) { return JSON.stringify(v).replace(/[\u007f-\uffff]/g, function (ch) { return "\\u" + ("000" + ch.charCodeAt(0).toString(16)).slice(-4); }); }
  function build(src, caps) {
    var blur = $("blur").checked, todo = [], made = 0, missing = "", size = "";
    bar(0); $("go").firstChild.textContent = "Building…";
    caps.forEach(function (q, i) {
      var n = i + 1;
      todo.push(["text", n, "vaesCapText(" + n + "," + code({ text: q.text, start: q.start, end: q.end }) + ")"], ["animate", n, "vaesCapAnimate(" + n + ")"],
        ["a", n, "vaesCapCompose(" + n + ",'a')"], ["p2", n, "vaesCapPreset(" + n + ",2)"], ["b", n, "vaesCapCompose(" + n + ",'b')"]);
      if (blur) todo.push(["p3", n, "vaesCapPreset(" + n + ",3)"]);
    });
    function stop(why, step) {
      host.evalScript("vaesCapEnd()", function () { note({ state: "failed", step: step, why: why }); end("Captions stopped while " + (NAMES[step] || "starting") + ": " + why, true); });
    }
    function next(i) {
      if (i >= todo.length) {
        note({ state: "working", step: "show", blur: blur, size: size });
        return host.evalScript("vaesCapEnd()", function () {
          setTimeout(function () { host.evalScript("1", function () { // it answered, so the finished caption is on screen and fine
            note({ state: "done", captions: caps.length, blur: blur, size: size });
            end("Added " + caps.length + (caps.length === 1 ? " caption" : " captions") + " to your clip." + (missing ? " I left out the shake and blur: it needs " + missing + "." : ""));
          }); }, 2500);
        });
      }
      var t = todo[i];
      note({ state: "working", step: t[0], caption: t[1], of: caps.length, blur: blur, size: size });
      say("Caption " + t[1] + " of " + caps.length + ": " + NAMES[t[0]]); bar(Math.round(100 * i / todo.length));
      host.evalScript(t[2], function (r) {
        if (r.indexOf("ok|") !== 0) return stop(/^EvalScript error/.test(r) ? "After Effects couldn't run that step" : r, t[0]);
        setTimeout(function () { next(i + 1); }, 90); // let After Effects breathe
      });
    }
    note({ state: "working", step: "start", blur: blur });
    jsx("vaesCapBegin(" + code({ comp: src.comp, root: sys("extension"), index: src.index, layerId: src.layerId, name: src.name }) + ")", function (r) {
      if (r.indexOf("ok|") !== 0) return stop(r, "start");
      var p = r.split("|"); size = p[2];
      if (blur && p[1]) { missing = p[1]; blur = false; todo = todo.filter(function (t) { return t[0] !== "p3"; }); }
      next(0);
    });
  }
  // After a crash: say where it happened and switch off the part that did it.
  function afterCrash() {
    var set = {}, log = {};
    try { set = JSON.parse(cep.fs.readFile(SET()).data); } catch (e) {}
    try { log = JSON.parse(cep.fs.readFile(LOG()).data); } catch (e) {}
    $("blur").checked = set.blur !== false;
    if (log.state !== "working") return;
    jsx("vaesPause(false)", function () {}); // in case only the panel was closed
    var plugin = log.step === "p3" || (log.step === "show" && log.blur);
    if (plugin) { $("blur").checked = false; cep.fs.writeFile(SET(), '{"blur":false}'); }
    say("After Effects closed last time while " + (NAMES[log.step] || "starting") + (plugin ? ", so I've switched Shake and blur off." : ". Tell Claude this message."), true);
    log.state = "crashed"; cep.fs.writeFile(CRASH(), JSON.stringify(log)); cep.fs.writeFile(LOG(), JSON.stringify(log));
  }
  function CRASH() { return sys("userData") + "/VAES/captions-last-crash.json"; }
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
  $("blur").onchange = function () { if (cep) cep.fs.writeFile(SET(), JSON.stringify({ blur: this.checked })); };
  if (cep && host) afterCrash();
  // Live sample of The Classic: words appear, letters leave left to right, spacing slowly opens.
  var lines = ["this is the classic", "every word you say", "right on your clip"], at = 0;
  function sample() {
    var box = $("sample"), count = 0; box.innerHTML = "";
    lines[at++ % lines.length].split(" ").forEach(function (word, w) {
      var s = document.createElement("span"); s.style.animationDelay = w * 0.16 + "s";
      word.split("").forEach(function (ch) { var i = document.createElement("i"); i.textContent = ch; i.style.animationDelay = 1.5 + count++ * 0.06 + "s"; s.appendChild(i); });
      box.appendChild(s);
    });
    box.style.animation = "none"; box.offsetWidth; box.style.animation = "";
  }
  $("sample").addEventListener("animationend", function (e) { if (e.target === this) sample(); });
  sample();
})();
