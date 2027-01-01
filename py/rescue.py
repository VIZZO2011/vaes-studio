"""Watches After Effects from outside: is there unsaved work, and has it stopped responding?
If it freezes, offers to wait, or to close it and open the newest copy of the project.
Usage: rescue.py FOLDER   (only what Windows and Python already have is used, nothing is installed)
Reads FOLDER/ctl.json, written by the panel, and answers in FOLDER/state.json. Stops by itself when After Effects closes."""
import json, os, re, shutil, subprocess, sys, time
HERE = sys.argv[1]; CTL, OUT = os.path.join(HERE, "ctl.json"), os.path.join(HERE, "state.json")
FREEZE, AGAIN = 30, 150  # seconds without an answer before asking, and before asking again
AUTO = "Adobe After Effects Auto-Save"

def parse(title):
    """'Adobe After Effects 2025 - C:\\edits\\my edit.aep *' -> (path, has unsaved changes)"""
    m = re.match(r"Adobe After Effects.*? - (.+?)(\s*\*)?\s*$", title or "")
    return (m.group(1).strip(), bool(m.group(2))) if m else ("", False)

def newest(path, dirs, since):
    """The most recent copy on disk: After Effects' own auto-saves, or the project itself. (file, time, is it the project)"""
    saved = bool(path) and os.path.isabs(path) and os.path.isfile(path)
    stem = os.path.splitext(os.path.basename(path or ""))[0] or "Untitled Project"
    look, found = [], []
    for d in ([os.path.dirname(path)] if saved else []) + list(dirs or []):
        for x in (d, os.path.join(d, AUTO)):
            if x and x not in look: look.append(x)
    for d in look:
        try: names = os.listdir(d)
        except OSError: continue
        for n in names:
            if re.fullmatch(re.escape(stem) + r" auto-save \d+\.aepx?", n, re.I):
                f = os.path.join(d, n); t = os.path.getmtime(f)
                if saved or t >= since: found.append((f, t, False))  # an unsaved project's name is shared with older ones
    if saved: found.append((path, os.path.getmtime(path), True))
    return max(found, key=lambda x: x[1]) if found else None

def keep(copy, path):
    """Auto-saves get replaced, so the one being opened is copied next to the project first. Never writes over anything."""
    f, t, own = copy
    if own: return f
    stem = re.sub(r" auto-save \d+$", "", os.path.splitext(os.path.basename(f))[0])
    home = os.path.dirname(path) if path and os.path.isabs(path) else os.path.dirname(os.path.dirname(f))
    for n in range(50):
        to = os.path.join(home, "%s (rescued %s%s)%s" % (stem, time.strftime("%H.%M", time.localtime(t)), " %d" % (n + 1) if n else "", os.path.splitext(f)[1]))
        if not os.path.exists(to): shutil.copy2(f, to); return to
    raise OSError("too many rescued copies in " + home)

