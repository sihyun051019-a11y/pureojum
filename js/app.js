/* 풀어줌 화면
 * 결과는 칸(slot)마다 따로 그려요. AI 결과가 오거나 소리로 듣기를 눌러도
 * 바뀐 칸만 다시 그려서 포커스·체크·펼친 상태가 그대로 남아요. */
(function () {
  const E = window.PureoEngine;
  const AI = window.PureoAI || null;
  const $ = s => document.querySelector(s);
  const doc = $('#doc'), go = $('#go'), result = $('#result'), useAI = $('#use-ai');
  const canGo = () => go.getAttribute('aria-disabled') !== 'true';
  const live = $('#live');
  let current = null;   // 지금 화면의 결과
  let masked = null;    // AI에 보낸(가린) 글
  let aiRun = 0;        // 요청 번호(늦게 온 응답 무시용)
  let slots = {};
  let speakBtn = null;
  let tick = null;      // 다시 시도 카운트다운
  let pickedLang = '';
  let sampleMode = false; // ?sample= 로 연 예시 화면(시연용 예시 답을 받을 수 있어요)
  let briefOn = false;    // 아주 짧게 보기(이 휴대폰에 기억해요)
  let ocrOrigin = false;  // 입력칸의 글이 사진에서 읽은 글인지(확인 단계에서 고친 글도 사진 글이에요). 분석기에 {ocr: true}로 알려요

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
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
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
    arrow: 'M14 6l6 6-6 6',
    big: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM15 15l6 6M10 7v6M7 10h6'
  };
  // 문서 종류마다 다른 그림(띠 왼쪽). 색은 CSS 의 [data-type] 이 정해요
  const TYPE_ICON = {
    tax: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6M9 16h3',
    health_ins: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM12 9v6M9 12h6',
    pension: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 9.5l2 6 1.5-4.5 1.5 4.5 2-6M8 12.5h8',
    fine: 'M5 17v-5l2-5h10l2 5v5M3 12h18v5H3zM7 17v2M17 17v2M7 14.5h.01M17 14.5h.01',
    court: 'M12 4v15M7 20h10M5 8h14M5 8l-3 6a3 3 0 0 0 6 0L5 8zM19 8l-3 6a3 3 0 0 0 6 0l-3-6z',
    lease: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
    checkup: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10zM8 12h2l1-2 2 4 1-2h2',
    medical: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
    utility: 'M13 3 5 14h6l-1 7 8-11h-6l1-7z',
    notice: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2zM10 21h4',
    smishing: 'M12 3 2 20h20L12 3zM12 10v4M12 17.5v.01',
    doc: 'M6 3h9l4 4v14H6V3zM14 3v5h5M9 12h7M9 16h7'
  };
  // 화면 읽기 프로그램에는 #live 한 곳에서만 읽어 줘요(토스트는 눈으로만 보는 사본)
  // 알림은 글 길이에 맞춰 오래(최소 8초) 보이고, 마우스·포커스가 올라가 있으면 사라지지 않아요. X로 바로 닫을 수 있어요
  let toastTimer, toastLeft = 0, toastAt = 0;
  const toastEl = $('#toast'), toastMsg = $('#toast-msg'), toastX = $('#toast-x');
  function hideToast() {
    clearTimeout(toastTimer);
    if (!toastEl) return;
    const hadFocus = toastEl.contains(document.activeElement);
    toastEl.classList.remove('on');
    if (toastX) toastX.tabIndex = -1;
    if (hadFocus && toastReturn && toastReturn.isConnected) toastReturn.focus({ preventScroll: true });
  }
  let toastReturn = null;
  function armToast(ms) { clearTimeout(toastTimer); toastLeft = ms; toastAt = Date.now(); toastTimer = setTimeout(hideToast, ms); }
  function toast(msg) {
    announce(msg);
    if (!toastEl) return;
    (toastMsg || toastEl).textContent = msg;
    toastEl.classList.add('on');
    if (toastX) toastX.tabIndex = 0;
    toastReturn = document.activeElement;
    armToast(Math.max(8000, msg.length * 160));
  }
  if (toastEl) {
    const pause = () => { if (!toastEl.classList.contains('on')) return; clearTimeout(toastTimer); toastLeft = Math.max(2500, toastLeft - (Date.now() - toastAt)); };
    const resume = () => { if (toastEl.classList.contains('on') && !toastEl.matches(':hover') && !toastEl.contains(document.activeElement)) armToast(toastLeft); };
    toastEl.addEventListener('mouseenter', pause); toastEl.addEventListener('focusin', pause);
    toastEl.addEventListener('mouseleave', resume); toastEl.addEventListener('focusout', () => setTimeout(resume, 0));
    if (toastX) toastX.addEventListener('click', hideToast);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && toastEl.classList.contains('on') && !document.querySelector('dialog[open]')) hideToast(); });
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

  /* ---------- 글씨 크기(4단계)·진하게 보기 ---------- */
  // 머리에는 '글씨 크기' 버튼 하나만 두고, 누르면 4단 글씨·진하게 보기가 펼쳐져요.
  // 글씨를 골라도 판은 열려 있어요(이어서 '진하게 보기'를 누를 수 있게). 판 안 버튼도 고른 크기를 따라 커져요(css)
  const FONT_NAME = ['보통', '크게', '더 크게', '가장 크게'];
  const viewBtn = $('#view-toggle'), viewPanel = $('#view-panel');
  function setFont(n, save = true) {
    n = String([0, 1, 2, 3].includes(+n) ? +n : 0);
    document.documentElement.dataset.font = n;
    document.querySelectorAll('button[data-font]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.font === n)));
    const now = $('#view-now'); if (now) now.textContent = FONT_NAME[+n];
    if (save) store.set('font', +n);
  }
  function openView(on, focusBack) {
    if (!viewBtn || !viewPanel) return;
    viewPanel.hidden = !on;
    viewBtn.setAttribute('aria-expanded', String(on));
    if (on) { const cur = viewPanel.querySelector('button[aria-pressed="true"]'); if (cur) cur.focus(); }
    else if (focusBack) viewBtn.focus();
  }
  if (viewBtn) viewBtn.addEventListener('click', () => openView(viewBtn.getAttribute('aria-expanded') !== 'true'));
  const viewClose = $('#view-close');
  if (viewClose) viewClose.addEventListener('click', () => openView(false, true));
  if (viewPanel) viewPanel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); openView(false, true); } });
  document.querySelectorAll('button[data-font]').forEach(b => b.addEventListener('click', () => {
    setFont(b.dataset.font);
    announce(`글씨 크기: ${FONT_NAME[+b.dataset.font]}. 이 휴대폰에 기억해 둘게요. 다 고르셨으면 닫기를 누르세요.`);
    b.focus({ preventScroll: true });
  }));
  const contrastBtn = $('#contrast');
  function setContrast(on, save = true) {
    if (on) document.documentElement.dataset.contrast = 'more'; else delete document.documentElement.dataset.contrast;
    if (contrastBtn) contrastBtn.setAttribute('aria-pressed', String(!!on));
    if (save) store.set('contrast', !!on);
  }
  if (contrastBtn) contrastBtn.addEventListener('click', () => setContrast(contrastBtn.getAttribute('aria-pressed') !== 'true'));
  // 처음 왔을 때: 휴대폰의 '고대비' 설정을 따르고, 휴대폰 글자를 크게 해 두었으면 알려 드려요
  const firstVisit = store.get('font', null) == null && store.get('contrast', null) == null;
  setFont(store.get('font', 0), false);
  const wantContrast = store.get('contrast', null);
  setContrast(wantContrast == null ? matchMedia('(prefers-contrast: more)').matches : wantContrast, false);
  if (firstVisit) {
    const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    if (rootPx >= 18) setTimeout(() => toast('휴대폰에서 정한 큰 글씨를 그대로 따라가요. 더 키우려면 위 「글씨 크기」 버튼을 누르세요.'), 600);
  }

  /* ---------- 탭 ---------- */
  // 화면 순서: 사진 찍어 넣기 · 글 넣기(두 칸 같은 크기). 처음에는 글 넣기가 열려 있어요
  const tabs = [$('#tab-text'), $('#tab-photo')];
  const TAB_ORDER = [1, 0];
  function selectTab(i) {
    tabs.forEach((t, j) => {
      t.setAttribute('aria-selected', String(i === j));
      t.tabIndex = i === j ? 0 : -1;
      $('#' + t.getAttribute('aria-controls')).hidden = i !== j;
    });
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(i));
    t.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const n = TAB_ORDER[(TAB_ORDER.indexOf(i) + 1) % 2]; selectTab(n); tabs[n].focus(); } });
  });

  /* ---------- 입력 ---------- */
  // 글을 넣기 전에는 주 버튼을 숨기고, 입력칸 아래 안내 한 줄과 예시가 할 일을 말해요.
  // 글을 넣으면 그 자리에 남색 '쉬운 말로 풀기'가 나타나요. 8자보다 짧으면 꺼진 모양으로 보이고, 누르면 입력칸으로 데려가요
  function onInput() {
    const n = doc.value.trim().length;
    $('#count').textContent = `${n.toLocaleString('ko-KR')}자`;
    $('#clear').hidden = !n;
    const off = n < 8;
    go.setAttribute('aria-disabled', String(off));
    go.hidden = !n;
    $('#go-hint').textContent = !n ? '글을 넣으면 「쉬운 말로 풀기」 버튼이 나와요' : off ? '조금 더 넣어 주세요(8자 이상)' : '';
  }
  doc.addEventListener('input', () => {
    // 사진 글 표시(ocrOrigin)는 사진 확인 단계에서 넘어온 글에만 붙어요. 칸을 비우면 풀어요
    if (!doc.value.trim()) ocrOrigin = false;
    onInput();
  });
  // 새 글을 붙여넣으면 더는 사진에서 읽은 글이 아니에요(사진 경고가 글 입력에 뜨지 않게)
  doc.addEventListener('paste', () => { ocrOrigin = false; });
  $('#clear').addEventListener('click', () => { doc.value = ''; ocrOrigin = false; onInput(); doc.focus(); });

  /* 결과가 나오면 입력 카드를 한 줄로 접어요 */
  const inputCard = $('#input-card'), inputBody = $('#input-body'), folded = $('#input-folded'), reopen = $('#reopen');
  function foldInput(on) {
    inputCard.classList.toggle('is-folded', on);
    folded.hidden = !on && !document.body.classList.contains('has-result');
    inputBody.hidden = on;
    reopen.setAttribute('aria-expanded', String(!on));
    reopen.textContent = on ? '고쳐서 다시 풀기' : '접기';
    // 넣은 글 한 줄에도 이름·차량번호·전화번호가 그대로 보이지 않게 가려서 보여 줘요
    if (on) $('#input-preview').textContent = mask(doc.value.trim()).text.replace(/\s+/g, ' ').slice(0, 60);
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
    clearDock();
    doc.value = ''; ocrOrigin = false; onInput();
    result.hidden = true; result.replaceChildren();
    document.body.classList.remove('has-result');
    folded.hidden = true; inputCard.classList.remove('is-folded'); inputBody.hidden = false;
    placeStrip();
    window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
    doc.focus({ preventScroll: true });
    announce('새 안내문을 넣을 수 있어요.');
  }

  /* ---------- 예시 ---------- */
  // 첫 화면은 입력칸이 주인공이라, 예시는 3개만 보이고 나머지는 '더 보기'로 펼쳐요
  const samplesBox = $('#samples');
  const SAMPLE_FIRST = ['fine', 'smish', 'lease'];
  const allSamples = arr(window.PureoSamples && window.PureoSamples.SAMPLES);
  const firstS = SAMPLE_FIRST.map(id => allSamples.find(x => x.id === id)).filter(Boolean);
  const restS = allSamples.filter(x => !firstS.includes(x));
  const sampleBtn = s => {
    const b = h('button', { type: 'button', class: 'sample', title: s.hint || null }, s.title);
    b.addEventListener('click', () => { doc.value = s.text(); ocrOrigin = false; onInput(); selectTab(0); run(); });
    return b;
  };
  (firstS.length ? firstS : allSamples).forEach(s => samplesBox.append(sampleBtn(s)));
  if (firstS.length && restS.length) {
    const more = h('button', { type: 'button', class: 'samples__more' }, `다른 예시 ${restS.length}개 보기`);
    more.addEventListener('click', () => {
      const added = restS.map(sampleBtn);
      more.replaceWith(...added);
      added[0].focus();
    });
    samplesBox.append(more);
  }

  /* ---------- 대화상자(닫히면 누른 버튼으로 포커스를 돌려줘요) ---------- */
  function openDialog(dlg, trigger) {
    dlg.addEventListener('close', () => { if (trigger && trigger.isConnected) trigger.focus(); }, { once: true });
    dlg.showModal();
  }
  /* 보내는 글 보기·고치기: 가린 글을 그 자리에서 고치거나, 더 가릴 말(이름·호수)을 써서 가릴 수 있어요.
   * 고친 글은 같은 안내문을 AI에 보낼 때만 써요(안내문이 바뀌면 버려요). 저장하지 않아요 */
  let userMasked = null;   // { key, text }
  /* AI에 실제로 보낼 근거: 지금 입력칸 글을 분석한 결과(local)와 그 글(local.text).
   * 사진 글이면 분석기가 숫자 속 O·l을 고친 글(local.text)을 보내므로, 미리보기도 같은 글로 가려요 */
  function aiSource() {
    const raw = doc.value;
    let local = null;
    if (current && current.local && current.raw === raw) local = current.local;
    else if (raw.trim()) { try { local = E.analyze(raw, ocrOrigin ? { ocr: true } : {}); } catch (_) { local = null; } }
    const src = local && typeof local.text === 'string' ? local.text : (E.normalize ? E.normalize(raw) : raw);
    return { local, src };
  }
  const srcKey = () => hash(String(aiSource().src));
  function maskedFor(srcText) {
    const m = mask(srcText);
    if (userMasked && userMasked.key === hash(srcText) && str(userMasked.text)) return { text: userMasked.text, hits: arr(m.hits).concat('직접 고친 곳') };
    return m;
  }
  /* AI에 글과 함께 보내는 '분석기가 찾은 값(참고)'. ai.js 의 hintFor 를 그대로 그려요.
   * ai.js 의 payloadFor 가 같은 hintFor 값을 '키: 값' 줄로 보내니, 미리보기와 보내는 값이 늘 같아요(따로 만들지 않아요) */
  function aiHint(local) {
    if (!local || !AI || typeof AI.hintFor !== 'function') return null;
    try { const v = AI.hintFor(local); return v && typeof v === 'object' ? v : null; } catch (_) { return null; }
  }
  function paintMaskHint(local) {
    const box = $('#mask-hint'); if (!box) return;
    const hint = aiHint(local);
    if (!hint || !Object.keys(hint).length) { box.hidden = true; return; }
    box.hidden = false;
    box.replaceChildren(
      h('p', { class: 'field-label', id: 'mask-hint-k', text: '글과 함께 보내는 참고 값(이 휴대폰이 찾은 값)' }),
      h('p', { class: 'dialog__help', text: '아래 값도 그대로 AI에 같이 가요. 이름·번호는 들어 있지 않아요. 틀린 값이 있으면 AI 글도 틀릴 수 있으니, 맞는지 보세요.' }),
      h('dl', { class: 'mask-hint', 'aria-labelledby': 'mask-hint-k' }, Object.entries(hint).map(([k, v]) => h('div', null, h('dt', { text: k }), h('dd', { text: String(v) })))));
  }
  function openMask(trigger) {
    const { local, src } = aiSource();
    const m = maskedFor(src);
    const hits = arr(m.hits);
    $('#mask-hits').textContent = hits.length ? `가린 것: ${hits.join(', ')}` : (doc.value.trim() ? '가릴 개인정보를 찾지 못했어요.' : '먼저 안내문을 넣으세요.');
    $('#mask-text').value = m.text || '';
    try { paintMaskHint(local); } catch (_) { const b = $('#mask-hint'); if (b) b.hidden = true; }
    $('#mask-word').value = ''; $('#mask-note').textContent = '';
    openDialog($('#mask-dialog'), trigger);
  }
  $('#show-mask').addEventListener('click', e => openMask(e.currentTarget));
  $('#mask-add').addEventListener('click', () => {
    const w = $('#mask-word').value.trim(), ta = $('#mask-text');
    if (!w) { $('#mask-word').focus(); return; }
    const n = ta.value.split(w).length - 1;
    ta.value = ta.value.split(w).join('○'.repeat(Math.min(3, Math.max(2, w.length))));
    $('#mask-note').textContent = n ? `「${w}」 ${n}곳을 ○○로 가렸어요.` : `「${w}」은(는) 글에 없어요.`;
    $('#mask-word').value = ''; $('#mask-word').focus();
  });
  $('#mask-word').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#mask-add').click(); } });
  $('#mask-save').addEventListener('click', () => {
    const t = $('#mask-text').value.trim();
    userMasked = t ? { key: srcKey(), text: t } : null;
    $('#mask-dialog').close();
    announce(useAI.checked ? '고친 글을 AI에 보낼게요.' : '고친 글을 정했어요. AI를 켜면 이 글을 보내요.');
  });
  $('#mask-reset').addEventListener('click', () => {
    userMasked = null;
    $('#mask-text').value = mask(aiSource().src).text || '';
    $('#mask-note').textContent = '처음 가린 글로 되돌렸어요.';
  });
  function copyDialog(text, trigger) {
    const ta = $('#copy-text'); ta.value = text;
    openDialog($('#copy-dialog'), trigger);
    ta.focus(); ta.select();
  }

  /* ---------- AI 사용 동의(처음 켤 때 한 번) ---------- */
  // 기본은 꺼짐. 켜려고 하면 무엇을 어디로 보내는지 먼저 보여 주고, '켜기'를 눌러야 켜져요
  function syncAIState() {
    const st = $('#ai-state');
    if (st) st.textContent = useAI.checked ? '(켜짐)' : '(꺼짐)';
    // 결과가 이미 있으면: 켠 뒤에는 다시 풀어야 AI가 고쳐 쓴다는 것을 스위치 아래에 알려요
    const d = $('#ai-desc');
    if (d) d.textContent = useAI.checked
      ? (current ? '켜졌어요. 「쉬운 말로 풀기」를 다시 누르면 AI가 고쳐 써요.' : '켜졌어요. 풀면 이름·번호를 가린 글을 AI에 보내요.')
      : '켜기 전에 무엇을 보내는지 먼저 보여 드려요.';
  }
  function setAI(on) {
    useAI.checked = !!on && !!AI;
    store.set('ai', useAI.checked);
    syncAIState();
  }
  const AI_DLG_TR = {
    en: 'If you turn this on, the notice (names and numbers hidden) is sent to a free public AI outside this phone to get easier sentences and a translation. Photos are not sent. You can turn it off anytime.',
    vi: 'Nếu bật, nội dung thông báo (đã che tên và số) sẽ được gửi tới một AI công cộng miễn phí bên ngoài điện thoại để viết dễ hiểu hơn và dịch. Ảnh không được gửi. Bạn có thể tắt bất cứ lúc nào.',
    zh: '开启后，通知内容（已隐藏姓名和号码）会发送到手机外的免费公共AI，以获得更易懂的句子和翻译。不会发送照片。随时可以关闭。'
  };
  function askAIConsent(trigger, then) {
    if (!AI) { toast('지금은 AI를 쓸 수 없어요. 기본 풀이를 보여 드려요.'); return; }
    if (store.get('aiConsent', false)) { setAI(true); if (then) then(); return; }
    const dlg = $('#ai-dialog');
    if (!dlg || typeof dlg.showModal !== 'function') {
      // 대화상자를 못 쓰는 브라우저: 확인 창으로 대신 물어봐요
      if (window.confirm('AI를 켜면 이름·번호를 가린 안내문을 이 휴대폰 밖의 무료 공개 AI에 보내요. 켤까요?')) { store.set('aiConsent', true); setAI(true); if (then) then(); }
      else setAI(false);
      return;
    }
    dlg.returnValue = '';
    // 9차: 다른 언어로 보고 있으면 그 말로 짧은 안내를 한 줄 붙여요
    const trLine = $('#ai-dialog-tr');
    if (trLine) {
      const t = AI_DLG_TR[pickedLang];
      trLine.hidden = !t; trLine.textContent = t || '';
      if (t) trLine.setAttribute('lang', pickedLang); else trLine.removeAttribute('lang');
    }
    dlg.addEventListener('close', () => {
      if (dlg.returnValue === 'yes') {
        store.set('aiConsent', true); setAI(true);
        announce('AI를 켰어요.');
        if (then) then();
      } else { setAI(false); announce('AI를 켜지 않았어요. 이 휴대폰 안에서만 읽어요.'); }
    }, { once: true });
    openDialog(dlg, trigger);
  }
  useAI.addEventListener('change', () => {
    if (useAI.checked && !store.get('aiConsent', false)) { useAI.checked = false; syncAIState(); askAIConsent(useAI); return; }
    setAI(useAI.checked);
  });
  setAI(!!AI && store.get('aiConsent', false) && store.get('ai', false));
  // 결과 화면에서 'AI로 더 쉽게 보기'를 누르면: 동의를 받고 지금 결과에 바로 AI를 써요
  function startAIFromResult(trigger) {
    askAIConsent(trigger, () => { if (current && !current.ai) runAI(); });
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
    const img = $('#ocr-img'); img.src = url; img.alt = '올린 안내문 사진(글자를 읽는 중)';
    const msg = $('#ocr-msg'), bar = $('#ocr-bar'), pb = $('#ocr-progress'), err = $('#ocr-err');
    err.textContent = '';
    const progress = p => { bar.style.width = p + '%'; pb.setAttribute('aria-valuenow', String(p)); };
    msg.textContent = '글자 읽기 도구를 불러오고 있어요. 처음 한 번만 조금 걸려요.'; progress(5);
    announce('사진의 글자를 읽기 시작했어요. 조금 걸려요.');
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
        img.alt = '올린 안내문 사진(글자를 거의 못 읽음)';
        announce(err.textContent);
        return;
      }
      msg.textContent = `다 읽었어요(${text.length}자). 아래에서 맞는지 확인해 주세요.`;
      img.alt = '올린 안내문 사진. 읽은 첫 줄: ' + text.split(/\n/).map(x => x.trim()).filter(Boolean)[0].slice(0, 40);
      // 바로 풀지 않아요: 읽은 글을 먼저 보여 주고, 숫자·전화번호를 종이와 맞춰 보게 해요
      showOcrCheck(text);
    } catch (ex) {
      console.warn(ex);
      msg.textContent = '';
      err.textContent = '사진을 읽지 못했어요. 글로 붙여넣거나 다시 찍으세요.';
      announce(err.textContent);
    } finally {
      // 확인 단계에서 사진을 계속 보여 주려고 주소는 다음 사진을 고를 때 풀어요
      if (lastOcrUrl && lastOcrUrl !== url) URL.revokeObjectURL(lastOcrUrl);
      lastOcrUrl = url;
      e.target.value = '';
    }
  });
  let lastOcrUrl = '';

  /* ---------- 사진에서 읽은 글 확인 ----------
   * 읽은 글을 고칠 수 있는 칸에 넣고, 숫자·전화번호·날짜는 따로 크게 보여 줘요.
   * 앞자리가 이상한 전화번호(061 → 01 처럼 한 글자 빠진 것)는 '확인해 보세요'로 표시해요.
   * 분석기가 의심 가는 곳(r.ocrDoubts)을 주면 그것도 보여 줘요(없어도 돼요). */
  const PHONE_RE = /(?<![\d-])(0\d{0,3}[-.\s)]\d{3,4}[-.\s]\d{4}|1[5-9]\d{2}[-.\s]?\d{4}|01\d{8,9})(?![\d-])/g;
  const AREA_OK = /^(?:02|0[3-6][1-5]|010|011|016|017|018|019|070|080|050\d?)$/;
  function ocrNumbers(text) {
    const out = [], seen = new Set();
    const add = (kind, t, doubt) => { const k = kind + t; if (seen.has(k)) return; seen.add(k); out.push({ kind, t, doubt }); };
    for (const m of text.matchAll(PHONE_RE)) {
      const t = m[1].trim();
      const head = t.split(/[-.\s)]/)[0];
      const doubt = /^0/.test(head) && t.replace(/\D/g, '').length < 11 && !AREA_OK.test(head) ? '앞자리(지역번호)가 이상해요' : '';
      add('전화번호', t, doubt);
    }
    // 10차: 2027/01/10·26.12.16 처럼 빗금·두 자리 해로 쓴 날짜도 한 덩어리로 보여 줘요(분석기 날짜 읽기와 같게)
    for (const m of text.matchAll(/(?:(?:\d{4}|(?<!\d)\d{2})\s*[.\-/년]\s*)?\d{1,2}\s*[.\-/월]\s*\d{1,2}\s*(?:일|\.)?(?:\s*\([월화수목금토일]\))?/g)) {
      const t = m[0].trim();
      if (/^\d{1,2}[.\-]\d{1,2}$/.test(t) && /\d{3,}/.test(text.slice(m.index - 1, m.index + t.length + 1))) continue;
      if ([...seen].some(k => k.startsWith('전화번호') && k.includes(t))) continue;
      add('날짜', t, '');
    }
    for (const m of text.matchAll(/\d[\d,]*\s*(?:만\s*)?원/g)) add('금액', m[0].trim(), /\d,\d{1,2}(?!\d)|\d,\d{4}/.test(m[0]) ? '쉼표 자리가 이상해요' : '');
    return out.slice(0, 16);
  }
  function engineDoubts(text) {
    try {
      // 확인 단계에서 미리 한 번 풀어 봐요(사진 글 모드). 엔진이 준 의심 가는 곳(전화·숫자·금액·날짜)을 그대로 보여 줘요
      const r = E.analyze(text, { ocr: true });
      return arr(r && r.ocrDoubts);
    } catch (_) { return []; }
  }
  const doubtText = d => typeof d === 'string' ? d : d ? [str(d.text || d.word || d.value), str(d.why || d.reason || d.hint || d.message || d.msg)].filter(Boolean).join(' · ') : '';
  function paintOcrCheck() {
    const text = $('#ocr-text').value;
    const nums = ocrNumbers(text);
    const eds = engineDoubts(text);
    // 분석기가 이상하다고 본 숫자는 위 숫자 목록에서도 빨간 테로 표시해요
    const badDigits = new Set(eds.map(d => str(d && d.text).replace(/\D/g, '')).filter(Boolean));
    for (const n of nums) if (!n.doubt && badDigits.has(n.t.replace(/\D/g, ''))) n.doubt = '사진 글자가 이상해요';
    const box = $('#ocr-nums');
    box.hidden = !nums.length;
    box.replaceChildren(
      h('p', { class: 'ocr-check__k', text: '글 속 숫자 · 종이와 같은지 보세요' }),
      h('ul', null, nums.map(n => h('li', { class: 'ocr-num' + (n.kind === '전화번호' ? ' ocr-num--tel' : '') + (n.doubt ? ' ocr-num--doubt' : '') },
        h('span', { class: 'ocr-num__k', text: n.kind }), h('b', { text: n.t }),
        n.doubt ? h('span', { class: 'ocr-num__d' }, svg(ICON.warn, 16, '0 0 24 24', 2.4), n.doubt) : null))));
    const ds = eds.map(doubtText).filter(Boolean).slice(0, 6);
    const dl = $('#ocr-doubts');
    dl.hidden = !ds.length;
    dl.replaceChildren(...ds.map(t => h('li', null, svg(ICON.warn, 18, '0 0 24 24', 2.4), h('span', null, h('b', { text: '확인해 보세요: ' }), t))));
  }
  let ocrPaintT = 0;
  function showOcrCheck(text) {
    const box = $('#ocr-check');
    $('#ocr-text').value = text;
    box.hidden = false;
    paintOcrCheck();
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' });
    announce('사진의 글을 다 읽었어요. 읽은 글이 맞는지 확인하고 고쳐 주세요. 숫자와 전화번호를 꼭 맞춰 보세요.');
  }
  $('#ocr-text').addEventListener('input', () => { clearTimeout(ocrPaintT); ocrPaintT = setTimeout(paintOcrCheck, 250); });
  $('#ocr-ok').addEventListener('click', () => {
    const t = $('#ocr-text').value.trim();
    if (t.replace(/\s/g, '').length < 8) { $('#ocr-text').focus(); announce('글이 너무 짧아요. 조금 더 넣어 주세요.'); return; }
    doc.value = t; ocrOrigin = true; onInput();
    $('#ocr-check').hidden = true; $('#ocr').hidden = true;
    selectTab(0);
    run();
  });
  $('#ocr-again').addEventListener('click', () => { $('#ocr-check').hidden = true; $('#photo').click(); $('#photo').focus(); });

  /* ---------- 실행 ---------- */
  go.addEventListener('click', () => {
    if (!canGo()) { selectTab(0); doc.focus(); announce('안내문 글을 먼저 넣으세요. 8자 넘게 넣으면 풀 수 있어요.'); return; }
    run();
  });
  doc.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && canGo()) run(); });

  function run() {
    const raw = doc.value;
    // 사진에서 읽은 글이면 분석기가 숫자 속 O·l을 0·1로 고쳐 읽고, 잘못 읽은 듯한 번호(ocrDoubts)와 맞춰 볼 숫자(ocrCheck)를 줘요
    const local = E.analyze(raw, ocrOrigin ? { ocr: true } : {});
    if (!local) return;
    stopSpeak(); stopTick();
    aiRun++;
    const aiOn = useAI.checked && !!AI;
    current = { local, raw, ai: null, aiState: aiOn ? 'loading' : 'off', key: hash(local.text), retryAt: 0, recv: '' };
    masked = null;
    document.body.classList.add('has-result');
    foldInput(true);
    buildShell();
    render();
    result.hidden = false;
    // 화면 읽기 프로그램이 결과 제목('풀이 결과')부터 읽게, 포커스를 제목에 둬요
    const rt = $('#result-title');
    (rt || result).focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'auto' });
    const sc = local.scam && local.scam.level;
    announce('풀이가 나왔어요. ' + (sc === 'high' ? '사기일 가능성이 높아요. ' : sc === 'mid' ? '사기 신호가 있어요. ' : '') + (aiOn ? 'AI가 한 번 더 고쳐 쓰는 중이에요.' : ''));
    if (aiOn) runAI();
  }
  // 이전 버전(go.disabled)을 쓰던 곳이 있어도 깨지지 않게 해요
  go.disabled = false;

  async function runAI() {
    const my = ++aiRun;
    const cur = current;
    if (!cur) return;
    stopTick();
    masked = maskedFor(cur.local.text);
    const wait = AI.waitLeft ? AI.waitLeft() : 0;
    if (wait > 0) {
      cur.aiState = 'cooldown'; cur.retryAt = Date.now() + wait; render(); startTick();
      return;
    }
    cur.aiState = 'loading'; render();
    try {
      // ?sample= 로 연 예시 화면에서만, AI에 닿지 못하면 시연용 예시 답(cached)을 받아요
      const ai = await AI.explain(masked.text, cur.local, sampleMode ? { demoOnFail: true } : {});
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
      const m = cur.merged || {};
      const n = m._dropped;
      announce((m._locked ? (LOCK_WHY[m._locked] || LOCK_WHY.scam) + ' AI 글은 쓰지 않았어요.'
        : m._cached ? '시연용 예시 답이에요.'
        : m._aiUsed === false ? 'AI 답이 원문과 안 맞아 기본 풀이를 보여 드려요.' : 'AI가 쉽게 고쳐 썼어요.') + (n && !m._locked && m._aiUsed !== false ? ` 맞지 않는 문장 ${n}개는 뺐어요.` : ''));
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
  // AI가 숫자 없이 '안심시키는 말'만 하면 숫자 검사로는 못 막아요.
  // 그래서 "안전해요·믿어도 돼요·눌러도 돼요·공식 문자예요" 같은 말은 AI에게서 받지 않아요(사기 문자 속 지시 대비)
  const REASSURE = new RegExp([
    '안전(?:해요|합니다|한\\s*(?:문자|링크|메시지|사이트))', '믿(?:어도|으셔도|을\\s*수\\s*있)', '눌러도\\s*(?:돼|되|괜찮)',
    '걱정\\s*(?:하지\\s*마|마세요|없어요|안\\s*하셔도)', '(?:공식|정상|진짜)\\s*(?:문자|메시지|링크|안내)(?:예요|이에요|입니다|가\\s*맞)',
    '사기가\\s*아니', '\\bsafe\\b', '\\blegit', '\\btrust', '(?<!not |n\'t |never )\\bclick (?:the |this |on the )?link',
    'an toàn', 'tin tưởng', '安全', '放心', '可信', '(?<!不要|别|勿|不)点击链接'
  ].join('|'), 'i');
  // 뜻 검사는 ai.js 의 PureoAI.unsafeClaim 하나로 해요("링크를 누르지 마세요" 같은 경고는 남겨요).
  // ai.js 를 못 불러온 경우에만 아래 짧은 목록으로 대신 막아요
  function reassuring(s, lvl) {
    if (AI && typeof AI.unsafeClaim === 'function') {
      const level = lvl || (current && current.local && current.local.scam && current.local.scam.level) || 'low';
      try { return !!AI.unsafeClaim(String(s || ''), { scamLevel: level }); } catch (_) { }
    }
    return REASSURE.test(String(s || ''));
  }
  // AI 문장을 뺀 이유(쉬운 말). ai.js 가 주는 이유 표(dropReasons)도 같은 말로 바꿔요
  const DROP_WHY = {
    number: '원문에 없는 숫자(날짜·금액·번호)가 있어서', reassure: '「안전해요」처럼 안심시키는 말이라서', claim_real: '진짜라고 단정해서',
    risky_action: '위험한 행동을 하라고 해서', direction: '내는 돈과 받는 돈을 반대로 써서', other: '문서 내용(날짜·금액·종류)과 맞지 않아서'
  };
  const whyOf = w => DROP_WHY[w] || (str(w) && /[가-힣]/.test(w) ? str(w) : DROP_WHY.other);
  // 화면에서 뺀 문장(mine) + ai.js 가 문장째 준 것(있으면) + 이유만 준 것(문장 없이 묶어서). 합이 뺀 수(total)보다 적으면 '그 밖에'로 채워요
  function dropListOf(ai, mine, total) {
    const out = mine.slice();
    const given = arr(ai.droppedSentences || ai.droppedList || ai.dropped_sentences);
    for (const x of given) {
      const t = typeof x === 'string' ? str(x) : str(x && (x.text || x.sentence || x.s));
      if (t && !out.some(o => o.text === t)) out.push({ text: t, why: whyOf(x && typeof x === 'object' ? (x.why || x.reason) : '') });
    }
    if (!given.length) {
      const codes = {};
      for (const c of arr(ai.dropReasons)) { const w = whyOf(c); codes[w] = (codes[w] || 0) + 1; }
      for (const [w, n] of Object.entries(codes)) out.push({ text: '', why: w, n });
    }
    const listed = out.reduce((a, o) => a + (o.n || 1), 0);
    if (total > listed) out.push({ text: '', why: DROP_WHY.other, n: total - listed, rest: true });
    return out.slice(0, 12);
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
    r.translations = {}; r._dropped = 0; r._calm = 0; r._locked = ''; r._cached = false; r._dropList = [];
    if (!ai) return r;
    // 사기 의심 등으로 AI 문장을 쓰지 않은 이유(scam·maybe_real·injection·ai_raised), 시연용 예시 답인지
    r._locked = str(ai.locked);
    r._cached = ai.cached === true;
    r._demoNote = r._cached ? (str(ai.demoNote) || '실제 AI가 지금 쓴 글이 아니에요.') : '';
    const src = local.text;
    let dropped = 0, calm = 0;
    // 뺀 AI 문장과 이유: 결과 머리 줄의 「빼 둔 AI 문장 보기」에서 열어 볼 수 있어요
    const dropList = [];
    const ok = s => {
      s = str(s); if (!s) return false;
      if (unsupported(src, s)) { dropped++; dropList.push({ text: s, why: DROP_WHY.number }); return false; }
      // ai.js 의 뜻 검사(안심·진짜라는 단정·위험한 행동)를 한 번 더 걸어요
      if (reassuring(s, local.scam && local.scam.level || 'low')) { calm++; dropList.push({ text: s, why: DROP_WHY.reassure }); return false; }
      return true;
    };
    // 돈을 내는 문서를 '받는 돈'으로(또는 그 반대로) 쓴 요약은 버려요
    const wrongWay = s => (local.direction === 'pay' && /돌려받|환급(?:받|금을\s*받)|받을\s*수\s*있/.test(s)) || (local.direction === 'receive' && /(?:내야|내세요|납부하세요)/.test(s));

    const lv = { low: 0, mid: 1, high: 2 };
    // AI는 경고 단계를 한 단계까지만 올릴 수 있어요(AI 혼자 '사기'라고 단정하지 않게)
    const lo = lv[r.scam.level] || 0, aiLv = lv[ai.scamLevel] == null ? 0 : lv[ai.scamLevel];
    const up = Math.max(lo, Math.min(aiLv, lo + 1));
    r.scam.level = ['low', 'mid', 'high'][up];
    if (up > lo) r.scam.raisedByAI = true;
    for (const why of arr(ai.scamReasons)) if (r.scam.level !== 'low' && str(why) && !r.scam.reasons.includes(why) && ok(why)) r.scam.reasons.push(why);

    if (str(ai.summary) && local.scam.level !== 'high' && ok(ai.summary)) { if (wrongWay(ai.summary)) { dropped++; dropList.push({ text: str(ai.summary), why: DROP_WHY.direction }); } else r.summary = str(ai.summary); }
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
      // AI 할 일 중 이미 남긴 분석기 줄과 거의 같은 말은 빼요(같은 할 일을 두 번 읽지 않게)
      const fresh = aiActions.filter(a => !missing.some(m => similar(m, a, 0.6)));
      r.actions = missing.concat(fresh).slice(0, 5);
      // AI가 빠뜨렸거나 검사에서 빠진 할 일은 기본 풀이 줄로 채워요(AI를 켜도 할 일이 줄지 않게)
      for (const a of arr(local.actions)) if (!r.actions.some(x => x === a || similar(x, a))) r.actions.push(a);
    }
    if (local.type.key === 'general' && ok(ai.ifIgnore)) r.ifIgnore = str(ai.ifIgnore);
    const words = new Set(r.terms.map(t => t.word));
    for (const t of arr(ai.terms)) if (t && str(t.word) && str(t.meaning) && !words.has(t.word) && ok(t.meaning)) { r.terms.push(t); words.add(t.word); }
    r.terms = r.terms.slice(0, 16);   // 엔진도 16개까지 보여 줘요
    const aiPlain = arr(ai.plain).filter(p => p && ok(p.to));
    if (aiPlain.length) {
      // 같은 원문 문장은 AI 풀이로 바꾸고, AI 풀이가 없거나 걸러진 문장은 기본 풀이를 그대로 둬요
      const key = t => str(t).replace(/[\s.]/g, '');
      const used = new Set();
      const base = r.plain.map(lp => {
        const hit = aiPlain.find(a => !used.has(a) && str(a.from) && key(a.from) === key(lp.from));
        if (hit) { used.add(hit); return hit; }
        return lp;
      });
      r.plain = base.concat(aiPlain.filter(a => !used.has(a)));
    }
    for (const f of arr(ai.faq)) {
      if (!f || !str(f.q) || !ok(f.a)) continue;
      const item = { q: str(f.q), a: str(f.a), src: 'ai' };
      const i = r.faq.findIndex(x => x.q.replace(/[\s?]/g, '') === item.q.replace(/[\s?]/g, ''));
      // 사기 신호가 있으면(중간 이상) '진짜 보낸 거 맞아요?'는 규칙 분석기 답을 그대로 둬요
      if (i >= 0 && r.scam.level !== 'low' && /진짜/.test(item.q)) continue;
      if (i >= 0) r.faq[i] = item; else r.faq.push(item);
    }
    const tr = ai.translations && typeof ai.translations === 'object' ? ai.translations : {};
    // AI가 옮긴 글만 'AI 번역'으로 받아요(locked 면 ai.js 가 분석기 번역·경고문을 돌려줘요 → 화면은 분석기 번역을 그대로 써요)
    const trFromAI = !ai.translationsFrom || ai.translationsFrom === 'ai';
    if (trFromAI && !r._locked) for (const k of ['en', 'vi', 'zh']) if (str(tr[k]) && ok(tr[k])) r.translations[k] = str(tr[k]);
    // 뺀 수: 숫자(dropped) + 근거와 안 맞음(structureDropped)
    r._dropped = dropped + (+ai.dropped || 0) + (+ai.structureDropped || 0);
    r._calm = calm + (+ai.unsafeDropped || 0);
    r._dropList = dropListOf(ai, dropList, r._dropped + r._calm);
    r._trFrom = str(ai.translationsFrom) || 'ai';
    // AI 말 중 실제로 화면에 쓴 것이 있는지(없으면 '고쳐 썼어요'라고 하지 않아요)
    r._aiUsed = r.summary !== local.summary || JSON.stringify(r.actions) !== JSON.stringify(arr(local.actions)) || aiPlain.length > 0
      || r.terms.length > arr(local.terms).length || r.faq.some(f => f.src === 'ai') || (Object.keys(r.translations).length > 0 && r._trFrom === 'ai');
    if (r._locked) r._aiUsed = false;
    return r;
  }

  /* ---------- 결과 틀 ---------- */
  // 결과는 핵심 네 칸(한눈에·할 일·안 하면·물어볼 곳)만 펼쳐 두고, 풀어 쓴 예·낱말 전체·문장별 풀이는 '더 보기' 한 칸에 모아요.
  // 가장 중요한 낱말 2~3개는 '꼭 알아 둘 낱말'로 접지 않고 보여 줘요. 물어보기는 접지 않은 카드예요
  // 8차 통합: AI 상태 줄(band)은 칸 목록에 없어요. '풀이 결과' 머리 줄 안 둘째 줄에 붙어요(결과 화면을 줄이려고)
  // 9차: 맨 앞 'brief'(아주 짧게 보기) 칸은 그 보기를 켰을 때만 그려요
  const SLOT_ORDER = ['brief', 'alert', 'main', 'langs', 'todo', 'ignore', 'contacts', 'actions', 'ask', 'more', 'foot'];
  // 사기 문자: 경고 바로 다음이 '물어볼 곳'(전화하기)이에요. Tab 두 번이면 전화하기에 닿아요
  const SLOT_ORDER_SCAM = ['brief', 'alert', 'main', 'contacts', 'todo', 'ignore', 'actions', 'langs', 'ask', 'more', 'foot'];
  // 넓은 화면(1100px 이상): 왼쪽에 결론·AI 상태·번역·낱말·정리, 오른쪽에 번호 칸 1·2·3과 물어보기·더 보기
  const SIDE = new Set(['todo', 'ignore', 'contacts', 'ask', 'more', 'foot']);
  const SIDE_SCAM = new Set(['contacts', 'todo', 'ignore', 'ask', 'more', 'foot']);
  const MAIN_SCAM_WIDE = ['brief', 'alert', 'langs', 'actions'];
  const wideMQ = window.matchMedia ? matchMedia('(min-width: 1100px)') : null;
  let lastScamOnly = false;
  function orderSlots(scamOnly) {
    lastScamOnly = !!scamOnly;
    const want = scamOnly ? SLOT_ORDER_SCAM : SLOT_ORDER;
    const side = scamOnly ? SIDE_SCAM : SIDE;
    const wide = !!(wideMQ && wideMQ.matches);
    const colA = result.querySelector('.result__col--main'), colB = result.querySelector('.result__col--side');
    if (!colA || !colB) return;
    const sig = want.join() + (wide ? '|w' : '|n');
    if (result.dataset.order === sig) return;
    result.dataset.order = sig;
    result.classList.toggle('is-wide', wide);
    const left = wide && scamOnly ? MAIN_SCAM_WIDE.concat(want.filter(k => !side.has(k) && !MAIN_SCAM_WIDE.includes(k))) : want;
    for (const k of left) if (slots[k] && !(wide && side.has(k))) colA.append(slots[k]);
    // 오른쪽 칸은 번호 1(할 일)부터
    if (wide) for (const k of side) if (slots[k]) colB.append(slots[k]);
    placeStrip();
  }
  // 넓은 화면: '넣은 글' 한 줄을 '풀이 결과' 제목 줄 안으로 옮겨 한 줄로 합쳐요(결론 카드가 위로 올라와요)
  function placeStrip() {
    const head = result.querySelector('.result__head');
    const wide = !!(wideMQ && wideMQ.matches) && document.body.classList.contains('has-result');
    if (wide && head) {
      if (folded.parentNode !== head) head.insertBefore(folded, head.querySelector('[data-fkey="new-top"]'));
      inputCard.classList.add('strip-out');
    } else if (folded.parentNode !== inputCard) {
      inputCard.prepend(folded);
      inputCard.classList.remove('strip-out');
    }
  }
  if (wideMQ) {
    const onWide = () => { if (current && slots.main) { orderSlots(lastScamOnly); refreshDock(); } else placeStrip(); };
    if (wideMQ.addEventListener) wideMQ.addEventListener('change', onWide); else if (wideMQ.addListener) wideMQ.addListener(onWide);
  }
  function buildShell() {
    result.replaceChildren();
    slots = {};
    const newBtn = h('button', { type: 'button', class: 'text-btn', 'data-fkey': 'new-top' }, '새 안내문 넣기');
    newBtn.addEventListener('click', resetAll);
    // 결과 머리 표시: 첫 화면과 같은 선 그림(삐뚤어진 글줄이 반듯해지는 종이)을 작게, 반듯해진 채로 보여 줘요.
    // 그림은 js/hero-figure.js(모듈)가 그려요. 못 그리면 매듭이 풀리는 노란 선으로 대신해요
    const fig = h('span', { class: 'result__fig', 'data-figure': 'still', 'aria-hidden': 'true', role: 'presentation' });
    const mark = svg([ICON.untie], 64, '0 0 64 32', 3.2);
    mark.setAttribute('height', '32'); mark.setAttribute('class', 'draw');
    mark.querySelector('path').setAttribute('pathLength', '1');
    // 9차: 머리 줄 아래 도구 줄 — 「물어보기」(맨 아래 질문 칸으로 바로 가기)와 「아주 짧게 보기」(켜고 끄기, 이 휴대폰에 기억)
    const jump = h('button', { type: 'button', class: 'tool-btn', 'data-fkey': 'ask-jump', 'aria-controls': 'ask-input' },
      svg('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.2-2.5 3.9M12 17v.01', 20, '0 0 24 24', 2.2), h('span', { text: '물어보기' }));
    jump.addEventListener('click', jumpToAsk);
    const brief = h('button', { type: 'button', class: 'tool-btn tool-btn--brief', id: 'brief-toggle', 'data-fkey': 'brief-toggle', 'aria-pressed': String(briefOn) },
      svg('M5 7h14M5 12h9M5 17h5', 20, '0 0 24 24', 2.4), h('span', { text: '아주 짧게 보기' }));
    brief.addEventListener('click', () => setBrief(!briefOn, true));
    result.append(h('div', { class: 'result__head' }, h('h2', { id: 'result-title', class: 'result__title', tabindex: '-1' }, fig, mark, '풀이 결과'), newBtn,
      h('div', { class: 'result__tools', role: 'group', 'aria-label': '결과 보기 도구' }, jump, brief)));
    const cols = h('div', { class: 'result__cols' }, h('div', { class: 'result__col result__col--main' }), h('div', { class: 'result__col result__col--side' }));
    result.append(cols);
    for (const k of SLOT_ORDER) slots[k] = h('div', { class: 'slot slot--' + k, 'data-slot': k });
    // AI 상태 한 줄은 머리 줄 안(제목 아래)에 둬요. 따로 카드 한 칸을 차지하지 않아요
    slots.band = h('div', { class: 'slot slot--band result__status', 'data-slot': 'band' });
    result.querySelector('.result__head').append(slots.band);
    delete result.dataset.order;
    orderSlots(false);
    if (window.PureoFigure) { try { window.PureoFigure(fig); } catch (_) { } }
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
    if (fk) {
      const el = slot.querySelector(`[data-fkey="${fk}"]`);
      if (el) el.focus({ preventScroll: true });
      else if (slot.firstElementChild) {
        // 누른 버튼이 사라졌으면(예: 'AI로 더 쉽게 보기' → 'AI가 고쳐 쓰는 중') 같은 칸에 포커스를 남겨요
        const box = slot.firstElementChild;
        if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
        box.setAttribute('data-fkey', 'slot-box');
        box.focus({ preventScroll: true });
      }
    }
  }

  /* 비슷한 말을 두 번 보여 주지 않으려고 두 글이 얼마나 겹치는지 봐요(글자 두 개씩 묶어 비교) */
  const COMMON = new Set(['하세', '세요', '해요', '어요', '에요', '예요', '있어', '해야', '니다', '습니']);
  function grams(t) {
    const x = String(t || '').replace(/[^0-9A-Za-z가-힣]/g, '');
    const g = new Set();
    for (let i = 0; i < x.length - 1; i++) { const k = x.slice(i, i + 2); if (!COMMON.has(k)) g.add(k); }
    return g;
  }
  function similar(a, b, th = 0.35) {
    const A = grams(a), B = grams(b);
    if (!A.size || !B.size) return false;
    let n = 0; for (const k of A) if (B.has(k)) n++;
    return n / Math.min(A.size, B.size) >= th;
  }
  function splitSent(t) { return String(t || '').split(/(?<=[.?!])\s+/).map(x => x.trim()).filter(Boolean); }

  // 화면의 짜임: 사기 문자면 빨간 경고 카드가 결론 카드를 대신해요
  function layout(r) {
    const lvl = r.scam.level;
    const alert = (lvl === 'high' || lvl === 'mid');
    const scamOnly = alert && r.type && r.type.key === 'smishing';
    const firstInMain = !scamOnly && !!r.actions[0];
    // 빨간 경고 카드의 큰 글씨와 같은 말(예: 링크를 누르지 마세요)은 할 일 목록에서 빼요
    const doNot = alert ? alertDoNot(r) : '';
    let todoList = firstInMain ? r.actions.slice(1) : r.actions;
    if (scamOnly) {
      // 경고 카드에 이미 보인 문장(하지 말 일·덧붙인 말)은 할 일 목록에서 빼요
      const P = alertParts(r, true);
      const al = already(r);
      const shown = [doNot, al ? al.join(' ') : ''].concat(splitSent(P.extra), splitSent(P.advice)).filter(Boolean);
      const f = todoList.filter(a => !shown.some(x => similar(a, x, 0.6)));
      if (f.length) todoList = f;
    }
    // 날짜별 할 일 목록(asks): 종류가 넓은 안내문(안내문·행정·학교)에서만, 사기 신호가 없을 때 보여 줘요.
    // 엔진이 할 일 줄로 옮겨 적은 것은 목록과 겹치니 아래 체크 목록에서 빼요
    const asks = ASK_TYPES.has(r.type && r.type.key) && r.scam.level === 'low' ? arr(r.asks).filter(a => a && str(a.what)) : [];
    const asksOn = asks.length >= 2 ? asks : [];
    if (asksOn.length) {
      const key = t => str(t).replace(/[\s.]/g, '');
      const askKeys = new Set(asksOn.map(a => key(a.text)));
      // AI가 같은 할 일을 다른 말로 다시 쓴 줄(예: 12/10 상담 신청)도 날짜별 목록과 겹치면 빼요
      todoList = todoList.filter(a => !askKeys.has(key(a)) && !asksOn.some(x => similar(a, str(x.what), 0.5) || (str(x.text) && similar(a, str(x.text), 0.5))));
    }
    let n = 0;
    const num = {};
    const hasCall = arr(r.contacts).some(c => String(c.number || '').replace(/[^\d]/g, ''));
    // 사기 문자는 물어볼 곳(전화하기)이 1번이에요(화면 순서와 같게)
    if (scamOnly && hasCall) num.contacts = ++n;
    if (todoList.length || asksOn.length) num.todo = ++n;
    if (str(r.ifIgnore)) num.ignore = ++n;
    if (!scamOnly && hasCall) num.contacts = ++n;
    return { alert, scamOnly, firstInMain, todoList, num, asks: asksOn };
  }
  const ASK_TYPES = new Set(['general', 'admin', 'school']);
  function cautionText(r) {
    let c = str(r.caution);
    // 휴대폰 번호가 대표번호와 다르다는 경고가 이미 위에 있으면, 같은 뜻의 '개인 휴대폰 번호' 확인 문구는 한 번만 보여 줘요
    if (/개인 휴대폰 번호/.test(c) && arr(r.contactChecks).some(x => x && x.mobile)) c = '';
    // 확인 문구가 없을 때의 기본 문구는 mainCard 가 문서 종류에 맞게 붙여요(검진처럼 돈이 걸리지 않은 문서에 '돈'이라고 하지 않게)
    // 위에 따로 보여 주는 경고(요일 불일치 등)는 꼭 확인하세요 칸에서 빼요(두 번 읽지 않게)
    for (const w of warningTexts(r)) c = c.split(w).join(' ').replace(/\s+/g, ' ').trim();
    if (!c) return '';
    if ((r.scam.level === 'mid' || r.scam.level === 'high') && similar(c, r.scam.advice)) return '';
    // '가장 먼저 할 일'과 거의 같은 말이면 한 번만 보여 줘요
    if (r.actions[0] && similar(c, r.actions[0])) return '';
    return c;
  }
  function warningTexts(r) {
    return arr(r.warnings).map(w => typeof w === 'string' ? w : w && (w.text || w.message || w.msg)).map(str).filter(Boolean);
  }

  function render() {
    if (!current) return;
    const r = merged();
    current.merged = r;
    const st = current.aiState;
    const L = layout(r);
    // 문서 종류별 대표 색: 띠·번호·마무리 줄이 이 색을 따라가요
    result.dataset.type = L.scamOnly || r.scam.level === 'high' ? 'smishing' : (r.type && r.type.key) || 'general';
    orderSlots(L.scamOnly);
    result.classList.toggle('is-brief', briefOn);
    patch('brief', JSON.stringify([briefOn, r.oneLine || '', r.summary, r.confidence || '', r.confidenceNote || '', r.deadline, r.relativeDeadline, r.amount, r.actions[0] || '', r.scam.level, r.scam.maybeReal,
      r.contacts, r.contactChecks || [], r.accounts || [], L.scamOnly, arr(r.urls).length]), () => briefOn ? briefCard(r, L) : null);
    patch('alert', JSON.stringify([r.scam.level, r.scam.reasons, r.scam.advice, r.scam.maybeReal, r.scam.signals || null, !!r.scam.injection, L.scamOnly, r.summary]), () => scamAlert(r, L));
    patch('main', JSON.stringify([r.confidence || '', r.confidenceNote || '', r.confidenceWhy || '', r.interest || null, r.summary, r.actions[0], r.deadline, r.relativeDeadline, r.amount, r.type, r.sender, r.caution, r.warnings, r.scam.level, r.scam.maybeReal, r.direction, L.scamOnly, r._cached,
      r.amountBreakdown || [], r.amountNote || '', r.otherChanges || [], r.accounts || [], r.filingPlace || '', !!r.ocr, r.ocrCheck || [], r.ocrDoubts || [], keyTerms(r).slice(0, 2)]), () => L.scamOnly ? null : mainCard(r, L));
    patch('band', JSON.stringify([st, r._dropped, r._calm, r._aiUsed, r._locked, r._cached, !!AI, r._dropList || []]), () => aiBand(st));
    patch('langs', JSON.stringify([r.translations, r.localTranslations || null, r.scam.level, r.scam.maybeReal, r._cached, r._trFrom || '']), () => langBox(r));
    patch('todo', JSON.stringify([L.todoList, L.num.todo, L.firstInMain, L.asks, r.accounts || [], r.scam.level]), () => todoBox(r, L));
    patch('ignore', JSON.stringify([r.ifIgnore, r.ifIgnoreDetail || '', r.basis, r.basisTitle || '', r.type.key, L.num.ignore]), () => ignoreBox(r, L));
    patch('contacts', JSON.stringify([r.contacts, r.contactChecks || [], L.num.contacts, r.scam.level, r.scam.maybeReal, !!r.ocr, arr(r.urls).map(u => u && u.host)]), () => contactsBox(r, L));
    patch('actions', JSON.stringify([!!(r.deadline && r.deadline.dday >= 0), r.actions[0] || '', r.deadline && r.deadline.text, r.relativeDeadline, r.scam.level, r.scam.advice, L.scamOnly, r.summary, L.firstInMain, r.calendarOk]), () => actionBar(r, L));
    patch('more', JSON.stringify([r.plain, r.terms, r.type.key, r.scam.level, r.scam.maybeReal, L.scamOnly, r.ifIgnore, r.ifIgnoreDetail || '', r.basis || '', r.basisTitle || '', r.contacts, r.contactChecks || [], !!r.ocr]), () => moreBox(r, L));
    patch('ask', JSON.stringify([quickFor(r), r.type.key, r.direction || '', r.scam.level, arr(r.urls).length]), () => askBox(r));
    // 맺음말(법·세금을 따져 주지 못해요)은 어느 문서든 결과 맨 끝 한 곳에만 있어요
    patch('foot', 'x', () => footBox());
    if (st === 'cooldown' || st === 'rate' || st === 'fail') updateBandCount();
    applyUiWords();
    refreshDock();
  }

  /* ---------- 결과 칸들 ---------- */
  // 남은 날을 숫자만이 아니라 말로도: 3일 안 '급해요', 7일 안 '곧 마감'
  function dueWord(n) {
    if (n == null || isNaN(n)) return '';
    if (n < 0) return `마감이 ${-n}일 지났어요`;
    if (n === 0) return '오늘까지예요(급해요)';
    if (n <= 3) return `${n}일 남음(급해요)`;
    if (n <= 7) return `${n}일 남음(곧 마감)`;
    return `${n}일 남음`;
  }
  function dueTone(n) {
    if (n == null || isNaN(n)) return '';
    if (n < 0) return 'past';
    if (n <= 3) return 'urgent';
    if (n <= 7) return 'soon';
    return '';
  }

  // 경고 카드의 가장 큰 글씨(하지 말아야 할 일)
  function alertDoNot(r) {
    const lvl = r.scam.level;
    const advice0 = r.scam.raisedByAI ? '' : str(r.scam.advice);
    // 진짜 독촉장일 수도 있으면 엔진의 확인 문구(대표번호 포함)를 그대로 큰 글씨로 보여 줘요
    if (r.scam.maybeReal === true) return advice0 || '문서 속 계좌로 바로 보내지 마세요. 보낸 기관 대표번호로 확인한 뒤 내세요.';
    return arr(r.urls).length
      ? (lvl === 'high' ? '링크를 누르지 마세요. 앱을 깔거나 돈·인증번호를 보내지 마세요.' : '링크는 누르지 마세요. 보낸 곳 대표번호로 직접 전화해 확인하세요.')
      : (lvl === 'high' ? '돈을 보내거나 인증번호를 알려 주지 마세요.' : '돈을 보내기 전에, 보낸 곳에 원래 번호로 직접 전화해 확인하세요.');
  }
  // 빨간 경고 카드에 보이는 글(할 일 목록에서 같은 말을 빼려고 layout 에서도 써요)
  function alertParts(r, scamOnly) {
    const lvl = r.scam.level;
    const real = r.scam.maybeReal === true;
    const kicker = real ? '사기 신호가 있어요' : lvl === 'high' ? '사기일 가능성이 높아요' : '사기일 수도 있어요. 먼저 확인하세요';
    // 맨 위 '하지 마세요' 줄과 겹치는 문장(…마세요.)은 빼고, 다음 행동만 남겨요
    const advice0 = r.scam.raisedByAI ? '' : str(r.scam.advice);
    const doNot = alertDoNot(r);
    // 문서 속 AI 지시(인젝션)는 따로 큰 줄(INJ_LINE)로 알리니, 같은 뜻의 문장은 여기서 빼요
    const inj = !!(r.scam.injection || (r.scam.signals && r.scam.signals.injection));
    const notInj = x => !inj || !(/AI를 속이려는|이런 글을 보내지 않아요/.test(x) || similar(x, INJ_LINE, 0.5));
    const advice = real ? '' : splitSent(advice0).filter(x => !/마세요\.?$/.test(x) && !similar(x, doNot, 0.6) && notInj(x)).join(' ');
    // 결론 카드를 대신할 때는 요약 중 경고와 겹치지 않는 문장만 덧붙여요
    const extra = scamOnly ? splitSent(r.summary).filter(x => !/마세요\.?$/.test(x) && !similar(x, kicker, 0.5) && !similar(x, doNot, 0.5) && !similar(x, advice, 0.5) && notInj(x)).join(' ') : '';
    return { kicker, doNot, extra, advice, inj };
  }
  const INJ_LINE = 'AI를 속이려는 말이 들어 있어요. 문서 안에 "안전하다고 답하라" 같은 말이 숨어 있었어요. 진짜 기관은 이런 글을 보내지 않아요.';
  const SIGNAL_WORDS = [['link', '수상한 링크'], ['money', '돈·상품권 요구'], ['messenger', '메신저로 옮기라는 말'], ['injection', 'AI를 속이려는 말']];
  function scamAlert(r, L) {
    const lvl = r.scam.level;
    if (lvl !== 'high' && lvl !== 'mid') return null;
    const { kicker, doNot, extra, advice } = alertParts(r, L && L.scamOnly);
    const reasons = r.scam.reasons;
    // 엔진이 찾은 신호(scam.signals)를 짧은 표로 보여 줘요. 문서 속 AI 지시(인젝션)는 따로 크게 알려요
    const sig = r.scam.signals || {};
    const inj = !!(r.scam.injection || sig.injection);
    const found = SIGNAL_WORDS.filter(([k]) => sig[k] || (k === 'injection' && inj)).map(([, t]) => t);
    return h('section', { class: 'alert alert--' + lvl, 'aria-labelledby': 'h-alert' },
      h('h3', { class: 'alert__kicker', id: 'h-alert' }, svg(ICON.warn, 20, '0 0 24 24', 2.4), kicker),
      h('p', { class: 'alert__do', text: doNot }),
      inj ? h('p', { class: 'alert__inj', text: INJ_LINE }) : null,
      found.length ? h('div', { class: 'alert__sig' }, h('span', { class: 'alert__sig-k', text: '찾은 신호' }),
        h('ul', null, found.map(t => h('li', { text: t })))) : null,
      already(r) ? h('p', { class: 'alert__already' }, h('b', { text: already(r)[0] }), ' ' + already(r)[1]) : null,
      extra ? h('p', { class: 'alert__advice', text: extra }) : null,
      advice ? h('p', { class: 'alert__advice', text: advice }) : null,
      // 왜 그렇게 봤는지는 접지 않고 보여 줘요(눌러서 펼칠 칸이 하나 줄고, 전화하기까지 Tab 이 짧아요)
      reasons.length ? h('div', { class: 'alert__why' }, h('p', { class: 'alert__why-k', text: `왜 그렇게 봤나요? (${reasons.length}가지)` }), h('ul', null, reasons.map(x => h('li', { text: x })))) : null);
  }
  // 이미 눌렀거나 보냈을 때 할 일(사기 의심 문자에서 맨 위에 한 줄)
  function already(r) {
    if (r.scam.maybeReal || !(r.scam.level === 'high' || r.scam.level === 'mid')) return null;
    if (arr(r.urls).length) return ['이미 눌렀다면:', '한국인터넷진흥원 상담센터(118)에 전화하고, 은행 앱 비밀번호를 바꾸세요.'];
    return ['이미 돈을 보냈다면:', '바로 경찰(112)이나 은행에 전화해 지급정지를 요청하세요.'];
  }

  // AI 글을 쓰지 않은 이유: 한 줄로 짧게
  const LOCK_WHY = {
    scam: '사기 의심 문서라',
    maybe_real: '진짜인지 아직 몰라서',
    injection: 'AI를 속이는 말이 있어서',
    ai_raised: 'AI가 사기일 수도 있다고 봐서'
  };
  // AI 상태 한 줄: 짧게 쓰고, 결과 화면에서도 AI를 켜거나 끄고 '다시 풀기'를 할 수 있어요
  function maskBtn() {
    const b = h('button', { type: 'button', class: 'text-btn band__mask', 'data-fkey': 'mask' }, '보내는 글 보기·고치기');
    b.addEventListener('click', () => openMask(b));
    return b;
  }
  function rerunLocal(trigger) {
    setAI(false);
    run();
    announce('AI를 끄고 이 휴대폰 안에서 다시 풀었어요.');
  }
  function aiBand(st) {
    const hits = masked ? arr(masked.hits) : [];
    const hidden = hits.length ? h('span', { class: 'band__sub', text: `가린 것: ${hits.join(', ')}` }) : null;
    if (st === 'loading') {
      return h('div', { class: 'band band--loading' },
        h('div', { class: 'band__msg' }, h('span', { class: 'spinner band__ico', 'aria-hidden': 'true' }),
          h('span', null, h('b', { text: 'AI가 고쳐 쓰는 중이에요. ' }), '지금은 기본 풀이예요.')));
    }
    if (st === 'done') {
      const m = current && current.merged ? current.merged : {};
      const n = (m._dropped || 0) + (m._calm || 0);
      const used = m._aiUsed !== false;
      const off = h('button', { type: 'button', class: 'band__btn', 'data-fkey': 'ai-off' }, 'AI 끄고 다시 풀기');
      off.addEventListener('click', () => rerunLocal(off));
      if (m._locked) {
        const why = LOCK_WHY[m._locked] || LOCK_WHY.scam;
        return h('div', { class: 'band band--locked' },
          h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(ICON.warn, 20, '0 0 24 24', 2.4)),
            h('span', null, h('b', { text: why + ' AI 글은 쓰지 않았어요.' }), hidden)));
      }
      // 시연용 예시 답: '시연용'이라는 말은 결론 카드 맨 위 한 곳에만 있어요. 여기서는 뺀 수만
      if (m._cached) {
        return n ? h('div', { class: 'band band--demo' },
          h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(ICON.info, 20, '0 0 24 24', 2.6)),
            h('span', null, `맞지 않는 문장 ${n}개는 뺐어요.`)), dropBox(m)) : null;
      }
      return h('div', { class: 'band band--done' },
        h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(used ? ICON.check : ICON.info, 20, '0 0 24 24', 2.6)),
          h('span', null, h('b', { text: used ? 'AI가 쉽게 고쳐 썼어요.' : 'AI 답이 원문과 안 맞아 기본 풀이를 보여 드려요.' }),
            used && n ? ` 맞지 않는 문장 ${n}개는 뺐어요.` : '', hidden)),
        off, dropBox(m));
    }
    if (st === 'off') {
      // 사기 의심 문서는 AI에 보내도 AI 글을 쓰지 않아요. 그래서 처음부터 보내자고 하지 않아요
      const lv = current && current.local && current.local.scam ? current.local.scam.level : 'low';
      if ((lv === 'mid' || lv === 'high') && !(current.local.scam.maybeReal)) {
        return h('div', { class: 'band band--off' }, h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(ICON.info, 20)),
          h('span', null, h('b', { text: '기본 풀이예요. ' }), '사기 의심 문서라 AI에 보내지 않아요.')));
      }
      const kids = [h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(ICON.info, 20)),
        h('span', null, h('b', { text: '기본 풀이예요. ' }), '이 휴대폰 안에서만 읽었어요.'))];
      if (AI) {
        const go2 = h('button', { type: 'button', class: 'band__btn band__btn--go', 'data-fkey': 'ai-on' }, 'AI 켜고 다시 풀기');
        go2.addEventListener('click', () => startAIFromResult(go2));
        kids.push(h('div', { class: 'band__btns' }, go2, maskBtn()));
      }
      return h('div', { class: 'band band--off' }, kids);
    }
    // fail · rate · cooldown
    const title = st === 'fail' ? 'AI에 연결하지 못했어요. ' : 'AI가 잠깐 쉬는 중이에요. ';
    const btn = h('button', { type: 'button', class: 'band__btn', 'data-fkey': 'retry', 'aria-disabled': 'false' }, '다시 시도');
    btn.addEventListener('click', () => {
      const s = secsLeft();
      if (s > 0) { toast(`${s}초 뒤에 다시 누르세요.`); return; }
      runAI();
    });
    return h('div', { class: 'band band--warn' },
      h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(ICON.warn, 20, '0 0 24 24', 2.4)),
        h('span', null, h('b', { text: title }), '지금은 기본 풀이예요. ',
          h('span', { class: 'band__count' }))),
      btn);
  }

  // 9차: 뺀 AI 문장과 이유를 작은 접이 칸 하나로 열어 볼 수 있어요(AI가 무엇을 썼는지 숨기지 않게)
  function dropBox(m) {
    const list = arr(m && m._dropList);
    if (!list.length) return null;
    const d = h('details', { class: 'band__drop', 'data-key': 'drops' },
      h('summary', { 'data-fkey': 'sum-drops' }, '빼 둔 AI 문장 보기'),
      h('ul', { class: 'band__drop-list' }, list.map(x => h('li', null,
        x.text ? h('q', { class: 'band__drop-t', text: x.text }) : h('span', { class: 'band__drop-t', text: x.rest ? `그 밖에 ${x.n}개` : `문장 ${x.n || 1}개` }),
        h('span', { class: 'band__drop-why', text: '뺀 까닭: ' + x.why })))));
    return d;
  }
  // 마감 라벨은 「○○ 마감」 한 틀로, 괄호 설명은 아래 보조 줄로 옮겨요
  // 엔진이 따로 준 설명(deadline.note)은 라벨 아래 보조 줄로 보여 줘요
  // 통합: 엔진 라벨은 그대로 보여 줘요('체류기간 끝나는 날(연장 신청 마감)'의 괄호도 라벨의 일부예요).
  // 괄호를 떼어 보조 줄로 옮기지 않아요. 보조 줄은 엔진이 따로 준 설명(note)만이에요. '날짜'는 마감이 아니라서 '마감일'로 바꾸지 않아요
  function splitLabel(label, note) {
    const t = str(label);
    let main = t, sub = str(note);
    if (!main || main === '마감') main = '마감일';
    // '예약 날짜·가야 하는 날·유효기간 끝나는 날·상대가 정한 기한'처럼 이미 뜻이 분명한 라벨은 그대로 둬요
    else if (!/마감$|마감일$|날$|날짜$|기한$/.test(main)) main = main + ' 마감';
    return { main, sub };
  }
  // 병원 예약·예비군·출석요구서: 마감이 아니라 '가는 날'이에요
  // 6차: 실업급여 '돈 들어오는 날', 이미 영치한 '번호판을 떼어 간 날'도 마감이 아니라 그냥 있었던·있을 날이에요
  // 통합: 엔진의 '날짜'(할 일과 함께 적힌, 마감이라고 단정할 수 없는 날)도 가는·있는 날로 다뤄요('마감'·'급해요' 말을 붙이지 않아요)
  const EVENT_LABELS = new Set(['예약 날짜', '가야 하는 날', '날짜', '출석하는 날', '모이는 날', '방문 오는 날', '받으러 갈 수 있는 날', '돈 빠져나가는 날', '보험 끝나는 날(만기일)', '돈 들어오는 날', '번호판을 떼어 간 날']);
  // 모임·방문·찾으러 가는 날·자동이체 날·보험 만기일·돈 들어오는 날·번호판 떼어 간 날은 마감이 아니라서 급하다는 색(빨강·주황)을 쓰지 않고 담담하게 보여 줘요
  const CALM_LABELS = new Set(['모이는 날', '방문 오는 날', '받으러 갈 수 있는 날', '돈 빠져나가는 날', '보험 끝나는 날(만기일)', '돈 들어오는 날', '번호판을 떼어 간 날']);
  const isEvent = d => !!(d && EVENT_LABELS.has(str(d.label)));
  const isCalm = d => !!(d && CALM_LABELS.has(str(d.label)));
  // 날짜 칸 색: 마감이면 남은 날에 따라, 담담한 날이면 색 없이
  const toneOf = d => !d ? '' : isCalm(d) ? '' : dueTone(d.dday);
  // 날짜 글(연도 뺌)에 시각이 있으면 붙여요
  const dayText = d => String(d && d.text || '').replace(/^\d{4}년 /, '') + (d && str(d.time) ? ' ' + str(d.time) : '');
  // 가는 날이면 '마감'이라고 하지 않아요
  function dueWordFor(d) {
    if (!d) return '';
    if (!isEvent(d)) return dueWord(d.dday);
    const n = d.dday;
    if (n == null || isNaN(n)) return '';
    if (n < 0) return `${-n}일 지났어요`;
    if (n === 0) return '오늘이에요';
    if (n === 1) return '내일이에요';
    return `${n}일 남음`;
  }
  // 돈을 내라는 문서인지: 방향이 '내기'이거나, 돈 내는 종류(세금·과태료·보험료·공과금)인데 실제로 금액이 있을 때만이에요.
  // 단수·정전 공사 안내처럼 낼 돈이 없는 공과금 안내에 '못 내면'·'금액이 맞는지 확인한 뒤 내세요'를 붙이지 않게 해요
  const PAY_TYPES = new Set(['fine', 'tax', 'health_ins', 'pension', 'utility']);
  function payLike(r) {
    if (!r) return false;
    if (r.direction === 'pay') return true;
    if (r.direction === 'receive' || r.direction === 'info' || r.direction === 'warn') return false;
    return PAY_TYPES.has(r.type && r.type.key) && !!r.amount;
  }
  // 사기 의심 문서(진짜 독촉장일 수도 있는 것은 빼요)
  const scamDoc = r => !!r && !!r.scam && (r.scam.level === 'mid' || r.scam.level === 'high') && !r.scam.maybeReal;
  // 사진에서 읽은 글자 경고는 엔진이 사진 글({ocr: true})에서만 줘요. 화면은 받은 그대로 보여 줘요
  const shownWarnings = r => warningTexts(r);
  function mainCard(r, L) {
    const facts = h('div', { class: 'facts' });
    let tone = '';
    if (r.deadline) {
      const n = r.deadline.dday;
      const ev = isEvent(r.deadline);
      tone = toneOf(r.deadline);
      if (ev && tone === 'soon') tone = 'event';
      const lab = splitLabel(r.deadline.label, r.deadline.note);
      facts.append(h('div', { class: 'fact' + (tone === 'urgent' ? ' fact--soon' : tone === 'soon' ? ' fact--week' : '') },
        h('div', { class: 'fact__k', 'data-i18n': ev ? '' : 'deadline', text: lab.main }),
        h('div', { class: 'fact__v', text: dayText(r.deadline) }),
        h('span', { class: 'due' + (tone === 'past' ? ' due--past' : tone === 'urgent' ? ' due--soon' : tone === 'soon' ? ' due--week' : ''), text: dueWordFor(r.deadline) }),
        lab.sub ? h('div', { class: 'fact__s', text: lab.sub }) : null));
    }
    // 마감이 없을 때: 돈 들어오는 날·번호판을 떼어 간 날처럼 알아 두면 되는 날은 색·남은 날 없이 담담하게 한 칸 보여 줘요
    const calmDay = !r.deadline ? arr(r.dates).find(d => d && ['돈 들어오는 날', '번호판을 떼어 간 날'].includes(str(d.label))) : null;
    if (calmDay) {
      facts.append(h('div', { class: 'fact' },
        h('div', { class: 'fact__k', text: str(calmDay.label) }),
        h('div', { class: 'fact__v', text: dayText(calmDay) })));
    }
    // 지급명령처럼 '받은 날부터 2주'만 있고 날짜를 못 정하면, 날짜 대신 그 말을 보여 줘요
    if (!r.deadline && r.relativeDeadline && str(r.relativeDeadline.text)) {
      // 2주처럼 짧은 기한만 '곧 마감'으로 보여 줘요(3개월·90일은 급하다고 하지 않아요)
      const rd = r.relativeDeadline, rdShort = rd.days != null && +rd.days <= 30;
      if (rdShort) tone = tone || 'soon';
      const from = str(rd.from);
      facts.append(h('div', { class: 'fact fact--wide' + (rdShort ? ' fact--week' : '') },
        h('div', { class: 'fact__k', text: splitLabel(rd.label).main }),
        h('div', { class: 'fact__v', text: rd.text }),
        recvBox(rd, from) || h('div', { class: 'fact__s', text: /날$/.test(from) ? `${from}을 적어 두고, 그날부터 세세요.` : '받은 날짜를 적어 두고, 그날부터 세세요.' })));
    }
    if (r.amount) {
      facts.append(h('div', { class: 'fact' },
        h('div', { class: 'fact__k', 'data-i18n': 'amount', text: str(r.amount.label) || '금액' }),
        h('div', { class: 'fact__v', text: r.amount.text })));
    }
    // 지급명령: 이의신청서를 낼 곳(엔진이 원문에서 찾은 법원 이름)
    if (str(r.filingPlace)) {
      facts.append(h('div', { class: 'fact fact--wide' },
        h('div', { class: 'fact__k', text: '이의신청서 내는 곳' }),
        h('div', { class: 'fact__v', text: str(r.filingPlace) }),
        h('div', { class: 'fact__s', text: '직접 가거나 우편으로 내고, 전자소송(ecfs.scourt.go.kr)으로도 낼 수 있어요.' })));
    }
    // 돈 내는 문서인데 날짜·금액을 못 찾았을 때만 알려요(농지 통지·공사 안내에 '원문을 한 번 더 보세요' 상자를 띄우지 않아요)
    if (!r.deadline && !r.relativeDeadline && !r.amount && !calmDay && payLike(Object.assign({}, r, { amount: true })) && r.type.key !== 'smishing') {
      facts.append(h('div', { class: 'fact fact--none' },
        h('div', { class: 'fact__k', text: '마감일·금액' }),
        h('div', { class: 'fact__s', text: '문서에서 찾지 못했어요. 원문을 한 번 더 보세요.' })));
    }
    // 위 띠: 색은 문서 종류, 오른쪽 표는 지금 상태(급해요·곧 마감·사기 의심)를 색과 말로 함께 알려요
    if (r.scam.level === 'high') tone = 'danger';
    else if (r.scam.level === 'mid') tone = tone === 'urgent' ? 'urgent' : 'warn';
    const evDay = isEvent(r.deadline);
    const toneWord = { danger: '사기 의심', warn: '먼저 확인', urgent: evDay ? '곧 가는 날' : '급해요', soon: '곧 마감', past: evDay ? '지난 날짜' : '마감 지남', event: '곧 가는 날' }[tone] || '';
    const tkey = (r.type && r.type.key) || 'general';
    const ico = h('span', { class: 'main__band-ico' }, svg(TYPE_ICON[tkey] || TYPE_ICON.doc, 22, '0 0 24 24', 2));
    const band = h('div', { class: 'main__band' },
      h('span', { class: 'main__band-l' }, ico, r.type.label),
      toneWord ? h('span', { class: 'tone tone--' + tone }, tone === 'danger' || tone === 'urgent' || tone === 'warn' ? svg(ICON.warn, 16, '0 0 24 24', 2.6) : null, toneWord) : null);
    const first = L.firstInMain ? r.actions[0] : '';
    const caution = cautionText(r);
    const warns = shownWarnings(r);
    // 확인할 것은 모든 문서에서 같은 자리(결론·마감 칸 바로 아래), 같은 제목(「꼭 확인하세요」) 한 줄이에요.
    // 엔진의 확인 문구(caution)가 있으면 그 말을, 없으면 돈·기한이 걸린 문서에 맞는 기본 문구를 써요.
    // '풀어줌은 법·세금을 따져 주지 못해요'는 어느 문서든 결과 맨 끝 맺음말 한 곳에만 있어요
    const lowRisk = r.scam.level === 'low' || r.scam.maybeReal;
    const needVerify = lowRisk && (payLike(r) || r.direction === 'reply' || ['court', 'lease'].includes(r.type && r.type.key));
    const verifyBody = caution || (!needVerify ? '' : payLike(r) ? '금액과 보낸 기관이 맞는지 대표번호로 확인한 뒤 내세요.' : '날짜와 보낸 곳이 맞는지 보낸 기관에 확인한 뒤 정하세요.');
    const verify = verifyBody ? h('p', { class: 'verify' }, svg(ICON.info, 18),
      h('span', null, h('b', { class: 'verify__k', 'data-i18n': 'verify', text: '꼭 확인하세요' }), verifyBody)) : null;
    return h('article', { class: 'card main' + (tone ? ' main--' + tone : ''), 'aria-labelledby': 'h-main' },
      h('h3', { class: 'sr-only', id: 'h-main', text: '한눈에 보기' }),
      band,
      lowConfLine(r),
      r.sender ? h('div', { class: 'main__tags' }, h('span', { class: 'tag', text: '보낸 곳: ' + r.sender })) : null,
      // 시연용 예시 답이면 요약 바로 위에 '실제 AI가 쓴 글이 아니에요'를 붙여요(아래 띠보다 먼저 눈에 띄게)
      r._cached ? h('p', { class: 'main__demo' }, svg(ICON.info, 18), h('span', null, h('b', { text: '시연용 예시 답' }), ' · AI에 연결하지 못해 미리 써 둔 답이에요. 실제 AI가 지금 쓴 글이 아니에요.')) : null,
      h('p', { class: 'main__sum', text: r.summary }),
      first ? h('div', { class: 'main__first' }, h('div', { class: 'main__first-k', 'data-i18n': 'first', text: '가장 먼저 할 일' }), h('div', { class: 'main__first-v', text: first }), accCopies(first, r)) : null,
      facts.childNodes.length ? facts : null,
      amountMore(r),
      verify,
      ocrBox(r),
      warns.filter(w => !(ocrShown(r) && OCR_WARN.test(w))).map(w => h('p', { class: 'main__note main__note--warn' }, svg(ICON.warn, 20, '0 0 24 24', 2.4), h('span', null, h('span', { class: 'sr-only', text: '주의: ' }), w))),
      mainTerms(r));
  }
  // 꼭 알아 둘 낱말 두 개는 따로 카드 없이 결론 카드 끝에 붙여요(나머지 낱말은 '더 보기')
  function mainTerms(r) {
    const k = keyTerms(r).slice(0, 2);
    if (!k.length) return null;
    return h('div', { class: 'main__terms' },
      h('p', { class: 'main__terms-k', 'data-i18n': 'terms', text: '꼭 알아 둘 낱말' }),
      h('dl', { class: 'main__terms-list' }, k.map(t => h('div', null, h('dt', { text: t.word }), h('dd', { text: t.meaning })))));
  }

  /* 9차: 처음 보는 종류의 문서(엔진 r.confidence === 'low')면 맨 위에 차분한 한 줄을 붙여요 */
  // 통합: 엔진이 준 한 줄(r.confidenceNote)을 쓰고, 없을 때만 아래 줄로 대신해요.
  // 까닭(r.confidenceWhy)은 쉬운 말일 때만(틀 이름 같은 영문 키가 든 것은 빼요) 작게 붙여요
  const LOWCONF = '처음 보는 종류의 문서라, 문서에 적힌 문장 그대로 정리했어요. 중요한 건 보낸 곳에 확인하세요.';
  function lowConfLine(r) {
    if (!r || r.confidence !== 'low') return null;
    const why = str(r.confidenceWhy);
    return h('p', { class: 'lowconf' }, svg(ICON.info, 18),
      h('span', null, h('span', { text: str(r.confidenceNote) || LOWCONF }),
        why && !/[A-Za-z_]/.test(why) ? h('small', { class: 'lowconf__why', text: '까닭: ' + why.replace(/[.\s]+$/, '') }) : null));
  }

  /* 9차: 계좌가 보이는 곳마다(가장 먼저 할 일·할 일 줄·날짜별 목록·짧게 보기·크게 보기) 「계좌번호 복사」를 붙여요.
   * 엔진이 찾은 계좌(r.accounts)가 글 안에 있으면 그것을, 없으면 은행 이름 + 계좌 모양 숫자를 찾아요(전화번호 모양은 빼요).
   * 사기 신호가 없는 문서에서만 붙여요(사기 의심 문서의 계좌는 '보내지 마세요' 대상이에요) */
  const BANK_WORD = '(?:[가-힣A-Za-z]{0,6}은행|농협|축협|신협|새마을금고|우체국|수협|산림조합|카카오뱅크|토스뱅크|케이뱅크|국민|신한|우리|하나|기업|SC제일|씨티|대구|부산|경남|광주|전북|제주|iM뱅크)';
  const ACC_RE = new RegExp(BANK_WORD + '[^\\d\\n]{0,12}?(\\d{2,6}(?:-\\d{2,8}){1,4}|\\d{10,14})(?![\\d-])', 'g');
  const phoneLike = n => /^0\d{1,2}-\d{3,4}-\d{4}$/.test(n) || /^01[016789]-?\d{3,4}-?\d{4}$/.test(n) || /^1[5-9]\d{2}-\d{4}$/.test(n);
  function accountsIn(text, r) {
    const t = str(text);
    if (!t || !r || !r.scam || r.scam.level !== 'low' || r.scam.raisedByAI) return [];
    const out = [];
    for (const a of arr(r.accounts)) if (a && str(a.number) && t.includes(str(a.number))) out.push(a);
    if (!out.length && /계좌|입금|예금주|이체|송금/.test(t)) {
      for (const m of t.matchAll(ACC_RE)) if (!phoneLike(m[1]) && !out.some(o => o.number === m[1])) out.push({ number: m[1], bank: '' });
    }
    return out.slice(0, 2);
  }
  function accCopies(text, r) {
    const list = accountsIn(text, r).map(copyAccBtn).filter(Boolean);
    return list.length ? h('div', { class: 'acc-copy' }, list) : null;
  }

  /* 9차: 아주 짧게 보기 — 한 줄 · 언제까지 · 얼마 · 할 일 하나 · 물어볼 곳 하나(문자·누리집 버튼). 나머지는 숨겨요 */
  function briefCard(r, L) {
    const scam = scamDoc(r) || r.scam.level === 'high';
    const rows = [];
    const row = (k, v, sub, cls, i18n) => rows.push(h('div', { class: 'brief__row' + (cls ? ' ' + cls : '') },
      h('dt', { 'data-i18n': i18n || null, text: k }), h('dd', null, h('b', { text: v }), sub ? h('span', { class: 'brief__sub', text: sub }) : null)));
    let one = '', todo = '';
    if (scam) {
      one = alertParts(r, true).kicker;
      todo = alertDoNot(r);
    } else {
      one = str(r.oneLine) || splitSent(r.summary)[0] || str(r.summary);
      todo = str(r.actions[0]);
      if (r.deadline) row(isEvent(r.deadline) ? str(r.deadline.label) : '언제까지', dayText(r.deadline), dueWordFor(r.deadline), toneOf(r.deadline) === 'urgent' ? 'brief__row--soon' : '', isEvent(r.deadline) ? '' : 'deadline');
      else if (r.relativeDeadline && str(r.relativeDeadline.text)) row('언제까지', str(r.relativeDeadline.text), '', '', 'deadline');
      if (r.amount) row('얼마', r.amount.text, str(r.amount.label), '', 'amount');
    }
    // 통합: 내는 문서(어린이집·학교 등)에 계좌가 있으면, 할 일 줄에 계좌가 없어도 짧게 보기에서 바로 복사할 수 있게 한 줄 붙여요
    const acc = !scam && payLike(r) && !accountsIn(todo, r).length ? accountsIn(arr(r.accounts).map(a => str(a && a.number)).join(' '), r)[0] : null;
    if (acc) rows.push(h('div', { class: 'brief__row' }, h('dt', { text: '입금 계좌' }),
      h('dd', null, h('b', { text: str(acc.number) }), h('span', { class: 'brief__sub', text: [str(acc.bank), str(acc.holder) ? `예금주 ${str(acc.holder)}` : ''].filter(Boolean).join(' · ') }),
        h('div', { class: 'acc-copy' }, copyAccBtn(acc)))));
    const todoRow = todo ? h('div', { class: 'brief__row brief__row--todo' }, h('dt', { 'data-i18n': 'first', text: scam ? '하지 마세요' : '할 일' }),
      h('dd', null, h('b', { text: todo }), scam ? null : accCopies(todo, r))) : null;
    const S = contactsSplit(r);
    const c = S.lead || S.shown[0] || null;
    let callPart;
    if (c) {
      const el = callEl(c, true);
      el.removeAttribute('data-dock'); el.setAttribute('data-fkey', 'brief-call');
      callPart = [el, altFor(c) || (S.suspect ? null : noAltLine())];
    } else callPart = S.suspect ? null : [h('p', { class: 'brief__none', text: '문서에서 연락처를 찾지 못했어요.' }), noAltLine()];
    const all = h('button', { type: 'button', class: 'text-btn brief__all', 'data-fkey': 'brief-all' }, '전체 풀이 보기');
    all.addEventListener('click', () => setBrief(false, true));
    return h('section', { class: 'card brief' + (scam ? ' brief--scam' : ''), 'aria-labelledby': 'h-brief' },
      h('h3', { class: 'brief__k', id: 'h-brief', text: '아주 짧게 보기' }),
      lowConfLine(r),
      h('p', { class: 'brief__one' + (scam ? ' brief__one--scam' : '') }, scam ? svg(ICON.warn, 22, '0 0 24 24', 2.4) : null, h('span', { text: one })),
      rows.length || todoRow ? h('dl', { class: 'brief__list' }, rows, todoRow) : null,
      callPart ? h('div', { class: 'brief__call' }, h('p', { class: 'brief__call-k', 'data-i18n': 'contacts', text: '물어볼 곳' }), callPart) : null,
      all);
  }
  function setBrief(on, fromUser) {
    briefOn = !!on;
    store.set('brief', briefOn);
    const b = $('#brief-toggle'); if (b) b.setAttribute('aria-pressed', String(briefOn));
    if (current) render();
    if (fromUser) {
      announce(briefOn ? '아주 짧게 보기로 바꿨어요. 한 줄, 언제까지, 얼마, 할 일 하나, 물어볼 곳만 보여요.' : '전체 풀이를 다시 보여 드려요.');
      if (b) b.focus({ preventScroll: true });
    }
  }
  // 「물어보기」: 맨 아래 질문 칸으로 바로 가서 포커스를 둬요
  function jumpToAsk() {
    const i = $('#ask-input'); if (!i) return;
    i.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
    i.focus({ preventScroll: true });
  }

  /* 받은 날부터 세는 기한(지급명령 2주 등): 받은 날을 넣으면 마지막 날을 계산해 보여 줘요.
   * 받은 날은 빼고 다음 날부터 세요. 넣은 날짜는 저장하지 않아요(이 화면에서만 써요) */
  function lastDayFrom(iso, rd) {
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return null;
    if (rd.days != null && +rd.days > 0) d.setDate(d.getDate() + +rd.days);
    else if (rd.months != null && +rd.months > 0) d.setMonth(d.getMonth() + +rd.months);
    else return null;
    return d;
  }
  function recvBox(rd, from) {
    if (!(rd && ((rd.days != null && +rd.days > 0) || (rd.months != null && +rd.months > 0)))) return null;
    const id = 'recv-date';
    const out = h('p', { class: 'recv__out', id: 'recv-out', role: 'status' });
    const input = h('input', { type: 'date', id, class: 'recv__in', 'data-fkey': 'recv', 'aria-describedby': 'recv-out' });
    const paint = () => {
      const v = input.value;
      if (current) current.recv = v;
      if (!v) { out.textContent = '받은 날을 넣으면 마지막 날을 세어 드려요.'; return; }
      const last = lastDayFrom(v, rd);
      if (!last) { out.textContent = ''; return; }
      const t = new Date(); t.setHours(0, 0, 0, 0);
      const n = Math.round((last - t) / 86400000);
      out.replaceChildren(h('b', { text: `마지막 날: ${E.fmtShort ? E.fmtShort(last) : last.toLocaleDateString('ko-KR')}` }), ' · ' + dueWord(n));
    };
    input.addEventListener('change', paint);
    input.addEventListener('input', paint);
    if (current && current.recv) input.value = current.recv;
    paint();
    return h('div', { class: 'recv' },
      h('label', { for: id, class: 'recv__k', text: /날$/.test(from) && from !== '서류를 받은 날' ? from : '서류를 받은 날' }),
      input, out,
      h('p', { class: 'fact__s', text: '받은 날은 빼고 다음 날부터 세요. 봉투나 우편 기록에서 받은 날을 확인하세요.' }));
  }

  /* 금액 칸 아래 작은 내역: 합계 = 항목들(amountBreakdown), 덧붙인 말(amountNote), 같이 바뀌는 돈(otherChanges), 낼 계좌(accounts).
   * 숫자는 모두 엔진이 원문에서 뽑은 것만 써요. 계좌는 엔진이 사기 신호가 없을 때만 채워요(AI가 단계를 올렸으면 숨겨요) */
  function amountMore(r) {
    const bd = arr(r.amountBreakdown).filter(b => b && str(b.label) && str(b.text));
    const note = str(r.amountNote);
    // '합계 = 가 + 나' 꼴의 덧붙인 말은 내역 목록과 같은 말이라 따로 쓰지 않아요
    const showNote = note && !(bd.length && r.amount && note.startsWith(str(r.amount.text) + ' ='));
    const other = arr(r.otherChanges).filter(o => o && str(o.what) && str(o.fromText) && str(o.toText));
    const acc = r.scam.level === 'low' ? arr(r.accounts).filter(a => a && str(a.number)) : [];
    // 지급명령·이행권고결정: 이자(지연손해금) 어림(엔진이 원금 × 연이율로 계산한 말)
    const interest = r.interest && str(r.interest.text);
    if (!bd.length && !showNote && !other.length && !acc.length && !interest) return null;
    return h('div', { class: 'amt' },
      bd.length ? h('div', { class: 'amt__sec' },
        h('p', { class: 'amt__k', text: '금액 내역' }),
        h('ul', { class: 'amt__list' }, bd.map(b => h('li', null, h('span', { text: str(b.label) }), h('b', { text: str(b.text) }))))) : null,
      showNote ? h('p', { class: 'amt__note', text: note }) : null,
      interest ? h('div', { class: 'amt__sec' },
        h('p', { class: 'amt__k', text: `이자(지연손해금) 어림${r.interest.rate ? ` · 연 ${r.interest.rate}%` : ''}` }),
        h('p', { class: 'amt__note', text: interest })) : null,
      other.length ? h('div', { class: 'amt__sec' },
        h('p', { class: 'amt__k', text: '같이 바뀌는 돈' }),
        h('ul', { class: 'amt__list' }, other.map(o => h('li', null, h('span', { text: str(o.what) }), h('b', { text: `${o.fromText} → ${o.toText}` }))))) : null,
      acc.length ? h('div', { class: 'amt__sec' },
        h('p', { class: 'amt__k', text: '문서에 적힌 입금 계좌' }),
        h('ul', { class: 'amt__list' }, acc.slice(0, 2).map(a => h('li', { class: 'amt__acc' },
          h('span', { text: [str(a.bank), str(a.holder) ? `예금주 ${str(a.holder)}` : ''].filter(Boolean).join(' · ') }),
          h('b', { class: 'amt__num', text: str(a.number) }),
          copyAccBtn(a)))),
        h('p', { class: 'amt__warn' }, svg(ICON.warn, 16, '0 0 24 24', 2.4), h('span', null, '보내기 전에 번호를 한 번 더 확인하세요. 예금주가 보낸 곳과 같은지도 보세요.'))) : null);
  }
  // 계좌번호 복사: 은행 앱에 붙여넣기 쉽게 숫자와 '-'만 복사해요. 복사가 막힌 브라우저는 고를 수 있는 창을 열어요
  function copyAccBtn(a) {
    const num = str(a.number).replace(/[^\d-]/g, '');
    if (!num) return null;
    const b = h('button', { type: 'button', class: 'copy-btn', 'data-fkey': 'copy-acc-' + num.replace(/\D/g, ''), 'aria-label': `계좌번호 복사, ${num}` },
      svg('M9 9h11v11H9zM5 15H4V4h11v1', 18, '0 0 24 24', 2), '계좌번호 복사');
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(num); toast(`계좌번호 ${num}을(를) 복사했어요. 은행 앱의 계좌번호 칸에 붙여넣으세요.${str(a.bank) ? ` 은행: ${str(a.bank)}` : ''}`); }
      catch (_) { copyDialog(num, b); }
    });
    return b;
  }
  /* 사진에서 읽은 글: 종이와 꼭 맞춰 볼 숫자(ocrCheck)와 잘못 읽은 듯한 곳(ocrDoubts) */
  const OCR_WARN = /^사진에서 읽은 글자 중/;
  const OCR_KIND = { date: '날짜', amount: '금액', phone: '전화번호', number: '숫자' };
  const ocrShown = r => !!r.ocr && (arr(r.ocrCheck).length > 0 || arr(r.ocrDoubts).length > 0);
  function ocrBox(r) {
    if (!ocrShown(r)) return null;
    const doubts = arr(r.ocrDoubts).filter(d => d && str(d.text));
    const bad = new Set(doubts.map(d => str(d.text).replace(/\D/g, '')));
    const checks = arr(r.ocrCheck).filter(c => c && str(c.text));
    return h('div', { class: 'ocrres', role: 'group', 'aria-labelledby': 'h-ocrres' },
      h('p', { class: 'ocrres__k', id: 'h-ocrres' }, svg(ICON.warn, 18, '0 0 24 24', 2.4), h('span', { text: '사진에서 읽은 글이에요 · 종이와 맞춰 보세요' })),
      checks.length ? h('ul', { class: 'ocrres__nums' }, checks.map(c => {
        const doubt = bad.has(str(c.text).replace(/\D/g, ''));
        return h('li', { class: 'ocr-num' + (c.kind === 'phone' ? ' ocr-num--tel' : '') + (doubt ? ' ocr-num--doubt' : '') },
          h('span', { class: 'ocr-num__k', text: OCR_KIND[c.kind] || '숫자' }), h('b', { text: str(c.text) }),
          doubt ? h('span', { class: 'ocr-num__d' }, svg(ICON.warn, 16, '0 0 24 24', 2.4), '이상해요') : null);
      })) : null,
      doubts.length ? h('ul', { class: 'ocrres__doubts' }, doubts.slice(0, 4).map(d => h('li', null,
        h('b', { text: `${OCR_KIND[d.kind] || '글자'} ${str(d.text)}` }), h('span', { text: str(d.why) })))) : null,
      doubts.length ? h('p', { class: 'ocrres__help', text: '틀린 곳은 「고쳐서 다시 풀기」로 고친 뒤 다시 풀어 보세요.' }) : null);
  }

  // 사기 신호가 있으면, AI가 없어도 외국인 주민이 읽을 수 있게 정해 둔 경고문을 먼저 보여 줘요
  // 사기 경고문은 엔진(PureoEngine.WARN_TEXT)과 같은 글을 써요(112·대표번호 안내가 화면마다 달라지지 않게)
  const W = (E && E.WARN_TEXT) || {};
  const SCAM_TR = { high: W.high || {}, mid: W.mid || {}, real: W.maybeReal || W.mid || {} };
  const LANGS = [['en', 'English', 'en-US'], ['vi', 'Tiếng Việt', 'vi-VN'], ['zh', '中文', 'zh-CN']];
  // 언어를 고르면 화면의 중요한 제목(할 일·마감·금액·물어볼 곳…)에도 그 말을 작게 붙여요(AI 없이)
  const UI_WORDS = {
    en: { todo: 'To do', first: 'Do this first', deadline: 'Deadline', amount: 'Amount', contacts: 'Who to ask', ignore: 'If you do nothing', call: 'Call', verify: 'Please check', ask: 'Ask a question', wrap: 'In short', more: 'Details', terms: 'Key words', sms: 'Send a text', web: 'Open website' },
    vi: { todo: 'Việc cần làm', first: 'Làm việc này trước', deadline: 'Hạn chót', amount: 'Số tiền', contacts: 'Hỏi ở đâu', ignore: 'Nếu không làm', call: 'Gọi điện', verify: 'Hãy kiểm tra', ask: 'Đặt câu hỏi', wrap: 'Tóm lại', more: 'Chi tiết', terms: 'Từ quan trọng', sms: 'Gửi tin nhắn', web: 'Mở trang web' },
    zh: { todo: '要做的事', first: '先做这件事', deadline: '截止日期', amount: '金额', contacts: '咨询处', ignore: '如果不做', call: '打电话', verify: '请核实', ask: '提问', wrap: '总结', more: '详细内容', terms: '重要词语', sms: '发短信', web: '打开网站' }
  };
  // 번역 칸 아래 출처 안내도 고른 말로 보여 줘요(한국어는 그 아래 작게)
  const TR_NOTE = {
    en: { local: 'Translated on this phone with fixed sentences (no AI). Numbers and dates come from the original. For details, see the Korean.', ai: 'Translated by AI. Numbers were checked against the original.', demo: 'A sample translation written in advance, not by AI just now.', warn: 'A fixed warning sentence (no AI).' },
    vi: { local: 'Dịch ngay trên điện thoại này bằng câu soạn sẵn (không dùng AI). Con số và ngày tháng lấy từ bản gốc. Xem chi tiết ở phần tiếng Hàn.', ai: 'Do AI dịch. Con số đã được đối chiếu với bản gốc.', demo: 'Bản dịch mẫu soạn sẵn, không phải AI vừa viết.', warn: 'Câu cảnh báo soạn sẵn (không dùng AI).' },
    zh: { local: '在本手机上用固定句子翻译（未使用AI）。数字和日期来自原文。详情请看韩文。', ai: '由AI翻译。数字已与原文核对。', demo: '预先写好的示例翻译，不是AI刚写的。', warn: '固定的警告句（未使用AI）。' }
  };
  const TR_NOTE_KO = { local: '이 휴대폰 안에서 정해 둔 문장으로 옮겼어요(AI 아님). 숫자·날짜는 원문 그대로예요.', ai: 'AI가 옮긴 글이에요. 숫자는 원문과 맞춰 봤어요.', demo: '미리 써 둔 예시 번역이에요.', warn: '정해 둔 경고문이에요(AI 아님).' };
  // 엔진 번역은 글 한 덩이·줄 목록·{요약, 줄} 어느 꼴로 와도 줄 목록으로 바꿔요
  function trLines(v) {
    if (!v) return [];
    if (typeof v === 'string') return v.split(/\n+/).flatMap(x => x.split(/(?<=[.!?])\s+|(?<=[。！？])(?=\S)/)).map(str).filter(Boolean);
    if (Array.isArray(v)) return v.flatMap(trLines);
    if (typeof v === 'object') {
      const keys = ['title', 'summary', 'body', 'text', 'lines', 'items', 'list', 'actions', 'todo', 'asks', 'contact', 'note'];
      const out = [];
      for (const k of keys) if (v[k] != null) out.push(...trLines(v[k]));
      if (!out.length) for (const x of Object.values(v)) out.push(...trLines(x));
      return out;
    }
    return [];
  }
  const trText = v => trLines(v).join(' ');
  // 9차: 번역 줄에서 같은 문장(AI가 목록 아래 다시 붙인 할 일 등)은 한 번만 보여 줘요
  function dedupeLines(lines) {
    const out = [];
    for (const l of lines) {
      const k = String(l).toLowerCase().replace(/[\s.。,，!！?？:：;；\-–—·()（）]/g, '');
      if (!k) continue;
      if (out.some(o => o.k === k || (k.length > 8 && o.k.includes(k)) || (k.length > 12 && k.includes(o.k) && o.k.length > 12) || similar(o.l, l, 0.85))) continue;
      out.push({ k, l });
    }
    return out.map(o => o.l);
  }
  function applyUiWords() {
    result.querySelectorAll('.i18n').forEach(x => x.remove());
    const dict = UI_WORDS[pickedLang];
    if (!dict) return;
    result.querySelectorAll('[data-i18n]').forEach(el => {
      const w = dict[el.dataset.i18n];
      if (w) el.append(h('span', { class: 'i18n', lang: pickedLang, text: w }));
    });
  }
  function langBox(r) {
    const lvl = r.scam.level;
    const warnSet = lvl === 'high' ? (r.scam.maybeReal ? SCAM_TR.real : SCAM_TR.high) : lvl === 'mid' ? (r.scam.maybeReal ? SCAM_TR.real : SCAM_TR.mid) : null;
    // 분석기 번역이 이미 경고문인지(사기 의심·진짜일 수도 있는 독촉장이면 경고문이에요)
    const L0 = (current && current.local) || r;
    // 분석기 번역이 비었거나 없으면 엔진의 localTranslations 로 다시 만들어요
    let localTr = r.localTranslations && typeof r.localTranslations === 'object' ? r.localTranslations : {};
    if (!['en', 'vi', 'zh'].some(k => trLines(localTr[k]).length) && E && typeof E.localTranslations === 'function') {
      try { localTr = E.localTranslations(L0) || {}; } catch (_) { localTr = {}; }
    }
    const locIsWarn = !!(L0.scam && (L0.scam.level !== 'low' || L0.scam.maybeReal)) || (L0.type && L0.type.key === 'smishing');
    // 한 언어의 글: 줄 목록(lines)과 출처(src: ai·local·warn·demo)
    const textOf = k => {
      const loc = trLines(localTr[k]);
      if (warnSet) {
        // 사기 신호가 있으면 경고문만 보여 줘요(AI 번역은 쓰지 않아요). 분석기 경고문을 먼저 써요
        const wt = locIsWarn && loc.length ? loc : trLines(warnSet[k]).length ? trLines(warnSet[k]) : loc;
        return wt.length ? { lines: wt, src: 'warn', warn: true } : null;
      }
      // AI 번역이 있고 검사를 통과했으면(merged 에서 숫자·안심 문구 검사) 그것을 보여 줘요
      const ai = r._trFrom !== 'local_warning' ? dedupeLines(trLines(r.translations && r.translations[k])) : [];
      if (ai.length) return { lines: ai, src: r._cached ? 'demo' : 'ai', warn: false };
      return loc.length ? { lines: dedupeLines(loc), src: locIsWarn ? 'warn' : 'local', warn: !!locIsWarn } : null;
    };
    const have = LANGS.filter(([k]) => textOf(k));
    if (!have.length) return null;
    if (!have.some(([k]) => k === pickedLang)) pickedLang = '';
    const out = h('div');
    const btns = [];
    const show = k => {
      pickedLang = pickedLang === k ? '' : k;
      btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === pickedLang)));
      applyUiWords();
      if (!pickedLang) { out.replaceChildren(); return; }
      const [, , tag] = LANGS.find(x => x[0] === pickedLang);
      const T = textOf(pickedLang);
      const say = h('button', { type: 'button', class: 'act langs__speak', 'data-fkey': 'say-' + pickedLang }, svg(ICON.speak), '이 말로 듣기');
      say.addEventListener('click', () => speakLang(T.lines.join(' '), tag));
      const note = (TR_NOTE[pickedLang] || {})[T.src] || '';
      out.replaceChildren(h('div', { class: 'langs__text', lang: pickedLang },
        T.lines.length > 1
          ? h('ul', { class: 'langs__list' + (T.warn ? ' langs__warn' : '') }, T.lines.map(t => h('li', { text: t })))
          : h('p', { class: T.warn ? 'langs__warn' : null, text: T.lines[0] }),
        note ? h('p', { class: 'langs__note', text: note }) : null),
        h('p', { class: 'ask__src', text: TR_NOTE_KO[T.src] || '' }),
        'speechSynthesis' in window ? say : '');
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
  function speakLang(text, tag) {
    if (!('speechSynthesis' in window)) return;
    stopSpeak();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = tag; u.rate = rateOf(0.9);
    const pre = tag.slice(0, 2).toLowerCase();
    const v = speechSynthesis.getVoices().find(x => String(x.lang || '').toLowerCase().startsWith(pre));
    if (v) u.voice = v;
    else if (speechSynthesis.getVoices().length) toast('이 휴대폰에 그 언어 목소리가 없을 수 있어요. 소리가 안 나면 글로 보세요.');
    speechSynthesis.speak(u);
  }

  // 어려운 말 → 쉬운 말: 실제 원문 한 문장과 풀어 쓴 문장을 나란히, 숫자는 한 줄로
  function pickPair(list) {
    // 끝말(~습니다 → ~어요)만 바뀐 문장은 '풀어 쓴 예'로 보여 주지 않아요
    const body = t => str(t).replace(/[\s.!?]/g, '').replace(/(?:[가-힣]{0,2}(?:습니다|ㅂ니다|니다|어요|아요|해요|예요|에요|돼요|세요|져요|워요))$/, '');
    const ok = arr(list).filter(p => p && str(p.from) && str(p.to) && str(p.from) !== str(p.to) && body(p.from) !== body(p.to) && str(p.from).length >= 12 && str(p.from).length <= 160);
    if (!ok.length) return null;
    // 가장 많이 줄었거나 많이 바뀐 문장(원문과 겹침이 적은 것)을 골라요
    // 짧고(한눈에 읽히게) 많이 줄어든 문장을 골라요
    return ok.map(p => { const f = str(p.from).length, t = str(p.to).length; return { p, score: (1 - t / f) * 100 - (f > 80 ? 30 : 0) - (similar(p.from, p.to, 0.8) ? 40 : 0) }; })
      .sort((a, b) => b.score - a.score)[0].p;
  }
  function compareBox(r) {
    // 접힌 채로도 쓸모 있게: 받은 안내문 한 줄 → 풀어 쓴 말 한 줄을 늘 보여 줘요. 그런 짝이 없으면 칸을 만들지 않아요(빈 카드 대신).
    // '한 문장 34자 → 22자' 같은 숫자는 뜻이 잘 안 읽혀서 빼고, 낱말 풀이 수만 한 줄로 알려요
    const pair = pickPair(r.plain);
    // '풀었어요' 수는 실제로 아래 낱말 풀이 칸에 보이는 수와 맞춰요
    // 사기 문자는 경고가 먼저라서, 풀어 쓴 정도를 따로 보여 주지 않아요
    if (r.type && r.type.key === 'smishing' && (r.scam.level === 'high' || r.scam.level === 'mid')) return null;
    if (!pair) return null;
    const mid = h('div', { class: 'compare__mid' });
    const pic = svg([ICON.untie], 64, '0 0 64 32', 2.6);
    pic.setAttribute('height', '32');
    mid.append(pic);
    return h('section', { class: 'more__sec compare', 'aria-labelledby': 'h-cmp' },
      h('h4', { id: 'h-cmp', class: 'more__k', text: '이렇게 풀었어요' }),
      pair ? h('div', { class: 'compare__ex' },
        h('div', { class: 'compare__from' }, h('span', { class: 'compare__lab', text: '받은 안내문' }), str(pair.from)),
        mid,
        h('div', { class: 'compare__to' }, h('span', { class: 'compare__lab', text: '풀어 쓴 말' }), str(pair.to))) : null,
      null);
  }

  // 날짜별 할 일: 날짜 칸 + 할 일 한 줄(지난 날·오늘·남은 날), 날짜 없는 챙길 것·할 일은 그 아래
  const ASK_KIND = { deadline: '마감', event: '그날', bring: '챙길 것', do: '할 일' };
  function asksList(asks, r) {
    return h('ol', { class: 'asks', 'aria-label': '날짜별 할 일' }, asks.map(a => {
      const dd = a.iso && a.dday != null && !isNaN(a.dday) ? +a.dday : null;
      const due = dd == null ? '' : dd < 0 ? '지났어요' : dd === 0 ? '오늘' : `${dd}일 남음`;
      return h('li', { class: 'asks__i' + (a.kind === 'deadline' ? ' asks__i--due' : '') + (dd != null && dd < 0 ? ' asks__i--past' : '') },
        h('span', { class: 'asks__d' }, a.iso ? str(a.dateText) : (ASK_KIND[a.kind] || '할 일'), due ? h('small', { text: due }) : null),
        h('span', { class: 'asks__w' }, a.iso && ASK_KIND[a.kind] ? h('span', { class: 'asks__k', text: /~/.test(str(a.dateText)) ? '기간' : ASK_KIND[a.kind] }) : null, str(a.what).replace(/[.\s]+$/, ''), r ? accCopies(str(a.what) + ' ' + str(a.text), r) : null));
    }));
  }
  function todoBox(r, L) {
    const list = L.todoList;
    const asks = arr(L.asks);
    if (!list.length && !asks.length) return null;
    const todoKey = 'todo:' + current.key;
    const checked = store.get(todoKey, []);
    const todo = h('ul', { class: 'todo' });
    list.forEach((a, i) => {
      const id = 'todo-' + i;
      const cb = h('input', { type: 'checkbox', id, 'data-fkey': 'todo-' + hash(a) });
      cb.checked = checked.includes(a);
      cb.addEventListener('change', () => {
        const now = store.get(todoKey, []).filter(x => x !== a);
        if (cb.checked) now.push(a);
        store.set(todoKey, now);
      });
      // 줄 전체(라벨)가 눌려요. 체크박스 28px, 줄 높이 48px 이상
      todo.append(h('li', null, h('label', { for: id }, cb, h('span', { text: a })), accCopies(a, r)));
    });
    return h('section', { class: 'card sec', 'aria-labelledby': 'h-todo' },
      h('h3', { id: 'h-todo' }, h('span', { class: 'num', 'aria-hidden': 'true', text: String(L.num.todo) }), h('span', { 'data-i18n': 'todo', text: asks.length ? '날짜별 할 일' : L.firstInMain ? '그다음 할 일' : '내가 할 일' })),
      asks.length ? asksList(asks, r) : null,
      list.length ? todo : null);
  }

  // 안 하면 생기는 일: 앞 두 문장만 보여요. 나머지 설명과 근거(법 조문)는 결과 끝 '더 보기' 한 곳에 모아요
  function ignoreParts(r) {
    const ss = splitSent(r.ifIgnore);
    const rest = [ss.slice(2).join(' '), str(r.ifIgnoreDetail)].filter(Boolean).join(' ');
    const basis = str(r.basis);
    const bt = str(r.basisTitle).replace(/[.\s]*(?:근거\s*)?자세히\s*보기\s*$/, '').trim() || '법 조항';
    return { head: ss.slice(0, 2).join(' '), rest, basis, bt };
  }
  function ignoreBox(r, L) {
    if (!str(r.ifIgnore)) return null;
    const P = ignoreParts(r);
    return h('section', { class: 'card sec', 'aria-labelledby': 'h-ign' },
      h('h3', { id: 'h-ign' }, h('span', { class: 'num', 'aria-hidden': 'true', text: String(L.num.ignore) }), h('span', { 'data-i18n': r.type.key === 'smishing' ? '' : 'ignore', text: r.type.key === 'smishing' ? (arr(r.urls).length ? '누르면 생기는 일' : '속으면 생기는 일') : '안 하면 생기는 일' })),
      h('p', { class: 'ignore', text: P.head }));
  }

  // 전화가 어려운 사람(청각장애인 등)을 위해 번호 옆에 누리집을 같이 보여 줘요.
  // 엔진이 준 주소(url·web·site·homepage)를 먼저 쓰고, 없으면 널리 알려진 공공기관 대표번호의 공식 누리집만 붙여요(번호는 새로 만들지 않아요)
  const KNOWN_WEB = {
    '110': 'www.epeople.go.kr', '1577-1000': 'www.nhis.or.kr', '126': 'www.hometax.go.kr', '1332': 'www.fss.or.kr',
    '132': 'www.klac.or.kr', '118': 'www.boho.or.kr', '1355': 'www.nps.or.kr', '1599-2000': 'www.kosaf.go.kr',
    '182': 'ecrm.police.go.kr', '1588-0075': 'www.comwel.or.kr'
  };
  // 문자를 받을 수 있는 번호만 '문자 보내기'를 달아요: 휴대폰 번호(010·011·016~019)와 112(문자 신고). 번호는 새로 만들지 않아요
  const SMS_OK = new Set(['112']);
  const smsOk = c => { const d = String(c && c.number || '').replace(/\D/g, ''); return SMS_OK.has(d) || /^01[016789]\d{7,8}$/.test(d); };
  function webOf(c) {
    const w = str(c && (c.url || c.web || c.website || c.site || c.homepage));
    if (w && /^(?:https?:\/\/)?[a-z0-9.-]+\.(?:go\.kr|or\.kr|ac\.kr|re\.kr|kr|com|org)(?:\/\S*)?$/i.test(w)) return w.replace(/^https?:\/\//i, '');
    return KNOWN_WEB[str(c && c.number)] || '';
  }
  const webLink = (w, label) => h('a', { class: 'call__web', href: 'https://' + w, target: '_blank', rel: 'noopener' }, h('span', { class: 'call__web-k', text: label || '누리집' }), w);
  // 물어볼 곳 나누기: 큰 '전화하기' 하나(lead), 걸지 말 번호(warn), 바로 보이는 번호(shown), '더 보기'로 보낼 번호(folded)
  function contactsSplit(r) {
    // 사기 의심(중간 이상) 문자 속 번호는 '전화하기' 버튼으로 내세우지 않아요("문자 속 번호 말고"와 어긋나지 않게)
    const suspect = scamDoc(r);
    // 대표번호와 다른 번호가 있으면, 그 기관 대표번호를 큰 '전화하기' 버튼으로 올려요
    const offNums = arr(r.contactChecks).flatMap(x => str(x && x.official).split('·')).filter(Boolean);
    // 사진에서 잘못 읽은 듯한 번호(c.doubt)는 엔진이 사진 글에서만 표시해요
    const doubtOf = c => c.doubt === true;
    const rank = c => doubtOf(c) ? 3 : c.mismatch === true ? 2 : offNums.includes(str(c.number)) ? 0 : 1;
    const list0 = arr(r.contacts).filter(c => c && String(c.number || '').replace(/[^\d]/g, ''))
      .map(c => suspect && c.fromDoc && !c.warn ? Object.assign({}, c, { warn: true }) : c)
      // 기관 대표번호와 다른 번호는 이름 뒤 괄호 대신 '대표번호와 다름' 표로 보여 주고, 큰 '전화하기' 버튼에서는 뒤로 미뤄요
      .map(c => c.mismatch === true ? Object.assign({}, c, { name: str(c.name).replace(/\s*\([^()]*대표번호와 달라요\)\s*$/, '') || '문서에 적힌 번호' }) : c)
      // 엔진이 이름 뒤에 붙인 '(사진에서 읽은 번호가 이상해요…)'는 번호 옆 표로 바꿔요
      .map(c => c.doubt === true ? Object.assign({}, c, { doubt: doubtOf(c), name: str(c.name).replace(/\s*\(사진에서 읽은 번호[^()]*\)\s*$/, '') || '문서에 적힌 번호' }) : c)
      .sort((a, b) => rank(a) - rank(b));
    const warn = list0.filter(c => c.warn);
    const okList = list0.filter(c => !c.warn);
    const lead = okList[0] && okList[0].doubt !== true ? okList[0] : null;
    const doubtful = lead ? [] : okList.filter(c => c.doubt === true);
    const rest = okList.filter(c => c !== lead && !doubtful.includes(c));
    // 사기 의심이면 112·118·1332 같은 공식 번호를 접지 않고 같이 보여 줘요(두 개까지). 그 밖에는 한 개까지
    const nShow = suspect ? 2 : 0;
    return { suspect, list0, lead, warn, doubtful, shown: rest.slice(0, nShow), folded: rest.slice(nShow) };
  }
  // 번호 옆 다른 길: 문자 보내기(휴대폰·112) · 누리집 열기(엔진이나 공식 목록에 있을 때만)
  function altFor(c) {
    if (!c || c.warn || c.doubt === true) return null;
    const w = webOf(c), sms = smsOk(c);
    if (!w && !sms) return null;
    const num = String(c.number || '').replace(/\D/g, '');
    return h('div', { class: 'call__alt' },
      sms ? h('a', { class: 'call__alt-btn', href: 'sms:' + num, 'data-fkey': 'sms-' + num },
        svg('M4 5h16v11H9l-5 4zM8 9h8M8 12.5h5', 20, '0 0 24 24', 2), h('span', null, h('span', { 'data-i18n': 'sms', text: '문자 보내기' }), h('small', { text: num === '112' ? `${c.number} · 문자로 신고할 수 있어요` : c.number }))) : null,
      w ? h('a', { class: 'call__alt-btn', href: 'https://' + w, target: '_blank', rel: 'noopener', 'data-fkey': 'web-' + num },
        svg('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18', 20, '0 0 24 24', 2), h('span', null, h('span', { 'data-i18n': 'web', text: '누리집 열기' }), h('small', { text: w }))) : null);
  }
  const CALL_ICON = 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2';
  function callEl(c, main) {
    const num = String(c.number || '').replace(/[^\d]/g, '');
    const mis = c.mismatch === true ? h('span', { class: 'call__mis', text: '대표번호와 다름' })
      : c.doubt === true ? h('span', { class: 'call__mis call__mis--doubt', text: '사진에서 잘못 읽었을 수 있어요 · 종이에서 번호 확인' }) : null;
    const sub = c.warn ? '문자에 적힌 번호예요. 걸지 마세요' : c.fromDoc ? '문서에 적힌 번호' : '공식 대표번호';
    const showSub = c.warn || !/문서에 적힌/.test(c.name);
    if (c.warn) return h('div', { class: 'call call--warn' }, h('span', null, c.name, mis, h('small', { text: sub })), h('b', null, c.number));
    if (main) {
      return h('a', { class: 'call call--main', href: 'tel:' + num, 'data-fkey': 'call-main', 'data-dock': 'call', 'data-num': c.number, 'data-name': c.name },
        h('span', null, h('span', { class: 'call__go', 'data-i18n': 'call', text: '전화하기' }), c.name, mis, showSub ? h('small', { text: sub }) : null),
        h('b', null, svg(CALL_ICON, 20, '0 0 24 24', 2.2), c.number));
    }
    return h('a', { class: 'call' + (c.mismatch === true || c.doubt === true ? ' call--mis' : ''), href: 'tel:' + num }, h('span', null, c.name, mis, showSub ? h('small', { text: sub }) : null), h('b', null, c.number));
  }
  // 물어볼 곳: 가장 알맞은 번호 하나는 큰 '전화하기' 버튼, 그 아래 문자·누리집 버튼. 나머지 번호는 '더 보기'
  function contactsBox(r, L) {
    const S = contactsSplit(r);
    if (!S.list0.length) return null;
    const box = h('div', { class: 'contacts' });
    let anyAlt = false;
    const withAlt = (c, main) => { box.append(callEl(c, main)); const a = altFor(c); if (a) { anyAlt = true; box.append(a); } };
    if (S.lead) withAlt(S.lead, true);
    S.warn.forEach(c => box.append(callEl(c, false)));
    S.doubtful.forEach(c => box.append(callEl(c, false)));
    S.shown.forEach(c => withAlt(c, false));
    // 문서에 적힌 공식 누리집(go.kr 등). 사기 의심 문자 속 주소는 보여 주지 않아요
    const docWeb = S.suspect ? [] : arr(r.urls).filter(u => u && u.official === true && str(u.host)).map(u => str(u.host)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 2);
    const shownWeb = new Set(S.list0.map(webOf).filter(Boolean));
    const docLinks = docWeb.filter(w => !shownWeb.has(w));
    return h('section', { class: 'card sec', 'aria-labelledby': 'h-call' },
      h('h3', { id: 'h-call' }, h('span', { class: 'num', 'aria-hidden': 'true', text: String(L.num.contacts) }), h('span', { 'data-i18n': 'contacts', text: '물어볼 곳' })), box,
      docLinks.length ? h('div', { class: 'call__alt call__alt--doc' }, docLinks.map(w => h('a', { class: 'call__alt-btn', href: 'https://' + w, target: '_blank', rel: 'noopener' },
        svg('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18', 20, '0 0 24 24', 2), h('span', null, '문서에 적힌 누리집 열기', h('small', { text: w }))))) : null,
      anyAlt || docLinks.length || S.suspect ? null : noAltLine());
  }
  /* 문자·누리집 버튼을 달 번호가 하나도 없을 때: 번호를 지어내지 않고, 글로 물을 수 있는 국민신문고와 가까운 주민센터를 알려요 */
  const GLOBE = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18';
  function noAltLine() {
    return h('div', { class: 'call__noalt' },
      h('p', { class: 'call__help' }, svg(ICON.info, 18), h('span', null, '전화가 어려우면 국민신문고 누리집에 글로 묻거나, 가까운 주민센터에 가서 물어보세요.')),
      h('div', { class: 'call__alt' }, h('a', { class: 'call__alt-btn', href: 'https://www.epeople.go.kr', target: '_blank', rel: 'noopener', 'data-fkey': 'web-epeople' },
        svg(GLOBE, 20, '0 0 24 24', 2), h('span', null, '국민신문고 열기', h('small', { text: 'www.epeople.go.kr · 글로 묻기' })))));
  }

  function fold(key, title, body, open, extra) {
    const hint = h('span', { class: 'fold__hint', text: open ? '닫기' : '눌러서 열기' });
    const d = h('details', { class: 'fold ' + (extra || ''), 'data-key': key, open: !!open },
      h('summary', { 'data-fkey': 'sum-' + key }, h('span', { class: 'fold__title', text: title }), hint, h('span', { class: 'fold__chev' }, svg(ICON.chev, 18, '0 0 24 24', 2.6))),
      h('div', { class: 'fold__body' }, body));
    d.addEventListener('toggle', () => syncFold(d));
    return d;
  }
  function syncFold(d) { const hint = d.querySelector(':scope > summary .fold__hint'); if (hint) hint.textContent = d.open ? '닫기' : '눌러서 열기'; }

  // 이미 문장에서 풀어 쓴 흔한 공문서 말(귀하·경과·의거…)은 엔진이 minor 로 표시해요. 그 말은 뒤로 보내 '더 보기'로 접어 둬요.
  // 순서는 엔진이 정한 대로(돈·기한·권리가 걸린 important 낱말이 앞) 두어요
  const isCommonTerm = t => !!(t && t.minor === true);
  // 꼭 알아 둘 낱말: 돈·기한·권리가 걸린 낱말(important) 가운데 앞의 3개까지 접지 않고 보여 줘요
  function keyTerms(r) {
    const all = arr(r.terms).filter(t => t && str(t.word) && str(t.meaning));
    let k = all.filter(t => t.important === true && !isCommonTerm(t));
    if (!k.length) k = all.filter(t => !isCommonTerm(t));
    return k.slice(0, 3);
  }
  const termRow = t => h('div', { class: 'term' }, h('b', { text: t.word }), h('span', { text: t.meaning }));
  // 더 보기: 결과 끝 접힌 칸 하나에 나머지를 모아요(낱말 · 근거와 자세한 설명 · 다른 번호 · 풀어 쓴 예 · 문장별 풀이)
  function moreBox(r, L) {
    const shown = new Set(L && L.scamOnly ? [] : keyTerms(r).slice(0, 2).map(t => t.word));
    const rest = arr(r.terms).filter(t => t && str(t.word) && str(t.meaning) && !shown.has(t.word));
    const cmp = compareBox(r);
    const parts = [], names = [];
    if (rest.length) {
      parts.push(h('section', { class: 'more__sec', 'aria-labelledby': 'h-terms' },
        h('h4', { id: 'h-terms', class: 'more__k', text: shown.size ? `다른 어려운 낱말 ${rest.length}개` : `어려운 낱말 ${rest.length}개` }),
        h('div', { class: 'terms' }, rest.map(termRow))));
      names.push(`낱말 ${rest.length}개`);
    }
    if (str(r.ifIgnore)) {
      const P = ignoreParts(r);
      if (P.rest || P.basis) {
        parts.push(h('section', { class: 'more__sec', 'aria-labelledby': 'h-basis' },
          h('h4', { id: 'h-basis', class: 'more__k', text: P.basis ? '어디서 나온 말인지(법 조항)' : '안 하면 생기는 일 · 자세히' }),
          P.rest ? h('p', { text: P.rest }) : null,
          P.basis ? h('p', { class: 'basis' }, h('b', { class: 'basis__k', text: P.bt }), h('span', { text: '나온 곳: ' + P.basis })) : null));
        names.push(P.basis ? '법 조항' : '자세한 설명');
      }
    }
    const S = contactsSplit(r);
    if (S.folded.length) {
      parts.push(h('section', { class: 'more__sec', 'aria-labelledby': 'h-more-call' },
        h('h4', { id: 'h-more-call', class: 'more__k', text: `다른 번호 ${S.folded.length}개` }),
        h('div', { class: 'contacts' }, S.folded.map(c => [callEl(c, false), altFor(c)]))));
      names.push(`다른 번호 ${S.folded.length}개`);
    }
    // 9차: 문장별 풀이가 있으면 같은 문장을 한 번 더 보여 주는 '풀어 쓴 예'는 빼요(결과를 줄이려고)
    if (cmp && !r.plain.length) { parts.push(cmp); names.push('풀어 쓴 예'); }
    if (r.plain.length) {
      parts.push(h('section', { class: 'more__sec', 'aria-labelledby': 'h-plain' },
        h('h4', { id: 'h-plain', class: 'more__k', text: '문장마다 쉬운 말로' }),
        h('div', { class: 'plain' }, r.plain.map(p => h('div', { class: 'pair' },
          p.from ? h('div', { class: 'pair__from' }, h('span', { class: 'sr-only', text: '원문: ' }), p.from) : null,
          h('div', { class: 'pair__to' }, h('span', { class: 'sr-only', text: '쉬운 말: ' }), p.to))))));
      names.push('문장별 풀이');
    }
    if (!parts.length) return null;
    const el = fold('more', '자세한 내용', h('div', { class: 'more__body' }, parts), false, 'more-fold');
    const sum = el.querySelector('.fold__title');
    if (sum) sum.setAttribute('data-i18n', 'more');
    if (sum) sum.append(h('small', { class: 'fold__sub', text: names.join(' · ') }));
    el.classList.add('card');
    return el;
  }

  /* ---------- 바로 하기 ---------- */
  // 화면 아래에 붙는 주 버튼(원래 버튼이 화면 밖에 있을 때만 보여요)
  //  마감일이 있으면 → 달력에 넣기 / 사기 의심이면 → 공식 번호로 전화하기 / 둘 다 없으면 → 가족에게 물어보기
  let dockObs = null, dockSrc = null, dockRO = null, dockSync = null, dockRaf = 0;
  function syncDock() { if (dockSync) dockSync(); }
  // 내릴 때마다(한 장면에 한 번) 결론 카드가 다 보였는지 다시 봐요
  window.addEventListener('scroll', () => { if (!dockSync || dockRaf) return; dockRaf = requestAnimationFrame(() => { dockRaf = 0; syncDock(); }); }, { passive: true });
  window.addEventListener('resize', () => syncDock());
  function clearDock() {
    if (dockObs) { dockObs.disconnect(); dockObs = null; }
    dockSrc = null; dockSync = null;
    const dock = $('#dock'); if (dock) { dock.hidden = true; $('#dock-in').replaceChildren(); }
    document.body.classList.remove('has-dock');
    document.documentElement.classList.remove('has-dock');
  }
  function measureDock() {
    const dock = $('#dock'); if (!dock || dock.hidden) return;
    document.documentElement.style.setProperty('--dock-h', Math.ceil(dock.getBoundingClientRect().height) + 'px');
  }
  function refreshDock() {
    if (!current || !current.merged) { clearDock(); return; }
    // 넓은 화면에는 아래 고정 버튼을 두지 않아요(같은 버튼이 두 번 보이지 않게). 버튼은 정리 칸·물어볼 곳에 있어요
    if (wideMQ && wideMQ.matches) { clearDock(); return; }
    // 아주 짧게 보기에서는 카드 하나라서 아래 고정 버튼이 필요 없어요
    if (briefOn) { clearDock(); return; }
    const r = current.merged;
    const scam = (r.scam.level === 'high' || r.scam.level === 'mid') && !r.scam.maybeReal;
    const src = result.querySelector('[data-dock="cal"]') || (scam ? result.querySelector('[data-dock="call"]') : null) || result.querySelector('[data-dock="share"]');
    if (!src) { clearDock(); return; }
    if (src === dockSrc && src.isConnected) return;
    setupDock(src);
  }
  function setupDock(src) {
    clearDock();
    const dock = $('#dock');
    if (!dock || !('IntersectionObserver' in window)) return;
    dockSrc = src;
    const kind = src.dataset.dock;
    let copy;
    if (kind === 'call') {
      const num = src.dataset.num || '', name = src.dataset.name || '';
      copy = h('a', { class: 'act act--primary', href: src.getAttribute('href'), 'data-fkey': 'call-dock', 'aria-label': `전화하기 ${num}, ${name}` },
        svg('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2', 20, '0 0 24 24', 2.2), `전화하기 ${num}`);
    } else {
      copy = h('button', { type: 'button', class: 'act act--primary', 'data-fkey': kind + '-dock' },
        svg(kind === 'cal' ? ICON.cal : ICON.share), kind === 'cal' ? calLabel(current && current.merged && current.merged.deadline) : '가족에게 물어보기');
      copy.addEventListener('click', () => src.click());
    }
    $('#dock-in').append(copy);
    let srcSeen = true, askSeen = false;
    // 물어보기 칸(질문 입력·물어보기 버튼)이 화면에 보이면 아래 버튼을 숨겨요. 입력칸·버튼을 절대 가리지 않게
    const askEl = result.querySelector('.slot--ask');
    dockObs = new IntersectionObserver(es => {
      for (const e of es) { if (e.target === src) srcSeen = e.isIntersecting; else if (e.target === askEl) askSeen = e.isIntersecting; }
      syncDock();
    });
    dockObs.observe(src);
    if (askEl) dockObs.observe(askEl);
    dockSync = () => {
      // 첫 화면에서 결론 카드(사기 문자면 경고 카드)의 아래쪽이 버튼 자리에 걸쳐 있으면 아직 띄우지 않아요.
      // (마감 칸 아래 보조 줄 같은 글을 가리지 않게. 조금만 내려도 카드가 다 보이거나 지나가면 떠요)
      const first = result.querySelector('.slot--main > .main') || result.querySelector('.slot--alert > .alert');
      let clear = true;
      if (first) {
        const rb = first.getBoundingClientRect().bottom;
        const dh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dock-h')) || 72;
        clear = rb <= innerHeight - dh - 8 || rb <= 0;
      }
      const typing = document.body.classList.contains('typing') || document.body.classList.contains('is-speaking');
      const show = !srcSeen && !askSeen && !typing && clear && document.body.classList.contains('has-result');
      if (dock.hidden === !show) return;
      dock.hidden = !show;
      document.body.classList.toggle('has-dock', show);
      document.documentElement.classList.toggle('has-dock', show);
      if (show) measureDock();
    };
    syncDock();
    if (!dockRO && 'ResizeObserver' in window) { dockRO = new ResizeObserver(measureDock); dockRO.observe(dock); }
  }
  // 글을 쓰는 동안(휴대폰 자판이 떠 있을 때)은 아래 버튼을 잠깐 숨겨요
  // 숨길 때 바닥 여백(has-dock)도 같이 풀어서, 보이지 않는 버튼 자리 때문에 화면이 밀리지 않게 해요
  document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('input[type="text"], input[type="date"], textarea')) { document.body.classList.add('typing'); syncDock(); } });
  document.addEventListener('focusout', () => { document.body.classList.remove('typing'); setTimeout(syncDock, 0); });

  // 결과 끝 마무리: 할 일 한 줄 요약 + 달력·소리·가족에게 보내기를 한 덩어리로
  function wrapLine(r, L) {
    const lvl = r.scam.level;
    if ((lvl === 'high' || lvl === 'mid') && L && L.scamOnly) return { main: alertDoNot(r), sub: '' };
    const first = splitSent(str(r.actions[0]) || str(r.summary))[0] || '';
    let sub = '';
    if (r.deadline) {
      const lab = isEvent(r.deadline) ? str(r.deadline.label) : '마감';
      sub = `${lab} ${dayText(r.deadline)} · ${dueWordFor(r.deadline)}`;
    } else if (r.relativeDeadline && str(r.relativeDeadline.text)) sub = '마감: ' + str(r.relativeDeadline.text);
    return { main: first, sub };
  }
  function actionBar(r0, L) {
    const r = () => current.merged || merged();
    r0 = r0 || r();
    const box = h('div', { class: 'actions' });
    const sub = h('div', { class: 'actions__sub' });
    // 사기 의심 문서에는 달력 버튼을 두지 않아요(문자 속 날짜를 믿고 일정에 넣지 않게)
    // 엔진이 달력에 넣지 말라고 하면(r.calendarOk === false: 사기 의심·스미싱 등) 버튼을 두지 않아요
    const hasDue = r0.calendarOk !== false && r0.deadline && r0.deadline.dday >= 0 && r0.deadline.iso && !scamDoc(r0) && r0.scam.level !== 'high';

    if (hasDue) {
      const cal = h('button', { type: 'button', class: 'act act--primary', 'data-fkey': 'cal', 'data-dock': 'cal', 'aria-haspopup': 'dialog' }, svg(ICON.cal), calLabel(r0.deadline));
      cal.addEventListener('click', () => openCalChoice(r(), cal));
      box.append(cal);
    }
    // 글로 보는 길(크게 보여 드리기·가족에게 보내기)을 먼저, 소리로 듣기는 그 뒤에 둬요
    const big = h('button', { type: 'button', class: 'act', 'data-fkey': 'big', 'aria-haspopup': 'dialog' }, svg(ICON.big), '크게 보여 드리기');
    big.addEventListener('click', () => openBig(r(), big));
    sub.append(big);

    const share = h('button', { type: 'button', class: 'act', 'data-fkey': 'share', 'data-dock': 'share' }, svg(ICON.share), '가족에게 물어보기');
    share.addEventListener('click', async () => {
      const text = shareTextOf(r());
      try {
        if (navigator.share) { await navigator.share({ title: '이 안내문 좀 봐 줄래?', text }); return; }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(text); toast('복사했어요. 카톡이나 문자에 붙여넣어 보내세요.'); }
      catch (_) { copyDialog(text, share); }
    });
    sub.append(share);

    speakBtn = h('button', { type: 'button', class: 'act act--quiet', 'data-fkey': 'speak', 'aria-pressed': 'false' });
    setSpeakBtn();
    speakBtn.addEventListener('click', () => speaking ? stopSpeak() : speak(r()));
    if (!('speechSynthesis' in window)) speakBtn.disabled = true;
    sub.append(speakBtn);
    box.append(sub);
    // 듣는 빠르기: 보통·느리게(이 휴대폰에 기억). 읽는 중에 바꾸면 처음부터 새 빠르기로 다시 읽어요
    if ('speechSynthesis' in window) {
      const rateBtns = [];
      const mk = (key, label) => {
        const b = h('button', { type: 'button', class: 'speed__btn', 'data-fkey': 'rate-' + key, 'aria-pressed': String(speechRate() === key) }, label);
        b.addEventListener('click', () => {
          store.set('rate', key);
          rateBtns.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
          if (speaking) speak(r());
          announce(key === 'slow' ? '이제 느리게 읽어 드려요.' : '보통 빠르기로 읽어 드려요.');
        });
        rateBtns.push(b);
        return b;
      };
      box.append(h('div', { class: 'speed', role: 'group', 'aria-labelledby': 'speed-k' },
        h('span', { class: 'speed__k', id: 'speed-k', text: '듣는 빠르기' }), mk('normal', '보통'), mk('slow', '느리게')));
    }

    const again = h('button', { type: 'button', class: 'text-btn', 'data-fkey': 'new-bottom' }, '새 안내문 넣기');
    again.addEventListener('click', resetAll);
    box.append(h('div', { class: 'again' }, again));
    const w = wrapLine(r0, L);
    // 「정리하면」 줄이 결론 카드의 '가장 먼저 할 일'이나 요약을 되풀이할 뿐이면 그 줄은 빼고 버튼만 둬요(결과 화면을 줄이려고)
    const repeats = !!w.main && ((L && L.firstInMain && similar(w.main, str(r0.actions[0]), 0.8)) || splitSent(str(r0.summary)).some(x => similar(w.main, x, 0.8)));
    if (repeats) return h('section', { class: 'card wrapup wrapup--bare', 'aria-label': '달력·크게 보기·가족에게 묻기·소리로 듣기' }, box);
    return h('section', { class: 'card wrapup', 'aria-labelledby': 'h-wrap' },
      h('h3', { id: 'h-wrap', class: 'wrapup__k', 'data-i18n': 'wrap', text: '정리하면, 이것만 하세요' }),
      h('p', { class: 'wrapup__line' }, w.main, w.sub ? h('span', { class: 'wrapup__sub', text: w.sub }) : null),
      box);
  }
  function calLabel(d) { return isEvent(d) ? `${str(d.label)}을 달력에 넣기`.replace('날짜을', '날짜를') : '마감일을 달력에 넣기'; }
  function calParts(r) {
    const ev = isEvent(r.deadline);
    const title = `[${ev ? str(r.deadline.label) : '마감'}] ${r.type.label}${ev && str(r.deadline.time) ? ' ' + str(r.deadline.time) : ''}${r.amount ? ' ' + r.amount.text : ''}`;
    const when = `${ev ? str(r.deadline.label) : '마감'}: ${r.deadline.text}${str(r.deadline.time) ? ' ' + str(r.deadline.time) : ''}${str(r.deadline.note) ? ' (' + str(r.deadline.note) + ')' : ''}`;
    const details = r.summary + '\n' + when + '\n\n할 일:\n- ' + r.actions.join('\n- ') + '\n\n(풀어줌으로 정리함)';
    return { ev, title, details };
  }
  // 달력: 새 창을 바로 열지 않고, 먼저 고르게 해요. 기본(맨 위)은 휴대폰 달력 파일(.ics) 받기예요
  let calFor = null;
  function openCalChoice(r, trigger) {
    const dlg = $('#cal-dialog');
    if (!dlg || typeof dlg.showModal !== 'function') { calICS(r); return; }
    calFor = r;
    const when = $('#cal-when');
    if (when) when.textContent = `${isEvent(r.deadline) ? str(r.deadline.label) : '마감일'}: ${dayText(r.deadline)} · ${dueWordFor(r.deadline)}`;
    openDialog(dlg, trigger);
  }
  function calICS(r) {
    const { ev, title, details } = calParts(r);
    const blob = new Blob([E.makeICS(title, r.deadline.iso, details, { event: ev })], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: ev ? 'pureojum-일정.ics' : 'pureojum-마감.ics' }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast('휴대폰 달력 파일을 받았어요. 화면 위나 아래에 뜬 파일(또는 알림 창의 파일)을 누르면 휴대폰 달력에 들어가요. ' + (ev ? '그날' : '마감') + ' 하루 전과 사흘 전에 알림이 가요.');
  }
  function calGoogle(r) {
    const { title, details } = calParts(r);
    const day = r.deadline.iso.replace(/-/g, '');
    const next = new Date(r.deadline.iso + 'T00:00:00'); next.setDate(next.getDate() + 1);
    const day2 = E.isoDate(next).replace(/-/g, '');
    const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${day}/${day2}&details=${encodeURIComponent(details)}`;
    window.open(gcal, '_blank', 'noopener');
    toast('Google 달력을 새 창으로 열었어요. 「저장」을 누르면 들어가요.');
  }
  {
    const dlg = $('#cal-dialog');
    if (dlg) {
      $('#cal-ics').addEventListener('click', () => { const r = calFor; dlg.close(); if (r) calICS(r); });
      $('#cal-google').addEventListener('click', () => { const r = calFor; dlg.close(); if (r) calGoogle(r); });
    }
  }

  /* ---------- 크게 보여 드리기 ----------
   * 부모님께 휴대폰을 건네 보여 드릴 큰 글씨 한 장: 무엇인지 · 언제까지 · 얼마 · 할 일 하나(사기 문자면 '누르지 마세요'와 112·118).
   * 화면 전체를 덮는 창이고, 위·아래 '닫기'와 Esc 로 바로 나와요 */
  function openBig(r, trigger) {
    const dlg = $('#big-dialog'), body = $('#big-body');
    if (!dlg || !body || typeof dlg.showModal !== 'function') { copyDialog(shareTextOf(r), trigger); return; }
    const rows = [];
    const scam = scamDoc(r) || r.scam.level === 'high';
    if (scam) {
      rows.push(h('p', { class: 'big__alert' }, svg(ICON.warn, 40, '0 0 24 24', 2.4), h('span', { text: r.scam.level === 'high' ? '사기일 가능성이 높아요' : '사기일 수도 있어요' })));
      rows.push(h('p', { class: 'big__do', text: alertDoNot(r) }));
      const nums = contactsSplit(r);
      const calls = [nums.lead].concat(nums.shown).filter(Boolean).slice(0, 3);
      if (calls.length) rows.push(h('div', { class: 'big__row' }, h('span', { class: 'big__k', text: '모르면 여기에 전화' }),
        h('ul', { class: 'big__calls' }, calls.map(c => h('li', null, h('a', { href: 'tel:' + String(c.number).replace(/\D/g, '') }, h('b', { text: c.number }), ' ' + c.name), altFor(c))))));
    } else {
      rows.push(h('p', { class: 'big__type', text: r.type.label }));
      const lc = lowConfLine(r); if (lc) rows.push(lc);
      rows.push(h('p', { class: 'big__sum', text: splitSent(r.summary).slice(0, 2).join(' ') }));
      if (r.deadline) rows.push(h('div', { class: 'big__row' + (toneOf(r.deadline) === 'urgent' ? ' big__row--soon' : '') },
        h('span', { class: 'big__k', text: isEvent(r.deadline) ? str(r.deadline.label) : '언제까지' }),
        h('b', { class: 'big__v', text: dayText(r.deadline) }), h('span', { class: 'big__s', text: dueWordFor(r.deadline) })));
      else if (r.relativeDeadline && str(r.relativeDeadline.text)) rows.push(h('div', { class: 'big__row' },
        h('span', { class: 'big__k', text: '언제까지' }), h('b', { class: 'big__v', text: str(r.relativeDeadline.text) })));
      if (r.amount) rows.push(h('div', { class: 'big__row' }, h('span', { class: 'big__k', text: str(r.amount.label) || '금액' }), h('b', { class: 'big__v', text: r.amount.text })));
      const todo = str(r.actions[0]);
      if (todo) rows.push(h('div', { class: 'big__row big__row--todo' }, h('span', { class: 'big__k', text: '할 일' }), h('b', { class: 'big__v big__v--todo', text: todo }), accCopies(todo, r)));
      // 9차: 크게 보기에도 물어볼 곳 하나와 문자·누리집 버튼(없으면 국민신문고·주민센터 안내)
      const S = contactsSplit(r);
      const c = S.lead || S.shown[0];
      if (c) rows.push(h('div', { class: 'big__row' }, h('span', { class: 'big__k', text: '물어볼 곳' }),
        h('ul', { class: 'big__calls' }, h('li', null, h('a', { href: 'tel:' + String(c.number).replace(/\D/g, '') }, h('b', { text: c.number }), ' ' + c.name), altFor(c) || noAltLine()))));
    }
    body.replaceChildren(...rows);
    dlg.dataset.type = scam ? 'smishing' : (r.type && r.type.key) || 'general';
    openDialog(dlg, trigger);
    const x = $('#big-close-top'); if (x) x.focus();
  }

  // 가족에게 보낼 글: 엔진이 만든 글(r.shareText: 요약 + 궁금한 것 한 번만)을 그대로 써요. 없을 때만 화면에서 만들어요
  function shareTextOf(r) { return str(r && r.shareText) || shareText(r); }
  function shareText(r) {
    const lines = ['[풀어줌] 이 안내문 좀 같이 봐 줄래?', '', '요약: ' + r.summary];
    if (r.caution) lines.push('확인할 것: ' + r.caution);
    if (r.deadline) lines.push(`${isEvent(r.deadline) ? str(r.deadline.label) : '마감'}: ${r.deadline.text}${str(r.deadline.time) ? ' ' + str(r.deadline.time) : ''} (${dueWordFor(r.deadline)})`);
    if (r.amount) lines.push(`금액: ${r.amount.text} (${r.amount.label})`);
    if (r.scam.level !== 'low') lines.push('주의: ' + (r.scam.level === 'high' ? '이 문자는 사기일 가능성이 높아요' : '사기일 수도 있어요'));
    lines.push('', '할 일:'); r.actions.forEach(a => lines.push('- ' + a));
    if (arr(r.ask).length) lines.push('', '물어보고 싶은 것: ' + r.ask.join(', ') + '?');
    return lines.join('\n');
  }
  function footBox() {
    return h('p', { class: 'disclaim' }, svg(ICON.info, 20),
      h('span', null, '풀어줌은 읽는 것을 도와줘요. 법이나 세금을 따져 주지는 못해요.'));
  }

  /* ---------- 소리로 듣기(버튼은 글자와 aria-pressed만 바꿔요) ---------- */
  let speaking = false, curUtter = null;
  // 듣는 빠르기: 보통 0.92배, 느리게 0.7배(어르신·외국인 주민이 따라 듣기 쉽게)
  const speechRate = () => store.get('rate', 'normal') === 'slow' ? 'slow' : 'normal';
  const rateOf = base => speechRate() === 'slow' ? 0.7 : base;
  function setSpeakBtn() {
    if (!speakBtn) return;
    speakBtn.setAttribute('aria-pressed', String(speaking));
    speakBtn.replaceChildren(svg(speaking ? ICON.stop : ICON.speak), speaking ? '그만 듣기' : '소리로 듣기');
  }
  /* 읽는 순서: 요약 → 할 일 → 날짜·금액 → 물어볼 곳 → (끝으로) 꼭 확인할 것.
   * 사기 의심 문서만 경고를 맨 앞에 읽어요. 읽는 칸은 화면에 테두리로 표시하고, 아래 '읽는 중' 띠에 이름과 '그만 듣기'를 보여 줘요 */
  function speechParts(r) {
    const out = [];
    const sel = (...qs) => () => { for (const q of qs) { const el = result.querySelector(q); if (el && el.getClientRects().length) return el; } return null; };
    const scam = scamDoc(r) || r.scam.level === 'high';
    if (scam) {
      out.push({ name: '사기 경고', el: sel('.slot--alert > .alert'),
        text: `주의하세요. ${r.scam.level === 'high' && !r.scam.maybeReal ? '사기일 가능성이 높아요' : '사기일 수도 있어요'}. ${alertDoNot(r)}` });
    }
    if (str(r.summary)) out.push({ name: '요약', el: sel('.slot--main .main__sum', '.slot--alert > .alert'), text: r.summary });
    const acts = arr(r.actions).map(str).filter(Boolean);
    if (acts.length) out.push({ name: '할 일', el: sel('.slot--main .main__first', '.slot--todo > .card'),
      text: acts.length === 1 ? `할 일은 이거예요. ${acts[0]}` : '할 일은 이래요. ' + acts.map((a, i) => `${i + 1}. ${a}`).join(' ') });
    const dm = [];
    if (r.deadline && str(r.deadline.text)) dm.push(`${isEvent(r.deadline) ? str(r.deadline.label) + (/짜$/.test(str(r.deadline.label)) ? '는' : '은') : '마감은'} ${String(r.deadline.text).replace(/\(.\)/, '')}${str(r.deadline.time) ? ' ' + str(r.deadline.time) : ''}이에요. ${dueWordFor(r.deadline).replace(/\((.+)\)/, '. $1')}.`);
    else if (r.relativeDeadline && str(r.relativeDeadline.text)) dm.push(`기한은 ${str(r.relativeDeadline.text)}이에요.`);
    if (r.amount && str(r.amount.text)) dm.push(`금액은 ${r.amount.text}이에요.`);
    if (dm.length) out.push({ name: r.amount ? (r.deadline || r.relativeDeadline ? '날짜·금액' : '금액') : '날짜', el: sel('.slot--main .facts'), text: dm.join(' ') });
    const S = contactsSplit(r);
    const calls = [S.lead].concat(S.shown).filter(Boolean).slice(0, 2);
    if (calls.length) out.push({ name: '물어볼 곳', el: sel('.slot--contacts > .card'),
      text: '물어볼 곳은 ' + calls.map(c => `${str(c.name)}, ${String(c.number).split('').join(' ').replace(/ - /g, ', ')}`).join('. 또는 ') + '이에요.' });
    if (!scam) {
      const tail = [cautionText(r)].concat(shownWarnings(r)).map(str).filter(Boolean);
      if (tail.length) out.push({ name: '꼭 확인할 것', el: sel('.slot--main .verify', '.slot--main .main__note'), text: '끝으로, 꼭 확인하세요. ' + tail.join(' ') });
    }
    return out;
  }
  let speakRun = 0, readingEl = null;
  const readingBar = $('#reading'), readingWhat = $('#reading-what');
  function markReading(part, i, n) {
    if (readingEl) readingEl.classList.remove('is-reading');
    readingEl = part && part.el ? part.el() : null;
    if (readingEl) {
      readingEl.classList.add('is-reading');
      const rb = readingEl.getBoundingClientRect();
      const barH = readingBar ? readingBar.getBoundingClientRect().height : 0;
      if (rb.top < 0 || rb.bottom > innerHeight - barH) readingEl.scrollIntoView({ block: 'center' });
    }
    if (readingWhat && part) readingWhat.textContent = `${part.name} (${i + 1}/${n})`;
  }
  function showReading(on) {
    document.body.classList.toggle('is-speaking', !!on);
    if (readingBar) readingBar.hidden = !on;
    if (!on && readingEl) { readingEl.classList.remove('is-reading'); readingEl = null; }
    syncDock();
  }
  function speak(r) {
    if (!('speechSynthesis' in window)) return;
    const my = ++speakRun;
    speechSynthesis.cancel();
    const parts = speechParts(r);
    if (!parts.length) return;
    const ko = speechSynthesis.getVoices().find(v => /ko/i.test(v.lang));
    const finish = () => { if (my !== speakRun) return; speakRun++; curUtter = null; if (speaking) { speaking = false; setSpeakBtn(); showReading(false); announce('소리로 읽기를 마쳤어요.'); } };
    // 칸마다 따로 읽어요(긴 글이 중간에 끊기지 않고, 지금 읽는 칸을 표시할 수 있게)
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p.text.replace(/D-(\d+)/g, '$1일 남음'));
      u.lang = 'ko-KR'; u.rate = rateOf(0.92);
      if (ko) u.voice = ko;
      u.onstart = () => { if (my === speakRun) markReading(p, i, parts.length); };
      if (i === parts.length - 1) { u.onend = finish; curUtter = u; }
      u.onerror = e => { if (e && (e.error === 'interrupted' || e.error === 'canceled')) return; finish(); };
      speechSynthesis.speak(u);
    });
    speaking = true; setSpeakBtn();
    showReading(true);
    markReading(parts[0], 0, parts.length);
    announce('소리로 읽고 있어요. 요약부터 읽어요.');
  }
  function stopSpeak() {
    speakRun++;
    curUtter = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (speaking) { speaking = false; setSpeakBtn(); }
    showReading(false);
  }
  { const rs = $('#reading-stop'); if (rs) rs.addEventListener('click', () => { stopSpeak(); announce('소리로 읽기를 멈췄어요.'); if (speakBtn && speakBtn.isConnected) speakBtn.focus({ preventScroll: true }); }); }

  /* ---------- 물어보기 ----------
   * 빠른 질문은 문서에 맞게 골라요(사기 문자: 이미 눌렀어요·돈을 보냈어요 / 돈 내는 문서: 못 내면·어디에 내요).
   * 답은 질문 칸 위(카드 맨 위)에 나오고, 화면을 그리로 옮기고 읽어 줘요. AI가 꺼져 있어도 이 휴대폰 안 답을 먼저 보여 줘요. */
  const Q = {
    clicked: '이미 눌렀어요', sent: '돈을 보냈어요', real: '진짜 보낸 거 맞아요?', report: '어디에 신고해요?',
    cantPay: '못 내면 어떻게 돼요?', where: '어디에 내요?', split: '나눠서 낼 수 있어요?',
    ignore: '안 하면 어떻게 돼요?', ask: '어디에 물어보면 돼요?', when: '언제예요?', what: '무슨 내용이에요?'
  };
  const norm = q => String(q || '').replace(/[\s?？.!]/g, '');
  const scamish = r => (r.scam.level === 'mid' || r.scam.level === 'high') && !r.scam.maybeReal;
  // 빠른 질문: 엔진이 문서에 맞게 고른 것(r.quickQuestions)이 있으면 그것을 써요.
  // 없으면 문서 종류로 골라요. 낼 돈이 없는 문서(단수 공사·검진·학교 안내 등)에는 '못 내면·어디에 내요·나눠서'를 내지 않아요
  function quickFor(r) {
    const eng = arr(r && r.quickQuestions).map(q => typeof q === 'string' ? str(q) : str(q && (q.q || q.text || q.label))).filter(Boolean);
    if (eng.length) return eng.filter((q, i, a) => a.indexOf(q) === i).slice(0, 4);
    if (scamish(r)) return arr(r.urls).length ? [Q.clicked, Q.sent, Q.real, Q.report] : [Q.sent, Q.real, Q.report, Q.ignore];
    if (payLike(r)) return [Q.cantPay, Q.where, Q.split, Q.real];
    const out = [];
    if (r.deadline || r.relativeDeadline || arr(r.dates).length) out.push(Q.when);
    if (str(r.ifIgnore)) out.push(Q.ignore);
    out.push(Q.ask);
    if (r.direction === 'receive' || r.direction === 'reply') out.push(Q.real); else out.push(Q.what);
    return out.slice(0, 4);
  }
  const ANS_CLICKED = '놀라지 마세요. 지금 이렇게 하세요.\n1. 링크를 누른 뒤 깐 앱이 있으면 지우세요. 모르면 휴대폰을 비행기 모드로 바꾸세요.\n2. 한국인터넷진흥원 상담센터(118)에 전화해 무엇을 해야 하는지 물어보세요.\n3. 은행·카드 앱 비밀번호를 바꾸세요.\n4. 돈이 빠져나갔으면 바로 경찰(112)이나 은행에 지급정지를 요청하세요.';
  const ANS_SENT = '바로 경찰(112)이나 돈을 보낸 은행 고객센터에 전화해 "지급정지"를 요청하세요. 빠를수록 돌려받을 가능성이 커요.\n보낸 계좌·시간·금액과 문자 화면을 캡처해 두세요. 금융감독원(1332)에도 물어볼 수 있어요.';
  function contactLine(r) {
    const ok = r.contacts.filter(c => !c.warn && !c.doubt && !(scamish(r) && c.fromDoc) && String(c.number || '').replace(/\D/g, ''));
    return ok.length ? ok.slice(0, 2).map(c => `${c.name} ${c.number}`).join(', ') : '';
  }
  // 문서에서 '내는 곳·내는 방법' 줄을 찾아요(납부방법·계좌·가상계좌·제출처…)
  function whereLine(r) {
    const lines = String((current && current.local && current.local.text) || r.text || '').split(/\n/).map(x => x.trim()).filter(Boolean);
    return lines.filter(l => /납부\s*방법|납부\s*장소|내는\s*곳|납부처|가상계좌|입금\s*계좌|계좌|제출\s*(?:처|방법|장소)|접수처|신청\s*방법/.test(l)).slice(0, 3);
  }
  function localAnswer(q, r) {
    const n = norm(q);
    if (/이미눌|눌렀|클릭했|들어갔|설치했|깔았/.test(n)) return ANS_CLICKED;
    if (/보냈|송금|입금했|이체했|결제했|돈을줬/.test(n)) return ANS_SENT;
    if (/신고/.test(n) && scamish(r)) return '경찰(112)에 신고하세요. 문자는 한국인터넷진흥원(118)에도 신고할 수 있어요. 112는 문자로도 신고할 수 있어요.';
    if (/어디에내|어디서내|어떻게내|내는곳|낼곳|납부방법|어디에제출|어디에신청/.test(n)) {
      const ls = whereLine(r);
      const c = contactLine(r);
      if (ls.length) return '문서에 적힌 방법이에요.\n' + ls.join('\n') + (c ? `\n잘 모르겠으면 ${c}에 물어보세요.` : '');
      return '문서에 내는 곳이 따로 적혀 있지 않아요. 은행 앱이나, 주소가 go.kr로 끝나는 곳(위택스·홈택스 등)에서 낼 수 있는지 보세요.' + (c ? `\n잘 모르겠으면 ${c}에 물어보세요.` : '');
    }
    if (/안\s*(?:내|하)|못\s*내|늦|넘기|지나|안하면|못하면|안내면|못내면/.test(q) || /안내면|못내면|안하면/.test(n)) {
      const t = str(r.ifIgnore);
      if (!t) return null;
      const extra = payLike(r) && r.direction !== 'receive' ? '\n한 번에 내기 어려우면 나눠 내거나 미룰 수 있는지 물어보세요.' + (contactLine(r) ? ` (${contactLine(r)})` : '') : '';
      return t + extra;
    }
    if (/진짜|가짜|사기|믿/.test(n)) {
      if (r.scam.maybeReal) return '사기 신호가 있지만, 진짜 독촉장일 수도 있어요. 문서 속 번호 말고, 보낸 기관 누리집(홈페이지)에서 찾은 대표번호로 확인한 뒤 내세요.';
      return r.scam.level === 'low'
        ? '사기 신호는 찾지 못했어요. 그래도 문서 속 번호 말고, 보낸 기관 누리집(홈페이지)에서 찾은 대표번호로 확인하면 가장 안전해요.'
        : '사기 신호가 있어요. ' + r.scam.reasons.join(' ') + '\n링크를 누르지 말고 대표번호로 확인하세요.';
    }
    if (/나눠|분할|돈이없|형편/.test(n)) return '나눠 내기(분할납부)나 내는 날 미루기(징수유예)는 기관마다 조건이 달라요. 문서에 적힌 담당 부서에 "나눠 내도 되나요?"라고 물어보세요.' + (contactLine(r) ? `\n(${contactLine(r)})` : '');
    if (/^언제|언제예요|언제까지|며칠|몇일|날짜/.test(n)) {
      const d = r.deadline;
      if (d && str(d.text)) return `${isEvent(d) ? str(d.label) : '마감'}: ${dayText(d)} (${dueWordFor(d)})` + (str(d.note) ? `\n${str(d.note)}` : '');
      if (r.relativeDeadline && str(r.relativeDeadline.text)) return `기한: ${str(r.relativeDeadline.text)}\n받은 날을 위 칸에 넣으면 마지막 날을 세어 드려요.`;
      const ds = arr(r.dates).filter(x => x && str(x.text)).slice(0, 3);
      if (ds.length) return ds.map(x => `${str(x.label) || '날짜'}: ${dayText(x)}`).join('\n');
      return '문서에서 날짜를 찾지 못했어요. 보낸 곳에 물어보세요.';
    }
    if (/무슨내용|무슨말|뭐예요|뭔가요|무엇|뭐라는/.test(n) && str(r.summary)) return r.summary + (str(r.actions[0]) ? `\n할 일: ${str(r.actions[0])}` : '');
    if (/어디|누구|전화|문의/.test(n)) {
      const c = contactLine(r);
      return c ? '이 번호로 물어보세요.\n' + c.split(', ').join('\n') + '\n전화가 어려우면 문자·누리집(홈페이지)·가까운 주민센터를 이용하세요.' : (r.confidence === 'low' ? '문서에 연락처가 없어요. 보낸 곳에 직접 묻거나, 국민신문고(www.epeople.go.kr)에 글로 물어보세요.' : '문서에 연락처가 없어요. 정부민원안내콜센터 110에 물어볼 수 있어요. 누리집은 국민신문고(www.epeople.go.kr)예요.');
    }
    return null;
  }
  // 답을 찾지 못했을 때: 'AI를 켜세요'만 말하지 않고, 어디에 물어볼지와 지금 답할 수 있는 질문을 알려요
  function noAnswer(r) {
    const c = contactLine(r);
    return '이 질문은 잘 못 알아들었어요. 아래에서 비슷한 질문을 골라 주세요.\n' + (c ? `그래도 모르면 ${c}에 물어보세요.` : '그래도 모르면 보낸 곳에 직접 물어보세요.');
  }
  /* 9차: 사기 문서가 아닌데 사기 경고 문구(어느 답 함수가 주었든)가 답에 섞여 나오지 않게 해요.
   * 사용자가 진짜·사기·이미 눌렀어요처럼 직접 물은 경우만 그대로 둬요 */
  const SCAM_BOIL = /사기\s*신호가\s*있는\s*문서|이\s*문서의\s*말을\s*믿고\s*따르면\s*안|사기일\s*가능성이\s*높|사기\s*신호가\s*있어요|사기일\s*수도\s*있어요|지급\s*정지|링크를\s*누르지\s*말/;
  const ASKS_SCAM = /진짜|가짜|사기|믿|의심|수상|피싱|스미싱|눌렀|보냈|송금|이체했|입금했|신고|인증번호|해킹/;
  function cleanAnswer(text, q, r) {
    if (!text || scamish(r) || !SCAM_BOIL.test(text) || ASKS_SCAM.test(norm(q))) return text;
    return noAnswer(r);
  }
  /* 9차: AI·분석기 답보다 먼저 보는 휴대폰 안 답 두 가지
   *  - 낱말 뜻(「번호판 영치가 뭐예요?」): 결과의 낱말 풀이를 그대로
   *  - 전화 말고 다른 길(「누리집에서 낼 수 있어요?」「문자로 물어볼 수 있어요?」): 문자·누리집 버튼이 있는 번호, 문서 속 공식 주소, 없으면 국민신문고·주민센터 */
  function priorityAnswer(q, r) {
    const n = norm(q);
    if (/뭐예요|뭔가요|뭐에요|뭐야|뭡니까|뭐죠|뭐요|뜻|무슨말|무엇인가요|무엇입니까|의미/.test(n) && !/하면|되면|내면|않으면|없으면|어떻게/.test(n)) {
      const t = arr(r.terms).filter(x => x && str(x.word) && str(x.meaning)).sort((a, b) => str(b.word).length - str(a.word).length)
        .find(x => n.includes(norm(x.word)));
      if (t) return `「${str(t.word)}」은(는) ${str(t.meaning).replace(/[.\s]+$/, '')}(이)라는 뜻이에요.`;
    }
    if (/누리집|홈페이지|인터넷|온라인|사이트|문자로|문자보|카톡|채팅|글로물|수어|청각|전화말고|전화가어려|전화못/.test(n)) {
      const lines = [];
      for (const c of arr(r.contacts)) {
        if (!c || c.warn || c.doubt === true || (scamish(r) && c.fromDoc)) continue;
        if (smsOk(c)) lines.push(`문자: ${str(c.name)} ${c.number}`);
        const w = webOf(c); if (w) lines.push(`누리집: ${str(c.name)} ${w}`);
      }
      if (!scamish(r)) for (const u of arr(r.urls)) if (u && u.official === true && str(u.host) && !lines.some(l => l.includes(str(u.host)))) lines.push(`문서에 적힌 누리집: ${str(u.host)}`);
      const uniq = lines.filter((x, i, a) => a.indexOf(x) === i).slice(0, 4);
      if (uniq.length) return '전화 말고 이렇게 할 수 있어요.\n' + uniq.join('\n') + '\n위 「물어볼 곳」의 문자 보내기·누리집 열기 버튼을 누르면 바로 열려요.';
      return '이 문서의 번호로는 문자·누리집을 찾지 못했어요.\n국민신문고(www.epeople.go.kr)에 글로 묻거나, 가까운 주민센터에 가서 물어보세요.';
    }
    return null;
  }
  function askBox(r0) {
    const input = h('input', { type: 'text', id: 'ask-input', placeholder: '예) 이거 안 내면 어떻게 돼요?', maxlength: '200', 'data-fkey': 'ask-input' });
    const btn = h('button', { type: 'button', text: '물어보기', 'data-fkey': 'ask-btn' });
    // 답 칸은 카드 맨 위(질문 칸 위)에 있어요. 답이 나오면 화면을 그리로 옮기고, #live 로 읽어 줘요
    const out = h('div', { class: 'ask__a', id: 'ask-answer', tabindex: '-1', 'data-fkey': 'ask-answer' });
    const r = () => current.merged || merged();
    const show = (text, src, q, focusIt) => {
      hideToast();
      text = cleanAnswer(text, q, r());
      // 못 알아들었으면 답 칸 안에 빠른 질문을 바로 눌러 고를 수 있게 둬요
      const lost = text === noAnswer(r());
      const chips = lost ? h('div', { class: 'ask__quick ask__quick--in', role: 'group', 'aria-label': '이 중에서 골라 주세요' },
        quickFor(r()).map((x, i) => { const b = h('button', { type: 'button', text: x, 'data-fkey': 'qa' + i }); b.addEventListener('click', () => ask(x, true)); return b; })) : null;
      out.replaceChildren(q ? h('p', { class: 'ask__q' }, h('span', { class: 'ask__q-k', text: '물은 것' }), q) : '', h('p', { class: 'ask__text', text }), chips || '', src ? h('span', { class: 'ask__src', text: src }) : '');
      announce('답: ' + text);
      if (focusIt) out.focus({ preventScroll: true });
      out.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
    };
    function faqAnswer(q) {
      return arr(r().faq).find(x => norm(x.q) === norm(q)) || null;
    }
    const LOCAL_SRC = '이 휴대폰 안에서 찾은 답이에요.';
    let askSeq = 0;
    async function ask(q, quick) {
      q = (q || input.value).trim();
      if (!q) { input.focus(); return; }
      // 새 질문이면 앞 답부터 지워요(앞 질문의 AI 답이 늦게 와도 새 답을 덮지 않게 my 로 막아요)
      const my = ++askSeq;
      out.replaceChildren(); btn.disabled = false;
      const rr = r();
      const pri = priorityAnswer(q, rr);
      if (pri) { show(pri, LOCAL_SRC, q, quick); return; }
      // 휴대폰 안 답은 ai.js 의 분석기 답(localAsk: 이미 눌렀어요·감옥·집·낼 곳·근거·금액 내역…)이 먼저예요.
      // localAsk 는 분석 결과(엔진이 준 r)를 받아요. 모른다고 하면 화면의 답(localAnswer) → 빠른 질문 답(faq) 순서로 찾아요
      const L = current.local;
      let viaAI = '';
      try { viaAI = AI && typeof AI.localAsk === 'function' ? str(AI.localAsk(mask(q).text, L)) : ''; } catch (_) { viaAI = ''; }
      if (/AI를\s*켜|답을 몰라요/.test(viaAI)) viaAI = '';
      const f = faqAnswer(q);
      const mine = viaAI ? null : localAnswer(q, rr);
      const fallback = viaAI || mine || (f && str(f.a)) || '';
      // 이미 눌렀어요·돈을 보냈어요·감옥·어디에 내요처럼 급하거나 문서에서 바로 답할 수 있는 질문은 AI를 거치지 않아요
      if (fallback && /이미|벌써|눌렀|보냈|송금|입금했|이체했|알려\s*줬|감옥|교도소|구속|체포|잡혀|압류|빼앗|뺏|넘어가|어디에\s*내|어디서\s*내|못\s*내면|안\s*내면|신고/.test(q)) {
        show(fallback, f && fallback === str(f.a) && f.src === 'ai' ? 'AI가 미리 준비한 답이에요. 숫자는 원문과 맞춰 봤어요.' : LOCAL_SRC, q, quick); return;
      }
      if (quick && fallback) { show(fallback, LOCAL_SRC, q, true); return; }
      if (!useAI.checked || !AI) { show(fallback || noAnswer(rr), LOCAL_SRC, q, quick); return; }
      const wait = AI.waitLeft ? AI.waitLeft() : 0;
      if (wait > 0) { show(fallback || noAnswer(rr), LOCAL_SRC, q, quick); return; }
      btn.disabled = true; out.replaceChildren(h('span', { class: 'spinner', 'aria-hidden': 'true' }), ' 답을 찾고 있어요…');
      out.scrollIntoView({ block: 'nearest' });
      try {
        const m = masked || maskedFor(current.local.text);
        const mq = mask(q).text;   // 질문 속 이름·번호도 가린 뒤에 보내요
        const lvl = (rr.scam && rr.scam.level) || 'low';
        // 사기 의심·진위 질문이면 ai.js 가 AI를 부르지 않고 분석기 답(source 'local')을 줘요. 검사에 걸린 AI 답(rejected)도 같아요.
        const res = typeof AI.askDetailed === 'function'
          ? await AI.askDetailed(m.text, mq, { scamLevel: lvl, local: L })
          : { answer: str(await AI.ask(m.text, mq, { scamLevel: lvl })), source: 'ai' };
        if (my !== askSeq) return;
        const a = str(res && res.answer);
        const localA = /확실히 답할 수 없어요|AI를\s*켜|답을 몰라요/.test(a) ? (fallback || noAnswer(rr)) : (a || fallback || noAnswer(rr));
        if (!res || res.source !== 'ai') { show(localA, LOCAL_SRC, q, quick); return; }
        if (!a) throw new Error('empty');
        // 한 번 더: 안심 문구·위험 행동·원문에 없는 숫자가 있으면 AI 답으로 내세우지 않아요
        const risky = /확실히 답할 수 없어요/.test(a) || reassuring(a) || (typeof AI.unsafeClaim === 'function' && !!AI.unsafeClaim(a, { scamLevel: lvl }));
        if (risky || unsupported(L.text, a)) show(fallback || noAnswer(rr), LOCAL_SRC, q, quick);
        else show(a, 'AI 답이에요. 중요한 것은 보낸 기관에 확인하세요.', q, quick);
      } catch (e) {
        if (my === askSeq) show(fallback || noAnswer(rr), LOCAL_SRC, q, quick);
      } finally { if (my === askSeq) btn.disabled = false; }
    }
    btn.addEventListener('click', () => ask());
    input.addEventListener('keydown', e => { if (e.key === 'Enter') ask(); });
    const quick = quickFor(r0);
    return h('section', { class: 'card sec ask', 'aria-labelledby': 'h-ask' },
      h('h3', { id: 'h-ask' }, svg('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.2-2.5 3.9M12 17v.01', 20, '0 0 24 24', 2.2), h('span', { 'data-i18n': 'ask', text: '더 궁금한 것 물어보기' })),
      out,
      h('div', { class: 'ask__quick', role: 'group', 'aria-label': '빠른 질문' }, quick.map((q, i) => { const b = h('button', { type: 'button', text: q, 'data-fkey': 'q' + i }); b.addEventListener('click', () => ask(q, true)); return b; })),
      h('label', { for: 'ask-input', class: 'field-label', text: '직접 물어보기' }),
      h('div', { class: 'ask__row' }, input, btn),
      h('p', { class: 'ask__note', text: '이름·전화번호는 쓰지 마세요.' }));
  }

  /* ---------- 첫 화면 결과 미리보기 ----------
   * 입력칸 말고도 '무엇을 받는지' 첫 화면에서 보이게, 예시 하나(과태료)를 실제 분석기로 풀어 결과 카드의 축소판으로 그려요.
   * 카드 어디를 눌러도 그 예시가 열려요(안쪽 버튼 하나가 카드 전체를 덮어요). 좁은 화면은 '쉬운 말로 풀기' 아래,
   * 넓은 화면(1100px 이상)은 왼쪽 소개 아래에 둬요. */
  const peekBox = $('#peek'), peekHomeAnchor = peekBox ? peekBox.nextElementSibling : null;
  function placePeek() {
    if (!peekBox) return;
    const hero = $('#hero');
    if (wideMQ && wideMQ.matches && hero) { if (peekBox.parentNode !== hero) hero.append(peekBox); }
    else if (peekHomeAnchor && peekBox.nextElementSibling !== peekHomeAnchor) peekHomeAnchor.before(peekBox);
  }
  function buildPeek() {
    if (!peekBox) return;
    const s = allSamples.find(x => x.id === 'fine') || allSamples[0];
    if (!s || typeof s.text !== 'function') return;
    let r = null;
    try { r = E.analyze(s.text()); } catch (_) { r = null; }
    if (!r || !r.type || !str(r.summary)) return;
    const tkey = r.type.key || 'general';
    const d = r.deadline && r.deadline.text ? r.deadline : null;
    const tone = toneOf(d);
    const open = h('button', { type: 'button', class: 'peek__open' }, `「${s.title}」 예시 열어 보기`, svg(ICON.arrow, 18, '0 0 24 24', 2.4));
    open.addEventListener('click', () => { doc.value = s.text(); ocrOrigin = false; onInput(); selectTab(0); run(); });
    peekBox.replaceChildren(
      h('p', { class: 'peek__k', id: 'peek-k', text: '풀면 이렇게 나와요' }),
      h('div', { class: 'peek__card', 'data-type': tkey, role: 'group', 'aria-labelledby': 'peek-k' },
        h('div', { class: 'peek__band' },
          h('span', { class: 'peek__ico' }, svg(TYPE_ICON[tkey] || TYPE_ICON.doc, 18, '0 0 24 24', 2)),
          h('span', { class: 'peek__type', text: r.type.label })),
        h('p', { class: 'peek__sum', text: r.summary }),
        (d || r.amount) ? h('div', { class: 'peek__facts' },
          d ? h('span', { class: 'peek__fact' }, h('span', { class: 'peek__fk', text: isEvent(d) ? str(d.label) : '마감' }), h('b', { text: dayText(d) }),
            h('span', { class: 'due' + (tone === 'past' ? ' due--past' : tone === 'urgent' ? ' due--soon' : tone === 'soon' ? ' due--week' : ''), text: dueWordFor(d) })) : null,
          r.amount ? h('span', { class: 'peek__fact' }, h('span', { class: 'peek__fk', text: str(r.amount.label) || '금액' }), h('b', { text: r.amount.text })) : null) : null,
        open));
    peekBox.hidden = false;
    placePeek();
    if (wideMQ) { if (wideMQ.addEventListener) wideMQ.addEventListener('change', placePeek); else if (wideMQ.addListener) wideMQ.addListener(placePeek); }
  }
  try { buildPeek(); } catch (_) { if (peekBox) peekBox.hidden = true; }

  // 시험용: 화면 문구 함수(남은 날 말) — node 테스트나 콘솔에서 확인할 수 있어요
  window.PureoApp = { dueWord, dueTone, similar, reassuring, showOcrCheck: t => { selectTab(1); showOcrCheck(String(t || '')); }, ocrNumbers };

  briefOn = store.get('brief', false) === true;
  onInput();
  // 주소에 ?sample=fine 처럼 붙이면 그 예시를 바로 보여 줘요(시연용)
  const qs = new URLSearchParams(location.search);
  if (qs.get('ai') === '0') { useAI.checked = false; syncAIState(); }
  if (qs.get('ai') === '1' && !useAI.checked) askAIConsent(null);
  const pick = qs.get('sample');
  if (pick) {
    const s = window.PureoSamples.SAMPLES.find(x => x.id === pick);
    if (s) { sampleMode = true; ocrOrigin = false; doc.value = s.text(); onInput(); run(); }
  }
})();
