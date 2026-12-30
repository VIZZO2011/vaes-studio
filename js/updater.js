// VAES auto update: on open, fetch newer files from GitHub. Never writes into tracker/.
(function () {
  var BASE = "https://api.github.com/repos/VIZZO2011/vaes-studio/contents/";
  var fs = window.cep && window.cep.fs;
  if (!fs || !window.__adobe_cep__) return;
  var root = decodeURIComponent(window.__adobe_cep__.getSystemPath("extension"))
    .replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, "").replace(/\/+$/, "");
  var B64 = "Base64";

  function get(path) {
    return fetch(BASE + path + "?ref=main&t=" + Date.now(), {
      cache: "no-store",
      headers: { "Accept": "application/vnd.github.raw" }
    }).then(function (r) {
      if (!r.ok) throw new Error(path + " " + r.status);
      return r;
    });
  }
  function toB64(buf) {
    var bytes = new Uint8Array(buf), s = "";
    for (var i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return btoa(s);
  }
  function safe(p) {
    return typeof p === "string" && /^[\w .\-\/]+$/.test(p) && !/(^\/|\.\.|^\.?\/?tracker\/)/i.test(p);
  }
  function read(p) { var r = fs.readFile(root + "/" + p, B64); return r.err ? null : r.data; }
  function write(p, data) {
    var parts = p.split("/"), dir = root;
    for (var i = 0; i < parts.length - 1; i++) { dir += "/" + parts[i]; fs.makedir(dir); }
    if (fs.writeFile(root + "/" + p, data, B64).err) throw new Error("Could not write " + p);
  }
  function newer(a, b) {
    var x = String(a).split("."), y = String(b).split(".");
    for (var i = 0; i < 3; i++) { var d = (+x[i] || 0) - (+y[i] || 0); if (d) return d > 0; }
    return false;
  }
  var asked = /vaesReload=/.test(window.location.search); // the reload button was used
  function say(text, button) {
    document.getElementById("upd-text").textContent = text;
    document.getElementById("upd-reopen").textContent = button || "Reopen it";
    document.getElementById("upd-banner").hidden = false;
  }

  var here = fs.readFile(root + "/version.json");
  var current = here.err ? "0.0.0" : JSON.parse(here.data).version;

  get("version.json").then(function (r) { return r.json(); }).then(function (next) {
    if (!newer(next.version, current)) {
      if (asked) say("No newer version on GitHub. You have v" + current + ".", "Check again");
      return;
    }
    var files = next.files.filter(safe);
    // Download everything before changing anything.
    return Promise.all(files.map(function (p) {
      return get(p).then(function (r) { return r.arrayBuffer(); }).then(toB64);
    })).then(function (data) {
      var old = files.map(read);
      try {
        files.forEach(function (p, i) { write(p, data[i]); });
        write("jsx/update_stamp.txt", btoa(next.version));
        write("version.json", btoa(JSON.stringify(next)));
      } catch (e) {
        files.forEach(function (p, i) { if (old[i] !== null) fs.writeFile(root + "/" + p, old[i], B64); });
        throw e;
      }
      say("VAES Studio v" + next.version + " is installed. Reopen it to use it.");
    });
  }).catch(function (e) { console.warn("VAES update skipped:", e.message);
    if (asked) say("Couldn't update: " + e.message, "Check again"); });
})();
