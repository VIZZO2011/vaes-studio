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

// ---- The Classic ----
// Built one small step per call, with the preview paused, so After Effects is never doing two things at once.
// The text animation is made here with the values from the "text" preset: loading a home-made text preset from a script is fragile.
function vaesCapTag(n) { return VAES_CAP + " " + $.global.vaesJob.id + "-" + n; }
function vaesCapComp() {
  var c = app.project.itemByID($.global.vaesJob.comp);
  if (!(c instanceof CompItem)) throw new Error("that comp isn't open any more");
  return c;
}
function vaesCapLayer(c, n) {
  for (var i = 1; i <= c.numLayers; i++) if (c.layer(i).comment === vaesCapTag(n)) return c.layer(i);
  throw new Error("the caption layer went missing");
}
function vaesPause(on) { try { app.disableRendering = on; } catch (e) {} }
// Every step: same guard, one undo entry, "ok" or the reason it failed.
function vaesStep(name, fn) {
  app.beginUndoGroup("VAES " + name);
  try { var r = fn(); app.endUndoGroup(); return "ok|" + (r || ""); }
  catch (e) { app.endUndoGroup(); return e.toString().replace(/^Error: /, "") + (e.line ? " (line " + e.line + ")" : ""); }
}
// Which plugins a look needs but After Effects doesn't have, by name; "" when all are there.
function vaesMissingPlugins(needs) {
  var have = {}, out = [], i;
  if (!$.global.vaesEffectNames) { var all = app.effects, many = all.length, names = []; for (i = 0; i < many; i++) names.push(all[i].matchName); all = null; $.global.vaesEffectNames = names.join("\n"); } // once: this list is rebuilt every time it is read
  var known = $.global.vaesEffectNames.split("\n"); for (i = 0; i < known.length; i++) have[known[i]] = 1;
  for (i = 0; i < needs.length; i++) if (!have[needs[i][0]]) out.push(needs[i][1]);
  return out.join(" and ");
}
function vaesCapBegin(d) {
  return vaesStep("captions", function () {
    var c = app.project.itemByID(d.comp);
    if (!(c instanceof CompItem)) throw new Error("that comp isn't open any more");
    if (!vaesFindClip(c, d)) throw new Error("that clip was deleted or renamed while I was listening");
    for (var i = 2; i <= 4; i++) if (!new File(d.root + "/presets/classic-text-" + i + ".ffx").exists) throw new Error("preset " + i + " is missing, so reinstall VAES");
    var folder = app.project.items.addFolder("VAES The Classic");
    $.global.vaesJob = { id: new Date().getTime(), comp: c.id, clip: d, root: d.root, folder: folder.id, now: c.time };
    vaesPause(true);
    return vaesMissingPlugins([["S_Shake", "Sapphire"], ["BCC6LensBlur", "BCC"]]) + "|" + vaesMissingPlugins([["PEDG2", "Deep Glow 2"], ["BCC3Drop Shadow", "BCC"]]) + "|" + c.width + "x" + c.height;
  });
}
// Dead centre: pin the middle of the letters themselves to the middle of the comp, shrinking long lines to fit.
function vaesCapCentre(c, l) {
  var r = l.sourceRectAtTime(l.inPoint, false), fit = Math.min(1, c.width * 0.84 / Math.max(1, r.width)) * 100, g = l.property("ADBE Transform Group");
  g.property("ADBE Anchor Point").setValue([r.left + r.width / 2, r.top + r.height / 2]);
  g.property("ADBE Position").setValue([c.width / 2, c.height / 2]);
  g.property("ADBE Scale").setValue([fit, fit]);
}
function vaesCapText(n, q) {
  return vaesStep("caption text", function () {
    var c = vaesCapComp(), clip = vaesFindClip(c, $.global.vaesJob.clip);
    if (!clip) throw new Error("that clip was deleted or renamed");
    var a = Math.max(0, q.start), b = Math.min(c.duration, q.end), l = c.layers.addText(q.text);
    l.comment = vaesCapTag(n);
    var p = l.property("ADBE Text Properties").property("ADBE Text Document"), t = p.value;
    t.resetCharStyle(); // keeps the font picked in the Character panel
    t.fontSize = Math.round(Math.min(c.width, c.height) * 0.07);
    t.applyFill = true; t.fillColor = q.colour; t.applyStroke = false;
    t.justification = ParagraphJustification.CENTER_JUSTIFY;
    p.setValue(t);
    l.startTime = a; l.inPoint = a; l.outPoint = b; l.name = q.text.slice(0, 40);
    l.moveBefore(clip);
    vaesCapCentre(c, l);
  });
}
// "text": words appear at the start, letters leave at the end, spacing opens across the whole caption.
function vaesCapAnimate(n) {
  return vaesStep("caption animation", function () {
    var l = vaesCapLayer(vaesCapComp(), n), a = l.inPoint, b = l.outPoint, d = b - a, i;
    function all() { return l.property("ADBE Text Properties").property("ADBE Text Animators"); }
    for (i = 1; i <= 3; i++) {
      all().addProperty("ADBE Text Animator");
      if (i === 3) {
        var tr = all().property(3).property("ADBE Text Animator Properties").addProperty("ADBE Text Tracking Amount");
        tr.setValueAtTime(a, 0); tr.setValueAtTime(b, 10);
        break;
      }
      all().property(i).property("ADBE Text Selectors").addProperty("ADBE Text Selector");
      all().property(i).property("ADBE Text Animator Properties").addProperty("ADBE Text Opacity").setValue(0);
      var s = all().property(i).property("ADBE Text Selectors").property(1), adv = s.property("ADBE Text Range Advanced");
      adv.property("ADBE Text Range Type2").setValue(i === 1 ? 3 : 1); // by word in, by letter out
      if (i === 2) adv.property("ADBE Text Range Shape").setValue(3);
      var p = s.property(i === 1 ? "ADBE Text Percent Start" : "ADBE Text Percent Offset");
      p.setValueAtTime(i === 1 ? a : b - Math.min(61 / 30, d * 0.5), i === 1 ? 0 : -100);
      p.setValueAtTime(i === 1 ? a + Math.min(19 / 30, d * 0.25) : b, 100);
    }
  });
}
function vaesCapCompose(n, which) {
  return vaesStep("caption compose", function () {
    var c = vaesCapComp(), l = vaesCapLayer(c, n), a = l.inPoint, b = l.outPoint, name = l.name, tag = l.comment;
    l.comment = "";
    var inner = c.layers.precompose([l.index], "VAES Classic " + n + which, true);
    inner.parentFolder = app.project.itemByID($.global.vaesJob.folder);
    for (var i = 1; i <= c.numLayers; i++) if (c.layer(i).source === inner) { l = c.layer(i); break; }
    l.comment = tag; l.inPoint = a; l.outPoint = b;
    l.name = (which === "b" ? "Caption " + n + ": " : "") + name.slice(0, 30);
  });
}
function vaesCapPreset(n, which) {
  return vaesStep("caption preset " + which, function () {
    var c = vaesCapComp(), l = vaesCapLayer(c, n), a = l.inPoint, b = l.outPoint, i;
    for (i = 1; i <= c.numLayers; i++) if (c.layer(i).selected) c.layer(i).selected = false;
    l.selected = true; c.time = a; // presets land on the selected layer, at the playhead
    l.applyPreset(new File($.global.vaesJob.root + "/presets/classic-text-" + which + ".ffx"));
    l.selected = false;
    if (which !== 2) return;
    var g = l.property("ADBE Transform Group"), pos = g.property("ADBE Position"), sc = g.property("ADBE Scale"), m = pos.numKeys, len = Math.min(1, (b - a) * 0.8);
    if (m) { // saved for a 1080 x 1080 comp: shift it so it settles in the middle of this one
      var rest = pos.keyValue(m), dx = c.width / 2 - rest[0], dy = c.height / 2 - rest[1];
      for (i = 1; i <= m; i++) { var v = pos.keyValue(i); pos.setValueAtKey(i, [v[0] + dx, v[1] + dy]); }
    }
    if (len < 1) { vaesRetime(pos, a, a + len); vaesRetime(sc, a, a + len); }
  });
}
function vaesCapEnd() {
  var r = vaesStep("captions done", function () {
    if (!$.global.vaesJob) return;
    var c = vaesCapComp(), clip = vaesFindClip(c, $.global.vaesJob.clip);
    c.time = $.global.vaesJob.now;
    if (clip) clip.selected = true; // ready to go again
  });
  vaesPause(false);
  return r;
}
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
// ---- changing captions that are already in the open comp ----
function vaesCapOpen() { var c = app.project ? app.project.activeItem : null; return c instanceof CompItem ? c : null; }
function vaesIsCap(l) { return String(l.comment).indexOf(VAES_CAP) === 0; }
// The text layer inside a caption's comps, and the comp it sits in.
function vaesCapInside(l, comp) {
  if (l.property("ADBE Text Properties")) return { comp: comp, layer: l };
  if (!(l.source instanceof CompItem)) return null;
  for (var i = 1; i <= l.source.numLayers; i++) { var hit = vaesCapInside(l.source.layer(i), l.source); if (hit) return hit; }
  return null;
}
function vaesCapDoc(t) { return t.layer.property("ADBE Text Properties").property("ADBE Text Document"); }
// Changes whenever the captions in the open comp do, so the panel knows to refresh its list.
function vaesCapSig() {
  var c = vaesCapOpen(), out = c ? c.id + "" : "";
  if (c) for (var i = 1; i <= c.numLayers; i++) if (vaesIsCap(c.layer(i))) out += "," + c.layer(i).id + c.layer(i).name;
  return encodeURIComponent(out);
}
function vaesCapList() {
  var c = vaesCapOpen(), out = [], i, t;
  if (c) for (i = 1; i <= c.numLayers; i++) if (vaesIsCap(c.layer(i)) && (t = vaesCapInside(c.layer(i), c))) out.push([c.layer(i).id, c.layer(i).inPoint, encodeURIComponent(vaesCapDoc(t).value.text)].join(","));
  return "ok|" + out.join(";");
}
function vaesCapById(c, id) { for (var i = 1; c && i <= c.numLayers; i++) if (c.layer(i).id === id && vaesIsCap(c.layer(i))) return c.layer(i); throw new Error("that caption isn't in the open comp any more"); }
function vaesCapFix(id, text) {
  return vaesStep("fix caption", function () {
    var l = vaesCapById(vaesCapOpen(), id), t = vaesCapInside(l, null), d = vaesCapDoc(t).value;
    d.text = text; vaesCapDoc(t).setValue(d);
    vaesCapCentre(t.comp, t.layer);
    t.layer.name = text.slice(0, 40);
    var head = /^Caption \d+: /.exec(l.name);
    l.name = (head ? head[0] : "") + text.slice(0, 30);
  });
}
function vaesCapCut(id) {
  return vaesStep("remove caption", function () {
    var l = vaesCapById(vaesCapOpen(), id), s = l.source;
    l.locked = false; l.remove(); vaesDrop(s);
  });
}
function vaesCapColour(rgb) {
  return vaesStep("caption colour", function () {
    var c = vaesCapOpen(), n = 0;
    for (var i = 1; c && i <= c.numLayers; i++) {
      var t = vaesIsCap(c.layer(i)) ? vaesCapInside(c.layer(i), c) : null;
      if (t) { var d = vaesCapDoc(t).value; d.applyFill = true; d.fillColor = rgb; vaesCapDoc(t).setValue(d); n++; }
    }
    return n;
  });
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
