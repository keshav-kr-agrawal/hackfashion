"""Offline voice: Kokoro-82M (Apache-2.0). Model files live in $KOKORO_DIR."""
import json, os, sys, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
d = os.environ["KOKORO_DIR"]; job = json.load(open(sys.argv[1])); v = job["voice"]
np.savez(f"{d}/voices.npz", **{v: np.fromfile(f"{d}/{v}.bin", dtype=np.float32).reshape(-1, 1, 256)})
k = Kokoro(f"{d}/model.onnx", f"{d}/voices.npz")
for j in job["jobs"]:
    a, sr = k.create(j["text"].replace("FastMRI", "Fast MRI"), voice=v, speed=job["speed"], lang="en-gb" if v[0] == "b" else "en-us")
    i = np.where(np.abs(a) > .004)[0]; a = a[max(0, i[0]-600): i[-1]+2400]; a[-1200:] *= np.linspace(1, 0, 1200)
    sf.write(j["out"], a, sr)
