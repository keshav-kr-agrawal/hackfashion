"""Builds the whole soundtrack from code (no third-party audio) and mixes the voice in.
Mostly voice and real-world sound. The only music is a faint pad under the product half, ducked 12 dB under voice."""
import json, os, subprocess, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SR = 48000
S = json.load(open(f"{ROOT}/script.json"))
PX, PY = zip(*S["pace"]); w = lambda s: float(np.interp(s, PX, PY))  # storyboard time to video time
N = int(SR * PY[-1]); rng = np.random.default_rng(7)
t = np.arange(N) / SR
# claim-resolved rows, from the same code the video uses
rows = json.loads(subprocess.check_output(["bun", "-e", 'import {rows,voFile} from "./src/lib/script.ts"; console.log(JSON.stringify(rows.map(r=>({...r,file:voFile(r)}))))'], cwd=ROOT))
def filt(x, kind, fc, o=2): return sosfilt(butter(o, fc, kind, fs=SR, output="sos"), x, axis=0)
def env(points): return np.interp(t, [w(p[0]) for p in points], [p[1] for p in points])
def add(buf, x, at, g=1.0, pan=0.0):
    i = int(at * SR); n = min(len(x), N - i)
    if n <= 0: return
    buf[i:i+n, 0] += x[:n] * g * np.cos((pan + 1) * np.pi / 4) * 1.414
    buf[i:i+n, 1] += x[:n] * g * np.sin((pan + 1) * np.pi / 4) * 1.414
fx = np.zeros((N, 2)); music = np.zeros((N, 2)); voice = np.zeros((N, 2))

# ceiling fan: air noise, blade beat (~4.6 Hz), motor hum with a slight wobble
noise = rng.standard_normal((N, 2))
blade = 0.62 + 0.38 * np.sin(2*np.pi*4.6*t + 0.25*np.sin(2*np.pi*0.31*t)) ** 3
fan = filt(filt(noise, "lowpass", 620), "highpass", 70) * blade[:, None] * 0.55
fan += (0.035*np.sin(2*np.pi*98*t) + 0.02*np.sin(2*np.pi*196.4*t))[:, None] * (0.8 + 0.2*blade[:, None])
fx += fan * env([(0,0),(0.4,.05),(3.8,.42),(11,.62),(13.95,.7),(14.0,0),(165,0)])[:, None]
# corridor / bus room tone, draining away before "the clarity didn't"
room = filt(filt(rng.standard_normal((N,2)), "lowpass", 380, 4), "highpass", 45)
fx += room * env([(0,0),(17.6,0),(18.2,.30),(26.8,.30),(27.2,.75),(28.6,.7),(30.6,0),(165,0)])[:, None]
fx += (np.sin(2*np.pi*41*t)*0.10*env([(0,0),(27,0),(27.4,1),(28.8,.8),(30.6,0),(165,0)]))[:, None]

def snap(seed):
    r = np.random.default_rng(seed); n = int(.22*SR); x = r.standard_normal(n); tt = np.arange(n)/SR
    e = np.exp(-tt*48) + 0.5*np.exp(-np.abs(tt-.035)*170) + .25*np.exp(-np.abs(tt-.07)*120)
    body = filt(x, "bandpass", [240, 900]) * 1.3
    return (filt(x, "bandpass", [1500, 7800])*0.8 + body) * e
for i, c in enumerate(S["counter"]): add(fx, snap(i), w(c), .30 + .012*i, float(rng.uniform(-.4,.4)))
sheet = filt(rng.standard_normal(int(1.6*SR)), "bandpass", [900, 5200]); st = np.arange(len(sheet))/SR
add(fx, sheet*np.sin(np.pi*st/1.6)**2*(0.6+0.4*np.sin(2*np.pi*7*st)), w(14.35), .035)
def tick():
    n = int(.03*SR); tt = np.arange(n)/SR; return filt(rng.standard_normal(n), "highpass", 1800)*np.exp(-tt*260)
x = w(18.3); gap = .16
while x < w(24.6): add(fx, tick(), x, .10); x += gap; gap = max(.045, gap*.965)
for k in range(int((w(39)-w(35))/.065)): add(fx, tick(), w(35) + .03 + k*.065, .06)

# READ / RUN / SEND: low pulse with a dull hit on each cut
def thump(f0, d, g=1.0):
    n = int(d*SR); tt = np.arange(n)/SR; return g*np.sin(2*np.pi*(f0*tt + 14*(1-np.exp(-tt*22))/22))*np.exp(-tt*(5.5/d))
for c in (35, 39, 43): add(fx, thump(38, .7), w(c), .26); add(fx, snap(int(c)), w(c), .16)

