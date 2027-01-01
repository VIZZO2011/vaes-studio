// VAES Auto Edit, After Effects side. The panel decides everything; this builds it in a new comp and never touches yours.
function vaesAeQ(s) { return encodeURIComponent(String(s)); }

// What is in the open comp: clips, song and beat marks. One line each, values percent-encoded.
// A clip can be a video, a picture, or a comp (a tracked clip, for example). A comp that only holds clips one after another is opened up instead.
function vaesAeIsClip(l) {
  var s = l.source; if (!l.enabled || l.adjustmentLayer || l.nullLayer || l.guideLayer || l.stretch <= 0) return false;
  if (s instanceof CompItem) return s.numLayers > 0 && l.hasVideo;
  return s instanceof FootageItem && !!s.file && s.hasVideo;
}
function vaesAeRow(c) { // the clips of a comp when they play one after another, or null
  var a = [], i; for (i = 1; i <= c.numLayers; i++) if (vaesAeIsClip(c.layer(i))) a.push(c.layer(i));
  if (a.length < 2) return null; a.sort(function (x, y) { return x.inPoint - y.inPoint; });
  for (i = 1; i < a.length; i++) if (a[i].inPoint < a[i - 1].outPoint - 0.2) return null;
  return a;
}
function vaesAeFace(s, t, depth) { // a video inside a comp to show as its picture
  var i, l, r; for (i = s.numLayers; i >= 1; i--) { l = s.layer(i); if (!vaesAeIsClip(l)) continue;
    r = (Math.max(t, l.inPoint) - l.startTime) * 100 / l.stretch; if (!(l.source instanceof CompItem)) return [l.source.file.fsName, Math.max(0, r)]; if (depth < 4) { r = vaesAeFace(l.source, Math.max(0, r), depth + 1); if (r) return r; } }
  return null;
}
function vaesAeComp() {
  var c = app.project ? app.project.activeItem : null, out = [], clips = [], song = null, marks = [], i;
  if (!(c instanceof CompItem)) return "no|Open the comp with your clips, song and beat marks first.";
  out.push(["comp", c.width, c.height, c.frameRate, vaesAeQ(c.name)].join("|"));
  // `off`: where this comp's zero sits in the open comp. lo, hi: the part of it that shows.
  (function scan(d, off, lo, hi, depth) {
    var i, j, l, s, m, r, a, b, f; for (j = 1; d.markerProperty && j <= d.markerProperty.numKeys; j++) marks.push(d.markerProperty.keyTime(j) + off);
    for (i = 1; i <= d.numLayers; i++) {
      l = d.layer(i); s = l.source; if (l.hasAudio && !(s instanceof CompItem)) { m = l.property("ADBE Marker"); for (j = 1; m && j <= m.numKeys; j++) marks.push(m.keyTime(j) + off); }
      if (!l.enabled && !l.hasAudio) continue; a = Math.max(l.inPoint, lo); b = Math.min(l.outPoint, hi);
      if (vaesAeIsClip(l)) {
        if (b - a < 0.04) continue; r = 100 / l.stretch;
        if (s instanceof CompItem) {
          if (depth < 4 && !l.timeRemapEnabled && Math.abs(l.stretch - 100) < 0.01 && vaesAeRow(s)) { scan(s, off + l.startTime, a - l.startTime, b - l.startTime, depth + 1); continue; }
          m = l.timeRemapEnabled ? [0, s.duration] : [Math.max(0, (a - l.startTime) * r), Math.min(s.duration, (b - l.startTime) * r)]; f = vaesAeFace(s, m[0], 0) || ["", 0];
          clips.push({ at: a + off, t: ["clip", vaesAeQ("comp:" + s.id), m[0], m[1], vaesAeQ(s.name), vaesAeQ(f[0]), f[1], a + off, b + off].join("|") });
        } else {
          var still = s.mainSource.isStill, whole = l.timeRemapEnabled || still;
          clips.push({ at: a + off, t: ["clip", vaesAeQ(s.file.fsName), whole ? 0 : Math.max(0, (a - l.startTime) * r), still ? 0 : whole ? s.duration : Math.min(s.duration, (b - l.startTime) * r), vaesAeQ(s.name), "", 0, a + off, b + off].join("|") });
        }
      } else if (s instanceof FootageItem && s.file && s.hasAudio && l.audioEnabled && (!s.hasVideo || !l.enabled) && !song) // a song, or a video with its eye off that's only there for the sound
        song = { l: l, off: off, a: a, b: b };
    }
  })(c, 0, 0, c.duration, 0);
  clips.sort(function (a, b) { return a.at - b.at; }); for (i = 0; i < clips.length; i++) out.push(clips[i].t);
  if (song) out.push(["song", vaesAeQ(song.l.source.file.fsName), song.l.startTime + song.off, song.a + song.off, Math.min(song.b + song.off, c.duration), vaesAeQ(song.l.source.name)].join("|"));
  for (i = 0; i < marks.length; i++) if (marks[i] >= 0 && marks[i] <= c.duration) out.push("mark|" + marks[i]);
  return out.join("\n");
}
// After Effects builds the whole list of effects again every time app.effects is read, so read it once and remember the names until it closes.
function vaesAeHave() {
  if (!$.global.vaesEffectNames) { var all = app.effects, n = all.length, o = [], i; for (i = 0; i < n; i++) o.push(all[i].matchName); all = null; $.global.vaesEffectNames = o.join("\n"); }
  return $.global.vaesEffectNames;
}

