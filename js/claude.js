// Claude 에게 직접 묻기: 사용자 본인의 API 키로 폰에서 바로 요청함 (서버가 없는 앱)
// 키는 이 폰에만 저장하고 백업 파일에도 넣지 않음. 키가 없으면 Claude 앱으로 보내고 답을 붙여넣는 방법을 씀
const KEY = 'gainlab.claudeKey';
const MODEL = 'claude-opus-5-6';

export function getKey() {
  try { return localStorage.getItem(KEY) || ''; } catch { return ''; }
}
export function setKey(v) {
  if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY);
}

// 정해 둔 모양(schema)의 답을 받음. fail: 답이 끝까지 오지 않았을 때 보여 줄 말
export async function askJSON({ system, schema, messages, signal, fail }) {
  const { Anthropic, betaJSONSchemaOutputFormat } = await import('../vendor/anthropic/anthropic.module.js');
  const client = new Anthropic({ apiKey: getKey(), dangerouslyAllowBrowser: true, timeout: 120000, maxRetries: 1 });
  // 정해 둔 모양과 다르게 온 답은 쓰지 않고 null
  const ask = async () => {
    let res;
    try {
      res = await client.beta.messages.parse({
        model: MODEL,
        max_tokens: 16000,
        system,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: betaJSONSchemaOutputFormat(schema) },
        messages,
      }, { signal });
    } catch (e) {
      if (e instanceof Anthropic.AnthropicError && !(e instanceof Anthropic.APIError)) return null;
      throw e;
    }
    if (res.stop_reason === 'schema_enforcement_failed') return null;
    if (res.stop_reason === 'refusal') throw new Error('Claude가 이 요청에는 답하지 않았어요. 내용을 바꿔서 다시 해 주세요');
    if (res.stop_reason !== 'end_turn' || !res.parsed_output) throw new Error(fail);
    return res.parsed_output;
  };
  try {
    const data = (await ask()) || (await ask()); // 다시 보내면 되는 경우가 많아서 한 번만 더
    if (!data) throw new Error('답을 읽지 못했어요. 다시 시도해 주세요');
    return data;
  } catch (e) {
    if (e instanceof Anthropic.APIUserAbortError) throw Object.assign(new Error('취소했어요'), { canceled: true });
    if (e instanceof Anthropic.AuthenticationError) throw new Error('API 키가 맞지 않아요. 설정에서 다시 확인해 주세요');
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('이 API 키로는 사용할 수 없어요. Claude Console에서 키 권한을 확인해 주세요');
    if (e instanceof Anthropic.RateLimitError) throw new Error('요청이 많아요. 잠시 뒤 다시 해 주세요');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('연결이 안 돼요. 인터넷을 확인해 주세요');
    if (e instanceof Anthropic.APIError) {
      if (e.type === 'billing_error' || /credit balance/i.test(e.message)) throw new Error('API 크레딧이 부족해요. Claude Console에서 충전해 주세요');
      if (e.status >= 500) throw new Error('Claude 서버가 바빠요. 잠시 뒤 다시 해 주세요');
      throw new Error(`Claude에게 묻지 못했어요 (오류 ${e.status ?? e.type ?? ''})`);
    }
    throw e;
  }
}
