// 음식 사진 → 칼로리 계산
// 방법 1: 사용자의 Claude API 키로 앱에서 바로 요청 (claude.js)
// 방법 2: 키 없이 사진과 질문을 Claude 앱으로 보내고, 답을 붙여넣어 읽기
import { askJSON } from './claude.js';

const MAX_SIDE = 1568; // 영양성분표 글씨도 읽히면서 전송량은 작은 크기

// 사진을 줄여 JPEG로 (위치 정보 같은 메타데이터도 이때 빠짐)
export async function shrink(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  img.close();
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
  if (!blob) throw new Error('사진을 읽지 못했어요');
  return blob;
}
const toBase64 = (blob) => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1));
  r.onerror = () => no(new Error('사진을 읽지 못했어요'));
  r.readAsDataURL(blob);
});

const RULES = `음식 사진을 보고 먹은 양의 칼로리와 영양소를 추정해 주세요. 체중을 늘리려는 한국인 사용자의 식단 기록에 쓰입니다.
- 사진에 보이는 음식을 하나씩 나누고(밥, 국, 반찬, 음료 등) 각각 실제로 담긴 양을 추정하세요. 그릇, 수저, 손처럼 크기를 가늠할 수 있는 물건을 참고하세요.
- 조리할 때 쓴 기름, 소스, 설탕도 포함하세요.
- 포장지의 영양성분표나 제품명이 보이면 그 값을 우선하세요. 표시 기준량과 실제 먹은 양이 다르면 환산하세요.
- 사용자가 적은 설명(먹은 양, 재료)이 있으면 사진보다 우선하세요.
- 숫자는 그 음식의 전체 양 기준이고, 단백질·탄수화물·지방(g)과 칼로리가 서로 맞아야 합니다.
- 음식이 없으면 items를 비우고 note에 이유를 적으세요.`;

const num = (description) => ({ type: 'number', description });
const SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '음식 이름 (한국어, 짧게)' },
          amount: { type: 'string', description: '추정한 양. 예: 1공기 약 210g' },
          kcal: num('칼로리 kcal'), protein: num('단백질 g'), carbs: num('탄수화물 g'), fat: num('지방 g'),
          confidence: { type: 'string', enum: ['high', 'medium', 'low'], description: '추정에 대한 확신' },
        },
        required: ['name', 'amount', 'kcal', 'protein', 'carbs', 'fat', 'confidence'],
        additionalProperties: false,
      },
    },
    note: { type: 'string', description: '값이 크게 달라질 수 있는 점 한 문장 (한국어). 없으면 빈 문자열' },
  },
  required: ['items', 'note'],
  additionalProperties: false,
};

// Claude 앱에 보낼 질문
export const sharePrompt = (hint) => `${RULES}
${hint ? `\n사용자 설명: ${hint}\n` : ''}
답은 다른 말 없이 아래 모양의 JSON 코드 블록 하나로만 주세요. confidence는 high, medium, low 중 하나입니다.
{"items":[{"name":"흰쌀밥","amount":"1공기 약 210g","kcal":310,"protein":5.5,"carbs":68,"fat":0.6,"confidence":"high"}],"note":""}`;

// 답을 검사하고 앱에서 쓰는 모양으로
function normalize(data) {
  if (!data || !Array.isArray(data.items)) throw new Error('칼로리 결과를 찾지 못했어요');
  const n = (v, max) => { const x = Number(v); return Number.isFinite(x) && x >= 0 && x <= max ? x : null; };
  const items = [];
  for (const it of data.items.slice(0, 30)) {
    const kcal = n(it?.kcal, 10000);
    const name = String(it?.name || '').trim().slice(0, 60);
    if (!name || kcal === null) continue;
    items.push({
      name, amount: String(it.amount || '').trim().slice(0, 60), kcal: Math.round(kcal),
      p: n(it.protein, 1000) ?? 0, c: n(it.carbs, 2000) ?? 0, f: n(it.fat, 1000) ?? 0,
      low: it.confidence === 'low', qty: 1,
    });
  }
  return { items, note: String(data.note || '').trim().slice(0, 300) };
}

// 붙여넣은 답에서 JSON 부분만 찾아 읽기
export function parseReply(text) {
  const t = String(text).replace(/[“”]/g, '"');
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('답에서 결과를 찾지 못했어요. Claude 답 전체를 복사해 주세요');
  let data;
  try { data = JSON.parse(t.slice(a, b + 1)); } catch { throw new Error('답이 중간에 잘린 것 같아요. 전체를 다시 복사해 주세요'); }
  return normalize(data);
}

export async function analyzePhoto(blob, hint, signal) {
  return normalize(await askJSON({
    system: RULES,
    schema: SCHEMA,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await toBase64(blob) } },
        { type: 'text', text: hint ? `사용자 설명: ${hint}` : '이 음식의 칼로리를 계산해 주세요.' },
      ],
    }],
    signal,
    fail: '이번에는 계산하지 못했어요. 다시 시도해 주세요',
  }));
}
