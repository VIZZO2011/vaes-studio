// Decides an edit: which clip sits on which beat, and which effects land on it. Same seed, same edit.
(function (out) {
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function shuffle(list, r) { var o = list.slice(), i, j, t; for (i = o.length - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = o[i]; o[i] = o[j]; o[j] = t; } return o; }
  // Deals every choice once before repeating any, and prefers one made for a beat about this long.
  function bag(list, r) {
    var left = [], last = null;
    return function (len) {
      if (!list.length) return null;
      if (left.length < Math.min(2, list.length)) left = left.concat(shuffle(list.filter(function (p) { return left.indexOf(p) < 0; }), r));
      var best = -1, gap = 1e9;
      for (var i = 0; i < Math.min(3, left.length); i++) { if (left[i] === last && left.length > 1) continue; var g = Math.abs(Math.log(len / left[i].len)); if (best < 0 || g < gap) { gap = g; best = i; } }
      last = left.splice(Math.max(0, best), 1)[0]; return last;
    };
  }
  // Where the edit starts and ends in the song, and its beats counted from there.
  function range(marks, song, intro) {
    var m = marks.slice().sort(function (a, b) { return a - b; }).filter(function (t, i, l) { return !i || t - l[i - 1] > 0.08; });
    if (!m.length) return null;
    var gap = m.length > 1 ? (m[m.length - 1] - m[0]) / (m.length - 1) : 1, lo = song ? song.a : 0, hi = song ? song.b : m[m.length - 1] + gap, a = lo, last = m[m.length - 1];
    if (m[0] - lo > Math.max(6, gap * 8)) a = intro ? Math.max(lo, m[0] - gap * 4) : m[0]; // beats start deep in the song: start there too
    var b = hi - last > gap * 3 || hi <= last + 0.05 ? last + gap : hi;
    var cut = [0]; m.forEach(function (t) { if (t - a > 0.08 && b - t > 0.05) cut.push(t - a); }); cut.push(b - a);
    return { start: a, len: b - a, cuts: cut, marks: m.map(function (t) { return t - a; }).filter(function (t) { return t >= -0.001 && t < b - a; }) };
  }
  function make(o) {
    var r = rng(o.seed), R = range(o.marks, o.song, o.intro), n = R.cuts.length - 1, level = [[0.8, 0.12, 0.25, 0.35, 0.06], [1, 0.3, 0.5, 0.65, 0.2], [1, 0.6, 0.85, 0.95, 0.45]][o.amount], types = ["move", "extra", "shake", "flash", "glitch"], exits = [0.25, 0.5, 0.75][o.amount], swing = "";
    var pool = {}, deal = {}, secs = [], i;
    o.parts.forEach(function (p) {
      var l = p.list.filter(o.allow);
      if (!l.length || (/^(move|extra)$/.test(p.type) && !l.some(function (e) { return e.keyed; }))) return;
      var key = p.type === "move" && p.phase ? p.phase : p.type; // moves that arrive (in), leave (out) or open the edit (intro) are dealt separately
      (pool[key] = pool[key] || []).push({ list: l, len: p.len, whole: p.whole, way: p.way || "" });
    });
    types.concat("speed", "in", "out", "intro").forEach(function (t) { deal[t] = bag(pool[t] || [], r); });
    var trail = pool.trail ? pool.trail[0] : null, used = {}, order = o.clips.map(function (c, k) { return k; }), queue = [];
    for (i = 0; i < n; i++) {
      var a = R.cuts[i], b = R.cuts[i + 1], len = b - a, intro = o.intro && i === 0 && n > 1, loop = o.loop && i === n - 1 && n > 1;
      if (!queue.length) { var was = secs.length ? secs[secs.length - 1].clip : -1; queue = i ? shuffle(order, r) : order.slice(); if (queue.length > 1 && queue[0] === was) queue.push(queue.shift()); }
      var k = loop ? secs[0].clip : queue.shift(), c = o.clips[k], lo = c.a || 0, dur = (c.b || c.dur || 0) - lo, from = lo + (used[k] || 0);
      if (dur > 0 && from + len > lo + dur + 0.02) from = dur > len ? lo + r() * (dur - len) : lo;
      if (!loop) used[k] = from - lo + len;
      var s = { name: "", a: a, b: b, clip: k, file: c.file, start: lo, to: c.b || 0, from: from, intro: intro, loop: loop, seam: o.loop, fx: [], tile: 0, tileAt: 0 };
      var add = function (p, squeeze, at) { p.list.forEach(function (e) {
        // A flash that took many seconds in the project would never fade here, so it is made to fit this beat.
        var q = /^(flash|shake|glitch)$/.test(e.kind) && e.span * squeeze > len * 2 ? len * 0.7 / e.span : squeeze;
        s.fx.push({ e: e, squeeze: q, at: at || 0 });
      }); };
      if (!loop && pool.speed) { var v = deal.speed(len); add(v, Math.max(0.1, Math.min(8, len / v.len))); }
      var go = { move: loop ? !!pool["in"] : !!(pool.move || pool["in"] || pool.out), extra: !!pool.extra && !loop, shake: !!pool.shake, flash: !!pool.flash, glitch: !!pool.glitch };
      if (intro && pool.intro) { var open = deal.intro(len); add(open, Math.max(0.1, Math.min(2, len / open.len))); }
      // Either one move across the whole beat, or one that arrives and maybe one that leaves. A loop's last beat must come to rest, so it only arrives.
      var move = function () {
        var match = swing && (pool["in"] || []).filter(function (p) { return p.way === swing; })[0], full = pool.move && !loop && !match && (!(pool["in"] || pool.out) || r() < 0.45);
        swing = "";
        if (full) { var p = deal.move(len); return add(p, Math.max(0.1, Math.min(6, len / p.len))); }
        var i1 = match || deal["in"](0); if (i1) add(i1, Math.min(i1.len, len * 0.55) / i1.len);
        if (pool.out && !loop && i < n - 1 && (!i1 || r() < exits)) { var o1 = deal.out(0), d = Math.min(o1.len, len * 0.4); add(o1, d / o1.len, len - d); swing = o1.way; }
      };
      if (!intro) {
        var want = types.map(function (t, q) { return go[t] && r() < level[q]; });
        if (!want.some(Boolean)) { var can = types.filter(function (t) { return go[t]; }); if (can.length) want[types.indexOf(can[Math.floor(r() * Math.min(3, can.length))])] = true; }
        types.forEach(function (t, q) {
          if (!want[q]) return;
          if (t === "move") return move();
          var p = deal[t](len); add(p, t === "extra" ? Math.max(0.1, Math.min(6, len / p.len)) : Math.min(1, len / p.len));
        });
      }
      // Motion Tile, mirrored, sits under every clip that moves so its edges never show. Effects that trace edges only need a thin margin.
      if (pool.tile) {
        if (s.fx.some(function (f) { return f.e.kind === "extra" && !/^S_/.test(f.e.match); })) s.tile = 170;
        else if (s.fx.some(function (f) { return /^(move|extra|shake)$/.test(f.e.kind); })) s.tile = 150;
        else if (s.fx.some(function (f) { return /Edge|Rays|Glow|PEDG|PEGR|Blur|Lens|Streak|Glint|Detect|Emboss|Distort/i.test(f.e.match); })) s.tile = 112;
      }
      s.tileAt = s.fx.filter(function (f) { return f.e.kind === "speed"; }).length;
      secs.push(s);
    }
    // For a clean loop, the last beat plays the seconds that lead up to the very first frame.
    if (o.loop && n > 1) {
      var z = secs[n - 1], f = secs[0], cl = o.clips[f.clip], d = (cl.b || cl.dur || 0) - (cl.a || 0), need = z.b - z.a;
      if (d >= need + (f.b - f.a)) f.from = Math.max(f.from, f.start + need);
      z.from = Math.max(f.start, f.from - need);
    }
    var num = 0; secs.forEach(function (s) { s.name = s.intro ? "INTRO" : s.loop ? "LOOP" : "CLIP " + (++num); });
    var looks = (pool.look || []), whole = looks.filter(function (p) { return p.whole; }), real = whole.filter(function (p) { return p.list.some(function (e) { return e.kind === "colour"; }); }), pick = real.length ? real : whole.length ? whole : looks, look = pick.length ? pick[Math.floor(r() * pick.length)] : null;
    // Motion blur compares whole frames, so it goes on a comp holding the finished edit: anywhere else it fails as soon as an effect changes the picture's size.
    return { trail: trail ? trail.list.slice(0, 1).map(function (e) { return { e: e, squeeze: 1 }; }) : [], start: R.start, len: R.len, marks: R.marks, parts: secs, look: look ? look.list.map(function (e) { return { e: e, squeeze: e.keyed ? R.len / look.len : 1 }; }) : [] };
  }
  out.VaesPlan = { make: make, range: range };
})(typeof module === "object" && module.exports ? module.exports : window);
