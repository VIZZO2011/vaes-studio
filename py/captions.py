"""Word times for part of a clip, using faster-whisper in its own Python 3.12 so the tracker is untouched.
Usage: captions.py MEDIA OUT FROM TO [--run]"""
import json, os, subprocess, sys
from pathlib import Path
media, out, begin, finish = sys.argv[1], Path(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4])
base = out.parent; boot = base / "boot"; env = base / "whisper-env"; win = os.name == "nt"
SETUP, AUDIO = "2", "av==18.0.0"  # raise SETUP whenever the installed parts change

def save(**d):
    tmp = out.with_suffix(".tmp"); tmp.write_text(json.dumps(d))
    for _ in range(20):  # the panel may be reading the file at this moment
        try: return os.replace(tmp, out)
        except PermissionError:
            import time; time.sleep(0.1)

def exe(folder, name):
    return folder / ("Scripts" if win else "bin") / (name + (".exe" if win else ""))

def run(step, *cmd):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, errors="replace", creationflags=0x08000000 if win else 0)
    if r.returncode: raise RuntimeError(step + ": " + ((r.stderr or r.stdout).strip()[-300:] or "stopped with code %s" % r.returncode))

try:
    if "--run" in sys.argv:
        save(state="run", message="Loading the speech model. The first time it downloads")
        import av
        real_open = av.open  # PyAV 19 dropped an option that faster-whisper 1.2.1 still passes
        av.open = lambda *a, metadata_errors=None, **k: real_open(*a, **k)
        from faster_whisper import WhisperModel
        from faster_whisper.audio import decode_audio
        model = WhisperModel("small", device="cpu", compute_type="int8", download_root=str(base / "models"))
        save(state="run", message="Listening", percent=0)
        audio = decode_audio(media, sampling_rate=16000)[int(begin * 16000):int(finish * 16000)]
        if not len(audio): raise RuntimeError("that clip has no sound in the part you're using")
        words, total = [], len(audio) / 16000
        segments, _ = model.transcribe(audio, word_timestamps=True, condition_on_previous_text=False)
        for s in segments:
            words += [{"word": w.word.strip(), "start": begin + float(w.start), "end": begin + float(w.end)} for w in (s.words or []) if w.word.strip()]
            save(state="run", message="Listening", percent=min(99, round(100 * s.end / total)))
        save(state="done", words=words)
    else:
        ready = env / "ready"
        if ready.exists() and ready.read_text().strip() != SETUP:  # set up by an older VAES: swap the one broken part
            save(state="run", message="Fixing the speech tool, one time only")
            try: run("Repair", exe(boot, "uv"), "pip", "install", "--python", exe(env, "python"), AUDIO); ready.write_text(SETUP)
            except Exception: pass  # offline: the stand-in above still lets it listen
        if not ready.exists():
            first = "Setting up, first time only"
            save(state="run", message=first + " (1 of 4)"); run("Setup step 1", sys.executable, "-m", "venv", boot)
            save(state="run", message=first + " (2 of 4)"); run("Setup step 2", exe(boot, "python"), "-m", "pip", "install", "uv")
            save(state="run", message=first + " (3 of 4)"); run("Setup step 3", exe(boot, "uv"), "venv", "--clear", "--python", "3.12", env)
            save(state="run", message=first + " (4 of 4)"); run("Setup step 4", exe(boot, "uv"), "pip", "install", "--python", exe(env, "python"), "faster-whisper==1.2.1", AUDIO)
            ready.write_text(SETUP)
        run("Listening", exe(env, "python"), __file__, media, out, begin, finish, "--run")
except Exception as e:
    save(state="error", message=str(e) or type(e).__name__)
