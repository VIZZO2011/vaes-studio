// Where After Effects keeps its preview cache and how big it may get, and clearing it the way After Effects does.
function vaesSpaceInfo() {
  try {
    var P = app.preferences, S = "Disk Cache Controls", f = "", m = 0, on = 1;
    if (P.havePref(S, "Folder 7")) f = P.getPrefAsString(S, "Folder 7");
    if (P.havePref(S, "Max Size 3")) m = P.getPrefAsLong(S, "Max Size 3");
    if (P.havePref(S, "Enabled 2")) on = P.getPrefAsLong(S, "Enabled 2");
    return "ok|" + encodeURIComponent(f) + "|" + m + "|" + on;
  } catch (e) { return "ok||0|1"; }
}
function vaesSpaceClear() {
  try {
    if (app.project && app.project.renderQueue.rendering) return "busy";
    if (parseFloat(app.version) >= 24.3) app.purge(PurgeTarget.ALL_CACHES); // memory and disk
    else { app.purge(PurgeTarget.ALL_CACHES); app.executeCommand(10200); } // before 24.3 that only cleared memory
    return "ok";
  } catch (e) { return e.toString(); }
}