// Where the person keeps these presets: their User Presets folder, the one for this version of After Effects first.
function vaesAePresets(names) {
  var out = [], dirs = new Folder(Folder.myDocuments.fsName + "/Adobe").getFiles("After Effects*"), year = "After Effects " + (2000 + parseInt(app.version, 10)), i, j, f;
  dirs.sort(function (a, b) { var x = decodeURI(a.name), y = decodeURI(b.name); return x === year ? -1 : y === year ? 1 : x < y ? 1 : -1; });
  for (i = 0; i < names.length; i++) for (j = 0; j < dirs.length; j++) {
    f = new File(dirs[j].fsName + "/User Presets/" + names[i] + ".ffx");
    if (f.exists) { out.push(names[i] + "|" + vaesAeQ(f.fsName)); break; }
  }
  return out.join("\n");
}

function vaesAeFind(id) { for (var i = 1; i <= app.project.numItems; i++) if (app.project.item(i).id === id) return app.project.item(i); return null; }
function vaesAeImport(path, bin, name) {
  if (path.indexOf("comp:") === 0) { // a clip that is a comp in this project
    var k = vaesAeFind(+path.slice(5)); if (!(k instanceof CompItem)) throw new Error("the comp \"" + (name || "clip") + "\" isn't in this project any more. Press \"Use my open comp\" again");
    return k;
  }
  var f = new File(path), i, it;
  for (i = 1; i <= app.project.numItems; i++) { it = app.project.item(i); if (it instanceof FootageItem && it.file && it.file.fsName === f.fsName) return it; }
  if (!f.exists) throw new Error("I can't find " + decodeURI(f.name));
  it = app.project.importFile(new ImportOptions(f)); it.parentFolder = bin; return it;
}
function vaesAeTr(l, n) { return l.property("ADBE Transform Group").property("ADBE " + n); }

