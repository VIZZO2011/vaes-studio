// VAES Auto Edit helpers.
function vaesSelectedClips() {
  var out = [], sel = app.project ? app.project.selection : [];
  for (var i = 0; i < sel.length; i++) {
    var it = sel[i];
    if (it instanceof FootageItem && it.hasVideo && !(it.mainSource instanceof SolidSource)) out.push(it);
  }
  return out;
}
function vaesCopyStyle(src, folder) {
  try {
    var dir = new Folder(folder);
    if (!dir.exists && !dir.create()) return "Couldn't create the styles folder.";
    var name = decodeURI(new File(src).name).replace(/\.aep$/i, ""), dst = new File(folder + "/" + name + ".aep");
    for (var n = 2; dst.exists; n++) dst = new File(folder + "/" + name + " " + n + ".aep");
    return new File(src).copy(dst.fsName) ? "ok:" + decodeURI(dst.name) : "Couldn't copy the template.";
  } catch (e) { return e.toString(); }
}

// Import a project as a style and swap the selected clips into it.
function vaesEach(folder, out) {
  for (var i = 1; i <= folder.numItems; i++) {
    var it = folder.item(i);
    if (it instanceof FolderItem) vaesEach(it, out); else if (it instanceof CompItem) out.push(it);
  }
  return out;
}
// Put a clip into a comp so it fills the frame, repeating it if it is too short.
function vaesFill(comp, clip, from, span) {
  var still = clip.mainSource && clip.mainSource.isStill, t = from;
  do {
    var l = comp.layers.add(clip);
    var k = Math.max(comp.width / clip.width, comp.height / clip.height) * 100;
    l.property("ADBE Transform Group").property("ADBE Scale").setValue([k, k]);
    if (still) { l.inPoint = from; l.outPoint = from + span; break; }
    l.startTime = t; t += clip.duration;
  } while (clip.duration > 0 && t < from + span && t < comp.duration);
}
function vaesMissing(comps) {
  var have = {}, miss = [], i, j, k;
  for (i = 0; i < app.effects.length; i++) have[app.effects[i].matchName] = 1;
  for (i = 0; i < comps.length; i++) for (j = 1; j <= comps[i].numLayers; j++) {
    var fx = comps[i].layer(j).property("ADBE Effect Parade");
    for (k = 1; fx && k <= fx.numProperties; k++) {
      var e = fx.property(k);
      if (!have[e.matchName] && e.matchName.indexOf("ADBE ") !== 0) { have[e.matchName] = 1; miss.push(e.name); }
    }
  }
  return miss;
}
// What is in the open comp: "clips|beat markers".
function vaesInfo() {
  var c = app.project.activeItem;
  if (!(c instanceof CompItem)) return "0|0";
  return vaesClips(c).length + "|" + c.markerProperty.numKeys;
}
function vaesIsClip(l) {
  var s = l.source;
  return s instanceof FootageItem && s.hasVideo && !(s.mainSource instanceof SolidSource) && !l.adjustmentLayer;
}
function vaesClips(c) {
  var out = [];
  for (var i = 1; i <= c.numLayers; i++) if (c.layer(i).enabled && vaesIsClip(c.layer(i))) out.push(c.layer(i));
  out.sort(function (a, b) { return a.inPoint - b.inPoint || b.index - a.index; });
  return out;
}
function vaesFx(l) { var f = l.property("ADBE Effect Parade"); return f ? f.numProperties : 0; }
// Every clip spot in the template, with the adjustment and precomp effects that sit over it.
function vaesLooks(comp, offset, from, to, over, out) {
  var i, l, a, b, adj = [];
  for (i = comp.numLayers; i >= 1; i--) { l = comp.layer(i); if (l.enabled && l.adjustmentLayer && vaesFx(l)) adj.push(l); }
  for (i = 1; i <= comp.numLayers; i++) {
    l = comp.layer(i);
    if (!l.enabled || !l.source || l.adjustmentLayer) continue;
    a = Math.max(from, offset + l.inPoint); b = Math.min(to, offset + l.outPoint);
    if (b - a < 0.1) continue;
    var mine = over.slice(0);
    for (var j = 0; j < adj.length; j++) if (offset + adj[j].inPoint < b && offset + adj[j].outPoint > a) mine.push(adj[j]);
    if (l.source instanceof CompItem) { if (vaesFx(l)) mine.push(l); vaesLooks(l.source, offset + l.startTime, a, b, mine, out); }
    else if (vaesIsClip(l) && !l.source.mainSource.isStill) out.push({ layer: l, at: a, over: mine, n: vaesFx(l) + mine.length });
  }
  return out;
}
// Copy a template layer into the edit and keep only its effects.
function vaesStamp(src, comp, wrap, a, b, offset, adjust) {
  src.copyToComp(comp);
  var l = comp.layer(1);
  l.locked = false; l.parent = null;
  l.replaceSource(wrap, false);
  if (l.canSetTimeRemapEnabled) l.timeRemapEnabled = false;
  l.stretch = 100;
  var t = l.property("ADBE Transform Group");
  var reset = { "ADBE Anchor Point": [comp.width / 2, comp.height / 2], "ADBE Position": [comp.width / 2, comp.height / 2], "ADBE Scale": [100, 100], "ADBE Rotate Z": 0, "ADBE Opacity": 100 };
  for (var name in reset) {
    try { var p = t.property(name); while (p.numKeys) p.removeKey(1); p.expression = ""; p.setValue(reset[name]); } catch (e) {}
  }
  l.startTime = a - offset; l.inPoint = a; l.outPoint = b;
  l.adjustmentLayer = adjust;
  return l;
}
function vaesGenerate(path, intro, loop) {
  var comp = app.project.activeItem, folder = null, i, j;
  if (!(comp instanceof CompItem)) return "Open the comp that has your clips.";
  var clips = vaesClips(comp), keys = comp.markerProperty.numKeys;
  if (!clips.length) return "Add your video clips to the comp first.";
  if (!keys) return "Add beat markers to the comp first: deselect all layers and press * on the numpad.";
  var end = comp.workAreaStart + comp.workAreaDuration, marks = [0];
  for (i = 1; i <= keys; i++) { var k = comp.markerProperty.keyTime(i); if (k > 0.05 && k < end - 0.05) marks.push(k); }
  marks.push(end);
  app.beginUndoGroup("VAES Auto Edit");
  try {
    folder = app.project.importFile(new ImportOptions(new File(path)));
    var comps = vaesEach(folder, []), main = null;
    for (i = 0; i < comps.length; i++) if (comps[i].name.toUpperCase() === "STYLE") main = comps[i];
    if (!main) for (i = 0; i < comps.length; i++) if (!comps[i].usedIn.length && (!main || comps[i].numLayers > main.numLayers)) main = comps[i];
    var all = main ? vaesLooks(main, 0, 0, main.duration, [], []) : [], looks = [];
    all.sort(function (x, y) { return x.at - y.at || y.n - x.n; });
    for (i = 0; i < all.length; i++) if (all[i].n && (!looks.length || all[i].at - looks[looks.length - 1].at > 0.1)) looks.push(all[i]);
    if (!looks.length) { folder.remove(); app.endUndoGroup(); return "I couldn't find any clip effects in that project."; }
    var missing = vaesMissing(comps), middle = looks.slice(intro ? 1 : 0, loop ? looks.length - 1 : looks.length);
    if (!middle.length) middle = looks;
    var segs = marks.length - 1, n = 0;
    for (i = 0; i < segs; i++) {
      var a = marks[i], b = marks[i + 1];
      var isIntro = intro && i === 0, isLoop = loop && i === segs - 1 && segs > 1;
      var label = isIntro ? "INTRO" : isLoop ? "LOOP" : "CLIP " + (++n);
      var look = isIntro ? looks[0] : isLoop ? looks[looks.length - 1] : middle[(n - 1) % middle.length];
      var user = clips[isLoop ? 0 : i % clips.length]; // the loop returns to the first clip
      var offset = Math.max(0, look.layer.inPoint - look.layer.startTime), trim = user.inPoint - user.startTime;
      var wrap = app.project.items.addComp("VAES " + label, comp.width, comp.height, 1, offset + (b - a), comp.frameRate);
      vaesFill(wrap, user.source, offset - trim, b - a + trim);
      vaesStamp(look.layer, comp, wrap, a, b, offset, false).name = label;
      for (j = look.over.length - 1; j >= 0; j--) {
        var o = look.over[j];
        vaesStamp(o, comp, wrap, a, b, Math.max(0, o.inPoint - o.startTime), true).name = label + " fx";
      }
    }
    for (i = 0; i < clips.length; i++) { clips[i].enabled = false; if (clips[i].hasAudio) clips[i].audioEnabled = false; }
    var removed = true;
    while (removed) { // clear out the template; only what the new layers use stays
      removed = false;
      for (i = folder.numItems; i >= 1; i--) {
        var it = folder.item(i);
        if (it instanceof FolderItem ? !it.numItems : !it.usedIn.length) { it.remove(); removed = true; }
      }
    }
    if (!folder.numItems) folder.remove(); else folder.name = "VAES style bits";
    app.endUndoGroup();
    return "ok:Built " + segs + " parts." + (missing.length ? " Missing plugins: " + missing.join(", ") : "");
  } catch (e) {
    app.endUndoGroup();
    return "Couldn't build the edit: " + e.toString() + " (press Ctrl+Z)";
  }
}

