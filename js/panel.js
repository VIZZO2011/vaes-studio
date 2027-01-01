/* VAES Studio panel logic. Talks to AE via the CEP bridge -> jsx/engine.jsx */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);

  function csEval(script, cb) {
    if (window.__adobe_cep__ && window.__adobe_cep__.evalScript) {
      window.__adobe_cep__.evalScript(script, cb || function () {});
    } else {
      // Outside AE (e.g. plain browser preview) there is no host; fail soft.
      if (cb) cb('{"ok":false,"error":"Not running inside After Effects."}');
    }
  }
  function parse(raw) {
    try { return JSON.parse(raw); } catch (e) { return { ok: false, error: "Bad response from AE: " + raw }; }
  }
  function setStatus(msg, cls) {
    const el = $("status");
    el.textContent = msg;
    el.parentElement.className = "statusbar" + (cls ? " " + cls : "");
  }
  const ACTION_IDS = ["bt-analyze", "bt-browse", "bt-uselayer", "fl-apply", "tr-setup-run"];
  function busy(on) { ACTION_IDS.forEach((id) => { const b = $(id); if (b) b.disabled = on; }); }

  // ---- tabs ----
  const glide = document.querySelector(".tab-glide");
  function moveGlide() {
    const act = document.querySelector(".tab.active");
    if (!glide || !act) { return; }
    glide.style.left = act.offsetLeft + "px";
    glide.style.width = act.offsetWidth + "px";
  }
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".tabpane").forEach((p) => p.classList.toggle("active", p.id === "tab-" + btn.dataset.tab));
      moveGlide();
      if (btn.dataset.tab === "tracker") { startSelectionPoll(); } else { stopSelectionPoll(); }
    });
  });
  window.addEventListener("resize", moveGlide);
  window.addEventListener("load", moveGlide);
  moveGlide();

  // ================= TRACKER =================
  let activeJob = null;
  let faceMarks = [];
  let pollTimer = null, tracking = false, applying = false;
  let selTimer = null, selKey = "", selDebounce = null, setupPollTimer = null;
  const MAX_BOXES = 5;

  function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
  function hidePreview() { $("tr-preview-wrap").hidden = true; $("tr-preview-head").hidden = true; $("tr-boxes").innerHTML = ""; faceMarks = []; }
  function resetJob() {
    stopPoll();
    if (activeJob) { csEval("FT_removeTrack(" + JSON.stringify(activeJob) + ")", () => {}); activeJob = null; }
    tracking = false; hidePreview(); $("tr-progress").hidden = true;
  }

  function setSelText(msg, ok) {
    $("tr-selected-text").textContent = msg;
    $("tr-selected").classList.toggle("ok", !!ok);
  }
  // Reads the live timeline selection. When it settles on a new footage layer,
  // the preview pops up automatically — no button press.
  function pollSelection() {
    if (tracking || applying) { return; }
    csEval("FT_info()", (raw) => {
      const d = parse(raw);
      if (!d.ok) { setSelText("Open a composition, then select a footage layer.", false); return; }
      const layers = d.layers || [];
      const sel = layers.filter((L) => L.selected && L.footage);
      if (sel.length !== 1) {
        setSelText(sel.length > 1 ? "Select just one footage layer."
          : layers.some((L) => L.selected) ? "That layer isn't video footage — pick a video layer."
          : "Select a footage layer in the timeline", false);
        return;
      }
      const L = sel[0];
      setSelText(L.name, true);
      const key = d.comp + "|" + L.i + "|" + L.name + "|" + (L.timing || "");
      if (key !== selKey) {
        selKey = key;
        if (selDebounce) { clearTimeout(selDebounce); }
        // AE reports intermediate in/out points while a trim is being dragged.
        selDebounce = setTimeout(() => { selDebounce = null; resetJob(); startTrack(); }, 1200);
      }
    });
  }
  function startSelectionPoll() {
    stopSelectionPoll();
    pollSelection();
    selTimer = setInterval(pollSelection, 900);
  }
  function stopSelectionPoll() { if (selTimer) { clearInterval(selTimer); selTimer = null; } }
  function checkSetup() {
    csEval("FT_trackSetup()", (raw) => {
      const d = parse(raw);
      if (!d.ok) {
        $("tr-setup-card").hidden = false;
        $("tr-setup-note").textContent = d.error || "Tracker needs a one-time local Python setup.";
        $("tr-setup-run").disabled = false;
        $("tr-setup-run").textContent = "Set up Tracker";
        setStatus("Tracker setup is needed.", "err"); return;
      }
      $("tr-setup-card").hidden = true;
      setStatus("Select a footage layer in the timeline — its preview pops up here.");
    });
  }
  function stopSetupPoll() { if (setupPollTimer) { clearInterval(setupPollTimer); setupPollTimer = null; } }
  function pollTrackerSetup() {
    csEval("FT_trackerSetupStatus()", (raw) => {
      const d = parse(raw);
      if (!d.ok) { stopSetupPoll(); $("tr-setup-run").disabled = false; $("tr-setup-note").textContent = d.error || "Tracker setup failed."; return; }
      if (d.state === "ready") {
        stopSetupPoll(); $("tr-setup-run").disabled = false; checkSetup();
      } else if (d.state === "failed") {
        stopSetupPoll(); $("tr-setup-run").disabled = false;
        $("tr-setup-note").textContent = "Setup failed. " + (d.log || "Check Python and network access, then try again.");
        $("tr-setup-run").textContent = "Retry Tracker setup";
        setStatus("Tracker setup failed; see the setup details above.", "err");
      } else {
        $("tr-setup-note").textContent = "Installing Tracker's local Python packages. This may take several minutes…";
        setStatus("Setting up Tracker…", "busy");
      }
    });
  }
  $("tr-setup-run").addEventListener("click", () => {
    $("tr-setup-run").disabled = true;
    $("tr-setup-note").textContent = "Starting Tracker setup…";
    setStatus("Starting Tracker setup…", "busy");
    csEval("FT_startTrackerSetup()", (raw) => {
      const d = parse(raw);
      if (!d.ok) {
        $("tr-setup-run").disabled = false;
        $("tr-setup-note").textContent = d.error || "Could not start Tracker setup.";
        setStatus("Could not start Tracker setup.", "err"); return;
      }
      if (d.state === "ready") { $("tr-setup-run").disabled = false; checkSetup(); return; }
      stopSetupPoll(); pollTrackerSetup(); setupPollTimer = setInterval(pollTrackerSetup, 2000);
    });
  });

  function startTrack() {
    if (tracking || applying) { return; }
    tracking = true;
    $("tr-preview-head").hidden = true;
    $("tr-progress").hidden = false; $("tr-progress").value = 0;
    setStatus("Analyzing the selected layer on this computer…", "busy");
    csEval("FT_startTrack(" + parseInt($("tr-smooth").value, 10) + ",0)", (raw) => {
      const d = parse(raw);
      if (!d.ok) { tracking = false; $("tr-progress").hidden = true; setStatus(d.error || "Could not start tracking.", "err"); return; }
      activeJob = d.id;
      pollJob();
      pollTimer = setInterval(pollJob, 1000);
    });
  }
  function pollJob() {
    if (!activeJob) { stopPoll(); return; }
    csEval("FT_trackStatus(" + JSON.stringify(activeJob) + ")", (raw) => {
      let s; try { s = JSON.parse(raw); } catch (e) { return; }
      $("tr-progress").value = Math.max(0, Math.min(100, Number(s.progress || 0)));
      if (s.state === "done") {
        stopPoll(); tracking = false;
        $("tr-progress").hidden = true;
        renderPreview(s);
      } else if (s.state === "error") {
        stopPoll(); tracking = false; activeJob = null;
        $("tr-progress").hidden = true; hidePreview();
        setStatus(s.message || "The tracker could not finish this video.", "err");
      } else {
        setStatus("Tracking · " + Math.round(Number(s.progress || 0)) + "% — " + (s.message || "analyzing frames…"), "busy");
      }
    });
  }
  function renderPreview(s) {
    faceMarks = s.previewFaces || [];
    $("tr-preview-head").hidden = false;
    const pv = $("tr-preview-wrap");
    const img = $("tr-preview");
    // Only reveal the frame once it has decoded, so no empty black box flashes
    // while a track is loading.
    const reveal = () => { pv.hidden = false; pv.classList.remove("pop"); void pv.offsetWidth; pv.classList.add("pop"); };
    if (s.cleanFile) {
      pv.hidden = true;
      img.onload = reveal;
      img.onerror = reveal;
      img.src = encodeURI("file:///" + s.cleanFile.replace(/\\/g, "/"));
      if (img.complete && img.naturalWidth > 0) { reveal(); }
    }
    const wrap = $("tr-boxes"); wrap.innerHTML = "";
    faceMarks.slice(0, MAX_BOXES).forEach((m) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "tr-box";
      b.style.left = ((Number(m.x) - Number(m.rx)) * 100) + "%";
      b.style.top = ((Number(m.y) - Number(m.ry)) * 100) + "%";
      b.style.width = (Number(m.rx) * 2 * 100) + "%";
      b.style.height = (Number(m.ry) * 2 * 100) + "%";
      b.title = "Face #" + (Number(m.id) + 1) + " — click to track";
      const num = document.createElement("span"); num.className = "tr-num"; num.textContent = Number(m.id) + 1;
      b.appendChild(num);
      b.addEventListener("click", () => trackFace(Number(m.id), b));
      wrap.appendChild(b);
    });
    const n = (s.faces || []).length;
    $("tr-hint").textContent = n ? ("Click a box to track that face (" + Math.min(faceMarks.length, MAX_BOXES) + " shown).") : "No faces found in this video.";
    setStatus(n ? ("Found " + n + " face(s). Click a box to track.") : "No faces found.", n ? "" : "err");
  }
  function trackFace(faceId, boxEl) {
    if (!activeJob || applying || tracking) { return; }
    applying = true;
    document.querySelectorAll(".tr-box").forEach((x) => x.classList.toggle("selected", x === boxEl));
    setStatus("Tracking face #" + (faceId + 1) + "…", "busy");
    csEval("FT_applyTrack(" + JSON.stringify(activeJob) + "," + faceId + ")", (raw) => {
      applying = false;
      const d = parse(raw);
      if (!d.ok) { setStatus(d.error || "Track failed.", "err"); return; }
      boxEl.classList.add("tracked");
      const mtNote = d.motionTile ? " Motion Tile 200×200 mirrored on the footage." : (d.mtError ? " Motion Tile failed: " + d.mtError : " Motion Tile not applied.");
      $("tr-hint").textContent = "Baked \"" + d.nullName + "\" (" + d.keys + " keyframes)" + (d.precomp ? " into \"" + d.precomp + "\"" : "") + "." + mtNote + " Click another box to track a different face.";
      setStatus("Tracked face #" + (faceId + 1) + " → " + d.nullName + (d.motionTile ? " + Motion Tile." : "."), d.motionTile ? "" : "err");
    });
  }

  $("tr-repreview").addEventListener("click", () => { if (tracking || applying) { return; } resetJob(); startTrack(); });
  function syncSmooth() {
    const el = $("tr-smooth");
    $("tr-smooth-o").textContent = el.value;
    const pct = (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min)) * 100;
    el.style.setProperty("--p", pct + "%");
    $("tr-smooth-best").hidden = Number(el.value) < Number(el.max);
  }
  syncSmooth();
  $("tr-smooth").addEventListener("input", syncSmooth);
  $("tr-smooth").addEventListener("change", () => {
    if (activeJob && !tracking && !applying) { resetJob(); startTrack(); }
  });

  // ================= AUTO BEATS =================
  function setBeatPath(p) { if (p) $("bt-path").value = p; }
  $("bt-browse").addEventListener("click", () => {
    csEval("FT_pickFile('audio')", (raw) => { const d = parse(raw); setBeatPath(d.path); });
  });
  $("bt-uselayer").addEventListener("click", () => {
    csEval("FT_selectedFile()", (raw) => {
      const d = parse(raw);
      if (d.path) setBeatPath(d.path); else setStatus("Select a footage layer with audio first.", "err");
    });
  });
  $("bt-sens").addEventListener("input", () => {
    $("bt-sens-o").textContent = $("bt-sens").value;
    $("bt-sens").style.setProperty("--p", $("bt-sens").value + "%");
  });
  $("bt-analyze").addEventListener("click", () => {
    const p = $("bt-path").value;
    if (!p) { setStatus("Pick an audio / video file first.", "err"); return; }
    const sens = parseInt($("bt-sens").value, 10) / 100;
    const markers = $("bt-markers").checked ? 1 : 0;
    busy(true); setStatus("Analyzing beats…", "busy");
    csEval("FT_beats(" + JSON.stringify(p) + "," + sens + "," + markers + ")", (raw) => {
      busy(false);
      const d = parse(raw);
      if (!d.ok) { setStatus(d.error || "Beat analysis failed.", "err"); return; }
      $("bt-readout").hidden = false;
      $("bt-bpm").textContent = Math.round(d.bpm);
      $("bt-count").textContent = d.count;
      $("bt-dur").textContent = Number(d.duration).toFixed(1) + "s";
      $("bt-note").textContent = markers ? "Added " + d.count + " comp markers on the beat." : "Markers off — analysis only.";
      setStatus("Detected ~" + Math.round(d.bpm) + " BPM, " + d.count + " beats.");
    });
  });

  // ================= FLOW (bezier easing) =================
  const FL_STATE_KEY = "vaes.flow";
  const FL_LIBS_KEY = "vaes.flow.libraries";
  const FL_DEFAULT_LIB = { name: "VAES Essentials", presets: [
    { name: "AE Ease", v: [0.333, 0, 0.667, 1] },
    { name: "Sine", v: [0.37, 0, 0.63, 1] },
    { name: "Quad", v: [0.45, 0, 0.55, 1] },
    { name: "Cubic", v: [0.65, 0, 0.35, 1] },
    { name: "Quart", v: [0.76, 0, 0.24, 1] },
    { name: "Quint", v: [0.83, 0, 0.17, 1] },
    { name: "Expo", v: [0.87, 0, 0.13, 1] },
    { name: "Circ", v: [0.85, 0, 0.15, 1] },
    { name: "Whip", v: [0.95, 0, 0.05, 1] },
    { name: "Smooth Zoom", v: [0.7, 0, 0.2, 1] },
    { name: "Cubic Out", v: [0.33, 1, 0.68, 1] },
    { name: "Quint Out", v: [0.22, 1, 0.36, 1] },
    { name: "Expo Out", v: [0.16, 1, 0.3, 1] },
    { name: "Cubic In", v: [0.32, 0, 0.67, 0] },
    { name: "Expo In", v: [0.7, 0, 0.84, 0] },
    { name: "Back Out", v: [0.34, 1.56, 0.64, 1] },
    { name: "Back In Out", v: [0.68, -0.6, 0.32, 1.6] },
    { name: "Linear", v: [0, 0, 1, 1] }
  ] };
  const FL_X0 = 20, FL_Y0 = 205, FL_S = 160, FL_YMIN = -0.25, FL_YMAX = 1.25;
  const flSvgX = (x) => FL_X0 + x * FL_S;
  const flSvgY = (y) => FL_Y0 - Math.max(FL_YMIN, Math.min(FL_YMAX, y)) * FL_S;
  const flRound = (n) => Math.round(n * 1000) / 1000;
  const flValid = (v) => Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === "number" && isFinite(n)) &&
    v[0] >= 0 && v[0] <= 1 && v[2] >= 0 && v[2] <= 1;

  function flLoadState() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(FL_STATE_KEY) || "{}") || {}; } catch (e) { s = {}; }
    return { v: flValid(s.v) ? s.v : FL_DEFAULT_LIB.presets[3].v.slice(), mode: [0, 1, 2].includes(s.mode) ? s.mode : 0,
      lib: Number.isInteger(s.lib) ? s.lib : 0, ghost: flValid(s.ghost) ? s.ghost : null };
  }
  function flLoadLibs() {
    let l = null;
    try { l = JSON.parse(localStorage.getItem(FL_LIBS_KEY) || "null"); } catch (e) { l = null; }
    return Array.isArray(l) && l.length ? l : [JSON.parse(JSON.stringify(FL_DEFAULT_LIB))];
  }
  const fl = flLoadState();
  let flLibs = flLoadLibs();
  if (fl.lib >= flLibs.length) fl.lib = 0;
  const flSaveState = () => localStorage.setItem(FL_STATE_KEY, JSON.stringify(fl));
  const flSaveLibs = () => localStorage.setItem(FL_LIBS_KEY, JSON.stringify(flLibs));

  function flPath(v, x0, y0, s, clampY) {
    const Y = (y) => y0 - (clampY ? Math.max(FL_YMIN, Math.min(FL_YMAX, y)) : y) * s;
    return "M" + x0 + " " + y0 + " C" + (x0 + v[0] * s) + " " + Y(v[1]) + " " + (x0 + v[2] * s) + " " + Y(v[3]) + " " + (x0 + s) + " " + (y0 - s);
  }
  function flRenderGraph() {
    const v = fl.v;
    $("fl-curve").setAttribute("d", flPath(v, FL_X0, FL_Y0, FL_S, false));
    $("fl-ghost").setAttribute("d", fl.ghost ? flPath(fl.ghost, FL_X0, FL_Y0, FL_S, false) : "");
    const h1 = $("fl-h1"), h2 = $("fl-h2");
    h1.setAttribute("cx", flSvgX(v[0])); h1.setAttribute("cy", flSvgY(v[1]));
    h2.setAttribute("cx", flSvgX(v[2])); h2.setAttribute("cy", flSvgY(v[3]));
    $("fl-arm1").setAttribute("x2", flSvgX(v[0])); $("fl-arm1").setAttribute("y2", flSvgY(v[1]));
    $("fl-arm2").setAttribute("x2", flSvgX(v[2])); $("fl-arm2").setAttribute("y2", flSvgY(v[3]));
    [h1, $("fl-arm1")].forEach((e) => e.classList.toggle("off", fl.mode === 2));
    [h2, $("fl-arm2")].forEach((e) => e.classList.toggle("off", fl.mode === 1));
    const inp = $("fl-values");
    if (document.activeElement !== inp) { inp.value = v.map((n) => flRound(n)).join(", "); inp.classList.remove("bad"); }
    document.querySelectorAll(".fl-preset").forEach((b) => {
      const p = flLibs[fl.lib].presets[Number(b.dataset.i)];
      b.classList.toggle("on", !!p && p.v.every((n, i) => Math.abs(n - v[i]) < 0.0005));
    });
  }
  function flSetCurve(v, save) {
    fl.v = v.map(flRound);
    flRenderGraph();
    if (save !== false) flSaveState();
  }
  (function flBuildGrid() {
    const g = $("fl-grid");
    let html = "";
    for (let i = 1; i < 4; i++) {
      const p = FL_X0 + i * FL_S / 4;
      html += '<line x1="' + p + '" y1="' + (FL_Y0 - FL_S) + '" x2="' + p + '" y2="' + FL_Y0 + '"/>';
      const q = FL_Y0 - i * FL_S / 4;
      html += '<line x1="' + FL_X0 + '" y1="' + q + '" x2="' + (FL_X0 + FL_S) + '" y2="' + q + '"/>';
    }
    g.innerHTML = html;
  })();

  // Dragging: grab a handle, or press anywhere on the graph to pull the nearest one.
  let flDrag = 0;
  function flPoint(ev) {
    const svg = $("fl-svg");
    const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: Math.max(0, Math.min(1, (p.x - FL_X0) / FL_S)), y: Math.max(FL_YMIN, Math.min(FL_YMAX, (FL_Y0 - p.y) / FL_S)) };
  }
  function flMoveTo(ev) {
    let q = flPoint(ev);
    if (ev.shiftKey) q = { x: Math.round(q.x * 20) / 20, y: Math.round(q.y * 20) / 20 };
    const v = fl.v.slice();
    if (flDrag === 1) { v[0] = q.x; v[1] = q.y; } else { v[2] = q.x; v[3] = q.y; }
    flSetCurve(v, false);
  }
  $("fl-svg").addEventListener("pointerdown", (ev) => {
    const q = flPoint(ev);
    const h = ev.target.dataset && ev.target.dataset.h;
    if (h) flDrag = Number(h);
    else if (fl.mode === 1) flDrag = 1;
    else if (fl.mode === 2) flDrag = 2;
    else flDrag = Math.hypot(q.x - fl.v[0], q.y - fl.v[1]) <= Math.hypot(q.x - fl.v[2], q.y - fl.v[3]) ? 1 : 2;
    $("fl-h" + flDrag).classList.add("drag");
    $("fl-svg").setPointerCapture(ev.pointerId);
    flMoveTo(ev);
  });
  $("fl-svg").addEventListener("pointermove", (ev) => { if (flDrag) flMoveTo(ev); });
  const flEndDrag = () => { if (!flDrag) return; $("fl-h" + flDrag).classList.remove("drag"); flDrag = 0; flSaveState(); };
  $("fl-svg").addEventListener("pointerup", flEndDrag);
  $("fl-svg").addEventListener("pointercancel", flEndDrag);

  function flParseValues(text) {
    const m = String(text).replace(/cubic-bezier|[()]/gi, "").split(/[\s,;]+/).filter(Boolean).map(Number);
    return flValid(m) ? m : null;
  }
  $("fl-values").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); e.target.blur(); }
    if (e.key === "Escape") { e.target.value = ""; e.target.blur(); }
  });
  $("fl-values").addEventListener("blur", (e) => {
    const v = flParseValues(e.target.value);
    if (v) { flSetCurve(v); }
    else if (e.target.value.trim()) { e.target.classList.add("bad"); setStatus("Type four numbers like 0.65, 0, 0.35, 1 (x values 0–1).", "err"); return; }
    flRenderGraph();
  });

  function flSyncMode() {
    document.querySelectorAll("#fl-mode button").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.mode) === fl.mode)));
    flRenderGraph();
  }
  document.querySelectorAll("#fl-mode button").forEach((b) => b.addEventListener("click", () => {
    fl.mode = Number(b.dataset.mode); flSaveState(); flSyncMode();
  }));

  function flApply(v) {
    const c = v || fl.v;
    setStatus("Applying curve…", "busy");
    csEval("FT_flowApply(" + c.join(",") + "," + fl.mode + ")", (raw) => {
      const d = parse(raw);
      if (!d.ok) { setStatus(d.error || "Could not apply the curve.", "err"); return; }
      fl.ghost = c.slice(); flSaveState(); flRenderGraph();
      setStatus("Eased " + d.segments + " keyframe segment" + (d.segments === 1 ? "" : "s") +
        (d.skipped ? " · skipped " + d.skipped + " path/text propert" + (d.skipped === 1 ? "y" : "ies") : "") + ".");
    });
  }
  $("fl-apply").addEventListener("click", () => flApply());
  $("fl-read").addEventListener("click", () => {
    csEval("FT_flowRead()", (raw) => {
      const d = parse(raw);
      if (!d.ok) { setStatus(d.error || "Could not read the keyframes.", "err"); return; }
      const v = d.v.map(Number);
      v[0] = Math.max(0, Math.min(1, v[0])); v[2] = Math.max(0, Math.min(1, v[2]));
      flSetCurve(v);
      setStatus("Read the curve from " + (d.prop || "the selected keyframes") + ".");
    });
  });

  // ---- presets + libraries ----
  function flRenderLibs() {
    const sel = $("fl-library");
    sel.innerHTML = "";
    flLibs.forEach((l, i) => { const o = document.createElement("option"); o.value = i; o.textContent = l.name; sel.appendChild(o); });
    sel.value = String(fl.lib);
    const wrap = $("fl-presets");
    wrap.innerHTML = "";
    const presets = flLibs[fl.lib].presets;
    $("fl-empty").hidden = presets.length > 0;
    presets.forEach((p, i) => {
      const b = document.createElement("div");
      b.className = "fl-preset"; b.dataset.i = i; b.title = p.name + "  (" + p.v.join(", ") + ")"; b.tabIndex = 0;
      b.innerHTML = '<svg viewBox="-4 -14 48 68" aria-hidden="true"><rect x="0" y="0" width="40" height="40" rx="2"/><path d="' +
        flPath(p.v, 0, 40, 40, false) + '"/></svg><span></span><button type="button" class="fl-del" title="Delete preset" aria-label="Delete preset">&#10005;</button>';
      b.querySelector("span").textContent = p.name;
      b.addEventListener("click", (e) => { if (!e.target.closest(".fl-del")) flSetCurve(p.v.slice()); });
      b.addEventListener("dblclick", (e) => { if (!e.target.closest(".fl-del")) flApply(p.v.slice()); });
      b.addEventListener("keydown", (e) => { if (e.key === "Enter") flApply(p.v.slice()); });
      flConfirmButton(b.querySelector(".fl-del"), () => {
        presets.splice(i, 1); flSaveLibs(); flRenderLibs(); setStatus("Deleted preset \"" + p.name + "\".");
      });
      wrap.appendChild(b);
    });
    flRenderGraph();
  }
  // Two-click confirm (CEP panels have no reliable confirm() dialog).
  function flConfirmButton(btn, action) {
    let armed = null;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (armed) { clearTimeout(armed); armed = null; btn.classList.remove("confirm"); action(); return; }
      btn.classList.add("confirm"); setStatus("Click again to delete.");
      armed = setTimeout(() => { armed = null; btn.classList.remove("confirm"); }, 2500);
    });
  }
  $("fl-library").addEventListener("change", (e) => { fl.lib = Number(e.target.value); flSaveState(); flRenderLibs(); });

  let flNaming = null;
  function flAskName(placeholder, initial, onOk) {
    flNaming = onOk;
    $("fl-name-row").hidden = false;
    $("fl-name").placeholder = placeholder; $("fl-name").value = initial || "";
    $("fl-name").focus(); $("fl-name").select();
  }
  function flCloseName() { flNaming = null; $("fl-name-row").hidden = true; }
  $("fl-name-row").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("fl-name").value.trim();
    if (!name) { $("fl-name").focus(); return; }
    const cb = flNaming; flCloseName(); if (cb) cb(name);
  });
  $("fl-name-cancel").addEventListener("click", flCloseName);
  $("fl-name").addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); flCloseName(); } });

  $("fl-save").addEventListener("click", () => {
    flAskName("Preset name", "Preset " + (flLibs[fl.lib].presets.length + 1), (name) => {
      flLibs[fl.lib].presets.push({ name, v: fl.v.slice() }); flSaveLibs(); flRenderLibs();
      setStatus("Saved \"" + name + "\" to " + flLibs[fl.lib].name + ".");
    });
  });
  $("fl-lib-new").addEventListener("click", () => {
    flAskName("Library name", "", (name) => {
      flLibs.push({ name, presets: [] }); fl.lib = flLibs.length - 1; flSaveLibs(); flSaveState(); flRenderLibs();
      setStatus("Created library \"" + name + "\".");
    });
  });
  flConfirmButton($("fl-lib-delete"), () => {
    const gone = flLibs.splice(fl.lib, 1)[0];
    if (!flLibs.length) flLibs.push(JSON.parse(JSON.stringify(FL_DEFAULT_LIB)));
    fl.lib = 0; flSaveLibs(); flSaveState(); flRenderLibs();
    setStatus("Deleted library \"" + gone.name + "\".");
  });
  $("fl-lib-export").addEventListener("click", () => {
    const lib = flLibs[fl.lib];
    const text = JSON.stringify({ format: "vaes-flow-library", version: 1, name: lib.name, presets: lib.presets }, null, 2);
    csEval("FT_flowExport(" + JSON.stringify(encodeURIComponent(text)) + ")", (raw) => {
      const d = parse(raw);
      if (d.cancelled) return;
      setStatus(d.ok ? "Exported \"" + lib.name + "\" to " + d.path : (d.error || "Export failed."), d.ok ? "" : "err");
    });
  });
  // Accepts our own export, a bare preset array, or any JSON whose presets carry 4 bezier numbers.
  function flPresetsFrom(data) {
    const list = Array.isArray(data) ? data : (data && (data.presets || data.curves || data.items)) || [];
    const out = [];
    list.forEach((p, i) => {
      if (!p) return;
      const raw = Array.isArray(p) ? p : (p.v || p.values || p.bezier || p.curve || p.value);
      const v = Array.isArray(raw) ? raw.map(Number) : flParseValues(raw || "");
      if (flValid(v)) out.push({ name: String((p && p.name) || "Preset " + (i + 1)).slice(0, 40), v: v.map(flRound) });
    });
    return out;
  }
  $("fl-lib-import").addEventListener("click", () => {
    csEval("FT_flowImport()", (raw) => {
      const d = parse(raw);
      if (d.cancelled) return;
      if (!d.ok) { setStatus(d.error || "Import failed.", "err"); return; }
      let data;
      try { data = JSON.parse(decodeURIComponent(d.text)); } catch (e) { setStatus("That file isn't valid JSON.", "err"); return; }
      const presets = flPresetsFrom(data);
      if (!presets.length) { setStatus("No bezier presets found in that file.", "err"); return; }
      const name = String((data && data.name) || d.name || "Imported").slice(0, 40);
      flLibs.push({ name, presets }); fl.lib = flLibs.length - 1; flSaveLibs(); flSaveState(); flRenderLibs();
      setStatus("Imported " + presets.length + " preset" + (presets.length === 1 ? "" : "s") + " into \"" + name + "\".");
    });
  });

  // ---- live preview ball ----
  function flEase(v, t) {
    const cx = 3 * v[0], bx = 3 * (v[2] - v[0]) - cx, ax = 1 - cx - bx;
    const cy = 3 * v[1], by = 3 * (v[3] - v[1]) - cy, ay = 1 - cy - by;
    const X = (s) => ((ax * s + bx) * s + cx) * s;
    let lo = 0, hi = 1, s = t;
    for (let i = 0; i < 24; i++) { const x = X(s); if (Math.abs(x - t) < 1e-5) break; if (x < t) lo = s; else hi = s; s = (lo + hi) / 2; }
    return ((ay * s + by) * s + cy) * s;
  }
  let flRaf = 0, flT0 = 0;
  function flTick(now) {
    flRaf = 0;
    const tab = $("tab-flow");
    if (!tab.classList.contains("active") || document.body.classList.contains("calm")) { $("fl-ball").style.transform = ""; return; }
    if (!flT0) flT0 = now;
    const cyc = ((now - flT0) % 1700) / 1100;
    const p = flEase(fl.v, Math.min(1, cyc));
    const track = $("fl-ball").parentElement.clientWidth - 12;
    $("fl-ball").style.transform = "translateX(" + (p * track) + "px)";
    flRaf = requestAnimationFrame(flTick);
  }
  function flStartPreview() { if (!flRaf) flRaf = requestAnimationFrame(flTick); }
  document.querySelector('.tab[data-tab="flow"]').addEventListener("click", flStartPreview);
  $("set-motion").addEventListener("change", flStartPreview);

  function initFlow() { flRenderLibs(); flSyncMode(); }

  // ================= VERSION + UPDATE BANNER =================
  // update_stamp.txt holds the semver of the installed build; bump it on every update.
  let currentVersion = "1.0.0";
  const isVersion = (s) => /^\d+(\.\d+){2}$/.test(s);
  function applyVersion(v) {
    const el = $("version-current");
    if (v && isVersion(v)) { currentVersion = v; }
    if (el.textContent === currentVersion) { return; }
    el.textContent = currentVersion;
    el.classList.remove("roll"); void el.offsetWidth; el.classList.add("roll");
    const chip = $("version-button");
    chip.classList.remove("bumped"); void chip.offsetWidth; chip.classList.add("bumped");
  }

  let loadedStamp = null, pendingStamp = null;
  function showBanner(mode) {
    $("upd-text").textContent = mode === "updated"
      ? (isVersion(pendingStamp || "") ? "VAES Studio v" + pendingStamp + " is ready. Reopen it to use the new version."
                                       : "VAES Studio was just updated. Reopen it to use the new version.")
      : "VAES Studio v" + currentVersion + " — reload to refresh the panel with the latest files.";
    $("upd-reopen").textContent = mode === "updated" ? "Reopen it" : "Reload";
    $("upd-banner").hidden = false;
  }
  function hideBanner() { $("upd-banner").hidden = true; }
  function ackStamp() { if (pendingStamp) { loadedStamp = pendingStamp; pendingStamp = null; } }
  function readStamp(cb) {
    csEval("FT_updateStamp()", (raw) => { const d = parse(raw); cb(d.ok ? String(d.stamp || "") : ""); });
  }
  function checkStamp() {
    readStamp((s) => {
      if (!s) { return; }                              // engine/file not ready yet — don't nag
      if (!loadedStamp) { loadedStamp = s; applyVersion(s); return; }   // first good read establishes the baseline
      if (s !== loadedStamp) { pendingStamp = s; showBanner("updated"); }
    });
  }
  $("version-button").addEventListener("click", () => {
    if (!$("upd-banner").hidden) { hideBanner(); return; }
    showBanner("version");
  });
  // Acknowledge the build we announced so the banner can't re-fire for it, even if
  // the CEP page reload is slow or doesn't re-run init.
  $("upd-reopen").addEventListener("click", () => { ackStamp(); hideBanner(); reloadPanel(); });
  $("upd-dismiss").addEventListener("click", () => { ackStamp(); hideBanner(); });
  window.addEventListener("focus", () => { checkStamp(); if ($("tab-tracker").classList.contains("active")) { pollSelection(); } });

  // ---- engine bridge + reload ----
  // CEP keeps the ScriptPath engine in memory across page reloads, so re-eval
  // engine.jsx from disk on every load. Fall back to the known install path when
  // getSystemPath is unavailable, then verify the engine can actually see its files.
  const KNOWN_ROOT = "C:/Users/calac/AppData/Roaming/Adobe/CEP/extensions/com.vaes.studio";
  function toWinPath(p) {
    return String(p).replace(/^file:\/\/\/?/i, "").replace(/^\/([a-zA-Z])\//, (m, d) => d.toUpperCase() + ":/");
  }
  function extensionRoot() {
    try {
      if (window.__adobe_cep__ && window.__adobe_cep__.getSystemPath) {
        const p = toWinPath(decodeURIComponent(window.__adobe_cep__.getSystemPath("extension") || ""));
        if (p) { return p.replace(/[\\\/]+$/, ""); }
      }
    } catch (e) {}
    return KNOWN_ROOT;
  }
  function loadEngine(done) {
    if (!window.__adobe_cep__ || !window.__adobe_cep__.evalScript) { done(); return; }
    const root = extensionRoot();
    const bridge = root + "/jsx/engine.jsx";
    csEval("try { $.evalFile(" + JSON.stringify(bridge) + "); } catch (e) {}", () => {
      csEval("try { FT_setRoot(" + JSON.stringify(root) + "); } catch (e) {}", () => {
        csEval("FT_engineReady()", (raw) => {
          const d = parse(raw);
          if (d.ok && !d.model) { setStatus("Tracker model not found in " + d.base + ". Close & reopen the VAES Studio panel.", "err"); }
          done();
        });
      });
    });
  }
  function navigateReload() {
    const url = String(window.location.href || "");
    const hashAt = url.indexOf("#");
    const hash = hashAt >= 0 ? url.substring(hashAt) : "";
    const noHash = hashAt >= 0 ? url.substring(0, hashAt) : url;
    const qAt = noHash.indexOf("?");
    const base = qAt >= 0 ? noHash.substring(0, qAt) : noHash;
    const query = qAt >= 0 ? noHash.substring(qAt + 1).split("&") : [];
    const kept = query.filter((q) => q && !/^vaesReload=/.test(q));
    kept.push("vaesReload=" + Date.now());
    window.location.replace(base + "?" + kept.join("&") + hash);
  }
  let reloading = false;
  function reloadPanel() {
    if (reloading) return;
    reloading = true;
    const btn = $("reload-button");
    const sweep = $("reload-sweep");
    if (btn) btn.classList.add("reloading");
    if (sweep) { sweep.classList.remove("go"); void sweep.offsetWidth; sweep.classList.add("go"); }
    setTimeout(navigateReload, 520);
  }
  const reloadBtn = $("reload-button");
  if (reloadBtn) reloadBtn.addEventListener("click", reloadPanel);

  // ---- settings ----
  const SETTINGS_KEY = "vaes.settings";
  const DEFAULT_SETTINGS = { accent: "silver", custom: "#d9dbe3", motion: true };
  const SILVER = { a: [217, 219, 227], hi: [245, 246, 250], lo: [159, 163, 176], btn: [195, 198, 209] };
  const ACCENTS = [
    { id: "silver", name: "Silver", hex: "#d9dbe3" },
    { id: "ice", name: "Ice", hex: "#8fd3ff" },
    { id: "gold", name: "Gold", hex: "#e8c27a" },
    { id: "rose", name: "Rose", hex: "#f2a7c3" },
    { id: "violet", name: "Violet", hex: "#b9a2ff" },
    { id: "crimson", name: "Crimson", hex: "#ff7a85" }
  ];
  const isHex = (s) => /^#[0-9a-f]{6}$/i.test(s || "");
  const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16));
  const mix = (c, t, k) => c.map((v, i) => Math.round(v + (t[i] - v) * k));

  function loadSettings() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") || {}; } catch (e) { s = {}; }
    const out = Object.assign({}, DEFAULT_SETTINGS, s);
    if (out.accent !== "custom" && !ACCENTS.some((a) => a.id === out.accent)) out.accent = DEFAULT_SETTINGS.accent;
    if (!isHex(out.custom)) out.custom = DEFAULT_SETTINGS.custom;
    out.motion = out.motion !== false;
    return out;
  }
  let settings = loadSettings();
  function saveSettings() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }

  function accentPalette(s) {
    if (s.accent === "silver") return SILVER;
    const hex = s.accent === "custom" ? s.custom : ACCENTS.find((a) => a.id === s.accent).hex;
    const a = hexToRgb(hex);
    return { a, hi: mix(a, [255, 255, 255], 0.6), lo: mix(a, [0, 0, 0], 0.35), btn: mix(a, [255, 255, 255], 0.25) };
  }
  function applySettings() {
    const p = accentPalette(settings);
    const root = document.documentElement.style;
    root.setProperty("--a", p.a.join(","));
    root.setProperty("--a-hi", p.hi.join(","));
    root.setProperty("--a-lo", p.lo.join(","));
    root.setProperty("--a-btn", p.btn.join(","));
    document.body.classList.toggle("calm", !settings.motion);
    syncSettingsUi();
  }

  function syncSettingsUi() {
    const wrap = $("set-swatches");
    if (!wrap) return;
    if (!wrap.childElementCount) {
      ACCENTS.forEach((a) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "swatch"; b.dataset.accent = a.id;
        b.setAttribute("role", "radio"); b.title = a.name;
        b.style.setProperty("--sw", a.hex);
        b.innerHTML = '<i class="swatch-dot"></i><span></span>';
        b.querySelector("span").textContent = a.name;
        b.addEventListener("click", () => { settings.accent = a.id; saveSettings(); applySettings(); });
        wrap.appendChild(b);
      });
    }
    wrap.querySelectorAll(".swatch").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.accent === settings.accent)));
    $("set-custom").value = settings.custom;
    $("set-custom-hex").textContent = settings.custom.toUpperCase();
    $("set-custom").closest(".swatch-custom").classList.toggle("on", settings.accent === "custom");
    $("set-motion").checked = settings.motion;
  }

  function setDrawer(open) {
    $("set-drawer").hidden = !open;
    $("set-backdrop").hidden = !open;
    $("settings-button").setAttribute("aria-expanded", String(open));
    if (open) $("set-close").focus(); else $("settings-button").focus();
  }
  $("settings-button").addEventListener("click", () => setDrawer($("set-drawer").hidden));
  $("set-close").addEventListener("click", () => setDrawer(false));
  $("set-backdrop").addEventListener("click", () => setDrawer(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("set-drawer").hidden) setDrawer(false); });
  $("set-custom").addEventListener("input", (e) => {
    settings.accent = "custom"; settings.custom = e.target.value; applySettings();
  });
  $("set-custom").addEventListener("change", saveSettings);
  $("set-motion").addEventListener("change", (e) => { settings.motion = e.target.checked; saveSettings(); applySettings(); });
  $("set-reset").addEventListener("click", () => {
    settings = Object.assign({}, DEFAULT_SETTINGS); saveSettings(); applySettings(); setStatus("Settings reset to defaults.");
  });

  // ---- init ----
  applySettings();
  applyVersion();
  initFlow();
  loadEngine(() => {
    checkSetup();
    startSelectionPoll();
    checkStamp();
    setInterval(checkStamp, 20000);
  });
})();
