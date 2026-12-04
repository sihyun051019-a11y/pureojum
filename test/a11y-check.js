/* 접근성 자동 점검(axe-core + Playwright)
 * 1) axe: 모든 화면(첫 화면·사용설명서·예시 전부) × 글씨 4단계 × (보통·진하게 보기·어두운 화면) 를 열고,
 *    접힌 칸·글씨 크기 판을 모두 펼친 상태로 axe-core 를 돌려 위반이 0개인지 봐요.
 *    AI 결과 화면(가짜 AI 응답을 넣은 ?sample=…)도 같은 방식으로 검사해요(글씨는 AI_FONTS, 기본 0·3단계).
 *    AI 화면에서는 번역 단추를 눌러 번역 글이 lang="en|vi|zh" 를 달고 나오는지도 봐요.
 * 2) 리플로(WCAG 1.4.10): 320px 너비(1280px 화면을 400% 확대한 것과 같음)와 320x256 에서 가로로 넘치는 곳이 없는지.
 * 3) 대비 수치 표: 글자·부품 색 짝을 모드마다 계산해 표로 보여 주고, 글자 4.5:1·부품 3:1 밑이면 실패.
 * 4) 누르는 자리: 건너뛰기 링크·체크 칸이 44px 이상인지.
 * 4-1) 결과가 나오면 포커스가 결과 제목(#result-title)에 가는지.
 * 5) 소리로 듣기: 누르면 '그만 듣기'로 바뀌고, 다시 누르면 멈추는지(cancel), 느리게(0.7배)·보통 빠르기가 바뀌는지.
 * 5-1) 8차: 소리로 읽을 때 요약부터 읽고 '읽는 중' 띠·읽는 칸 표시가 보이는지.
 * 6) 새 흐름(일반인 평가 1차 반영): 사진 글 확인 단계(앞자리가 이상한 번호 표시), 빠른 질문 답이 화면 안에 보이고 포커스를 받는지,
 *    '보내는 글 보기·고치기' 창(aria-modal), 글씨를 골라도 판이 열려 있는지. 각 화면에서 axe 도 돌려요.
 *    8차: 보내는 참고 값, 아래 버튼이 질문 칸을 가리지 않는지, 달력 고르기·크게 보여 드리기 창, 사기 문자의 달력 버튼 없음·112 문자.
 *    9차: 「물어보기」 바로 가기(질문 칸 포커스), 「아주 짧게 보기」(짧은 카드만·기억·문자/누리집 버튼, axe).
 * 실행: python3 -m http.server 8765 를 켠 뒤
 *   AXE_PATH=/path/to/node_modules/axe-core/axe.min.js node test/a11y-check.js
 * (axe-core 는 저장소에 넣지 않았어요. npm i axe-core 로 받은 경로를 AXE_PATH 로 알려 주세요.)
 * 일부만: FONTS=0 MODES=normal AI_FONTS=0 SKIP=reflow,contrast node test/a11y-check.js */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8765/';
const AXE = process.env.AXE_PATH || (() => { try { return require.resolve('axe-core/axe.min.js'); } catch (_) { return ''; } })();
if (!AXE || !fs.existsSync(AXE)) { console.error('axe-core 를 찾지 못했어요. AXE_PATH 를 알려 주세요.'); process.exit(2); }
const axeSrc = fs.readFileSync(AXE, 'utf8');

// 예시 id 는 js/samples.js 에서 읽어요(예시가 늘어도 따라가요)
const ROOT = path.join(__dirname, '..');
const sampleSrc = fs.readFileSync(path.join(ROOT, 'js', 'samples.js'), 'utf8');
const SAMPLES = [...sampleSrc.matchAll(/\bid:\s*'([a-z_0-9]+)'/g)].map(m => m[1]);
const PAGES = ['home', 'guide', ...SAMPLES];
const FONTS = (process.env.FONTS || '0,1,2,3').split(',');
const AI_FONTS = (process.env.AI_FONTS || '0,3').split(',').filter(f => FONTS.includes(f));
const MODES = (process.env.MODES || 'normal,contrast,dark').split(',');
const SKIP = new Set((process.env.SKIP || '').split(',').filter(Boolean));

