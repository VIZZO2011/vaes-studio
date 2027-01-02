// Home: a black hole. Each pixel's light path is traced once; after that only the disc texture turns.
(function () {
  var cv = document.getElementById("hm-hole"); if (!cv) return;
  var W = 340, H = 212, c = cv.getContext("2d"), IN = 2.75, OUT = 7.7, ROWS = 96, TURN = 1024;
  cv.width = W; cv.height = H;
  var img = c.createImageData(W, H), px = img.data, hits = null, last = -100, small = document.createElement("canvas");
  small.width = W / 8; small.height = H / 8;
  // Streaky gas: fine rings, long smears.
  var tex = new Float32Array(ROWS * TURN), seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  [[30, 5, 0.5], [60, 11, 0.32], [14, 3, 0.35], [90, 26, 0.16]].forEach(function (o) {
    var nr = o[0], na = o[1], g = [], i, j;
    for (i = 0; i < (nr + 2) * na; i++) g.push(rnd());
    for (i = 0; i < ROWS; i++) for (j = 0; j < TURN; j++) {
      var y = i / ROWS * nr, x = j / TURN * na, r = y | 0, a = x | 0, b = (a + 1) % na, fy = y - r, fx = x - a;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      tex[i * TURN + j] += o[2] * ((g[r * na + a] * (1 - fx) + g[r * na + b] * fx) * (1 - fy) + (g[(r + 1) * na + a] * (1 - fx) + g[(r + 1) * na + b] * fx) * fy);
    }
  });
  var tone = [[0, 255, 246, 232], [0.16, 255, 214, 168], [0.36, 255, 150, 104], [0.58, 232, 96, 128], [0.8, 150, 92, 178], [1, 70, 60, 110]];
  function colour(u) {
    for (var i = 1; i < tone.length - 1 && u > tone[i][0]; i++);
    var a = tone[i - 1], b = tone[i], f = Math.min(1, (u - a[0]) / (b[0] - a[0]));
    return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f];
  }
  function trace() {
    var out = [], tilt = 0.165, roll = -0.2, D = 17, k = 0.00305;
    var cy = D * Math.sin(tilt), cz = -D * Math.cos(tilt), st = Math.sin(tilt), ct = Math.cos(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
    for (var j = 0; j < H; j++) for (var i = 0; i < W; i++) {
      var sx = (i - W / 2) * k, sy = -(j - H * 0.49) * k, a = sx * cr - sy * sr, b = sx * sr + sy * cr;
      var vx = a, vy = -st + b * ct, vz = ct + b * st, n = Math.sqrt(vx * vx + vy * vy + vz * vz);
      vx /= n; vy /= n; vz /= n;
      var x = 0, y = cy, z = cz, hx = y * vz - z * vy, hy = z * vx - x * vz, hz = x * vy - y * vx, h2 = hx * hx + hy * hy + hz * hz, found = 0, cross = 0;
      if (h2 > 90) continue; // passes well outside the disc
      for (var s = 0; s < 260; s++) {
        var r2 = x * x + y * y + z * z, r = Math.sqrt(r2);
        if (r < 1.02 || (r > 18 && s > 20)) break;
        var dt = Math.min(0.5, 0.055 * r), g = -1.5 * h2 / (r2 * r2 * r) * dt, oy = y, ox = x, oz = z;
        vx += x * g; vy += y * g; vz += z * g; x += vx * dt; y += vy * dt; z += vz * dt;
        if (oy * y < 0) {
          if (++cross > 2 || (cross > 1 && h2 < 7.9)) break;
          var f = oy / (oy - y), qx = ox + (x - ox) * f, qz = oz + (z - oz) * f, R = Math.sqrt(qx * qx + qz * qz);
          if (R > IN && R < OUT) {
            var u = (R - IN) / (OUT - IN), co = colour(u), swing = 1 + 0.42 * (-qx / R), edge = Math.min(1, u * 14) * Math.min(1, (1 - u) * 3);
            var lum = Math.pow(1 - u, 1.25) * edge * swing * swing * (cross > 1 ? 0.42 : 1) * 1.9;
            out.push((j * W + i) * 4, Math.min(ROWS - 1, u * ROWS | 0), ((Math.atan2(qz, qx) / 6.2832 + 1) * TURN) & 1023, co[0] * lum, co[1] * lum, co[2] * lum);
            found = 1; break; // the disc hides what is behind it
          }
        }
      }
    }
    hits = new Float32Array(out);
  }
  function star(t, front) {
    var a = t / 9000 * 6.2832 % 6.2832; if ((Math.sin(a) > 0) !== front) return;
    var x = Math.cos(a) * 146, y = Math.sin(a) * 30, s = 9 + 4 * Math.sin(a), X = W / 2 + x * 0.98 + y * 0.2, Y = H * 0.49 - x * 0.2 + y * 0.98;
    c.fillStyle = "#fff"; c.beginPath(); c.moveTo(X, Y - s * 1.5);
    [[s, 0], [0, s * 1.5], [-s, 0], [0, -s * 1.5]].forEach(function (q) { c.quadraticCurveTo(X, Y, X + q[0], Y + q[1]); });
    c.fill();
  }
  function draw(t) {
    if (!hits) return;
    var i, n = px.length, shift = [];
    for (i = 0; i < n; i += 4) { px[i] = px[i + 1] = px[i + 2] = 0; px[i + 3] = 255; }
    for (i = 0; i < ROWS; i++) shift.push(t * 0.42 / Math.pow(IN + (OUT - IN) * i / ROWS, 1.5));
    for (i = 0; i < hits.length; i += 6) {
      var row = hits[i + 1], v = tex[row * TURN + ((hits[i + 2] + shift[row]) & 1023)]; v = v * v * 1.55;
      var o = hits[i]; px[o] += hits[i + 3] * v; px[o + 1] += hits[i + 4] * v; px[o + 2] += hits[i + 5] * v;
    }
    c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.putImageData(img, 0, 0);
    // soft glow: a tiny copy stretched back over the picture
    var q = small.getContext("2d"); q.drawImage(cv, 0, 0, small.width, small.height);
    c.globalCompositeOperation = "lighter"; c.globalAlpha = 0.5; c.imageSmoothingEnabled = true; c.drawImage(small, 0, 0, W, H);
    for (i = 0; i < 26; i++) {
      var X = (i * 0.6180 + 0.07) % 1 * W, Y = (i * 0.7549 + 0.21) % 1 * H, e = (X - W / 2) / 165, d = (Y - H / 2) / 70;
      if (e * e + d * d < 1) continue;
      c.globalAlpha = 0.25 + 0.35 * (1 + Math.sin(t / 900 + i * 2)); c.fillStyle = "#fff"; c.fillRect(X, Y, i % 5 ? 1 : 1.6, i % 5 ? 1 : 1.6);
    }
    c.globalAlpha = 1; star(t, Math.sin(t / 9000 * 6.2832) > 0); c.globalCompositeOperation = "source-over";
  }
  window.vaesHole = draw; // for previews
  setTimeout(function () {
    if (cv.offsetParent) { trace(); draw(0); }
    (function loop(t) {
      if (t && cv.offsetParent && t - last > 40 && !/\b(calm|rest|covered)\b/.test(document.body.className)) { last = t; if (!hits) trace(); draw(t); }
      requestAnimationFrame(loop);
    })(0);
  }, 30);
})();
