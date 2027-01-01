// Mimi: an optional look for VAES. Jelly cats and strawberry milk. Nothing here runs unless it's switched on in Settings.
(function () {
  var KEY = "vaes.mimi", on = false, n = 0, body = document.body;
  try { on = localStorage.getItem(KEY) === "1"; } catch (e) {}
  // Jelly flavours: light middle, colour, edge, face
  var FLAVOUR = { berry: ["#ffd9df", "#ff9db3", "#ec6489", "#5e1a33"], peach: ["#ffe9d2", "#ffc192", "#f28f5c", "#63281a"], melon: ["#eefad6", "#c3e59a", "#86bd62", "#2f4a22"], lemon: ["#fff8d4", "#ffe588", "#eebb45", "#5b3d12"], caramel: ["#ffeed8", "#efc394", "#cf9059", "#4d2a17"], cocoa: ["#f3d9c8", "#c99a80", "#9b6650", "#3b1d14"] };
  var BODY = "M30 148C13 126 20 86 43 63C40 45 42 29 50 19Q56 12 63 18C72 25 80 34 87 39Q100 35.500 113 39C120 34 128 25 137 18Q144 12 150 19C158 29 160 45 157 63C180 86 187 126 170 148Q160 165 100 165Q40 165 30 148Z";
  var HEAD = "M14 62C9 47 12 33 20 27C16 17 17 8 21 5Q25 2 30 7L41 17Q50 15 59 17L70 7Q75 2 79 5C83 8 84 17 80 27C88 33 91 47 86 62Q78 82 50 82Q22 82 14 62Z";
  function grad(id, f) {
    return '<radialGradient id="' + id + 'a" cx=".5" cy=".78" r=".78"><stop offset="0" stop-color="' + f[0] + '"/><stop offset=".45" stop-color="' + f[1] + '"/><stop offset="1" stop-color="' + f[2] + '"/></radialGradient><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter><filter id="' + id + 's" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>';
  }
  function face(f, x1, x2, y, k, plain) { // two bead eyes, a small w, warm cheeks
    var m = (x1 + x2) / 2;
    return '<g fill="#ff4f7d" opacity=".34"><ellipse cx="' + (x1 - 13 * k) + '" cy="' + (y + 12 * k) + '" rx="' + 9 * k + '" ry="' + 5.5 * k + '"/><ellipse cx="' + (x2 + 13 * k) + '" cy="' + (y + 12 * k) + '" rx="' + 9 * k + '" ry="' + 5.5 * k + '"/></g>' +
      '<g class="mi-eyes"><g fill="' + f[3] + '"><ellipse cx="' + x1 + '" cy="' + y + '" rx="' + 5.6 * k + '" ry="' + 7 * k + '"/><ellipse cx="' + x2 + '" cy="' + y + '" rx="' + 5.6 * k + '" ry="' + 7 * k + '"/></g><g fill="#fff"><circle cx="' + (x1 + 2 * k) + '" cy="' + (y - 2.6 * k) + '" r="' + 2.1 * k + '"/><circle cx="' + (x2 + 2 * k) + '" cy="' + (y - 2.6 * k) + '" r="' + 2.1 * k + '"/></g></g>' + (plain ? "" :
      '<path d="M' + (m - 8 * k) + " " + (y + 8 * k) + "q" + 4 * k + " " + 6 * k + " " + 8 * k + " 0q" + 4 * k + " " + 6 * k + " " + 8 * k + ' 0" fill="none" stroke="' + f[3] + '" stroke-width="' + 2.6 * k + '" stroke-linecap="round"/>');
  }
  function cat(name, plate) {
    var f = FLAVOUR[name], id = "mi" + (++n);
    return '<svg viewBox="-8 0 222 ' + (plate ? 190 : 172) + '" aria-hidden="true"><defs>' + grad(id, f) + '<clipPath id="' + id + 'c"><path d="' + BODY + '"/></clipPath></defs>' +
      (plate ? '<ellipse cx="100" cy="172" rx="98" ry="15" fill="#e9a3b2" opacity=".45" filter="url(#' + id + 'b)"/><ellipse cx="100" cy="165" rx="97" ry="17" fill="#fff"/><ellipse cx="100" cy="163" rx="97" ry="16" fill="#fffaf8" stroke="#ffc2cf" stroke-width="2.500"/><ellipse cx="100" cy="162" rx="78" ry="10.500" fill="#ffe3e8"/><ellipse cx="100" cy="161" rx="66" ry="7.500" fill="' + f[1] + '" opacity=".75"/>' : "") +
      '<g class="mi-jelly"><path class="mi-tail" d="M160 149C190 155 203 134 193 118C187 108 190 99 199 96" fill="none" stroke="' + f[1] + '" stroke-width="14" stroke-linecap="round"/><path class="mi-tail" d="M172 147C190 146 196 131 189 119C184 110 186 101 194 95" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"/>' +
      '<path d="' + BODY + '" fill="url(#' + id + 'a)"/><g clip-path="url(#' + id + 'c)">' +
      '<path d="' + BODY + '" fill="none" stroke="' + f[2] + '" stroke-width="15" opacity=".5" filter="url(#' + id + 'b)"/>' +
      '<ellipse cx="100" cy="153" rx="62" ry="13" fill="#fff" opacity=".62" filter="url(#' + id + 'b)"/>' +
      '<g fill="' + f[0] + '" opacity=".75" filter="url(#' + id + 's)"><path d="M53 48C51 38 52 30 56 26C62 31 68 37 73 42Z"/><path d="M147 48C149 38 148 30 144 26C138 31 132 37 127 42Z"/></g>' +
      '<ellipse cx="100" cy="54" rx="36" ry="8" fill="#fff" opacity=".5" filter="url(#' + id + 's)"/></g>' +
      '<g fill="#fff"><circle cx="48" cy="124" r="3.600" opacity=".55"/><circle cx="57" cy="137" r="2.200" opacity=".6"/><circle cx="151" cy="118" r="2.600" opacity=".6"/><circle cx="143" cy="136" r="4" opacity=".42"/><circle cx="154" cy="131" r="1.700" opacity=".6"/></g>' +
      '<path d="M34 112C32 98 36 86 45 75" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".88"/><circle cx="36.500" cy="125" r="3.400" fill="#fff" opacity=".85"/><path d="M165 128C168 117 167 107 163 98" fill="none" stroke="#fff" stroke-width="3.500" stroke-linecap="round" opacity=".45"/>' +
      '<g fill="none" stroke="' + f[2] + '" stroke-width="2.600" stroke-linecap="round" opacity=".75"><path d="M66 163C64 152 86 152 85 164"/><path d="M115 164C114 152 136 152 134 163"/></g>' + face(f, 74, 126, 86, 1) + "</g></svg>";
  }
  // Jelly dogs: soft square head, ears that flop over the sides, a muzzle and a tongue.
  var DOG = "M30 148C14 128 20 92 42 68C50 46 74 36 100 36C126 36 150 46 158 68C180 92 186 128 170 148Q160 165 100 165Q40 165 30 148Z";
  var EAR = "M56 47C40 38 22 48 16 70C10 92 14 112 26 115C40 118 48 100 52 84C55 70 62 58 56 47Z";
  function snout(f, x, y, k) {
    return '<ellipse cx="' + x + '" cy="' + (y + 5 * k) + '" rx="' + 21 * k + '" ry="' + 14.5 * k + '" fill="#fff" opacity=".6"/><path d="M' + (x - 5.5 * k) + " " + (y + 11 * k) + "v" + 6 * k + "a" + 5.5 * k + " " + 6.5 * k + " 0 0 0 " + 11 * k + " 0v" + -6 * k + 'z" fill="#ff7f9e"/><path d="M' + (x - 10 * k) + " " + (y + 6 * k) + "q" + 5 * k + " " + 7 * k + " " + 10 * k + " 0q" + 5 * k + " " + 7 * k + " " + 10 * k + ' 0" fill="none" stroke="' + f[3] + '" stroke-width="' + 2.6 * k + '" stroke-linecap="round"/><path d="M' + (x - 7 * k) + " " + (y - 3 * k) + "q" + 7 * k + " " + -5 * k + " " + 14 * k + " 0q" + -1 * k + " " + 8.5 * k + " " + -7 * k + " " + 8.5 * k + "q" + -6 * k + " 0 " + -7 * k + " " + -8.5 * k + 'z" fill="' + f[3] + '"/>';
  }
  function plateOf(id, f) { return '<ellipse cx="100" cy="172" rx="98" ry="15" fill="#e9a3b2" opacity=".45" filter="url(#' + id + 'b)"/><ellipse cx="100" cy="165" rx="97" ry="17" fill="#fff"/><ellipse cx="100" cy="163" rx="97" ry="16" fill="#fffaf8" stroke="#ffc2cf" stroke-width="2.500"/><ellipse cx="100" cy="162" rx="78" ry="10.500" fill="#ffe3e8"/><ellipse cx="100" cy="161" rx="66" ry="7.500" fill="' + f[1] + '" opacity=".75"/>'; }
  function dog(name, plate) {
    var f = FLAVOUR[name], id = "mi" + (++n), ear = '<path d="' + EAR + '" fill="' + f[2] + '" opacity=".94"/><path d="M24 74C20 86 20 96 24 103" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".6"/>';
    return '<svg viewBox="-8 0 222 ' + (plate ? 190 : 172) + '" aria-hidden="true"><defs>' + grad(id, f) + '<clipPath id="' + id + 'c"><path d="' + DOG + '"/></clipPath></defs>' + (plate ? plateOf(id, f) : "") +
      '<g class="mi-jelly"><path class="mi-wag" d="M168 134C182 130 192 118 193 104" fill="none" stroke="' + f[1] + '" stroke-width="15" stroke-linecap="round"/><path d="' + DOG + '" fill="url(#' + id + 'a)"/><g clip-path="url(#' + id + 'c)"><path d="' + DOG + '" fill="none" stroke="' + f[2] + '" stroke-width="15" opacity=".5" filter="url(#' + id + 'b)"/><ellipse cx="100" cy="153" rx="62" ry="13" fill="#fff" opacity=".62" filter="url(#' + id + 'b)"/><ellipse cx="100" cy="50" rx="34" ry="7" fill="#fff" opacity=".5" filter="url(#' + id + 's)"/></g>' +
      '<g fill="#fff"><circle cx="44" cy="132" r="3.600" opacity=".6"/><circle cx="54" cy="143" r="2.200" opacity=".6"/><circle cx="153" cy="128" r="3.800" opacity=".45"/><circle cx="145" cy="141" r="2.200" opacity=".6"/></g>' + ear + '<g transform="matrix(-1 0 0 1 200 0)">' + ear + "</g>" +
      '<g fill="none" stroke="' + f[2] + '" stroke-width="2.600" stroke-linecap="round" opacity=".75"><path d="M66 163C64 152 86 152 85 164"/><path d="M115 164C114 152 136 152 134 163"/></g>' + face(f, 75, 125, 78, 1, true) + snout(f, 100, 88, 0.92) + "</g></svg>";
  }
  function pup(name) {
    var f = FLAVOUR[name], id = "mi" + (++n), ear = '<path d="M27 16C15 10 5 20 4 36C3 50 8 58 14 57C22 56 25 45 27 35C29 27 32 21 27 16Z" fill="' + f[2] + '"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 86" aria-hidden="true"><defs>' + grad(id, f) + '</defs><path d="M14 52C12 24 30 11 50 11C70 11 88 24 86 52C84 72 70 82 50 82C30 82 16 72 14 52Z" fill="url(#' + id + 'a)" stroke="' + f[2] + '" stroke-opacity=".55" stroke-width="2"/><ellipse cx="50" cy="19" rx="17" ry="3.600" fill="#fff" opacity=".55"/>' + ear + '<g transform="matrix(-1 0 0 1 100 0)">' + ear + "</g>" + face(f, 35, 65, 42, 0.86, true) + snout(f, 50, 53, 0.78) + "</svg>";
  }
  function head(name) {
    var f = FLAVOUR[name], id = "mi" + (++n);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 86" aria-hidden="true"><defs>' + grad(id, f) + '</defs><path d="' + HEAD + '" fill="url(#' + id + 'a)" stroke="' + f[2] + '" stroke-opacity=".55" stroke-width="2"/><path d="M19 50C18 42 21 36 26 31" fill="none" stroke="#fff" stroke-width="4.500" stroke-linecap="round" opacity=".9"/><ellipse cx="50" cy="25" rx="17" ry="3.600" fill="#fff" opacity=".55"/>' + face(f, 36, 64, 47, 0.86) + "</svg>";
  }
  var built = false, hero = null, $ = function (q) { return document.querySelector(q); };
  function el(cls, html) { var d = document.createElement("div"); d.className = cls; d.setAttribute("aria-hidden", "true"); d.innerHTML = html || ""; return d; }
  function calm() { return body.classList.contains("calm"); }
  function build() {
    if (built) return; built = true;
    ["berry", "peach", "melon", "lemon"].forEach(function (k) { body.style.setProperty("--mi-" + k, 'url("data:image/svg+xml,' + encodeURIComponent(head(k)) + '")'); });
    ["caramel", "cocoa"].forEach(function (k) { body.style.setProperty("--mi-" + k, 'url("data:image/svg+xml,' + encodeURIComponent(pup(k)) + '")'); });
    var sky = el("mi-sky"); // pets floating behind everything: [flavour, left %, top %, size, lean, seconds]
    [["peach", 86, 17, 70, 14, 7], ["caramel", -6, 38, 80, -12, 9], ["lemon", 82, 52, 84, 10, 8], ["melon", -7, 66, 84, -9, 10], ["cocoa", 83, 80, 82, 9, 7.5]].forEach(function (c) {
      var d = el("", /^c/.test(c[0]) ? dog(c[0]) : cat(c[0])); d.style.cssText = "left:" + c[1] + "%;top:" + c[2] + "%;width:" + c[3] + "px;--lean:" + c[4] + "deg;animation-duration:" + c[5] + "s;animation-delay:-" + c[5] / 2 + "s"; sky.appendChild(d);
    });
    body.insertBefore(sky, document.getElementById("app"));
    hero = el("mi-hero", cat("berry", true)); var hole = $(".hole"); if (hole) hole.insertBefore(hero, hole.firstChild);
    var turn = 0; hero.title = "Press me"; hero.onclick = function () { // each press swaps the pet while it is squashed flat
      var who = [["cat", "berry"], ["dog", "caramel"], ["cat", "melon"], ["dog", "cocoa"], ["cat", "peach"], ["cat", "lemon"]][++turn % 6], now = hero; squish(hero);
      setTimeout(function () { var t = document.createElement("div"); t.innerHTML = who[0] === "cat" ? cat(who[1], true) : dog(who[1], true); var a = now.querySelector("svg"), b = t.firstChild; if (!calm()) b.querySelector(".mi-jelly").style.animationDelay = "-.13s"; now.replaceChild(b, a); }, calm() ? 0 : 130);
    };
    var star = $(".nv-star"); if (star) star.appendChild(el("mi-big", cat("berry", true)));
    document.addEventListener("mousemove", function (e) {
      if (!on || !hero.offsetParent) return; var r = hero.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, d = Math.max(60, Math.sqrt(x * x + y * y));
      hero.querySelector(".mi-eyes").style.transform = "translate(" + (x / d * 4).toFixed(1) + "px," + (y / d * 3.5).toFixed(1) + "px)";
    });
    document.addEventListener("pointerdown", function (e) { // a few hearts where you press
      if (!on || calm()) return;
      for (var i = 0; i < 3; i++) { var h = el("mi-heart"); h.style.cssText = "left:" + e.clientX + "px;top:" + e.clientY + "px;--x:" + (i - 1) * 20 + "px;--r:" + (i - 1) * 24 + "deg;--s:" + (i === 1 ? 1 : 0.7) + ";animation-delay:" + i * 40 + "ms"; h.addEventListener("animationend", function () { this.remove(); }); body.appendChild(h); }
    });
  }
  function squish(d) { if (calm()) return; d.classList.remove("squish"); void d.offsetWidth; d.classList.add("squish"); }
  // While the loading screen is up, a cat waits there instead of the chrome logo.
  function waiting() { var s = document.getElementById("splash"); if (s && !s.querySelector(".mi-wait")) s.appendChild(el("mi-wait", cat("berry", true) + "<i></i><i></i><i></i><i></i>")); }
  function set(v, from) {
    on = v; try { localStorage.setItem(KEY, v ? "1" : "0"); } catch (e) {}
    function flip() { if (v) build(); body.classList.toggle("mimi", v); if (window.vaesTheme) window.vaesTheme.sync(); window.dispatchEvent(new Event("resize")); }
    if (!from || calm()) return flip();
    // the new look pours out of the switch
    var r = from.getBoundingClientRect(), w = el("mi-pour" + (v ? "" : " back")); w.style.setProperty("--x", r.left + r.width / 2 + "px"); w.style.setProperty("--y", r.top + r.height / 2 + "px"); body.appendChild(w);
    setTimeout(flip, 430); setTimeout(function () { w.classList.add("gone"); if (v && hero) squish(hero); }, 480); setTimeout(function () { w.remove(); }, 900);
  }
  if (on) { build(); body.classList.add("mimi"); if (window.vaesTheme) window.vaesTheme.sync(); waiting(); }
  var sw = document.getElementById("set-mimi");
  if (sw) { sw.checked = on; sw.onchange = function () { set(this.checked, this); }; $(".mi-row i").innerHTML = head("berry"); document.getElementById("set-reset").addEventListener("click", function () { if (on) { sw.checked = false; set(false, sw); } }); }
  window.vaesMimi = { cat: cat, head: head, dog: dog, pup: pup, set: function (v) { if (sw) sw.checked = v; set(v); } };
})();
