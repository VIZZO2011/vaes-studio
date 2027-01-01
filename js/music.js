// Music: your songs (or your Spotify app) in a bar under every tab. It turns itself down while After Effects is making sound.
(function () {
  var $ = function (id) { return document.getElementById("mu-" + id); };
  if (!$("bar")) return;
  var cep = window.cep, host = window.__adobe_cep__, audio = $("audio");
  function sys(k) { return decodeURIComponent(host.getSystemPath(k)).replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, ""); }
  var dir = host ? sys("userData") + "/VAES/music" : "", EXT = ["mp3", "m4a", "aac", "wav", "ogg", "opus", "flac", "mp4"];
  var st = { songs: [], cur: "", at: 0, vol: 0.7, duck: 0.15, on: true, shuffle: false, repeat: 1, mode: "mine" };
  var now = null, bag = [], past = [], filter = "", liked = false, sp = {}, n = 0, cmd = "", spvol = 1, beat = 0, seen = 0, asked = 0, ae = false, other = false, f = 1, used = 0, bad = 0, reading = false, dragging = false;
  function url(p) { return "file:///" + encodeURI(p.replace(/\\/g, "/").replace(/^\//, "")).replace(/#/g, "%23").replace(/\?/g, "%3F"); }
  function save() { st.at = now ? Math.floor(audio.currentTime) : 0; if (cep) cep.fs.writeFile(dir + "/music.json", JSON.stringify(st)); }
  function say(t, no) { $("msg").textContent = t || ""; $("msg").className = "note" + (no ? " bad" : ""); }
  function clock(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ":" + ("0" + t % 60).slice(-2); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (tag === "button") e.type = "button"; return e; }
  function fill(r) { r.style.setProperty("--p", (r.value - r.min) / (r.max - r.min || 1) * 100 + "%"); }
  function spot() { return st.mode === "spotify"; }

  // ---- what a song file says about itself: title, artist and cover (MP3, M4A and FLAC)
  function tags(buf) {
    var d = new Uint8Array(buf), v = new DataView(buf), o = {};
    function str(a, b, enc) { if (enc === 1 && d[a] === 254) enc = 2; var t = ["iso-8859-1", "utf-16", "utf-16be", "utf-8"][enc] || "utf-8"; return new TextDecoder(t).decode(d.subarray(a, b)).replace(/\u0000[\s\S]*$/, "").trim(); }
    function four(i) { return String.fromCharCode(d[i], d[i + 1], d[i + 2], d[i + 3]); }
    function syn(i) { return (d[i] & 127) << 21 | (d[i + 1] & 127) << 14 | (d[i + 2] & 127) << 7 | d[i + 3] & 127; }
    function cover(a, b) { if (!o.art && b > a) o.art = new Blob([d.subarray(a, b)]); }
    if (four(0).slice(0, 3) === "ID3") {
      var ver = d[3], i = 10, end = Math.min(d.length, 10 + syn(6)), h = ver === 2 ? 6 : 10;
      if (d[5] & 64) i += ver === 4 ? syn(i) : v.getUint32(i) + 4;
      while (i + h < end && d[i]) {
        var id = four(i).slice(0, ver === 2 ? 3 : 4), len = ver === 2 ? d[i + 3] << 16 | d[i + 4] << 8 | d[i + 5] : ver === 4 ? syn(i + 4) : v.getUint32(i + 4), a = i + h, z = a + len;
        if (len < 1 || z > end) break;
        if (/^(TIT2|TT2)$/.test(id)) o.title = str(a + 1, z, d[a]);
        else if (/^(TPE1|TP1)$/.test(id)) o.artist = str(a + 1, z, d[a]);
        else if (id === "APIC" || id === "PIC") { var wide = d[a] === 1 || d[a] === 2, p = a + 1; if (id === "PIC") p += 3; else { while (p < z && d[p]) p++; p++; } p++; if (wide) { while (p + 1 < z && (d[p] || d[p + 1])) p += 2; p += 2; } else { while (p < z && d[p]) p++; p++; } cover(p, z); }
        i = z;
      }
    } else if (four(0) === "fLaC") {
      for (var q = 4, last = false; !last && q + 4 < d.length;) {
        last = d[q] > 127; var type = d[q] & 127, size = d[q + 1] << 16 | d[q + 2] << 8 | d[q + 3]; q += 4;
        if (type === 4) { var c = q + 4 + v.getUint32(q, true), many = v.getUint32(c, true); c += 4; while (many-- > 0) { var l = v.getUint32(c, true), s = str(c + 4, c + 4 + l, 3), m = /^(title|artist)=(.*)$/i.exec(s); if (m && !o[m[1].toLowerCase()]) o[m[1].toLowerCase()] = m[2]; c += 4 + l; } }
        if (type === 6) { var g = q + 4; g += 4 + v.getUint32(g); g += 4 + v.getUint32(g) + 16; cover(g + 4, g + 4 + v.getUint32(g)); }
        q += size;
      }
    } else if (four(4) === "ftyp") {
      (function walk(a, b, deep) {
        while (a + 8 <= b) {
          var size = v.getUint32(a), t = four(a + 4); if (size === 1) size = v.getUint32(a + 12) + 4294967296 * v.getUint32(a + 8); if (size < 8) break;
          var z = Math.min(b, a + size);
          if (/^(moov|udta|ilst)$/.test(t)) walk(a + 8, z); else if (t === "meta") walk(a + 12, z);
          else if (/^(.nam|.ART|covr)$/.test(t) && four(a + 12) === "data") { if (t === "covr") cover(a + 24, a + 8 + v.getUint32(a + 8)); else o[/nam$/.test(t) ? "title" : "artist"] = str(a + 24, a + 8 + v.getUint32(a + 8), 3); }
          a += size;
        }
      })(0, d.length);
    }
    return o;
  }
  // "01. Artist - Song (Official Video)" is a fine fallback when the file says nothing.
  function named(file) {
    var t = file.split(/[\\/]/).pop().replace(/\.[^.]+$/, "").replace(/_/g, " ").replace(/^\d{1,3}[\s.-]+(?=\S)/, "").replace(/\s*[([](official|lyrics?|audio|video|hd|hq|4k|visuali[sz]er|mv)[^)\]]*[)\]]/gi, "").trim(), i = t.indexOf(" - ");
    return i > 0 ? { artist: t.slice(0, i).trim(), title: t.slice(i + 3).trim() } : { artist: "", title: t || "Song" };
  }
  function small(blob) { // a 360px cover is plenty
    return new Promise(function (ok) {
      var im = new Image(), u = URL.createObjectURL(blob);
      im.onload = function () { var k = Math.min(im.width, im.height), c = document.createElement("canvas"); c.width = c.height = 360; c.getContext("2d").drawImage(im, (im.width - k) / 2, (im.height - k) / 2, k, k, 0, 0, 360, 360); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", 0.86).split(",")[1]); };
      im.onerror = function () { URL.revokeObjectURL(u); ok(""); }; im.src = u;
    });
  }
  // Read new songs one at a time in the background, so adding a big folder never freezes the panel.
  function learn() {
    var s = reading ? null : st.songs.filter(function (x) { return !x.read; })[0]; if (!s) return;
    reading = true;
    new Promise(function (ok, no) { var x = new XMLHttpRequest(); x.open("GET", url(s.file)); x.responseType = "arraybuffer"; x.onload = function () { if (x.response && x.response.byteLength) ok(x.response); else no(); }; x.onerror = no; x.send(); })
      .then(function (b) { var t = {}; try { t = tags(b); } catch (e) {} if (t.title) { s.title = t.title; s.artist = t.artist || ""; } return t.art ? small(t.art) : ""; })
      .then(function (pic) { if (pic && cep) { var p = dir + "/art/" + s.id + ".jpg"; if (!cep.fs.writeFile(p, pic, "Base64").err) s.art = p; } })
      .catch(function () {}).then(function () { s.read = 1; reading = false; save(); list(); if (s === now) face(); setTimeout(learn, 10); });
  }

  // ---- adding and choosing
  function add(files) {
    var have = {}, k = 0; st.songs.forEach(function (s) { have[s.file.replace(/\\/g, "/").toLowerCase()] = 1; });
    files.forEach(function (p) { var key = p.replace(/\\/g, "/").toLowerCase(); if (have[key]) return; have[key] = 1; var q = named(p); st.songs.push({ id: Date.now().toString(36) + (st.songs.length + 1).toString(36) + k++, file: p, title: q.title, artist: q.artist }); });
    bag = []; say(k ? "Added " + k + (k === 1 ? " song." : " songs.") : files.length ? "Those songs are already here." : "I couldn't find any songs in there."); save(); list(); face(); learn();
  }
  function open(folder) {
    if (!cep) return say("Open this inside After Effects.", true);
    var r = folder ? cep.fs.showOpenDialogEx(false, true, "Choose a folder of music") : cep.fs.showOpenDialogEx(true, false, "Choose songs", "", EXT);
    if (!r.data || !r.data.length) return;
    if (!folder) return add(r.data);
    var out = [], ok = new RegExp("\\.(" + EXT.slice(0, 7).join("|") + ")$", "i");
    (function walk(p, deep) { (cep.fs.readdir(p).data || []).forEach(function (x) { var q = p + "/" + x; if (ok.test(x)) out.push(q); else if (deep < 3 && out.length < 3000 && !/\.[^.]{2,4}$/.test(x)) { var s = cep.fs.stat(q); if (!s.err && s.data.isDirectory && s.data.isDirectory()) walk(q, deep + 1); } }); })(r.data[0], 0);
    add(out);
  }
  function play(s, from) {
    if (!s) return;
    if (now && now !== s && !from) past = past.concat(now.id).slice(-100);
    now = s; st.cur = s.id; audio.src = url(s.file); audio.play().catch(function () {}); face(); list(); save();
  }
  function byId(id) { return st.songs.filter(function (s) { return s.id === id; })[0]; }
  function next(auto) {
    if (!st.songs.length) return;
    if (auto && st.repeat === 2) { audio.currentTime = 0; audio.play(); return; }
    var i = st.songs.indexOf(now);
    if (st.shuffle) {
      if (!bag.length) { if (auto && !st.repeat && past.length) return; bag = st.songs.filter(function (s) { return s !== now && !s.gone; }).map(function (s) { return [Math.random(), s.id]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; }); }
      return play(byId(bag.shift()) || now);
    }
    if (auto && !st.repeat && i === st.songs.length - 1) return;
    play(st.songs[(i + 1) % st.songs.length]);
  }
  function prev() { if (audio.currentTime > 3 || !past.length && st.shuffle) { audio.currentTime = 0; return; } var p = byId(past.pop()); play(p || st.songs[(st.songs.indexOf(now) - 1 + st.songs.length) % st.songs.length], true); }
  function toggle() {
    if (spot()) return tell("play");
    if (!st.songs.length) return sheet(true);
    if (!now) return play(st.songs[0]);
    if (!audio.src) { audio.src = url(now.file); audio.currentTime = st.at || 0; }
    if (audio.paused) audio.play().catch(function () {}); else audio.pause();
  }
  audio.onended = function () { next(true); };
  audio.onplay = function () { bad = 0; used = Date.now(); face(); };
  audio.onpause = function () { used = Date.now(); face(); save(); };
  audio.onloadedmetadata = function () { if (now) { now.gone = false; now.len = audio.duration; } tick(); };
  audio.onerror = function () { if (!now) return; now.gone = true; say("I can't play " + now.title + ". It may have been moved or deleted.", true); list(); if (++bad < Math.min(8, st.songs.length)) next(true); else { bad = 0; face(); } };

  // ---- drawing
  var NOTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 18.2V6.4l11-2.2v11.9a3.2 3.2 0 1 1-2-3V7.9l-7 1.4v8.9a3.2 3.2 0 1 1-2-3z"/></svg>';
  function art(box, s) {
    var t = s ? s.title + s.artist : "", h = 0, i; for (i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
    box.style.backgroundImage = s && s.art ? 'url("' + url(s.art) + '")' : ""; box.innerHTML = s && s.art ? "" : NOTE; box.style.setProperty("--a", h % 360 + "deg"); box.setAttribute("data-k", h % 4);
  }
  function face() {
    var s = spot() ? { title: sp.title || (sp.open ? "Spotify is paused" : "Spotify isn't open"), artist: sp.title ? sp.artist : sp.open ? "Press play to carry on" : "Open it and pick something" } : now, on = spot() ? !!sp.playing : !audio.paused, none = !s;
    document.body.classList.toggle("mu-on", on); document.body.classList.toggle("mu-sp", spot()); document.body.classList.toggle("mu-none", none);
    $("T").textContent = s ? s.title : "Play music while you edit"; $("t").textContent = s ? s.title : "Play music"; $("a").textContent = $("A").textContent = s ? s.artist || "Unknown artist" : "It goes quiet for your edit";
    art($("c"), s); art($("C"), s); $("glow").style.backgroundImage = s && s.art ? 'url("' + url(s.art) + '")' : "";
    [$("p"), $("P")].forEach(function (b) { b.setAttribute("aria-label", on ? "Pause" : "Play"); b.classList.toggle("on", on); });
    $("love").classList.toggle("on", !!(s && s.liked)); $("love").setAttribute("aria-pressed", !!(s && s.liked));
    $("shuf").classList.toggle("on", st.shuffle); $("rep").classList.toggle("on", st.repeat > 0); $("rep").classList.toggle("one", st.repeat === 2);
    $("shuf").setAttribute("aria-pressed", st.shuffle); $("rep").title = ["Repeat is off", "Repeating all", "Repeating this song"][st.repeat]; $("rep").setAttribute("aria-label", $("rep").title);
    $("mine").className = spot() ? "" : "on"; $("spotify").className = spot() ? "on" : ""; $("mine").setAttribute("aria-pressed", !spot()); $("spotify").setAttribute("aria-pressed", spot());
    $("openspot").hidden = !spot() || !!sp.open; $("lib").hidden = spot();
    $("duckon").checked = st.on; $("duck").value = st.duck * 100; $("duckto").textContent = st.duck ? Math.round(st.duck * 100) + "%" : "Silent"; $("duckrow").hidden = !st.on; fill($("duck"));
    $("vol").value = (spot() ? spvol : st.vol) * 100; fill($("vol")); tick();
  }
  function tick() {
    var d = now && now.len || audio.duration || 0, t = audio.src ? audio.currentTime : st.at || 0; if (!isFinite(d)) d = 0;
    if (!dragging) { $("seek").max = d || 1; $("seek").value = t; fill($("seek")); $("now").textContent = clock(t); }
    $("len").textContent = clock(d); $("line").style.width = d && !spot() ? Math.min(100, t / d * 100) + "%" : "0";
  }
  function list() {
    var box = $("list"), q = filter.toLowerCase(); box.innerHTML = "";
    var l = st.songs.filter(function (s) { return (!liked || s.liked) && (!q || (s.title + " " + s.artist).toLowerCase().indexOf(q) >= 0); });
    $("find").hidden = st.songs.length < 6; $("onlyliked").hidden = !st.songs.some(function (s) { return s.liked; }) && !liked; $("onlyliked").setAttribute("aria-pressed", liked); $("tools").hidden = $("find").hidden && $("onlyliked").hidden;
    $("count").textContent = st.songs.length ? st.songs.length + (st.songs.length === 1 ? " song" : " songs") : "Your songs";
    if (!l.length) { var e = el("div", "cl-empty"); e.appendChild(el("b", "", st.songs.length ? "Nothing here" : "No songs yet")); e.appendChild(document.createTextNode(st.songs.length ? "Try a different search." : "Add songs or a whole folder from this computer. I only remember where they are, nothing gets moved.")); box.appendChild(e); return; }
    l.slice(0, 400).forEach(function (s) {
      var r = el("div", "mu-row" + (s === now ? " on" : "") + (s.gone ? " gone" : "")), b = el("button", "mu-pick"), c = el("i", "mu-art"), w = el("span"), x = el("button", "mu-x", "✕"), h = el("button", "mu-h" + (s.liked ? " on" : ""), s.liked ? "♥" : "♡");
      art(c, s); w.appendChild(el("b", "", s.title)); w.appendChild(el("small", "", s.gone ? "File is missing" : s.artist || "Unknown artist")); b.appendChild(c); b.appendChild(w); b.onclick = function () { if (s === now && audio.src) toggle(); else play(s); };
      h.setAttribute("aria-label", (s.liked ? "Unlike " : "Like ") + s.title); h.onclick = function () { s.liked = !s.liked; save(); list(); face(); };
      x.setAttribute("aria-label", "Remove " + s.title); x.title = "Remove from this list"; x.onclick = function () { st.songs.splice(st.songs.indexOf(s), 1); bag = []; if (s.art && cep) cep.fs.deleteFile(s.art); if (s === now) { audio.pause(); audio.removeAttribute("src"); now = null; st.cur = ""; } save(); list(); face(); };
      r.appendChild(b); r.appendChild(h); r.appendChild(x); box.appendChild(r);
    });
  }

  // ---- turning down: a small helper asks Windows whether After Effects is making sound
  function python() {
    var local = sys("userData").replace(/\/Roaming\/?$/, "/Local") + "/Programs/Python/", l = [sys("extension") + "/tracker/.venv/Scripts/pythonw.exe"];
    ["314", "313", "312", "311", "310"].forEach(function (v) { l.push(local + "Python" + v + "/pythonw.exe"); });
    return l.concat(local + "Launcher/pyw.exe", "C:/Windows/pyw.exe").filter(function (p) { return !cep.fs.stat(p).err; })[0];
  }
  function needed() { return spot() || st.on && (!audio.paused || Date.now() - used < 60000); }
  function tell(c) { if (c) { cmd = c; n = Date.now(); } beat = Date.now(); if (cep) cep.fs.writeFile(dir + "/ctl.json", JSON.stringify({ mode: st.mode, on: st.on, duck: st.duck, n: n, cmd: cmd, vol: spvol })); }
  function hear() {
    if (!cep || !needed()) { ae = false; return; }
    var t = Date.now(); if (t - beat > 4000) tell();
    var r = cep.fs.readFile(dir + "/state.json"), s = null; if (!r.err) try { s = JSON.parse(r.data); } catch (e) { return; }
    if (s && !s.error && t - s.t < 5000) {
      ae = !!s.ae; seen = t; if ($("warn").textContent) $("warn").textContent = "";
      if (spot() && (s.title !== sp.title || s.open !== sp.open || s.playing !== sp.playing)) { sp = s; if (s.vol !== null && !dragging) spvol = s.vol; face(); }
      return;
    }
    ae = false; if (t - asked < 8000) return;
    if (asked && !seen) $("warn").textContent = s && s.error ? "I can't hear After Effects, so I can't turn the music down. Tell Claude: " + s.error : "";
    asked = t; seen = 0; tell(); var p = python();
    if (!p) { $("warn").textContent = "Music plays, but turning it down needs Python. Press Set up Tracker on the Tracker tab once."; return; }
    cep.process.createProcess(p, sys("extension") + "/py/music.py", dir);
  }
  // Sound from the panel itself (Clips, Auto Edit) counts too.
  function others() { other = Array.prototype.some.call(document.querySelectorAll("video,audio"), function (m) { return m !== audio && !m.paused && !m.muted && m.volume > 0; }); }
  document.addEventListener("play", others, true); document.addEventListener("pause", others, true); document.addEventListener("ended", others, true);
  setInterval(function () {
    var low = st.on && (ae || other), goal = low && !spot() ? st.duck : 1;
    f += (goal - f) * (goal < f ? 0.28 : 0.07); if (Math.abs(f - goal) < 0.005) f = goal;
    audio.volume = Math.max(0, Math.min(1, st.vol * st.vol * f)); document.body.classList.toggle("mu-low", low && (spot() ? !!sp.playing : !audio.paused));
  }, 40);
  setInterval(hear, 120); setInterval(function () { if (!audio.paused) { used = Date.now(); tick(); } }, 250); setInterval(function () { if (!audio.paused) save(); }, 10000);

  // ---- buttons
  function sheet(on) { $("sheet").classList.toggle("open", on); $("sheet").setAttribute("aria-hidden", !on); $("open").setAttribute("aria-expanded", on); if (on) { list(); $("close").focus(); } else $("open").focus(); }
  $("open").onclick = function () { sheet(true); }; $("close").onclick = function () { sheet(false); };
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("sheet").classList.contains("open")) sheet(false); });
  $("p").onclick = $("P").onclick = toggle;
  $("n").onclick = $("N").onclick = function () { if (spot()) tell("next"); else next(); }; $("B").onclick = function () { if (spot()) tell("prev"); else if (now) prev(); };
  $("shuf").onclick = function () { st.shuffle = !st.shuffle; bag = []; save(); face(); }; $("rep").onclick = function () { st.repeat = (st.repeat + 1) % 3; save(); face(); };
  $("love").onclick = function () { if (now) { now.liked = !now.liked; save(); face(); list(); } };
  $("seek").oninput = function () { dragging = true; $("now").textContent = clock(this.value); fill(this); }; $("seek").onchange = function () { dragging = false; if (now) { if (!audio.src) audio.src = url(now.file); audio.currentTime = +this.value; } };
  $("vol").oninput = function () { fill(this); if (spot()) { spvol = this.value / 100; tell("vol"); } else st.vol = this.value / 100; }; $("vol").onchange = save;
  $("duck").oninput = function () { st.duck = this.value / 100; $("duckto").textContent = st.duck ? Math.round(st.duck * 100) + "%" : "Silent"; fill(this); }; $("duck").onchange = function () { save(); tell(); };
  $("duckon").onchange = function () { st.on = this.checked; save(); tell(); face(); };
  function mode(m) { if (st.mode === m) return; if (m === "spotify") audio.pause(); st.mode = m; asked = 0; save(); tell(); face(); }
  $("mine").onclick = function () { mode("mine"); }; $("spotify").onclick = function () { mode("spotify"); }; $("openspot").onclick = function () { tell("open"); };
  $("add").onclick = function () { open(false); }; $("folder").onclick = function () { open(true); };
  $("find").oninput = function () { filter = this.value; list(); }; $("onlyliked").onclick = function () { liked = !liked; list(); };

  if (cep && host) { cep.fs.makedir(sys("userData") + "/VAES"); cep.fs.makedir(dir); cep.fs.makedir(dir + "/art"); var r = cep.fs.readFile(dir + "/music.json"); if (!r.err) try { var o = JSON.parse(r.data); for (var k in o) st[k] = o[k]; } catch (e) {} }
  now = byId(st.cur) || null; face(); list(); learn();
  window.vaesMusic = { st: st, tags: tags, named: named, sheet: sheet, face: face, list: list, f: function () { return f; } };
})();
