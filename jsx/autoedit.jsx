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
// Video layers in a comp and its precomps. Overlays (Add, Screen and so on) are left alone.
function vaesSlots(comp, offset, out, seen) {
  for (var i = 1; i <= comp.numLayers; i++) {
    var l = comp.layer(i), s = l.source;
    if (!s) continue;
    if (s instanceof CompItem) { if (!seen[s.id]) { seen[s.id] = 1; vaesSlots(s, offset + l.startTime, out, seen); } }
    else if (s instanceof FootageItem && s.hasVideo && !(s.mainSource instanceof SolidSource) && !s.mainSource.isStill && l.blendingMode === BlendingMode.NORMAL) {
      out.push({ layer: l, at: Math.round((offset + l.inPoint) * 10) });
    }
  }
  return out;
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
function vaesGenerate(path) {
  var folder = null;
  try {
    var clips = vaesSelectedClips();
    if (!clips.length) return "Select at least one video in the Project panel first.";
    app.beginUndoGroup("VAES Auto Edit");
    folder = app.project.importFile(new ImportOptions(new File(path)));
    var comps = vaesEach(folder, []), main = null, holders = [], i;
    for (i = 0; i < comps.length; i++) {
      var c = comps[i], m = /^CLIP_(\d+)$/i.exec(c.name);
      if (m) holders.push({ n: +m[1], comp: c });
      if (c.name.toUpperCase() === "STYLE") main = c;
    }
    // No STYLE comp: take the top-level comp with the most layers.
    if (!main) for (i = 0; i < comps.length; i++) if (comps[i].usedIn.length === 0 && (!main || comps[i].numLayers > main.numLayers)) main = comps[i];
    var used = 0;
    if (main && holders.length) {
      holders.sort(function (a, b) { return a.n - b.n; });
      for (i = 0; i < holders.length; i++) vaesFill(holders[i].comp, clips[i % clips.length], 0, holders[i].comp.duration);
      used = holders.length;
    } else if (main) {
      var seen = {}, slots = vaesSlots(main, 0, [], seen), made = {}, n = -1, last = null;
      slots.sort(function (a, b) { return a.at - b.at; });
      for (i = 0; i < slots.length; i++) {
        if (slots[i].at !== last) { n++; last = slots[i].at; }
        var l = slots[i].layer, old = l.source, clip = clips[n % clips.length];
        // A wrapper the size and length of the old video keeps timing, keyframes and effects as they were.
        var remap = l.timeRemapEnabled, from = remap ? 0 : l.inPoint - l.startTime, span = remap ? old.duration : l.outPoint - l.inPoint, key = n + "_" + old.id + "_" + Math.round(from * 10);
        if (!made[key]) {
          made[key] = app.project.items.addComp("VAES slot " + (n + 1), old.width, old.height, 1, Math.max(old.duration, from + span, 0.1), old.frameRate || 30);
          made[key].parentFolder = folder;
          vaesFill(made[key], clip, Math.max(from, 0), span);
        }
        l.replaceSource(made[key], false); // time remap keys still fit: same length
      }
      used = n + 1;
    }
    var missing = vaesMissing(comps);
    if (!used) {
      folder.remove(); app.endUndoGroup();
      return "No videos found to replace in this project. It needs video layers, or comps named CLIP_1, CLIP_2.";
    }
    main.openInViewer();
    app.endUndoGroup();
    return "ok:Filled " + used + (used === 1 ? " spot." : " spots.") + (missing.length ? " Missing plugins: " + missing.join(", ") : "");
  } catch (e) {
    app.endUndoGroup();
    return "Couldn't build the edit: " + e.toString();
  }
}
