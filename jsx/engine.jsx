// engine.jsx — global functions invoked by the VAES Studio panel via evalScript.
// Face tracking runs in tracker/track_video.py (MediaPipe, async job); beats run in beats.py.

var FT_PYTHON = "C:\\Users\\calac\\AppData\\Local\\Programs\\Python\\Python314\\python.exe";
var FT_KNOWN_BASE = "C:/Users/calac/AppData/Roaming/Adobe/CEP/extensions/com.vaes.studio/jsx";

// CEP injects the ScriptPath engine as a string, so $.fileName is unreliable;
// fall back to the per-user CEP install path and normalize for the Python bridge.
function ftWin(p) {
    if (p === null || p === undefined) { return ""; }
    var s = String(p).replace(/^file:\/\/\/?/i, "");
    var m = s.match(/^\/([a-zA-Z])\//);
    if (m) { s = m[1].toUpperCase() + ":" + s.substring(2); }
    return s;
}
function ftResolveBase() {
    var cands = [];
    // Known per-user install path first so the ScriptPath-injected engine resolves
    // correctly even when CEP hands us an unreliable $.fileName.
    cands.push(FT_KNOWN_BASE);
    try { cands.push(File($.fileName).parent.fsLocation); } catch (e) {}
    try { cands.push(Folder.userData.fsLocation + "/Adobe/CEP/extensions/com.vaes.studio/jsx"); } catch (e) {}
    for (var i = 0; i < cands.length; i++) {
        var c = ftWin(cands[i]);
        if (c && new File(c + "/engine.jsx").exists) { return c; }
    }
    return ftWin(cands.length ? cands[0] : "");
}
var FT_BASE = ftResolveBase();
var FT_WORKFOLDER = new Folder(FT_BASE + "/_work");
if (!FT_WORKFOLDER.exists) { FT_WORKFOLDER.create(); }
var ftPy = null;
var ftActiveJobs = {};

function ftQ(s) { return '"' + String(s) + '"'; }
function ftLocal(name) { return ftWin(new File(FT_BASE + "/" + name).fsLocation); }
function ftAsset(name) {
    var extensionRoot = new Folder(FT_BASE).parent;
    return ftWin(new File(extensionRoot.fsName + "/" + name).fsName);
}
function ftWork(name) { return ftWin(new File(FT_BASE + "/_work/" + name).fsLocation); }
function ftTrackerRoot() {
    function parentTracker(base) {
        var b = ftWin(base).replace(/[\\\/]+$/, "").replace(/[\\\/]jsx$/, "");
        return b + "/tracker";
    }
    var cands = [parentTracker(FT_BASE), parentTracker(FT_KNOWN_BASE)];
    try { cands.push(new Folder(FT_BASE).parent.fsName + "/tracker"); } catch (e1) {}
    for (var i = 0; i < cands.length; i++) {
        var r = ftWin(cands[i]);
        if (r && new File(r + "/track_video.py").exists) {
            var jsx = r.replace(/[\\\/]tracker$/, "") + "/jsx";
            if (new File(jsx + "/engine.jsx").exists) {
                FT_BASE = jsx;
                FT_WORKFOLDER = new Folder(FT_BASE + "/_work");
                if (!FT_WORKFOLDER.exists) { FT_WORKFOLDER.create(); }
            }
            return r;
        }
    }
    return ftWin(cands[0]);
}
function ftTrackerFile(name) { return ftTrackerRoot() + "/" + name; }
function ftTrackerPython() { return ftTrackerFile(".venv/Scripts/python.exe"); }
function ftTrackerModel() { return ftTrackerFile("models/face_landmarker.task"); }
function FT_setRoot(root) {
    if (root) {
        FT_BASE = ftWin(String(root).replace(/[\\\/]+$/, "") + "/jsx");
        FT_WORKFOLDER = new Folder(FT_BASE + "/_work");
        if (!FT_WORKFOLDER.exists) { FT_WORKFOLDER.create(); }
    }
    return ftStringify({ ok: true, base: FT_BASE });
}
function ftRead(path) {
    var f = new File(path);
    if (!f.exists) { return null; }
    f.open("r"); f.encoding = "UTF-8";
    var t = f.read(); f.close();
    return t;
}
function ftWrite(path, txt) { var f = new File(path); f.open("w"); f.encoding = "UTF-8"; var ok = f.write(txt); f.close(); return ok; }
function ftRemove(path) { var f = new File(path); if (f.exists) { f.remove(); } }
function ftParse(txt) { if (typeof JSON !== "undefined" && JSON.parse) { return JSON.parse(txt); } return eval("(" + txt + ")"); }
function ftStringify(v) {
    if (v === null || v === undefined) { return "null"; }
    var t = typeof v;
    if (t === "number") { return isFinite(v) ? String(v) : "null"; }
    if (t === "boolean") { return v ? "true" : "false"; }
    if (t === "string") {
        return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t") + '"';
    }
    if (v instanceof Array) {
        var a = [];
        for (var i = 0; i < v.length; i++) { a.push(ftStringify(v[i])); }
        return "[" + a.join(",") + "]";
    }
    var o = [];
    for (var k in v) { o.push(ftStringify(k) + ":" + ftStringify(v[k])); }
    return "{" + o.join(",") + "}";
}
function ftErr(msg) { return ftStringify({ ok: false, error: msg }); }

function ftFindPython() {
    if (ftPy) { return ftPy; }
    var cands = [];
    if (FT_PYTHON) { cands.push(FT_PYTHON); }
    cands.push("python"); cands.push("py");
    for (var i = 0; i < cands.length; i++) {
        try {
            var out = system.callSystem(ftQ(cands[i]) + " --version");
            if (out && String(out).indexOf("Python") !== -1) { ftPy = cands[i]; return ftPy; }
        } catch (e) {}
    }
    return null;
}
function ftRun(scriptName, args) {
    var py = ftFindPython();
    if (!py) { return null; }
    var cmd = ftQ(py) + " " + ftQ(ftLocal(scriptName));
    for (var i = 0; i < args.length; i++) { cmd += " " + args[i]; }
    return system.callSystem(cmd);
}
function ftComp() { return (app.project && app.project.activeItem instanceof CompItem) ? app.project.activeItem : null; }
function ftFootage(L) { return L && L.source && (L.source instanceof FootageItem) && L.source.file; }
function ftTrackTiming(L) {
    return [L.inPoint.toFixed(3), L.outPoint.toFixed(3), L.startTime.toFixed(3), L.stretch,
            L.timeRemapEnabled ? 1 : 0].join("|");
}
function ftTrackWindow(L) {
    if (L.timeRemapEnabled) { throw new Error("Time-remapped layers aren't supported by the tracker yet. Turn off Time Remapping or pre-render the remap, then click the layer again."); }
    var sf = (L.stretch || 100) / 100;
    if (!(sf > 0)) { throw new Error("The tracker needs a positive layer speed. Reverse the footage with a different method, then try again."); }
    var a = (L.inPoint - L.startTime) / sf;
    var b = (L.outPoint - L.startTime) / sf;
    var lo = Math.min(a, b), hi = Math.max(a, b), dur = Number(L.source.duration);
    if (dur > 0) { lo = Math.max(0, lo); hi = Math.min(dur, hi); }
    if (!(hi - lo > 0.0001)) { throw new Error("This layer has no visible video range to track."); }
    return { start: lo, end: hi, stretch: sf };
}

// ---------------- info ----------------
function FT_info() {
    try {
        var c = ftComp();
        if (!c) { return ftErr("Open a composition first."); }
        var layers = [];
        for (var i = 1; i <= c.layers.length; i++) {
            var L = c.layers[i];
            var isFoot = 0;
            try { isFoot = ftFootage(L) ? 1 : 0; } catch (ef) { isFoot = 0; }
            layers.push({ i: i, name: L.name, footage: isFoot, selected: L.selected ? 1 : 0,
                timing: [L.inPoint.toFixed(3), L.outPoint.toFixed(3), L.startTime.toFixed(3), L.stretch,
                         L.timeRemapEnabled ? 1 : 0].join("|") });
        }
        return ftStringify({ ok: true, comp: c.name, time: c.time, width: c.width, height: c.height,
            workStart: c.workAreaStart, workDur: c.workAreaDuration, layers: layers });
    } catch (e) { return ftErr(String(e)); }
}

// ---------------- tracker (MediaPipe, async local job) ----------------
function ftCmdQ(s) { return '"' + String(s).replace(/"/g, '""') + '"'; }
function ftSelectedFootage() {
    var c = ftComp();
    if (!c) { throw new Error("Open a composition and select one video layer."); }
    if (c.selectedLayers.length !== 1) { throw new Error("Select exactly one video footage layer in the composition."); }
    var L = c.selectedLayers[0];
    if (!ftFootage(L) || !L.source.file.exists) { throw new Error("The selected layer must be a video footage file, not a still or precomp."); }
    return { comp: c, layer: L, file: L.source.file };
}
function FT_trackSetup() {
    try {
        var root = ftTrackerRoot();
        if (!new Folder(root).exists) { return ftErr("Tracker folder missing at [" + root + "]. Reinstall VAES Studio."); }
        var state = String(ftRead(ftTrackerFile("setup_status.txt")) || "").replace(/^\s+|\s+$/g, "").toUpperCase();
        if (state === "RUNNING") { return ftErr("Tracker packages are still being installed. Wait for setup to finish."); }
        if (state === "FAILED") { return ftErr("Tracker setup failed. Review the setup details, then retry."); }
        if (!new File(ftTrackerPython()).exists) { return ftErr("Tracker packages not set up yet at [" + ftTrackerPython() + "]. Run the one-time tracker setup."); }
        if (!new File(ftTrackerModel()).exists) { return ftErr("Face tracking model missing at [" + ftTrackerModel() + "]. Run the one-time tracker setup."); }
        if (!new File(ftTrackerFile("track_video.py")).exists) { return ftErr("track_video.py is missing at [" + ftTrackerFile("track_video.py") + "]."); }
        if (!new File(ftTrackerFile("launch_tracker.vbs")).exists) { return ftErr("launch_tracker.vbs is missing at [" + ftTrackerFile("launch_tracker.vbs") + "]."); }
        return ftStringify({ ok: true, root: root });
    } catch (e) { return ftErr(String(e)); }
}
function FT_startTrackerSetup() {
    try {
        var current = ftParse(FT_trackSetup());
        if (current.ok) { return ftStringify({ ok: true, state: "ready" }); }
        var statusPath = ftTrackerFile("setup_status.txt"), logPath = ftTrackerFile("setup_status.log");
        var existing = ftRead(statusPath);
        if (existing && String(existing).replace(/\s/g, "") === "RUNNING") { return ftStringify({ ok: true, state: "running" }); }
        var python = ftFindPython();
        if (!python) { return ftErr("Python was not found. Install Python 3.14, then click Set up Tracker again."); }
        var cmd = ftTrackerFile("setup_tracker.cmd"), launcher = ftTrackerFile("launch_setup.vbs");
        if (!new File(cmd).exists || !new File(launcher).exists) { return ftErr("Tracker setup files are missing. Reinstall VAES Studio."); }
        ftRemove(statusPath); ftRemove(logPath); ftWrite(statusPath, "RUNNING");
        var run = ftCmdQ("wscript.exe") + " " + ftCmdQ(launcher) + " " + ftCmdQ(cmd) + " " + ftCmdQ(python) + " " + ftCmdQ(statusPath) + " " + ftCmdQ(logPath);
        system.callSystem(run);
        return ftStringify({ ok: true, state: "running" });
    } catch (e) { return ftErr(String(e)); }
}
function FT_trackerSetupStatus() {
    var status = ftRead(ftTrackerFile("setup_status.txt")) || "IDLE";
    status = String(status).replace(/^\s+|\s+$/g, "").toUpperCase();
    if (status === "READY") {
        var ready = ftParse(FT_trackSetup());
        if (!ready.ok) { status = "FAILED"; }
    }
    var log = "";
    if (status === "FAILED") {
        log = ftRead(ftTrackerFile("setup_status.log")) || "Tracker setup failed. Check that Python and network access are available.";
        if (log.length > 1800) { log = log.substring(log.length - 1800); }
    }
    return ftStringify({ ok: true, state: status.toLowerCase(), log: log });
}
function FT_startTrack(smoothing, li) {
    try {
        var setup = ftParse(FT_trackSetup());
        if (!setup.ok) { return ftErr(setup.error); }
        if (li > 0) {
            var cc = ftComp();
            if (!cc) { throw new Error("Open a composition first."); }
            for (var d = 1; d <= cc.layers.length; d++) { cc.layers[d].selected = false; }
            if (!cc.layers[li]) { throw new Error("That layer no longer exists. Refresh the layer list."); }
            cc.layers[li].selected = true;
        }
        var sel = ftSelectedFootage();
        var win = ftTrackWindow(sel.layer);
        var root = ftTrackerRoot();
        var jobs = new Folder(root + "/jobs"), output = new Folder(root + "/output");
        if (!jobs.exists) { jobs.create(); }
        if (!output.exists) { output.create(); }
        var id = "vt_" + (new Date().getTime()) + "_" + Math.floor(Math.random() * 1000000);
        var jobFile = new File(jobs.fsName + "/" + id + ".json");
        var statusFile = new File(jobs.fsName + "/" + id + "_status.json");
        var outputFile = new File(output.fsName + "/" + id + ".json");
        var sm = Math.max(0, Math.min(90, Number(smoothing) || 0));
        ftWrite(jobFile.fsName, ftStringify({ videoPath: sel.file.fsName, outputPath: outputFile.fsName,
            statusPath: statusFile.fsName, modelPath: ftTrackerModel(), smoothing: sm,
            sourceStart: win.start, sourceEnd: win.end }));
        ftActiveJobs[id] = { comp: sel.comp, layer: sel.layer, filePath: sel.file.fsName,
            timing: ftTrackTiming(sel.layer), sourceStart: win.start, sourceEnd: win.end };
        // ExtendScript has no ActiveXObject and launching Python via callSystem
        // blocks AE, so a tiny WSH helper starts the child and exits immediately.
        var command = "wscript.exe //B //NoLogo " + ftCmdQ(ftTrackerFile("launch_tracker.vbs")) + " " +
            ftCmdQ(ftTrackerPython()) + " " + ftCmdQ(ftTrackerFile("track_video.py")) + " " + ftCmdQ(jobFile.fsName);
        system.callSystem(command);
        return ftStringify({ ok: true, id: id });
    } catch (e) { return ftErr(String(e)); }
}
function FT_trackStatus(id) {
    try {
        if (!/^vt_[0-9]+_[0-9]+$/.test(String(id))) { return ftStringify({ state: "error", progress: 0, message: "Invalid tracking job." }); }
        var txt = ftRead(ftTrackerRoot() + "/jobs/" + id + "_status.json");
        if (!txt) { return ftStringify({ state: "queued", progress: 0, message: "Waiting for the local tracker…" }); }
        return txt;
    } catch (e) { return ftStringify({ state: "error", progress: 0, message: String(e) }); }
}
function FT_removeTrack(id) {
    delete ftActiveJobs[String(id)];
    return ftStringify({ ok: true });
}
// ---- scene-aware face selection ------------------------------------------------
// The tracker splits one person into one track per scene, and the clicked preview
// box is only a face "slot". New jobs tag every track with its scene id; jobs made
// by an older tracker fall back to grouping by start time.
function ftGroupScenes(tracks) {
    var useIds = true, q;
    for (q = 0; q < tracks.length; q++) {
        if (tracks[q].frames && tracks[q].frames.length && (tracks[q].scene === undefined || tracks[q].scene === null)) { useIds = false; break; }
    }
    var scenes = [];
    for (q = 0; q < tracks.length; q++) {
        var trq = tracks[q];
        if (!trq.frames || !trq.frames.length) { continue; }
        var stq = Number(trq.frames[0].time);
        var placed = false;
        for (var s2 = 0; s2 < scenes.length; s2++) {
            var same = useIds ? (scenes[s2].id === Number(trq.scene)) : (Math.abs(scenes[s2].start - stq) < 0.25);
            if (same) { scenes[s2].tracks.push(trq); placed = true; break; }
        }
        if (!placed) { scenes.push({ id: useIds ? Number(trq.scene) : -1, start: stq, tracks: [trq] }); }
    }
    return scenes;
}
function ftOverlaps(track, vs0, vs1) {
    var fr = track.frames;
    return Number(fr[fr.length - 1].time) >= vs0 - 0.0001 && Number(fr[0].time) <= vs1 + 0.0001;
}
// Face size is the most reliable cue for "same person" across a cut (people keep
// their distance from the camera, but often swap sides). Rank 0 = biggest face.
function ftSizeRank(list, t) {
    var w = Number(t.meanWidth);
    if (!(w > 0)) { return -1; }
    var rank = 0;
    for (var i = 0; i < list.length; i++) {
        var ow = Number(list[i].meanWidth);
        if (!(ow > 0)) { return -1; }
        if (list[i] !== t && ow > w) { rank++; }
    }
    return rank;
}
// Size is only trusted when the clicked face is clearly bigger/smaller than its neighbours.
function ftSizeDistinct(list, t) {
    var w = Number(t.meanWidth);
    for (var i = 0; i < list.length; i++) {
        if (list[i] === t) { continue; }
        var ow = Number(list[i].meanWidth);
        if (!(ow > 0) || !(w > 0)) { return false; }
        if (Math.max(w, ow) / Math.min(w, ow) < 1.25) { return false; }
    }
    return true;
}
// Returns the frames to bake: for every scene that overlaps the layer's visible
// source window [vs0, vs1], the track that is the same face slot as the clicked one.
function ftPickBakeFrames(tracks, clicked, vs0, vs1) {
    var scenes = ftGroupScenes(tracks);
    var clickedRank = 0, clickedScene = -1;
    var s3, r3;
    for (s3 = 0; s3 < scenes.length; s3++) {
        for (r3 = 0; r3 < scenes[s3].tracks.length; r3++) {
            if (scenes[s3].tracks[r3] === clicked) { clickedRank = r3; clickedScene = s3; }
        }
    }
    // When the clicked face is clearly different in size from the others in its scene,
    // follow the same size rank in every other scene; otherwise follow its left-to-right slot.
    var sizeMode = false, sizeRank = -1;
    if (clickedScene >= 0 && scenes[clickedScene].tracks.length > 1) {
        sizeRank = ftSizeRank(scenes[clickedScene].tracks, clicked);
        sizeMode = (sizeRank >= 0) && ftSizeDistinct(scenes[clickedScene].tracks, clicked);
    }
    var bake = [];
    for (var s4 = 0; s4 < scenes.length; s4++) {
        var sc = scenes[s4];
        var visible = [];
        for (var t2 = 0; t2 < sc.tracks.length; t2++) {
            if (ftOverlaps(sc.tracks[t2], vs0, vs1)) { visible.push(sc.tracks[t2]); }
        }
        if (!visible.length) { continue; }
        var pick = null;
        if (s4 === clickedScene && ftOverlaps(clicked, vs0, vs1)) {
            pick = clicked;
        } else if (sizeMode) {
            var bySize = visible.slice(0);
            bySize.sort(function (u, v) { return Number(v.meanWidth) - Number(u.meanWidth); });
            pick = bySize[Math.min(sizeRank, bySize.length - 1)];
        } else {
            pick = sc.tracks[Math.min(clickedRank, sc.tracks.length - 1)];
            if (!ftOverlaps(pick, vs0, vs1)) { pick = visible[0]; }
        }
        for (var f2 = 0; f2 < pick.frames.length; f2++) {
            var frameTime = Number(pick.frames[f2].time);
            if (frameTime >= vs0 - 0.0001 && frameTime < vs1 + 0.0001) { bake.push(pick.frames[f2]); }
        }
    }
    bake.sort(function (u, v) { return Number(u.time) - Number(v.time); });
    var unique = [];
    for (var d = 0; d < bake.length; d++) {
        if (unique.length && Math.abs(Number(bake[d].time) - Number(unique[unique.length - 1].time)) < 0.000001) { continue; }
        unique.push(bake[d]);
    }
    return unique;
}
function FT_applyTrack(id, faceIndex) {
    var undoOpen = false;
    try {
        if (!/^vt_[0-9]+_[0-9]+$/.test(String(id))) { throw new Error("Invalid tracking job."); }
        var active = ftActiveJobs[String(id)];
        if (!active) { throw new Error("This tracking job is no longer available. Click the layer again."); }
        var c = null, L = null;
        if (active.precomp) {
            try { if (active.precomp.width > 0) { c = active.precomp; L = active.innerLayer; } } catch (ePC) { c = null; }
        }
        if (!c) {
            c = ftComp();
            if (!c || c !== active.comp) { throw new Error("Open the same composition that you tracked."); }
            L = active.layer;
        }
        if (!L || !ftFootage(L) || !L.source.file.exists) { throw new Error("The tracked footage layer was removed. Click the layer again."); }
        if (L.source.file.fsName.toLowerCase() !== active.filePath.toLowerCase()) { throw new Error("The tracked footage changed. Click the layer again."); }
        var win = ftTrackWindow(L);
        if (!active.precomp && active.timing !== ftTrackTiming(L)) {
            throw new Error("This layer's timing changed while it was being tracked. Click the layer again so only the new kept range is analyzed.");
        }
        var data = ftParse(ftRead(ftTrackerRoot() + "/output/" + id + ".json") || "null");
        if (!data || !data.tracks || !data.tracks.length) { throw new Error("Tracking data was not found. Click the layer again."); }
        var ti = Math.max(0, Math.min(data.tracks.length - 1, Number(faceIndex) || 0));
        var track = data.tracks[ti];
        if (!track || !track.frames || !track.frames.length) { throw new Error("That face has no usable tracking frames. Choose another face."); }
        var sf = win.stretch;
        // The decoder only saw the selected layer's kept source window. Re-applying
        // another face after precompose uses that same snapshot, not the new inner times.
        var vs0 = active.sourceStart, vs1 = active.sourceEnd;
        var bakeFrames = ftPickBakeFrames(data.tracks, track, vs0, vs1);
        if (!bakeFrames.length) { throw new Error("No tracked face overlaps the visible part of this layer. Scrub to where the face is visible, click the layer again, then pick a box."); }
        app.beginUndoGroup("VAES Face Track"); undoOpen = true;
        var nullL = c.layers.addNull();
        nullL.name = "VAES Head " + (ti + 1) + " - " + L.name;
        nullL.inPoint = L.inPoint;
        nullL.outPoint = L.outPoint;
        nullL.parent = L;
        nullL.moveBefore(L);
        // Anchor at the null's center so its visible box sits ON the tracked face
        // (anchor [0,0] left the box offset down-right). Position still targets the
        // nose, and the anchor remains the attach point for anything parented to it.
        nullL.transform.anchorPoint.setValue([50, 50]);
        var transform = nullL.property("ADBE Transform Group");
        var position = transform.property("ADBE Position");
        var scale = transform.property("ADBE Scale");
        var rotation = transform.property("ADBE Rotate Z");
        var effects = nullL.property("ADBE Effect Parade");
        effects.addProperty("ADBE Slider Control").name = "Head Yaw (estimate)";
        effects.addProperty("ADBE Slider Control").name = "Head Pitch (estimate)";
        effects.addProperty("ADBE Slider Control").name = "Head Roll (estimate)";
        effects = nullL.property("ADBE Effect Parade");
        var yaw = effects.property(1).property("ADBE Slider Control-0001");
        var pitch = effects.property(2).property("ADBE Slider Control-0001");
        var roll = effects.property(3).property("ADBE Slider Control-0001");
        var anchor = L.property("ADBE Transform Group").property("ADBE Anchor Point").value;
        // Reframe: drive the footage position so the tracked face stays at the
        // composition center; the parented null therefore also sits at comp center.
        // Motion Tile mirrors the edges so the shift never exposes black borders.
        var lTransform = L.property("ADBE Transform Group");
        var lPosition = lTransform.property("ADBE Position");
        var lScaleProp = lTransform.property("ADBE Scale");
        var ccx = c.width / 2, ccy = c.height / 2;
        var srcW = L.source.width, srcH = L.source.height;
        // Kinora-style fill zoom: cover the comp plus a small bump for vertical face
        // travel, so reframing to center never exposes black edges.
        var meanY = 0, nY = 0, maxDev = 0, fi;
        for (fi = 0; fi < bakeFrames.length; fi++) { meanY += Number(bakeFrames[fi].y) * srcH; nY++; }
        meanY = nY ? meanY / nY : srcH / 2;
        for (fi = 0; fi < bakeFrames.length; fi++) {
            var dv = Math.abs(Number(bakeFrames[fi].y) * srcH - meanY);
            if (dv > maxDev) { maxDev = dv; }
        }
        var sFill = Math.max(c.height / srcH, c.width / srcW);
        var bump = 1.01 + 0.6 * (maxDev / srcH);
        if (bump < 1.01) { bump = 1.01; }
        if (bump > 1.12) { bump = 1.12; }
        var s = sFill * bump;
        var ed = lScaleProp.value;
        var editorScale = Math.max(Math.abs(Number(ed[0])), Math.abs(Number(ed[1]))) / 100;
        if (editorScale > s) { s = editorScale; }
        while (lPosition.numKeys > 0) { lPosition.removeKey(lPosition.numKeys); }
        while (lScaleProp.numKeys > 0) { lScaleProp.removeKey(lScaleProp.numKeys); }
        lScaleProp.setValue([s * 100, s * 100]);
        var sfx = s, sfy = s;
        // Motion Tile's real matchName is "ADBE Tile" (NOT "ADBE Motion Tile"), and
        // its params are addressed by matchName so they resolve in every locale.
        var mtApplied = false, mtError = "";
        try {
            var lEffects = L.property("ADBE Effect Parade");
            var mt = null;
            for (var e = 1; e <= lEffects.numProperties; e++) {
                if (lEffects.property(e).matchName === "ADBE Tile") { mt = lEffects.property(e); break; }
            }
            if (!mt) { mt = lEffects.addProperty("ADBE Tile"); }
            if (mt) {
                try { var mtc = mt.property("ADBE Tile-0001"); if (mtc) mtc.setValue([srcW / 2, srcH / 2]); } catch (eTc) {}
                try { var mow = mt.property("ADBE Tile-0004"); if (mow) mow.setValue(200); } catch (eOw) {}
                try { var moh = mt.property("ADBE Tile-0005"); if (moh) moh.setValue(200); } catch (eOh) {}
                try { var mme = mt.property("ADBE Tile-0006"); if (mme) mme.setValue(1); } catch (eMe) {}
                mtApplied = true;
            }
        } catch (mtE) { mtError = String(mtE); }
        function linKey(prop, time) {
            var k = prop.nearestKeyIndex(time);
            prop.setInterpolationTypeAtKey(k, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
            try {
                prop.setSpatialAutoBezierAtKey(k, false);
                prop.setSpatialContinuousAtKey(k, false);
                prop.setSpatialTangentsAtKey(k, [0, 0], [0, 0]);
            } catch (spatialError) {}
        }
        var added = 0;
        for (var i = 0; i < bakeFrames.length; i++) {
            var fr = bakeFrames[i];
            var ct = L.startTime + (Number(fr.time) * sf);
            if (ct < L.inPoint - 0.0001 || ct > L.outPoint + 0.0001) { continue; }
            var sx = Number(fr.x) * L.source.width;
            var sy = Number(fr.y) * L.source.height;
            scale.setValueAtTime(ct, [100, 100]);
            rotation.setValueAtTime(ct, 0);
            position.setValueAtTime(ct, [sx - Number(anchor[0]), sy - Number(anchor[1])]);
            linKey(position, ct);
            lPosition.setValueAtTime(ct, [ccx - sfx * (sx - Number(anchor[0])), ccy - sfy * (sy - Number(anchor[1]))]);
            linKey(lPosition, ct);
            yaw.setValueAtTime(ct, Number(fr.yaw));
            pitch.setValueAtTime(ct, Number(fr.pitch));
            roll.setValueAtTime(ct, Number(fr.roll));
            added++;
        }
        if (!added) { throw new Error("The tracked frames do not overlap the visible part of this layer."); }
        // Frame blending at the "double-click" state (Pixel Motion), Frame Mix fallback.
        try { L.frameBlendingType = FrameBlendingType.PIXEL_MOTION; }
        catch (eF1) { try { L.frameBlendingType = FrameBlendingType.FRAME_MIX; } catch (eF1b) {} }
        try { c.frameBlending = true; } catch (eF2) {}
        try { nullL.selected = false; } catch (eS1) {}
        try { L.selected = true; } catch (eS2) {}
        var precompName = null;
        if (!active.precomp) {
            var clipIn = L.inPoint, clipOut = L.outPoint;
            var pc = c.layers.precompose([nullL.index, L.index], "VAES Stabilized - " + L.name, true);
            active.precomp = pc;
            active.innerLayer = L;
            precompName = pc.name;
            try { pc.frameBlending = true; } catch (eF3) {}
            // precompose() always spans the whole timeline; trim it to the clip.
            var fd = c.frameDuration;
            var clipDur = Math.max(fd, Math.round((clipOut - clipIn) / fd) * fd);
            for (var pi = 1; pi <= pc.numLayers; pi++) { pc.layer(pi).startTime -= clipIn; }
            pc.duration = clipDur;
            pc.workAreaStart = 0;
            pc.workAreaDuration = clipDur;
            for (var si = 1; si <= c.numLayers; si++) {
                var sl = c.layer(si);
                if (sl.source === pc) {
                    sl.startTime = clipIn;
                    sl.inPoint = clipIn;
                    sl.outPoint = clipIn + clipDur;
                    try { sl.selected = true; } catch (eS3) {}
                    break;
                }
            }
        }
        app.endUndoGroup(); undoOpen = false;
        return ftStringify({ ok: true, nullName: nullL.name, label: track.label, keys: added, precomp: precompName, motionTile: mtApplied, mtError: mtError });
    } catch (e) {
        if (undoOpen) { try { app.endUndoGroup(); } catch (e3) {} }
        return ftErr(String(e));
    }
}

// ---------------- auto beats ----------------
function FT_beats(inputPath, sens, addMarkers) {
    var script = ftLocal("beats.py");
    if (!new File(script).exists) { return ftErr("beats.py is missing next to engine.jsx."); }
    var out = ftWork("beats.json"); ftRemove(out);
    var res = ftRun("beats.py", ["--input", ftQ(inputPath), "--out", ftQ(out), "--sensitivity", String(sens)]);
    var txt = ftRead(out);
    if (!txt) { return ftErr("Beat analysis failed: " + (res || "no output")); }
    var d = ftParse(txt);
    var added = 0;
    if (addMarkers) {
        var c = ftComp();
        if (c) {
            app.beginUndoGroup("VAES Auto Beats");
            try {
                var mp = c.markerProperty;
                for (var k = mp.numKeys; k >= 1; k--) {
                    var mv = mp.keyValue(k);
                    if (mv && mv.comment && mv.comment.indexOf("VAES beat") === 0) { mp.removeKey(k); }
                }
                for (var b = 0; b < d.beats.length; b++) {
                    mp.setValueAtTime(d.beats[b], new MarkerValue("VAES beat " + (b + 1)));
                    added++;
                }
                app.endUndoGroup();
            } catch (e) { try { app.endUndoGroup(); } catch (e2) {} }
        }
    }
    return ftStringify({ ok: true, bpm: d.bpm, count: d.beats.length, duration: d.duration, added: added });
}

// ---------------- flow: bezier easing ----------------
// A curve is cubic-bezier(x1,y1,x2,y2) over one keyframe segment. AE stores it as
// influence (handle length in %) and speed (relative to the segment's average speed).
function flIsSpatial(p) {
    return p.propertyValueType === PropertyValueType.TwoD_SPATIAL || p.propertyValueType === PropertyValueType.ThreeD_SPATIAL;
}
function flEaseDims(p) {
    if (p.propertyValueType === PropertyValueType.TwoD) { return 2; }
    if (p.propertyValueType === PropertyValueType.ThreeD) { return 3; }
    return 1;
}
function flNumeric(p) {
    var t = p.propertyValueType;
    return t === PropertyValueType.OneD || t === PropertyValueType.TwoD || t === PropertyValueType.ThreeD ||
        t === PropertyValueType.TwoD_SPATIAL || t === PropertyValueType.ThreeD_SPATIAL || t === PropertyValueType.COLOR;
}
function flArr(v) { return (v instanceof Array) ? v : [v]; }
function flLen(a) { var s = 0; for (var i = 0; i < a.length; i++) { s += a[i] * a[i]; } return Math.sqrt(s); }
// Average speed per ease dimension for segment k1 -> k1+1.
function flAvgSpeeds(p, k1) {
    var k2 = k1 + 1;
    var dt = p.keyTime(k2) - p.keyTime(k1);
    if (dt <= 0) { return null; }
    var a = flArr(p.keyValue(k1)), b = flArr(p.keyValue(k2));
    var dims = flEaseDims(p), out = [], i;
    if (dims === 1 && a.length > 1) {
        var dist = 0;
        if (flIsSpatial(p)) {
            var to = flArr(p.keyOutSpatialTangent(k1)), ti = flArr(p.keyInSpatialTangent(k2));
            var prev = a, N = 24;
            for (var s = 1; s <= N; s++) {
                var u = s / N, m = 1 - u, pt = [];
                for (i = 0; i < a.length; i++) {
                    pt.push(m * m * m * a[i] + 3 * m * m * u * (a[i] + to[i]) + 3 * m * u * u * (b[i] + ti[i]) + u * u * u * b[i]);
                }
                var d = []; for (i = 0; i < a.length; i++) { d.push(pt[i] - prev[i]); }
                dist += flLen(d); prev = pt;
            }
        } else {
            var dd = []; for (i = 0; i < a.length; i++) { dd.push(b[i] - a[i]); }
            dist = flLen(dd);
        }
        out.push(dist / dt);
    } else {
        for (i = 0; i < dims; i++) { out.push((b[i] - a[i]) / dt); }
    }
    return out;
}
function flSelectedProps(c) {
    var res = [], sp = c.selectedProperties;
    for (var i = 0; i < sp.length; i++) {
        var p = sp[i];
        if (p.propertyType === PropertyType.PROPERTY && p.numKeys > 1 && p.selectedKeys.length) { res.push(p); }
    }
    return res;
}
// Segments [k, k+1] to ease: runs of adjacent selected keys; a lone key eases toward its neighbour.
function flSegments(p, mode) {
    var ks = p.selectedKeys, segs = [], i;
    for (i = 0; i < ks.length - 1; i++) { if (ks[i + 1] === ks[i] + 1) { segs.push(ks[i]); } }
    if (!segs.length && ks.length === 1) {
        var k = ks[0];
        if (mode === 2) { if (k > 1) { segs.push(k - 1); } }
        else if (k < p.numKeys) { segs.push(k); }
    }
    return segs;
}
function flClampInf(v) { return Math.max(0.1, Math.min(100, v)); }

function FT_flowApply(x1, y1, x2, y2, mode) {
    var c = ftComp();
    if (!c) { return ftErr("Open a composition first."); }
    var props = flSelectedProps(c);
    if (!props.length) { return ftErr("Select at least two keyframes."); }
    var done = 0, skipped = 0;
    app.beginUndoGroup("VAES Flow");
    try {
        for (var pi = 0; pi < props.length; pi++) {
            var p = props[pi];
            if (!flNumeric(p)) { skipped++; continue; }
            var segs = flSegments(p, mode);
            for (var si = 0; si < segs.length; si++) {
                var k1 = segs[si], k2 = k1 + 1;
                var avg = flAvgSpeeds(p, k1);
                if (!avg) { continue; }
                var dims = avg.length, outE = [], inE = [], d;
                var oInf = flClampInf(x1 * 100), iInf = flClampInf((1 - x2) * 100);
                for (d = 0; d < dims; d++) {
                    outE.push(new KeyframeEase(avg[d] * y1 / (oInf / 100), oInf));
                    inE.push(new KeyframeEase(avg[d] * (1 - y2) / (iInf / 100), iInf));
                }
                if (mode !== 2) {
                    try { p.setTemporalContinuousAtKey(k1, false); p.setTemporalAutoBezierAtKey(k1, false); } catch (e1) {}
                    p.setInterpolationTypeAtKey(k1, p.keyInInterpolationType(k1), KeyframeInterpolationType.BEZIER);
                    p.setTemporalEaseAtKey(k1, p.keyInTemporalEase(k1), outE);
                }
                if (mode !== 1) {
                    try { p.setTemporalContinuousAtKey(k2, false); p.setTemporalAutoBezierAtKey(k2, false); } catch (e2) {}
                    p.setInterpolationTypeAtKey(k2, KeyframeInterpolationType.BEZIER, p.keyOutInterpolationType(k2));
                    p.setTemporalEaseAtKey(k2, inE, p.keyOutTemporalEase(k2));
                }
                done++;
            }
        }
    } catch (e) { app.endUndoGroup(); return ftErr("Could not apply the curve: " + e); }
    app.endUndoGroup();
    if (!done) { return ftErr(skipped ? "Those keyframes can't take a speed curve (paths / text)." : "Select at least two keyframes next to each other."); }
    return ftStringify({ ok: true, segments: done, skipped: skipped });
}

function FT_flowRead() {
    var c = ftComp();
    if (!c) { return ftErr("Open a composition first."); }
    var props = flSelectedProps(c);
    for (var pi = 0; pi < props.length; pi++) {
        var p = props[pi];
        if (!flNumeric(p)) { continue; }
        var segs = flSegments(p, 0);
        if (!segs.length) { continue; }
        var k1 = segs[0], k2 = k1 + 1;
        var avg = flAvgSpeeds(p, k1);
        if (!avg) { continue; }
        var d = 0;
        for (var i = 0; i < avg.length; i++) { if (Math.abs(avg[i]) > Math.abs(avg[d])) { d = i; } }
        var oe = p.keyOutTemporalEase(k1)[d], ie = p.keyInTemporalEase(k2)[d];
        var x1 = oe.influence / 100, x2 = 1 - ie.influence / 100, y1 = 0, y2 = 1;
        if (p.keyOutInterpolationType(k1) === KeyframeInterpolationType.LINEAR) { x1 = 0; y1 = 0; }
        else if (Math.abs(avg[d]) > 1e-9) { y1 = oe.speed / avg[d] * x1; }
        if (p.keyInInterpolationType(k2) === KeyframeInterpolationType.LINEAR) { x2 = 1; y2 = 1; }
        else if (Math.abs(avg[d]) > 1e-9) { y2 = 1 - ie.speed / avg[d] * (1 - x2); }
        return ftStringify({ ok: true, v: [x1, y1, x2, y2], prop: p.name });
    }
    return ftErr("Select two keyframes next to each other to read their curve.");
}

function FT_flowExport(encoded, name) {
    var f = File.saveDialog("Export Flow library", "Flow library:*.json");
    if (!f) { return ftStringify({ ok: false, cancelled: true }); }
    if (!/\.json$/i.test(f.name)) { f = new File(f.fsName + ".json"); }
    f.encoding = "UTF-8";
    if (!f.open("w")) { return ftErr("Could not write " + ftWin(f.fsName)); }
    f.write(decodeURIComponent(encoded)); f.close();
    return ftStringify({ ok: true, path: ftWin(f.fsName) });
}
function FT_flowImport() {
    var f = File.openDialog("Import Flow library", "Flow library:*.json,All files:*.*");
    if (!f) { return ftStringify({ ok: false, cancelled: true }); }
    f.encoding = "UTF-8";
    if (!f.open("r")) { return ftErr("Could not read " + ftWin(f.fsName)); }
    var t = f.read(); f.close();
    return ftStringify({ ok: true, text: encodeURIComponent(t), name: decodeURI(f.name).replace(/\.json$/i, "") });
}

// ---------------- pickers ----------------
function FT_pickFile(kind) {
    var f = null;
    if (kind === "audio") { f = File.openDialog("Select audio or video", "Media:*.mp3;*.wav;*.m4a;*.aac;*.flac;*.mp4;*.mov;*.mkv;*.webm,All files:*.*"); }
    else { f = File.openDialog("Select a file", "All files:*.*"); }
    return ftStringify({ path: f ? ftWin(f.fsLocation) : "" });
}
function FT_selectedFile() {
    var c = ftComp();
    if (c && c.selectedLayers.length) {
        var L = c.selectedLayers[0];
        if (ftFootage(L)) { return ftStringify({ path: ftWin(L.source.file.fsLocation) }); }
    }
    return ftStringify({ path: "" });
}

// ---------------- update stamp ----------------
// Reads a local build stamp so the panel can tell when the files on disk were
// updated since it loaded, and offer a reopen. No network involved.
function FT_updateStamp() {
    var f = new File(ftLocal("update_stamp.txt"));
    if (!f.exists) { f = new File(ftWin(FT_KNOWN_BASE + "/update_stamp.txt")); }
    if (!f.exists) { return ftStringify({ ok: true, stamp: "" }); }
    f.open("r"); f.encoding = "UTF-8";
    var t = f.read(); f.close();
    return ftStringify({ ok: true, stamp: String(t).replace(/^\s+|\s+$/g, "") });
}

// Lets the panel confirm the freshly eval'd engine can actually see its files.
function FT_engineReady() {
    return ftStringify({ ok: true, base: FT_BASE,
        model: new File(ftTrackerModel()).exists ? 1 : 0,
        python: new File(ftTrackerPython()).exists ? 1 : 0,
        engine: new File(ftTrackerFile("track_video.py")).exists ? 1 : 0,
        stamp: new File(ftLocal("update_stamp.txt")).exists ? 1 : 0 });
}
