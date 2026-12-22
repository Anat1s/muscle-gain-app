# GAIN LAB · 증량 트레이너

체중 증량을 위한 운동 루틴, 3D 동작 시연, 식단 기록, 진행 분석을 하나로 묶은 폰 앱(PWA)입니다.

- **운동**: 일반 헬스 + 레슬링·주짓수식 보강 운동(원판·덤벨·목·그립). 운동마다 유튜브 영상 링크를 저장해 앱 안에서 재생.
- **3D 시연** (1x·0.5x·0.25x 배속): 마네킹이 단계별로 동작을 보여주고, 타겟 근육은 초록색(주 타겟은 진하게, 보조는 연하게), 바닥 링·궤적·라벨로 포인트를 표시. 운동 54개 전부 (`js/demo/`).
- **루틴**: 어깨·팔·가슴·등·하체·전신으로 나눈 루틴 14개 (`js/data/routines.js`). 자유롭게 수정하고 요일을 정할 수 있음.
- **기록**: 요일별 루틴, 세트·무게·횟수, 지난번 기록 표시.
- **내 영상**: 운동마다 유튜브·인스타 링크나 폰의 영상 파일(이 폰에만 저장, `js/videos.js`)을 붙일 수 있음.
- **식단**: 목표 칼로리·단백질(Mifflin-St Jeor + 증량 칼로리), 음식 검색(대략값 234가지, 초성 검색 가능)과 기록, 목표에 맞춘 하루 추천 식단.
- **증량 계획**: 성별·나이·키·체중·목표 체중으로 하루 칼로리, 주당 예상 증량, 목표 도달 시기, 주별 체중 분석표.
- **세트 추천**: 체중·성별·주당 운동 횟수와 지난 기록으로 운동별 세트·횟수·무게 추천 (`js/data/recommend.js`).
- **사진 칼로리 계산** (`js/photo.js`): 음식 사진을 Claude가 보고 음식별 칼로리·단백질·탄수화물·지방을 추정. 설정에서 본인의 Claude API 키를 연결하면 앱에서 바로, 키가 없으면 Claude 앱으로 사진을 보내고 답을 붙여넣어 사용. 키는 그 폰에만 저장되고 백업 파일에는 들어가지 않음.
- **분석**: 체중 추세(7일 평균, 주당 증가 속도), 칼로리·단백질 달성, 주간 볼륨, 부위별 세트 수, 칼로리 조정 추천.

기록은 폰 브라우저 안(localStorage)에만 저장됩니다. 설정에서 백업 파일을 저장할 수 있어요.

## 폰에 설치 (안드로이드)
1. 크롬으로 GitHub Pages 주소를 열기
2. 메뉴(⋮) → **앱 설치** 또는 **홈 화면에 추가**

## 개발
빌드 과정 없이 정적 파일 그대로 동작합니다.
```
python3 -m http.server 8000   # http://localhost:8000
```
- 3D 시연 미리보기: `tools/demo-preview.html?id=back-squat`
- 마네킹 확대 보기: `tools/body-preview.html?a=25&d=1.6&y=1.4` (a 각도, d 거리, y 높이, `bind=1` 기본 자세)
- 마네킹 모델: `models/mannequin.glb`. 근육·뼈·힘줄 약 140개를 코드로 조각해서 만든 자체 제작 모델이고, 원본은 `tools/sculpt/`, 다시 만들 때는 `tools/sculpt/build.sh`
- 초록색 타겟: 운동별 근육은 `js/demo/muscles.js`의 표에서 정하고, 마네킹 어느 부분이 어느 근육인지는 `models/muscles.bin`(`tools/sculpt/muscles.py`가 만듦)에 있음
- 시연 추가: `js/demo/moves.js`·`moves2.js`(시작·끝 자세만 정하는 간단한 방식) 또는 `js/demo/demos.js`에 키프레임과 표시, 손 쥐는 방향(`grip`)을 정의하고 `js/data/exercises.js`의 운동에 `demo` id 연결. 벤치·케이블 같은 기구는 `js/demo/gear.js`
- 파일을 바꾸면 `sw.js`의 `VERSION`을 올려야 설치된 앱이 새 버전을 받습니다.

- 기본 루틴을 추가하면 `js/store.js`의 `VERSION`과 `migrate()`도 고쳐야 이미 쓰던 사람에게 들어갑니다.
- `vendor/anthropic/anthropic.module.js`는 공식 `@anthropic-ai/sdk` 1.24.0을 esbuild로 묶은 파일입니다 (내보내기: `Anthropic`, `betaJSONSchemaOutputFormat`).

Three.js(MIT)는 `vendor/three/`, Anthropic SDK(Apache-2.0)는 `vendor/anthropic/`에 포함되어 있습니다.
