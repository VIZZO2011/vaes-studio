// Captions: listen to the selected layer, then add fading text layers.
(function () {
  var $ = function (id) { return document.getElementById("cap-" + id); };
  if (!$("generate")) return;
  function say(t) { $("msg").textContent = t; }
  function sys(k) { return decodeURIComponent(window.__adobe_cep__.getSystemPath(k)).replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, ""); }
  function jsx(call, done) { window.__adobe_cep__.evalScript("$.evalFile(" + JSON.stringify(sys("extension") + "/jsx/captions.jsx") + "); " + call, done); }
  function end(t) { say(t); $("generate").disabled = false; }
  function group(words, per) {
    var out = [], cur = [];
    words.forEach(function (w, i) {
      cur.push(w);
      var pause = words[i + 1] && words[i + 1].start - w.end > 0.6;
      if (cur.length === per || pause || /[.!?]$/.test(w.word) || i === words.length - 1) {
        out.push({ text: cur.map(function (x) { return x.word; }).join(" "), start: cur[0].start, end: w.end });
        cur = [];
      }
    });
    return out;
  }
  function add(src, words) {
    // source time -> comp time, keeping only what the layer actually plays
    var heard = words.map(function (w) { return { word: w.word, start: src.start + w.start * src.rate, end: src.start + w.end * src.rate }; })
      .filter(function (w) { return w.end > src.in && w.start < src.out; });
    if (!heard.length) return end("I couldn't hear any speech in that part of the clip.");
    var data = JSON.stringify({ comp: src.comp, style: $("style").value, captions: group(heard, +$("words").value) })
      .replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    jsx("vaesAddCaptions(" + data + ")", function (res) {
      end(res.indexOf("ok:") === 0 ? "Added " + res.slice(3) + " captions." : "After Effects: " + res);
    });
  }
  $("generate").onclick = function () {
    if (!window.cep) return say("Open this inside After Effects.");
    $("generate").disabled = true;
    jsx("vaesCaptionSource()", function (res) {
      var p = res.split("|");
      if (p[0] !== "ok") return end(res);
      var src = { comp: +p[1], start: +p[2], in: +p[3], out: +p[4], rate: +p[5] / 100 };
      var cep = window.cep, dir = sys("userData") + "/VAES", out = dir + "/captions.json";
      cep.fs.makedir(dir); cep.fs.writeFile(out, '{"state":"run","message":"Starting"}');
      var run = cep.process.createProcess(sys("extension") + "/tracker/.venv/Scripts/pythonw.exe", sys("extension") + "/py/captions.py", p[6], out);
      if (run.err) return end("Click Set up Tracker on the Tracker tab first, then try again.");
      var timer = setInterval(function () {
        var d; try { d = JSON.parse(cep.fs.readFile(out).data); } catch (e) { return; }
        if (d.state === "run") return say(d.message + "…");
        clearInterval(timer);
        if (d.state === "error") return end("Captions failed: " + d.message);
        add(src, d.words);
      }, 1000);
    });
  };
})();
