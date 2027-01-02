// Light-streak fill for the Smoothing bar. Drawing only: the slider itself is unchanged.
(function () {
  var input = document.getElementById("tr-smooth"); if (!input) return;
  var shell = input.parentNode, cv = document.createElement("canvas"), c = cv.getContext("2d");
  cv.className = "streak"; cv.setAttribute("aria-hidden", "true"); shell.insertBefore(cv, input);
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  function draw(ms) {
    var W = shell.clientWidth, H = 44, d = window.devicePixelRatio || 1;
    if (!W) return;
    if (cv.width !== Math.round(W * d)) { cv.width = Math.round(W * d); cv.height = H * d; }
    var still = reduce.matches || document.body.classList.contains("calm");
    var p = (still ? 0 : ms) / 2000 * Math.PI * 2;
    var frac = (input.value - input.min) / (input.max - input.min), end = 6.5 + (W - 13) * frac;
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
    var cute = document.body.classList.contains("mimi"), th = window.vaesTheme || {}, own = !cute && th.streak;
    c.shadowBlur = 0; c.fillStyle = cute ? "rgba(207,53,96,.18)" : th.lit ? "rgba(0,0,0,.16)" : "rgba(255,255,255,.14)"; c.fillRect(0, H / 2 - 1, W, 2);
    var top = [], bot = [];
    for (var i = 0; i <= 60; i++) {
      var u = i / 30 - 1, k = 1 - u * u, x = end * i / 60;
      var y = H / 2 + Math.sin(p + u * 2) * 5 * k;
      var w = 1.2 + 5 * Math.pow(k, .7) * Math.abs(Math.cos(p / 2 + u * 1.3 * Math.sin(p)));
      top.push([x, y - w]); bot.unshift([x, y + w]);
    }
    var g = c.createLinearGradient(0, 0, end || 1, 0);
    (cute ? ["#ffc59a", "#ff9db3", "#f4718f", "#ec5a82"] : own || ["#8c7f78", "#fff", "#fff", "#ffd9b8"]).forEach(function (q, i) { g.addColorStop([0, .35, .75, 1][i], q); });
    // Glow from three see-through layers: canvas blur is slow.
    (cute ? [[2.6, .2, "#ff9db3"], [1.7, .35, "#ff9db3"], [1, 1, g]] : own ? [[3.2, .12, own[1]], [1.9, .26, own[2]], [1, 1, g]] : [[3.2, .12, "#999"], [1.9, .3, "#ddd"], [1, 1, g]]).forEach(function (l) {
      c.globalAlpha = l[1]; c.fillStyle = l[2]; c.beginPath();
      top.concat(bot).forEach(function (q, n) {
        var i = n <= 60 ? n : 121 - n, mid = (top[i][1] + bot[60 - i][1]) / 2;
        c[n ? "lineTo" : "moveTo"](q[0], mid + (q[1] - mid) * l[0]);
      });
      c.closePath(); c.fill();
    });
    c.globalAlpha = 1;
  }
  window.vaesStreak = draw; // used to record previews
  (function loop(ms) { if (!/\b(rest|covered)\b/.test(document.body.className)) draw(ms || 0); requestAnimationFrame(loop); })();
})();
