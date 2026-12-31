# FastMRI product video

Real shots: put the nine files named in the brief into `public/footage/` (for example `film_chair.mp4`). Each one replaces its stand-in, label included.
Real voice: put recordings into `public/vo/` as `s02.wav`, `s03.wav` ... (one per spoken row in `script.json`).

    npm install
    bun scripts/verify-claims.ts      # measures the claims, writes claims.json
    python3 scripts/slices.py && bun scripts/capture.ts   # records the live app
    bash scripts/render.sh            # writes out/

Python needs numpy, scipy, soundfile, pillow. The generated voice also needs kokoro-onnx and `KOKORO_DIR`.
End card text (URL, team name) is at the top of `script.json`.
