"""Word timestamps with faster-whisper, in its own Python 3.12 so the tracker is untouched."""
import json, os, subprocess, sys
from pathlib import Path
media, out = sys.argv[1], Path(sys.argv[2])
base = out.parent; boot = base / "boot"; env = base / "whisper-env"; win = os.name == "nt"

def save(**d):
    tmp = out.with_suffix(".tmp"); tmp.write_text(json.dumps(d)); os.replace(tmp, out)

def exe(folder, name):
    return folder / ("Scripts" if win else "bin") / (name + (".exe" if win else ""))

def run(*cmd):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, errors="replace", creationflags=0x08000000 if win else 0)
    if r.returncode: raise RuntimeError((r.stderr or r.stdout).strip()[-300:])

try:
    if "--run" in sys.argv:
        from faster_whisper import WhisperModel
        save(state="run", message="Loading the speech model (downloads the first time)")
        model = WhisperModel("small", device="cpu", compute_type="int8", download_root=str(base / "models"))
        save(state="run", message="Listening to your clip")
        segments, _ = model.transcribe(media, word_timestamps=True)
        save(state="done", words=[{"word": w.word.strip(), "start": w.start, "end": w.end} for s in segments for w in (s.words or [])])
    else:
        ready = env / "ready"
        if not ready.exists():
            save(state="run", message="Setting up captions (first time only, a few minutes)")
            run(sys.executable, "-m", "venv", boot)
            run(exe(boot, "python"), "-m", "pip", "install", "uv")
            run(exe(boot, "uv"), "venv", "--clear", "--python", "3.12", env)
            run(exe(boot, "uv"), "pip", "install", "--python", exe(env, "python"), "faster-whisper")
            ready.write_text("ok")
        run(exe(env, "python"), __file__, media, out, "--run")
except Exception as e:
    save(state="error", message=str(e))
