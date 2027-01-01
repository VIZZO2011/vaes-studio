// The Theme choice in Settings: the same panel in other materials. "hole" is the one you start with, "classic" is the original look.
(function () {
  var KEY = "vaes.theme", body = document.body, LIST = [
    { id: "hole", name: "Black hole" }, { id: "classic", name: "VAES" }, { id: "prism", name: "Prism" }, { id: "blood", name: "Blood" }, { id: "gold", name: "Gold" }, { id: "moss", name: "Moss" }, { id: "silver", name: "Silver", lit: true }, { id: "copy", name: "Photocopy", lit: true }];
  // Colours for the parts drawn on canvases: accent, faint, ink, deep accent, and the four stops of the Smoothing streak.
  var INK = {
    classic: ["#ffb488", "#ffffff66", "#fff", "#e86080"],
    hole: ["#ffa068", "#ffe0c459", "#fff6ee", "#e24a3e", ["#68161e", "#e8603f", "#fff0dc", "#ffb884"]],
    prism: ["#c4ffe2", "#ffffff66", "#fff", "#ff96be", ["#ffd9a8", "#ff9fc0", "#c9ffe8", "#fff6b0"]], blood: ["#ff5a50", "#ffd0cc59", "#fff", "#c40a1a", ["#5d000c", "#e2242a", "#ff8a80", "#ffd9d4"]],
    gold: ["#ecc46e", "#f6e6c066", "#fff8e6", "#b07a2a", ["#6d4a14", "#d9ae55", "#fff3cf", "#ecc46e"]], moss: ["#c4e868", "#e6f4c866", "#fbffe6", "#609e48", ["#2c5a30", "#a9d255", "#f4ffd0", "#c4e868"]],
    silver: ["#ff7d58", "#14151859", "#141518", "#e24268", ["#9a9da5", "#2a2b30", "#0b0b0c", "#4b4e55"]], copy: ["#ff3f93", "#0000004d", "#000", "#ff3f93", ["#000", "#000", "#000", "#ff3f93"]] };
  var now = "hole", had = "";
  try { now = localStorage.getItem(KEY) || now; } catch (e) {}
  if (!INK[now]) now = "hole";
  function cute() { if (body.classList.contains("mimi")) return true; try { return !window.vaesMimi && localStorage.getItem("vaes.mimi") === "1"; } catch (e) { return false; } }
  // Mimi has its own colours, so a theme steps aside while it's on.
  function sync() {
    had.split(" ").forEach(function (c) { if (c) body.classList.remove(c); });
    var t = LIST.filter(function (x) { return x.id === now; })[0], off = now === "classic" || cute();
    had = off ? "" : "themed bh t-" + now + (t.lit ? " lit" : ""); had.split(" ").forEach(function (c) { if (c) body.classList.add(c); });
    api.ink = INK[off ? "classic" : now]; api.streak = api.ink[4] || null; api.lit = !off && !!t.lit; face();
  }
  function face() { Array.prototype.forEach.call(document.querySelectorAll("#set-themes button"), function (b) { var on = b.getAttribute("data-t") === now && !body.classList.contains("mimi"); b.setAttribute("aria-checked", on); }); }
  function set(id, from) {
    if (!INK[id]) id = "hole"; now = id; try { localStorage.setItem(KEY, id); } catch (e) {}
    function flip() { if (body.classList.contains("mimi") && window.vaesMimi) window.vaesMimi.set(false); sync(); window.dispatchEvent(new Event("resize")); }
    if (!from || body.classList.contains("calm")) return flip();
    // the new material spreads out from the one you pressed
    var r = from.getBoundingClientRect(), w = document.createElement("div"); w.className = "th-pour th-" + id; w.style.setProperty("--x", r.left + r.width / 2 + "px"); w.style.setProperty("--y", r.top + 22 + "px"); body.appendChild(w);
    setTimeout(flip, 400); setTimeout(function () { w.classList.add("gone"); }, 450); setTimeout(function () { w.remove(); }, 850);
  }
  var api = window.vaesTheme = { set: set, sync: sync, list: LIST, now: function () { return now; } };
  sync();
  document.addEventListener("DOMContentLoaded", function () {
    var box = document.getElementById("set-themes"); if (!box) return;
    LIST.forEach(function (t) { var b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("data-t", t.id); b.innerHTML = '<i class="th-' + t.id + '" aria-hidden="true"><u></u></i><span>' + t.name + "</span>"; b.onclick = function () { if (now !== t.id || body.classList.contains("mimi")) set(t.id, b); }; box.appendChild(b); });
    document.getElementById("set-reset").addEventListener("click", function () { if (now !== "hole") set("hole"); });
    sync();
  });
})();
