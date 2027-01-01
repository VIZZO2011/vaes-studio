// Home: greeting, profile picture, time in After Effects and day streak.
(function () {
  var $ = function (id) { return document.getElementById("hm-" + id); };
  if (!$("week")) return;
  var cep = window.cep, host = window.__adobe_cep__, data = { days: {}, pfp: "" }, last = Date.now(), dir = "";
  if (cep && host) {
    dir = decodeURIComponent(host.getSystemPath("userData")).replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, "") + "/VAES";
    cep.fs.makedir(dir);
    var r = cep.fs.readFile(dir + "/home.json");
    if (!r.err) try { data = JSON.parse(r.data); } catch (e) {}
  }
  function save() { if (dir) cep.fs.writeFile(dir + "/home.json", JSON.stringify(data)); }
  function key(d) { return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function ago(n) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; }
  function hm(s) { return Math.floor(s / 3600) + "h " + ("0" + Math.floor(s / 60) % 60).slice(-2) + "m"; }
  function used(d) { return (data.days[key(d)] || 0) >= 60; }
  function picture() {
    if (!data.pfp) return;
    var moving = /\.(mp4|webm|mov|m4v)$/i.test(data.pfp), el = document.createElement(moving ? "video" : "img");
    if (moving) { el.muted = el.loop = el.autoplay = true; } else el.alt = "";
    el.src = "file:///" + encodeURI(data.pfp.replace(/^\//, "")).replace(/#/g, "%23").replace(/\?/g, "%3F");
    $("pfp").innerHTML = ""; $("pfp").appendChild(el);
  }
  function render() {
    var now = new Date(), h = now.getHours();
    $("hi").textContent = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    $("date").textContent = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
    $("time").textContent = hm(data.days[key(now)] || 0);
    var total = 0; for (var k in data.days) total += data.days[k];
    $("total").textContent = hm(total) + " all time"; document.documentElement.style.setProperty("--fed", (0.78 + 0.34 * Math.min(1, (data.days[key(now)] || 0) / 14400)).toFixed(2)); // the black hole brightens up to 4 hours in
    var streak = 0, i = used(now) ? 0 : 1; while (used(ago(i++))) streak++;
    $("streak").textContent = streak + " day streak";
    var best = 0, run = 0, count = 0, wk = 0;
    for (var back = 730; back >= 0; back--) { if (used(ago(back))) { run++; count++; best = Math.max(best, run); } else run = 0; }
    for (var w = (now.getDay() + 6) % 7; w >= 0; w--) wk += data.days[key(ago(w))] || 0;
    $("stats").innerHTML = [[hm(wk), "this week"], [best, "best streak"], [count, "days used"]].map(function (x) { return "<div><b>" + x[0] + "</b><small>" + x[1] + "</small></div>"; }).join("");
    var monday = (now.getDay() + 6) % 7, week = $("week"); week.innerHTML = "";
    for (var n = 0; n < 7; n++) {
      var d = ago(monday - n), c = document.createElement("div");
      c.className = (used(d) ? "done" : "") + (n === monday ? " today" : "");
      c.innerHTML = "<b>" + d.getDate() + "</b><small>" + "MTWTFSS"[n] + "</small>";
      week.appendChild(c);
    }
  }
  function tick() {
    var gap = (Date.now() - last) / 1000; last = Date.now();
    if (host && gap < 150) { var k = key(new Date()); data.days[k] = (data.days[k] || 0) + gap; save(); } // long gaps mean sleep
    render();
  }
  $("pfp").onclick = function () {
    var r = cep.fs.showOpenDialogEx(false, false, "Choose a picture", "", ["png", "jpg", "jpeg", "gif", "webp", "mp4", "webm"]);
    var src = r.data && r.data[0]; if (!src) return;
    var dst = dir + "/pfp-" + Date.now() + src.slice(src.lastIndexOf("."));
    host.evalScript("(function(a){return String(new File(a[0]).copy(a[1]));})(" + JSON.stringify([src, dst]) + ")", function (res) {
      if (res !== "true") { $("msg").textContent = "Couldn't save that picture."; return; }
      if (data.pfp) cep.fs.deleteFile(data.pfp);
      data.pfp = dst; save(); picture();
    });
  };
  $("go").onclick = function () { document.querySelector('.tab[data-tab="tracker"]').click(); };
  window.vaesHome = function (d) { data = d; render(); picture(); }; // for previews
  render(); picture(); setInterval(tick, 30000); window.addEventListener("beforeunload", tick);
  document.querySelectorAll(".tab").forEach(function (t) { t.addEventListener("click", function () { document.body.setAttribute("data-at", t.getAttribute("data-tab")); }); });
})();
