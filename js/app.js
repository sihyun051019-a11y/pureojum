/* 풀어줌 화면
 * 결과는 칸(slot)마다 따로 그려요. AI 결과가 오거나 소리로 듣기를 눌러도
 * 바뀐 칸만 다시 그려서 포커스·체크·펼친 상태가 그대로 남아요. */
(function () {
  const E = window.PureoEngine;
  const AI = window.PureoAI || null;
  const $ = s => document.querySelector(s);
  const doc = $('#doc'), go = $('#go'), result = $('#result'), useAI = $('#use-ai');
  const live = $('#live');
  let current = null;   // 지금 화면의 결과
  let masked = null;    // AI에 보낸(가린) 글
  let aiRun = 0;        // 요청 번호(늦게 온 응답 무시용)
  let slots = {};
  let speakBtn = null;
  let tick = null;      // 다시 시도 카운트다운
  let pickedLang = '';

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
  const NS = 'http://www.w3.org/2000/svg';
  function svg(path, size = 20, vb = '0 0 24 24', sw = 2) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('viewBox', vb); s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    for (const d of [].concat(path)) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', sw); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
      s.append(p);
    }
    return s;
  }
  const ICON = {
    speak: 'M11 5 6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
    stop: 'M7 7h10v10H7z',
    cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v13M7 8l5-5 5 5',
    plus: 'M12 5v14M5 12h14',
    chev: 'M6 9l6 6 6-6',
    warn: 'M12 3 2 20h20L12 3zM12 10v4M12 17.5v.01',
    check: 'M5 12.5l4.5 4.5L19 7',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.01',
    // 매듭이 풀려 곧은 선이 되는 모양(풀어줌 표시)
    untie: 'M3 22C6 9 18 6 20 13c1.6 5.5-6 7.5-7.5 3S16 6 23 9c4 2 5 7 9 7h26M53 11l5 5-5 5',
    arrow: 'M14 6l6 6-6 6'
  };
  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2800);
  }
  function announce(msg) {
    live.textContent = '';
    setTimeout(() => { live.textContent = msg; }, 60);
  }
  function hash(s) { let x = 0; for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return (x >>> 0).toString(36); }
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pureojum:' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem('pureojum:' + k, JSON.stringify(v)); } catch (_) { } }
  };
  const arr = v => Array.isArray(v) ? v : [];
  const str = v => typeof v === 'string' ? v.trim() : '';
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function mask(text) {
    try { const m = E.maskPersonal(text); return m && typeof m.text === 'string' ? m : { text, hits: [] }; }
    catch (_) { return { text, hits: [] }; }
  }

  /* ---------- 글씨 크기 ---------- */
  function setFont(n) {
    n = String([0, 1, 2].includes(+n) ? +n : 0);
    document.documentElement.dataset.font = n;
    document.querySelectorAll('button[data-font]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.font === n)));
    store.set('font', +n);
  }
  document.querySelectorAll('button[data-font]').forEach(b => b.addEventListener('click', () => setFont(b.dataset.font)));
  setFont(store.get('font', 0));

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
    $('#count').textContent = `${n.toLocaleString('ko-KR')}자`;
    $('#clear').hidden = !n;
    go.disabled = n < 8;
  }
  doc.addEventListener('input', onInput);
  $('#clear').addEventListener('click', () => { doc.value = ''; onInput(); doc.focus(); });

  /* 결과가 나오면 입력 카드를 한 줄로 접어요 */
  const inputCard = $('#input-card'), inputBody = $('#input-body'), folded = $('#input-folded'), reopen = $('#reopen');
  function foldInput(on) {
    inputCard.classList.toggle('is-folded', on);
    folded.hidden = !on && !document.body.classList.contains('has-result');
    inputBody.hidden = on;
    reopen.setAttribute('aria-expanded', String(!on));
    reopen.textContent = on ? '고쳐서 다시 풀기' : '접기';
    if (on) $('#input-preview').textContent = doc.value.trim().replace(/\s+/g, ' ').slice(0, 60);
  }
  reopen.addEventListener('click', () => {
    const open = reopen.getAttribute('aria-expanded') === 'true';
    foldInput(open);
    if (!open) { doc.focus(); }
  });
  function resetAll() {
    stopSpeak();
    aiRun++; stopTick();
    current = null; slots = {}; speakBtn = null;
    doc.value = ''; onInput();
    result.hidden = true; result.replaceChildren();
    document.body.classList.remove('has-result');
    folded.hidden = true; inputCard.classList.remove('is-folded'); inputBody.hidden = false;
    window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
    doc.focus({ preventScroll: true });
    announce('새 안내문을 넣을 수 있어요.');
  }

  /* ---------- 예시 ---------- */
  const samplesBox = $('#samples');
  for (const s of window.PureoSamples.SAMPLES) {
    const b = h('button', { type: 'button', class: 'sample' }, s.title, h('small', { text: s.hint }));
    b.addEventListener('click', () => { doc.value = s.text(); onInput(); selectTab(0); run(); });
    samplesBox.append(b);
  }

  /* ---------- 대화상자(닫히면 누른 버튼으로 포커스를 돌려줘요) ---------- */
  function openDialog(dlg, trigger) {
    dlg.addEventListener('close', () => { if (trigger && trigger.isConnected) trigger.focus(); }, { once: true });
    dlg.showModal();
  }
  $('#show-mask').addEventListener('click', e => {
    const m = mask(E.normalize(doc.value));
    const hits = arr(m.hits);
    $('#mask-hits').textContent = hits.length ? `가린 것: ${hits.join(', ')}` : (doc.value.trim() ? '가릴 개인정보를 찾지 못했어요.' : '먼저 안내문을 넣으세요.');
    $('#mask-text').textContent = m.text || '(비어 있음)';
    openDialog($('#mask-dialog'), e.currentTarget);
  });
  function copyDialog(text, trigger) {
    const ta = $('#copy-text'); ta.value = text;
    openDialog($('#copy-dialog'), trigger);
    ta.focus(); ta.select();
  }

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
    const img = $('#ocr-img'); img.src = url; img.alt = '올린 안내문 사진';
    const msg = $('#ocr-msg'), bar = $('#ocr-bar'), pb = $('#ocr-progress'), err = $('#ocr-err');
    err.textContent = '';
    const progress = p => { bar.style.width = p + '%'; pb.setAttribute('aria-valuenow', String(p)); };
    msg.textContent = '글자 읽기 도구를 불러오고 있어요. 처음 한 번만 조금 걸려요.'; progress(5);
    try {
      await loadTesseract();
      const base = new URL('vendor/tesseract/', location.href).href;
      let lastSaid = 0;
      const worker = await Tesseract.createWorker('kor', 1, {
        workerPath: base + 'worker.min.js',
        corePath: base + 'core/',
        langPath: base + 'lang/',
        gzip: true,
        logger: m => {
          if (m.status === 'recognizing text') {
            const p = Math.round(m.progress * 100);
            progress(Math.round(20 + m.progress * 80));
            // 화면 읽기 프로그램이 너무 자주 읽지 않게 25%마다만 글을 바꿔요
            if (p - lastSaid >= 25 || p === 100) { lastSaid = p; msg.textContent = `글자를 읽고 있어요. ${p}%`; }
          } else if (m.progress) progress(Math.round(5 + m.progress * 15));
        }
      });
      const { data } = await worker.recognize(file);
      await worker.terminate();
      const text = (data.text || '').replace(/(?<=[가-힣]) (?=[가-힣](?:\s|$))/g, '').trim();
      progress(100);
      if (text.replace(/\s/g, '').length < 8) {
        msg.textContent = '';
        err.textContent = '글자를 거의 못 읽었어요. 더 밝은 곳에서 글자가 크게 나오게 다시 찍으세요.';
        return;
      }
      msg.textContent = `다 읽었어요(${text.length}자). 틀린 글자가 있으면 고친 뒤 다시 풀 수 있어요.`;
      doc.value = text; onInput(); selectTab(0);
      run();
    } catch (ex) {
      console.warn(ex);
      msg.textContent = '';
      err.textContent = '사진을 읽지 못했어요. 글로 붙여넣거나 다시 찍으세요.';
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
    stopSpeak(); stopTick();
    aiRun++;
    const aiOn = useAI.checked && !!AI;
    current = { local, ai: null, aiState: aiOn ? 'loading' : 'off', key: hash(local.text), retryAt: 0 };
    masked = null;
    document.body.classList.add('has-result');
    foldInput(true);
    buildShell();
    render();
    result.hidden = false;
    result.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'auto' });
    const sc = local.scam && local.scam.level;
    announce('풀이가 나왔어요. ' + (sc === 'high' ? '사기일 가능성이 높아요. ' : sc === 'mid' ? '사기 신호가 있어요. ' : '') + (aiOn ? 'AI가 한 번 더 고쳐 쓰는 중이에요.' : ''));
    if (aiOn) runAI();
  }

  async function runAI() {
    const my = ++aiRun;
    const cur = current;
    if (!cur) return;
    stopTick();
    masked = mask(cur.local.text);
    const wait = AI.waitLeft ? AI.waitLeft() : 0;
    if (wait > 0) {
      cur.aiState = 'cooldown'; cur.retryAt = Date.now() + wait; render(); startTick();
      return;
    }
    cur.aiState = 'loading'; render();
    try {
      const ai = await AI.explain(masked.text, cur.local);
      if (my !== aiRun || cur !== current) return;
      cur.ai = ai && typeof ai === 'object' ? ai : null;
      cur.aiState = cur.ai ? 'done' : 'fail';
    } catch (err) {
      if (my !== aiRun || cur !== current) return;
      cur.aiState = err && err.code === 'rate' ? 'rate' : 'fail';
      const after = err && err.retryAfter ? err.retryAfter * 1000 : 0;
      cur.retryAt = Date.now() + Math.max(after, AI.waitLeft ? AI.waitLeft() : 0);
    }
    render();
    if (cur.aiState === 'done') {
      const n = cur.merged && cur.merged._dropped;
      announce('AI가 쉽게 고쳐 썼어요.' + (n ? ` 원문에 없는 숫자가 나온 문장 ${n}개는 뺐어요.` : ''));
    } else {
      announce('AI에 연결하지 못해서 기본 풀이를 보여 드려요.');
      startTick();
    }
  }

  /* ---------- 다시 시도 카운트다운 ---------- */
  function secsLeft() { return current ? Math.max(0, Math.ceil((current.retryAt - Date.now()) / 1000)) : 0; }
  function stopTick() { clearInterval(tick); tick = null; }
  function startTick() {
    stopTick();
    updateBandCount();
    tick = setInterval(() => { updateBandCount(); if (!secsLeft()) stopTick(); }, 1000);
  }
  function updateBandCount() {
    const slot = slots.band; if (!slot) return;
    const btn = slot.querySelector('.band__btn'), cnt = slot.querySelector('.band__count');
    if (!btn) return;
    const s = secsLeft();
    btn.setAttribute('aria-disabled', String(s > 0));
    btn.textContent = s > 0 ? `다시 시도 (${s}초)` : '다시 시도';
    if (cnt) cnt.textContent = s > 0 ? `${s}초 뒤에 다시 시도할 수 있어요.` : '지금 다시 시도할 수 있어요.';
  }

  /* ---------- 합치기 ---------- */
  // AI 문장에 원문에 없는 금액·날짜·전화번호가 있으면 그 문장은 버려요
  function unsupported(src, s) {
    if (!s || typeof E.unsupported !== 'function') return false;
    try { return arr(E.unsupported(src, s)).length > 0; } catch (_) { return false; }
  }
  function merged() {
    const { local, ai } = current;
    const r = JSON.parse(JSON.stringify(local));
    r.scam = r.scam || { level: 'low', reasons: [] };
    r.scam.reasons = arr(r.scam.reasons);
    r.actions = arr(r.actions); r.terms = arr(r.terms); r.contacts = arr(r.contacts);
    r.plain = arr(local.plainSentences).filter(p => p && p.changed);
    // 빠른 질문 답: 엔진이 만든 로컬 답을 바탕에 깔고, AI 답이 있으면 그 질문만 바꿔요
    r.faq = arr(local.faq).filter(f => f && str(f.q) && str(f.a)).map(f => ({ q: str(f.q), a: str(f.a), src: 'local' }));
    r.translations = {}; r._dropped = 0;
    if (!ai) return r;
    const src = local.text;
    let dropped = 0;
    const ok = s => { s = str(s); if (!s) return false; if (unsupported(src, s)) { dropped++; return false; } return true; };

    const lv = { low: 0, mid: 1, high: 2 };
    // AI는 경고 단계를 한 단계까지만 올릴 수 있어요(AI 혼자 '사기'라고 단정하지 않게)
    const lo = lv[r.scam.level] || 0, aiLv = lv[ai.scamLevel] == null ? 0 : lv[ai.scamLevel];
    const up = Math.max(lo, Math.min(aiLv, lo + 1));
    r.scam.level = ['low', 'mid', 'high'][up];
    if (up > lo) r.scam.raisedByAI = true;
    for (const why of arr(ai.scamReasons)) if (r.scam.level !== 'low' && str(why) && !r.scam.reasons.includes(why) && ok(why)) r.scam.reasons.push(why);

    if (str(ai.summary) && local.scam.level !== 'high' && ok(ai.summary)) r.summary = str(ai.summary);
    const aiActions = arr(ai.actions).filter(ok);
    if (aiActions.length >= 2 && local.type.key !== 'smishing') {
      // 규칙 분석기가 찾은 날짜·금액이 AI 할 일에 빠져 있으면 그 줄만 앞에 붙여요
      const tokens = a => (a.match(/\d+월 \d+일|[\d,]+원|\d+만 원/g) || []);
      const aiText = aiActions.join(' ');
      const key = [r.deadline && r.deadline.text ? String(r.deadline.text).replace(/^\d{4}년 /, '').replace(/\(.\)$/, '') : '', r.amount ? r.amount.text : ''].filter(Boolean);
      const miss = r.actions.filter(a => { const t = tokens(a); return t.length && t.some(x => !aiText.includes(x)); });
      // 마감일·금액이 든 줄을 먼저 살려요
      miss.sort((a, b) => key.filter(k => b.includes(k)).length - key.filter(k => a.includes(k)).length);
      // '가장 먼저 할 일'(로컬 첫 줄)에 날짜·금액이 있으면 늘 맨 위에 둬요
      const first = r.actions[0] && tokens(r.actions[0]).length ? [r.actions[0]] : [];
      const keep = first.concat(miss.filter(a => !first.includes(a))).slice(0, 2);
      const missing = r.actions.filter(a => keep.includes(a));
      r.actions = missing.concat(aiActions).slice(0, 5);
    }
    if (local.type.key === 'general' && ok(ai.ifIgnore)) r.ifIgnore = str(ai.ifIgnore);
    const words = new Set(r.terms.map(t => t.word));
    for (const t of arr(ai.terms)) if (t && str(t.word) && str(t.meaning) && !words.has(t.word) && ok(t.meaning)) { r.terms.push(t); words.add(t.word); }
    r.terms = r.terms.slice(0, 12);
    const aiPlain = arr(ai.plain).filter(p => p && ok(p.to));
    if (aiPlain.length) r.plain = aiPlain;
    for (const f of arr(ai.faq)) {
      if (!f || !str(f.q) || !ok(f.a)) continue;
      const item = { q: str(f.q), a: str(f.a), src: 'ai' };
      const i = r.faq.findIndex(x => x.q.replace(/[\s?]/g, '') === item.q.replace(/[\s?]/g, ''));
      // 사기 신호가 있으면(중간 이상) '진짜 보낸 거 맞아요?'는 규칙 분석기 답을 그대로 둬요
      if (i >= 0 && r.scam.level !== 'low' && /진짜/.test(item.q)) continue;
      if (i >= 0) r.faq[i] = item; else r.faq.push(item);
    }
    const tr = ai.translations && typeof ai.translations === 'object' ? ai.translations : {};
    for (const k of ['en', 'vi', 'zh']) if (str(tr[k]) && ok(tr[k])) r.translations[k] = str(tr[k]);
    r._dropped = dropped + (+ai.dropped || 0);
    return r;
  }

  /* ---------- 결과 틀 ---------- */
  const SLOT_ORDER = ['alert', 'caution', 'band', 'main', 'langs', 'compare', 'todo', 'ignore', 'contacts', 'actions', 'terms', 'plain', 'ask', 'foot'];
  function buildShell() {
    result.replaceChildren();
    slots = {};
    const newBtn = h('button', { type: 'button', class: 'text-btn', 'data-fkey': 'new-top' }, '새 안내문 넣기');
    newBtn.addEventListener('click', resetAll);
    result.append(h('div', { class: 'result__head' }, h('h2', { id: 'result-title', text: '풀이 결과' }), newBtn));
    for (const k of SLOT_ORDER) { slots[k] = h('div', { class: 'slot slot--' + k }); result.append(slots[k]); }
  }
  // 칸 하나만 다시 그려요. 내용이 같으면 그대로 두고, 바뀌면 펼침·포커스를 되살려요
  function patch(name, sig, build) {
    const slot = slots[name]; if (!slot) return;
    if (slot.dataset.sig === sig) return;
    slot.dataset.sig = sig;
    const open = {};
    slot.querySelectorAll('details[data-key]').forEach(d => { open[d.dataset.key] = d.open; });
    const ae = document.activeElement;
    const fk = ae && slot.contains(ae) ? ae.getAttribute('data-fkey') : null;
    const node = build();
    slot.replaceChildren(...(node ? [node] : []));
    slot.querySelectorAll('details[data-key]').forEach(d => { if (d.dataset.key in open) { d.open = open[d.dataset.key]; syncFold(d); } });
    if (fk) { const el = slot.querySelector(`[data-fkey="${fk}"]`); if (el) el.focus({ preventScroll: true }); }
  }

  function render() {
    if (!current) return;
    const r = merged();
    current.merged = r;
    const st = current.aiState;
    patch('alert', JSON.stringify([r.scam.level, r.scam.reasons, r.scam.advice, r.scam.maybeReal]), () => scamAlert(r));
    patch('caution', JSON.stringify([r.caution || '', r.scam.level]), () => cautionBox(r));
    patch('band', st, () => aiBand(st));
    patch('main', JSON.stringify([r.summary, r.actions[0], r.deadline, r.relativeDeadline, r.amount, r.type, r.sender]), () => mainCard(r));
    patch('langs', JSON.stringify(r.translations), () => langBox(r));
    patch('compare', JSON.stringify([r.summary, r.actions, r.ifIgnore]), () => compareBox(r));
    patch('todo', JSON.stringify(r.actions), () => todoBox(r));
    patch('ignore', JSON.stringify([r.ifIgnore, r.basis, r.type.key]), () => ignoreBox(r));
    patch('contacts', JSON.stringify(r.contacts), () => contactsBox(r));
    patch('actions', JSON.stringify([!!(r.deadline && r.deadline.dday >= 0)]), () => actionBar());
    patch('terms', JSON.stringify(r.terms), () => termsBox(r));
    patch('plain', JSON.stringify(r.plain), () => plainBox(r));
    patch('ask', JSON.stringify([r.type.key, r.direction || '']), () => askBox(r));
    patch('foot', 'x', () => footBox());
    if (st === 'cooldown' || st === 'rate' || st === 'fail') updateBandCount();
  }

  /* ---------- 결과 칸들 ---------- */
  function dueWord(n) {
    if (n == null || isNaN(n)) return '';
    if (n < 0) return `${-n}일 지났어요`;
    if (n === 0) return '급해요 · 오늘까지';
    if (n <= 3) return `급해요 · ${n}일 남음`;
    return `${n}일 남음`;
  }

  function scamAlert(r) {
    const lvl = r.scam.level;
    if (lvl !== 'high' && lvl !== 'mid') return null;
    const real = r.scam.maybeReal === true;
    const kicker = real ? '사기 신호가 있어요' : lvl === 'high' ? '사기일 가능성이 높아요' : '사기일 수도 있어요. 먼저 확인하세요';
    // 맨 위 '하지 마세요' 줄과 겹치는 문장(…마세요.)은 빼고, 다음 행동만 남겨요
    const advice0 = r.scam.raisedByAI ? '' : str(r.scam.advice);
    // 진짜 독촉장일 수도 있으면 엔진의 확인 문구(대표번호 포함)를 그대로 큰 글씨로 보여 줘요
    const doNot = real
      ? (advice0 || '문서 속 계좌로 바로 보내지 마세요. 보낸 기관 대표번호로 확인한 뒤 내세요.')
      : arr(r.urls).length
        ? (lvl === 'high' ? '링크를 누르지 마세요. 앱을 깔거나 돈·인증번호를 보내지 마세요.' : '링크는 누르지 마세요. 보낸 곳 대표번호로 직접 전화해 확인하세요.')
        : (lvl === 'high' ? '돈을 보내거나 인증번호를 알려 주지 마세요.' : '돈을 보내기 전에, 보낸 곳에 원래 번호로 직접 전화해 확인하세요.');
    const advice = real ? '' : advice0.split(/(?<=[.?!])\s+/).filter(x => !/마세요\.?$/.test(x)).join(' ');
    const reasons = r.scam.reasons;
    return h('section', { class: 'alert alert--' + lvl, 'aria-labelledby': 'h-alert' },
      h('h3', { class: 'alert__kicker', id: 'h-alert' }, svg(ICON.warn, 16, '0 0 24 24', 2.4), kicker),
      h('p', { class: 'alert__do', text: doNot }),
      advice ? h('p', { class: 'alert__advice', text: advice }) : null,
      reasons.length ? fold('scam-why', `왜 그렇게 봤나요? (${reasons.length}가지)`, h('ul', null, reasons.map(x => h('li', { text: x }))), false, 'alert__why') : null);
  }

  function cautionBox(r) {
    const c = str(r.caution);
    if (!c) return null;
    if ((r.scam.level === 'mid' || r.scam.level === 'high') && c === str(r.scam.advice)) return null;
    return h('div', { class: 'caution' }, svg(ICON.info, 22), h('span', null, h('span', { class: 'sr-only', text: '꼭 확인하세요: ' }), c));
  }

  function aiBand(st) {
    const hits = masked ? arr(masked.hits) : [];
    if (st === 'loading') {
      return h('div', { class: 'band band--loading' },
        h('div', { class: 'band__msg' }, h('span', { class: 'spinner band__ico', 'aria-hidden': 'true' }),
          h('span', null, h('b', { text: 'AI가 한 번 더 쉽게 고쳐 쓰는 중이에요' }), '먼저 이 휴대폰에서 읽은 기본 풀이를 보여 드려요.')));
    }
    if (st === 'done') {
      const n = current && current.merged ? current.merged._dropped : 0;
      return h('div', { class: 'band band--done' },
        h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(ICON.check, 20, '0 0 24 24', 2.6)),
          h('span', null, h('b', { text: 'AI가 쉽게 고쳐 썼어요' }),
            '금액·날짜·번호는 원문과 맞춰 봤어요.',
            n ? ` 원문에 없는 숫자가 나온 문장 ${n}개는 뺐어요.` : '',
            hits.length ? ` 보내기 전에 가린 것: ${hits.join(', ')}.` : '')));
    }
    if (st === 'off') {
      return h('div', { class: 'band band--off' },
        h('div', { class: 'band__msg' }, h('span', null, h('b', { text: '기본 풀이예요' }), 'AI 고쳐 쓰기를 꺼서, 이 휴대폰 안에서만 읽었어요.')));
    }
    // fail · rate · cooldown
    const title = st === 'fail' ? 'AI에 연결하지 못했어요' : 'AI가 잠깐 쉬는 중이에요';
    const btn = h('button', { type: 'button', class: 'band__btn', 'data-fkey': 'retry', 'aria-disabled': 'false' }, '다시 시도');
    btn.addEventListener('click', () => {
      const s = secsLeft();
      if (s > 0) { toast(`${s}초 뒤에 다시 누르세요.`); return; }
      runAI();
    });
    return h('div', { class: 'band band--warn' },
      h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(ICON.warn, 20, '0 0 24 24', 2.4)),
        h('span', null, h('b', { text: title }),
          '지금은 기본 풀이예요. 문장을 더 쉽게 고쳐 쓴 부분은 빠져 있어요. ',
          h('span', { class: 'band__count' }))),
      btn);
  }

  function mainCard(r) {
    const facts = h('div', { class: 'facts' });
    if (r.deadline) {
      const n = r.deadline.dday;
      const soon = n >= 0 && n <= 3;
      facts.append(h('div', { class: 'fact' + (soon ? ' fact--soon' : '') },
        h('div', { class: 'fact__k', text: '마감일' }),
        h('div', { class: 'fact__v', text: String(r.deadline.text || '').replace(/^\d{4}년 /, '') }),
        h('span', { class: 'due' + (n < 0 ? ' due--past' : soon ? ' due--soon' : ''), text: dueWord(n) }),
        r.deadline.label ? h('div', { class: 'fact__s', text: r.deadline.label }) : null));
    }
    // 지급명령처럼 '받은 날부터 2주'만 있고 날짜를 못 정하면, 날짜 대신 그 말을 보여 줘요
    if (!r.deadline && r.relativeDeadline && str(r.relativeDeadline.text)) {
      facts.append(h('div', { class: 'fact fact--soon' },
        h('div', { class: 'fact__k', text: '마감일' }),
        h('div', { class: 'fact__v', text: r.relativeDeadline.text }),
        h('div', { class: 'fact__s', text: '받은 날짜를 적어 두고, 그날부터 세세요.' })));
    }
    if (r.amount) {
      facts.append(h('div', { class: 'fact' },
        h('div', { class: 'fact__k', text: '금액' }),
        h('div', { class: 'fact__v', text: r.amount.text }),
        r.amount.label ? h('div', { class: 'fact__s', text: r.amount.label }) : null));
    }
    if (!r.deadline && !r.relativeDeadline && !r.amount && r.type.key !== 'smishing') {
      facts.append(h('div', { class: 'fact fact--none' },
        h('div', { class: 'fact__k', text: '마감일·금액' }),
        h('div', { class: 'fact__s', text: '문서에서 찾지 못했어요. 원문을 한 번 더 보세요.' })));
    }
    const first = r.actions[0];
    return h('article', { class: 'card main', 'aria-labelledby': 'h-main' },
      h('h3', { class: 'sr-only', id: 'h-main', text: '한눈에 보기' }),
      h('div', { class: 'main__tags' }, h('span', { class: 'tag', text: r.type.label }), r.sender ? h('span', { class: 'tag', text: r.sender }) : null),
      h('p', { class: 'main__sum', text: r.summary }),
      first ? h('div', { class: 'main__first' }, h('div', { class: 'main__first-k', text: '가장 먼저 할 일' }), h('div', { class: 'main__first-v', text: first })) : null,
      facts.childNodes.length ? facts : null);
  }

  const LANGS = [['en', 'English'], ['vi', 'Tiếng Việt'], ['zh', '中文']];
  function langBox(r) {
    const have = LANGS.filter(([k]) => r.translations[k]);
    if (!have.length) return null;
    if (!r.translations[pickedLang]) pickedLang = '';
    const out = h('div');
    const btns = [];
    const show = k => {
      pickedLang = pickedLang === k ? '' : k;
      btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === pickedLang)));
      out.replaceChildren(pickedLang ? h('p', { class: 'langs__text', lang: pickedLang, text: r.translations[pickedLang] }) : '');
    };
    for (const [k, name] of have) {
      const b = h('button', { type: 'button', class: 'pill', lang: k, 'data-lang': k, 'data-fkey': 'lang-' + k, 'aria-pressed': 'false', text: name });
      b.addEventListener('click', () => show(k));
      btns.push(b);
    }
    const box = h('section', { class: 'card langs', 'aria-label': '다른 언어로 보기' },
      h('div', { class: 'langs__row' }, h('span', { text: '다른 언어로 보기' }), btns), out);
    if (pickedLang) { const k = pickedLang; pickedLang = ''; show(k); }
    return box;
  }

  // 어려운 말 → 쉬운 말: 원문과 풀이를 숫자로 나란히 보여 줘요(모두 실제로 센 값)
  function sentencesOf(list) {
    return list.filter(Boolean).flatMap(t => String(t).split(/(?<=[.?!])\s+/)).map(s => s.trim()).filter(s => s.length > 1);
  }
  function compareBox(r) {
    const d = current.local.difficulty;
    if (!d) return null;
    const easy = sentencesOf([r.summary, ...r.actions, r.ifIgnore]);
    if (!easy.length) return null;
    const avg = Math.round(easy.reduce((a, s) => a + s.replace(/\s/g, '').length, 0) / easy.length);
    // 줄어든 게 없으면(짧은 문자 등) 굳이 보여 주지 않아요
    if (avg >= d.avgSentence) return null;
    const mid = h('div', { class: 'compare__mid' });
    const pic = svg([ICON.untie], 64, '0 0 64 32', 2.6);
    pic.setAttribute('height', '32');
    pic.style.color = '#c99a1e';
    mid.append(pic);
    return h('section', { class: 'card compare', 'aria-labelledby': 'h-cmp' },
      h('h3', { id: 'h-cmp', class: 'sr-only', text: '어려운 말을 쉬운 말로 바꾼 정도' }),
      h('div', { class: 'compare__side compare__side--from' },
        h('div', { class: 'compare__k', text: '받은 안내문' }),
        h('ul', null,
          h('li', null, '어려운 낱말 ', h('b', { text: `${d.hardWords}개` })),
          h('li', null, '한 문장 평균 ', h('b', { text: `${d.avgSentence}자` })))),
      mid,
      h('div', { class: 'compare__side compare__side--to' },
        h('div', { class: 'compare__k', text: '풀어 쓴 말' }),
        h('ul', null,
          h('li', null, '쉬운 문장 ', h('b', { text: `${easy.length}개` })),
          h('li', null, '한 문장 평균 ', h('b', { text: `${avg}자` })))),
      h('p', { class: 'compare__cap', text: `원문 읽기 난이도: ${d.level}. 글자 수는 띄어쓰기를 빼고 셌어요.` }));
  }

  function todoBox(r) {
    if (!r.actions.length) return null;
    const todoKey = 'todo:' + current.key;
    const checked = store.get(todoKey, []);
    const todo = h('ul', { class: 'todo' });
    r.actions.forEach((a, i) => {
      const id = 'todo-' + i;
      const cb = h('input', { type: 'checkbox', id, 'data-fkey': 'todo-' + hash(a) });
      cb.checked = checked.includes(a);
      cb.addEventListener('change', () => {
        const now = store.get(todoKey, []).filter(x => x !== a);
        if (cb.checked) now.push(a);
        store.set(todoKey, now);
      });
      todo.append(h('li', null, cb, h('label', { for: id, text: a })));
    });
    return h('section', { class: 'card sec', 'aria-labelledby': 'h-todo' },
      h('h3', { id: 'h-todo' }, h('span', { class: 'num', 'aria-hidden': 'true', text: '1' }), '내가 할 일'), todo);
  }

  function ignoreBox(r) {
    if (!str(r.ifIgnore)) return null;
    return h('section', { class: 'card sec', 'aria-labelledby': 'h-ign' },
      h('h3', { id: 'h-ign' }, h('span', { class: 'num', 'aria-hidden': 'true', text: '2' }), r.type.key === 'smishing' ? '누르면 생기는 일' : '안 하면 생기는 일'),
      h('p', { class: 'ignore', text: r.ifIgnore }),
      r.basis ? h('p', { class: 'basis', text: '근거: ' + r.basis }) : null);
  }

  function contactsBox(r) {
    if (!r.contacts.length) return null;
    const list = h('div', { class: 'contacts' });
    for (const c of r.contacts) {
      const num = String(c.number || '').replace(/[^\d]/g, '');
      if (!num) continue;
      const sub = c.warn ? '문자에 적힌 번호예요. 걸지 마세요' : c.fromDoc ? '문서에 적힌 번호' : '공식 대표번호';
      const showSub = c.warn || !/문서에 적힌/.test(c.name);
      const inner = [h('span', null, c.name, showSub ? h('small', { text: sub }) : null), h('b', null, c.number)];
      // 사기 의심 문자 속 번호는 눌러도 걸리지 않게 링크로 만들지 않아요
      list.append(c.warn ? h('div', { class: 'call call--warn' }, inner) : h('a', { class: 'call', href: 'tel:' + num }, inner));
    }
    return h('section', { class: 'card sec', 'aria-labelledby': 'h-call' },
      h('h3', { id: 'h-call' }, h('span', { class: 'num', 'aria-hidden': 'true', text: '3' }), '물어볼 곳'), list);
  }

  function fold(key, title, body, open, extra) {
    const hint = h('span', { class: 'fold__hint', text: open ? '접기' : '펼치기' });
    const d = h('details', { class: 'fold ' + (extra || ''), 'data-key': key, open: !!open },
      h('summary', { 'data-fkey': 'sum-' + key }, h('span', { class: 'fold__title', text: title }), hint, h('span', { class: 'fold__chev' }, svg(ICON.chev, 18, '0 0 24 24', 2.6))),
      h('div', { class: 'fold__body' }, body));
    d.addEventListener('toggle', () => syncFold(d));
    return d;
  }
  function syncFold(d) { const hint = d.querySelector(':scope > summary .fold__hint'); if (hint) hint.textContent = d.open ? '접기' : '펼치기'; }

  function termsBox(r) {
    if (!r.terms.length) return null;
    const el = fold('terms', `어려운 낱말 풀이 ${r.terms.length}개`,
      h('div', { class: 'terms' }, r.terms.map(t => h('div', { class: 'term' }, h('b', { text: t.word }), h('span', { text: t.meaning })))), false);
    el.classList.add('card');
    return el;
  }
  function plainBox(r) {
    if (!r.plain.length) return null;
    const el = fold('plain', '문장마다 쉬운 말로 보기',
      h('div', { class: 'plain' }, r.plain.map(p => h('div', { class: 'pair' },
        p.from ? h('div', { class: 'pair__from' }, h('span', { class: 'sr-only', text: '원문: ' }), p.from) : null,
        h('div', { class: 'pair__to' }, h('span', { class: 'sr-only', text: '쉬운 말: ' }), p.to)))), false);
    el.classList.add('card');
    return el;
  }

  /* ---------- 바로 하기 ---------- */
  function actionBar() {
    const r = () => current.merged || merged();
    const r0 = r();
    const box = h('div', { class: 'actions' });
    const sub = h('div', { class: 'actions__sub' });
    const hasDue = r0.deadline && r0.deadline.dday >= 0;

    if (hasDue) {
      const cal = h('button', { type: 'button', class: 'act act--primary', 'data-fkey': 'cal' }, svg(ICON.cal), '마감일을 달력에 넣기');
      cal.addEventListener('click', () => addToCalendar(r()));
      box.append(cal);
    }
    speakBtn = h('button', { type: 'button', class: 'act', 'data-fkey': 'speak', 'aria-pressed': 'false' });
    setSpeakBtn();
    speakBtn.addEventListener('click', () => speaking ? stopSpeak() : speak(r()));
    if (!('speechSynthesis' in window)) speakBtn.disabled = true;
    sub.append(speakBtn);

    const share = h('button', { type: 'button', class: 'act', 'data-fkey': 'share' }, svg(ICON.share), '가족에게 물어보기');
    share.addEventListener('click', async () => {
      const text = shareText(r());
      try {
        if (navigator.share) { await navigator.share({ title: '이 안내문 좀 봐 줄래?', text }); return; }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(text); toast('복사했어요. 카톡이나 문자에 붙여넣어 보내세요.'); }
      catch (_) { copyDialog(text, share); }
    });
    sub.append(share);
    box.append(sub);

    const again = h('button', { type: 'button', class: 'text-btn', 'data-fkey': 'new-bottom' }, '새 안내문 넣기');
    again.addEventListener('click', resetAll);
    box.append(h('div', { class: 'again' }, again));
    return box;
  }
  function addToCalendar(r) {
    const title = `[마감] ${r.type.label}${r.amount ? ' ' + r.amount.text : ''}`;
    const details = r.summary + '\n\n할 일:\n- ' + r.actions.join('\n- ') + '\n\n(풀어줌으로 정리함)';
    const isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document;
    if (isApple) {
      const blob = new Blob([E.makeICS(title, r.deadline.iso, details)], { type: 'text/calendar' });
      const a = h('a', { href: URL.createObjectURL(blob), download: 'pureojum-마감.ics' }); document.body.append(a); a.click(); a.remove();
      toast('달력 파일을 열어 추가하세요. 마감 하루 전과 사흘 전에 알림이 가요.');
    } else {
      const day = r.deadline.iso.replace(/-/g, '');
      const next = new Date(r.deadline.iso + 'T00:00:00'); next.setDate(next.getDate() + 1);
      const day2 = E.isoDate(next).replace(/-/g, '');
      const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${day}/${day2}&details=${encodeURIComponent(details)}`;
      window.open(gcal, '_blank', 'noopener');
      toast('구글 달력이 새 창으로 열려요. 저장을 누르세요.');
    }
  }
  function shareText(r) {
    const lines = ['[풀어줌] 이 안내문 좀 같이 봐 줄래?', '', '요약: ' + r.summary];
    if (r.caution) lines.push('확인할 것: ' + r.caution);
    if (r.deadline) lines.push(`마감: ${r.deadline.text} (${dueWord(r.deadline.dday)})`);
    if (r.amount) lines.push(`금액: ${r.amount.text} (${r.amount.label})`);
    if (r.scam.level !== 'low') lines.push('주의: ' + (r.scam.level === 'high' ? '이 문자는 사기일 가능성이 높아요' : '사기일 수도 있어요'));
    lines.push('', '할 일:'); r.actions.forEach(a => lines.push('- ' + a));
    if (arr(r.ask).length) lines.push('', '물어보고 싶은 것: ' + r.ask.join(', ') + '?');
    return lines.join('\n');
  }
  function footBox() {
    return h('p', { class: 'disclaim', text: '풀어줌은 읽는 것을 도와줘요. 법이나 세금을 따져 주지는 못해요. 돈을 내거나 계약하기 전에는 보낸 기관에 전화해서 한 번 더 확인하세요.' });
  }

  /* ---------- 소리로 듣기(버튼은 글자와 aria-pressed만 바꿔요) ---------- */
  let speaking = false;
  function setSpeakBtn() {
    if (!speakBtn) return;
    speakBtn.setAttribute('aria-pressed', String(speaking));
    speakBtn.replaceChildren(svg(speaking ? ICON.stop : ICON.speak), speaking ? '그만 듣기' : '소리로 듣기');
  }
  function speak(r) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const parts = [];
    if (r.scam.level === 'high') parts.push('주의하세요. 사기일 가능성이 높아요.');
    if (r.caution) parts.push(r.caution);
    parts.push(r.summary);
    if (r.deadline) parts.push(`마감은 ${String(r.deadline.text).replace(/\(.\)/, '')}이에요. ${dueWord(r.deadline.dday).replace('·', '')}.`);
    if (r.amount) parts.push(`금액은 ${r.amount.text}이에요.`);
    if (r.actions.length) { parts.push('할 일은 이래요.'); r.actions.forEach((a, i) => parts.push(`${i + 1}. ${a}`)); }
    const u = new SpeechSynthesisUtterance(parts.join(' ').replace(/D-(\d+)/g, '$1일 남음'));
    u.lang = 'ko-KR'; u.rate = 0.92;
    const ko = speechSynthesis.getVoices().find(v => /ko/i.test(v.lang));
    if (ko) u.voice = ko;
    u.onend = u.onerror = () => { if (speaking) { speaking = false; setSpeakBtn(); announce('소리로 읽기를 마쳤어요.'); } };
    speaking = true; setSpeakBtn();
    announce('소리로 읽고 있어요.');
    speechSynthesis.speak(u);
  }
  function stopSpeak() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (speaking) { speaking = false; setSpeakBtn(); }
  }

  /* ---------- 물어보기 ---------- */
  const QUICK = ['안 하면 어떻게 돼요?', '진짜 보낸 거 맞아요?', '어디에 물어보면 돼요?', '나눠서 낼 수 있어요?'];
  const norm = q => String(q || '').replace(/[\s?？.!]/g, '');
  function localAnswer(q, r) {
    if (/안\s*(?:내|하)|늦|넘기|지나/.test(q)) return r.ifIgnore + (r.basis ? `\n(근거: ${r.basis})` : '');
    if (/진짜|가짜|사기|믿/.test(q)) {
      if (r.scam.maybeReal) return '사기 신호가 있지만, 진짜 독촉장일 수도 있어요. 문서 속 번호 말고, 보낸 기관 누리집에서 찾은 대표번호로 확인한 뒤 내세요.';
      return r.scam.level === 'low'
        ? '사기 신호는 찾지 못했어요. 그래도 문서 속 번호 말고, 보낸 기관 누리집에서 찾은 대표번호로 확인하면 가장 안전해요.'
        : '사기 신호가 있어요. ' + r.scam.reasons.join(' ') + '\n링크를 누르지 말고 대표번호로 확인하세요.';
    }
    if (/나눠|분할|돈이\s*없|형편/.test(q)) return '나눠 내기(분할납부)나 내는 날 미루기(징수유예)는 기관마다 조건이 달라요. 문서에 적힌 담당 부서에 "나눠 내도 되나요?"라고 물어보세요.';
    if (/어디|누구|전화|문의/.test(q)) {
      const ok = r.contacts.filter(c => !c.warn);
      return ok.length ? '아래 번호로 물어보세요.\n' + ok.map(c => `${c.name} ${c.number}`).join('\n') : '문서에 연락처가 없어요. 정부민원안내콜센터 110에 물어볼 수 있어요.';
    }
    return null;
  }
  function askBox(r0) {
    const input = h('input', { type: 'text', id: 'ask-input', placeholder: '예) 이거 안 내면 어떻게 돼요?', maxlength: '200', 'data-fkey': 'ask-input' });
    const btn = h('button', { type: 'button', text: '물어보기', 'data-fkey': 'ask-btn' });
    const out = h('div', { class: 'ask__a', 'aria-live': 'polite' });
    const r = () => current.merged || merged();
    const show = (text, src) => out.replaceChildren(text, src ? h('span', { class: 'ask__src', text: src }) : '');
    function faqAnswer(q) {
      return arr(r().faq).find(x => norm(x.q) === norm(q)) || null;
    }
    async function ask(q, quick) {
      q = (q || input.value).trim();
      if (!q) { input.focus(); return; }
      const rr = r();
      const f = faqAnswer(q);
      if (f && str(f.a)) { show(f.a, f.src === 'ai' ? 'AI가 미리 준비한 답이에요. 숫자는 원문과 맞춰 봤어요.' : '이 휴대폰 안에서 찾은 답이에요.'); return; }
      const fallback = localAnswer(q, rr);
      if (quick && fallback) { show(fallback, '이 휴대폰 안에서 찾은 답이에요.'); return; }
      if (!useAI.checked || !AI) { show(fallback || 'AI 고쳐 쓰기가 켜져 있어야 이 질문에 답할 수 있어요. 보낸 기관에 물어보세요.'); return; }
      const wait = AI.waitLeft ? AI.waitLeft() : 0;
      if (wait > 0) { show(fallback || `무료 AI가 ${Math.ceil(wait / 1000)}초 쉬는 중이에요. 잠시 뒤 다시 물어보세요.`, fallback ? '이 휴대폰 안에서 찾은 답이에요.' : ''); return; }
      btn.disabled = true; out.replaceChildren(h('span', { class: 'spinner', 'aria-hidden': 'true' }), ' 답을 찾고 있어요…');
      try {
        const m = masked || mask(current.local.text);
        const mq = mask(q).text;   // 질문 속 이름·번호도 가린 뒤에 보내요
        const a = str(await AI.ask(m.text, mq));
        if (!a) throw new Error('empty');
        if (unsupported(current.local.text, a)) show(fallback || '답에 원문에 없는 숫자가 있어서 보여 드리지 않아요. 보낸 기관에 물어보세요.', fallback ? '이 휴대폰 안에서 찾은 답이에요.' : '');
        else show(a, 'AI 답이에요. 중요한 것은 보낸 기관에 확인하세요.');
      } catch (e) {
        show(fallback || '지금은 AI에 연결하지 못했어요. 잠시 뒤 다시 물어보세요.');
      } finally { btn.disabled = false; }
    }
    btn.addEventListener('click', () => ask());
    input.addEventListener('keydown', e => { if (e.key === 'Enter') ask(); });
    const payLike = r0.direction ? r0.direction === 'pay' : ['fine', 'tax', 'health_ins', 'utility'].includes(r0.type.key);
    const quick = QUICK.filter(q => payLike || q !== '나눠서 낼 수 있어요?');
    const body = h('div', null,
      h('div', { class: 'ask__quick', role: 'group', 'aria-label': '빠른 질문' }, quick.map((q, i) => { const b = h('button', { type: 'button', text: q, 'data-fkey': 'q' + i }); b.addEventListener('click', () => ask(q, true)); return b; })),
      h('label', { for: 'ask-input', class: 'field-label', text: '직접 물어보기' }),
      h('div', { class: 'ask__row' }, input, btn),
      out,
      h('p', { class: 'ask__note', text: '질문 속 이름·번호도 가린 뒤에 AI에 보내요.' }));
    const el = fold('ask', '더 궁금한 것 물어보기', body, false);
    el.classList.add('card');
    return el;
  }

  onInput();
  // 주소에 ?sample=fine 처럼 붙이면 그 예시를 바로 보여 줘요(시연용)
  const qs = new URLSearchParams(location.search);
  if (qs.get('ai') === '0') useAI.checked = false;
  const pick = qs.get('sample');
  if (pick) {
    const s = window.PureoSamples.SAMPLES.find(x => x.id === pick);
    if (s) { doc.value = s.text(); onInput(); run(); }
  }
})();
