"""Tells the Music player when After Effects is making sound, and controls the Spotify app.
Usage: music.py FOLDER   (only what Windows already has is used, nothing is installed)
Reads FOLDER/ctl.json, written by the panel, and answers in FOLDER/state.json. Stops by itself when the panel closes."""
import ctypes as C, json, os, sys, time
from ctypes import wintypes as W
HERE = sys.argv[1]; CTL, OUT, SAFE = (os.path.join(HERE, n) for n in ("ctl.json", "state.json", "spotify-volume.json"))
LOUD, HOLD = 0.0008, 0.6  # louder than this counts as sound; this long quiet counts as paused

class GUID(C.Structure):
    _fields_ = [("a", W.DWORD), ("b", W.WORD), ("c", W.WORD), ("d", C.c_ubyte * 8)]
def guid(s):
    g = GUID(); ole.CLSIDFromString("{%s}" % s, C.byref(g)); return g
ole, k32, u32 = C.OleDLL("ole32"), C.WinDLL("kernel32", use_last_error=True), C.WinDLL("user32")
k32.OpenProcess.restype = k32.CreateMutexW.restype = W.HANDLE
k32.QueryFullProcessImageNameW.argtypes = [W.HANDLE, W.DWORD, W.LPWSTR, C.POINTER(W.DWORD)]; k32.CloseHandle.argtypes = [W.HANDLE]
u32.PostMessageW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM]

class Com:
    """A COM object called by the position of its methods."""
    def __init__(self, p): self.p = p
    def call(self, n, *args):
        table = C.cast(C.cast(self.p, C.POINTER(C.c_void_p))[0], C.POINTER(C.c_void_p))
        types = [C.c_float if isinstance(a, C.c_float) else C.c_uint if isinstance(a, int) else C.c_void_p for a in args]
        hr = C.WINFUNCTYPE(C.c_long, C.c_void_p, *types)(table[n])(self.p, *[a if isinstance(a, (int, C.c_float)) or a is None else C.cast(a, C.c_void_p) for a in args])
        if hr < 0: raise OSError("0x%08X" % (hr & 0xFFFFFFFF))
    def get(self, n, *args):
        p = C.c_void_p(); self.call(n, *args, C.byref(p)); return Com(p.value)
    def ask(self, iid): return self.get(0, C.byref(iid))
    def __del__(self):
        try:
            if self.p: C.WINFUNCTYPE(C.c_ulong, C.c_void_p)(C.cast(C.cast(self.p, C.POINTER(C.c_void_p))[0], C.POINTER(C.c_void_p))[2])(self.p)
        except Exception: pass

def name(pid):
    h = k32.OpenProcess(0x1000, False, pid)
    if not h: return ""
    b, n = C.create_unicode_buffer(520), W.DWORD(520); ok = k32.QueryFullProcessImageNameW(h, 0, b, C.byref(n)); k32.CloseHandle(h)
    return os.path.basename(b.value).lower() if ok else ""

def sessions():
    """Every app playing through any speaker or headphones: [(program, meter, volume)]"""
    out, devices = [], Com(make()).get(3, 0, 1)
    n = C.c_uint(); devices.call(3, C.byref(n))
    for i in range(n.value):
        try:
            found = devices.get(4, i).get(3, C.byref(MANAGER), 23, None).get(5); m = C.c_int(); found.call(3, C.byref(m))
        except OSError: continue
        for j in range(m.value):
            try:
                s = found.get(4, j); pid = W.DWORD(); s.ask(CONTROL).call(14, C.byref(pid)); who = name(pid.value)
                if who.startswith("afterfx") or who == "spotify.exe": out.append((who, s.ask(METER), s.ask(VOLUME)))
            except OSError: pass
    return out
def make():
    p = C.c_void_p(); ole.CoCreateInstance(C.byref(CLS), None, 23, C.byref(ENUM), C.byref(p)); return p.value

def spotify():
    """The Spotify window and what it says: "Artist - Song" while playing, just "Spotify" when paused."""
    hit = []
    @C.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)
    def each(h, _):
        n = u32.GetWindowTextLengthW(h)
        if n and u32.IsWindowVisible(h):
            pid = W.DWORD(); u32.GetWindowThreadProcessId(h, C.byref(pid))
            if name(pid.value) == "spotify.exe":
                b = C.create_unicode_buffer(n + 1); u32.GetWindowTextW(h, b, n + 1); hit.append((h, b.value)); return False
        return True
    u32.EnumWindows(each, 0); return hit[0] if hit else (None, "")