// 가짜 AI 응답: 분석기 결과를 그대로 쓴 답(숫자·날짜 검사를 통과하게). 번역도 분석기 번역을 'AI 번역'처럼 넣어요
let fakeFor = () => ({ summary: '', actions: [], translations: {} });
try {
  global.window = global;
  require(path.join(ROOT, 'js', 'glossary.js'));
  const E = require(path.join(ROOT, 'js', 'engine.js'));
  const S = require(path.join(ROOT, 'js', 'samples.js'));
  const list = S.SAMPLES || (global.PureoSamples && global.PureoSamples.SAMPLES) || [];
  fakeFor = id => {
    const s = list.find(x => x.id === id); if (!s) return {};
    const r = E.analyze(s.text()) || {};
    return {
      summary: r.summary || '', actions: (r.actions || []).slice(0, 3), ifIgnore: r.ifIgnore || '', terms: [],
      plain: (r.plainSentences || []).filter(p => p && p.changed).slice(0, 3).map(p => ({ from: p.from, to: p.to })),
      faq: [], translations: r.localTranslations || {}, scamLevel: (r.scam && r.scam.level) || 'low', scamReasons: []
    };
  };
} catch (e) { console.log('(분석기를 node 에서 못 불러와 빈 가짜 응답을 써요: ' + e.message + ')'); }

const errors = [];
const fails = [];
function watch(page, tag) {
  page.on('pageerror', e => errors.push(`${tag} ${page.url()}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${tag} ${page.url()}: ${m.text()}`); });
}
const urlOf = (id, ai) => BASE + (id === 'home' ? '' : id === 'guide' ? 'guide.html' : `?sample=${id}` + (ai ? '' : '&ai=0'));

async function newCtx(browser, { mode = 'normal', font = '0', ai = false, viewport = { width: 390, height: 844 } } = {}) {
  const ctx = await browser.newContext({ viewport, colorScheme: mode === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce' });
  await ctx.addInitScript(([f, c, ai]) => {
    localStorage.setItem('pureojum:font', f); localStorage.setItem('pureojum:contrast', c);
    if (ai) { localStorage.setItem('pureojum:aiConsent', 'true'); localStorage.setItem('pureojum:ai', 'true'); }
  }, [font, mode === 'contrast' ? 'true' : 'false', ai]);
  if (ai) {
    await ctx.route(/pollinations/, r => {
      const id = new URL(r.request().frame().url()).searchParams.get('sample') || '';
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { content: JSON.stringify(fakeFor(id)) } }] }) });
    });
  } else {
    // 바깥 AI 는 부르지 않아요(기본 풀이 화면)
    await ctx.route(/pollinations/, r => r.abort());
  }
  return ctx;
}

async function axeRun(page) {
  await page.addScriptTag({ content: axeSrc });
  return page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } })).violations
    .map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map(n => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(1, 2).join(' ')) })));
}

