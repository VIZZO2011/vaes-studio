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
  // Clips that came from an open comp know where they sat in it. When they already start on the beats, that comp is an edit
  // in its own right: every clip stays in its place, and the edit runs from the first clip to the last.
  function placed(marks, clips) {
    if (!clips || clips.length < 2 || !clips.every(function (c) { return c.end > c.at; })) return null;
    var c = clips.slice().sort(function (x, y) { return x.at - y.at; }), lo = c[0].at, hi = Math.max.apply(null, c.map(function (x) { return x.end; }));
    var near = function (t) { return marks.some(function (m) { return Math.abs(m - t) < 0.1; }); }, on = c.filter(function (x) { return x.at === lo || near(x.at); }).length;
    if (on < Math.max(2, c.length * 0.7)) return null;
    var at = c.map(function (x) { return x.at; }).filter(function (t, i, l) { return t > lo + 0.08 && t < hi - 0.05 && (!i || t - l[i - 1] > 0.08); });
    marks.forEach(function (m) { if (m > lo + 0.1 && m < hi - 0.1 && at.every(function (t) { return Math.abs(t - m) >= 0.1; })) at.push(m); });
    at.sort(function (x, y) { return x - y; });
    return { start: lo, len: hi - lo, cuts: [0].concat(at.map(function (t) { return t - lo; }), hi - lo), marks: marks.map(function (t) { return t - lo; }).filter(function (t) { return t >= -0.001 && t < hi - lo; }), kept: true };
  }
  // The clip that was showing at this point of the open comp, and which second of it.
  function under(clips, a, b) {
    var k = -1, t = (a + b) / 2; clips.forEach(function (c, i) { if (c.at <= t && c.end > t && (k < 0 || c.at > clips[k].at)) k = i; });
    return k < 0 ? null : { clip: k, from: Math.max(0, (clips[k].a || 0) + a - clips[k].at) };
  }
  function range(marks, song, intro, clips) {
    var P = placed(marks, clips); if (P) return P;
    var m = marks.slice().sort(function (a, b) { return a - b; }).filter(function (t, i, l) { return !i || t - l[i - 1] > 0.08; });
    if (!m.length) return null;
    var gap = m.length > 1 ? (m[m.length - 1] - m[0]) / (m.length - 1) : 1, lo = song ? song.a : 0, hi = song ? song.b : m[m.length - 1] + gap, a = lo, last = m[m.length - 1];
    if (m[0] - lo > Math.max(6, gap * 8)) a = intro ? Math.max(lo, m[0] - gap * 4) : m[0]; // beats start deep in the song: start there too
    var b = hi - last > gap * 3 || hi <= last + 0.05 ? last + gap : hi;
    var cut = [0]; m.forEach(function (t) { if (t - a > 0.08 && b - t > 0.05) cut.push(t - a); }); cut.push(b - a);
    if (intro) while (cut.length > 5 && cut[1] < Math.min(1.1, gap * 1.9)) cut.splice(1, 1); // an intro needs time to open up
    return { start: a, len: b - a, cuts: cut, marks: m.map(function (t) { return t - a; }).filter(function (t) { return t >= -0.001 && t < b - a; }) };
  }
  function make(o) {
    var r = rng(o.seed), R = range(o.marks, o.song, o.intro, o.clips), n = R.cuts.length - 1, level = [[0.8, 0.12, 0.25, 0.35, 0.06], [1, 0.3, 0.5, 0.65, 0.2], [1, 0.6, 0.85, 0.95, 0.45]][o.amount], types = ["move", "extra", "shake", "flash", "glitch"], exits = [0.25, 0.5, 0.75][o.amount], swing = "";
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
      var own = R.kept ? under(o.clips, R.start + a, R.start + b) : null;
      if (own) { k = own.clip; c = o.clips[k]; lo = c.a || 0; from = own.from; }
      var s = { kept: !!own, name: "", a: a, b: b, clip: k, file: c.file, start: lo, to: c.b || 0, from: from, intro: intro, loop: loop, seam: o.loop, fx: [], tile: 0, tileAt: 0 };
      var add = function (p, squeeze, at) { p.list.forEach(function (e) {
        // A flash that took many seconds in the project would never fade here, so it is made to fit this beat.
        var q = /^(flash|shake|glitch)$/.test(e.kind) && e.span * squeeze > len * 2 ? len * 0.7 / e.span : squeeze;
        s.fx.push({ e: e, squeeze: q, at: at || 0 });
      }); };
      if (!loop && !intro && pool.speed) { var v = deal.speed(len); add(v, Math.max(0.1, Math.min(8, len / v.len))); }
      var go = { move: loop ? !!pool["in"] : !!(pool.move || pool["in"] || pool.out), extra: !!pool.extra && !loop, shake: !!pool.shake, flash: !!pool.flash, glitch: !!pool.glitch };
      if (intro) s.fade = "intro";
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
    if (o.loop && n > 1 && !secs[n - 1].kept) {
      var z = secs[n - 1], f = secs[0], cl = o.clips[f.clip], d = (cl.b || cl.dur || 0) - (cl.a || 0), need = z.b - z.a;
      if (d >= need + (f.b - f.a)) f.from = Math.max(f.from, f.start + need);
      z.from = Math.max(f.start, f.from - need);
    }
    var num = 0; secs.forEach(function (s) { s.name = s.intro ? "INTRO" : s.loop && !s.kept ? "LOOP" : "CLIP " + (++num); });
    var looks = (pool.look || []), whole = looks.filter(function (p) { return p.whole; }), real = whole.filter(function (p) { return p.list.some(function (e) { return e.kind === "colour"; }); }), pick = real.length ? real : whole.length ? whole : looks, look = pick.length ? pick[Math.floor(r() * pick.length)] : null;
    // Motion blur compares whole frames, so it goes on a comp holding the finished edit: anywhere else it fails as soon as an effect changes the picture's size.
    return { trail: trail ? trail.list.slice(0, 1).map(function (e) { return { e: e, squeeze: 1 }; }) : [], start: R.start, len: R.len, marks: R.marks, parts: secs, look: look ? look.list.map(function (e) { return { e: e, squeeze: e.keyed ? R.len / look.len : 1 }; }) : [] };
  }
  // A style built from one real project (o.pack). Every effect keeps the project's own settings; what changes each time is the clips,
  // where they start, which zoom and slide each cut gets, where it dips to black, and where the special effects land.
  function recipe(o) {
    var K = o.pack, E = K.e, r = rng(o.seed), calm = o.amount === 0, wild = o.amount === 2, i, over = [];
    var p = make({ parts: [], allow: o.allow, clips: o.clips, marks: o.marks, song: o.song, intro: o.intro, loop: o.loop, amount: o.amount, seed: o.seed }), P = p.parts, n = P.length;
    function ok(id) { return o.allow(E[id]); }
    function fx(ids, q, at) { return ids.filter(ok).map(function (id) { return { e: E[id], squeeze: q || 1, at: at || 0 }; }); }
    function deal(list) { var left = [], last = null; return function (good) { if (!left.length) left = shuffle(list, r); var k = -1, j; for (j = 0; j < left.length; j++) if (left[j] !== last && (!good || good(left[j]))) { k = j; break; } if (k < 0 && good) for (left = left.concat(shuffle(list, r)), j = 0; j < left.length; j++) if (good(left[j])) { k = j; break; } if (k < 0) k = 0; return last = left.splice(k, 1)[0]; }; }
    function len(k) { return P[k].b - P[k].a; }
    // Clips in a new order every time, each starting somewhere it hasn't been yet.
    var queue = [], was = -1, seen = {};
    P.forEach(function (s, q) {
      if (s.loop || s.kept) return;
      if (!queue.length) { queue = shuffle(o.clips.map(function (c, k) { return k; }), r); if (queue.length > 1 && queue[0] === was) queue.push(queue.shift()); }
      var k = was = queue.shift(), c = o.clips[k], lo = c.a || 0, room = (c.b || c.dur || 0) - lo - len(q), from = lo, far = -1, t, j, d; seen[k] = seen[k] || [];
      if (room > 0) for (j = 0; j < 6; j++) { t = lo + r() * room; d = seen[k].length ? Math.min.apply(null, seen[k].map(function (x) { return Math.abs(x - t); })) : 1; if (d > far) { far = d; from = t; } }
      seen[k].push(from); s.clip = k; s.file = c.file; s.start = lo; s.to = c.b || 0; s.from = from;
    });
    if (o.loop && n > 1 && !P[n - 1].kept) { // the last beat plays the seconds that lead up to the very first frame
      var z = P[n - 1], f = P[0], c0 = o.clips[f.clip], d0 = (c0.b || c0.dur || 0) - (c0.a || 0), need = len(n - 1); z.clip = f.clip; z.file = f.file; z.start = f.start; z.to = f.to;
      if (d0 >= need + len(0)) f.from = Math.max(f.from, f.start + need); z.from = Math.max(f.start, f.from - need);
    }
    // Slides go out of one clip and into the next as a matched pair, on about 5 cuts in 7. Dips to black are on about 3 in 7, never two in a row.
    var zoom = deal(K.zooms), speed = deal(K.speed), seam = deal(K.seams.map(function (x, k) { return k; }).concat(calm ? [-1, -2, -3, -4, -5] : wild ? [] : [-1, -2])), cuts = [null], dip = [false];
    for (i = 1; i < n; i++) { var k1 = seam(); cuts.push(k1 < 0 ? null : K.seams[k1]); dip.push(!!o.fades && !dip[i - 1] && r() < (calm ? 0.35 : wild ? 0.9 : 0.75)); }
    var lead = P[0].intro && n > 1 ? 1 : 0; if (lead) { cuts[1] = null; dip[1] = false; } // nothing reaches back into the intro: the hits start on its first cut
    var settle = [K.zooms[3], K.zooms[4], K.zooms[7]]; // these finish at normal size, so a loop comes back to rest
    P.forEach(function (s, q) {
      var L = len(q), ids = [];
      s.fx = []; s.tile = 0; s.tileAt = 0; s.seam = true; s.raw = true;
      if (s.intro) { s.fade = "intro"; s.moves = K.open && ok(K.open) ? [{ e: E[K.open], squeeze: L / E[K.open].len, at: 0 }] : []; return; } // one clip fading up, zooming out, dimming before the first hit
      var sp = speed(s.kept && s.to - s.from < L * 1.25 && K.fast ? function (id) { return K.fast.indexOf(id) < 0; } : null); if (ok(sp)) s.fx = fx([sp], L / E[sp].len);
      if (ok(K.warp[1])) s.fx = s.fx.concat(fx(K.warp, L / E[K.warp[1]].len));
      s.fade = dip[q] ? "in" : q < n - 1 && dip[q + 1] ? "out" : "";
      if (q < n - 1 && cuts[q + 1]) ids.push(cuts[q + 1].out); if (cuts[q]) ids.push(cuts[q]["in"]);
      ids.push(zoom(s.loop ? function (id) { return settle.indexOf(id) >= 0; } : null)); if (s.loop) ids[ids.length - 1] = settle.indexOf(ids[ids.length - 1]) >= 0 ? ids[ids.length - 1] : settle[Math.floor(r() * 3)];
      s.moves = ids.filter(ok).map(function (id) { return { e: E[id], squeeze: L / E[id].len, at: 0 }; });
    });
    // The special effects: each one lands once in every 8 cuts, on a different clip each time.
    var can = P.map(function (s, k) { return k; }).filter(function (k) { return !P[k].intro && !P[k].loop; }); if (!can.length) can = [n - 1];
    var small = o.small && o.small.length > 2 ? o.small.map(function (b) { return { t: b.t - p.start, s: b.s }; }).filter(function (b) { return b.t > 0 && b.t < p.len; }) : null, S = calm ? 12 : wild ? 5 : 8, late = [], dark = [], at;
    function near(a, L) { return Math.min(p.len, a + L); }
    for (at = 0; at < can.length; at += S) {
      var here = can.slice(at, at + S); if (at && here.length < 3) break;
      var spot = shuffle(here, r), kinds = shuffle(["jaws", "ghost", "rays", "glitch", "white"], r);
      kinds.forEach(function (kind, j) {
        var k = spot[j % spot.length], L = len(k), a = P[k].a, q, x;
        if (kind === "ghost" && ok(K.ghost[0]) && ok(K.ghost[1])) over.push({ kind: "ghost", name: "GHOST ZOOM", beat: k, a: a, b: P[k].b, fx: fx(K.ghost, L / E[K.ghost[1]].len) });
        // These three build up, peak right on a cut and die down again, like in the project. They stretch with the beats on both sides.
        var c = k > 0 ? k : Math.min(1, n - 1), t0 = P[c].a, G = c ? (len(c - 1) + len(c)) / 2 : L;
        function peak(name, ids, gap, up, end, more) { q = G / gap; var v = { name: name, a: Math.max(P[lead].a, t0 - up * q), b: Math.min(p.len, t0 + (end - up) * q), from: t0 - up * q, top: t0, fx: fx(ids, q) }; if (more) more(v); over.push(v); }
        if (kind === "jaws" && ok(K.jaws[1]) && ok(K.jaws[2])) peak("JAWS TEXTURE", K.jaws, 0.5417, 0.75, 1.533, function (v) { v.how = "solid"; v.must = v.fx.map(function (y, t) { return t; }).filter(function (t) { return v.fx[t].e === E[K.jaws[1]] || v.fx[t].e === E[K.jaws[2]]; }); });
        if (kind === "rays" && ok(K.rays[0])) peak("EDGE RAYS", K.rays, 0.5333, 0.4833, 1.1167);
        if (kind === "glitch" && ok(K.glitch)) peak("GLITCH", [K.glitch], 0.55, 0.3333, 0.6667);
        if (kind === "white" && o.white && !small) { x = spot.filter(function (t) { return t > 0; }); if (x.length) late.push({ kind: "white", name: "WHITE FLASH", a: P[x[j % x.length]].a, fx: [] }); }
      });
      if (small) continue;
      // Black flickers: a burst of four at the start of some clips, and single ones in between.
      var burst = shuffle(here, r).slice(0, calm ? 1 : wild ? 3 : 2), j;
      burst.forEach(function (k) { for (j = 0; j < 4; j++) if (1 / 60 + j / 15 < len(k)) dark.push(P[k].a + 1 / 60 + j / 15); });
      for (j = Math.round((calm ? 2 : wild ? 8 : 5) * here.length / S); j > 0; j--) { var h = here[Math.floor(r() * here.length)]; if (burst.indexOf(h) < 0) dark.push(P[h].a + r() * len(h)); }
    }
    // Flashes land on the small beats in the song, in between the cuts. Harder hits are likelier to get one.
    if (small) {
      var free = function (t, gap) { return P.every(function (s) { return Math.abs(s.a - t) > gap; }) && t > P[lead].a + gap && t < p.len - gap; }, ends = P.map(function (s) { return s.a; }).concat(p.len);
      var pool = small.filter(function (b) { return free(b.t, 0.075); }).map(function (b) { return { t: b.t, s: b.s, v: b.s * (0.55 + 0.9 * r()) }; }).sort(function (a, b) { return b.v - a.v; });
      var want = Math.round(p.len * (calm ? 0.8 : wild ? 3.4 : 2)), on = [], w1;
      for (i = 0; i < pool.length && on.length < want; i++) if (on.every(function (b) { return Math.abs(b.t - pool[i].t) > 0.14; })) on.push(pool[i]);
      var whites = o.white ? Math.max(1, Math.round(n / S)) : 0, hard = shuffle(on.slice().sort(function (a, b) { return b.s - a.s; }).slice(0, Math.max(1, Math.ceil(on.length / 2))), r);
      for (i = 0; i < hard.length && whites; i++) if (!late.some(function (v) { return Math.abs(v.a - hard[i].t) < 1; })) { late.push({ kind: "white", name: "WHITE FLASH", a: hard[i].t, fx: [] }); on.splice(on.indexOf(hard[i]), 1); whites--; }
      var bursts = Math.max(1, Math.round(n / 8 * (calm ? 1 : wild ? 3 : 2)));
      shuffle(on, r).forEach(function (b) {
        var room = Math.min.apply(null, ends.concat(on.map(function (x) { return x.t; }), late.map(function (v) { return v.a - 0.04; })).filter(function (t) { return t > b.t + 1e-6; })) - b.t, k = bursts > 0 && room > 0.25 ? 4 : 1; if (k === 4) bursts--;
        for (w1 = 0; w1 < k; w1++) dark.push(b.t + w1 / 15);
      });
    }
    over.sort(function (a, b) { var o1 = ["GHOST ZOOM", "JAWS TEXTURE", "EDGE RAYS", "GLITCH"]; return o1.indexOf(a.name) - o1.indexOf(b.name); });
    P.forEach(function (s) { if (s.moves.length) over.push({ name: "MOVES", a: s.a, b: s.b, from: s.a, fx: s.moves }); });
    // The project plays its edit twice, and the second time it's shaky, flickering and half colour. Here that's every other run of about 8 cuts.
    var runs = Math.max(2, Math.round(n / 8)), edge = [0], odd = r() < 0.65 ? 1 : 0, half = [];
    for (i = 1; i < runs; i++) { var e1 = Math.round(i * n / runs) + (n >= 6 ? Math.floor(r() * 3) - 1 : 0); if (e1 > edge[edge.length - 1] && e1 < n) edge.push(e1); }
    edge.forEach(function (k, t) { if (!k) k = lead; if (t % 2 === odd) half.push({ cut: k, a: P[k].a, b: t + 1 < edge.length ? P[edge[t + 1]].a : p.len }); });
    // Shakes peak exactly on the cuts. Their length follows the beats the same way it does in the project.
    function hit(h, t, before, after, part) {
      if (!ok(h.fx)) return;
      var q = Math.max(0.12, Math.min(1.3, before && h.before && part !== "fall" ? before / h.before : 9, after && h.after && part !== "rise" ? after / h.after : 9)), from = t - h.rise * q;
      over.push({ name: "SHAKE", a: part === "fall" ? t : Math.max(P[lead].a, from), b: part === "rise" ? t : Math.min(p.len, t + h.fall * q), from: from, peak: t, fx: (h.fx === "h7" && ok("h7t") ? fx(["h7t"]) : []).concat(fx([h.fx], q)) });
    }
    var order = K.hits.slice(), loud = K.hits.slice().sort(function (a, b) { return a[0].amp - b[0].amp; }), next = deal(calm ? loud.slice(0, 4) : wild ? loud.slice(2) : order), cut = {};
    half.forEach(function (h) { if (h.cut) cut[h.cut] = 1; });
    hit(K.start, P[lead].a, 0, len(lead), "fall");
    for (i = lead + 1; i < n; i++) {
      var B = len(i - 1), A = len(i);
      if (cut[i]) { hit(K.end, P[i].a, B, 0, "rise"); hit(K.start, P[i].a, 0, A, "fall"); continue; }
      var g = next(); if (calm && i % 2 === 0) continue;
      if (g.length > 1) { hit(g[0], P[i].a, B, 0, "rise"); hit(g[1], P[i].a, 0, A, "fall"); } else hit(g[0], P[i].a, B, A);
    }
    if (o.loop && n > 1) hit(K.end, p.len, len(n - 1), 0, "rise");
    // Slices cross the dips to black, two out of three times.
    var slice = deal(K.slices), slit = [], dips = [];
    for (i = lead + 1; i < n; i++) { if (P[i].fade === "in") dips.push(i); if (P[i].fade === "in" ? r() < (calm ? 0.35 : wild ? 0.9 : 0.67) : wild && r() < 0.2) slit.push(i); }
    if (dips.length < 2) for (i = lead + 1; i < n; i++) if (dips.indexOf(i) < 0) dips.push(i);
    shuffle(dips, r).forEach(function (t) { if (slit.length < 2 && slit.indexOf(t) < 0) slit.push(t); }); // enough for both directions to show up
    slit.sort(function (a, b) { return a - b; });
    for (var w = 0; w < slit.length; w++) {
      i = slit[w]; var id = slice(); if (!ok(id)) continue;
      var la = Math.min(0.6, len(i - 1) * 0.8), lb = Math.min(0.6, len(i) * 0.8);
      over.push({ name: "TIME SLICE", a: P[i].a - la, m: P[i].a, b: P[i].a + lb, from: P[i].a - la, fx: fx([id]) });
    }
    half.forEach(function (h) { var x = fx(calm ? K.hand.slice(0, 1) : K.hand); if (x.length) over.push({ name: "HANDHELD SHAKE", a: h.a, b: h.b, from: h.a, fx: x }); });
    var look = fx(K.look); if (look.length) over.push({ name: "COLOUR (turn off if you don't want it)", a: 0, b: p.len, from: 0, fx: look });
    if (o.dark && dark.length) over.push({ kind: "dark", name: "BLACK FLICKERS", a: 0, times: dark.sort(function (a, b) { return a - b; }), fx: [] });
    p.over = over.concat(late); p.trail = []; p.look = [];
    p.top = { half: half, fx: fx(K.half), box: ok(K.box[0]) ? fx(K.box) : [], blur: fx([K.blur]) };
    return p;
  }
  out.VaesPlan = { make: make, range: range, recipe: recipe };
})(typeof module === "object" && module.exports ? module.exports : window);
