// Clips: a saved library, plus "Track then clip" for long videos.
(function () {
  var $ = function (id) { return document.getElementById("cl-" + id); };
  if (!$("list")) return;
  var cep = window.cep, host = window.__adobe_cep__, video = $("video"), lib = [], timer = 0;
  function sys(k) { return decodeURIComponent(host.getSystemPath(k)).replace(/^file:\/+(?=[A-Za-z]:)/, "").replace(/^file:\/\//, ""); }
  var dir = host ? sys("userData") + "/VAES" : "", store = dir + "/library";
  if (cep && host) {
    cep.fs.makedir(dir);
    var r = cep.fs.readFile(dir + "/clips.json");
    if (!r.err) try { lib = JSON.parse(r.data); } catch (e) {}
  }
  function say(t) { $("msg").textContent = t; }
  function url(p) { return "file:///" + encodeURI(p.replace(/^\//, "")).replace(/#/g, "%23").replace(/\?/g, "%3F"); }
  function time(t) { return Math.floor(t / 60) + ":" + ("0" + Math.floor(t % 60)).slice(-2); }
  function save() { if (cep && cep.fs.writeFile(dir + "/clips.json", JSON.stringify(lib)).err) say("Couldn't save your library."); }
  function ae(fn, data, done) { host.evalScript("(" + fn + ")(" + JSON.stringify(data) + ")", done); }
  // Copy into VAES's own folder, so deleting the original changes nothing.
  function keep(src, done) {
    var name = src.split(/[\\/]/).pop(), dst = store + "/" + Date.now() + "-" + name;
    say("Saving " + name + "…");
    ae("function(a){var f=new Folder(a.dir);if(!f.exists)f.create();return String(new File(a.src).copy(a.dst));}", { dir: store, src: src, dst: dst }, function (res) {
      if (res !== "true") return say("Couldn't copy " + name);
      done(dst, name);
    });
  }
  function choose(many) { var r = cep.fs.showOpenDialogEx(many, false, "Choose video", "", ["mp4", "mov", "m4v", "webm", "avi", "mkv"]); return r.data || []; }
  function thumb(clip) {
    var v = document.createElement("video"); v.muted = true;
    v.onloadeddata = function () { v.currentTime = Math.min(1, v.duration / 2); };
    v.onseeked = function () {
      var c = document.createElement("canvas"); c.width = 160; c.height = 90;
      c.getContext("2d").drawImage(v, 0, 0, 160, 90);
      try { clip.img = c.toDataURL("image/jpeg", 0.6); save(); show(); } catch (e) {}
      v.onseeked = null; v.removeAttribute("src"); v.load();
    };
    v.src = url(clip.file);
  }
  function button(parent, text, fn) {
    var b = document.createElement("button"); b.className = "mini"; b.textContent = text; b.onclick = fn; parent.appendChild(b); return b;
  }
  function show() {
    var list = $("list"); list.innerHTML = lib.length ? "" : "<p class=\"cl-empty\"><b>No clips yet</b>Add some and they stay here, even if you delete the originals.</p>";
    lib.forEach(function (c, i) {
      var card = document.createElement("div"), img = document.createElement(c.img ? "img" : "i"), label = document.createElement("span");
      if (c.img) img.src = c.img;
      label.textContent = c.name + (c.b ? "  " + time(c.a) + "–" + time(c.b) : "");
      card.appendChild(img); card.appendChild(label);
      button(card, "Play", function () {
        video.hidden = false; video.src = url(c.file);
        video.onloadedmetadata = function () { video.currentTime = c.a || 0; video.play(); };
        video.ontimeupdate = function () { if (c.b && video.currentTime >= c.b) { video.pause(); video.hidden = true; } };
        video.onended = function () { video.hidden = true; };
        video.onerror = function () { video.hidden = true; say("This format can't play here. To AE still works."); };
        video.scrollIntoView();
      });
      button(card, "To AE", function () { send(c); });
      var del = button(card, "✕", function () {
        if (del.textContent === "✕") { del.textContent = "Delete?"; return; }
        lib.splice(i, 1);
        if (c.file.indexOf(store) === 0 && !lib.some(function (x) { return x.file === c.file; })) cep.fs.deleteFile(c.file);
        save(); show();
      });
      list.appendChild(card);
    });
  }
  function send(c) {
    ae("function(c){try{var p=app.project,it=null;for(var i=1;i<=p.numItems;i++){var x=p.item(i);if(x.file&&x.file.fsName===new File(c.file).fsName)it=x;}" +
      "app.beginUndoGroup('VAES clip');if(!it)it=p.importFile(new ImportOptions(new File(c.file)));var m=p.activeItem;" +
      "if(!(m instanceof CompItem)){m=p.items.addComp('VAES clips',it.width,it.height,1,Math.max(it.duration,1),it.frameRate||30);m.openInViewer();}" +
      "var a=c.a||0,len=(c.b||it.duration)-a,l=m.layers.add(it);l.startTime=m.time-a;l.inPoint=m.time;l.outPoint=m.time+len;" +
      "if(c.path&&c.path.length){var n=m.layers.addNull(),T=[],V=[];n.name='VAES track';for(var k=0;k<c.path.length;k++){var q=c.path[k];T.push(l.startTime+q[0]);V.push([m.width/2+(q[1]-.5)*it.width,m.height/2+(q[2]-.5)*it.height]);}" +
      "n.property('ADBE Transform Group').property('ADBE Position').setValuesAtTimes(T,V);n.inPoint=l.inPoint;n.outPoint=l.outPoint;}" +
      "app.endUndoGroup();return 'ok';}catch(e){return e.toString();}}", c, function (res) {
      say(res === "ok" ? "Added to your comp." : "After Effects: " + res);
    });
  }
  function run(file, job, done) {
    var out = dir + "/scan.json", root = sys("extension"), args = [root + "/tracker/.venv/Scripts/pythonw.exe", root + "/py/clips.py", file, out];
    if (job) { cep.fs.writeFile(dir + "/job.json", JSON.stringify(job)); args.push(dir + "/job.json"); }
    cep.fs.writeFile(out, '{"state":"run","message":"Starting"}');
    if (cep.process.createProcess.apply(cep.process, args).err) return say("Click Set up Tracker on the Tracker tab first.");
    $("long").disabled = true; clearInterval(timer);
    timer = setInterval(function () {
      var d; try { d = JSON.parse(cep.fs.readFile(out).data); } catch (e) { return; }
      if (d.state === "run") return say(d.message);
      clearInterval(timer); $("long").disabled = false;
      if (d.state === "error") return say(d.message);
      done(d);
    }, 1000);
  }
  $("add").onclick = function () {
    var files = choose(true);
    (function next(i) {
      if (i >= files.length) return files.length && say("Saved to your library.");
      keep(files[i], function (dst, name) {
        var c = { file: dst, name: name, a: 0 };
        lib.unshift(c); save(); show(); thumb(c); next(i + 1);
      });
    })(0);
  };
  $("long").onclick = function () {
    var src = choose(false)[0]; if (!src) return;
    $("people").innerHTML = "";
    keep(src, function (file, name) {
      run(file, null, function (d) {
        say(d.people.length ? "Who should I track? Click a face." : "No faces found.");
        d.people.forEach(function (p) {
          var b = button($("people"), "", function () {
            $("people").innerHTML = "";
            run(file, p, function (t) {
              p.cuts.forEach(function (cut, k) { lib.unshift({ file: file, name: name, a: cut[0], b: cut[1], path: t.paths[k], img: "data:image/jpeg;base64," + p.img }); });
              save(); show(); say(p.cuts.length + " tracked clips saved."); $("tab-lib").click();
            });
          });
          b.innerHTML = '<img src="data:image/jpeg;base64,' + p.img + '" alt="Person">';
        });
      });
    });
  };
  function view(track) {
    $("lib").hidden = track; $("track").hidden = !track; video.pause(); video.hidden = true;
    $("tab-lib").className = track ? "" : "on"; $("tab-track").className = track ? "on" : "";
  }
  $("tab-lib").onclick = function () { view(false); };
  $("tab-track").onclick = function () { view(true); };
  show();
})();
