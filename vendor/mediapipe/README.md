# MediaPipe Tasks Vision 1.5.0

영상에서 몸의 관절 위치를 찾는 데 쓰는 구글의 라이브러리예요. 폰 안에서만 돌아가고, 영상은 밖으로 나가지 않아요.

- `vision_bundle.mjs`, `vision_wasm_internal.js`: npm `@mediapipe/tasks-vision@1.5.0` 원본 그대로
- `vision_wasm_internal.wasm.gz`: 같은 패키지의 `wasm/vision_wasm_internal.wasm`을 gzip으로 압축한 것 (앱이 받아서 풀어 씀)
- `../../models/pose_full.task`: Pose Landmarker (full) 모델, `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task`

라이선스는 모두 Apache 2.0 (`LICENSE`, `NOTICE`).
