"""How full the drives are and how big After Effects' preview cache is. Only looks, never deletes.
Usage: space.py OUT.json CACHE_FOLDER [PROJECT_FILE]   ("" for CACHE_FOLDER if it isn't known)"""
import json, os, re, shutil, sys, tempfile, time
NAME = re.compile(r"(Adobe After Effects )?(Disk|3D) Cache - .+\.noindex$", re.I)

def dirs(p):
    try:
        with os.scandir(p) as it: return [e.path for e in it if e.is_dir(follow_symlinks=False)]
    except OSError: return []

def caches(folder):
    """After Effects keeps one per version: FOLDER/Adobe/After Effects/25.2/Disk Cache - PC.noindex (older ones sit right in FOLDER)."""
    ae = os.path.join(folder, "Adobe", "After Effects")
    return sorted({d for p in [folder, os.path.join(folder, "Adobe"), ae] + dirs(ae) for d in dirs(p) if NAME.fullmatch(os.path.basename(d))})

def size(p):
    total, todo = 0, [p]
    while todo:
        try:
            with os.scandir(todo.pop()) as it:
                for e in it:
                    try:
                        if e.is_dir(follow_symlinks=False): todo.append(e.path)
                        else: total += e.stat(follow_symlinks=False).st_size
                    except OSError: pass  # removed while looking
        except OSError: pass
    return total

def drive(p):
    d = os.path.splitdrive(os.path.abspath(p))[0]
    try: u = shutil.disk_usage(d + os.sep if d else "/")
    except OSError: return None
    return {"name": d or "/", "free": u.free, "total": u.total}

def look(folder, project=""):
    folder = folder if folder and os.path.isdir(folder) else tempfile.gettempdir()
    out, seen = [], set()
    for p in (folder, project):
        d = drive(p) if p and os.path.isabs(p) else None
        if d and d["name"].upper() not in seen: seen.add(d["name"].upper()); out.append(d)
    return {"drives": out, "cache": sum(size(c) for c in caches(folder)), "found": len(caches(folder)), "t": int(time.time() * 1000)}

if __name__ == "__main__":
    r = look(sys.argv[2] if len(sys.argv) > 2 else "", sys.argv[3] if len(sys.argv) > 3 else ""); tmp = sys.argv[1] + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f: json.dump(r, f)
    for _ in range(20):
        try: os.replace(tmp, sys.argv[1]); break
        except PermissionError: time.sleep(0.02)
