// VAES captions: find the clip to listen to, then add each caption in "The Classic" style.
var VAES_CAP = "[VAES caption]";

// The audio file behind a layer, looking inside precomps. Times are in the outer comp; rate is comp seconds per source second.
function vaesSound(l, start, rate, from, to, depth) {
  if (l.timeRemapEnabled || l.stretch <= 0) return { bad: "That clip is speed ramped or reversed, so the words wouldn't line up. Caption it before ramping it." };
  var s = l.source, r = rate * l.stretch / 100, at = start + l.startTime * rate, i, hit, bad = null;
  from = Math.max(from, start + l.inPoint * rate); to = Math.min(to, start + l.outPoint * rate);
  if (to - from < 0.1 || !s) return null;
  if (s instanceof FootageItem) return s.file && s.hasAudio ? { start: at, rate: r, from: from, to: to, file: s.file.fsName } : null;
  if (s instanceof CompItem && depth < 4) for (i = 1; i <= s.numLayers; i++) {
    if (!s.layer(i).hasAudio || !s.layer(i).audioEnabled) continue;
    hit = vaesSound(s.layer(i), at, r, from, to, depth + 1);
    if (hit && !hit.bad) return hit;
    bad = bad || hit;
  }
  return bad;
}
// What is clicked in the timeline: "ok|name", or "no|what to do".
function vaesCaptionPick() {
  var c = app.project ? app.project.activeItem : null;
  if (!(c instanceof CompItem) || !c.selectedLayers.length) return "no|Click a clip in your timeline";
  if (c.selectedLayers.length > 1) return "no|Click just one clip";
  var l = c.selectedLayers[0];
  return l.hasAudio ? "ok|" + l.name : "no|That layer has no sound";
}
function vaesCaptionSource() {
  var pick = vaesCaptionPick();
  if (pick.indexOf("ok|") !== 0) return pick.slice(3) + ", then press Caption.";
  var c = app.project.activeItem, l = c.selectedLayers[0], f = vaesSound(l, 0, 1, 0, c.duration, 0);
  if (!f) return "I can't find any sound in that clip.";
  if (f.bad) return f.bad;
  return ["ok", c.id, f.start, f.rate, f.from, f.to, f.file, l.index, l.id || 0, l.name].join("|");
}
// The clip again after listening, even if layers were added or moved meanwhile.
function vaesFindClip(c, d) {
  for (var i = 1; i <= c.numLayers; i++) if (d.layerId ? c.layer(i).id === d.layerId : i === d.index && c.layer(i).name === d.name) return c.layer(i);
  return null;
}