// Make the comp: one precomp per beat, the song, and the beat marks.
function vaesAeStart(p) {
  app.beginUndoGroup("VAES Auto Edit");
  try {
    if (!app.project) app.newProject();
    var P = app.project, root = P.items.addFolder(p.name), bin = P.items.addFolder("Clips and song"), pre = P.items.addFolder("Beats"), i, s, l, T = function (t) { return Math.round(t * p.fps) / p.fps; };
    bin.parentFolder = root; pre.parentFolder = root;
    var main = P.items.addComp(p.name, p.w, p.h, 1, T(p.len), p.fps); main.parentFolder = root; main.motionBlur = true;
    if (p.song) { l = main.layers.add(vaesAeImport(p.song.file, bin)); l.name = "Song"; l.startTime = -p.song.at; l.label = 11; if (l.hasVideo) l.enabled = false; }
    for (i = 0; i < p.parts.length; i++) {
      s = p.parts[i];
      var src = vaesAeImport(s.file, bin, s.label), still = !(src instanceof CompItem) && src.mainSource.isStill, len = T(s.b) - T(s.a), room = Math.max(len * 2.5, len + 0.5), c = P.items.addComp(s.name, p.w, p.h, 1, room, p.fps), t = -s.from, keep = s.kept && !still, span = still ? 0 : (s.to || src.duration) - s.start;
      c.parentFolder = pre;
      do { // repeat the clip if the beat is longer than it
        l = c.layers.add(src); var k = Math.max(p.w / src.width, p.h / src.height) * 100;
        vaesAeTr(l, "Scale").setValue([k, k, 100]); if (l.hasAudio) l.audioEnabled = false;
        if (keep) { // the clip carries on past its cut, then holds its last frame: it never jumps back to its start
          l.startTime = t;
          if (t + src.duration < room) { var tr, e = 1 / p.fps; l.timeRemapEnabled = true; tr = l.property("ADBE Time Remapping"); tr.setValueAtTime(t + src.duration - e, src.duration - e); tr.removeKey(tr.numKeys); l.outPoint = room; } else l.outPoint = room;
          break;
        }
        if (still || span < 0.1) { l.inPoint = 0; l.outPoint = room; break; }
        l.startTime = t;
        if (t + s.from > 0.001) l.inPoint = t + s.start;
        l.outPoint = Math.min(room, t + (s.to || src.duration));
        t += span;
      } while (t + s.start < room - 0.001);
      l = main.layers.add(c); l.name = s.name; l.startTime = T(s.a); l.inPoint = T(s.a); l.outPoint = T(s.b); l.label = s.intro ? 9 : s.loop ? 14 : 8; l.motionBlur = true; l.comment = "VAES beat " + i;
      if (l.hasAudio) l.audioEnabled = false;
      if (s.fade) vaesAeFade(l, T(s.a), T(s.b), s.fade);
    }
    for (i = 0; i < p.marks.length; i++) if (p.marks[i] >= 0 && p.marks[i] < main.duration) main.markerProperty.setValueAtTime(T(p.marks[i]), new MarkerValue(""));
    main.openInViewer(); main.time = 0;
    app.endUndoGroup();
    return "ok|" + main.id + "|" + root.id;
  } catch (e) { app.endUndoGroup(); return "I couldn't make the comp: " + e.toString(); }
}

