// VAES captions: one fading text layer per caption.
function vaesCaptionSource() {
  var comp = app.project.activeItem;
  if (!(comp instanceof CompItem) || comp.selectedLayers.length !== 1) return "Select one video or audio layer in your timeline first.";
  var l = comp.selectedLayers[0], s = l.source;
  if (!(s instanceof FootageItem) || !s.file || !l.hasAudio) return "That layer has no audio file. Select the video or audio itself, not a precomp.";
  if (l.timeRemapEnabled || l.stretch <= 0) return "Captions can't follow time remapping or reversed layers yet. Caption the clip before retiming it.";
  return ["ok", comp.id, l.startTime, l.inPoint, l.outPoint, l.stretch, s.file.fsName].join("|");
}
function vaesAddCaptions(data) {
  try {
    var comp = app.project.itemByID(data.comp);
    if (!(comp instanceof CompItem)) return "That composition is gone.";
    var t0 = 0, made = 0;
    app.beginUndoGroup("VAES captions");
    for (var i = 0; i < data.captions.length; i++) {
      var c = data.captions[i];
      if (t0 + c.start >= comp.duration) break;
      var layer = comp.layers.addText(c.text);
      var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
      var doc = prop.value;
      doc.resetCharStyle();
      doc.fontSize = Math.round(Math.min(comp.width, comp.height) * 0.065);
      doc.applyFill = true;
      doc.fillColor = [1, 1, 1];
      doc.applyStroke = data.style === "outline";
      if (doc.applyStroke) { doc.strokeColor = [0, 0, 0]; doc.strokeWidth = doc.fontSize * 0.12; doc.strokeOverFill = false; }
      doc.justification = ParagraphJustification.CENTER_JUSTIFY;
      prop.setValue(doc);
      layer.name = "VAES caption " + (i + 1);
      layer.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width / 2, comp.height * 0.8]);
      layer.startTime = t0 + c.start;
      layer.inPoint = t0 + c.start;
      layer.outPoint = Math.min(comp.duration, t0 + c.end);
      var a = layer.inPoint, b = layer.outPoint, f = Math.min(0.2, (b - a) / 3);
      layer.property("ADBE Transform Group").property("ADBE Opacity").setValuesAtTimes([a, a + f, b - f, b], [0, 100, 100, 0]);
      made++;
    }
    app.endUndoGroup();
    return "ok:" + made;
  } catch (e) { return e.toString(); }
}
