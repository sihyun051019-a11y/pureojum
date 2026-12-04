/* 풀어줌 생성형 AI 연결
 * 키 없이 쓰는 공개 생성형 AI(Pollinations, OpenAI 호환 엔드포인트)를 브라우저에서 바로 불러요.
 * 보내기 전에 개인정보를 가리고, 실패하거나 너무 오래 걸리면 로컬 분석 결과를 그대로 써요. */
(function (root) {
  const ENDPOINT = 'https://text.pollinations.ai/openai';
  const TIMEOUT = 30000;
  let lastCall = 0;
  const MIN_GAP = 46000; // 무료 이용은 IP당 45초에 한 번

  const SYSTEM = `너는 '풀어줌'이라는 서비스의 안내문 풀이 도우미야. 사용자는 고지서·통지서·계약 안내문·문자를 받고 무슨 말인지 몰라 불안한 사람(어르신, 외국인 주민, 사회 초년생)이야.
규칙:
- 초등학교 5학년도 알아듣는 쉬운 한국어, 해요체로 써. 한 문장은 40자 안쪽.
- 문서에 없는 사실(금액, 날짜, 기관명, 전화번호)은 절대 지어내지 마. 없으면 빈 값으로 둬.
- 법률 판단을 단정하지 말고, 꼭 필요하면 "보낸 곳에 확인하세요"라고 해.
- 사기(스미싱·피싱) 신호가 보이면 반드시 알려줘.
- 개인정보는 이미 가려져 있어(○, *). 가려진 값을 추측하지 마.
반드시 아래 JSON 하나만 출력해:
{"summary":"한두 문장 요약","actions":["할 일 1","할 일 2","할 일 3"],"ifIgnore":"안 하면 생기는 일 한두 문장","terms":[{"word":"어려운 낱말","meaning":"쉬운 뜻"}],"plain":[{"from":"원문 문장(짧게)","to":"쉬운 말"}],"scamLevel":"low|mid|high","scamReasons":["이유"]}`;

  function available() {
    return typeof fetch === 'function' && navigator.onLine !== false;
  }
  function waitLeft() {
    return Math.max(0, MIN_GAP - (Date.now() - lastCall));
  }

  async function call(messages, { json = true, signal } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
    if (signal) signal.addEventListener('abort', () => ctrl.abort());
    lastCall = Date.now();
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'openai',
          messages,
          ...(json ? { response_format: { type: 'json_object' } } : {}),
          referrer: 'pureojum'
        }),
        signal: ctrl.signal
      });
      if (res.status === 402 || res.status === 429) {
        const after = +res.headers.get('Retry-After') || 45;
        const e = new Error('rate'); e.code = 'rate'; e.retryAfter = after; throw e;
      }
      if (!res.ok) { const e = new Error('http ' + res.status); e.code = 'http'; throw e; }
      const data = await res.json();
      const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!content) { const e = new Error('empty'); e.code = 'empty'; throw e; }
      return content;
    } catch (err) {
      if (err.name === 'AbortError') { const e = new Error('timeout'); e.code = 'timeout'; throw e; }
      if (!err.code) err.code = 'network';
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  function parseJSON(s) {
    try { return JSON.parse(s); } catch (_) { /* 코드블록 등 감싸진 경우 */ }
    const m = String(s).match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch (_) { } }
    return null;
  }

  const str = (v, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

  /* 로컬 분석 결과를 힌트로 함께 보내, AI가 날짜·금액을 지어내지 않게 해요 */
  async function explain(maskedText, local, opts = {}) {
    const hint = {
      문서종류_추정: local.type.label,
      마감일_추출: local.deadline ? local.deadline.text : '',
      금액_추출: local.amounts.map(a => `${a.label}: ${a.text}`),
      사기신호_추출: local.scam.reasons
    };
    const content = await call([
      { role: 'system', content: SYSTEM },
      { role: 'user', content: `[문서]\n${maskedText.slice(0, 6000)}\n\n[규칙 분석기가 찾은 값(참고)]\n${JSON.stringify(hint)}` }
    ], opts);
    const j = parseJSON(content);
    if (!j || typeof j !== 'object') { const e = new Error('format'); e.code = 'format'; throw e; }
    return {
      summary: str(j.summary, 240),
      actions: Array.isArray(j.actions) ? j.actions.map(a => str(a, 160)).filter(Boolean).slice(0, 5) : [],
      ifIgnore: str(j.ifIgnore, 300),
      terms: Array.isArray(j.terms) ? j.terms.filter(t => t && t.word && t.meaning).map(t => ({ word: str(t.word, 30), meaning: str(t.meaning, 120) })).slice(0, 10) : [],
      plain: Array.isArray(j.plain) ? j.plain.filter(p => p && p.to).map(p => ({ from: str(p.from, 200), to: str(p.to, 200) })).slice(0, 8) : [],
      scamLevel: ['low', 'mid', 'high'].includes(j.scamLevel) ? j.scamLevel : 'low',
      scamReasons: Array.isArray(j.scamReasons) ? j.scamReasons.map(r => str(r, 160)).filter(Boolean).slice(0, 4) : []
    };
  }

  /* 결과에 대해 묻고 답하기 */
  async function ask(maskedText, question, opts = {}) {
    const content = await call([
      { role: 'system', content: '너는 안내문 풀이 도우미야. 아래 문서에 대한 질문에 쉬운 해요체로 3문장 안에 답해. 문서에 없는 내용은 "문서에는 나와 있지 않아요"라고 하고, 확인할 곳을 알려줘. 법률 판단을 단정하지 마.' },
      { role: 'user', content: `[문서]\n${maskedText.slice(0, 5000)}\n\n[질문]\n${question.slice(0, 300)}` }
    ], { json: false, ...opts });
    return str(content, 800);
  }

  root.PureoAI = { explain, ask, available, waitLeft };
})(window);
