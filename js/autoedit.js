// Auto Edit tab: effects from a project + your clips, song and beat marks = a new edit every time.
(function () {
  var $ = function (id) { return document.getElementById("au-" + id); };
  if (!$("go")) return;
  var cep = window.cep, host = window.__adobe_cep__, audio = $("audio"), hearing = null, busy = false, style = null, have = null, wave = null, wanted = 0;
  var st = { styles: [], on: "", off: {}, clips: [], song: null, marks: [], intro: false, loop: true, twice: null, take: 0, amount: 1, size: "1080x1080", last: 0 };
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
  var GROUPS = [["move", "Zooms and movements"], ["tile", "Edges"], ["extra", "Warps and blurs"], ["shake", "Shakes"], ["flash", "Flashes and light"], ["glitch", "Glitches"], ["speed", "Speed"], ["trail", "Motion blur"], ["look", "Colour"]];
  // The vaes presets: every zoom and movement is S_BlurMoCurves and the speed is vaes main twixtor. Your own copy in User Presets wins over the one that comes with VAES.
  var HOUSE = [["vaes zoom in", "move", "in"], ["vaes zoom out", "move", "in"], ["vaes zoom in zoom out", "move"], ["vaes zoom out zoom in", "move"], ["vaes slide left in", "move", "in", "left"], ["vaes slide left out", "move", "out", "left"],
    ["vaes right slide out", "move", "out"], ["vaes slide up out", "move", "out"], ["vaes down slide in", "move", "in", "down"], ["vaes down slide out", "move", "out", "down"], ["vaes intro zoom out", "move", "intro"],
    ["vaes main twixtor", "speed"], ["vaes mini shake", "shake"], ["vaes rays", "flash"]], house = null;
  function presets() {
    if (house) return Promise.resolve(house);
    return jsx("vaesAePresets(" + code(HOUSE.map(function (h) { return h[0]; })) + ")").then(function (r) {
      var mine = {}; r.split("\n").forEach(function (x) { var p = x.split("|"); if (p.length === 2) mine[p[0]] = decodeURIComponent(p[1]); });
      return Promise.all(HOUSE.map(function (h) {
        function make(path) { return bytes(path).then(function (b) { var e = window.VaesAep.fromPreset(b, h[0], h[0], h[1]); if (!e.keyed || !e.uses.length || (h[1] === "move" && e.uses.indexOf("S_BlurMoCurves") < 0)) throw new Error("not that kind of preset"); return e; }); }
        var ours = sys("extension") + "/presets/auto/" + h[0].replace(/ /g, "-") + ".ffx";
        return (mine[h[0]] ? make(mine[h[0]]).catch(function () { return make(ours); }) : make(ours)).then(function (e) { return { type: h[1], phase: h[2] || "", way: h[3] || "", list: [e], len: e.len, whole: false }; }).catch(function () { return null; });
      }));
    }).then(function (l) { return house = l.filter(Boolean); });
  }
  // Styles that come with VAES. Each is one file: every preset from a real project, and how that project puts them together.
  var PACKS = [{ id: "@z4r-shakes", name: "Z4r Shakes", by: "From your gulp edit, mixed up every time", file: "/presets/z4r-shakes.json", video: "presets/z4r-shakes.webm" }], packs = {};
  function packOf(id) { return PACKS.filter(function (p) { return p.id === id; })[0]; }
  function unpack(p) {
    if (packs[p.id]) return Promise.resolve(packs[p.id]);
    return bytes(sys("extension") + p.file).then(function (b) {
      var K = JSON.parse(new TextDecoder("utf-8").decode(b)), E = K.e = {}, parts = {}, list = [];
      // One pill for each effect. When a look needs several effects, the first one here stands for all of them.
      function add(ids, type, name, rest) { ids.concat(rest || []).forEach(function (id, n) {
        var s = atob(K.fx[id]), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
        var e = E[id] = window.VaesAep.fromPreset(u.buffer, id, name, type); e.defOff = false; e.extra = n >= ids.length;
        if (!parts[type]) list.push(parts[type] = { type: type, list: [], len: 1 }); parts[type].list.push(e);
      }); }
      function also(type, name) { if (!parts[type]) list.push(parts[type] = { type: type, list: [], len: 1 }); parts[type].list.push({ match: "ADBE Opacity", name: name, kind: "fade" }); }
      add(K.zooms, "move", "S_BlurMoCurves zooms"); add(K.seams.map(function (x) { return x.out; }), "move", "S_BlurMoCurves slides", K.seams.map(function (x) { return x["in"]; })); if (K.open) add([K.open], "move", "Intro zoom out");
      add([K.warp[1]], "extra", "Twist warp", [K.warp[0]]); add([K.ghost[0]], "extra", "Ghost zoom", [K.ghost[1]]); add([K.box[0]], "extra", "Floating box", K.box.slice(1));
      add([K.start.fx].concat(K.hits.map(function (h) { return h[0].fx; })), "shake", "Shake on each cut", [K.end.fx, K.hitTile].concat(K.hits.filter(function (h) { return h[1]; }).map(function (h) { return h[1].fx; }))); add([K.hand[0]], "shake", "Handheld shake", K.hand.slice(1));
      add(K.slices, "flash", "S_TimeSlice"); add([K.rays[0]], "flash", "S_EdgeRays", [K.rays[1]]); also("flash", "Dips to black"); also("flash", "Black flickers"); also("flash", "White flashes");
      add([K.glitch], "glitch", "Glitchify"); add([K.jaws[1]], "glitch", "Jaws texture", K.jaws.filter(function (x, i) { return i !== 1; })); add([K.half[0]], "glitch", "S_TimeWarpRGB and flicker", K.half.slice(1));
      add(K.speed, "speed", "Twixtor"); add([K.blur], "trail", "RSMB"); add([K.look[0]], "look", "Magic Bullet Looks"); add([K.look[1]], "look", "S_Sharpen"); add([K.look[2]], "look", "BCC Unsharp Mask");
      K.fx = null;
      return packs[p.id] = { pack: K, parts: list, effects: list.reduce(function (a, q) { return a.concat(q.list); }, []), file: null };
    });
  }
  function stage(p) {
    var on = st.on === p.id, w = el("div", "au-pack" + (on ? " on" : "")), v = el("video"), b = el("button", "au-pick"), t = el("span");
    v.src = p.video; v.muted = v.loop = v.playsInline = true; v.preload = "auto"; v.setAttribute("aria-hidden", "true");
    v.onloadeddata = function () { if (document.body.classList.contains("calm")) v.currentTime = 0.35; else if (v.offsetParent) v.play().catch(function () {}); };
    t.appendChild(el("b", "", p.name)); t.appendChild(el("small", "", p.by)); b.appendChild(t); b.appendChild(el("i", "", on ? "In use" : "Use"));
    b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", "Use the " + p.name + " style");
    b.onclick = function () { if (st.on === p.id) { if (v.paused) v.play().catch(function () {}); else v.pause(); return; } st.on = p.id; save(); say(""); load(); };
    w.appendChild(v); w.appendChild(b); return w;
  }
  function roll(on) { Array.prototype.forEach.call($("styles").querySelectorAll("video"), function (v) { if (on && !document.body.classList.contains("calm")) v.play().catch(function () {}); else v.pause(); }); }
  function styles() {
    var box = $("styles"), had = box.querySelector(".au-pack");
    if (had) { // keep the video running, only change which one is picked
      Array.prototype.forEach.call(box.querySelectorAll(".au-pack"), function (w, i) { var on = st.on === PACKS[i].id; w.classList.toggle("on", on); w.querySelector("i").textContent = on ? "In use" : "Use"; w.querySelector("button").setAttribute("aria-pressed", on); });
      Array.prototype.slice.call(box.children).forEach(function (c) { if (!c.classList.contains("au-pack")) box.removeChild(c); });
    } else { box.innerHTML = ""; PACKS.forEach(function (p) { box.appendChild(stage(p)); }); }
    if (!st.styles.length) box.appendChild(el("p", "note", "Or add your own project (.aep) and I'll copy its effects."));
    st.styles.forEach(function (s) {
      var w = el("div", "au-style" + (s.file === st.on ? " on" : "")), b = el("button", "", s.name), x = el("button", "au-x", "✕");
      b.setAttribute("aria-pressed", s.file === st.on); b.onclick = function () { st.on = s.file; save(); load(); };
      x.title = "Delete style"; x.setAttribute("aria-label", "Delete " + s.name);
      x.onclick = function () {
        if (x.textContent === "✕") { x.textContent = "Delete?"; return; }
        cep.fs.deleteFile(s.file); delete st.off[s.file]; st.styles.splice(st.styles.indexOf(s), 1); if (st.on === s.file) st.on = st.styles.length ? st.styles[0].file : PACKS[0].id; save(); load();
      };
      w.appendChild(b); w.appendChild(x); box.appendChild(w);
    });
  }
  function load() {
    styles(); style = null; $("fx").innerHTML = ""; ready();
    if (!st.on || !host) return;
    var me = st.on, turn = ++wanted; $("fx").appendChild(el("p", "note", "Reading the effects…"));
    var P = packOf(me);
    Promise.all([P ? unpack(P) : bytes(me), have || jsx("vaesAeHave()").then(function (r) { have = {}; r.split("\n").forEach(function (m) { have[m] = 1; }); return have; }), P ? [] : presets()]).then(function (r) {
      if (turn !== wanted) return;
      if (P) { style = r[0]; effects(); return ready(); }
      style = window.VaesAep.read(r[0]);
      if (!style.parts.length) throw new Error("I couldn't find any clip effects in that project.");
      // Shakes and light come from the project when it has some, so those vaes presets start off.
      style.parts = style.parts.concat(r[2].map(function (p) { p.list[0].defOff = /^(shake|flash)$/.test(p.type) && style.parts.some(function (q) { return q.type === p.type && q.list.some(installed); }); return p; }),
        { type: "tile", list: [{ match: "ADBE Tile", name: "Motion Tile", kind: "tile" }], len: 1 });
      effects(); ready();
    }).catch(function (e) { if (turn === wanted) { style = null; $("fx").innerHTML = ""; $("fx").appendChild(el("p", "note bad", e.message)); ready(); } });
  }
  function off() { return st.off[st.on] = st.off[st.on] || {}; }
  function installed(e) { return (e.uses || [e.match]).every(function (m) { return have[m] || /^ADBE /.test(m); }); }
  function isOff(key, e) { var v = off()[key]; return v === undefined ? !!e.defOff : !!v; }
  function allow(type) { return function (e) { return installed(e) && !isOff(type + ":" + e.name, e); }; }
  // One switch per effect, grouped by what it does. The number is how many versions the project has.
  var unfolded = {};
  function effects() {
    var box = $("fx"); box.innerHTML = "";
    GROUPS.forEach(function (g) {
      var names = {}, list = [];
      style.parts.forEach(function (p) { if (p.type === g[0]) p.list.forEach(function (e) { if (e.extra) return; if (!names[e.name]) list.push(names[e.name] = { n: 0, e: e }); names[e.name].n++; }); });
      if (!list.length) return;
      var wrap = el("div", "au-group"), head = el("button", "au-gh"), num = el("small", ""), all = el("button", "au-all"), row = el("div", "au-pills"), more = el("div", "au-more-fx");
      head.type = all.type = "button"; head.appendChild(el("b", "", g[1])); head.appendChild(num); wrap.appendChild(head); more.appendChild(row); more.appendChild(all); wrap.appendChild(more);
      function fold() { wrap.classList.toggle("open", !!unfolded[g[0]]); head.setAttribute("aria-expanded", !!unfolded[g[0]]); more.hidden = !unfolded[g[0]]; }
      head.onclick = function () { unfolded[g[0]] = !unfolded[g[0]]; fold(); }; fold();
      function live() { return list.filter(function (x) { return installed(x.e); }); }
      function paint() {
        row.innerHTML = ""; all.textContent = live().some(function (x) { return !isOff(g[0] + ":" + x.e.name, x.e); }) ? "Turn all off" : "Turn all on"; all.hidden = live().length < 2;
        var on = live().filter(function (x) { return !isOff(g[0] + ":" + x.e.name, x.e); }).length; num.textContent = on ? on + (on === list.length ? " on" : " of " + list.length + " on") : "Off"; wrap.classList.toggle("off", !on);
        list.forEach(function (x) {
          var key = g[0] + ":" + x.e.name, ok = installed(x.e), b = el("button", ok ? "" : "gone", x.e.name), yes = ok && !isOff(key, x.e);
          if (x.n > 1) b.appendChild(el("small", "", "×" + x.n));
          b.setAttribute("aria-pressed", yes); b.disabled = !ok; if (!ok) b.title = "This plugin isn't installed";
          b.onclick = function () { off()[key] = isOff(key, x.e) ? 0 : 1; save(); paint(); ready(); };
          row.appendChild(b);
        });
      }
      all.onclick = function () { var some = live().some(function (x) { return !isOff(g[0] + ":" + x.e.name, x.e); }); live().forEach(function (x) { off()[g[0] + ":" + x.e.name] = some ? 1 : 0; }); save(); paint(); ready(); };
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
      v.muted = true; v.preload = "metadata"; v.src = c.pic ? url(c.pic) + "#t=" + (c.picAt + 0.3) : url(c.file) + "#t=" + ((c.a || 0) + 0.3); v.title = c.name;
      v.onloadedmetadata = function () { if (isFinite(v.duration) && !/^comp:/.test(c.file)) c.dur = v.duration; };
      v.onerror = function () { d.classList.add("blank"); d.setAttribute("data-n", c.name); };
      x.title = "Remove"; x.setAttribute("aria-label", "Remove " + c.name); x.onclick = function () { if (window.vaesPull) window.vaesPull.pull(d); st.clips.splice(i, 1); save(); clips(); ready(); };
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
        if (p[0] === "clip") got.push({ file: un(p[1]), a: +p[2], b: +p[3], name: un(p[4]), pic: p[5] ? un(p[5]) : "", picAt: +p[6] || 0, at: +p[7], end: +p[8] });
        if (p[0] === "song") song = { file: un(p[1]), at: +p[2], a: p[3] - p[2], b: p[4] - p[2], name: un(p[5]) };
        if (p[0] === "mark") marks.push(+p[1]);
      });
      if (got.length) { st.clips = got; st.take = 0; }
      if (song) { st.song = song; marks = marks.map(function (t) { return t - song.at; }); got.forEach(function (c) { c.at -= song.at; c.end -= song.at; }); } else if (marks.length) st.song = null;
      if (!marks.length && got.length > 2 && got.every(function (c, i) { return !i || c.at > got[i - 1].at + 0.05; })) marks = got.slice(1).map(function (c) { return c.at; }); // no beat marks: the cuts are the beats
      if (marks.length) st.marks = marks.sort(function (x, y) { return x - y; });
      save(); clips(); opts(); music(); ready();
      if (!got.length) return say("I couldn't find any clips in that comp. Open the one with your clips in it, then press this again.", true);
      say("Found " + got.length + (got.length === 1 ? " clip, " : " clips, ") + (song ? "a song and " : "no song and ") + marks.length + " beat marks." + (st.marks.length && window.VaesPlan.range(st.marks, null, false, st.clips).kept ? " Your clips stay where you put them." : ""));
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
    wave = null; hearing = null; audio.pause(); $("beats").hidden = !st.song; $("song").textContent = st.song ? "Change song" : "Add song";
    if (!st.song) return draw();
    var me = st.song; audio.src = url(me.file); audio.onloadedmetadata = function () { if (!me.b && isFinite(audio.duration)) { me.b = audio.duration; save(); ready(); } audio.currentTime = me.a || 0; draw(); };
    hearing = bytes(me.file).then(function (b) { var C = window.AudioContext || window.webkitAudioContext, c = new C(); return c.decodeAudioData(b).then(function (x) { c.close(); return x; }); }).then(function (buf) {
      if (st.song !== me) return;
      var d = buf.getChannelData(0), hop = Math.round(buf.sampleRate / 200), n = Math.floor(d.length / hop), pk = new Float32Array(n), hit = new Float32Array(n), i, j, last = 0;
      for (i = 0; i < n; i++) { var m = 0, e = 0; for (j = 0; j < hop; j++) { var s = d[i * hop + j]; if (s < 0) s = -s; if (s > m) m = s; e += s * s; } pk[i] = m; e = Math.log(1 + 400 * e / hop); hit[i] = Math.max(0, e - last); last = e; }
      wave = { pk: pk, hit: hit, rate: buf.sampleRate / hop, small: window.vaesListen(d, buf.sampleRate) }; if (!me.b) me.b = buf.duration; draw(); ready();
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
  function draw() { var TC = document.body.classList.contains("mimi") ? ["#f4718f", "#cf356044", "#7a2740", "#f28f5c"] : (window.vaesTheme && window.vaesTheme.ink) || ["#ffb488", "#ffffff66", "#fff", "#e86080"];
    if (!st.song || !$("wave").clientWidth) return;
    var c = fit($("wave")), a = view(), px = c.w / SPAN, x, i, g = c.g, end = st.song.b || audio.duration || 1;
    for (x = 0; x < c.w; x += 3) {
      var t = a + x / px, m = 0; if (wave) for (i = Math.floor(t * wave.rate); i < (t + 3 / px) * wave.rate && i < wave.pk.length; i++) m = Math.max(m, wave.pk[i]);
      var h = Math.max(1.5, m * (c.h - 22)); g.fillStyle = t < audio.currentTime ? TC[0] : TC[1]; g.fillRect(x, (c.h - h) / 2 + 4, 2, h);
    }
    if (wave && wave.small) { g.fillStyle = TC[0]; wave.small.forEach(function (b) { var X = (b.t - a) * px, s = 1.1 + 1.7 * b.s; if (X < -4 || X > c.w + 4 || st.marks.some(function (m) { return Math.abs(m - b.t) < 0.075; })) return; g.globalAlpha = 0.45 + 0.55 * b.s; g.beginPath(); g.arc(X, c.h - 4, s, 0, 7); g.fill(); }); g.globalAlpha = 1; }
    st.marks.forEach(function (t) { var X = (t - a) * px; if (X < -8 || X > c.w + 8) return; g.fillStyle = TC[2]; g.fillRect(X - 0.75, 9, 1.5, c.h - 9); g.beginPath(); g.moveTo(X, 12); g.lineTo(X - 5.5, 5); g.lineTo(X, -2); g.lineTo(X + 5.5, 5); g.fill(); });
    g.fillStyle = TC[3]; g.fillRect((audio.currentTime - a) * px - 1, 0, 2, c.h);
    var o = fit($("map")); g = o.g; g.fillStyle = TC[1]; g.fillRect(0, 7, o.w, 2); g.fillStyle = TC[2]; st.marks.forEach(function (t) { g.fillRect(t / end * o.w, 3, 1, 10); }); g.fillStyle = TC[3]; g.fillRect(audio.currentTime / end * o.w - 1, 0, 3, 16);
  }
  // Click a mark to remove it, anywhere else to jump there.
  $("wave").onclick = function (e) {
    var px = this.clientWidth / SPAN, t = view() + e.offsetX / px, near = st.marks.filter(function (m) { return Math.abs(m - t) * px < 7; })[0];
    if (near !== undefined) { st.marks.splice(st.marks.indexOf(near), 1); save(); ready(); } else audio.currentTime = t; draw();
  };
  $("map").onclick = function (e) { audio.currentTime = e.offsetX / this.clientWidth * ((st.song && st.song.b) || audio.duration || 0); setTimeout(draw, 30); };
  audio.onseeked = draw; window.addEventListener("resize", draw);

  // ---- layout and building ----
  // Play the clips a second time? Yes by itself for a short edit when there's song left over, like in the projects, until the switch is touched.
  var whole = null;
  function twice() { return !!whole && whole.room && (st.twice === null ? whole.once - (st.intro ? 1 : 0) <= 10 : st.twice); }
  function opts() {
    $("intro").checked = st.intro; $("loop").checked = st.loop; $("twice").checked = twice(); $("twice").disabled = !whole || !whole.room;
    Array.prototype.forEach.call($("amount").children, function (b) { var y = +b.getAttribute("data-v") === st.amount; b.className = y ? "on" : ""; b.setAttribute("aria-pressed", y); });
    var any = false; Array.prototype.forEach.call($("size").children, function (b) { var y = b.getAttribute("data-v") === st.size; any = any || y; b.className = y ? "on" : ""; b.setAttribute("aria-pressed", y); });
    if (!any && !/^\d+x\d+$/.test(st.size)) st.size = "1080x1080";
  }
  $("intro").onchange = function () { st.intro = this.checked; save(); ready(); }; $("loop").onchange = function () { st.loop = this.checked; save(); ready(); }; $("twice").onchange = function () { st.twice = this.checked; save(); ready(); };
  $("amount").onclick = function (e) { var v = e.target.getAttribute("data-v"); if (v !== null) { st.amount = +v; save(); opts(); } };
  $("size").onclick = function (e) { var v = e.target.getAttribute("data-v"); if (v) { st.size = v; save(); opts(); } };
  function clock(t) { t = Math.max(0, t); return Math.floor(t / 60) + ":" + ("0" + Math.floor(t % 60)).slice(-2); }
  function ready() {
    var sg = st.song && st.song.b ? st.song : null, R = whole = st.marks.length ? window.VaesPlan.range(st.marks, sg, st.intro, st.clips) : null, miss = [];
    if (twice()) R = window.VaesPlan.range(st.marks, sg, st.intro, st.clips, true); opts();
    $("count").textContent = R ? st.marks.length + (st.marks.length === 1 ? " beat mark" : " beat marks") + ". The edit will be " + (R.cuts.length - 1) + " parts" + (R.twice ? " (your clips twice)" : "") + ", " + (st.song ? clock(R.start) + " to " + clock(R.start + R.len) + " of the song." : R.len.toFixed(1) + " seconds long.") + (wave && wave.small && style && style.pack ? " The dots are small beats I heard. Flashes go on those." : "")
      : st.song ? "Press Play, then tap along with the button or the B key. Each tap is a cut." : "Add a song and tap the beats, or mark them in your comp and press “Use my open comp”.";
    if (!style) miss.push("a style"); if (!st.clips.length) miss.push("clips"); if (!R) miss.push("beat marks");
    var turn = false; [!!style, !!st.clips.length, !!R, !miss.length].forEach(function (ok, i) { var s = $("s" + (i + 1)); s.classList.toggle("done", ok); s.classList.toggle("next", !ok && !turn && i < 3); if (!ok) turn = true; });
    $("do").classList.toggle("ready", !miss.length);
    if (busy) return;
    $("go").disabled = !!miss.length; $("go").firstChild.textContent = st.last ? "Shuffle a new edit" : "Make edit"; $("remove").hidden = !st.last;
    if (miss.length && !$("msg").textContent) say("Still needs " + miss.join(", ").replace(/, ([^,]*)$/, " and $1") + "."); else if (!miss.length && /^Still needs/.test($("msg").textContent)) say("");
    else if (miss.length && /^Still needs/.test($("msg").textContent)) say("Still needs " + miss.join(", ").replace(/, ([^,]*)$/, " and $1") + ".");
  }
  function bar(p, t) { $("go").style.setProperty("--done", p + "%"); $("go").firstChild.textContent = t; }
  function done(t, bad) { busy = false; if (window.vaesPull) window.vaesPull.stop(); bar(0, ""); opts(); say(t, bad); ready(); }
  $("go").onclick = function () {
    if (busy || !host) return;
    busy = true; $("go").disabled = true; audio.pause(); say("");
    if (hearing && !wave) { bar(2, "Listening to the song…"); var once = false, go = function () { if (!once) { once = true; build(); } }; hearing.then(go, go); setTimeout(go, 20000); } else build();
  };
  function build() {
    bar(3, "Planning…"); if (window.vaesPull) window.vaesPull.start();
    var size = st.size.split("x"), song = st.song && st.song.b ? st.song : null, plan, n = 0, made = [], lost = {}, root = 0, comp = 0;
    try {
      plan = window.VaesPlan[style.pack ? "recipe" : "make"]({ pack: style.pack, fades: style.pack && !isOff("flash:Dips to black", {}), dark: style.pack && !isOff("flash:Black flickers", {}), white: style.pack && !isOff("flash:White flashes", {}), small: song && wave ? wave.small : null, parts: style.parts, allow: function (e) { return allow(typeOf(e))(e); }, clips: st.clips, marks: st.marks, song: song, intro: st.intro, loop: st.loop, twice: twice(), take: st.take || 0, amount: st.amount, seed: (Date.now() ^ Math.random() * 1e9) >>> 0 });
    } catch (e) { return done("I couldn't plan that edit: " + e.message, true); }
    // A preset file for each effect, timed to its beat.
    function file(x) { var p = tmp + "/" + (n++) + ".ffx", u = window.VaesAep.preset(style.file, x.e, x.squeeze, x.at); if (cep.fs.writeFile(p, b64(u), "Base64").err) throw new Error("I couldn't write to " + tmp); made.push(p); return [p, window.VaesAep.starts(u)]; }
    function typeOf(e) { for (var i = 0; i < style.parts.length; i++) if (style.parts[i].list.indexOf(e) >= 0) return style.parts[i].type; return ""; }
    function tidy() { made.forEach(function (p) { cep.fs.deleteFile(p); }); }
    function put(beat, fx, tile, label, at, raw) {
      var files = fx.map(file);
      return jsx("vaesAeFx(" + [comp, beat, code(files), tile || 0, code(label), at || 0, raw ? 1 : 0].join(",") + ")").then(function (r) {
        if (r.indexOf("ok|") !== 0) throw new Error(r);
        r.slice(3).split(",").forEach(function (i) { if (i !== "") lost[fx[+i].e.name] = 1; });
      });
    }
    cep.fs.makedir(tmp); st.count = (st.count || 0) + 1;
    var send = { name: "VAES edit " + st.count, w: +size[0], h: +size[1], fps: st.fps || 60, len: plan.len, song: song ? { file: song.file, at: plan.start } : null, marks: plan.marks,
      parts: plan.parts.map(function (s) { return { name: s.name, a: s.a, b: s.b, file: s.file, label: st.clips[s.clip] ? st.clips[s.clip].name : "", start: s.start, from: s.from, to: s.to, intro: s.intro, kept: !!s.kept, loop: s.loop, seam: s.seam, fade: s.fade || "" }; }) };
    bar(6, "Cutting to the beat…");
    jsx("vaesAeStart(" + code(send) + ")").then(function (r) {
      var p = r.split("|"); if (p[0] !== "ok") throw new Error(r); comp = +p[1]; root = +p[2]; st.last = root; st.take = (st.take || 0) + 1; save();
      var step = Promise.resolve();
      plan.parts.forEach(function (s, i) { step = step.then(function () { bar(8 + (plan.over ? 62 : 84) * i / plan.parts.length, "Effects " + (i + 1) + " of " + plan.parts.length); if (s.fx.length) return put(i, s.fx, s.tile, s.name, s.tileAt, s.raw); }); });
      var SAY = { "SHAKE": "Shaking the cuts…", "TIME SLICE": "Slicing…", "HANDHELD SHAKE": "Handheld shake…", "MOVES": "Zooms and slides…", "GHOST ZOOM": "Ghost zooms…", "JAWS TEXTURE": "Jaws texture…", "EDGE RAYS": "Edge rays…", "GLITCH": "Glitching…", "BLACK FLICKERS": "Flickers…", "WHITE FLASH": "Flashes…" };
      function miss(list, fx) { list.split(",").forEach(function (q) { if (q !== "") lost[fx[+q].e.name] = 1; }); }
      (plan.over || []).forEach(function (v, i) { step = step.then(function () {
        bar(70 + 22 * i / plan.over.length, SAY[v.name] || "Colour…");
        var f = code(v.fx.map(file)), call = v.kind === "ghost" ? "vaesAeGhost(" + [comp, v.beat, f].join(",") + ")" : v.kind === "dark" ? "vaesAeDark(" + comp + "," + code(v.times) + ")" : v.kind === "white" ? "vaesAeWhite(" + comp + "," + v.a + ")"
          : "vaesAeOver(" + [comp, code(v.name), v.a, v.b, v.m || 0, v.from, f, code(v.how || ""), code(v.must || [])].join(",") + ")";
        return jsx(call).then(function (r) { if (r.indexOf("ok|") !== 0) throw new Error(r); miss(r.slice(3), v.fx); });
      }); });
      if (plan.top) return step.then(function () {
        bar(94, "Second look and motion blur…"); var t = plan.top;
        return jsx("vaesAeTop(" + [comp, code(t.half), code(t.fx.map(file)), code(t.box.map(file)), code(t.blur.map(file))].join(",") + ")").then(function (r) {
          var q = r.split("|"); if (q[0] !== "ok") throw new Error(r); comp = +q[1];
          (q[2] || "").split(",").forEach(function (x) { if (x) lost[{ f: t.fx, b: t.box, m: t.blur }[x.charAt(0)][+x.slice(1)].e.name] = 1; });
        });
      });
      return step.then(function () { bar(92, "Motion blur…"); if (!plan.trail.length) return;
        return jsx("vaesAeBlur(" + comp + "," + code(file(plan.trail[0])[0]) + ")").then(function (r) { var q = r.split("|"); if (q[0] !== "ok") throw new Error(r); comp = +q[1]; if (q[2]) lost[plan.trail[0].e.name] = 1; }); }).then(function () { bar(95, "Colour…"); if (plan.look.length) return put(-1, plan.look, 0, "COLOUR (turn off if you don't want it)"); });
    }).then(function () { return jsx("vaesAeEnd(" + comp + ")"); }).then(function () {
      tidy(); var l = Object.keys(lost);
      done("VAES edit " + st.count + " is open: " + plan.parts.length + " parts." + (l.length ? " These didn't load: " + l.join(", ") + "." : "") + " Press Shuffle for a different one.", l.length > 0);
    }).catch(function (e) { tidy(); done(e.message, true); });
  };
  $("remove").onclick = function () { if (!host || busy) return; jsx("vaesAeRemove(" + (st.last || 0) + ")").then(function (r) { st.last = 0; save(); say(r.indexOf("ok|") === 0 ? "Removed. Your other comps weren't touched." : r); ready(); }); };

  var begun = false;
  document.querySelector('.tab[data-tab="auto"]').addEventListener("click", function () {
    roll(true); if (begun) return draw(); begun = true; if (!st.on) st.on = PACKS[0].id; clips(); opts(); music(); load();
  });
  Array.prototype.forEach.call(document.querySelectorAll(".tab:not([data-tab=auto])"), function (b) { b.addEventListener("click", function () { audio.pause(); roll(false); }); });
  if (cep) { cep.fs.makedir(dir); var r = cep.fs.readFile(dir + "/auto.json"); if (!r.err) try { var o = JSON.parse(r.data); for (var k in o) st[k] = o[k]; } catch (e) {} st.last = 0; }
  window.vaesAuto = { st: st, busy: function () { return busy; }, show: function () { clips(); opts(); music(); load(); } };
})();
