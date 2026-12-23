#!/usr/bin/env bash
# 마네킹 모델 다시 만들기 → models/mannequin.glb
# 준비: python3 -m venv venv && venv/bin/pip install bpy numba scikit-image scipy pymeshlab
#       (리눅스에서 pymeshlab이 안 뜨면: apt-get install libopengl0 libglu1-mesa)
# 실행: PY=venv/bin/python bash tools/sculpt/build.sh
set -euo pipefail
SRC="$(cd "$(dirname "$0")" && pwd)"
PY="$(realpath -s "${PY:-python3}")"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cp "$SRC"/*.py "$WORK"/
cd "$WORK"
"$PY" mesh1.py "${H:-.002}"          # 1. 근육을 하나씩 쌓아 조각 (H = 격자 간격 m)
"$PY" mesh2.py body & b=$!           # 2. 폴리곤으로 바꾸기 (몸·반바지 동시에)
"$PY" mesh2.py shorts & s=$!
wait $b; wait $s
"$PY" rig.py                         # 3. 뼈대·가중치를 붙여 GLB로 저장
"$PY" "$SRC/raise.py" mannequin.glb "$SRC/../../models/mannequin.glb"   # 팔을 머리 위로 들 때 목·어깨·윗가슴 다듬기
"$PY" muscles.py "$SRC/../../models/mannequin.glb"   # 4. 정점마다 어느 근육인지 (시연의 초록색 타겟 표시용)
