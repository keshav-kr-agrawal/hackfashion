#!/usr/bin/env bash
# Voice, sound, captions, then both videos and the thumbnail.
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PYTHON:-python3}
bun scripts/prep.ts
bun scripts/vo.ts || echo "note: some voice lines are missing or too long, see above"
$PY scripts/sound.py
bun scripts/subtitles.ts
CHROME=${CHROME:-/opt/pw-browsers/chromium}
[ -e "$CHROME" ] && B=(--browser-executable="$CHROME") || B=()
npx remotion still src/index.ts Thumbnail out/thumbnail.png "${B[@]}" --log=error
npx remotion render src/index.ts Faradex .cache/master.mp4 --codec=h264 --crf=10 --x264-preset=veryfast --muted --image-format=jpeg --jpeg-quality=95 --concurrency="${JOBS:-4}" "${B[@]}" --log=error
ENC=(-c:v libx264 -profile:v high -preset medium -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart -shortest)
STYLE='FontName=IBM Plex Sans,Fontsize=13,PrimaryColour=&H00FFFFFF,OutlineColour=&H20261D17,BackColour=&H20261D17,BorderStyle=3,Outline=3,Shadow=0,MarginV=10'
ffmpeg -y -v error -i .cache/master.mp4 -i public/music/mix.wav -map 0:v -map 1:a "${ENC[@]}" out/faradex_clean.mp4 &
ffmpeg -y -v error -i .cache/master.mp4 -i public/music/mix.wav -map 0:v -map 1:a -vf "subtitles=out/faradex.srt:fontsdir=public/fonts:force_style='$STYLE'" "${ENC[@]}" out/faradex_captioned.mp4 &
wait
ls -la out