// Built-in VAES styles: only After Effects' own effects, applied straight to copies of your clips.
function vaesKeys(p, t, from, to, len) { // quick start, soft landing
  var mid = from instanceof Array ? [from[0] + (to[0] - from[0]) * 0.8, from[1] + (to[1] - from[1]) * 0.8] : from + (to - from) * 0.8;
  p.setValueAtTime(t, from); p.setValueAtTime(t + len * 0.4, mid); p.setValueAtTime(t + len, to);
}
function vaesAdd(layer, match, values) {
  var e = layer.property("ADBE Effect Parade").addProperty(match);
  for (var i = 0; i < values.length; i++) e.property(values[i][0]).setValue(values[i][1]);
  return e;
}
function vaesBuiltIn(style, intro, loop, shake, flash, colour) {
  var comp = app.project.activeItem, i;
  if (!(comp instanceof CompItem)) return "Open the comp that has your clips.";
  for (i = 1; i <= comp.numLayers; i++) if (comp.layer(i).comment === "VAES source") { vaesRemove(); break; } // make it again
  var clips = vaesClips(comp), keys = comp.markerProperty.numKeys;
  if (!clips.length) return "Add your video clips to the comp first.";
  if (!keys) return "Add beat markers first: deselect all layers and press * on the numpad.";
  var end = comp.workAreaStart + comp.workAreaDuration, marks = [0];
  for (i = 1; i <= keys; i++) { var k = comp.markerProperty.keyTime(i); if (k > 0.05 && k < end - 0.05) marks.push(k); }
  marks.push(end);
  app.beginUndoGroup("VAES Auto Edit");
  try {
    var segs = marks.length - 1, n = 0, w = comp.width, h = comp.height;
    for (i = 0; i < segs; i++) {
      var a = marks[i], b = marks[i + 1], first = intro && i === 0, last = loop && i === segs - 1 && segs > 1;
      var src = clips[last ? 0 : i % clips.length], l = src.duplicate();
      l.moveToBeginning(); l.enabled = true; if (l.hasAudio) l.audioEnabled = false;
      l.startTime = a - (src.inPoint - src.startTime); l.inPoint = a; l.outPoint = b;
      l.name = first ? "INTRO" : last ? "LOOP" : "CLIP " + (++n); l.comment = "VAES edit"; l.motionBlur = true;
      var t = l.property("ADBE Transform Group"), s = t.property("ADBE Scale"), pos = t.property("ADBE Position");
      var fill = Math.max(w / l.source.width, h / l.source.height) * 100, len = Math.min(first ? 0.9 : 0.35, b - a), side = i % 2 ? -1 : 1;
      pos.setValue([w / 2, h / 2]); s.setValue([fill, fill]);
      vaesAdd(l, "ADBE Tile", [[4, 300], [5, 300], [6, 1]]); // mirrored edges hide gaps
      if (style === "zoom") vaesKeys(s, a, [fill * (first ? 1.6 : 1.3), fill * (first ? 1.6 : 1.3)], [fill, fill], len);
      if (style === "slide") {
        vaesKeys(pos, a, [w / 2 + side * w * 0.4, h / 2], [w / 2, h / 2], len);
        vaesKeys(vaesAdd(l, "ADBE Motion Blur", [[1, 90]]).property(2), a, 90, 0, len);
      }
      if (style === "smooth") {
        s.setValueAtTime(a, [fill, fill]); s.setValueAtTime(b, [fill * 1.12, fill * 1.12]);
        vaesKeys(vaesAdd(l, "ADBE Gaussian Blur 2", [[3, 1]]).property(1), a, 40, 0, len);
      }
      if (shake) pos.expression = "var f = Math.max(0, 1 - (time - inPoint) / 0.35); value + (wiggle(14, " + Math.round(w * 0.03) + ") - value) * f";
      if (flash && !first) vaesKeys(vaesAdd(l, "ADBE Exposure2", []).property(3), a, 2, 0, Math.min(0.2, b - a));
      if (colour) { vaesAdd(l, "ADBE Brightness & Contrast 2", [[2, 18]]); vaesAdd(l, "ADBE Vibrance", [[2, 12]]); }
    }
    for (i = 0; i < clips.length; i++) { clips[i].comment = "VAES source"; clips[i].enabled = false; }
    comp.motionBlur = true;
    app.endUndoGroup();
    return "ok:Built " + segs + " parts.";
  } catch (e) {
    app.endUndoGroup();
    return "Couldn't build the edit: " + e.toString() + " (press Ctrl+Z)";
  }
}
function vaesRemove() {
  var comp = app.project.activeItem, gone = 0;
  if (!(comp instanceof CompItem)) return "Open the comp with the edit.";
  app.beginUndoGroup("VAES remove edit");
  for (var i = comp.numLayers; i >= 1; i--) {
    var l = comp.layer(i);
    if (l.comment === "VAES edit") { l.remove(); gone++; }
    else if (l.comment === "VAES source") { l.enabled = true; l.comment = ""; if (l.hasAudio) l.audioEnabled = true; }
  }
  app.endUndoGroup();
  return "ok:" + (gone ? "Removed the edit. Your clips are back." : "No built-in style edit found in this comp.");
}
