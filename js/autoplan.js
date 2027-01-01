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
      for (var i = 0; i < Math.min(3, left.length); i++) { if (left[i] === last && left.length > 1) continue; var g = Math.abs(Math.log(len / left[i].len)); if (g < gap) { gap = g; best = i; } }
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
  var MOVES = /Geometry|Transform|WRPMESH|Offset|Optics|Ripple|Twirl|Swing|Twitch|Bezier|Warp|Slide|Shake|Lens(?!Blur)|Displace|Wave|Spher|Bulge/i;
  function make(o) {
    var r = rng(o.seed), R = range(o.marks, o.song, o.intro), n = R.cuts.length - 1, level = [[0.75, 0.25, 0.35, 0.06], [0.95, 0.55, 0.65, 0.2], [1, 0.9, 0.95, 0.45]][o.amount], types = ["move", "shake", "flash", "glitch"];
    var pool = {}, deal = {}, secs = [], i;
    o.parts.forEach(function (p) {
      var l = p.list.filter(o.allow);
      if (!l.length || (p.type === "move" && !l.some(function (e) { return e.keyed; }))) return;
      (pool[p.type] = pool[p.type] || []).push({ list: l, len: p.len, whole: p.whole });
    });
    types.concat("speed").forEach(function (t) { deal[t] = bag(pool[t] || [], r); });
    var trail = pool.trail ? pool.trail[0] : null, used = {}, order = o.clips.map(function (c, k) { return k; }), queue = [];
    for (i = 0; i < n; i++) {
      var a = R.cuts[i], b = R.cuts[i + 1], len = b - a, intro = o.intro && i === 0 && n > 1, loop = o.loop && i === n - 1 && n > 1;
      if (!queue.length) { var was = secs.length ? secs[secs.length - 1].clip : -1; queue = i ? shuffle(order, r) : order.slice(); if (queue.length > 1 && queue[0] === was) queue.push(queue.shift()); }
      var k = loop ? secs[0].clip : queue.shift(), c = o.clips[k], lo = c.a || 0, dur = (c.b || c.dur || 0) - lo, from = lo + (used[k] || 0);
      if (dur > 0 && from + len > lo + dur + 0.02) from = dur > len ? lo + r() * (dur - len) : lo;
      if (!loop) used[k] = from - lo + len;
      var s = { name: "", a: a, b: b, clip: k, file: c.file, start: lo, to: c.b || 0, from: from, intro: intro, loop: loop, seam: o.loop, fx: [], tile: 0, tileAt: 0 };
      var add = function (p, squeeze) { p.list.forEach(function (e) { s.fx.push({ e: e, squeeze: squeeze }); }); };
      if (!loop && pool.speed) { var v = deal.speed(len); add(v, Math.max(0.1, Math.min(8, len / v.len))); }
      if (!intro) {
        var want = types.map(function (t, q) { return !!pool[t] && r() < level[q] && !(loop && t === "move"); });
        if (!want.some(Boolean)) { var can = types.filter(function (t) { return pool[t] && !(loop && t === "move"); }); if (can.length) want[types.indexOf(can[Math.floor(r() * Math.min(3, can.length))])] = true; }
        types.forEach(function (t, q) {
          if (!want[q]) return; var p = deal[t](len);
          add(p, t === "move" ? Math.max(0.1, Math.min(6, len / p.len)) : Math.min(1, len / p.len));
        });
      }
      // Mirrored edges: wide when something slides or bends the picture, a thin margin when an effect would trace the frame's own edge.
      if (!s.fx.some(function (f) { return f.e.match === "ADBE Tile"; })) {
        if (s.fx.some(function (f) { return /^(move|shake)$/.test(f.e.kind) && !/^S_/.test(f.e.match) && MOVES.test(f.e.match + f.e.name); })) s.tile = 170;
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
