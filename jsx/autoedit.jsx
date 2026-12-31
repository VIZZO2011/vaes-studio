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