// Fades with the project's own curves. Speeds are per second, so they stretch with the beat.
function vaesAeFade(l, a, b, kind, m) {
  var d = b - a, o = vaesAeTr(l, "Opacity"), ks = { "out": [[a, 100, 0, 16.7, -0.9, 69.4], [b, 0, -400, 20.4, 0, 16.7]], "in": [[a, 0, 0, 33.3, 443, 18.2], [b, 100, 1.4, 66.9, 0, 33.3]] }[kind];
  if (kind === "intro") ks = [[a, 0, 0, 33.3, -31.5, 3.8], [(a + b) / 2, 100, 12.1, 90.2, -20.6, 90.2], [b, 20, -5031, 0.6, 0, 16.7]]; // "vaes fade intro": up from black, then dimming before the first hit
  if (kind === "slice") ks = [[a, 0, 0, 16.7, 55.7, 33.5], [m, 100, 4.8, 100, -26, 79.2], [b, 0, -66.8, 55.5, 0, 16.7]];
  if (kind === "ghost") ks = [[a, 100, 0, 11.6, -82320, 0.1], [b, 0, -8.5, 11.6, 0, 16.7]];
  var i, k; for (i = 0; i < ks.length; i++) o.setValueAtTime(ks[i][0], ks[i][1]);
  for (i = 0; i < ks.length; i++) { k = ks[i]; o.setInterpolationTypeAtKey(i + 1, KeyframeInterpolationType.BEZIER); o.setTemporalEaseAtKey(i + 1, [new KeyframeEase(k[2] / d, k[3])], [new KeyframeEase(k[4] / d, k[5])]); }
}
// A layer over the clips from a to b (peaking at m for a slice), with presets whose first keyframe sits at `from`.
// It's an adjustment layer, or with how = "solid" a black layer the effects draw on. That one goes away if an effect in `must` doesn't load, so it can never hide the edit.
function vaesAeOver(compId, name, a, b, m, from, files, how, must) {
  var c = vaesAeFind(compId), i, n, x, e, ax, q, w, bad = [], fx, l;
  if (!(c instanceof CompItem)) return "The edit was closed or deleted.";
  app.beginUndoGroup("VAES Auto Edit " + name);
  try {
    var T = function (t) { return Math.round(t * c.frameRate) / c.frameRate; };
    l = c.layers.addSolid(how === "solid" ? [0, 0, 0] : [1, 1, 1], name, c.width, c.height, 1, c.duration); l.source.parentFolder = c.parentFolder; if (how !== "solid") l.adjustmentLayer = true; l.name = name; l.label = { "SHAKE": 1, "TIME SLICE": 10, "MOVES": 9, "JAWS TEXTURE": 6, "EDGE RAYS": 2, "GLITCH": 3, "HANDHELD SHAKE": 13 }[name] || 5; l.comment = "VAES over";
    l.startTime = 0; fx = l.property("ADBE Effect Parade"); if (app.project.activeItem !== c) c.openInViewer();
    for (i = 0; i < files.length; i++) {
      for (n = 1; n <= c.numLayers; n++) c.layer(n).selected = false;
      l.selected = true; c.time = files[i][1]; n = fx.numProperties;
      try { l.applyPreset(new File(files[i][0])); } catch (x1) { bad.push(i); continue; }
      fx = l.property("ADBE Effect Parade"); if (fx.numProperties <= n) { bad.push(i); continue; }
      for (n = n + 1; n <= fx.numProperties; n++) { e = fx.property(n); if (e.matchName === "S_Shake") for (ax = ["Wrap X", "Wrap Y"], q = 0; q < 2; q++) try { w = e.property(ax[q]); if (w && !w.numKeys && w.value === 1) w.setValue(3); } catch (x2) {} }
    }
    var gone = bad.length === files.length; for (i = 0; must && i < must.length; i++) for (n = 0; n < bad.length; n++) if (bad[n] === must[i]) gone = true;
    if (gone) { l.source.remove(); app.endUndoGroup(); return "ok|" + bad.join(","); }
    // The keyframes were put down from 0, so sliding the layer puts them where they belong, even before the comp starts.
    l.startTime = T(from); l.inPoint = Math.max(0, T(a)); l.outPoint = Math.min(c.duration, T(b));
    if (m > 0) vaesAeFade(l, T(a), T(b), "slice", T(m));
    l.selected = false; app.endUndoGroup(); return "ok|" + bad.join(",");
  } catch (err) { app.endUndoGroup(); return "I couldn't add the " + name.toLowerCase() + ": " + err.toString(); }
}

