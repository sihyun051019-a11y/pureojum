/* 풀어줌 화면 */
(function () {
  const E = window.PureoEngine;
  const AI = window.PureoAI;
  const $ = s => document.querySelector(s);
  const doc = $('#doc'), go = $('#go'), result = $('#result'), useAI = $('#use-ai');
  let current = null;   // 지금 화면의 결과
  let masked = null;    // AI에 보낸(가린) 글
  let aiRun = 0;        // 요청 번호(늦게 온 응답 무시용)

  /* ---------- 작은 도구 ---------- */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  function svg(path, size = 20) {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', path); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    s.append(p); return s;
  }
  const ICON = {
    speak: 'M11 5 6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
    stop: 'M7 7h10v10H7z',
    cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v13M7 8l5-5 5 5',
    redo: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5',
    phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'
  };
  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
  }
  function hash(s) { let x = 0; for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return (x >>> 0).toString(36); }
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pureojum:' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem('pureojum:' + k, JSON.stringify(v)); } catch (_) { } }
  };

  /* ---------- 글씨 크기 ---------- */
  function setFont(n) {
    document.documentElement.dataset.font = n;
    document.querySelectorAll('[data-font]').forEach(b => { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(b.dataset.font === String(n))); });
    store.set('font', n);
  }
  document.querySelectorAll('button[data-font]').forEach(b => b.addEventListener('click', () => setFont(b.dataset.font)));
  setFont(store.get('font', 0));
  document.querySelectorAll('button[data-font]')[0].setAttribute('aria-label', '글씨 보통');
  document.querySelectorAll('button[data-font]')[1].setAttribute('aria-label', '글씨 크게');
  document.querySelectorAll('button[data-font]')[2].setAttribute('aria-label', '글씨 아주 크게');

  /* ---------- 탭 ---------- */
  const tabs = [$('#tab-text'), $('#tab-photo')];
  function selectTab(i) {
    tabs.forEach((t, j) => {
      t.setAttribute('aria-selected', String(i === j));
      t.tabIndex = i === j ? 0 : -1;
      $('#' + t.getAttribute('aria-controls')).hidden = i !== j;
    });
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(i));
    t.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const n = (i + 1) % 2; selectTab(n); tabs[n].focus(); } });
  });

  /* ---------- 입력 ---------- */
  function onInput() {
    const n = doc.value.trim().length;
    $('#count').textContent = n ? `${n.toLocaleString('ko-KR')}자` : '0자';
    $('#clear').hidden = !n;
    go.disabled = n < 8;
  }
  doc.addEventListener('input', onInput);
  $('#clear').addEventListener('click', () => { doc.value = ''; onInput(); doc.focus(); });

  /* ---------- 예시 ---------- */
  const samplesBox = $('#samples');
  for (const s of window.PureoSamples.SAMPLES) {
    const b = h('button', { type: 'button', class: 'sample', 'data-warn': s.id === 'smish' || s.id === 'family' ? '1' : null }, s.title, h('small', { text: s.hint }));
    b.addEventListener('click', () => {
      doc.value = s.text(); onInput(); selectTab(0);
      run();
    });
    samplesBox.append(b);
  }

  /* ---------- 개인정보 가린 글 보기 ---------- */
  $('#show-mask').addEventListener('click', e => {
    e.preventDefault();
    const m = E.maskPersonal(E.normalize(doc.value));
    $('#mask-hits').textContent = m.hits.length ? `가린 것: ${m.hits.join(', ')}` : (doc.value.trim() ? '가릴 개인정보를 찾지 못했어요.' : '먼저 안내문을 넣어 주세요.');
    $('#mask-text').textContent = m.text || '(비어 있음)';
    $('#mask-dialog').showModal();
  });

  /* ---------- 사진 → 글자(OCR) ---------- */
  let tessLoading = null;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve();
    if (tessLoading) return tessLoading;
    tessLoading = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'vendor/tesseract/tesseract.min.js'; s.onload = ok; s.onerror = no;
      document.head.append(s);
    });
    return tessLoading;
  }
  $('#photo').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const box = $('#ocr'); box.hidden = false;
    const url = URL.createObjectURL(file);
    $('#ocr-img').src = url;
    const msg = $('#ocr-msg'), bar = $('#ocr-bar');
    msg.textContent = '글자 읽기 도구를 불러오는 중이에요(처음 한 번만, 약 10초)…'; bar.style.width = '5%';
    try {
      await loadTesseract();
      const base = new URL('vendor/tesseract/', location.href).href;
      const worker = await Tesseract.createWorker('kor', 1, {
        workerPath: base + 'worker.min.js',
        corePath: base + 'core/',
        langPath: base + 'lang/',
        gzip: true,
        logger: m => {
          if (m.status === 'recognizing text') { bar.style.width = Math.round(20 + m.progress * 80) + '%'; msg.textContent = `글자를 읽고 있어요… ${Math.round(m.progress * 100)}%`; }
          else if (m.progress) { bar.style.width = Math.round(5 + m.progress * 15) + '%'; }
        }
      });
      const { data } = await worker.recognize(file);
      await worker.terminate();
      const text = (data.text || '').replace(/(?<=[가-힣]) (?=[가-힣](?:\s|$))/g, '').trim();
      bar.style.width = '100%';
      if (text.replace(/\s/g, '').length < 8) {
        msg.textContent = '글자를 거의 못 읽었어요. 더 밝은 곳에서 글자가 크게 나오게 다시 찍어 주세요.';
        return;
      }
      msg.textContent = `다 읽었어요(${text.length}자). 틀린 글자가 있으면 고친 뒤 다시 풀 수 있어요.`;
      doc.value = text; onInput(); selectTab(0);
      run();
    } catch (err) {
      console.error(err);
      msg.textContent = '사진을 읽지 못했어요. 글로 붙여넣어 주시거나 다시 찍어 주세요.';
    } finally {
      URL.revokeObjectURL(url);
      e.target.value = '';
    }
  });

  /* ---------- 실행 ---------- */
  go.addEventListener('click', run);
  doc.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !go.disabled) run(); });

  function run() {
    const raw = doc.value;
    const local = E.analyze(raw);
    if (!local) return;
    stopSpeak();
    current = { local, ai: null, aiState: useAI.checked ? 'loading' : 'off', key: hash(local.text) };
    render();
    result.hidden = false;
    result.focus({ preventScroll: true });
    result.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    if (useAI.checked) runAI();
  }

  async function runAI() {
    const my = ++aiRun;
    const cur = current;
    masked = E.maskPersonal(cur.local.text);
    const wait = AI.waitLeft();
    if (wait > 0) {
      cur.aiState = 'cooldown'; cur.aiWait = Math.ceil(wait / 1000); render();
      return;
    }
    cur.aiState = 'loading'; render();
    try {
      const ai = await AI.explain(masked.text, cur.local);
      if (my !== aiRun) return;
      cur.ai = ai; cur.aiState = 'done';
    } catch (err) {
      if (my !== aiRun) return;
      cur.aiState = err.code === 'rate' ? 'rate' : 'fail';
      cur.aiWait = err.retryAfter || 45;
    }
    render();
  }

  /* ---------- 합치기 ---------- */
  function merged() {
    const { local, ai } = current;
    const r = JSON.parse(JSON.stringify(local));
    r.plain = local.plainSentences.filter(p => p.changed);
    if (!ai) return r;
    const lv = { low: 0, mid: 1, high: 2 };
    // AI는 경고 단계를 한 단계까지만 올릴 수 있어요(AI 혼자 '사기'라고 단정하지 않게)
    const lo = lv[local.scam.level], up = Math.max(lo, Math.min(lv[ai.scamLevel], lo + 1));
    const scamLevel = ['low', 'mid', 'high'][up];
    r.scam.level = scamLevel;
    for (const why of ai.scamReasons) if (scamLevel !== 'low' && !r.scam.reasons.includes(why)) r.scam.reasons.push(why);
    if (ai.summary && local.scam.level !== 'high') r.summary = ai.summary;
    if (ai.actions.length >= 2 && local.type.key !== 'smishing') {
      // 규칙 분석기가 만든 '날짜·금액이 들어간 할 일'을 맨 앞에 두고 AI 할 일을 이어 붙여요
      // AI 할 일을 쓰되, 규칙 분석기가 찾은 날짜·금액이 AI 할 일에 빠져 있으면 그 줄만 앞에 붙여요
      const tokens = a => (a.match(/\d+월 \d+일|[\d,]+원|\d+만 원/g) || []).map(t => t.replace(/\(.\)/, ''));
      const aiText = ai.actions.join(' ');
      const missing = local.actions.filter(a => { const t = tokens(a); return t.length && t.some(x => !aiText.includes(x)); }).slice(0, 1);
      r.actions = missing.concat(ai.actions).slice(0, 5);
    }
    if (local.type.key === 'general' && ai.ifIgnore) r.ifIgnore = ai.ifIgnore;
    const words = new Set(r.terms.map(t => t.word));
    for (const t of ai.terms) if (!words.has(t.word)) { r.terms.push(t); words.add(t.word); }
    r.terms = r.terms.slice(0, 12);
    if (ai.plain.length) r.plain = ai.plain;
    return r;
  }

  /* ---------- 그리기 ---------- */
  function render() {
    const r = merged();
    const st = current.aiState;
    result.replaceChildren();

    // 사기 경고
    if (r.scam.level !== 'low') {
      result.append(h('div', { class: 'alert alert--' + r.scam.level, role: 'alert' },
        h('div', { class: 'alert__icon', 'aria-hidden': 'true', text: '!' }),
        h('div', null,
          h('h3', { text: r.scam.level === 'high' ? '사기일 가능성이 높아요' : '조심하세요: 사기 신호가 있어요' }),
          h('div', { text: r.scam.level === 'high' ? '링크를 누르거나, 앱을 깔거나, 돈·인증번호를 보내지 마세요.' : '링크를 누르기 전에 보낸 곳 대표번호로 직접 확인하세요.' }),
          h('ul', null, r.scam.reasons.map(x => h('li', { text: x })))
        )));
    }

    // 요약
    const tagAI = st === 'done' ? h('span', { class: 'tag tag--ai', text: '생성형 AI가 다듬음' })
      : st === 'loading' ? h('span', { class: 'tag tag--wait' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), 'AI가 다듬는 중')
        : st === 'off' ? h('span', { class: 'tag tag--local', text: '기본 분석' })
          : h('span', { class: 'tag tag--local', text: '기본 분석' });
    const facts = h('div', { class: 'facts' });
    if (r.deadline) {
      const n = r.deadline.dday;
      facts.append(h('div', { class: 'fact' },
        h('div', { class: 'fact__k', text: '마감일' }),
        h('div', { class: 'fact__v' }, r.deadline.text.replace(/^\d{4}년 /, ''), h('span', { class: 'dday' + (n < 0 ? ' dday--past' : n <= 3 ? ' dday--soon' : ''), text: r.deadline.ddayText })),
        h('div', { class: 'fact__s', text: r.deadline.label })));
    }
    if (r.amount) {
      facts.append(h('div', { class: 'fact' },
        h('div', { class: 'fact__k', text: '금액' }),
        h('div', { class: 'fact__v', text: r.amount.text }),
        h('div', { class: 'fact__s', text: r.amount.label })));
    }
    if (!r.deadline && !r.amount && r.type.key !== 'smishing') {
      facts.append(h('div', { class: 'fact', style: 'grid-column: 1 / -1' },
        h('div', { class: 'fact__k', text: '마감일·금액' }),
        h('div', { class: 'fact__s', text: '문서에서 찾지 못했어요. 날짜·금액이 있으면 원문을 한 번 더 확인해 주세요.' })));
    }
    const sumCard = h('article', { class: 'card sum', 'aria-labelledby': 'sum-text' },
      h('div', { class: 'sum__top' }, h('span', { class: 'tag', text: r.type.label }), r.sender ? h('span', { class: 'tag', text: r.sender }) : null, tagAI),
      h('p', { class: 'sum__text', id: 'sum-text', text: r.summary }),
      facts.childNodes.length ? facts : null
    );
    result.append(sumCard);

    // AI 상태 안내
    if (st === 'rate' || st === 'cooldown' || st === 'fail') {
      const msg = st === 'fail'
        ? '생성형 AI에 연결하지 못해서 기본 분석으로 보여 드려요.'
        : `무료 AI는 ${current.aiWait}초에 한 번 쓸 수 있어요. 지금은 기본 분석으로 보여 드려요.`;
      const retry = h('button', { type: 'button', class: 'link-btn', text: 'AI로 다시 다듬기' });
      retry.addEventListener('click', () => {
        const left = AI.waitLeft();
        if (left > 0) { toast(`${Math.ceil(left / 1000)}초 뒤에 다시 눌러 주세요.`); return; }
        runAI();
      });
      result.append(h('p', { class: 'ai-wait' }, msg, ' ', retry));
    }

    // 할 일
    const todoKey = 'todo:' + current.key;
    const checked = store.get(todoKey, []);
    const todo = h('ul', { class: 'todo' });
    r.actions.forEach((a, i) => {
      const id = 'todo-' + i;
      const cb = h('input', { type: 'checkbox', id });
      cb.checked = checked.includes(a);
      cb.addEventListener('change', () => {
        const now = store.get(todoKey, []).filter(x => x !== a);
        if (cb.checked) now.push(a);
        store.set(todoKey, now);
      });
      todo.append(h('li', null, cb, h('label', { for: id, text: a })));
    });
    result.append(h('section', { class: 'card sec', 'aria-labelledby': 'h-todo' },
      h('h3', { id: 'h-todo' }, h('span', { class: 'num', text: '1' }), '내가 할 일'), todo));

    // 안 하면
    result.append(h('section', { class: 'card sec', 'aria-labelledby': 'h-ign' },
      h('h3', { id: 'h-ign' }, h('span', { class: 'num', text: '2' }), r.type.key === 'smishing' ? '누르면 생기는 일' : '안 하면 생기는 일'),
      h('p', { class: 'ignore', text: r.ifIgnore }),
      r.basis ? h('p', { class: 'basis', text: '근거: ' + r.basis }) : null));

    // 연락할 곳
    if (r.contacts.length) {
      const list = h('div', { class: 'contacts' });
      for (const c of r.contacts) {
        const num = c.number.replace(/[^\d]/g, '');
        list.append(h('a', { class: 'call' + (c.warn ? ' call--warn' : ''), href: 'tel:' + num },
          h('span', null, c.name, h('small', { text: c.warn ? '문자에 적힌 번호예요. 걸지 마세요' : c.fromDoc ? '문서에 적힌 번호' : '공식 대표번호' })),
          h('b', null, c.number)));
      }
      result.append(h('section', { class: 'card sec', 'aria-labelledby': 'h-call' },
        h('h3', { id: 'h-call' }, h('span', { class: 'num', text: '3' }), '물어볼 곳'), list));
    }

    // 바로 하기 버튼
    result.append(actionBar(r));

    // 어려운 낱말
    if (r.terms.length) {
      result.append(h('details', { class: 'card sec', open: r.terms.length <= 6 },
        h('summary', null, `어려운 낱말 ${r.terms.length}개`),
        h('div', { class: 'terms' }, r.terms.map(t => h('div', { class: 'term' }, h('b', { text: t.word }), h('span', { text: t.meaning }))))));
    }

    // 문장별 쉬운 말
    if (r.plain.length) {
      result.append(h('details', { class: 'card sec' },
        h('summary', null, '문장별로 쉬운 말 보기'),
        h('div', { class: 'plain' }, r.plain.map(p => h('div', { class: 'pair' },
          p.from ? h('div', { class: 'pair__from', text: '원문: ' + p.from }) : null,
          h('div', { class: 'pair__to', text: p.to }))))));
    }

    // AI에게 묻기
    result.append(askBox(r));

    // 난이도
    const d = current.local.difficulty;
    result.append(h('div', { class: 'meter' },
      h('span', null, '원문 읽기 난이도 ', h('b', { text: d.level })),
      h('span', null, '어려운 낱말 ', h('b', { text: d.hardWords + '개' })),
      h('span', null, '문장 평균 ', h('b', { text: d.avgSentence + '자' }))));
    result.append(h('p', { class: 'disclaim', text: '풀어줌은 이해를 돕는 도구예요. 법률 자문이 아니니, 돈을 내거나 중요한 결정을 하기 전에는 보낸 기관 대표번호로 확인하세요.' }));
  }

  /* ---------- 바로 하기 ---------- */
  function actionBar(r) {
    const bar = h('div', { class: 'actions' });
    const speakBtn = h('button', { type: 'button', class: 'act', 'aria-pressed': speaking ? 'true' : 'false' }, svg(speaking ? ICON.stop : ICON.speak), speaking ? '그만 듣기' : '소리로 듣기');
    speakBtn.addEventListener('click', () => speaking ? stopSpeak() : speak(r));
    if (!('speechSynthesis' in window)) speakBtn.disabled = true;
    bar.append(speakBtn);

    if (r.deadline && r.deadline.dday >= 0) {
      const title = `[마감] ${r.type.label}${r.amount ? ' ' + r.amount.text : ''}`;
      const day = r.deadline.iso.replace(/-/g, '');
      const next = new Date(r.deadline.iso + 'T00:00:00'); next.setDate(next.getDate() + 1);
      const day2 = E.isoDate(next).replace(/-/g, '');
      const details = r.summary + '\n\n할 일:\n- ' + r.actions.join('\n- ') + '\n\n(풀어줌으로 정리함)';
      const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${day}/${day2}&details=${encodeURIComponent(details)}`;
      const cal = h('button', { type: 'button', class: 'act' }, svg(ICON.cal), '캘린더에 넣기');
      cal.addEventListener('click', () => {
        const isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document;
        if (isApple) {
          const blob = new Blob([E.makeICS(title, r.deadline.iso, details)], { type: 'text/calendar' });
          const a = h('a', { href: URL.createObjectURL(blob), download: 'pureojum-마감.ics' }); document.body.append(a); a.click(); a.remove();
        } else {
          window.open(gcal, '_blank', 'noopener');
        }
        toast('마감 하루 전과 사흘 전에 알림이 가요.');
      });
      bar.append(cal);
    }

    const share = h('button', { type: 'button', class: 'act' }, svg(ICON.share), '가족에게 물어보기');
    share.addEventListener('click', async () => {
      const text = shareText(r);
      try {
        if (navigator.share) { await navigator.share({ title: '이 안내문 좀 봐줄래?', text }); return; }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(text); toast('복사했어요. 카톡이나 문자에 붙여넣어 보내세요.'); }
      catch (_) { prompt('아래 글을 복사해 보내세요.', text); }
    });
    bar.append(share);

    const again = h('button', { type: 'button', class: 'act' }, svg(ICON.redo), '다른 문서 풀기');
    again.addEventListener('click', () => {
      stopSpeak();
      doc.value = ''; onInput(); result.hidden = true; current = null;
      window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => doc.focus(), 300);
    });
    bar.append(again);
    return bar;
  }
  function shareText(r) {
    const lines = ['[풀어줌] 이 안내문 좀 같이 봐줄래?', '', '요약: ' + r.summary];
    if (r.deadline) lines.push(`마감: ${r.deadline.text} (${r.deadline.ddayText})`);
    if (r.amount) lines.push(`금액: ${r.amount.text} (${r.amount.label})`);
    if (r.scam.level !== 'low') lines.push('주의: ' + (r.scam.level === 'high' ? '사기일 가능성이 높대요' : '사기 신호가 있대요'));
    lines.push('', '할 일:'); r.actions.forEach(a => lines.push('- ' + a));
    lines.push('', '물어보고 싶은 것: ' + r.ask.join(', ') + '?');
    return lines.join('\n');
  }

  /* ---------- 소리로 듣기 ---------- */
  let speaking = false;
  function speak(r) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const parts = [];
    if (r.scam.level === 'high') parts.push('주의하세요. 사기일 가능성이 높아요.');
    parts.push(r.summary);
    if (r.deadline) parts.push(`마감은 ${r.deadline.text.replace(/\(.\)/, '')}이에요.`);
    if (r.amount) parts.push(`금액은 ${r.amount.text}이에요.`);
    parts.push('할 일은 이래요.');
    r.actions.forEach((a, i) => parts.push(`${i + 1}. ${a}`));
    const u = new SpeechSynthesisUtterance(parts.join(' ').replace(/D-(\d+)/g, '$1일 남음'));
    u.lang = 'ko-KR'; u.rate = 0.92;
    const ko = speechSynthesis.getVoices().find(v => /ko/i.test(v.lang));
    if (ko) u.voice = ko;
    u.onend = u.onerror = () => { speaking = false; if (current) render(); };
    speaking = true; render();
    speechSynthesis.speak(u);
  }
  function stopSpeak() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (speaking) { speaking = false; if (current) render(); }
  }

  /* ---------- AI에게 묻기 ---------- */
  function localAnswer(q, r) {
    if (/안\s*(?:내|하)|늦|넘기|지나/.test(q)) return r.ifIgnore + (r.basis ? `\n(근거: ${r.basis})` : '');
    if (/진짜|가짜|사기|믿/.test(q)) return r.scam.level === 'low'
      ? '사기 신호는 찾지 못했어요. 그래도 문서 속 번호 말고, 보낸 기관의 대표번호(인터넷 검색이나 114)로 직접 확인하면 가장 안전해요.'
      : '사기 신호가 있어요: ' + r.scam.reasons.join(' ') + ' 링크를 누르지 말고 대표번호로 확인하세요.';
    if (/나눠|분할|돈이\s*없|형편/.test(q)) return '나눠 내기(분할납부)나 납부 미루기(징수유예)는 기관마다 조건이 달라요. 문서에 적힌 담당 부서나 대표번호에 "분할납부 되나요?"라고 물어보세요.';
    if (/어디|누구|전화|문의/.test(q)) return r.contacts.length ? '아래 번호로 물어보세요: ' + r.contacts.filter(c => !c.warn).map(c => `${c.name} ${c.number}`).join(', ') : '문서에 연락처가 없어요. 정부민원안내콜센터 110에 물어볼 수 있어요.';
    return null;
  }
  function askBox(r) {
    const input = h('input', { type: 'text', placeholder: '예) 이거 안 내면 어떻게 돼요?', 'aria-label': '궁금한 것 묻기', maxlength: '200' });
    const btn = h('button', { type: 'button', text: '묻기' });
    const out = h('div', { class: 'ask__a', 'aria-live': 'polite' });
    async function ask(q) {
      q = (q || input.value).trim();
      if (!q) { input.focus(); return; }
      input.value = q;
      const fallback = localAnswer(q, r);
      if (!useAI.checked || AI.waitLeft() > 0) {
        out.textContent = fallback || (useAI.checked ? `무료 AI가 ${Math.ceil(AI.waitLeft() / 1000)}초 쉬는 중이에요. 잠시 뒤 다시 물어봐 주세요.` : '이 질문은 생성형 AI가 켜져 있어야 답할 수 있어요.');
        return;
      }
      btn.disabled = true; out.replaceChildren(h('span', { class: 'ai-wait' }, h('span', { class: 'spinner' }), '생각하는 중…'));
      try {
        const m = masked || E.maskPersonal(current.local.text);
        out.textContent = await AI.ask(m.text, q);
      } catch (e) {
        out.textContent = fallback || '지금은 AI에 연결하지 못했어요. 잠시 뒤 다시 물어봐 주세요.';
      } finally { btn.disabled = false; }
    }
    btn.addEventListener('click', () => ask());
    input.addEventListener('keydown', e => { if (e.key === 'Enter') ask(); });
    const quick = ['안 하면 어떻게 돼요?', '진짜 보낸 거 맞아요?', '어디에 물어보면 돼요?'];
    if (['fine', 'tax', 'health_ins', 'utility'].includes(r.type.key)) quick.splice(2, 0, '나눠서 낼 수 있어요?');
    return h('section', { class: 'card sec ask', 'aria-labelledby': 'h-ask' },
      h('h3', { id: 'h-ask' }, '더 궁금한 것 묻기'),
      h('div', { class: 'ask__quick' }, quick.map(q => { const b = h('button', { type: 'button', text: q }); b.addEventListener('click', () => ask(q)); return b; })),
      h('div', { class: 'ask__row' }, input, btn),
      out);
  }

  onInput();
  // 주소에 ?sample=fine 처럼 붙이면 그 예시를 바로 보여줘요(시연용)
  const qs = new URLSearchParams(location.search);
  if (qs.get('ai') === '0') useAI.checked = false;
  const pick = qs.get('sample');
  if (pick) {
    const s = window.PureoSamples.SAMPLES.find(x => x.id === pick);
    if (s) { doc.value = s.text(); onInput(); run(); }
  }
})();