def write(path, d):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f: json.dump(d, f)
    for _ in range(10):
        try: return os.replace(tmp, path)
        except PermissionError: time.sleep(0.01)  # the panel is reading it right now
def read(path):
    try:
        with open(path, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return None

def main():
    global CLS, ENUM, MANAGER, CONTROL, METER, VOLUME
    k32.SetLastError(0); lock = k32.CreateMutexW(None, False, "VAES-music-helper")
    if C.get_last_error() == 183: return  # one is already running
    ole.CoInitializeEx(None, 0)
    CLS, ENUM, MANAGER, CONTROL, METER, VOLUME = map(guid, ("BCDE0395-E52F-467C-8E3D-C4579291692E", "A95664D2-9614-4F35-A746-DE8DB63617E6", "77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F",
        "BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D", "C02216F6-8C67-4B5B-9D00-D008E73E0064", "87CE5498-68D6-44E5-9215-6DA47EF883D8"))
    ctl, seen, done = {}, 0, None
    apps, fresh, heard, sent, sent_at, now_f, win, title, looked = [], 0, 0, None, 0, 1.0, None, "", 0
    left = read(SAFE); base = left.get("v") if left else None  # Spotify was still turned down when this last stopped
    def volumes(v):
        for who, _, vol in apps:
            if who == "spotify.exe":
                try: vol.call(3, C.c_float(max(0.0, min(1.0, v))), None)
                except OSError: pass
    try:
        while True:
            t = time.time()
            try: m = os.stat(CTL).st_mtime
            except OSError: m = 0
            if t - m > 20: break  # the panel closed
            if m != seen: seen = m; ctl = read(CTL) or ctl
            if t - fresh > 1:
                fresh = t
                try: apps = sessions()
                except OSError: apps = []
            peak = 0.0
            for who, meter, _ in apps:
                if who.startswith("afterfx"):
                    v = C.c_float()
                    try: meter.call(3, C.byref(v)); peak = max(peak, v.value)
                    except OSError: fresh = 0
            if peak > LOUD: heard = t
            ae, mine = t - heard < HOLD, ctl.get("mode") == "spotify"
            if mine and t - looked > 0.5: looked = t; win, title = spotify()
            # a button press in the panel
            if ctl.get("n") != done:
                first = done is None; done = ctl.get("n"); cmd = ctl.get("cmd"); key = {"play": 14, "next": 11, "prev": 12}.get(cmd)
                if first: pass
                elif key and win: u32.PostMessageW(win, 0x319, win, key << 16); looked = t - 0.35
                elif cmd == "open": os.startfile("spotify:")
                elif cmd == "vol": base = float(ctl.get("vol", 1)); volumes(base * now_f)
            # Spotify itself is turned down here; the panel does its own songs
            goal = float(ctl.get("duck", 0.15)) if mine and ctl.get("on", True) and ae else 1.0
            if base is None or (goal == 1 and now_f == 1 and not left):
                for who, _, vol in apps:
                    if who == "spotify.exe":
                        v = C.c_float()
                        try: vol.call(4, C.byref(v)); base = v.value
                        except OSError: pass
            if base is not None and any(a[0] == "spotify.exe" for a in apps) and (now_f != goal or left):
                if now_f == 1 and goal < 1: write(SAFE, {"v": base})
                now_f += (goal - now_f) * (0.3 if goal < now_f else 0.09)
                if abs(now_f - goal) < 0.01: now_f = goal
                volumes(base * now_f); left = None
                if now_f == 1:
                    try: os.remove(SAFE)
                    except OSError: pass
            artist, _, song = title.partition(" - ")
            s = {"ae": ae, "open": bool(win), "playing": bool(song), "title": song, "artist": artist if song else "", "vol": base}
            if s != sent or t - sent_at > 1.5: write(OUT, dict(s, t=int(t * 1000), peak=round(peak, 4))); sent, sent_at = s, t
            time.sleep(0.05)
    finally:
        if now_f != 1 and base is not None:
            volumes(base)
            try: os.remove(SAFE)
            except OSError: pass
        del lock
try: main()
except Exception as e:
    try: write(OUT, {"error": "%s: %s" % (type(e).__name__, e), "t": int(time.time() * 1000)})
    except Exception: pass