// A black and white copy of one clip that grows and fades, right on top of it.
function vaesAeGhost(compId, beat, files) {
  var c = vaesAeFind(compId), l = null, g, i, n, o, fx, bad = [];
  if (!(c instanceof CompItem)) return "The edit was closed or deleted.";
  app.beginUndoGroup("VAES Auto Edit ghost zoom");
  try {
    for (i = 1; i <= c.numLayers; i++) if (c.layer(i).comment === "VAES beat " + beat) l = c.layer(i);
    if (!l) throw new Error("beat " + beat + " is missing");
    g = l.duplicate(); g.moveBefore(l); g.name = "GHOST ZOOM"; g.comment = "VAES over"; g.label = 4; if (g.hasAudio) g.audioEnabled = false;
    o = vaesAeTr(g, "Opacity"); while (o.numKeys) o.removeKey(1);
    for (i = 0; i < files.length; i++) {
      for (n = 1; n <= c.numLayers; n++) c.layer(n).selected = false;
      g.selected = true; c.time = Math.max(0, g.inPoint + files[i][1]); fx = g.property("ADBE Effect Parade"); n = fx.numProperties;
      try { g.applyPreset(new File(files[i][0])); } catch (x) {}
      if (g.property("ADBE Effect Parade").numProperties <= n) bad.push(i);
    }
    if (bad.length) g.remove(); else { vaesAeFade(g, g.inPoint, g.outPoint, "ghost"); g.selected = false; }
    app.endUndoGroup(); return "ok|" + bad.join(",");
  } catch (e) { app.endUndoGroup(); return "I couldn't add the ghost zoom: " + e.toString(); }
}
// One black layer that blinks on for a single frame (a 60th of a second, or one frame if the comp is slower) at each time.
function vaesAeDark(compId, times) {
  var c = vaesAeFind(compId), l, o, i, f, t, last = -1, F, hold = KeyframeInterpolationType.HOLD;
  if (!(c instanceof CompItem)) return "The edit was closed or deleted.";
  app.beginUndoGroup("VAES Auto Edit black flickers");
  try {
    F = c.frameRate; l = c.layers.addSolid([0, 0, 0], "BLACK FLICKERS", c.width, c.height, 1, c.duration); l.source.parentFolder = c.parentFolder; l.name = "BLACK FLICKERS"; l.label = 15; l.comment = "VAES over";
    o = vaesAeTr(l, "Opacity"); o.setValueAtTime(0, 0);
    for (i = 0; i < times.length; i++) {
      f = Math.round(times[i] * F); t = Math.max(1, Math.round(F / 60)); if (f < 1 || f <= last || (f + t) / F > c.duration) continue;
      o.setValueAtTime(f / F, 100); o.setValueAtTime((f + t) / F, 0); last = f + t;
    }
    for (i = 1; i <= o.numKeys; i++) o.setInterpolationTypeAtKey(i, hold);
    l.selected = false; app.endUndoGroup(); return "ok|";
  } catch (e) { app.endUndoGroup(); return "I couldn't add the black flickers: " + e.toString(); }
}
// White on the right half just before a cut, then on the left half just after it.
function vaesAeWhite(compId, at) {
  var c = vaesAeFind(compId), i, l, F, d, t;
  if (!(c instanceof CompItem)) return "The edit was closed or deleted.";
  app.beginUndoGroup("VAES Auto Edit white flash");
  try {
    F = c.frameRate; d = Math.max(1, Math.round(F / 30)) / F; t = Math.round(at * F) / F;
    for (i = 0; i < 2; i++) {
      l = c.layers.addSolid([1, 1, 1], "WHITE FLASH", c.width, c.height, 1, c.duration); l.source.parentFolder = c.parentFolder; l.name = "WHITE FLASH"; l.label = 15; l.comment = "VAES over";
      vaesAeTr(l, "Position").setValue([i ? 0 : c.width, c.height / 2]);
      l.inPoint = i ? t : Math.max(0, t - d); l.outPoint = i ? Math.min(c.duration, t + d) : t; l.selected = false;
    }
    app.endUndoGroup(); return "ok|";
  } catch (e) { app.endUndoGroup(); return "I couldn't add the white flash: " + e.toString(); }
}
// The finished edit goes inside one more comp, like in the project: some runs get a second copy with the colours pulled apart and a little
// floating box of the edit, and motion blur sits over everything. Files are [path, where the playhead goes]. Answers with the new comp and what didn't load.
function vaesAeTop(compId, half, fx, box, blur) {
  var c = vaesAeFind(compId), o, base, l, h, i, w, H, D, bad = [];
  if (!(c instanceof CompItem)) return "The edit was closed or deleted.";
  app.beginUndoGroup("VAES Auto Edit second look");
  try {
    w = c.width; H = c.height; D = c.duration;
    var T = function (t) { return Math.round(t * c.frameRate) / c.frameRate; };
    o = app.project.items.addComp(c.name, w, H, 1, D, c.frameRate); o.parentFolder = c.parentFolder; c.name = c.name + " (clips)";
    base = o.layers.add(c); base.name = "CLIPS (double-click to change them)"; base.label = 8; base.comment = "VAES blur";
    for (i = 1; i <= c.markerProperty.numKeys; i++) o.markerProperty.setValueAtTime(c.markerProperty.keyTime(i), new MarkerValue(""));
    o.openInViewer();
    var put = function (y, files, at, tag) {
      var got = 0, q, n;
      for (q = 0; q < files.length; q++) {
        for (n = 1; n <= o.numLayers; n++) o.layer(n).selected = false;
        y.selected = true; o.time = Math.max(0, at + files[q][1]); n = y.property("ADBE Effect Parade").numProperties;
        try { y.applyPreset(new File(files[q][0])); } catch (x) {}
        if (y.property("ADBE Effect Parade").numProperties > n) got++; else bad.push(tag + q);
      }
      y.selected = false; return got;
    };
    var copy = function (name, label, h) { var y = o.layers.add(c); y.name = name; y.label = label; y.comment = "VAES over"; if (y.hasAudio) y.audioEnabled = false; y.inPoint = T(h.a); y.outPoint = Math.min(D, T(h.b)); return y; };
    for (i = 0; i < half.length; i++) {
      h = half[i];
      if (fx.length) { l = copy("SECOND LOOK", 11, h); if (!put(l, fx, l.inPoint, "f")) l.remove(); }
      if (box.length) {
        l = copy("FLOATING BOX", 14, h); put(l, box, l.inPoint, "b");
        vaesAeTr(l, "Scale").setValue([20, 20, 100]); vaesAeTr(l, "Position").setValuesAtTimes([l.inPoint, l.outPoint], [[w * 117 / 1080, H * 958 / 1080], [w * 961 / 1080, H * 958 / 1080]]);
      }
    }
    if (blur.length) {
      l = o.layers.addSolid([1, 1, 1], "MOTION BLUR", w, H, 1, D); l.source.parentFolder = o.parentFolder; l.adjustmentLayer = true; l.name = "MOTION BLUR (turn off for faster previews)"; l.label = 13; l.comment = "VAES over";
      if (!put(l, blur, 0, "m")) l.source.remove();
    }
    app.endUndoGroup(); return "ok|" + o.id + "|" + bad.join(",");
  } catch (e) { app.endUndoGroup(); return "I couldn't finish the second look: " + e.toString(); }
}

