// Auto Edit tab: effects from a project + your clips, song and beat marks = a new edit every time.
(function () {
  var $ = function (id) { return document.getElementById("au-" + id); };
  if (!$("go")) return;
  var cep = window.cep, host = window.__adobe_cep__, audio = $("audio"), busy = false, style = null, have = null, wave = null, wanted = 0;
  var st = { styles: [], on: "", off: {}, clips: [], song: null, marks: [], intro: false, loop: true, amount: 1, size: "1080x1080", last: 0 };
  function sys(k) { return decodeURIComponent(host.getSystemPath(k)).replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, ""); }
  var dir = host ? sys("userData") + "/VAES" : "", tmp = dir + "/auto", raf = 0;
  function say(t, bad) { $("msg").textContent = t || ""; $("msg").className = "note" + (bad ? " bad" : ""); }
  function url(p) { return "file:///" + encodeURI(p.replace(/\\/g, "/").replace(/^\//, "")).replace(/#/g, "%23").replace(/\?/g, "%3F"); }
  function base(p) { return p.split(/[\\/]/).pop(); }
  function code(v) { return JSON.stringify(v).replace(/[\u007f-\uffff]/g, function (ch) { return "\\u" + ("000" + ch.charCodeAt(0).toString(16)).slice(-4); }); }
  function save() { if (cep) cep.fs.writeFile(dir + "/auto.json", JSON.stringify(st)); }
  function jsx(call) {
    return new Promise(function (done) {
      host.evalScript("$.evalFile(" + code(sys("extension") + "/jsx/autoedit.jsx") + "); " + call, function (r) { done(/^EvalScript error/.test(r) ? "After Effects couldn't run that. Close any open dialog and try again." : r); });
    });
  }
  function bytes(path) {
    return new Promise(function (ok, no) {
      var x = new XMLHttpRequest(); x.open("GET", url(path)); x.responseType = "arraybuffer";
      x.onload = function () { if (x.response && x.response.byteLength) ok(x.response); else x.onerror(); };
      x.onerror = function () {
        var r = cep ? cep.fs.readFile(path, "Base64") : { err: 1 }; if (r.err) return no(new Error("I can't read " + base(path)));
        var s = atob(r.data), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); ok(u.buffer);
      };
      x.send();
    });
  }
  function b64(u) { var s = ""; for (var i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (tag === "button") e.type = "button"; return e; }

  // ---- styles ----
  var GROUPS = [["move", "Moves"], ["shake", "Shakes"], ["flash", "Flashes and light"], ["glitch", "Glitches"], ["speed", "Speed"], ["trail", "Motion blur"], ["look", "Colour"]];
  function styles() {
    var box = $("styles"); box.innerHTML = "";
    if (!st.styles.length) box.appendChild(el("p", "cl-empty", "")).innerHTML = "<b>No styles yet</b>Add a project file (.aep). I'll copy its effects without opening it.";
    st.styles.forEach(function (s) {
      var w = el("div", "au-style" + (s.file === st.on ? " on" : "")), b = el("button", "", s.name), x = el("button", "au-x", "✕");
      b.setAttribute("aria-pressed", s.file === st.on); b.onclick = function () { st.on = s.file; save(); load(); };
      x.title = "Delete style"; x.setAttribute("aria-label", "Delete " + s.name);
      x.onclick = function () {
        if (x.textContent === "✕") { x.textContent = "Delete?"; return; }
        cep.fs.deleteFile(s.file); delete st.off[s.file]; st.styles.splice(st.styles.indexOf(s), 1); if (st.on === s.file) st.on = st.styles.length ? st.styles[0].file : ""; save(); load();
      };
      w.appendChild(b); w.appendChild(x); box.appendChild(w);
    });
  }
  function load() {
    styles(); style = null; $("fx").innerHTML = ""; ready();
    if (!st.on) return;
    var me = st.on, turn = ++wanted; $("fx").appendChild(el("p", "note", "Reading the effects…"));
    Promise.all([bytes(me), have || jsx("vaesAeHave()").then(function (r) { have = {}; r.split("\n").forEach(function (m) { have[m] = 1; }); return have; })]).then(function (r) {
      if (turn !== wanted) return;
      style = window.VaesAep.read(r[0]);
      if (!style.parts.length) throw new Error("I couldn't find any clip effects in that project.");
      effects(); ready();
    }).catch(function (e) { if (turn === wanted) { style = null; $("fx").innerHTML = ""; $("fx").appendChild(el("p", "note bad", e.message)); ready(); } });
  }
  function off() { return st.off[st.on] = st.off[st.on] || {}; }
  function installed(e) { return !!have[e.match] || /^ADBE /.test(e.match); }
  function allow(type) { return function (e) { return installed(e) && !off()[type + ":" + e.name]; }; }
  // One switch per effect, grouped by what it does. The number is how many versions the project has.
  function effects() {
    var box = $("fx"); box.innerHTML = "";
    GROUPS.forEach(function (g) {
      var names = {}, list = [];
      style.parts.forEach(function (p) { if (p.type === g[0]) p.list.forEach(function (e) { if (!names[e.name]) list.push(names[e.name] = { n: 0, e: e }); names[e.name].n++; }); });
      if (!list.length) return;
      var wrap = el("div", "au-group"), head = el("div", "au-gh"), all = el("button", "au-all"), row = el("div", "au-pills");
      head.appendChild(el("b", "", g[1])); head.appendChild(all); wrap.appendChild(head); wrap.appendChild(row);
      function live() { return list.filter(function (x) { return installed(x.e); }); }
      function paint() {
        row.innerHTML = ""; all.textContent = live().some(function (x) { return !off()[g[0] + ":" + x.e.name]; }) ? "Turn all off" : "Turn all on"; all.hidden = live().length < 2;
        list.forEach(function (x) {
          var key = g[0] + ":" + x.e.name, ok = installed(x.e), b = el("button", ok ? "" : "gone", x.e.name), yes = ok && !off()[key];
          if (x.n > 1) b.appendChild(el("small", "", "×" + x.n));
          b.setAttribute("aria-pressed", yes); b.disabled = !ok; if (!ok) b.title = "This plugin isn't installed";
          b.onclick = function () { if (off()[key]) delete off()[key]; else off()[key] = 1; save(); paint(); ready(); };
          row.appendChild(b);
        });
      }
      all.onclick = function () { var some = live().some(function (x) { return !off()[g[0] + ":" + x.e.name]; }); live().forEach(function (x) { var k = g[0] + ":" + x.e.name; if (some) off()[k] = 1; else delete off()[k]; }); save(); paint(); ready(); };
      paint(); box.appendChild(wrap);
    });
    if (style.effects.some(function (e) { return !installed(e); })) box.appendChild(el("p", "note", "Crossed out effects need a plugin you don't have."));
  }
  $("add").onclick = function () {
    if (!cep) return say("Open this inside After Effects.", true);
    var r = cep.fs.showOpenDialogEx(false, false, "Choose a project to copy the effects from", "", ["aep"]);
    if (!r.data || !r.data[0]) return;
    var src = r.data[0], name = base(src).replace(/\.aep$/i, ""), dst = dir + "/styles/" + Date.now() + ".aep";
    say("Copying the effects from " + name + "…");
    bytes(src).then(function (b) {
      if (!window.VaesAep.read(b).parts.length) throw new Error("I couldn't find any clip effects in that project.");
      cep.fs.makedir(dir + "/styles");
      if (cep.fs.writeFile(dst, b64(new Uint8Array(b)), "Base64").err) throw new Error("I couldn't save the style.");
      st.styles.push({ name: name, file: dst }); st.on = dst; save(); say(name + " is ready. Turn off anything you don't want."); load();
    }).catch(function (e) { say(e.message, true); });
  };

  // ---- clips ----
  function clips() {
    var box = $("clips"); box.innerHTML = "";
    st.clips.forEach(function (c, i) {
      var d = el("div", "au-clip"), v = el("video"), x = el("button", "au-x", "✕");
      v.muted = true; v.preload = "metadata"; v.src = url(c.file) + "#t=" + ((c.a || 0) + 0.3); v.title = c.name;
      v.onloadedmetadata = function () { if (isFinite(v.duration)) c.dur = v.duration; };
      v.onerror = function () { d.classList.add("blank"); d.setAttribute("data-n", c.name); };
      x.title = "Remove"; x.setAttribute("aria-label", "Remove " + c.name); x.onclick = function () { st.clips.splice(i, 1); save(); clips(); ready(); };
      d.appendChild(v); d.appendChild(x); box.appendChild(d);
    });
    var add = el("button", "au-more", st.clips.length ? "+" : "+ Add clips"); add.setAttribute("aria-label", "Add clips"); if (!st.clips.length) add.classList.add("big"); add.onclick = pick; box.appendChild(add);
  }
  function pick() {
    if (!cep) return say("Open this inside After Effects.", true);
    var r = cep.fs.showOpenDialogEx(true, false, "Choose your clips", "", ["mp4", "mov", "m4v", "webm", "avi", "mkv", "png", "jpg", "jpeg"]);
    (r.data || []).forEach(function (f) { st.clips.push({ file: f, a: 0, b: 0, name: base(f) }); }); save(); clips(); ready();
  }
  $("comp").onclick = function () {
    if (!host) return say("Open this inside After Effects.", true);
    jsx("vaesAeComp()").then(function (r) {
      if (r.indexOf("comp|") !== 0) return say(r.replace(/^no\|/, ""), true);
      var got = [], marks = [], song = null, un = decodeURIComponent;
      r.split("\n").forEach(function (line) {
        var p = line.split("|");
        if (p[0] === "comp") { var s = p[1] + "x" + p[2]; st.fps = +p[3]; st.size = s; }
        if (p[0] === "clip") got.push({ file: un(p[1]), a: +p[2], b: +p[3], name: un(p[4]) });
        if (p[0] === "song") song = { file: un(p[1]), at: +p[2], a: p[3] - p[2], b: p[4] - p[2], name: un(p[5]) };
        if (p[0] === "mark") marks.push(+p[1]);
      });
      if (got.length) st.clips = got;
      if (song) { st.song = song; marks = marks.map(function (t) { return t - song.at; }); } else if (marks.length) st.song = null;
      if (marks.length) st.marks = marks.sort(function (x, y) { return x - y; });
      save(); clips(); opts(); music(); ready();
      say("Found " + got.length + (got.length === 1 ? " clip, " : " clips, ") + (song ? "a song and " : "no song and ") + marks.length + " beat marks.");
    });
  };

  // ---- song and beats ----
  $("song").onclick = function () {
    if (!cep) return say("Open this inside After Effects.", true);
    var r = cep.fs.showOpenDialogEx(false, false, "Choose a song", "", ["mp3", "wav", "m4a", "aac", "ogg", "flac", "aif", "aiff", "mp4", "mov"]);
    if (!r.data || !r.data[0]) return;
    st.song = { file: r.data[0], a: 0, b: 0, name: base(r.data[0]) }; st.marks = []; save(); music(); ready();
  };
  function music() {
    wave = null; audio.pause(); $("beats").hidden = !st.song; $("song").textContent = st.song ? "Change song" : "Add song";
    if (!st.song) return draw();
    var me = st.song; audio.src = url(me.file); audio.onloadedmetadata = function () { if (!me.b && isFinite(audio.duration)) { me.b = audio.duration; save(); ready(); } audio.currentTime = me.a || 0; draw(); };
    bytes(me.file).then(function (b) { var C = window.AudioContext || window.webkitAudioContext, c = new C(); return c.decodeAudioData(b).then(function (x) { c.close(); return x; }); }).then(function (buf) {
      if (st.song !== me) return;
      var d = buf.getChannelData(0), hop = Math.round(buf.sampleRate / 200), n = Math.floor(d.length / hop), pk = new Float32Array(n), hit = new Float32Array(n), i, j, last = 0;
      for (i = 0; i < n; i++) { var m = 0, e = 0; for (j = 0; j < hop; j++) { var s = d[i * hop + j]; if (s < 0) s = -s; if (s > m) m = s; e += s * s; } pk[i] = m; e = Math.log(1 + 400 * e / hop); hit[i] = Math.max(0, e - last); last = e; }
      wave = { pk: pk, hit: hit, rate: buf.sampleRate / hop }; if (!me.b) me.b = buf.duration; draw(); ready();
    }).catch(function () { draw(); });
    draw();
  }
  // A tap lands on the nearest hit in the music, so your marks are tight even if your finger isn't.
  function snap(t) {
    if (!wave) return t;
    var c = Math.round(t * wave.rate), r = Math.round(0.09 * wave.rate), best = 0, at = -1, sum = 0, k = 0, i;
    for (i = Math.max(0, c - r * 4); i < Math.min(wave.hit.length, c + r * 4); i++) { sum += wave.hit[i]; k++; }
    for (i = Math.max(0, c - r); i <= Math.min(wave.hit.length - 1, c + Math.round(r * 0.6)); i++) if (wave.hit[i] > best) { best = wave.hit[i]; at = i; }
    return at >= 0 && best > 4 * sum / (k || 1) ? at / wave.rate : t;
  }
  function tap() {
    if (!st.song) return;
    if (audio.paused) { audio.play(); return; }
    var t = snap(audio.currentTime - 0.03);
    if (!st.marks.some(function (m) { return Math.abs(m - t) < 0.09; })) { st.marks.push(t); st.marks.sort(function (x, y) { return x - y; }); st.undo = (st.undo || []).concat(t).slice(-200); save(); }
    $("hit").classList.remove("pop"); void $("hit").offsetWidth; $("hit").classList.add("pop"); draw(); ready();
  }
  $("hit").onpointerdown = function (e) { e.preventDefault(); tap(); };
  $("play").onclick = function () { if (audio.paused) audio.play(); else audio.pause(); };
  audio.onplay = function () { $("play").textContent = "Pause"; tick(); }; audio.onpause = audio.onended = function () { $("play").textContent = "Play"; draw(); };
  $("undo").onclick = function () { var u = st.undo || [], t = u.pop(); if (t === undefined) t = st.marks[st.marks.length - 1]; st.marks = st.marks.filter(function (m) { return m !== t; }); save(); draw(); ready(); };
  $("clear").onclick = function () { st.marks = []; st.undo = []; save(); draw(); ready(); };
  document.addEventListener("keydown", function (e) {
    if (!$("go").offsetParent || e.repeat || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.type !== "checkbox") return;
    if (e.key === "b" || e.key === "B") { e.preventDefault(); tap(); }
  });
  var SPAN = 8;
  function view() { var end = (st.song && st.song.b) || audio.duration || SPAN; return Math.max(0, Math.min(audio.currentTime - SPAN * 0.35, Math.max(0, end - SPAN))); }
  function tick() { cancelAnimationFrame(raf); draw(); if (!audio.paused && $("go").offsetParent) raf = requestAnimationFrame(tick); else if (!audio.paused) { audio.pause(); } }
  function fit(c) { var r = window.devicePixelRatio || 1, w = c.clientWidth, h = +c.getAttribute("height"); if (!c._h) c._h = h; if (c.width !== w * r) { c.width = w * r; c.height = c._h * r; c.style.height = c._h + "px"; } var g = c.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, c._h); return { g: g, w: w, h: c._h }; }
  function draw() {
    if (!st.song || !$("wave").clientWidth) return;
    var c = fit($("wave")), a = view(), px = c.w / SPAN, x, i, g = c.g, end = st.song.b || audio.duration || 1;
    for (x = 0; x < c.w; x += 3) {
      var t = a + x / px, m = 0; if (wave) for (i = Math.floor(t * wave.rate); i < (t + 3 / px) * wave.rate && i < wave.pk.length; i++) m = Math.max(m, wave.pk[i]);
      var h = Math.max(1.5, m * (c.h - 22)); g.fillStyle = t < audio.currentTime ? "#ffb488" : "#ffffff66"; g.fillRect(x, (c.h - h) / 2 + 4, 2, h);
    }
    st.marks.forEach(function (t) { var X = (t - a) * px; if (X < -8 || X > c.w + 8) return; g.fillStyle = "#fff"; g.fillRect(X - 0.75, 9, 1.5, c.h - 9); g.beginPath(); g.moveTo(X, 12); g.lineTo(X - 5.5, 5); g.lineTo(X, -2); g.lineTo(X + 5.5, 5); g.fill(); });
    g.fillStyle = "#e86080"; g.fillRect((audio.currentTime - a) * px - 1, 0, 2, c.h);
    var o = fit($("map")); g = o.g; g.fillStyle = "#ffffff26"; g.fillRect(0, 7, o.w, 2); g.fillStyle = "#fff"; st.marks.forEach(function (t) { g.fillRect(t / end * o.w, 3, 1, 10); }); g.fillStyle = "#e86080"; g.fillRect(audio.currentTime / end * o.w - 1, 0, 3, 16);
  }
  // Click a mark to remove it, anywhere else to jump there.
  $("wave").onclick = function (e) {
    var px = this.clientWidth / SPAN, t = view() + e.offsetX / px, near = st.marks.filter(function (m) { return Math.abs(m - t) * px < 7; })[0];
    if (near !== undefined) { st.marks.splice(st.marks.indexOf(near), 1); save(); ready(); } else audio.currentTime = t; draw();
  };
  $("map").onclick = function (e) { audio.currentTime = e.offsetX / this.clientWidth * ((st.song && st.song.b) || audio.duration || 0); setTimeout(draw, 30); };
  audio.onseeked = draw; window.addEventListener("resize", draw);

  // ---- layout and building ----
  function opts() {
    $("intro").checked = st.intro; $("loop").checked = st.loop;
    Array.prototype.forEach.call($("amount").children, function (b) { var y = +b.getAttribute("data-v") === st.amount; b.className = y ? "on" : ""; b.setAttribute("aria-pressed", y); });
    var any = false; Array.prototype.forEach.call($("size").children, function (b) { var y = b.getAttribute("data-v") === st.size; any = any || y; b.className = y ? "on" : ""; b.setAttribute("aria-pressed", y); });
    if (!any && !/^\d+x\d+$/.test(st.size)) st.size = "1080x1080";
  }
  $("intro").onchange = function () { st.intro = this.checked; save(); ready(); }; $("loop").onchange = function () { st.loop = this.checked; save(); ready(); };
  $("amount").onclick = function (e) { var v = e.target.getAttribute("data-v"); if (v !== null) { st.amount = +v; save(); opts(); } };
  $("size").onclick = function (e) { var v = e.target.getAttribute("data-v"); if (v) { st.size = v; save(); opts(); } };
  function clock(t) { t = Math.max(0, t); return Math.floor(t / 60) + ":" + ("0" + Math.floor(t % 60)).slice(-2); }
  function ready() {
    var R = st.marks.length ? window.VaesPlan.range(st.marks, st.song && st.song.b ? st.song : null, st.intro) : null, miss = [];
    $("count").textContent = R ? st.marks.length + (st.marks.length === 1 ? " beat mark" : " beat marks") + ". The edit will be " + (R.cuts.length - 1) + " parts, " + (st.song ? clock(R.start) + " to " + clock(R.start + R.len) + " of the song." : R.len.toFixed(1) + " seconds long.")
      : st.song ? "Press Play, then tap along with the button or the B key. Each tap is a cut." : "Add a song and tap the beats, or mark them in your comp and press “Use my open comp”.";
    if (!style) miss.push("a style"); if (!st.clips.length) miss.push("clips"); if (!R) miss.push("beat marks");
    if (busy) return;
    $("go").disabled = !!miss.length; $("go").firstChild.textContent = st.last ? "Shuffle a new edit" : "Make edit"; $("remove").hidden = !st.last;
    if (miss.length && !$("msg").textContent) say("Still needs " + miss.join(", ").replace(/, ([^,]*)$/, " and $1") + "."); else if (!miss.length && /^Still needs/.test($("msg").textContent)) say("");
    else if (miss.length && /^Still needs/.test($("msg").textContent)) say("Still needs " + miss.join(", ").replace(/, ([^,]*)$/, " and $1") + ".");
  }
  function bar(p, t) { $("go").style.setProperty("--done", p + "%"); $("go").firstChild.textContent = t; }
  function done(t, bad) { busy = false; bar(0, ""); opts(); say(t, bad); ready(); }
  $("go").onclick = function () {
    if (busy || !host) return;
    busy = true; $("go").disabled = true; audio.pause(); say(""); bar(3, "Planning…");
    var size = st.size.split("x"), song = st.song && st.song.b ? st.song : null, plan, n = 0, made = [], lost = {}, root = 0, comp = 0;
    try {
      plan = window.VaesPlan.make({ parts: style.parts, allow: function (e) { return allow(typeOf(e))(e); }, clips: st.clips, marks: st.marks, song: song, intro: st.intro, loop: st.loop, amount: st.amount, seed: (Date.now() ^ Math.random() * 1e9) >>> 0 });
    } catch (e) { return done("I couldn't plan that edit: " + e.message, true); }
    // A preset file for each effect, timed to its beat.
    function file(x) { var p = tmp + "/" + (n++) + ".ffx"; if (cep.fs.writeFile(p, b64(window.VaesAep.preset(style.file, x.e, x.squeeze)), "Base64").err) throw new Error("I couldn't write to " + tmp); made.push(p); return p; }
    function typeOf(e) { for (var i = 0; i < style.parts.length; i++) if (style.parts[i].list.indexOf(e) >= 0) return style.parts[i].type; return ""; }
    function tidy() { made.forEach(function (p) { cep.fs.deleteFile(p); }); }
    function put(beat, fx, tile, label, at) {
      var files = fx.map(file);
      return jsx("vaesAeFx(" + [comp, beat, code(files), tile || 0, code(label), at || 0].join(",") + ")").then(function (r) {
        if (r.indexOf("ok|") !== 0) throw new Error(r);
        r.slice(3).split(",").forEach(function (i) { if (i !== "") lost[fx[+i].e.name] = 1; });
      });
    }
    cep.fs.makedir(tmp); st.count = (st.count || 0) + 1;
    var send = { name: "VAES edit " + st.count, w: +size[0], h: +size[1], fps: st.fps || 60, len: plan.len, song: song ? { file: song.file, at: plan.start } : null, marks: plan.marks,
      parts: plan.parts.map(function (s) { return { name: s.name, a: s.a, b: s.b, file: s.file, start: s.start, from: s.from, to: s.to, intro: s.intro, loop: s.loop, seam: s.seam }; }) };
    bar(6, "Cutting to the beat…");
    jsx("vaesAeStart(" + code(send) + ")").then(function (r) {
      var p = r.split("|"); if (p[0] !== "ok") throw new Error(r); comp = +p[1]; root = +p[2]; st.last = root; save();
      var step = Promise.resolve();
      plan.parts.forEach(function (s, i) { step = step.then(function () { bar(8 + 84 * i / plan.parts.length, "Effects " + (i + 1) + " of " + plan.parts.length); if (s.fx.length) return put(i, s.fx, s.tile, s.name, s.tileAt); }); });
      return step.then(function () { bar(92, "Motion blur…"); if (!plan.trail.length) return;
        return jsx("vaesAeBlur(" + comp + "," + code(file(plan.trail[0])) + ")").then(function (r) { var q = r.split("|"); if (q[0] !== "ok") throw new Error(r); comp = +q[1]; if (q[2]) lost[plan.trail[0].e.name] = 1; }); }).then(function () { bar(95, "Colour…"); if (plan.look.length) return put(-1, plan.look, 0, "COLOUR (turn off if you don't want it)"); });
    }).then(function () { return jsx("vaesAeEnd(" + comp + ")"); }).then(function () {
      tidy(); var l = Object.keys(lost);
      done("VAES edit " + st.count + " is open: " + plan.parts.length + " parts." + (l.length ? " These didn't load: " + l.join(", ") + "." : "") + " Press Shuffle for a different one.", l.length > 0);
    }).catch(function (e) { tidy(); done(e.message, true); });
  };
  $("remove").onclick = function () { if (!host || busy) return; jsx("vaesAeRemove(" + (st.last || 0) + ")").then(function (r) { st.last = 0; save(); say(r.indexOf("ok|") === 0 ? "Removed. Your other comps weren't touched." : r); ready(); }); };

  var begun = false;
  document.querySelector('.tab[data-tab="auto"]').addEventListener("click", function () {
    if (begun) return draw(); begun = true; clips(); opts(); music(); load();
  });
  Array.prototype.forEach.call(document.querySelectorAll(".tab:not([data-tab=auto])"), function (b) { b.addEventListener("click", function () { audio.pause(); }); });
  if (cep) { cep.fs.makedir(dir); var r = cep.fs.readFile(dir + "/auto.json"); if (!r.err) try { var o = JSON.parse(r.data); for (var k in o) st[k] = o[k]; } catch (e) {} st.last = 0; }
  window.vaesAuto = { st: st, show: function () { clips(); opts(); music(); load(); } };
})();
