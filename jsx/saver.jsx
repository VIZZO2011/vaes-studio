// VAES saving: the Save button, the save after a freeze, and how often After Effects makes its own copies.
function vaesSaverSave(after, folder) {
  try {
    var p = app.project; if (!p) return "no";
    if (!p.file) return p.saveWithDialog() ? "ok|" + encodeURIComponent(p.file ? decodeURI(p.file.name) : "") : "cancel";
    if (after) { // a save nobody pressed: put the version on disk aside first, and keep the last ten
      var d = new Folder(folder), i, old; if (!d.exists) d.create();
      if (p.file.exists) {
        var t = new Date(), z = function (n) { return (n < 10 ? "0" : "") + n; }, base = decodeURI(p.file.name).replace(/\.aepx?$/i, "");
        if (!p.file.copy(d.fsName + "/" + base + " (before freeze " + t.getFullYear() + "-" + z(t.getMonth() + 1) + "-" + z(t.getDate()) + " " + z(t.getHours()) + "." + z(t.getMinutes()) + "." + z(t.getSeconds()) + ").aep")) return "I couldn't put the old version aside, so I left your file alone.";
        old = d.getFiles("*(before freeze *).aep"); old.sort(function (a, b) { return b.modified - a.modified; });
        for (i = 10; i < old.length; i++) old[i].remove();
      }
    }
    p.save(p.file); return "ok|" + encodeURIComponent(decodeURI(p.file.name));
  } catch (e) { return e.toString(); }
}
// Turns After Effects' own Auto-Save up to every `every` minutes, or back to how it was. Answers with what it was and where the copies go.
function vaesSaverAuto(every, was) {
  try {
    var P = app.preferences, S = "Auto Save", T = PREFType.PREF_Type_MACHINE_INDEPENDENT, I = "Auto Save Interval", V = "Auto Save Max Project Vers", E = "Enable Auto Save3", F = "Auto Save Folder";
    if (!P.havePref(S, I, T)) return "none||";
    var now = [P.getPrefAsLong(S, I, T), P.havePref(S, V, T) ? P.getPrefAsLong(S, V, T) : 5, P.havePref(S, E, T) ? P.getPrefAsLong(S, E, T) : 1], put = null, dir = P.havePref(S, F, T) ? P.getPrefAsString(S, F, T) : "";
    if (every) { if (now[0] > every || now[1] < 10 || !now[2]) put = [Math.min(now[0], every), Math.max(now[1], 10), 1]; }
    else if (was && was.length === 3) put = was;
    if (put) { P.savePrefAsLong(S, I, put[0], T); P.savePrefAsLong(S, V, put[1], T); P.savePrefAsLong(S, E, put[2], T); P.saveToDisk(); }
    return "ok|" + (every && put ? now.join(",") : "") + "|" + encodeURIComponent(dir);
  } catch (e) { return "none||"; }
}
// Only used when the helper can't run.
function vaesSaverState() { var p = app.project; return [p && p.dirty ? 1 : 0, encodeURIComponent(p && p.file ? p.file.fsName : "Untitled Project.aep")].join("|"); }
