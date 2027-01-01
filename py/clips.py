"""Find the people in a video and the stretches where each appears."""
import base64, json, os, sys, urllib.request
from pathlib import Path
video, out = sys.argv[1], Path(sys.argv[2])
ZOO = "https://github.com/opencv/opencv_zoo/raw/main/models/"
STEP = 0.4

def save(**d):
    tmp = out.with_suffix(".tmp"); tmp.write_text(json.dumps(d)); os.replace(tmp, out)

def model(folder, name):
    p = out.parent / "models" / name
    if not p.exists():
        p.parent.mkdir(exist_ok=True); save(state="run", message="Downloading face models (first time only)")
        urllib.request.urlretrieve(ZOO + folder + "/" + name, str(p) + ".part"); os.replace(str(p) + ".part", p)
    return str(p)

try:
    import cv2
    det = cv2.FaceDetectorYN.create(model("face_detection_yunet", "face_detection_yunet_2023mar.onnx"), "", (320, 320), 0.8)
    rec = cv2.FaceRecognizerSF.create(model("face_recognition_sface", "face_recognition_sface_2021dec.onnx"), "")
    cap = cv2.VideoCapture(video)
    if len(sys.argv) > 3:
        job = json.loads(Path(sys.argv[3]).read_text(encoding="utf-8")); paths = []
        fps = cap.get(cv2.CAP_PROP_FPS) or 30; pts = job["pts"]
        for k, (a, b) in enumerate(job["cuts"]):
            save(state="run", message="Tracking clip %d of %d" % (k + 1, len(job["cuts"])))
            n = int(a * fps); cap.set(cv2.CAP_PROP_POS_FRAMES, n); path = []
            while n <= b * fps:
                ok, f = cap.read()
                if not ok: break
                t = n / fps; n += 1
                f = cv2.resize(f, None, fx=min(1.0, 960 / f.shape[1]), fy=min(1.0, 960 / f.shape[1]))
                det.setInputSize((f.shape[1], f.shape[0])); faces = det.detect(f)[1]
                if faces is None: continue
                near = min(pts, key=lambda q: abs(q[0] - t))
                at = path[-1][1:] if path and t - path[-1][0] < 0.2 else near[1:]
                d, x, y = min((abs((c[0] + c[2] / 2) / f.shape[1] - at[0]) + abs((c[1] + c[3] / 2) / f.shape[0] - at[1]), float(c[0] + c[2] / 2) / f.shape[1], float(c[1] + c[3] / 2) / f.shape[0]) for c in faces)
                if d < 0.15: path.append([round(t, 3), round(x, 4), round(y, 4)])
            paths.append(path)
        save(state="done", paths=paths); sys.exit()
    fps = cap.get(cv2.CAP_PROP_FPS) or 30; total = cap.get(cv2.CAP_PROP_FRAME_COUNT) or 1
    every = max(1, round(fps * STEP)); n = 0; scene = 0; last = None; people = []
    while cap.grab():
        if n % every == 0:
            ok, f = cap.retrieve()
            if not ok: break
            s = min(1.0, 960 / f.shape[1]); f = cv2.resize(f, None, fx=s, fy=s)
            h = cv2.calcHist([cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)], [0], None, [64], [0, 256])
            if last is not None and cv2.compareHist(last, h, cv2.HISTCMP_CORREL) < 0.6: scene += 1
            last = h; t = n / fps
            det.setInputSize((f.shape[1], f.shape[0]))
            faces = det.detect(f)[1]
            for face in ([] if faces is None else faces):
                if face[2] < 40: continue
                v = rec.feature(rec.alignCrop(f, face))
                score, who = max(((rec.match(p["v"], v, cv2.FaceRecognizerSF_FR_COSINE), i) for i, p in enumerate(people)), default=(0, -1))
                if score < 0.363:
                    x, y, w, hh = [max(0, int(a)) for a in face[:4]]
                    side = min(int(max(w, hh) * 1.35), f.shape[0], f.shape[1])
                    left = min(max(0, x + w // 2 - side // 2), f.shape[1] - side); up = min(max(0, y + hh // 2 - side // 2), f.shape[0] - side)
                    jpg = cv2.imencode(".jpg", cv2.resize(f[up:up + side, left:left + side], (132, 132)))[1]
                    people.append({"v": v.copy(), "img": base64.b64encode(jpg).decode(), "seen": []}); who = len(people) - 1
                people[who]["seen"].append((t, scene, float(face[0] + face[2] / 2) / f.shape[1], float(face[1] + face[3] / 2) / f.shape[0]))
            save(state="run", message="Scanning %d%%" % min(99, 100 * n / total))
        n += 1
    result = []
    for p in people:
        if len(p["seen"]) < 3: continue
        cuts = []
        for t, sc, *_ in p["seen"]:
            a, b = max(0, t - STEP / 2), t + STEP / 2
            if cuts and cuts[-1][2] == sc and a - cuts[-1][1] <= 1.2: cuts[-1][1] = b
            else: cuts.append([a, b, sc])
        result.append({"img": p["img"], "cuts": [[round(a, 2), round(b, 2)] for a, b, _ in cuts], "pts": [[round(x[0], 2), x[2], x[3]] for x in p["seen"]]})
    result.sort(key=lambda r: -sum(b - a for a, b in r["cuts"]))
    save(state="done", people=result[:12])
except Exception as e:
    save(state="error", message=str(e))
