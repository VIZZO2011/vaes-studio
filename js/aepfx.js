// Reads the effects out of an After Effects project file without opening it,
// and turns any one of them into a preset (.ffx) with its keyframes moved and squeezed to fit.
(function (out) {
  var HEAD = [0, 0, 0, 3, 0, 0, 0, 0x60, 0, 0, 0, 2, 1, 2, 0, 0];
  function open(buf) {
    var d = new Uint8Array(buf), v = new DataView(d.buffer, d.byteOffset, d.byteLength), utf = new TextDecoder("utf-8");
    function tag(i) { return String.fromCharCode(d[i], d[i + 1], d[i + 2], d[i + 3]); }
    // Children of a list: {t: type, a: start of data, b: end, at: start of the chunk}. Lists go by their own name.
    function kids(k) {
      var o = [], i = k.a, t, n, a;
      while (i + 8 <= k.b) {
        t = tag(i); n = v.getUint32(i + 4); a = i + 8;
        if (a + n > k.b) n = k.b - a;
        if (t === "LIST") o.push({ t: tag(a), list: true, a: a + 4, b: a + n, at: i }); else o.push({ t: t, a: a, b: a + n, at: i });
        i = a + n + (n & 1);
      }
      return o;
    }
    function text(c) { var e = c.a; while (e < c.b && d[e]) e++; return utf.decode(d.subarray(c.a, e)); }
    function first(list, t) { for (var i = 0; i < list.length; i++) if (list[i].t === t) return list[i]; return null; }
    return { d: d, v: v, kids: kids, text: text, first: first, tag: tag };
  }

  // What an effect is for. Keyed brightness or tint is a flash; the same thing without keys is colour.
  function kind(m, name, keyed) {
    var s = m + " " + name;
    if (/^ADBE Aud|^ADBE (Slider|Checkbox|Color|Point|Point3D|Angle|Layer) Control|^Pseudo\//.test(m)) return "";
    if (/RS Motion Blur|Smart Motion Blur|RSMB|OFMotionBlur|CC Force Motion/i.test(s)) return "trail";
    if (!/WarpRGB/i.test(s) && /Twixtor|Time ?Warp|Kronos|Posterize Time|Time Displac|CC Time|CC Wide Time|Velocity/i.test(s)) return "speed";
    if (/Shake|Twitch|Wiggle|Jitter|Wobbl/i.test(s)) return "shake";
    if (m === "S_BlurMoCurves") return "move";
    if (/Dissolve|Wipe|Transition/i.test(s)) return ""; // these fade a clip away to show the one behind it, and here there is only black behind
    if (m === "ADBE Tile") return ""; // VAES puts its own Motion Tile under every clip
    if (/S_Blur|Swish|WhipLash/i.test(s)) return "extra";
    if (/Glitch|Damage|WarpRGB|TimeWarpRGB|Chroma|Chromatic|RGB|Scan ?Line|Mosaic|Solarize|Invert|Edge ?Detect|FindEdges|Threshold|Posterize$|Halftone|Arithmetic|VHS|Cartoon|Echo|Minimax/i.test(s)) return "glitch";
    if (/Exposure|Brightness|Tint|Tritone|HueSat|HUE SAT|Levels|Gamma|Fill\b/i.test(s)) return keyed ? "flash" : "colour";
    if (/Glow|PEDG|PEGR|Rays|Flare|Flash|Light|Glint|Glare|Hotspot|Flicker|Streak|Aura|Shine/i.test(s)) return "flash";
    if (/LookSuite|Looks|Curves|Colou?r|Vibrance|Lumetri|Sharp|Unsharp|Film|Grain|Vignette|Bleach|Duo ?Tone|Nitrate|\bCC\b.*Tone|MathOps|Gradient|Noise|4Color|BCC.*Grade|ToneMap/i.test(s)) return "colour";
    if (/BlurMo|Geometry|Transform|Tile|Offset|Warp|WRPMESH|Swish|WhipLash|Zoom|Twirl|Optics|Bezier|Bulge|Magnif|Polar|Spher|Lens|Pinch|Slide|Blur|Defocus|Ripple|Swing|Displace|Skew|Puddle|Wave|Distort|Focus|InfiniteZoom/i.test(s)) return "extra";
    return keyed ? "extra" : "colour";
  }

  // Extras that move the whole picture start switched off: movement belongs to S_BlurMoCurves.
  var MOVER = /Geometry|Transform|Warp|WRPMESH|Offset|Swish|WhipLash|Zoom|Twirl|Optics|Bezier|Bulge|Magnif|Polar|Spher|Pinch|Slide|Swing|Displace|Skew|Wave|Distort|Directional|InfiniteZoom/i;

  function read(buf) {
    var f = open(buf), d = f.d, v = f.v;
    if (f.tag(0) !== "RIFX" || f.tag(8) !== "Egg!") throw new Error("That isn't an After Effects project (.aep).");
    var root = f.kids({ a: 12, b: d.length }), defs = {}, comps = {}, solids = {}, order = [];
    var g = f.first(root, "EfdG");
    if (g) f.kids(g).forEach(function (e) {
      if (e.t !== "EfDf") return;
      var k = f.kids(e), m = f.first(k, "tdmn"), s = f.first(k, "sspc");
      if (m && s) defs[f.text(m)] = f.first(f.kids(s), "parT");
    });
    function items(k) {
      f.kids(k).forEach(function (x) {
        if (x.t === "Item") {
          var c = f.kids(x), id = f.first(c, "idta"), cd = f.first(c, "cdta"), n = f.first(c, "Utf8");
          if (!id) return;
          var num = v.getUint32(id.a + 16);
          if (cd) {
            var fps = v.getUint32(cd.a + 156) / 65536;
            comps[num] = { id: num, name: n ? f.text(n) : "", dur: v.getUint32(cd.a + 44) / (v.getUint32(cd.a + 48) || 1), scale: v.getUint32(cd.a + 8) || 30720, w: v.getUint16(cd.a + 140), h: v.getUint16(cd.a + 142), fps: fps > 0 && fps < 1000 ? fps : 30, layers: c.filter(function (y) { return y.t === "Layr"; }), used: 0 };
            order.push(num);
          } else {
            var pin = f.first(c, "Pin "), op = pin && f.first(f.kids(pin), "opti");
            if (op && f.tag(op.a) === "Soli") solids[num] = true;
          }
          items(x);
        } else if (x.t === "Fold" || x.t === "Sfdr") items(x);
      });
    }
    items({ a: 12, b: d.length });
    var fxList = [], seen = {}, stacks = [], skipped = {};
    // One effect: where its bytes are, its keyframe blocks, and what it's for.
    function effect(m, s, comp) {
      var k = f.kids(s), fn = f.first(k, "fnam"), par = f.first(k, "parT"), body = f.first(k, "tdgp"), keys = [], refs = [], on = true, label = "", expr = false;
      if (!body) return null;
      var top = f.kids(body), sb = f.first(top, "tdsb"), sn = f.first(top, "tdsn");
      if (sb && !(v.getUint32(sb.a) & 1)) on = false;
      if (sn) { var q = f.first(f.kids(sn), "Utf8"); if (q) label = f.text(q); }
      (function walk(x) {
        var dims = 1, spatial = false, scale = comp.scale;
        f.kids(x).forEach(function (y) {
          if (y.t === "tdb4") { dims = v.getUint16(y.a + 2); scale = v.getUint16(y.a + 14) || v.getUint32(y.a + 12) || comp.scale; spatial = !!(d[y.a + 5] & 8); }
          else if (y.t === "list") {
            var l = f.kids(y), h = f.first(l, "lhd3"), data = f.first(l, "ldat");
            if (h && data && h.b - h.a >= 20) { var n = v.getUint16(h.a + 10), size = v.getUint16(h.a + 18); if (n && size >= 8 && n * size <= data.b - data.a) keys.push({ a: data.a, n: n, size: size, scale: scale }); }
          } else if (y.t === "tdpi") refs.push(y.a);
          else if (y.t === "Utf8" && x.t === "tdbs" && y.b - y.a > 1) expr = true;
          else if (y.list && y.t !== "parT" && y.t !== "btdk") walk(y);
        });
      })(body);
      var name = fn && f.first(f.kids({ a: fn.a, b: fn.b }), "Utf8"), nm = name ? f.text(name) : m;
      var moving = keys.filter(function (z) { return z.n > 1; }).length > 0;
      return { match: m, name: (nm || m).replace(/ OBS(OLETE)?$/, ""), label: label, on: on, sspc: s, par: par && par.b - par.a > 8 ? par : defs[m] || null, parAt: par, keys: keys, refs: refs, keyed: moving || expr, kind: kind(m, nm, moving || expr), defOff: kind(m, nm, moving || expr) === "extra" && MOVER.test(m + nm), comp: comp };
    }
    order.forEach(function (id) {
      var comp = comps[id];
      comp.layers.forEach(function (l) {
        var k = f.kids(l), ld = f.first(k, "ldta"), tg = f.first(k, "tdgp");
        if (!ld || !tg) return;
        var o = ld.a, src = v.getUint32(o + 40), adjust = !!(d[o + 38] & 2), shown = d[o + 39] & 1;
        if (comps[src]) comps[src].used++;
        if (!shown || !src || (solids[src] && !adjust)) return; // hidden layers, text and drawn solids carry no clip effects
        var at = v.getInt32(o + 12) / (v.getUint32(o + 16) || 1), a = v.getInt32(o + 20) / (v.getUint32(o + 24) || 1), b = v.getInt32(o + 28) / (v.getUint32(o + 32) || 1);
        if (comps[src]) b = Math.min(b, comps[src].dur);
        a = Math.max(a, -at); b = Math.min(b, comp.dur - at);
        if (!(b - a > 0.02)) return;
        var list = [], name = "", cur = null;
        f.kids(tg).forEach(function (x) { if (x.t === "tdmn") name = f.text(x); else if (name === "ADBE Effect Parade" && x.t === "tdgp") cur = x; });
        if (!cur) return;
        name = "";
        f.kids(cur).forEach(function (x) {
          if (x.t === "tdmn") name = f.text(x);
          else if (x.t === "sspc") { var e = effect(name, x, comp); if (e && e.on && e.kind) { if (e.par) { e.from = a; e.len = b - a; e.span = span(f, e); list.push(e); } else skipped[e.name] = 1; } }
        });
        if (!list.length) return;
        stacks.push({ comp: id, adjust: adjust, at: at + a, len: b - a, list: list });
      });
    });
    // Long adjustment layers in an edit are its overall look.
    stacks.forEach(function (s) { var c = comps[s.comp]; s.whole = s.adjust && c.dur > 3 && s.len > Math.min(c.dur * 0.5, 8); });
    // Split every stack by purpose and drop exact repeats, so the edit can be dealt out in new combinations.
    var parts = [];
    function add(s, kinds, type) {
      var l = s.list.filter(function (e) { return kinds.indexOf(e.kind) >= 0; });
      if (!l.length) return;
      if ((type === "move" || type === "extra") && !l.some(function (e) { return e.keyed; })) return;
      var sig = type + l.map(function (e) { return mark(f, e); }).join("+");
      if (seen[sig]) { seen[sig].times++; return; }
      parts.push(seen[sig] = { type: type, list: l, len: s.len, times: 1, whole: s.whole });
    }
    stacks.forEach(function (s) {
      if (s.whole) { add(s, ["colour", "flash", "glitch", "shake"], "look"); add(s, ["trail"], "trail"); return; }
      add(s, ["move"], "move"); add(s, ["extra"], "extra"); add(s, ["shake"], "shake"); add(s, ["flash"], "flash"); add(s, ["glitch"], "glitch");
      add(s, ["trail"], "trail"); // speed always comes from the vaes main twixtor preset
      add(s, ["colour"], "look");
    });
    parts.forEach(function (p) { p.list.forEach(function (e) { if (fxList.indexOf(e) < 0) fxList.push(e); }); });
    return { file: f, parts: parts, effects: fxList, comps: order.length, skipped: Object.keys(skipped) };
  }
  // Same settings and same keyframe shape (counted from the layer's start) = same effect.
  function mark(f, e) {
    var h = 5381, d = f.d, skip = {}, i, k, j;
    e.refs.forEach(function (r) { for (i = 0; i < 4; i++) skip[r + i] = 1; });
    e.keys.forEach(function (q) { for (k = 0; k < q.n; k++) { for (j = 0; j < 4; j++) skip[q.a + k * q.size + j] = 1; h = (h * 33 + Math.round((f.v.getInt32(q.a + k * q.size) / q.scale - e.from) * 60)) | 0; } });
    for (i = e.sspc.a; i < e.sspc.b; i++) if (!skip[i]) h = (h * 33 + d[i]) | 0;
    return e.match + h;
  }

  function Bytes() { this.p = []; this.n = 0; }
  Bytes.prototype.add = function (u) { this.p.push(u); this.n += u.length; return this; };
  Bytes.prototype.done = function () { var o = new Uint8Array(this.n), i = 0; this.p.forEach(function (u) { o.set(u, i); i += u.length; }); return o; };
  function ascii(s) { var o = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; }
  function u32(n) { return new Uint8Array([n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255]); }
  function chunk(t, data) { var b = new Bytes().add(ascii(t)).add(u32(data.length)).add(data); if (data.length & 1) b.add(new Uint8Array(1)); return b.done(); }
  function list(t, kidsIn) { var b = new Bytes().add(ascii(t)); kidsIn.forEach(function (k) { b.add(k); }); return chunk("LIST", b.done()); }
  function fixed(s, n) { var o = new Uint8Array(n); o.set(ascii(s)); return o; }
  function path(names) { return list("tdsp", [chunk("tdot", u32(0xffffffff)), chunk("tdpl", u32(names.length))].concat(names.map(function (n, i) { return list("tdsi", [chunk("tdix", u32(i ? 0 : 0xffffffff)), chunk("tdmn", fixed(n, 40))]); }))); }

  // Projects leave out settings that are on default, and the shared table remembers the last value used
  // by any copy of the effect. Put the real default back, so nothing leaks over from another clip.
  function defaults(f, e) {
    var s = f.d.slice(e.par.a, e.par.b), v = new DataView(s.buffer), own = {}, body = f.first(f.kids(e.sspc), "tdgp"), name = "";
    f.kids(body).forEach(function (x) { if (x.t === "tdmn") own[f.text(x)] = 1; });
    f.kids(e.par).forEach(function (x) {
      if (x.t === "tdmn") { name = f.text(x); return; }
      if (x.t !== "pard" || own[name] || x.b - x.a < 148) return;
      var o = x.a - e.par.a, t = s[o + 15];
      if (t === 1 || t === 2) v.setUint32(o + 56, v.getUint32(o + 140));
      else if (t === 3 || t === 5) v.setUint32(o + 56, v.getUint32(o + 60));
      else if (t === 4) v.setUint32(o + 56, s[o + 60]);
      else if (t === 6) { v.setInt32(o + 56, Math.round(v.getInt32(o + 68) / 100)); v.setInt32(o + 60, Math.round(v.getInt32(o + 72) / 100)); } // percent to fraction
      else if (t === 7) v.setUint32(o + 56, v.getUint16(o + 62));
      else if (t === 10) v.setFloat64(o + 56, v.getFloat32(o + 120));
    });
    return s;
  }
  // Seconds between an effect's first and last keyframe.
  function span(f, e) {
    var lo = Infinity, hi = -Infinity;
    e.keys.forEach(function (q) { lo = Math.min(lo, f.v.getInt32(q.a) / q.scale); hi = Math.max(hi, f.v.getInt32(q.a + (q.n - 1) * q.size) / q.scale); });
    return hi > lo ? hi - lo : 0;
  }
  // Shift and squeeze one list of keyframes, keeping its easing: speeds are per second, so they scale the other way.
  function moveKeys(v, q, base, from, p, at) {
    for (var i = 0, last = null; i < q.n; i++) {
      var o = q.a - base + i * q.size, t = Math.round(((v.getInt32(o) / q.scale - from) * p + at) * q.scale);
      if (last !== null && t <= last) t = last + 1;
      v.setInt32(o, last = t);
      if (p === 1) continue;
      var sp = [], n, j;
      if (q.size === 104 || q.size === 128 || q.size === 152) sp = [o + 24, o + 40];
      else if (q.size === 48 || q.size === 88) { n = (q.size - 8) / 40; for (j = 0; j < n; j++) sp.push(o + 8 + 8 * (n + j), o + 8 + 8 * (3 * n + j)); }
      sp.forEach(function (x) { var y = v.getFloat64(x) / p; if (isFinite(y)) v.setFloat64(x, y); });
    }
  }
  // Build a preset from one effect. Its layer's start becomes 0, and its timing is multiplied by `squeeze`.
  function preset(f, e, squeeze, at) {
    if (e.ffx) return retime(e, squeeze || 1, at || 0);
    var d = f.d, c = e.comp, s = d.slice(e.sspc.a, e.sspc.b), v = new DataView(s.buffer), base = e.sspc.a, p = squeeze || 1;
    e.refs.forEach(function (r) { v.setUint32(r - base, 0); });
    e.keys.forEach(function (q) { moveKeys(v, q, base, e.from, p, at || 0); });
    var body = new Bytes(), from = 0;
    if (e.parAt) { body.add(s.subarray(0, e.parAt.at - base)); from = Math.min(s.length, e.parAt.b - base + ((e.parAt.b - e.parAt.a) & 1)); }
    else { var fn = f.first(f.kids(e.sspc), "fnam"); from = fn ? fn.b - base + ((fn.b - fn.a) & 1) : 0; body.add(s.subarray(0, from)); }
    body.add(chunk("LIST", new Bytes().add(ascii("parT")).add(defaults(f, e)).done())).add(s.subarray(from));
    var b = new Uint8Array(56), w = new DataView(b.buffer);
    w.setUint32(0, 1); w.setUint32(4, 1); w.setUint32(12, c.scale); w.setUint32(16, Math.round(c.fps * 65536));
    [c.w, c.h, c.w, c.h].forEach(function (x, i) { w.setUint16(24 + i * 2, x); });
    w.setFloat64(32, 1); w.setFloat64(40, 1); w.setUint32(52, 0xffffffff);
    var label = unescape(encodeURIComponent(e.label || "")), besc = list("besc", [chunk("beso", b), path(["ADBE Effect Parade", e.match]), chunk("tdsn", chunk("Utf8", ascii(label))), path(["ADBE End of path sentinel"]), list("sspc", [body.done()])]);
    var all = new Bytes().add(ascii("FaFX")).add(chunk("head", new Uint8Array(HEAD))).add(besc).done();
    return new Bytes().add(ascii("RIFX")).add(u32(all.length)).add(all).done();
  }
  // A saved preset (.ffx) as an effect: which plugins it uses, and when its keyframes start and stop.
  function fromPreset(buf, name, group, kind) {
    var f = open(buf); if (f.tag(0) !== "RIFX" || f.tag(8) !== "FaFX") throw new Error(name + " isn't a preset.");
    var keys = [], uses = [], lo = Infinity, hi = -Infinity;
    (function walk(x, path) {
      var scale = 30720;
      f.kids(x).forEach(function (y) {
        if (y.t === "tdsp") { var n = []; f.kids(y).forEach(function (z) { if (z.t === "tdsi") n.push(f.text(f.first(f.kids(z), "tdmn"))); }); if (n[0] === "ADBE Effect Parade" && n[1] && uses.indexOf(n[1]) < 0) uses.push(n[1]); }
        else if (y.t === "tdb4") scale = f.v.getUint32(y.a + 12) || 30720;
        else if (y.t === "list") {
          var l = f.kids(y), h = f.first(l, "lhd3"), d = f.first(l, "ldat"); if (!h || !d) return;
          var c = f.v.getUint16(h.a + 10), size = f.v.getUint16(h.a + 18); if (!c || size < 8 || c * size > d.b - d.a) return;
          keys.push({ a: d.a, n: c, size: size, scale: scale });
          for (var i = 0; i < c; i++) { var t = f.v.getInt32(d.a + i * size) / scale; lo = Math.min(lo, t); hi = Math.max(hi, t); }
        } else if (y.list && y.t !== "parT" && y.t !== "btdk") walk(y);
      });
    })({ a: 12, b: f.d.length });
    return { ffx: f, file: name, name: group, match: uses[0], uses: uses, kind: kind, keys: keys, from: isFinite(lo) ? lo : 0, len: hi > lo ? hi - lo : 0.5, keyed: hi > lo };
  }
  // The same preset with its first keyframe at `at` seconds and its timing multiplied by `p`.
  function retime(e, p, at) {
    var s = e.ffx.d.slice(), v = new DataView(s.buffer);
    e.keys.forEach(function (q) { moveKeys(v, q, 0, e.from, p, at); });
    return s;
  }
  // After Effects puts a preset's first keyframe at the playhead, whatever time it was saved at. This is where the playhead has to be.
  function starts(u) { return fromPreset(u.buffer, "", "", "").from; }
  out.VaesAep = { starts: starts, read: read, preset: preset, fromPreset: fromPreset };
})(typeof module === "object" && module.exports ? module.exports : window);
