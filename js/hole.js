// Home: a slowly spinning chrome black hole with one orbiting star.
(function () {
  var cv = document.getElementById("hm-hole"); if (!cv) return;
  var c = cv.getContext("2d"), X = 170, Y = 110, R = 64, TAU = Math.PI * 2, last = -100;
  var d = window.devicePixelRatio || 1; cv.width = 340 * d; cv.height = 220 * d;
  var tones = ["#fff", "#ffe2b8", "#ffa94d", "#f4663a", "#d9489a", "#8b5fd6", "#55555f", "#1c1c22"];
  function band(i, from, to, t) {
    var rx = R * 1.08 + i * 3.1;
    c.strokeStyle = tones[Math.floor(i / 3.2) % 8]; c.globalAlpha = Math.max(.08, 1 - i / 27);
    c.setLineDash([60 + i * 7 % 50, 6 + i * 5 % 17]); c.lineDashOffset = -t * (.05 - i * .0012) - i * 31;
    c.beginPath(); c.ellipse(X, Y + 6, rx, rx * .2, -.12, from, to); c.stroke();
  }
  function star(t, front) {
    var a = t / 6000 * TAU % TAU; if ((Math.sin(a) > 0) !== front) return;
    var x = Math.cos(a) * 148, y = Math.sin(a) * 36, s = 9 + 3 * Math.sin(a);
    var px = X + x * .993 + y * .12, py = Y + 6 - x * .12 + y * .993;
    c.globalAlpha = 1; c.fillStyle = "#14151a"; c.beginPath(); c.moveTo(px, py - s);
    [[s, 0], [0, s], [-s, 0], [0, -s]].forEach(function (q) { c.quadraticCurveTo(px, py, px + q[0], py + q[1]); });
    c.fill();
  }
  function draw(t) {
    var i; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, 340, 220); c.lineWidth = 2.2; c.lineCap = "round";
    for (i = 0; i < 24; i++) band(i, Math.PI, TAU, t);
    star(t, false);
    c.setLineDash([]); c.globalAlpha = 1; c.fillStyle = "#000"; c.beginPath(); c.arc(X, Y, R, 0, TAU); c.fill();
    for (i = 0; i < 12; i++) { // light bent over the top
      c.strokeStyle = tones[Math.floor(i / 1.7) % 8]; c.globalAlpha = 1 - i / 13; c.beginPath();
      c.arc(X, Y + i * .5, R + 1 + i * 2.1, Math.PI * 1.02, Math.PI * 1.98); c.stroke();
    }
    c.globalAlpha = .5; c.strokeStyle = "#ffcfa8"; c.beginPath(); c.arc(X, Y, R + 1, .15 * Math.PI, .85 * Math.PI); c.stroke();
    for (i = 0; i < 24; i++) band(i, 0, Math.PI, t);
    c.setLineDash([]); c.lineWidth = 1; c.strokeStyle = "#fff"; c.globalAlpha = .9;
    c.beginPath(); c.arc(X, Y, R - 4, Math.PI * .95, Math.PI * 2.05); c.stroke(); // photon ring
    for (i = 0; i < 70; i++) { // dust riding the disc
      var a = i * 2.4 + t * (.0005 + (i % 7) * .00006), rx = R * 1.15 + i * 13 % 75;
      if (Math.sin(a) < 0 && rx * Math.abs(Math.cos(a)) < R) continue;
      var x = Math.cos(a) * rx, y = Math.sin(a) * rx * .2;
      c.globalAlpha = .9; c.fillStyle = tones[2 + i % 6]; c.fillRect(X + x + y * .12, Y + 6 - x * .12 + y, 1.6 + i % 3 * .6, 1.6);
    }
    [[38, 34], [300, 30], [52, 186], [292, 180], [96, 16], [255, 205], [18, 110], [322, 96]].forEach(function (q, n) {
      var s = 2 + 3 * Math.max(0, Math.sin(t / 500 + n * 1.7));
      c.globalAlpha = .7; c.fillStyle = "#2a2b33"; c.fillRect(q[0] - s, q[1] - .5, s * 2, 1); c.fillRect(q[0] - .5, q[1] - s, 1, s * 2);
    });
    star(t, true); c.globalAlpha = 1;
  }
  window.vaesHole = draw; // for previews
  (function loop(t) {
    t = t || 0;
    if (cv.offsetParent && t - last > 32) { last = t; draw(document.body.classList.contains("calm") ? 0 : t); }
    requestAnimationFrame(loop);
  })();
})();
