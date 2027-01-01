// Hears the small beats in a song: kicks, snares and hats. Your own taps are the cuts; these are where the flashes go.
(function (out) {
  // d: samples of one channel, rate: samples per second. Answers [{t: seconds, s: how hard it hits, 0 to 1}]
  function small(d, rate) {
    var hop = Math.round(rate / 200), n = Math.floor(d.length / hop), bands = [[], [], []], low = 0, mid = 0, a1 = 1 - Math.exp(-6.2832 * 150 / rate), a2 = 1 - Math.exp(-6.2832 * 2500 / rate), i, j, b;
    for (i = 0; i < n; i++) {
      var e = [0, 0, 0];
      for (j = i * hop; j < (i + 1) * hop; j++) { var x = d[j]; low += a1 * (x - low); mid += a2 * (x - mid); var m = mid - low, h = x - mid; e[0] += low * low; e[1] += m * m; e[2] += h * h; }
      for (b = 0; b < 3; b++) bands[b].push(Math.sqrt(e[b] / hop));
    }
    // Each band counts by how suddenly it jumps, compared with how loud that band usually is.
    var hit = new Float32Array(n), W = [1, 1, 0.8];
    for (b = 0; b < 3; b++) {
      var l = bands[b], sort = l.slice().sort(function (p, q) { return p - q; }), loud = sort[Math.floor(n * 0.9)] || 0; if (loud < 1e-4) continue;
      for (i = 4; i < n; i++) { var before = (l[i - 2] + l[i - 3] + l[i - 4]) / 3, now = Math.max(l[i], l[i + 1] || 0), up = Math.log(1 + 12 * now / loud) - Math.log(1 + 12 * before / loud); if (up > 0) hit[i] += W[b] * up; }
    }
    // A beat is a jump that stands out from the half second around it.
    var got = [], R = 50, sum = 0, sq = [], top = 0;
    for (i = 0; i < n; i++) { sq.push(sum); sum += hit[i]; } sq.push(sum);
    for (i = 4; i < n - 1; i++) {
      if (hit[i] < 0.35) continue; var best = true; for (j = Math.max(0, i - 9); j <= Math.min(n - 1, i + 9); j++) if (hit[j] > hit[i] || hit[j] === hit[i] && j < i) { best = false; break; }
      var p = Math.max(0, i - R), q = Math.min(n, i + R), mean = (sq[q] - sq[p]) / (q - p); if (!best || hit[i] < mean * 2.2 + 0.1) continue;
      for (j = i; j > i - 5 && hit[j - 1] > hit[i] * 0.5; j--) {} // back to where it starts
      got.push({ t: j * hop / rate, s: hit[i] }); top = Math.max(top, hit[i]);
    }
    got.forEach(function (g) { g.s = g.s / top; }); return got;
  }
  out.vaesListen = small;
})(typeof module === "object" && module.exports ? module.exports : window);
