#!/usr/bin/env bash
# 숏폼 영상 재생성: 앱을 로컬 서버로 띄우고 녹화 → MP4 인코딩
# 사용법 (저장소 루트에서): bash marketing/make-short.sh
# 필요: node + playwright, ffmpeg, python3
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/marketing"
(cd "$ROOT/brain-arena" && python3 -m http.server 8765 >/dev/null 2>&1) & SERVER=$!
trap 'kill $SERVER 2>/dev/null || true' EXIT
sleep 1
node "$OUT/record-short.cjs" "$OUT/frames" "$ROOT/brain-arena"
# 마지막 프레임(엔딩 카드)을 2.6초 유지
python3 - "$OUT/frames/list.txt" <<'PY'
import sys
p = sys.argv[1]; s = open(p).read().rstrip('\n').split('\n')
for i in range(len(s) - 1, -1, -1):
    if s[i].startswith('duration'): s[i] = 'duration 2.6'; break
open(p, 'w').write('\n'.join(s) + '\n')
PY
ffmpeg -v error -y -f concat -safe 0 -i "$OUT/frames/list.txt" -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 \
  -vf "fps=30,scale=1080:1920:flags=lanczos,format=yuv420p" -c:v libx264 -preset medium -crf 20 -profile:v high \
  -c:a aac -b:a 128k -shortest -movflags +faststart "$OUT/brain-arena-short.mp4"
echo "완료: $OUT/brain-arena-short.mp4"
