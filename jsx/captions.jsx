// VAES captions: find the clip to listen to, then add one fading text layer per caption.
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
function vaesAddCaptions(d) {
  var c = app.project.itemByID(d.comp), made = 0, i, clip;
  if (!(c instanceof CompItem)) return "That comp isn't open any more.";
  clip = vaesFindClip(c, d);
  if (!clip) return "That clip was deleted or renamed while I was listening. Click it and try again.";
  app.beginUndoGroup("VAES captions");
  try {
    for (i = 0; i < d.captions.length; i++) {
      var q = d.captions[i], a = Math.max(0, q.start), b = Math.min(c.duration, q.end);
      if (b - a < 0.05) continue;
      var l = c.layers.addText(q.text);
      var p = l.property("ADBE Text Properties").property("ADBE Text Document"), t = p.value;
      t.resetCharStyle();
      t.fontSize = Math.round(Math.min(c.width, c.height) * 0.075);
      t.applyFill = true;
      t.fillColor = d.style === "yellow" ? [1, 0.84, 0.1] : [1, 1, 1];
      t.applyStroke = d.style === "outline" || d.style === "yellow";
      if (t.applyStroke) { t.strokeColor = [0, 0, 0]; t.strokeWidth = Math.round(t.fontSize * 0.14); t.strokeOverFill = false; }
      t.justification = ParagraphJustification.CENTER_JUSTIFY;
      p.setValue(t);
      l.name = "Caption " + (made + 1) + ": " + q.text.slice(0, 30);
      l.comment = VAES_CAP;
      l.moveBefore(clip); // sits right on top of the clip it belongs to
      l.startTime = a; l.inPoint = a; l.outPoint = b;
      var g = l.property("ADBE Transform Group");
      g.property("ADBE Position").setValue([c.width / 2, c.height * 0.78]);
      var wide = l.sourceRectAtTime(a, false).width, fit = Math.min(1, c.width * 0.88 / Math.max(1, wide)) * 100;
      if (fit < 100) g.property("ADBE Scale").setValue([fit, fit]); // long lines shrink to stay on screen
      if (d.style === "glow") {
        var e = l.property("ADBE Effect Parade").addProperty("ADBE Drop Shadow");
        e.property(1).setValue([1, 1, 1, 1]); e.property(2).setValue(200); e.property(4).setValue(0); e.property(5).setValue(Math.round(t.fontSize * 0.5));
      }
      var fade = Math.min(0.2, (b - a) / 3);
      g.property("ADBE Opacity").setValuesAtTimes([a, a + fade, b - fade, b], [0, 100, 100, 0]);
      made++;
    }
    app.endUndoGroup();
    return "ok:" + made;
  } catch (err) {
    app.endUndoGroup();
    return "Couldn't add the text: " + err.toString() + (err.line ? " (line " + err.line + ")" : "");
  }
}
function vaesRemoveCaptions() {
  var c = app.project ? app.project.activeItem : null, n = 0;
  if (!(c instanceof CompItem)) return "Click your comp's timeline first.";
  app.beginUndoGroup("VAES remove captions");
  for (var i = c.numLayers; i >= 1; i--) if (String(c.layer(i).comment).indexOf(VAES_CAP) >= 0) { c.layer(i).locked = false; c.layer(i).remove(); n++; }
  app.endUndoGroup();
  return n ? "ok:Removed " + n + (n === 1 ? " caption." : " captions.") : "There are no VAES captions in this comp.";
}
