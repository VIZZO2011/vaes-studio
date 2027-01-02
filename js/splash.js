// Opening screen: a streak of light runs round the logo's own ring and lights the chrome while After Effects gets ready.
// Plays every time the panel opens, not on the reload button. Click it to skip.
// The panel can load long before After Effects has a window to show it in, so the show only starts once After Effects answers quickly and steadily.
(function () {
  var box = document.getElementById("splash"); if (!box) return;
  var cv = box.querySelector("canvas"), c = cv.getContext("2d"), word = box.querySelector("p"), host = window.__adobe_cep__, test = /splash-test/.test(location.hash);
  var HID = "111111100000000001111111111111111100000011110000000111111111111111110000000001111111111111000000000000000000000001111111"; // where the letters cover the ring
  var calm = false; try { calm = JSON.parse(localStorage.getItem("vaes.settings") || "{}").motion === false; } catch (e) {}
  function gone() { if (!over) note("gone"); document.body.classList.remove("splashing"); if (box.parentNode) box.parentNode.removeChild(box); over = true; }
  var log = { at: new Date().toString(), calm: calm }, born = Date.now();
  // How long each step took, kept in the VAES folder in case the screen ever misbehaves again.
  function note(k) { log[k] = Date.now() - born; try { if (k !== "gone" || !host) return; var d = decodeURIComponent(host.getSystemPath("userData")).replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, "") + "/VAES"; window.cep.fs.makedir(d); window.cep.fs.writeFile(d + "/opening.json", JSON.stringify(log)); } catch (e) {} }
  var over = false, shown = 0; if (/vaesReload=/.test(location.search)) { over = true; return gone(); }
  document.body.classList.add("splashing");

  var logo = new Image(), lit = document.createElement("canvas"), l = lit.getContext("2d"), W = 0, H = 0, S = 1, R = 1, ox, oy;
  logo.src = "img/vaes-logo.png";
  var A = 295.5, B = 81, TILT = -0.3772, END = -0.13, PI2 = Math.PI * 2, t = 0, ang = Math.PI * 0.93, flash = -1, leave = -1, bar = 0, ready = { page: false, hole: false, host: !host };
  // A point on the logo's ring, in logo pixels from its middle.
  function ring(k) { var x = A * Math.cos(k), y = B * Math.sin(k); return [x * Math.cos(TILT) - y * Math.sin(TILT) - 1, x * Math.sin(TILT) + y * Math.cos(TILT)]; }
  function size() {
    R = Math.min(2, window.devicePixelRatio || 1); W = box.clientWidth; H = box.clientHeight; cv.width = W * R; cv.height = H * R;
    S = Math.min(W * 0.74, 330, H * 0.9) / 560; ox = W / 2; oy = H * 0.44; lit.width = 560 * S * R * 1.02 | 0; lit.height = 274 * S * R * 1.02 | 0; word.style.top = oy + 274 * S / 2 + 74 + "px";
  }
  var HEAT = [[255, 250, 244], [255, 226, 198], [255, 180, 136], [232, 96, 128], [143, 107, 184]];
  function heat(u) { var x = Math.min(3.999, Math.max(0, u) * 4), i = x | 0, f = x - i, p = HEAT[i], q = HEAT[i + 1]; return [0, 1, 2].map(function (j) { return Math.round(p[j] + (q[j] - p[j]) * f); }).join(","); }
  function soft(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function spot(g, x, y, r, a, rgb) { var q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, "rgba(" + rgb + "," + a + ")"); q.addColorStop(0.35, "rgba(" + rgb + "," + a * 0.42 + ")"); q.addColorStop(1, "rgba(" + rgb + ",0)"); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  function star(x, y, s, a) {
    c.globalAlpha = a; c.fillStyle = "#fff"; c.beginPath(); c.moveTo(x, y - s * 1.5);
    [[s, 0], [0, s * 1.5], [-s, 0], [0, -s * 1.5]].forEach(function (q) { c.quadraticCurveTo(x, y, x + q[0], y + q[1]); }); c.fill(); c.globalAlpha = 1;
  }
  // The streak: hot white at the head, cooling through peach and rose behind it. Soft light first, then the fine line on top.
  function streak(top, k, power) {
    var n = top ? 90 : 64, span = 2.5, i, big = Math.max(0.7, S * 1.7); c.lineCap = "butt";
    for (i = n; i > 0; i--) {
      var u = i / n, a = k - span * u, p = ring(a), f = Math.pow(1 - u, 1.7) * power * Math.min(1, t * 3); if (f < 0.01) continue;
      if (!top) { spot(c, ox + p[0] * S, oy + p[1] * S, (9 + 17 * (1 - u)) * big, 0.17 * f, heat(u * 1.15)); continue; }
      if (HID[Math.round(((a / PI2) % 1 + 1) % 1 * 120) % 120] === "1") continue;
      var q = ring(a + span / n * 1.04); c.strokeStyle = "rgba(" + heat(u * 1.15) + "," + f + ")"; c.lineWidth = 2.6 * (0.35 + 0.65 * (1 - u)) * big;
      c.beginPath(); c.moveTo(ox + p[0] * S, oy + p[1] * S); c.lineTo(ox + q[0] * S, oy + q[1] * S); c.stroke();
    }
  }
  // Loading bar: a ribbon of light that keeps twisting as it grows.
  function ribbon(y, fade) {
    var full = Math.min(200, W * 0.5), w = full * bar, x = ox - full / 2, i, n = 40, g = c.createLinearGradient(x, 0, x + full, 0), up = [], dn = [], big = 6.5 * (1 - soft(flash > 0 ? flash * 3 : 0));
    g.addColorStop(0, document.body.classList.contains("t-hole") ? "#8a1f22" : "#8f6bb8"); g.addColorStop(0.28, "#e86080"); g.addColorStop(0.55, "#ffb488"); g.addColorStop(0.8, "#ffe2c6"); g.addColorStop(1, "#ffffff");
    c.globalAlpha = 0.16 * fade; c.fillStyle = "#fff"; c.fillRect(x, y - 0.5, full, 1); if (w < 2) { c.globalAlpha = 1; return; }
    for (i = 0; i <= n; i++) { var u = i / n, e = Math.sin(Math.PI * u) * big; up.push([x + w * u, y + e * Math.sin(t * 5.2 + u * 1.3) - 0.8]); dn.push([x + w * u, y + e * Math.sin(t * 5.2 + 1.5 + u * 2.4) + 0.8]); }
    c.fillStyle = g; c.beginPath(); up.concat(dn.reverse()).forEach(function (p, i) { c[i ? "lineTo" : "moveTo"](p[0], p[1]); }); c.closePath();
    c.globalAlpha = 0.75 * fade; c.filter = "blur(" + 9 * R + "px)"; c.fill(); c.filter = "none"; c.globalAlpha = fade; c.fill(); c.globalAlpha = 1;
    spot(c, x + w, (up[n][1] + y) / 2, 16, 0.9 * fade * (flash > 0 ? 1 - soft(flash * 3) : 1), "255,226,198");
  }
  function draw() {
    var f = flash < 0 ? 0 : flash, burst = flash < 0 ? 0 : Math.exp(-f * 4.5) * soft(f * 14 + 0.3), on = flash < 0 ? 0 : soft(f * 4), h = ring(ang), hx = ox + h[0] * S, hy = oy + h[1] * S, fade = leave < 0 ? 1 : 1 - soft(leave * 2.6), i;
    c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, H);
    // dust, drifting very slowly
    for (i = 0; i < 46; i++) { var X = (i * 0.618 + 0.07) % 1 * W, Y = ((i * 0.7549 + 0.21 + t * 0.004 * (1 + i % 3)) % 1) * H; c.globalAlpha = (0.1 + 0.25 * (1 + Math.sin(t * 1.4 + i * 2))) * Math.min(1, t * 1.5); c.fillStyle = "#fff"; c.fillRect(X, Y, i % 6 ? 1 : 1.7, i % 6 ? 1 : 1.7); } c.globalAlpha = 1;
    c.globalCompositeOperation = "lighter";
    spot(c, ox, oy, 330 * S + 60, 0.05 * Math.min(1, t) + 0.16 * on + 0.5 * burst, "255,180,136"); spot(c, hx, hy, 150 * S + 30, 0.34 * (1 - on) * Math.min(1, t * 3), "255,190,150");
    streak(false, ang, 1 - on * 0.9);
    if (on) { c.lineWidth = 9 * S + 5; c.strokeStyle = "rgba(255,180,136," + (0.16 + 0.5 * burst) + ")"; c.beginPath(); for (i = 0; i <= 90; i++) { var r = ring(i / 90 * PI2); c[i ? "lineTo" : "moveTo"](ox + r[0] * S, oy + r[1] * S); } c.filter = "blur(" + 7 * R + "px)"; c.stroke(); c.filter = "none"; }
    c.globalCompositeOperation = "source-over";
    if (logo.complete && logo.naturalWidth) {
      // the chrome shows only where light falls on it
      var k = S * R, w = lit.width, hh = lit.height; l.globalCompositeOperation = "source-over"; l.clearRect(0, 0, w, hh);
      l.fillStyle = "rgba(255,255,255," + Math.min(1, 0.035 + 0.2 * Math.min(1, t / 1.6) + on) + ")"; l.fillRect(0, 0, w, hh); spot(l, w / 2 + h[0] * k, hh / 2 + h[1] * k, 235 * k, 1, "255,255,255");
      l.globalCompositeOperation = "source-in"; l.drawImage(logo, (w - 560 * k) / 2, (hh - 274 * k) / 2, 560 * k, 274 * k);
      l.globalCompositeOperation = "source-atop"; spot(l, w / 2 + h[0] * k, hh / 2 + h[1] * k, 150 * k, 0.5 * (1 - on), "255,170,120");
      if (flash >= 0) { var m = -0.25 + f * 2.1, g = l.createLinearGradient(w * m - hh * 0.5, 0, w * m + hh * 0.5, hh); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,246,236,.95)"); g.addColorStop(1, "rgba(255,255,255,0)"); l.fillStyle = g; l.fillRect(0, 0, w, hh); }
      c.drawImage(lit, ox - w / R / 2, oy - hh / R / 2, w / R, hh / R);
    }
    c.globalCompositeOperation = "lighter"; streak(true, ang, 1 - on);
    if (flash < 0) spot(c, hx, hy, 15 + 8 * S, 0.95 * Math.min(1, t * 3), "255,244,232");
    else { var e = ring(END), x = ox + e[0] * S, y = oy + e[1] * S, z = (10 + 16 * burst + 1.5 * Math.sin(t * 6)) * Math.max(0.75, S * 1.6); spot(c, x, y, z * 3.2, 0.5 + 0.4 * burst, "255,214,180"); star(x, y, z, 1); }
    ribbon(oy + 274 * S / 2 + 48, fade * Math.min(1, t * 2)); c.globalCompositeOperation = "source-over";
  }
  function step(dt) {
    t += dt; if (ready.host) shown += dt;
    var all = ready.page && ready.hole && ready.host, goal = Math.min(ready.page ? ready.hole ? all ? 1 : 0.86 : 0.7 : 0.4, 0.1 + t / 1.5);
    bar += (goal - bar) * Math.min(1, dt * 7); if (flash >= 0) bar = Math.min(1, bar + dt * 5);
    if (flash < 0) {
      var was = ang; ang += dt * 5.9 * soft(0.25 + t * 1.4);
      var lap = Math.ceil((was - END) / PI2) * PI2 + END; // the light always finishes at the star, top right
      if (all && shown > 1.35 && t > 1.35 && was < lap && ang >= lap) { ang = lap; flash = 0; word.textContent = "Ready"; word.classList.add("on"); }
    } else { flash += dt; if (flash > 0.8 && leave < 0) { leave = 0; box.classList.add("out"); document.body.classList.remove("splashing"); } if (leave >= 0) { leave += dt; if (leave > 0.6) return gone(); } }
    if (leave > 0.22 && document.body.classList.contains("bh")) return; // the logo has faded: only the hole is left to fly through
    try { draw(); } catch (e) { if (!log.error) log.error = String(e).slice(0, 120); } // one bad frame must never stop the show
  }
  function quit() { if (over || leave >= 0) return; leave = 0; box.classList.add("out", "quick"); document.body.classList.remove("splashing"); setTimeout(gone, 260); }
  box.onclick = quit; document.addEventListener("keydown", function () { if (!over) quit(); });
  function loaded() { if (ready.page) return; ready.page = true; setTimeout(function () { ready.hole = true; }, 60); }
  window.addEventListener("load", loaded); setTimeout(loaded, 2500); // a slow picture or video doesn't hold it up
  window.addEventListener("resize", function () { if (!over) size(); });
  // Ask After Effects something tiny until it has answered fast four times in a row: then it's open and on screen.
  var good = 0;
  function open() {
    if (ready.host || over) return; ready.host = true; note("open");
    if (t > 2.5) { t = bar = 0; ang = Math.PI * 0.93; } // it was hidden until now, so start from the top
    if (calm) setTimeout(quit, 1100);
  }
  function ask() {
    if (ready.host || over) return; var sent = Date.now();
    host.evalScript("1", function () { if (!log.answer) note("answer"); good = Date.now() - sent < 160 ? good + 1 : 0; if (good >= 4) return open(); setTimeout(ask, 180); });
  }
  if (host && !test) { ask(); setTimeout(open, 60000); setTimeout(function () { if (!over && flash < 0 && !ready.host) word.textContent = "Loading... click to skip"; }, 8000); } else if (host) ready.host = true;
  size(); window.vaesSplash = { step: step, ready: ready };
  if (calm) { box.classList.add("calm"); flash = 1; bar = 1; word.textContent = ""; logo.onload = draw; draw(); if (ready.host) setTimeout(quit, 900); return; }
  if (test) return;
  // After Effects can load the panel before it has given it any size: nothing plays until there is something to play in.
  // If it stops handing out frames, a plain timer carries on, and a few seconds after After Effects is ready the panel opens whatever happens.
  var last = 0, seen = 0;
  function tick(now) {
    if (over) return; if (box.clientWidth !== W || box.clientHeight !== H) size();
    if (W < 40 || H < 40) { last = 0; return; }
    var d = last ? Math.max(0, now - last) : 0; last = now; if (ready.host) seen += Math.min(d, 250);
    if (seen > 9000) return quit(); if (d) step(Math.min(0.045, d / 1000));
  }
  var frame = performance.now(); (function loop() { if (over) return; frame = performance.now(); tick(frame); requestAnimationFrame(loop); })();
  var spare = setInterval(function () { if (over) return clearInterval(spare); if (!document.hidden && performance.now() - frame > 300) tick(performance.now()); }, 33);
})();
