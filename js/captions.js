// Captions tab. Step 1: test words stand in for Whisper.
(function () {
  var $ = function (id) { return document.getElementById("cap-" + id); };
  if (!$("list")) return;
  var captions = [];
  function testWords() { // same shape Whisper's word timestamps will be turned into
    return "This is a test of VAES captions. Each word has its own time, so you can fix any mistakes.".split(" ")
      .map(function (w, i) { return { word: w, start: i * 0.35, end: i * 0.35 + 0.33 }; });
  }
  function group(words, per) {
    var out = [], cur = [];
    words.forEach(function (w, i) {
      cur.push(w);
      if (cur.length === per || /[.!?]$/.test(w.word) || i === words.length - 1) {
        out.push({ text: cur.map(function (x) { return x.word; }).join(" "), start: cur[0].start, end: w.end });
        cur = [];
      }
    });
    return out;
  }
  function show() {
    var list = $("list"); list.innerHTML = "";
    captions.forEach(function (c, i) {
      var row = document.createElement("div"), time = document.createElement("small"), text = document.createElement("input"), del = document.createElement("button");
      time.textContent = c.start.toFixed(1) + "s";
      text.type = "text"; text.value = c.text; text.setAttribute("aria-label", "Caption " + (i + 1));
      text.oninput = function () { c.text = text.value; };
      del.className = "mini"; del.textContent = "✕"; del.title = "Delete caption";
      del.onclick = function () { captions.splice(i, 1); show(); };
      row.appendChild(time); row.appendChild(text); row.appendChild(del); list.appendChild(row);
    });
    $("add").disabled = !captions.length;
  }
  $("generate").onclick = function () {
    captions = group(testWords(), +$("words").value);
    show(); $("msg").textContent = captions.length + " test captions. Edit them, then add to the timeline.";
  };
  $("add").onclick = function () {
    var host = window.__adobe_cep__;
    if (!host) { $("msg").textContent = "Open this inside After Effects to add layers."; return; }
    var root = decodeURIComponent(host.getSystemPath("extension")).replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, "");
    var data = JSON.stringify({ style: $("style").value, captions: captions.filter(function (c) { return c.text.trim(); }) })
      .replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    $("add").disabled = true;
    host.evalScript("$.evalFile(" + JSON.stringify(root + "/jsx/captions.jsx") + "); vaesAddCaptions(" + data + ")", function (res) {
      $("add").disabled = false;
      $("msg").textContent = res.indexOf("ok:") === 0 ? "Added " + res.slice(3) + " text layers." : "After Effects: " + res;
    });
  };
  show();
})();