def ago(t, now=None):
    m = int(((now or time.time()) - t) // 60)
    return "less than a minute ago" if m < 1 else "1 minute ago" if m == 1 else "%d minutes ago" % m if m < 90 else "at " + time.strftime("%H:%M on %d %b", time.localtime(t))

class Watch:
    """Decides what to show. `now` is passed in so it can be tested."""
    def __init__(self): self.since = None; self.quiet = 0; self.hung = False
    def step(self, stuck, now):
        if not stuck:
            was = self.hung; self.since = None; self.hung = False; self.quiet = 0
            return "back" if was else ""
        self.since = self.since or now
        if now - self.since >= FREEZE:
            self.hung = True
            if now >= self.quiet: return "ask"
        return ""
    def wait(self, now): self.quiet = now + AGAIN

def write(path, d):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f: json.dump(d, f)
    for _ in range(10):
        try: return os.replace(tmp, path)
        except PermissionError: time.sleep(0.01)
def read(path):
    try:
        with open(path, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return None

# ---------------------------------------------------------------- Windows
def windows():
    import ctypes as C
    from ctypes import wintypes as W
    k, u = C.WinDLL("kernel32", use_last_error=True), C.WinDLL("user32")
    k.OpenProcess.restype = k.CreateMutexW.restype = W.HANDLE
    k.QueryFullProcessImageNameW.argtypes = [W.HANDLE, W.DWORD, W.LPWSTR, C.POINTER(W.DWORD)]
    k.CloseHandle.argtypes = [W.HANDLE]; k.TerminateProcess.argtypes = [W.HANDLE, W.UINT]; k.WaitForSingleObject.argtypes = [W.HANDLE, W.DWORD]
    k.GetExitCodeProcess.argtypes = [W.HANDLE, C.POINTER(W.DWORD)]; k.K32GetProcessMemoryInfo.argtypes = [W.HANDLE, C.c_void_p, W.DWORD]
    k.GetProcessTimes.argtypes = [W.HANDLE] + [C.POINTER(W.FILETIME)] * 4
    u.IsHungAppWindow.argtypes = [W.HWND]; u.GetWindowRect.argtypes = [W.HWND, C.POINTER(W.RECT)]
    u.SendMessageTimeoutW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM, W.UINT, W.UINT, C.POINTER(C.c_size_t)]
    class Win:
        def only(self):
            C.set_last_error(0); self.lock = k.CreateMutexW(None, False, "VAES-rescue-helper"); return C.get_last_error() != 183
        def exe(self, pid):
            h = k.OpenProcess(0x1000, False, pid)
            if not h: return ""
            b, n = C.create_unicode_buffer(1024), W.DWORD(1024); ok = k.QueryFullProcessImageNameW(h, 0, b, C.byref(n)); k.CloseHandle(h); return b.value if ok else ""
        def started(self, pid):
            h = k.OpenProcess(0x1000, False, pid); t = [W.FILETIME() for _ in range(4)]
            if not h: return 0
            k.GetProcessTimes(h, *[C.byref(x) for x in t]); k.CloseHandle(h); return ((t[0].dwHighDateTime << 32) + t[0].dwLowDateTime) / 1e7 - 11644473600
        def find(self):
            """After Effects' main window: (window, process, title)"""
            hits = []
            @C.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)
            def each(h, _):
                b = C.create_unicode_buffer(600); u.GetWindowTextW(h, b, 600)
                if b.value.startswith("Adobe After Effects"):
                    c = C.create_unicode_buffer(200); u.GetClassNameW(h, c, 200); pid = W.DWORD(); u.GetWindowThreadProcessId(h, C.byref(pid))
                    if os.path.basename(self.exe(pid.value)).lower() == "afterfx.exe": hits.append((not c.value.startswith("AE_CApplication"), h, pid.value, b.value))
                return True
            u.EnumWindows(each, 0); hits.sort(key=lambda x: x[0]); return hits[0][1:] if hits else None
        def stuck(self, h):
            r = C.c_size_t(); return bool(u.IsHungAppWindow(h)) or not u.SendMessageTimeoutW(h, 0, 0, 0, 2, 2000, C.byref(r))
        def hold(self, pid): return k.OpenProcess(0x101000, False, pid)  # only to read how it ended
        def ended(self, h):
            """The exit code, or None while it's still running"""
            c = W.DWORD()
            if not h or k.WaitForSingleObject(h, 0) != 0 or not k.GetExitCodeProcess(h, C.byref(c)): return None
            return c.value
        def memory(self, pid):
            """GB used by After Effects, and GB the PC still has to give"""
            class P(C.Structure): _fields_ = [("cb", W.DWORD), ("faults", W.DWORD)] + [(n, C.c_size_t) for n in ("peak", "set", "a", "b", "c", "d", "page", "peakpage", "private")]
            class M(C.Structure): _fields_ = [("n", W.DWORD), ("load", W.DWORD)] + [(n, C.c_ulonglong) for n in ("total", "free", "ctotal", "cfree", "vt", "vf", "x")]
            p, m = P(), M(); p.cb = C.sizeof(p); m.n = C.sizeof(m); h = k.OpenProcess(0x1000, False, pid); used = 0
            if h:
                if k.K32GetProcessMemoryInfo(h, C.byref(p), p.cb): used = p.private
                k.CloseHandle(h)
            k.GlobalMemoryStatusEx(C.byref(m)); return round(used / 2**30, 2), round(min(m.free, m.cfree) / 2**30, 2)
        def alive(self, pid): return os.path.basename(self.exe(pid)).lower() == "afterfx.exe"
        def close(self, pid):
            h = k.OpenProcess(0x100001, False, pid)
            if not h: return False
            ok = k.TerminateProcess(h, 1); k.WaitForSingleObject(h, 15000); k.CloseHandle(h); return bool(ok)
        def rect(self, h):
            r = W.RECT(); u.GetWindowRect(h, C.byref(r)); return r.left, r.top, r.right, r.bottom
        def sharp(self):
            try: C.WinDLL("shcore").SetProcessDpiAwareness(1)
            except Exception: pass
        def box(self, text): return u.MessageBoxW(None, text, "VAES", 0x40034) == 6  # yes/no, warning, always on top
    return Win()

def safe(f):
    """The diary is a bonus: if Windows says no, everything else carries on."""
    try: return f()
    except Exception: return None
