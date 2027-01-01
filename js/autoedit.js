// Auto Edit tab. Step 1: style cards, adding .aep styles and the selected clip count.
(function () {
  var $ = function (id) { return document.getElementById("ae-" + id); };
  if (!$("styles")) return;
  var chosen = "";
  function root() {
    return decodeURIComponent(window.__adobe_cep__.getSystemPath("extension")).replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, "");
  }
  function jsx(call, done) {
    window.__adobe_cep__.evalScript("$.evalFile(" + JSON.stringify(root() + "/jsx/autoedit.jsx") + "); " + call, done);
  }
  function say(t) { $("msg").textContent = t; }
  function cards() {
    var box = $("styles"), r = window.cep.fs.readdir(root() + "/styles");
    var files = (r.err ? [] : r.data).filter(function (f) { return /\.aep$/i.test(f); }).sort();
    box.innerHTML = files.length ? "" : "<p>No styles yet. Add one from an .aep project.</p>";
    if (files.indexOf(chosen) < 0) chosen = files[0] || "";
    files.forEach(function (f) {
      var b = document.createElement("button");
      b.textContent = f.replace(/\.aep$/i, "");
      b.className = f === chosen ? "on" : ""; b.setAttribute("aria-pressed", f === chosen);
      b.onclick = function () { chosen = f; cards(); };
      box.appendChild(b);
    });
  }
  function count() {
    if (!window.__adobe_cep__ || !$("count").offsetParent) return;
    jsx("vaesInfo()", function (res) {
      var p = res.split("|");
      $("count").textContent = p.length === 2 ? p[0] + " clips, " + p[1] + " beat markers" : "Couldn't read your comp.";
    });
  }
  $("go").onclick = function () {
    if (!window.cep) return say("Open this inside After Effects.");
    if (!chosen) return say("Add a style first.");
    say("Building your edit…"); $("go").disabled = true;
    jsx("vaesGenerate(" + JSON.stringify(root() + "/styles/" + chosen) + "," + $("intro").checked + "," + $("loop").checked + ")", function (res) {
      $("go").disabled = false; say(res.indexOf("ok:") === 0 ? res.slice(3) : res);
    });
  };
  $("add").onclick = function () {
    if (!window.cep) return say("Open this inside After Effects.");
    var r = window.cep.fs.showOpenDialogEx(false, false, "Choose a template project", "", ["aep"]);
    if (!r.data || !r.data[0]) return;
    jsx("vaesCopyStyle(" + JSON.stringify(r.data[0]) + ", " + JSON.stringify(root() + "/styles") + ")", function (res) {
      if (res.indexOf("ok:") !== 0) return say(res);
      chosen = res.slice(3); cards(); say("Style added.");
    });
  };
  document.querySelector('.tab[data-tab="autoedit"]').addEventListener("click", function () {
    if (window.cep) cards();
    setTimeout(count, 50);
  });
  setInterval(count, 1500); // only asks After Effects while this tab is showing
})();