// ---- The Classic: text preset, pre-compose, text 2, pre-compose, text 3 ----
function vaesAnimators(l) { return l.property("ADBE Text Properties").property("ADBE Text Animators"); }
// Move a property's keyframes so they run from one time to another, keeping their values and easing.
function vaesRetime(p, from, to) {
  var n = p.numKeys, k = [], i;
  if (n < 2) return;
  var t0 = p.keyTime(1), span = p.keyTime(n) - t0, rate = (to - from) / span, spatial = p.isSpatial;
  for (i = 1; i <= n; i++) {
    k.push({ t: from + (p.keyTime(i) - t0) * rate, v: p.keyValue(i), a: p.keyInTemporalEase(i), b: p.keyOutTemporalEase(i),
      x: p.keyInInterpolationType(i), y: p.keyOutInterpolationType(i), s: spatial ? [p.keyInSpatialTangent(i), p.keyOutSpatialTangent(i)] : null });
  }
  while (p.numKeys) p.removeKey(1);
  for (i = 0; i < n; i++) p.setValueAtTime(k[i].t, k[i].v);
  function paced(list) { var out = []; for (var j = 0; j < list.length; j++) out.push(new KeyframeEase(list[j].speed / rate, Math.max(0.1, Math.min(100, list[j].influence)))); return out; }
  for (i = 0; i < n; i++) try {
    if (k[i].s) p.setSpatialTangentsAtKey(i + 1, k[i].s[0], k[i].s[1]);
    p.setTemporalEaseAtKey(i + 1, paced(k[i].a), paced(k[i].b));
    p.setInterpolationTypeAtKey(i + 1, k[i].x, k[i].y);
  } catch (e) {}
}
function vaesPreset(c, l, file, at) {
  for (var i = 1; i <= c.numLayers; i++) c.layer(i).selected = false;
  l.selected = true; c.time = at; // presets land on the selected layer, at the playhead
  l.applyPreset(file);
}
// The same animators the text preset holds, for when After Effects doesn't rebuild them from the file.
function vaesClassicByHand(l, a) {
  var all = vaesAnimators(l), i, s;
  while (all.numProperties) all.property(1).remove();
  for (i = 1; i <= 2; i++) {
    all.addProperty("ADBE Text Animator");
    s = vaesAnimators(l).property(i).property("ADBE Text Selectors").addProperty("ADBE Text Selector");
    var adv = s.property("ADBE Text Range Advanced");
    adv.property("ADBE Text Range Type2").setValue(i === 1 ? 3 : 1);
    if (i === 2) adv.property("ADBE Text Range Shape").setValue(3);
    var p = s.property(i === 1 ? "ADBE Text Percent Start" : "ADBE Text Percent Offset");
    p.setValueAtTime(a, i === 1 ? 0 : -100); p.setValueAtTime(a + (i === 1 ? 19 / 30 : 61 / 30), 100);
  }
  vaesAnimators(l).addProperty("ADBE Text Animator");
  var t = vaesAnimators(l).property(3).property("ADBE Text Animator Properties").addProperty("ADBE Text Tracking Amount");
  t.setValueAtTime(a, 0); t.setValueAtTime(a + 3.7, 10);
}
// Intro keys stay at the start, outro keys slide to the end, tracking covers the whole caption.
function vaesClassicTiming(l, a, b) {
  var d = b - a, found = 0, all = vaesAnimators(l);
  for (var i = 1; i <= all.numProperties; i++) {
    var sels = all.property(i).property("ADBE Text Selectors"), hit = 0;
    for (var j = 1; j <= sels.numProperties; j++) {
      var st = sels.property(j).property("ADBE Text Percent Start"), off = sels.property(j).property("ADBE Text Percent Offset");
      if (st && st.numKeys > 1) { vaesRetime(st, a, a + Math.min(st.keyTime(st.numKeys) - st.keyTime(1), d * 0.25)); hit++; }
      if (off && off.numKeys > 1) { vaesRetime(off, b - Math.min(off.keyTime(off.numKeys) - off.keyTime(1), d * 0.5), b); hit++; }
    }
    var props = all.property(i).property("ADBE Text Animator Properties");
    if (hit) { // the preset saved no property for these to animate, so give them opacity
      found += hit;
      (props.canAddProperty("ADBE Text Opacity") ? props.addProperty("ADBE Text Opacity") : props.property("ADBE Text Opacity")).setValue(0);
    } else {
      var tr = props.property("ADBE Text Tracking Amount");
      if (tr && tr.numKeys > 1) vaesRetime(tr, a, b);
    }
  }
  return found;
}
function vaesCompose(c, l, name, a, b, folder) {
  var inner = c.layers.precompose([l.index], name, true);
  inner.parentFolder = folder;
  for (var i = 1; i <= c.numLayers; i++) if (c.layer(i).source === inner) { l = c.layer(i); break; }
  l.inPoint = a; l.outPoint = b;
  return l;
}
function vaesMissingPlugins() {
  var s = true, b = true;
  for (var i = 0; i < app.effects.length; i++) { if (app.effects[i].matchName === "S_Shake") s = false; if (app.effects[i].matchName === "BCC6LensBlur") b = false; }
  return s && b ? "Sapphire and BCC" : s ? "Sapphire" : b ? "BCC" : "";
}
function vaesClassic(c, clip, q, n, files, folder, plain) {
  var a = q.start, b = q.end, l = c.layers.addText(q.text), i;
  var p = l.property("ADBE Text Properties").property("ADBE Text Document"), t = p.value;
  t.resetCharStyle(); // keeps the font picked in the Character panel
  t.fontSize = Math.round(Math.min(c.width, c.height) * 0.07);
  t.applyFill = true; t.fillColor = [1, 1, 1]; t.applyStroke = false;
  t.justification = ParagraphJustification.CENTER_JUSTIFY;
  p.setValue(t);
  l.startTime = a; l.inPoint = a; l.outPoint = b; l.name = q.text.slice(0, 40);
  l.moveBefore(clip);
  var g = l.property("ADBE Transform Group");
  g.property("ADBE Position").setValue([c.width / 2, c.height * 0.78]);
  var fit = Math.min(1, c.width * 0.84 / Math.max(1, l.sourceRectAtTime(a, false).width)) * 100;
  if (fit < 100) g.property("ADBE Scale").setValue([fit, fit]);
  // 1. text
  try { vaesPreset(c, l, files[0], a); } catch (e) {}
  if (vaesClassicTiming(l, a, b) < 2) { vaesClassicByHand(l, a); vaesClassicTiming(l, a, b); }
  // 2. pre-compose, then text 2 at the start
  l = vaesCompose(c, l, "VAES Classic " + n + "a", a, b, folder);
  vaesPreset(c, l, files[1], a);
  g = l.property("ADBE Transform Group");
  var pos = g.property("ADBE Position"), sc = g.property("ADBE Scale"), m = pos.numKeys, len = Math.min(1, (b - a) * 0.8);
  if (m) { // saved for a 1080 x 1080 comp: shift it so it settles in the middle of this one
    var rest = pos.keyValue(m), dx = c.width / 2 - rest[0], dy = c.height / 2 - rest[1];
    for (i = 1; i <= m; i++) { var v = pos.keyValue(i); pos.setValueAtKey(i, [v[0] + dx, v[1] + dy]); }
  }
  if (len < 1) { vaesRetime(pos, a, a + len); vaesRetime(sc, a, a + len); }
  // 3. pre-compose again, then text 3
  l = vaesCompose(c, l, "VAES Classic " + n + "b", a, b, folder);
  if (!plain) vaesPreset(c, l, files[2], a);
  l.name = "Caption " + n + ": " + q.text.slice(0, 30);
  l.comment = VAES_CAP;
}
function vaesAddCaptions(d) {
  var c = app.project.itemByID(d.comp), made = 0, i, clip, files = [];
  if (!(c instanceof CompItem)) return "That comp isn't open any more.";
  clip = vaesFindClip(c, d);
  if (!clip) return "That clip was deleted or renamed while I was listening. Click it and try again.";
  for (i = 1; i <= 3; i++) { files.push(new File(d.root + "/presets/classic-text-" + i + ".ffx")); if (!files[i - 1].exists) return "The Classic's preset " + i + " is missing. Reinstall VAES."; }
  var missing = vaesMissingPlugins(), now = c.time;
  app.beginUndoGroup("VAES The Classic");
  try {
    var folder = app.project.items.addFolder("VAES The Classic");
    for (i = 0; i < d.captions.length; i++) {
      var q = d.captions[i];
      q.start = Math.max(0, q.start); q.end = Math.min(c.duration, q.end);
      if (q.end - q.start >= 0.1) vaesClassic(c, clip, q, ++made, files, folder, !!missing);
    }
    c.time = now;
    for (i = 1; i <= c.numLayers; i++) c.layer(i).selected = false;
    clip.selected = true;
    app.endUndoGroup();
    return "ok:" + made + "|" + missing;
  } catch (err) {
    app.endUndoGroup();
    return "Couldn't finish caption " + made + ": " + err.toString() + (err.line ? " (line " + err.line + ")" : "") + ". Press Ctrl+Z to undo.";
  }
}
// Delete a caption's comps too, unless something else uses them.
function vaesDrop(item) {
  if (!(item instanceof CompItem) || item.name.indexOf("VAES Classic ") !== 0 || item.usedIn.length) return;
  var inside = [], home = item.parentFolder, i;
  for (i = 1; i <= item.numLayers; i++) if (item.layer(i).source) inside.push(item.layer(i).source);
  item.remove();
  for (i = 0; i < inside.length; i++) vaesDrop(inside[i]);
  try { if (home.name === "VAES The Classic" && !home.numItems) home.remove(); } catch (e) {}
}
function vaesRemoveCaptions() {
  var c = app.project ? app.project.activeItem : null, n = 0;
  if (!(c instanceof CompItem)) return "Click your comp's timeline first.";
  app.beginUndoGroup("VAES remove captions");
  for (var i = c.numLayers; i >= 1; i--) if (String(c.layer(i).comment).indexOf(VAES_CAP) >= 0) {
    var s = c.layer(i).source; c.layer(i).locked = false; c.layer(i).remove(); vaesDrop(s); n++;
  }
  app.endUndoGroup();
  return n ? "ok:Removed " + n + (n === 1 ? " caption." : " captions.") : "There are no VAES captions in this comp.";
}