function vaesAeEach(g, fn) { for (var i = 1; i <= g.numProperties; i++) { var p = g.property(i); if (p.propertyType === PropertyType.PROPERTY) fn(p); else vaesAeEach(p, fn); } }

// Put presets ([path, seconds into the beat where its keyframes start]) on one beat (or, with beat -1, on a colour layer over everything). `tile` adds mirrored edges that wide, after the first `tileAt` effects.
function vaesAeFx(compId, beat, files, tile, label, tileAt, raw) {
  var c = vaesAeFind(compId), l = null, i, n, bad = [], fx, e;
  if (!(c instanceof CompItem)) return "The edit was closed or deleted.";
  app.beginUndoGroup("VAES Auto Edit effects");
  try {
    if (beat < 0) {
      l = c.layers.addSolid([1, 1, 1], label, c.width, c.height, 1, c.duration); l.source.parentFolder = c.parentFolder; l.adjustmentLayer = true; l.name = label; l.label = 5; l.comment = "VAES look";
    } else for (i = 1; i <= c.numLayers; i++) if (c.layer(i).comment === "VAES beat " + beat) l = c.layer(i);
    if (!l) throw new Error("beat " + beat + " is missing");
    fx = l.property("ADBE Effect Parade");
    if (app.project.activeItem !== c) c.openInViewer();
    for (i = 0; i <= files.length; i++) {
      if (tile && i === Math.min(tileAt || 0, files.length)) { e = fx.addProperty("ADBE Tile"); e.property(4).setValue(tile); e.property(5).setValue(tile); e.property(6).setValue(1); e.name = "Motion Tile (mirrored edges)"; fx = l.property("ADBE Effect Parade"); }
      if (i === files.length) break;
      for (n = 1; n <= c.numLayers; n++) c.layer(n).selected = false;
      l.selected = true; c.time = Math.max(0, l.inPoint + files[i][1]); n = fx.numProperties;
      try { l.applyPreset(new File(files[i][0])); } catch (x) { bad.push(i); continue; }
      fx = l.property("ADBE Effect Parade");
      if (fx.numProperties <= n) { bad.push(i); continue; }
      for (n = n + 1; n <= fx.numProperties && !raw; n++) { // raw = a built-in style, where every setting stays exactly as it was
        e = fx.property(n);
        // Sapphire effects set to "no wrap" would show black at the edges on a different clip.
        if (beat >= 0 && /^S_/.test(e.matchName)) { var ax = ["Wrap X", "Wrap Y"]; for (var a = 0; a < 2; a++) try { var w = e.property(ax[a]); if (w && !w.numKeys && w.value === 1) w.setValue(3); } catch (x1) {} }
        // A huge Motion Tile makes a picture too big to render once it sits on the clip itself.
        if (e.matchName === "ADBE Tile") for (var z = 4; z <= 5; z++) try { if (!e.property(z).numKeys && e.property(z).value > 200) e.property(z).setValue(200); } catch (x3) {}
        // A flash made for a dark clip turns a bright one into a plain white screen, so the brightest it gets is 2 stops up.
        if (e.matchName === "ADBE Exposure2") vaesAeEach(e, function (p) {
          try {
            if (!/exposure/i.test(p.name) || p.propertyValueType !== PropertyValueType.OneD) return;
            var top = 0, q; for (q = 1; q <= p.numKeys; q++) top = Math.max(top, p.keyValue(q)); if (!p.numKeys) top = p.value;
            if (top > 2) { for (q = 1; q <= p.numKeys; q++) if (p.keyValue(q) > 0) p.setValueAtKey(q, p.keyValue(q) * 2 / top); if (!p.numKeys) p.setValue(2); }
          } catch (x4) {}
        });
        // Expressions that pointed at something in the old project can't work here.
        vaesAeEach(e, function (p) { try { if (p.canSetExpression && p.expression && p.expressionError) p.expression = ""; } catch (x2) {} });
      }
    }
    l.selected = false; app.endUndoGroup();
    return "ok|" + bad.join(",");
  } catch (err) { app.endUndoGroup(); return "I couldn't add the effects: " + err.toString(); }
}
// Motion blur needs every frame the same size, so the edit goes inside one more comp and the blur sits on that. Answers with the new comp.
function vaesAeBlur(compId, file) {
  var c = vaesAeFind(compId), o, l, n, good = false;
  if (!(c instanceof CompItem)) return "The edit was closed or deleted.";
  app.beginUndoGroup("VAES Auto Edit motion blur");
  try {
    o = app.project.items.addComp(c.name, c.width, c.height, 1, c.duration, c.frameRate); o.parentFolder = c.parentFolder;
    c.name = c.name + " (clips)"; l = o.layers.add(c); l.name = "CLIPS (double-click to change them)"; l.label = 8; l.comment = "VAES blur";
    for (n = 1; n <= c.markerProperty.numKeys; n++) o.markerProperty.setValueAtTime(c.markerProperty.keyTime(n), new MarkerValue(""));
    o.openInViewer(); l.selected = true; o.time = 0;
    try { l.applyPreset(new File(file)); good = l.property("ADBE Effect Parade").numProperties > 0; } catch (x) {}
    l.selected = false; app.endUndoGroup();
    return "ok|" + o.id + "|" + (good ? "" : "0");
  } catch (e) { app.endUndoGroup(); return "I couldn't add the motion blur: " + e.toString(); }
}
function vaesAeEnd(compId) {
  var c = vaesAeFind(compId);
  if (c instanceof CompItem) { c.openInViewer(); c.time = 0; }
  return "ok|";
}
function vaesAeRemove(folderId) {
  var f = vaesAeFind(folderId);
  if (!(f instanceof FolderItem)) return "That edit is already gone.";
  app.beginUndoGroup("Remove VAES edit"); f.remove(); app.endUndoGroup(); return "ok|";
}