def pad(notes, d):
    n = int(d*SR); tt = np.arange(n)/SR; y = np.zeros(n)
    for m in notes:
        f0 = 440*2**((m-69)/12)
        for det in (-.0021, 0, .0018):
            for h, a in ((1,1),(2,.28),(3,.10)): y += a*np.sin(2*np.pi*f0*(1+det)*h*tt + rng.uniform(0,6.28))
    return y*np.clip(tt/2.4,0,1)*np.clip((d-tt)/2.6,0,1)/len(notes)
P = [[62,69,76], [59,66,74], [55,62,71], [57,64,73]]
bar = 6.0; k = 0; b = w(48.4)
while b < w(160): add(music, pad(P[k % 4], bar+2.4), b, .030); b += bar; k += 1
ir_t = np.arange(int(2.6*SR))/SR
ir = filt(rng.standard_normal((len(ir_t),2)), "lowpass", 4200)*np.exp(-ir_t*2.5)[:,None]; ir /= np.sqrt((ir**2).sum(0))
wet = np.stack([fftconvolve(music[:,c], ir[:,c])[:N] for c in (0,1)], 1); g = env([(0,0),(47.9,0),(48.4,1),(165,1)])
music = music + wet*.42*g[:,None]
music *= env([(0,1),(160,1),(164,0)])[:,None]
def click(): n=int(.05*SR); tt=np.arange(n)/SR; return (filt(rng.standard_normal(n),"bandpass",[900,3800])*np.exp(-tt*190))
for c in json.load(open(f"{ROOT}/src/clicks.json")) if os.path.exists(f"{ROOT}/src/clicks.json") else []: add(fx, click(), w(c), .22)

# voice, then duck music 12 dB under it
duck = np.zeros(N); missing = []
for r in rows:
    if not r["vo"]: continue
    p = f"{ROOT}/public/{r['file']}"
    if not os.path.exists(p): missing.append(r["file"]); continue
    v, sr = sf.read(p, always_2d=True); v = v.mean(1)
    if sr != SR: v = resample_poly(v, SR, sr)
    v = filt(v, "highpass", 75); act = np.abs(v) > .02
    v = v / (np.sqrt((v[act]**2).mean()) + 1e-9) * .115
    at = r["voAt"]; add(voice, v, at); i = int(at*SR); duck[max(0,i-int(.18*SR)):i+len(v)+int(.12*SR)] = 1
if missing: print("no voice file yet:", ", ".join(missing))
a = np.exp(-1/(SR*.14)); n = 480; d = duck[::n]; y = np.zeros(len(d)); s = 0; aa = a**n
for i, q in enumerate(d): s = aa*s + (1-aa)*q; y[i] = s
gain = 10**(-12*np.interp(np.arange(N), np.arange(len(d))*n, y)/20)
vw = np.stack([fftconvolve(voice[:,c], ir[:,c])[:N] for c in (0,1)],1)*.035
mix = music*gain[:,None] + fx*(0.55+.45*gain)[:,None] + voice + vw
mix *= .9/np.abs(mix).max() if np.abs(mix).max() > .9 else 1
os.makedirs(f"{ROOT}/public/music", exist_ok=True); os.makedirs(f"{ROOT}/.cache", exist_ok=True)
raw = f"{ROOT}/.cache/raw.wav"; sf.write(raw, mix.astype(np.float32), SR, subtype="FLOAT")
LN = "loudnorm=I=-14:TP=-1.5:LRA=20"
m = subprocess.run(["ffmpeg","-hide_banner","-i",raw,"-af",LN+":print_format=json","-f","null","-"],capture_output=True,text=True).stderr
j = json.loads(m[m.rindex("{"):m.rindex("}")+1]); print("before:", j["input_i"], "LUFS", j["input_tp"], "dBTP")
g = -14 - float(j["input_i"])  # static gain plus a gentle limiter keeps the silences silent
subprocess.run(["ffmpeg","-y","-v","error","-i",raw,"-af",f"volume={g}dB,aresample=192000,alimiter=limit={10**(-1.6/20)}:attack=4:release=120:level=false,aresample=48000","-c:a","pcm_s24le",f"{ROOT}/public/music/mix.wav"],check=True)
m = subprocess.run(["ffmpeg","-hide_banner","-i",f"{ROOT}/public/music/mix.wav","-af",LN+":print_format=json","-f","null","-"],capture_output=True,text=True).stderr
j = json.loads(m[m.rindex("{"):m.rindex("}")+1]); print("final:", j["input_i"], "LUFS", j["input_tp"], "dBTP")
