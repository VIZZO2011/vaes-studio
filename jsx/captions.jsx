// VAES captions: one text layer per caption, starting at the playhead.
function vaesAddCaptions(data) {
  try {
    var comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) return "Open a composition first.";
    var t0 = comp.time, made = 0;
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
      made++;
    }
    app.endUndoGroup();
    return "ok:" + made;
  } catch (e) { return e.toString(); }
}
