// VAES Auto Edit, After Effects side. The panel decides everything; this builds it in a new comp and never touches yours.
function vaesAeQ(s) { return encodeURIComponent(String(s)); }

// What is in the open comp: clips, song and beat marks. One line each, values percent-encoded.
function vaesAeComp() {
  var c = app.project ? app.project.activeItem : null, out = [], clips = [], song = null, i, j, l, s, m;
  if (!(c instanceof CompItem)) return "no|Open the comp with your clips, song and beat marks first.";
  out.push(["comp", c.width, c.height, c.frameRate, vaesAeQ(c.name)].join("|"));
  for (i = 1; i <= c.numLayers; i++) {
    l = c.layer(i); s = l.source;
    if (!l.enabled && !l.hasAudio) continue;
    if (!(s instanceof FootageItem) || !s.file) continue;
    if (l.enabled && s.hasVideo && !l.adjustmentLayer && l.stretch > 0 && !l.timeRemapEnabled) {
      var r = 100 / l.stretch, from = s.mainSource.isStill ? 0 : Math.max(0, (l.inPoint - l.startTime) * r);
      clips.push({ at: l.inPoint, t: ["clip", vaesAeQ(s.file.fsName), from, s.mainSource.isStill ? 0 : Math.min(s.duration, (l.outPoint - l.startTime) * r), vaesAeQ(s.name)].join("|") });
    } else if (!s.hasVideo && s.hasAudio && l.audioEnabled && !song) song = l;
  }
  clips.sort(function (a, b) { return a.at - b.at; });
  for (i = 0; i < clips.length; i++) out.push(clips[i].t);
  if (song) out.push(["song", vaesAeQ(song.source.file.fsName), song.startTime, song.inPoint, Math.min(song.outPoint, c.duration), vaesAeQ(song.source.name)].join("|"));
  var spots = [c.markerProperty];
  for (i = 1; i <= c.numLayers; i++) if (c.layer(i).hasAudio) spots.push(c.layer(i).property("ADBE Marker"));
  for (i = 0; i < spots.length; i++) { m = spots[i]; for (j = 1; m && j <= m.numKeys; j++) out.push("mark|" + m.keyTime(j)); }
  return out.join("\n");
}
function vaesAeHave() { var o = []; for (var i = 0; i < app.effects.length; i++) o.push(app.effects[i].matchName); return o.join("\n"); }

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
function vaesAeImport(path, bin) {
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
      var src = vaesAeImport(s.file, bin), still = src.mainSource.isStill, len = T(s.b) - T(s.a), room = Math.max(len * 2.5, len + 0.5), c = P.items.addComp(s.name, p.w, p.h, 1, room, p.fps), t = -s.from, span = still ? 0 : (s.to || src.duration) - s.start;
      c.parentFolder = pre;
      do { // repeat the clip if the beat is longer than it
        l = c.layers.add(src); var k = Math.max(p.w / src.width, p.h / src.height) * 100;
        vaesAeTr(l, "Scale").setValue([k, k, 100]); if (l.hasAudio) l.audioEnabled = false;
        if (still || span < 0.1) { l.inPoint = 0; l.outPoint = room; break; }
        l.startTime = t;
        if (t + s.from > 0.001) l.inPoint = t + s.start;
        l.outPoint = Math.min(room, t + (s.to || src.duration));
        t += span;
      } while (t + s.start < room - 0.001);
      l = main.layers.add(c); l.name = s.name; l.startTime = T(s.a); l.inPoint = T(s.a); l.outPoint = T(s.b); l.label = s.intro ? 9 : s.loop ? 14 : 8; l.motionBlur = true; l.comment = "VAES beat " + i;
      if (l.hasAudio) l.audioEnabled = false;
      if (s.fade) vaesAeFade(l, T(s.a), T(s.b), s.fade);
      if (s.intro) { // the movement is a preset, this is only the fade from black
        if (!s.seam) vaesAeTr(l, "Opacity").setValuesAtTimes([T(s.a), T(s.a) + Math.min(0.6, len / 2)], [0, 100]);
      }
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
  if (kind === "slice") ks = [[a, 0, 0, 16.7, 27.9, 33.5], [m, 100, 2.4, 100, -13, 79.2], [b, 0, -33.4, 55.5, 0, 16.7]];
  var i, k; for (i = 0; i < ks.length; i++) o.setValueAtTime(ks[i][0], ks[i][1]);
  for (i = 0; i < ks.length; i++) { k = ks[i]; o.setInterpolationTypeAtKey(i + 1, KeyframeInterpolationType.BEZIER); o.setTemporalEaseAtKey(i + 1, [new KeyframeEase(k[2] / d, k[3])], [new KeyframeEase(k[4] / d, k[5])]); }
}
// An adjustment layer over the clips from a to b (peaking at m for a slice), with presets whose first keyframe sits at `from`.
function vaesAeOver(compId, name, a, b, m, from, files) {
  var c = vaesAeFind(compId), i, n, x, e, ax, q, w, bad = [], fx, l;
  if (!(c instanceof CompItem)) return "The edit was closed or deleted.";
  app.beginUndoGroup("VAES Auto Edit " + name);
  try {
    var T = function (t) { return Math.round(t * c.frameRate) / c.frameRate; };
    l = c.layers.addSolid([1, 1, 1], name, c.width, c.height, 1, c.duration); l.source.parentFolder = c.parentFolder; l.adjustmentLayer = true; l.name = name; l.label = name === "SHAKE" ? 1 : name === "TIME SLICE" ? 10 : 13; l.comment = "VAES over";
    l.startTime = 0; fx = l.property("ADBE Effect Parade"); if (app.project.activeItem !== c) c.openInViewer();
    for (i = 0; i < files.length; i++) {
      for (n = 1; n <= c.numLayers; n++) c.layer(n).selected = false;
      l.selected = true; c.time = files[i][1]; n = fx.numProperties;
      try { l.applyPreset(new File(files[i][0])); } catch (x1) { bad.push(i); continue; }
      fx = l.property("ADBE Effect Parade"); if (fx.numProperties <= n) { bad.push(i); continue; }
      for (n = n + 1; n <= fx.numProperties; n++) { e = fx.property(n); if (e.matchName === "S_Shake") for (ax = ["Wrap X", "Wrap Y"], q = 0; q < 2; q++) try { w = e.property(ax[q]); if (w && !w.numKeys && w.value === 1) w.setValue(3); } catch (x2) {} }
    }
    if (bad.length === files.length) { l.source.remove(); app.endUndoGroup(); return "ok|" + bad.join(","); }
    // The keyframes were put down from 0, so sliding the layer puts them where they belong, even before the comp starts.
    l.startTime = T(from); l.inPoint = Math.max(0, T(a)); l.outPoint = Math.min(c.duration, T(b));
    if (m > 0) vaesAeFade(l, T(a), T(b), "slice", T(m));
    l.selected = false; app.endUndoGroup(); return "ok|" + bad.join(",");
  } catch (err) { app.endUndoGroup(); return "I couldn't add the " + name.toLowerCase() + ": " + err.toString(); }
}

function vaesAeEach(g, fn) { for (var i = 1; i <= g.numProperties; i++) { var p = g.property(i); if (p.propertyType === PropertyType.PROPERTY) fn(p); else vaesAeEach(p, fn); } }

// Put presets ([path, seconds into the beat where its keyframes start]) on one beat (or, with beat -1, on a colour layer over everything). `tile` adds mirrored edges that wide, after the first `tileAt` effects.
function vaesAeFx(compId, beat, files, tile, label, tileAt) {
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
      for (n = n + 1; n <= fx.numProperties; n++) {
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