(async () => {
  const browser = await chromium.launch();
  let total = 0, runs = 0;

  /* ---------- 1) axe ---------- */
  for (const mode of MODES) {
    for (const f of FONTS) {
      for (const ai of [false, true]) {
        if (ai && !AI_FONTS.includes(f)) continue;
        const ctx = await newCtx(browser, { mode, font: f, ai });
        const page = await ctx.newPage();
        watch(page, `${mode} f${f}${ai ? ' AI' : ''}`);
        for (const id of (ai ? SAMPLES : PAGES)) {
          await page.goto(urlOf(id, ai));
          if (ai) {
            // AI 상태 줄이 '쓰는 중'을 벗어날 때까지 기다려요
            await page.waitForFunction(() => { const b = document.querySelector('.slot--band .band'); return b && !b.classList.contains('band--loading'); }, null, { timeout: 15000 }).catch(() => {});
            // 번역 단추를 하나 눌러 번역 글도 검사하고, lang 속성을 확인해요
            const lang = await page.evaluate(() => {
              const b = document.querySelector('.langs .pill[data-lang]'); if (!b) return null;
              b.click();
              const t = document.querySelector('.langs__text');
              return { want: b.dataset.lang, got: t && t.getAttribute('lang'), pills: [...document.querySelectorAll('.langs .pill')].every(p => p.getAttribute('lang')) };
            });
            if (lang && (lang.got !== lang.want || !lang.pills)) fails.push(`[${mode} 글씨${f} AI] ${id}: 번역 lang 속성이 맞지 않아요 ${JSON.stringify(lang)}`);
          } else await page.waitForTimeout(250);
          // 접힌 칸·글씨 판을 모두 펼쳐서 안쪽도 검사해요
          await page.evaluate(() => {
            document.querySelectorAll('details').forEach(d => { d.open = true; });
            const v = document.getElementById('view-panel'); if (v) v.hidden = false;
          });
          // 결과 화면은 가운데까지 내려서 아래 고정 버튼(#dock)이 보이는 상태로 검사해요
          if (id !== 'home' && id !== 'guide') { await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2)); await page.waitForTimeout(150); }
          const res = await axeRun(page);
          runs++;
          if (res.length) {
            total += res.length;
            console.log(`\n[${mode} 글씨${f}${ai ? ' AI' : ''}] ${id}: 위반 ${res.length}`);
            for (const v of res) { console.log(`  - ${v.id} (${v.impact}) ${v.help}`); v.nodes.forEach(n => console.log('      ' + n)); }
          }
        }
        await ctx.close();
      }
    }
  }
  console.log(`axe: 검사 ${runs}번, 위반 ${total}개`);

  /* ---------- 2) 리플로 320px(400% 확대) ---------- */
  if (!SKIP.has('reflow')) {
    let n = 0;
    for (const viewport of [{ width: 320, height: 568 }, { width: 320, height: 256 }]) {
      for (const f of FONTS) {
        const ctx = await newCtx(browser, { font: f, viewport });
        const page = await ctx.newPage();
        watch(page, `reflow ${viewport.width}x${viewport.height} f${f}`);
        for (const id of PAGES) {
          await page.goto(urlOf(id));
          await page.waitForTimeout(200);
          await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
          const bad = await page.evaluate(() => {
            const W = document.documentElement.clientWidth, out = [];
            if (document.documentElement.scrollWidth > W + 1) out.push('문서 너비 ' + document.documentElement.scrollWidth);
            document.querySelectorAll('body *').forEach(el => {
              if (el.closest('[hidden], .sr-only, dialog:not([open])') || getComputedStyle(el).position === 'fixed') return;
              const r = el.getBoundingClientRect();
              if (r.width && r.right > W + 1) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} 오른쪽 ${Math.round(r.right)}px`);
            });
            return out.slice(0, 4);
          });
          n++;
          if (bad.length) fails.push(`[리플로 ${viewport.width}x${viewport.height} 글씨${f}] ${id}: ${bad.join(', ')}`);
        }
        await ctx.close();
      }
    }
    console.log(`리플로: ${n}화면 검사`);
  }

  /* ---------- 3) 대비 수치 표 ---------- */
  if (!SKIP.has('contrast')) {
    // [글자(또는 부품) 색, 바탕 색, 최소 대비, 이름]
    const PAIRS = [
      ['--ink', '--bg', 4.5, '본문 글자 / 바탕'], ['--ink-2', '--bg', 4.5, '보조 글자 / 바탕'], ['--ink-3', '--bg', 4.5, '흐린 글자 / 바탕'],
      ['--ink-2', '--card', 4.5, '보조 글자 / 카드'], ['--ink-2', '--surface', 4.5, '보조 글자 / 옅은 칸(꺼진 버튼)'], ['--ink-3', '--surface', 4.5, '흐린 글자 / 옅은 칸'],
      ['--accent', '--card', 4.5, '링크·강조 / 카드'], ['--accent-2', '--bg', 4.5, '글자 버튼 / 바탕'], ['--on-primary', '--primary', 4.5, '주 버튼 글자'],
      ['--on-color', '--red-bg', 4.5, '급해요 표'], ['--on-color', '--orange-bg', 4.5, '곧 마감 표'], ['--on-color', '--gray-strong', 4.5, '지난 마감 표'],
      ['--sun-ink', '--sun-soft', 4.5, '가장 먼저 할 일'], ['--red-ink', '--red-soft', 4.5, '경고 글자 / 경고 바탕'], ['--red-ink', '--card', 4.5, '경고 글자 / 카드'],
      ['--mint-ink', '--mint-soft', 4.5, '체크한 할 일'], ['--paper-ink', '--paper', 4.5, '원문 인용'],
      ['--on-color', '--type-tax', 4.5, '세금 띠'], ['--on-color', '--type-fine', 4.5, '과태료 띠'], ['--on-color', '--type-court', 4.5, '법원 띠'],
      ['--on-color', '--type-lease', 4.5, '집 계약 띠'], ['--on-color', '--type-health', 4.5, '건강 띠'], ['--on-color', '--type-utility', 4.5, '공과금 띠'], ['--on-color', '--type-scam', 4.5, '사기 띠'],
      ['--line-strong', '--bg', 3, '입력칸·버튼 테두리 (부품)'], ['--line-strong', '--card', 3, '체크 칸 테두리 (부품)'], ['--focus', '--bg', 3, '포커스 링 (부품)'], ['--focus', '--card', 3, '포커스 링 / 카드 (부품)'],
      ['--gray-strong', '--card', 3, 'AI 스위치(꺼짐) (부품)'], ['--mint', '--card', 3, '체크한 칸·스위치(켜짐) (부품)']
    ];
    const rows = [];
    for (const mode of ['normal', 'dark', 'contrast']) {
      const ctx = await newCtx(browser, { mode });
      const page = await ctx.newPage();
      watch(page, 'contrast ' + mode);
      await page.goto(BASE);
      const out = await page.evaluate(PAIRS => {
        const probe = document.createElement('i'); document.body.append(probe);
        const rgb = v => { probe.style.color = `var(${v})`; const m = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number); return m.slice(0, 3); };
        const lum = c => { const [r, g, b] = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const ratio = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
        const res = PAIRS.map(([fg, bg, min, name]) => ({ name, fg, bg, min, r: Math.round(ratio(rgb(fg), rgb(bg)) * 100) / 100 }));
        probe.remove();
        return res;
      }, PAIRS);
      out.forEach(o => rows.push(Object.assign({ mode }, o)));
      await ctx.close();
    }
    const MODE_NAME = { normal: '보통', dark: '어두운 화면', contrast: '진하게 보기' };
    console.log('\n대비 수치(WCAG 2.1: 글자 4.5:1, 부품 3:1)');
    console.log('| 짝 | 기준 | 보통 | 어두운 화면 | 진하게 보기 |');
    console.log('|---|---|---|---|---|');
    for (const [, , min, name] of PAIRS) {
      const cell = m => { const o = rows.find(x => x.mode === m && x.name === name); return o.r < o.min ? `**${o.r}** 미달` : String(o.r); };
      console.log(`| ${name} | ${min}:1 | ${cell('normal')} | ${cell('dark')} | ${cell('contrast')} |`);
    }
    rows.filter(o => o.r < o.min).forEach(o => fails.push(`[대비 ${MODE_NAME[o.mode]}] ${o.name}: ${o.r}:1 (기준 ${o.min}:1)`));
  }

  /* ---------- 4) 누르는 자리 44px · 5) 소리로 듣기 ---------- */
  if (!SKIP.has('touch')) {
    for (const f of ['0', '3']) {
      const ctx = await newCtx(browser, { font: f });
      await ctx.addInitScript(() => {
        // 소리를 실제로 내지 않는 가짜 speechSynthesis(부른 것만 기록)
        const log = window.__speech = { spoken: [], cancels: 0 };
        const fake = {
          speaking: false,
          speak(u) { log.spoken.push({ text: u.text, rate: u.rate, lang: u.lang }); this.speaking = true; this._u = u; },
          cancel() { log.cancels++; this.speaking = false; const u = this._u; this._u = null; if (u && u.onend) setTimeout(() => u.onend({}), 0); },
          getVoices() { return []; }, pause() {}, resume() {}, addEventListener() {}, removeEventListener() {}
        };
        Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
        if (!window.SpeechSynthesisUtterance) window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      });
      const page = await ctx.newPage();
      watch(page, 'touch f' + f);
      const id = SAMPLES.includes('fine') ? 'fine' : SAMPLES[0];
      await page.goto(urlOf(id));
      await page.waitForTimeout(300);
      // 결과가 나오면 포커스(화면 읽기 시작점)가 결과 제목에 있어야 해요
      const fo = await page.evaluate(() => document.activeElement && document.activeElement.id);
      if (fo !== 'result-title') fails.push(`[포커스 글씨${f}] 결과가 나온 뒤 포커스가 결과 제목이 아니에요: ${fo}`);
      const skip = await page.evaluate(() => { const s = document.querySelector('.skip'); s.focus(); const r = s.getBoundingClientRect(); return { w: r.width, h: r.height, focused: document.activeElement === s && r.bottom > 0 }; });
      if (!skip.focused || skip.h < 44) fails.push(`[누르는 자리 글씨${f}] 건너뛰기 링크 ${Math.round(skip.w)}x${Math.round(skip.h)}`);
      const box = await page.evaluate(() => { const i = document.querySelector('.todo input'); if (!i) return null; const r = i.getBoundingClientRect(); return { w: r.width, h: r.height }; });
      if (box && (box.w < 44 || box.h < 44)) fails.push(`[누르는 자리 글씨${f}] 체크 칸 ${Math.round(box.w)}x${Math.round(box.h)}`);
      // 소리로 듣기 → 그만 듣기 → 느리게 → 보통
      const sp = page.locator('button[data-fkey="speak"]');
      if (await sp.count()) {
        await sp.click();
        let st = await page.evaluate(() => ({ pressed: document.querySelector('[data-fkey="speak"]').getAttribute('aria-pressed'), text: document.querySelector('[data-fkey="speak"]').textContent, log: window.__speech }));
        if (st.pressed !== 'true' || !/그만 듣기/.test(st.text) || !st.log.spoken.length || !/ko/.test(st.log.spoken[0].lang)) fails.push(`[소리 글씨${f}] 듣기를 눌러도 '그만 듣기'로 바뀌지 않아요 ${JSON.stringify(st)}`);
        // 8차: 요약부터 읽고, '읽는 중' 띠와 읽는 칸 표시가 보여요
        const rd = await page.evaluate(() => ({ bar: !document.getElementById('reading').hidden, hl: !!document.querySelector('.is-reading'), first: (window.__speech.spoken[0] || {}).text || '' }));
        if (!rd.bar || !rd.hl || /사기|주의하세요/.test(rd.first)) fails.push(`[소리 글씨${f}] 읽는 중 표시·읽는 순서 ${JSON.stringify(rd)}`);
        const normalRate = st.log.spoken.length ? st.log.spoken[st.log.spoken.length - 1].rate : 0;
        await page.locator('button[data-fkey="rate-slow"]').click();
        await page.waitForTimeout(50);
        st = await page.evaluate(() => ({ pressed: document.querySelector('[data-fkey="speak"]').getAttribute('aria-pressed'), slow: document.querySelector('[data-fkey="rate-slow"]').getAttribute('aria-pressed'), log: window.__speech }));
        const last = st.log.spoken[st.log.spoken.length - 1];
        if (st.slow !== 'true' || st.pressed !== 'true' || !last || !(last.rate < normalRate)) fails.push(`[소리 글씨${f}] 느리게를 눌러도 빠르기가 바뀌지 않아요 ${JSON.stringify({ normalRate, last, st: st.pressed })}`);
        await sp.click();
        await page.waitForTimeout(50);
        st = await page.evaluate(() => ({ pressed: document.querySelector('[data-fkey="speak"]').getAttribute('aria-pressed'), text: document.querySelector('[data-fkey="speak"]').textContent, cancels: window.__speech.cancels }));
        if (st.pressed !== 'false' || !/소리로 듣기/.test(st.text) || !st.cancels) fails.push(`[소리 글씨${f}] 그만 듣기를 눌러도 멈추지 않아요 ${JSON.stringify(st)}`);
        await page.locator('button[data-fkey="rate-normal"]').click();
        await page.evaluate(() => localStorage.removeItem('pureojum:rate'));
      } else fails.push(`[소리 글씨${f}] 소리로 듣기 버튼이 없어요`);
      await ctx.close();
    }
  }

  /* ---------- 6) 새 흐름 ---------- */
  if (!SKIP.has('flows')) {
    for (const f of ['0', '3']) {
      const ctx = await newCtx(browser, { font: f });
      const page = await ctx.newPage();
      watch(page, 'flows f' + f);
      const tag = `[흐름 글씨${f}]`;
      const axeHere = async name => { const v = await axeRun(page); runs++; if (v.length) { total += v.length; console.log(`\n${tag} ${name}: 위반 ${v.length}`); v.forEach(x => { console.log(`  - ${x.id} ${x.help}`); x.nodes.forEach(n => console.log('      ' + n)); }); } };
      // 사진 글 확인 단계
      await page.goto(BASE); await page.waitForTimeout(200);
      await page.evaluate(() => window.PureoApp.showOcrCheck('상수도 단수 안내\n일시: 12월 15일 09:00 ~ 18:00\n문의: 상하수도사업소 01-860-0000'));
      await page.waitForTimeout(200);
      const oc = await page.evaluate(() => ({ shown: !document.getElementById('ocr-check').hidden, doubt: document.querySelectorAll('.ocr-num--doubt').length, focus: document.activeElement && document.activeElement.id }));
      if (!oc.shown || !oc.doubt || oc.focus !== 'ocr-check') fails.push(`${tag} 사진 글 확인 단계가 안 보이거나 이상한 번호를 표시하지 않아요 ${JSON.stringify(oc)}`);
      await axeHere('사진 글 확인');
      // 글씨 크기 판: 골라도 열려 있어요
      await page.click('#view-toggle'); await page.click('button[data-font="2"]');
      if (!(await page.isVisible('#view-panel'))) fails.push(`${tag} 글씨를 고르자 판이 닫혔어요`);
      await page.click('button[data-font="' + f + '"]'); await page.click('#view-close');
      // 빠른 질문 답
      const id = SAMPLES.includes('smish') ? 'smish' : SAMPLES[0];
      await page.goto(urlOf(id)); await page.waitForTimeout(300);
      await page.locator('.ask__quick button').first().click(); await page.waitForTimeout(400);
      const an = await page.evaluate(() => { const a = document.getElementById('ask-answer'); const r = a.getBoundingClientRect(); return { text: a.textContent.length, focus: document.activeElement === a, inView: r.top >= 0 && r.top < innerHeight }; });
      if (!an.text || !an.focus || !an.inView) fails.push(`${tag} 빠른 질문 답이 화면 안에 보이지 않거나 포커스가 없어요 ${JSON.stringify(an)}`);
      await axeHere('빠른 질문 답');
      // 보내는 글 보기·고치기 창
      await page.goto(urlOf(SAMPLES.includes('fine') ? 'fine' : SAMPLES[0])); await page.waitForTimeout(300);
      const mb = page.locator('[data-fkey="mask"]');
      if (await mb.count()) {
        await mb.click(); await page.waitForTimeout(150);
        const md = await page.evaluate(() => { const d = document.getElementById('mask-dialog'); return { open: d.open, modal: d.getAttribute('aria-modal') }; });
        if (!md.open || md.modal !== 'true') fails.push(`${tag} 보내는 글 창 ${JSON.stringify(md)}`);
        await axeHere('보내는 글 창');
      } else fails.push(`${tag} 결과 화면에 '보내는 글 보기·고치기' 버튼이 없어요`);
      // 8차: 보내는 참고 값도 창에 보여요
      if (!(await page.evaluate(() => { const b = document.getElementById('mask-hint'); return b && !b.hidden && b.textContent.includes('사기 단계'); }))) fails.push(`${tag} 보내는 글 창에 참고 값이 안 보여요`);
      await page.keyboard.press('Escape');
      // 8차: 아래 고정 버튼이 질문 칸·물어보기 버튼을 가리지 않아요(질문 칸을 화면 맨 아래에 둔 채, 그리고 입력칸에 포커스)
      for (const step of ['bottom', 'focus']) {
        await page.evaluate(() => { const i = document.getElementById('ask-input'); const r = i.getBoundingClientRect(); window.scrollBy(0, r.bottom - innerHeight + 4); });
        if (step === 'focus') await page.focus('#ask-input');
        await page.waitForTimeout(250);
        const cv = await page.evaluate(() => ['#ask-input', '[data-fkey="ask-btn"]'].map(sel => { const el = document.querySelector(sel); const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 1, r.top + r.height / 2)); return hit === el || el.contains(hit); }));
        if (cv.includes(false)) fails.push(`${tag} 아래 버튼이 질문 칸을 가려요(${step}) ${JSON.stringify(cv)}`);
      }
      // 8차: 달력 고르기 창 · 크게 보여 드리기 창
      const cal = page.locator('[data-fkey="cal"]');
      if (await cal.count()) {
        await cal.click(); await page.waitForTimeout(150);
        if (!(await page.evaluate(() => document.getElementById('cal-dialog').open))) fails.push(`${tag} 달력 고르기 창이 안 열려요`);
        else { await axeHere('달력 고르기 창'); await page.keyboard.press('Escape'); }
      }
      await page.locator('[data-fkey="big"]').click(); await page.waitForTimeout(150);
      const bg = await page.evaluate(() => ({ open: document.getElementById('big-dialog').open, text: document.getElementById('big-body').textContent.length }));
      if (!bg.open || !bg.text) fails.push(`${tag} 크게 보여 드리기 창 ${JSON.stringify(bg)}`);
      else { await axeHere('크게 보여 드리기'); await page.keyboard.press('Escape'); await page.waitForTimeout(100); if (await page.evaluate(() => document.getElementById('big-dialog').open)) fails.push(`${tag} 크게 보여 드리기가 Esc 로 안 닫혀요`); }
      // 8차: 사기 문자에는 달력 버튼이 없고, 112 문자 보내기가 있어요
      await page.goto(urlOf(SAMPLES.includes('smish') ? 'smish' : SAMPLES[0])); await page.waitForTimeout(300);
      const sm = await page.evaluate(() => ({ cal: !!document.querySelector('[data-fkey="cal"]'), sms: !!document.querySelector('a[href="sms:112"]') }));
      if (sm.cal || !sm.sms) fails.push(`${tag} 사기 문자 화면 ${JSON.stringify(sm)}`);
      // 9차: 「물어보기」 바로 가기는 질문 칸으로 가서 포커스를 둬요
      await page.goto(urlOf(SAMPLES.includes('fine') ? 'fine' : SAMPLES[0])); await page.waitForTimeout(300);
      await page.click('[data-fkey="ask-jump"]'); await page.waitForTimeout(300);
      const aj = await page.evaluate(() => { const i = document.getElementById('ask-input'); const r = i.getBoundingClientRect(); return { focus: document.activeElement === i, inView: r.top >= 0 && r.top < innerHeight }; });
      if (!aj.focus || !aj.inView) fails.push(`${tag} 물어보기 바로 가기 ${JSON.stringify(aj)}`);
      // 9차: 아주 짧게 보기 — 켜면 짧은 카드만, 이 휴대폰에 기억, 물어볼 곳에 문자·누리집 버튼
      await page.click('#brief-toggle'); await page.waitForTimeout(200);
      const bf = await page.evaluate(() => ({ pressed: document.getElementById('brief-toggle').getAttribute('aria-pressed'), card: !!document.querySelector('.slot--brief .brief'), main: getComputedStyle(document.querySelector('.slot--main')).display, alt: document.querySelectorAll('.slot--brief .call__alt-btn').length, saved: localStorage.getItem('pureojum:brief') }));
      if (bf.pressed !== 'true' || !bf.card || bf.main !== 'none' || !bf.alt || bf.saved !== 'true') fails.push(`${tag} 아주 짧게 보기 ${JSON.stringify(bf)}`);
      await axeHere('아주 짧게 보기');
      await page.click('#brief-toggle'); await page.waitForTimeout(100);
      await page.evaluate(() => localStorage.removeItem('pureojum:brief'));
      await ctx.close();
    }
  }

  await browser.close();
  if (errors.length) console.log('\n콘솔 오류:\n' + errors.join('\n'));
  if (fails.length) console.log('\n그 밖의 실패:\n' + fails.join('\n'));
  console.log(`\naxe 검사 ${runs}번, 위반 ${total}개, 그 밖의 실패 ${fails.length}개, 콘솔 오류 ${errors.length}개`);
  process.exit(total || errors.length || fails.length ? 1 : 0);
})();
