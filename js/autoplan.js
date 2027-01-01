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
  // The edit in numbers: where it starts in the song, how long it is, and its cuts. `twice` plays everything after the intro a second time, when the song is long enough.
  function range(marks, song, intro, clips, twice) {
    var R = once(marks, song, intro, clips); if (!R) return R;
    R.once = R.cuts.length - 1; var lead = intro && R.once > 1 ? R.cuts[1] : 0, body = R.len - lead;
    R.room = !song || song.b - R.start - R.len >= body - 0.1; if (!twice || !R.room) return R;
    R.cuts = R.cuts.concat(R.cuts.filter(function (t) { return t > lead + 1e-6; }).map(function (t) { return t + body; }));
    R.marks = R.marks.concat(R.marks.filter(function (t) { return t >= lead - 1e-6; }).map(function (t) { return t + body; })).concat(lead ? [] : [body]).sort(function (a, b) { return a - b; }).filter(function (t, i, l) { return !i || t - l[i - 1] > 0.02; });
    R.len += body; R.twice = true; return R;
  }
  function once(marks, song, intro, clips) {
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
    var r = rng(o.seed), R = range(o.marks, o.song, o.intro, o.clips, o.twice), n = R.cuts.length - 1, level = [[0.8, 0.12, 0.25, 0.35, 0.06], [1, 0.3, 0.5, 0.65, 0.2], [1, 0.6, 0.85, 0.95, 0.45]][o.amount], types = ["move", "extra", "shake", "flash", "glitch"], exits = [0.25, 0.5, 0.75][o.amount], swing = "";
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
      var back = i >= R.once ? R.cuts[R.once] - (o.intro && R.once > 1 ? R.cuts[1] : 0) : 0, own = R.kept ? under(o.clips, R.start + a - back, R.start + b - back) : null;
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
      if (i >= R.once) { var w = secs[i - R.once + (o.intro && R.once > 1 ? 1 : 0)]; s.clip = w.clip; s.file = w.file; s.start = w.start; s.to = w.to; s.from = w.from; }
      secs.push(s);
    }
    // For a clean loop, the last beat plays the seconds that lead up to the very first frame.
    if (o.loop && n > 1 && !R.twice && !secs[n - 1].kept) {
      var z = secs[n - 1], f = secs[0], cl = o.clips[f.clip], d = (cl.b || cl.dur || 0) - (cl.a || 0), need = z.b - z.a;
      if (d >= need + (f.b - f.a)) f.from = Math.max(f.from, f.start + need);
      z.from = Math.max(f.start, f.from - need);
    }
    var num = 0; secs.forEach(function (s) { s.name = s.intro ? "INTRO" : s.loop && !s.kept && !R.twice ? "LOOP" : "CLIP " + (++num); });
    var looks = (pool.look || []), whole = looks.filter(function (p) { return p.whole; }), real = whole.filter(function (p) { return p.list.some(function (e) { return e.kind === "colour"; }); }), pick = real.length ? real : whole.length ? whole : looks, look = pick.length ? pick[Math.floor(r() * pick.length)] : null;
    // Motion blur compares whole frames, so it goes on a comp holding the finished edit: anywhere else it fails as soon as an effect changes the picture's size.
    return { trail: trail ? trail.list.slice(0, 1).map(function (e) { return { e: e, squeeze: 1 }; }) : [], start: R.start, len: R.len, once: R.once, marks: R.marks, parts: secs, look: look ? look.list.map(function (e) { return { e: e, squeeze: e.keyed ? R.len / look.len : 1 }; }) : [] };
  }
  // A style built from real projects (o.pack). Its eight clips are eight steps, and each step is one piece: its zoom, the slide that
  // brings it in, its fade, its speed, the shake on its cut and the special effect that belongs there. The first edit plays them in the
  // project's own order. After that the groups of steps that slide into each other swap places. Only Wild takes the groups apart.
  function recipe(o) {
    var K = o.pack, E = K.e, r = rng(o.seed), calm = o.amount === 0, wild = o.amount === 2, first = !o.take, i, q, over = [];
    var SEAM = [-1, 0, -1, 1, 2, 3, 4, -1], DIPS = [1, 1, 0, 0, 1], SLICE = { 3: 1, 6: 0 }; // by step: the slide in, the slides that dip to black, the slices
    var p = make({ parts: [], allow: o.allow, clips: o.clips, marks: o.marks, song: o.song, intro: o.intro, loop: o.loop, twice: o.twice, amount: o.amount, seed: o.seed }), P = p.parts, n = P.length, n1 = p.once;
    var lead = P[0].intro && n > 1 ? 1 : 0;
    function ok(id) { return o.allow(E[id]); }
    function fx(ids, q, at) { return ids.filter(ok).map(function (id) { return { e: E[id], squeeze: q || 1, at: at || 0 }; }); }
    function len(k) { return P[k].b - P[k].a; }
    // Clips from an open comp stay in place. Others go in the order they were added the first time and in a new one after that, each starting somewhere it hasn't been yet.
    var queue = [], was = -1, seen = {};
    P.forEach(function (s, q) {
      if (q >= n1) { var c1 = P[q - n1 + lead]; s.clip = c1.clip; s.file = c1.file; s.start = c1.start; s.to = c1.to; s.from = c1.from; return; } // second time through: the same clips
      if (s.loop || s.kept) return;
      if (!queue.length) { queue = o.clips.map(function (c, k) { return k; }); if (!first || q) queue = shuffle(queue, r); if (queue.length > 1 && queue[0] === was) queue.push(queue.shift()); }
      var k = was = queue.shift(), c = o.clips[k], lo = c.a || 0, room = (c.b || c.dur || 0) - lo - len(q), from = lo, far = -1, t, j, d; seen[k] = seen[k] || [];
      if (room > 0) for (j = 0; j < 6; j++) { t = lo + r() * room; d = seen[k].length ? Math.min.apply(null, seen[k].map(function (x) { return Math.abs(x - t); })) : 1; if (d > far) { far = d; from = t; } }
      seen[k].push(from); s.clip = k; s.file = c.file; s.start = lo; s.to = c.b || 0; s.from = from;
    });
    if (o.loop && n > 1 && n === n1 && !P[n - 1].kept) { // the last beat plays the seconds that lead up to the very first frame
      var z = P[n - 1], f = P[0], c0 = o.clips[f.clip], d0 = (c0.b || c0.dur || 0) - (c0.a || 0), need = len(n - 1); z.clip = f.clip; z.file = f.file; z.start = f.start; z.to = f.to;
      if (d0 >= need + len(0)) f.from = Math.max(f.from, f.start + need); z.from = Math.max(f.start, f.from - need);
    }
    // Which step each clip gets. A run is one trip through the eight.
    var step = [], run = [];
    function trip(q) {
      if (calm || (first && !wild)) return [0, 1, 2, 3, 4, 5, 6, 7];
      if (wild) { var w; do w = shuffle([0, 1, 2, 3, 4, 5, 6, 7], r); while (q && w[0] === step[step.length - 1]); return w; }
      var g, a; do { g = shuffle([[0, 1], [2, 3, 4, 5, 6], [7]], r); a = g[0].concat(g[1], g[2]); } while ((q && a[0] === step[step.length - 1]) || (!q && !a[0] && g[1].length > 1 && r() < 0.7)); // rarely the same order as the first edit
      return a;
    }
    for (i = 0; i < lead; i++) { step.push(-1); run.push(-1); }
    for (q = 0; step.length < n1; q++) trip(q).forEach(function (s) { if (step.length < n1) { step.push(s); run.push(q); } });
    for (i = n1; i < n; i++) { step.push(step[i - n1 + lead]); run.push(run[i - n1 + lead] + q); }
    // The slide into a step starts as the slide out of the clip before it, so the two always match.
    var cuts = [], dip = [];
    for (i = 0; i < n; i++) { var s1 = i > lead ? SEAM[step[i]] : -1; cuts.push(s1 < 0 ? null : K.seams[s1]); dip.push(s1 >= 0 && !!DIPS[s1] && !!o.fades && !dip[i - 1]); }
    P.forEach(function (s, q) {
      var L = len(q), ids = [], k = step[q], sp;
      s.fx = []; s.tile = 0; s.tileAt = 0; s.seam = true; s.raw = true; s.step = k;
      if (s.intro) { s.fade = "intro"; s.moves = K.open && ok(K.open) ? [{ e: E[K.open], squeeze: L / E[K.open].len, at: 0 }] : []; return; } // one clip fading up, zooming out, dimming before the first hit
      sp = K.speed[k]; if (s.kept && s.to - s.from < L * 1.25 && K.fast && K.fast.indexOf(sp) >= 0) sp = K.speed[5]; // not enough of the clip left for the fast one
      if (ok(sp)) s.fx = fx([sp], L / E[sp].len);
      if (ok(K.warp[1])) s.fx = s.fx.concat(fx(K.warp, L / E[K.warp[1]].len));
      s.fade = dip[q] ? "in" : q < n - 1 && dip[q + 1] ? "out" : "";
      if (q < n - 1 && cuts[q + 1]) ids.push(cuts[q + 1].out); if (cuts[q]) ids.push(cuts[q]["in"]);
      ids.push(K.zooms[k]);
      s.moves = ids.filter(ok).map(function (id) { return { e: E[id], squeeze: L / E[id].len, at: 0 }; });
    });
    // The special effects, each on its own step: ghost zoom and jaws on the third, edge rays on the fifth, a white flash into the sixth, glitch into the seventh.
    var small = o.small && o.small.length > 2 ? o.small.map(function (b) { return { t: b.t - p.start, s: b.s }; }).filter(function (b) { return b.t > 0 && b.t < p.len; }) : null, late = [], dark = [], runs = run[n - 1] + 1;
    for (q = 0; q < runs; q++) {
      var mine = []; for (i = lead; i < n; i++) if (run[i] === q) mine.push(i);
      var where = [2, 2, 4, 6, 5]; if (wild) where = shuffle([0, 1, 2, 3, 4, 5, 6, 7], r).slice(0, 5);
      ["ghost", "jaws", "rays", "glitch", "white"].forEach(function (kind, j) {
        if (calm && (q + j) % 2) return;
        var k = mine.filter(function (x) { return step[x] === where[j]; })[0]; if (k === undefined) return;
        var t0 = P[k].a, G = k > lead ? (len(k - 1) + len(k)) / 2 : len(k);
        if (kind === "ghost") { if (ok(K.ghost[0]) && ok(K.ghost[1])) over.push({ kind: "ghost", name: "GHOST ZOOM", beat: k, a: t0, b: P[k].b, fx: fx(K.ghost, len(k) / E[K.ghost[1]].len) }); return; }
        if (kind === "white") { if (o.white && !small && k > lead) late.push({ kind: "white", name: "WHITE FLASH", a: t0, fx: [] }); return; }
        // These build up before the cut, peak on it, and are gone when the next clip comes in.
        function peak(name, ids, gap, up, end, more) { var h = G / gap, v = { name: name, a: Math.max(P[lead].a, t0 - up * h), b: Math.min(P[k].b, t0 + (end - up) * h), from: t0 - up * h, top: t0, fx: fx(ids, h) }; if (more) more(v); over.push(v); }
        if (kind === "jaws" && ok(K.jaws[1]) && ok(K.jaws[2])) peak("JAWS TEXTURE", K.jaws, 0.5417, 0.75, 1.533, function (v) { v.how = "solid"; v.must = v.fx.map(function (y, t) { return t; }).filter(function (t) { return v.fx[t].e === E[K.jaws[1]] || v.fx[t].e === E[K.jaws[2]]; }); });
        if (kind === "rays" && ok(K.rays[0])) peak("EDGE RAYS", K.rays, 0.5333, 0.4833, 1.1167);
        if (kind === "glitch" && ok(K.glitch)) peak("GLITCH", [K.glitch], 0.55, 0.3333, 0.6667);
      });
      // Without a song to listen to, black flickers go where the project has them: four at the start of steps one and five, and single ones in between.
      if (!small) mine.forEach(function (k) {
        var g = P[k].step, j; if (g === 0 || (g === 4 && !calm)) for (j = 0; j < 4; j++) if (1 / 60 + j / 15 < len(k)) dark.push(P[k].a + 1 / 60 + j / 15);
        ({ 1: [0.4], 2: [0.24, 0.47, 0.7], 3: [0.45] }[g] || []).forEach(function (u) { if (!calm) dark.push(P[k].a + Math.min(0.97, Math.max(0.03, u + (first ? 0 : (r() - 0.5) * 0.3))) * len(k)); });
      });
    }
    // Flashes land on the small beats in the song, in between the cuts. Harder hits are likelier to get one.
    if (small) {
      var free = function (t, gap) { return P.every(function (s) { return Math.abs(s.a - t) > gap; }) && t > P[lead].a + gap && t < p.len - gap; }, ends = P.map(function (s) { return s.a; }).concat(p.len);
      var pool = small.filter(function (b) { return free(b.t, 0.075); }).map(function (b) { return { t: b.t, s: b.s, v: b.s * (0.55 + 0.9 * r()) }; }).sort(function (a, b) { return b.v - a.v; });
      var want = Math.round((p.len - P[lead].a) * (calm ? 0.8 : wild ? 3.4 : 2)), on = [], w1;
      for (i = 0; i < pool.length && on.length < want; i++) if (on.every(function (b) { return Math.abs(b.t - pool[i].t) > 0.14; })) on.push(pool[i]);
      var whites = o.white ? Math.max(1, Math.round((n - lead) / 8)) : 0, hard = shuffle(on.slice().sort(function (a, b) { return b.s - a.s; }).slice(0, Math.max(1, Math.ceil(on.length / 2))), r);
      for (i = 0; i < hard.length && whites; i++) if (!late.some(function (v) { return Math.abs(v.a - hard[i].t) < 1; })) { late.push({ kind: "white", name: "WHITE FLASH", a: hard[i].t, fx: [] }); on.splice(on.indexOf(hard[i]), 1); whites--; }
      var bursts = Math.max(1, Math.round((n - lead) / 8 * (calm ? 1 : wild ? 3 : 2)));
      shuffle(on, r).forEach(function (b) {
        var room = Math.min.apply(null, ends.concat(on.map(function (x) { return x.t; }), late.map(function (v) { return v.a - 0.04; })).filter(function (t) { return t > b.t + 1e-6; })) - b.t, k = bursts > 0 && room > 0.25 ? 4 : 1; if (k === 4) bursts--;
        for (w1 = 0; w1 < k; w1++) dark.push(b.t + w1 / 15);
      });
    }
    over.sort(function (a, b) { var o1 = ["GHOST ZOOM", "JAWS TEXTURE", "EDGE RAYS", "GLITCH"]; return o1.indexOf(a.name) - o1.indexOf(b.name); });
    P.forEach(function (s) { if (s.moves.length) over.push({ name: "MOVES", a: s.a, b: s.b, from: s.a, fx: s.moves }); });
    // The project plays its clips twice, and the second time it's flickering, half colour, with the floating box. Here that's every second run.
    var half = [], open = -1;
    for (i = lead; i <= n; i++) { var odd = i < n && (n > n1 ? i >= n1 : run[i] % 2 === 1); if (odd && open < 0) open = i; if (!odd && open >= 0) { half.push({ cut: open, a: P[open].a, b: i < n ? P[i].a : p.len }); open = -1; } }
    half = half.filter(function (h) { return h.b - h.a > 1.2; });
    // Shakes peak exactly on the cuts, each step with its own. Their length follows the beats the same way it does in the project.
    function hit(h, t, before, after, part) {
      if (!ok(h.fx)) return;
      var q = Math.max(0.12, Math.min(1.3, before && h.before && part !== "fall" ? before / h.before : 9, after && h.after && part !== "rise" ? after / h.after : 9)), from = t - h.rise * q;
      over.push({ name: "SHAKE", a: part === "fall" ? t : Math.max(P[lead].a, from), b: part === "rise" ? t : Math.min(p.len, t + h.fall * q), from: from, peak: t, fx: (h.fx === "h7" && ok("h7t") ? fx(["h7t"]) : []).concat(fx([h.fx], q)) });
    }
    hit(K.start, P[lead].a, 0, len(lead), "fall");
    for (i = lead + 1; i < n; i++) {
      var B = len(i - 1), A = len(i);
      if (run[i] !== run[i - 1] || !step[i]) { hit(K.end, P[i].a, B, 0, "rise"); hit(K.start, P[i].a, 0, A, "fall"); continue; } // a new run starts with the big one
      var g = K.hits[step[i] - 1];
      if (g.length > 1) { hit(g[0], P[i].a, B, 0, "rise"); hit(g[1], P[i].a, 0, A, "fall"); } else hit(g[0], P[i].a, B, A);
    }
    if (n > 1) hit(K.end, p.len, len(n - 1), 0, "rise");
    // The two slices: into the fourth step and into the seventh.
    for (i = lead + 1; i < n; i++) {
      var sl = SLICE[step[i]], id = K.slices[sl]; if (sl === undefined || (calm && sl) || !ok(id)) continue;
      var la = Math.min(0.4167, len(i - 1) * 0.9), lb = Math.min(0.4167, len(i) * 0.9);
      over.push({ name: "TIME SLICE", a: P[i].a - la, m: P[i].a, b: P[i].a + lb, from: P[i].a - la, fx: fx([id]) });
    }
    var hand = fx(calm ? K.hand.slice(0, 1) : K.hand); if (hand.length) over.push({ name: "HANDHELD SHAKE", a: P[lead].a, b: p.len, from: P[lead].a, fx: hand }); // never stops, under everything
    var look = fx(K.look); if (look.length) over.push({ name: "COLOUR (turn off if you don't want it)", a: 0, b: p.len, from: 0, fx: look });
    if (o.dark && dark.length) over.push({ kind: "dark", name: "BLACK FLICKERS", a: 0, times: dark.sort(function (a, b) { return a - b; }), fx: [] });
    p.over = over.concat(late); p.trail = []; p.look = [];
    p.top = { half: half, fx: fx(K.half), box: ok(K.box[0]) ? fx(K.box) : [], blur: fx([K.blur]) };
    return p;
  }
  out.VaesPlan = { make: make, range: range, recipe: recipe };
})(typeof module === "object" && module.exports ? module.exports : window);