def remember(what, **more):
    """A short diary of freezes and crashes, so the cause can be found afterwards."""
    f = os.path.join(HERE, "history.json"); l = read(f); l = l if isinstance(l, list) else []
    try: write(f, (l + [dict({"what": what, "t": int(time.time() * 1000), "when": time.strftime("%d %b %H:%M:%S")}, **more)])[-60:])
    except OSError: pass
def ending(code):
    """What an exit code means. Windows uses the top range for real crashes."""
    return "closed" if code == 0 else "crash" if code >= 0x80000000 else "killed" if code == 1 else "ended"

class Card:
    """The window that appears over a frozen After Effects."""
    BG, INK, SOFT, PEACH = "#131317", "#f4f2f0", "#b9b8bd", "#ffb488"
    def __init__(self, win):
        base = os.path.join(sys.base_prefix, "tcl")
        if os.path.isdir(base):
            for n in os.listdir(base):
                if re.fullmatch(r"tcl\d+\.\d+", n): os.environ.setdefault("TCL_LIBRARY", os.path.join(base, n))
                if re.fullmatch(r"tk\d+\.\d+", n): os.environ.setdefault("TK_LIBRARY", os.path.join(base, n))
        import tkinter as tk
        self.tk, self.win = tk, win; win.sharp(); self.root = r = tk.Tk(); r.withdraw(); r.overrideredirect(True); r.attributes("-topmost", True); r.configure(bg=self.PEACH)
        self.z = z = max(1.0, r.winfo_fpixels("1i") / 96.0); p = lambda n: int(n * z)
        f = tk.Frame(r, bg=self.BG, padx=p(24), pady=p(20)); f.pack(padx=p(2), pady=p(2))
        top = tk.Frame(f, bg=self.BG); top.pack(anchor="w")
        s = tk.Canvas(top, width=p(34), height=p(34), bg=self.BG, highlightthickness=0); s.pack(side="left", padx=(0, p(14)))
        c, pts = p(17), [(0, -1), (.17, -.17), (1, 0), (.17, .17), (0, 1), (-.17, .17), (-1, 0), (-.17, -.17)]; s.create_polygon([v for x, y in pts for v in (c + x * p(16), c + y * p(16))], fill=self.PEACH, outline="")
        self.head = tk.Label(top, bg=self.BG, fg=self.INK, font=("Segoe UI Semibold", 15)); self.head.pack(side="left")
        self.text = tk.Label(f, bg=self.BG, fg=self.SOFT, font=("Segoe UI", 11), justify="left", wraplength=p(400)); self.text.pack(anchor="w", pady=(p(12), p(18)))
        row = tk.Frame(f, bg=self.BG); row.pack(fill="x")
        def button(bg, fg, hover): return tk.Button(row, bg=bg, fg=fg, activebackground=hover, activeforeground=fg, relief="flat", bd=0, padx=p(18), pady=p(9), font=("Segoe UI Semibold", 11), cursor="hand2")
        self.stay, self.leave = button("#e9ebf0", "#131418", "#ffffff"), button("#2a2a30", self.INK, "#3a3a42"); self.stay.pack(side="left"); self.leave.pack(side="right", padx=(p(12), 0))
        self.open = False; self.pick = None; r.bind("<Escape>", lambda e: self.choose("wait")); self.stay.configure(text="Keep waiting", command=lambda: self.choose("wait"))
    def choose(self, what): self.pick = what
    def say(self, head, text, leave=None, stay=True):
        self.head.configure(text=head); self.text.configure(text=text)
        self.leave.pack_forget(); self.stay.pack_forget()
        if stay: self.stay.pack(side="left")
        if leave: self.leave.configure(text=leave[0], command=lambda: self.choose(leave[1])); self.leave.pack(side="right")
    def show(self, rect):
        r = self.root; r.update_idletasks(); w, h = r.winfo_reqwidth(), r.winfo_reqheight()
        if not self.open: r.geometry("+%d+%d" % ((rect[0] + rect[2] - w) // 2, (rect[1] + rect[3] - h) // 2)); r.deiconify(); r.lift()
        self.open = True
    def hide(self): self.open = False; self.root.withdraw()
    def tick(self): self.root.update(); p, self.pick = self.pick, None; return p

def words(copy, unsaved):
    lead = "It might just be busy, so it can come back by itself. "
    if not copy: return lead + "\n\nThere's no copy of this project yet, so it's best to wait."
    f, t, own = copy
    if own and not unsaved: return lead + "\n\nYour project was saved %s, and nothing has changed since." % ago(t)
    return lead + "\n\nIf it doesn't, I can close it and open your newest %s, from %s." % ("save" if own else "copy", ago(t))

def main():
    w = windows()
    if "--go" not in sys.argv:  # run on its own, so closing After Effects doesn't close this too
        for extra in (0x01000000, 0):
            try: subprocess.Popen([sys.executable, os.path.abspath(__file__), HERE, "--go"], creationflags=0x8 | extra, close_fds=True); return
            except OSError: pass
    if not w.only(): return
    watch, card, no_card, sent, sent_at, lost, back_at, froze, grace = Watch(), None, False, None, 0, 0, 0, 0, 0
    path = unsaved = sure = None; stage = ""; held = proc = hang = 0; facts = {}
    while True:
        now = time.time(); ctl = read(CTL) or {}; hit = w.find()
        try: panel = now - os.stat(CTL).st_mtime < 45
        except OSError: panel = False
        if not hit:
            lost += 1; code = safe(lambda: w.ended(proc)) if proc else None
            if code is not None: remember(ending(code), code="0x%08X" % code, **facts); break
            if lost > (60 if proc else 5): break  # After Effects was closed
            time.sleep(1); continue
        lost = 0; h, pid, title = hit; stuck = w.stuck(h)
        if pid != held: held, proc = pid, safe(lambda: w.hold(pid))
        if stuck and not hang: hang = now
        elif hang and not stuck:
            if now - hang > 5: remember("freeze", secs=int(now - hang), **facts)
            hang = 0
        used, free = safe(lambda: w.memory(pid)) or (0, 99); facts = {"project": path or "", "unsaved": bool(unsaved), "mins": int((now - w.started(pid)) / 60), "gb": used, "free": free, "frozen": bool(hang), "tab": ctl.get("tab", ""), "last": ctl.get("last", "")}
        if not stuck: path, unsaved = parse(title)
        elif not path: stuck = False  # still starting up
        if not panel and not stuck and not watch.hung and now > grace: break  # the panel was closed
        say = watch.step(stuck, now) if ctl.get("rescue", True) else ""
        if not ctl.get("rescue", True): watch = Watch()
        copy = newest(path, ctl.get("dirs"), w.started(pid)) if say == "ask" else None
        if say == "ask":
            if card is None and not no_card:
                try: card = Card(w)
                except Exception: no_card = True
            if no_card:  # plain Windows message if the nicer window can't be made
                if copy: pick = "open" if w.box("After Effects isn't responding.\n\n" + words(copy, unsaved) + "\n\nClose After Effects and open it now? Choose No to keep waiting.") else "wait"
                else: pick = "wait"
                if pick == "open" and not w.stuck(h): pick = "wait"  # it came back while the message was up
            else:
                if stage != "sure": card.say("After Effects isn't responding", words(copy, unsaved), ("Close it and open the copy" if not (copy and copy[2]) else "Close it and reopen", "sure") if copy else None); stage = "ask"
                card.show(w.rect(h)); pick = None
        else: pick = None
        end = time.time() + 1
        while card and card.open and time.time() < end:
            pick = card.tick() or pick
            if pick: break
            time.sleep(0.03)
        if pick == "sure":
            copy = newest(path, ctl.get("dirs"), w.started(pid)); sure = copy; stage = "sure"
            card.say("Close After Effects?", "Anything you did after %s will be gone. Your project file isn't changed." % time.strftime("%H:%M", time.localtime(copy[1])), ("Yes, close it", "open")); continue
        if pick == "wait":
            stage = ""; watch.wait(time.time())
            if card: card.hide()
        if pick == "open":
            stage = ""
            try:
                exe, target = w.exe(pid), keep(sure or copy, path)
                if not w.close(pid): raise OSError("Windows wouldn't close After Effects")
                subprocess.Popen([exe, target], creationflags=0x8, close_fds=True); write(OUT, {"t": int(time.time() * 1000), "opened": target}); return
            except Exception as e:
                watch.wait(time.time())
                if card: card.say("I couldn't do that", str(e), None); card.show(w.rect(h)); continue
        if say == "back":
            stage = ""; froze = int(now * 1000); grace = now + 60  # the panel may have been stuck too: give it time to notice
            if card and card.open: card.say("It's back!", "After Effects is working again.", None, False); back_at = time.time() + 3
        if back_at and time.time() > back_at:
            back_at = 0
            if card: card.hide()
        s = {"title": bool(path), "path": path or "", "dirty": bool(unsaved), "hung": watch.hung, "froze": froze}
        if s != sent or time.time() - sent_at > 3: write(OUT, dict(s, t=int(time.time() * 1000))); sent, sent_at = s, time.time()
        if not (card and card.open): time.sleep(1)

if __name__ == "__main__":
    try: main()
    except Exception as e:
        try: write(OUT, {"error": "%s: %s" % (type(e).__name__, e), "t": int(time.time() * 1000)})
        except Exception: pass
