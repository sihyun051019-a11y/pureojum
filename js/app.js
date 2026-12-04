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
  // 머리에는 '글씨 크기' 버튼 하나만 두고, 누르면 4단 글씨·진하게 보기가 펼쳐져요. 고르면 다시 접혀요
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
    announce(`글씨 크기: ${FONT_NAME[+b.dataset.font]}. 이 휴대폰에 기억해 둘게요.`);
    openView(false, true);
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
    doc.value = ''; onInput();
    result.hidden = true; result.replaceChildren();
    document.body.classList.remove('has-result');
    folded.hidden = true; inputCard.classList.remove('is-folded'); inputBody.hidden = false;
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
    b.addEventListener('click', () => { doc.value = s.text(); onInput(); selectTab(0); run(); });
    return b;
  };
  (firstS.length ? firstS : allSamples).forEach(s => samplesBox.append(sampleBtn(s)));
  if (firstS.length && restS.length) {
    const more = h('button', { type: 'button', class: 'samples__more' }, `예시 ${restS.length}개 더 보기`);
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

  /* ---------- AI 사용 동의(처음 켤 때 한 번) ---------- */
  // 기본은 꺼짐. 켜려고 하면 무엇을 어디로 보내는지 먼저 보여 주고, '켜기'를 눌러야 켜져요
  function syncAIState() {
    const st = $('#ai-state');
    if (st) st.textContent = useAI.checked ? '(켜짐)' : '(꺼짐)';
  }
  function setAI(on) {
    useAI.checked = !!on && !!AI;
    store.set('ai', useAI.checked);
    syncAIState();
  }
  function askAIConsent(trigger, then) {
    if (!AI) { toast('지금은 AI를 쓸 수 없어요. 기본 풀이를 보여 드려요.'); return; }
    if (store.get('aiConsent', false)) { setAI(true); if (then) then(); return; }
    const dlg = $('#ai-dialog');
    if (!dlg || typeof dlg.showModal !== 'function') {
      // 대화상자를 못 쓰는 브라우저: 확인 창으로 대신 물어봐요
      if (window.confirm('AI를 켜면 이름·번호를 가린 안내문을 바깥 AI 서비스에 보내요. 켤까요?')) { store.set('aiConsent', true); setAI(true); if (then) then(); }
      else setAI(false);
      return;
    }
    dlg.returnValue = '';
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
      msg.textContent = `다 읽었어요(${text.length}자). 틀린 글자가 있으면 고친 뒤 다시 풀 수 있어요.`;
      img.alt = '올린 안내문 사진. 읽은 첫 줄: ' + text.split(/\n/).map(x => x.trim()).filter(Boolean)[0].slice(0, 40);
      doc.value = text; onInput(); selectTab(0);
      run();
    } catch (ex) {
      console.warn(ex);
      msg.textContent = '';
      err.textContent = '사진을 읽지 못했어요. 글로 붙여넣거나 다시 찍으세요.';
      announce(err.textContent);
    } finally {
      URL.revokeObjectURL(url);
      e.target.value = '';
    }
  });

  /* ---------- 실행 ---------- */
  go.addEventListener('click', () => {
    if (!canGo()) { selectTab(0); doc.focus(); announce('안내문 글을 먼저 넣으세요. 8자 넘게 넣으면 풀 수 있어요.'); return; }
    run();
  });
  doc.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && canGo()) run(); });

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
    masked = mask(cur.local.text);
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
      announce((m._locked ? (LOCK_WHY[m._locked] || LOCK_WHY.scam) + ' AI 문장은 쓰지 않고 기본 풀이를 보여 드려요.'
        : m._cached ? '시연용 예시 답이에요. 실제 AI가 지금 쓴 글이 아니에요.'
        : m._aiUsed === false ? 'AI 답이 믿기 어려워서 기본 풀이를 그대로 보여 드려요.' : 'AI가 쉽게 고쳐 썼어요.') + (n && !m._locked ? ` 믿기 어려운 문장 ${n}개는 빼고 기본 풀이로 채웠어요.` : ''));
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
  function merged() {
    const { local, ai } = current;
    const r = JSON.parse(JSON.stringify(local));
    r.scam = r.scam || { level: 'low', reasons: [] };
    r.scam.reasons = arr(r.scam.reasons);
    r.actions = arr(r.actions); r.terms = arr(r.terms); r.contacts = arr(r.contacts);
    r.plain = arr(local.plainSentences).filter(p => p && p.changed);
    // 빠른 질문 답: 엔진이 만든 로컬 답을 바탕에 깔고, AI 답이 있으면 그 질문만 바꿔요
    r.faq = arr(local.faq).filter(f => f && str(f.q) && str(f.a)).map(f => ({ q: str(f.q), a: str(f.a), src: 'local' }));
    r.translations = {}; r._dropped = 0; r._calm = 0; r._locked = ''; r._cached = false;
    if (!ai) return r;
    // 사기 의심 등으로 AI 문장을 쓰지 않은 이유(scam·maybe_real·injection·ai_raised), 시연용 예시 답인지
    r._locked = str(ai.locked);
    r._cached = ai.cached === true;
    r._demoNote = r._cached ? (str(ai.demoNote) || '실제 AI가 지금 쓴 글이 아니에요.') : '';
    const src = local.text;
    let dropped = 0, calm = 0;
    const ok = s => {
      s = str(s); if (!s) return false;
      if (unsupported(src, s)) { dropped++; return false; }
      // ai.js 의 뜻 검사(안심·진짜라는 단정·위험한 행동)를 한 번 더 걸어요
      if (reassuring(s, local.scam && local.scam.level || 'low')) { calm++; return false; }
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

    if (str(ai.summary) && local.scam.level !== 'high' && ok(ai.summary)) { if (wrongWay(ai.summary)) dropped++; else r.summary = str(ai.summary); }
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
    r._trFrom = str(ai.translationsFrom) || 'ai';
    // AI 말 중 실제로 화면에 쓴 것이 있는지(없으면 '고쳐 썼어요'라고 하지 않아요)
    r._aiUsed = r.summary !== local.summary || JSON.stringify(r.actions) !== JSON.stringify(arr(local.actions)) || aiPlain.length > 0
      || r.terms.length > arr(local.terms).length || r.faq.some(f => f.src === 'ai') || (Object.keys(r.translations).length > 0 && r._trFrom === 'ai');
    if (r._locked) r._aiUsed = false;
    return r;
  }

  /* ---------- 결과 틀 ---------- */
  // AI 상태(band)는 결론 카드 아래 한 줄로 내려, 첫 화면에 결론이 먼저 보이게 해요
  // '이렇게 풀었어요'(받은 글 → 풀어 쓴 말)는 이 서비스가 하는 일이라 번역보다 먼저 보여 줘요
  const SLOT_ORDER = ['alert', 'main', 'band', 'compare', 'langs', 'todo', 'ignore', 'contacts', 'actions', 'terms', 'plain', 'ask', 'foot'];
  // 사기 문자: 번역·AI 상태보다 '내가 할 일'과 '물어볼 곳'이 먼저예요
  const SLOT_ORDER_SCAM = ['alert', 'main', 'todo', 'ignore', 'contacts', 'actions', 'band', 'langs', 'compare', 'terms', 'plain', 'ask', 'foot'];
  // 넓은 화면(1100px 이상): 왼쪽에 결론·AI 상태·풀어 쓴 예·정리(달력 버튼), 오른쪽에 번호 칸 1·2·3(할 일·안 하면·물어볼 곳)을
  // 차례대로 두고 그 아래 번역·낱말 풀이·질문·맺음말을 둬요. 번호가 위에서 아래로 읽는 순서와 같고, 두 칸 길이가 비슷해요.
  // 사기 문자는 왼쪽에 경고·AI 상태·번역·정리, 오른쪽에 1·2·3. 칸을 실제로 두 묶음으로 옮겨서 화면 읽기·Tab 순서도 보이는 순서(왼쪽 다음 오른쪽)와 같아요
  const SIDE = new Set(['todo', 'ignore', 'contacts', 'langs', 'terms', 'plain', 'ask', 'foot']);
  const SIDE_SCAM = new Set(['todo', 'ignore', 'contacts', 'terms', 'plain', 'ask', 'foot']);
  const MAIN_SCAM_WIDE = ['alert', 'band', 'langs', 'compare', 'actions'];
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
  }
  if (wideMQ) {
    const onWide = () => { if (current && slots.main) { orderSlots(lastScamOnly); refreshDock(); } };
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
    result.append(h('div', { class: 'result__head' }, h('h2', { id: 'result-title', class: 'result__title', tabindex: '-1' }, fig, mark, '풀이 결과'), newBtn));
    const cols = h('div', { class: 'result__cols' }, h('div', { class: 'result__col result__col--main' }), h('div', { class: 'result__col result__col--side' }));
    result.append(cols);
    for (const k of SLOT_ORDER) slots[k] = h('div', { class: 'slot slot--' + k, 'data-slot': k });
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
      const shown = [doNot].concat(splitSent(P.extra), splitSent(P.advice)).filter(Boolean);
      const f = todoList.filter(a => !shown.some(x => similar(a, x, 0.6)));
      if (f.length) todoList = f;
    }
    let n = 0;
    const num = {};
    if (todoList.length) num.todo = ++n;
    if (str(r.ifIgnore)) num.ignore = ++n;
    if (arr(r.contacts).some(c => String(c.number || '').replace(/[^\d]/g, ''))) num.contacts = ++n;
    return { alert, scamOnly, firstInMain, todoList, num };
  }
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
    patch('alert', JSON.stringify([r.scam.level, r.scam.reasons, r.scam.advice, r.scam.maybeReal, r.scam.signals || null, !!r.scam.injection, L.scamOnly, r.summary]), () => scamAlert(r, L));
    patch('main', JSON.stringify([r.summary, r.actions[0], r.deadline, r.relativeDeadline, r.amount, r.type, r.sender, r.caution, r.warnings, r.scam.level, r.scam.maybeReal, r.direction, L.scamOnly, r._cached]), () => L.scamOnly ? null : mainCard(r, L));
    patch('band', JSON.stringify([st, r._dropped, r._calm, r._aiUsed, r._locked, r._cached, !!AI]), () => aiBand(st));
    patch('langs', JSON.stringify([r.translations, r.localTranslations || null, r.scam.level, r.scam.maybeReal, r._cached]), () => langBox(r));
    patch('compare', JSON.stringify([r.summary, r.actions, r.ifIgnore, r.plain, r.terms.length]), () => compareBox(r));
    patch('todo', JSON.stringify([L.todoList, L.num.todo, L.firstInMain]), () => todoBox(r, L));
    patch('ignore', JSON.stringify([r.ifIgnore, r.ifIgnoreDetail || '', r.basis, r.basisTitle || '', r.type.key, L.num.ignore]), () => ignoreBox(r, L));
    patch('contacts', JSON.stringify([r.contacts, r.contactChecks || [], L.num.contacts, r.scam.level]), () => contactsBox(r, L));
    patch('actions', JSON.stringify([!!(r.deadline && r.deadline.dday >= 0), r.actions[0] || '', r.deadline && r.deadline.text, r.relativeDeadline, r.scam.level, r.scam.advice, L.scamOnly]), () => actionBar(r, L));
    patch('terms', JSON.stringify(r.terms), () => termsBox(r));
    patch('plain', JSON.stringify(r.plain), () => plainBox(r));
    patch('ask', JSON.stringify([r.type.key, r.direction || '']), () => askBox(r));
    // 맺음말(법·세금을 따져 주지 못해요)은 어느 문서든 결과 맨 끝 한 곳에만 있어요
    patch('foot', 'x', () => footBox());
    if (st === 'cooldown' || st === 'rate' || st === 'fail') updateBandCount();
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
      extra ? h('p', { class: 'alert__advice', text: extra }) : null,
      advice ? h('p', { class: 'alert__advice', text: advice }) : null,
      reasons.length ? fold('scam-why', `왜 그렇게 봤나요? (${reasons.length}가지)`, h('ul', null, reasons.map(x => h('li', { text: x }))), false, 'alert__why') : null);
  }

  const LOCK_WHY = {
    scam: '사기 의심 문서라서',
    maybe_real: '진짜 독촉장인지 아직 확인이 안 돼서',
    injection: '문서 안에 AI를 속이려는 말이 있어서',
    ai_raised: 'AI가 사기일 수도 있다고 봐서'
  };
  function aiBand(st) {
    const hits = masked ? arr(masked.hits) : [];
    if (st === 'loading') {
      return h('div', { class: 'band band--loading' },
        h('div', { class: 'band__msg' }, h('span', { class: 'spinner band__ico', 'aria-hidden': 'true' }),
          h('span', null, h('b', { text: 'AI가 더 쉽게 고쳐 쓰는 중이에요. ' }), '지금 보이는 것은 기본 풀이예요.')));
    }
    if (st === 'done') {
      const m = current && current.merged ? current.merged : {};
      const n = m._dropped || 0, calm = m._calm || 0;
      const used = m._aiUsed !== false;
      // 뺀 문장 수는 쉬운 말로 한 번만: 빠진 자리는 기본 풀이로 채워요(AI를 켜도 정보가 줄지 않아요)
      const counts = n + calm ? ` 믿기 어려운 문장 ${n + calm}개는 빼고 기본 풀이로 채웠어요.` : '';
      if (m._locked) {
        // 사기 의심 문서: AI 문장을 쓰지 않은 이유를 쉬운 말로
        const why = LOCK_WHY[m._locked] || LOCK_WHY.scam;
        return h('div', { class: 'band band--locked' },
          h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(ICON.warn, 20, '0 0 24 24', 2.4)),
            h('span', null, h('b', { text: why + ' ' }), 'AI 문장은 쓰지 않고 기본 풀이를 보여 드려요.',
              hits.length ? ` 보내기 전에 가린 것: ${hits.join(', ')}.` : '')));
      }
      if (m._cached) {
        // 시연용 예시 답: 실제 AI가 쓴 글이 아니라는 것을 맨 앞에 크게 알려요
        return h('div', { class: 'band band--demo', role: 'note' },
          h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(ICON.info, 20, '0 0 24 24', 2.6)),
            // 결론 카드 맨 위에 '시연용 예시 답 · 실제 AI가 지금 쓴 글이 아니에요'가 이미 있어서, 여기서는 왜 그런지만 한 줄로 말해요
            h('span', null, h('b', { text: 'AI에 연결하지 못했어요. ' }), '미리 써 둔 답을 원문 숫자와 맞춰 보여 드려요.', counts)));
      }
      return h('div', { class: 'band band--done' },
        h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(used ? ICON.check : ICON.info, 20, '0 0 24 24', 2.6)),
          h('span', null, h('b', { text: used ? 'AI가 쉽게 고쳐 썼어요. ' : 'AI 답을 쓰지 않았어요. ' }),
            used ? '숫자는 원문과 맞춰 봤어요.' : '믿기 어려운 문장뿐이라 기본 풀이를 그대로 보여 드려요.',
            counts,
            hits.length ? ` 보내기 전에 가린 것: ${hits.join(', ')}.` : '')));
    }
    if (st === 'off') {
      const kids = [h('div', { class: 'band__msg' }, h('span', { class: 'band__ico' }, svg(ICON.info, 20)),
        h('span', null, h('b', { text: '기본 풀이예요. ' }), '이 휴대폰 안에서만 읽었어요.'))];
      if (AI) {
        const go2 = h('button', { type: 'button', class: 'band__btn band__btn--go', 'data-fkey': 'ai-on' }, 'AI로 더 쉽게 보기');
        go2.addEventListener('click', () => startAIFromResult(go2));
        kids.push(go2);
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
        h('span', null, h('b', { text: title }),
          '지금은 기본 풀이예요. 더 쉽게 고쳐 쓴 문장은 빠져 있어요. ',
          h('span', { class: 'band__count' }))),
      btn);
  }

  // 마감 라벨은 「○○ 마감」 한 틀로, 괄호 설명은 아래 보조 줄로 옮겨요
  // 엔진이 따로 준 설명(deadline.note)은 라벨 아래 보조 줄로 보여 줘요
  function splitLabel(label, note) {
    const t = str(label);
    const m = t.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    let main = m ? m[1].trim() : t, sub = str(note) || (m ? m[2].trim() : '');
    if (!main || main === '마감' || main === '날짜') main = '마감일';
    // '예약 날짜·가야 하는 날·유효기간 끝나는 날·상대가 정한 기한'처럼 이미 뜻이 분명한 라벨은 그대로 둬요
    else if (!/마감$|마감일$|날$|날짜$|기한$/.test(main)) main = main + ' 마감';
    return { main, sub };
  }
  // 병원 예약·예비군·출석요구서: 마감이 아니라 '가는 날'이에요
  // 6차: 실업급여 '돈 들어오는 날', 이미 영치한 '번호판을 떼어 간 날'도 마감이 아니라 그냥 있었던·있을 날이에요
  const EVENT_LABELS = new Set(['예약 날짜', '가야 하는 날', '출석하는 날', '모이는 날', '방문 오는 날', '받으러 갈 수 있는 날', '돈 빠져나가는 날', '보험 끝나는 날(만기일)', '돈 들어오는 날', '번호판을 떼어 간 날']);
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
  function payLike(r) {
    return r.direction === 'pay' || ['fine', 'tax', 'health_ins', 'pension', 'utility'].includes(r.type && r.type.key);
  }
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
        h('div', { class: 'fact__k', text: lab.main }),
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
      facts.append(h('div', { class: 'fact' + (rdShort ? ' fact--week' : '') },
        h('div', { class: 'fact__k', text: splitLabel(rd.label).main }),
        h('div', { class: 'fact__v', text: rd.text }),
        h('div', { class: 'fact__s', text: /날$/.test(from) ? `${from}을 적어 두고, 그날부터 세세요.` : '받은 날짜를 적어 두고, 그날부터 세세요.' })));
    }
    if (r.amount) {
      facts.append(h('div', { class: 'fact' },
        h('div', { class: 'fact__k', text: '금액' }),
        h('div', { class: 'fact__v', text: r.amount.text }),
        str(r.amount.label) ? h('div', { class: 'fact__s', text: str(r.amount.label) }) : null));
    }
    if (!r.deadline && !r.relativeDeadline && !r.amount && r.type.key !== 'smishing') {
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
    const warns = warningTexts(r);
    // 확인할 것은 모든 문서에서 같은 자리(결론·마감 칸 바로 아래), 같은 제목(「꼭 확인하세요」) 한 줄이에요.
    // 엔진의 확인 문구(caution)가 있으면 그 말을, 없으면 돈·기한이 걸린 문서에 맞는 기본 문구를 써요.
    // '풀어줌은 법·세금을 따져 주지 못해요'는 어느 문서든 결과 맨 끝 맺음말 한 곳에만 있어요
    const lowRisk = r.scam.level === 'low' || r.scam.maybeReal;
    const needVerify = lowRisk && (payLike(r) || r.direction === 'reply' || ['court', 'lease'].includes(r.type && r.type.key));
    const verifyBody = caution || (!needVerify ? '' : payLike(r) ? '금액과 보낸 기관이 맞는지 대표번호로 확인한 뒤 내세요.' : '날짜와 보낸 곳이 맞는지 보낸 기관에 확인한 뒤 정하세요.');
    const verify = verifyBody ? h('p', { class: 'verify' }, svg(ICON.info, 18),
      h('span', null, h('b', { class: 'verify__k', text: '꼭 확인하세요' }), verifyBody)) : null;
    return h('article', { class: 'card main' + (tone ? ' main--' + tone : ''), 'aria-labelledby': 'h-main' },
      h('h3', { class: 'sr-only', id: 'h-main', text: '한눈에 보기' }),
      band,
      r.sender ? h('div', { class: 'main__tags' }, h('span', { class: 'tag', text: '보낸 곳: ' + r.sender })) : null,
      // 시연용 예시 답이면 요약 바로 위에 '실제 AI가 쓴 글이 아니에요'를 붙여요(아래 띠보다 먼저 눈에 띄게)
      r._cached ? h('p', { class: 'main__demo' }, svg(ICON.info, 18), h('span', null, h('b', { text: '시연용 예시 답' }), ' · 실제 AI가 지금 쓴 글이 아니에요.')) : null,
      h('p', { class: 'main__sum', text: r.summary }),
      first ? h('div', { class: 'main__first' }, h('div', { class: 'main__first-k', text: '가장 먼저 할 일' }), h('div', { class: 'main__first-v', text: first })) : null,
      facts.childNodes.length ? facts : null,
      verify,
      warns.map(w => h('p', { class: 'main__note main__note--warn' }, svg(ICON.warn, 20, '0 0 24 24', 2.4), h('span', null, h('span', { class: 'sr-only', text: '주의: ' }), w))));
  }

  // 사기 신호가 있으면, AI가 없어도 외국인 주민이 읽을 수 있게 정해 둔 경고문을 먼저 보여 줘요
  // 사기 경고문은 엔진(PureoEngine.WARN_TEXT)과 같은 글을 써요(112·대표번호 안내가 화면마다 달라지지 않게)
  const W = (E && E.WARN_TEXT) || {};
  const SCAM_TR = { high: W.high || {}, mid: W.mid || {}, real: W.maybeReal || W.mid || {} };
  const LANGS = [['en', 'English', 'en-US'], ['vi', 'Tiếng Việt', 'vi-VN'], ['zh', '中文', 'zh-CN']];
  function langBox(r) {
    const lvl = r.scam.level;
    const warnSet = lvl === 'high' ? (r.scam.maybeReal ? SCAM_TR.real : SCAM_TR.high) : lvl === 'mid' ? (r.scam.maybeReal ? SCAM_TR.real : SCAM_TR.mid) : null;
    // 분석기 번역이 이미 경고문인지(사기 의심·진짜일 수도 있는 독촉장이면 경고문이에요)
    const L0 = (current && current.local) || r;
    // 분석기 번역이 비었거나 없으면 엔진의 localTranslations 로 다시 만들어요
    let localTr = r.localTranslations && typeof r.localTranslations === 'object' ? r.localTranslations : {};
    if (!['en', 'vi', 'zh'].some(k => str(localTr[k])) && E && typeof E.localTranslations === 'function') {
      try { localTr = E.localTranslations(L0) || {}; } catch (_) { localTr = {}; }
    }
    const locIsWarn = !!(L0.scam && (L0.scam.level !== 'low' || L0.scam.maybeReal)) || (L0.type && L0.type.key === 'smishing');
    const textOf = k => {
      const parts = [];
      const loc = str(localTr[k]);
      if (warnSet) {
        // 사기 신호가 있으면 경고문 하나만 보여 줘요(AI 번역은 쓰지 않아요). 분석기 경고문을 먼저 써요
        const wt = (locIsWarn && loc) || str(warnSet[k]) || loc;
        if (wt) parts.push({ warn: true, t: wt, src: '' });
        return parts;
      }
      if (r.translations[k] && r._trFrom !== 'local_warning') parts.push({ warn: false, t: r.translations[k], src: 'ai' });
      else if (loc) parts.push({ warn: !!locIsWarn, t: loc, src: 'local' });
      return parts;
    };
    const have = LANGS.filter(([k]) => textOf(k).length);
    if (!have.length) return null;
    if (!have.some(([k]) => k === pickedLang)) pickedLang = '';
    const out = h('div');
    const btns = [];
    const show = k => {
      pickedLang = pickedLang === k ? '' : k;
      btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === pickedLang)));
      if (!pickedLang) { out.replaceChildren(); return; }
      const [, , tag] = LANGS.find(x => x[0] === pickedLang);
      const parts = textOf(pickedLang);
      const say = h('button', { type: 'button', class: 'act langs__speak', 'data-fkey': 'say-' + pickedLang }, svg(ICON.speak), '이 말로 듣기');
      say.addEventListener('click', () => speakLang(parts.map(p => p.t).join(' '), tag));
      const src = parts.some(p => p.src === 'ai') ? (r._cached ? '미리 써 둔 예시 번역이에요.' : 'AI가 옮긴 글이에요. 숫자는 원문과 맞춰 봤어요.') : '정해 둔 문장으로 옮겼어요. 자세한 내용은 한국어 풀이를 보세요.';
      out.replaceChildren(h('div', { class: 'langs__text', lang: pickedLang },
        parts.map(p => h('p', { class: p.warn ? 'langs__warn' : null, style: 'margin:0 0 6px', text: p.t }))),
        h('p', { class: 'ask__src', text: src }),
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
    const nTerms = (() => { const all = arr(r.terms), m = all.filter(t => !isCommonTerm(t)); return m.length || all.length; })();
    // 사기 문자는 경고가 먼저라서, 풀어 쓴 정도를 따로 보여 주지 않아요
    if (r.type && r.type.key === 'smishing' && (r.scam.level === 'high' || r.scam.level === 'mid')) return null;
    if (!pair) return null;
    const mid = h('div', { class: 'compare__mid' });
    const pic = svg([ICON.untie], 64, '0 0 64 32', 2.6);
    pic.setAttribute('height', '32');
    mid.append(pic);
    return h('section', { class: 'card compare', 'aria-labelledby': 'h-cmp' },
      h('h3', { id: 'h-cmp', class: 'compare__k', style: 'margin:0', text: '이렇게 풀었어요' }),
      pair ? h('div', { class: 'compare__ex' },
        h('div', { class: 'compare__from' }, h('span', { class: 'compare__lab', text: '받은 안내문' }), str(pair.from)),
        mid,
        h('div', { class: 'compare__to' }, h('span', { class: 'compare__lab', text: '풀어 쓴 말' }), str(pair.to))) : null,
      nTerms > 0 ? h('p', { class: 'compare__stats' }, '어려운 낱말 ', h('b', { text: `${nTerms}개` }), '도 아래 「어려운 낱말 풀이」에서 쉬운 말로 풀었어요.') : null);
  }

  function todoBox(r, L) {
    const list = L.todoList;
    if (!list.length) return null;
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
      todo.append(h('li', null, h('label', { for: id }, cb, h('span', { text: a }))));
    });
    return h('section', { class: 'card sec', 'aria-labelledby': 'h-todo' },
      h('h3', { id: 'h-todo' }, h('span', { class: 'num', 'aria-hidden': 'true', text: String(L.num.todo) }), L.firstInMain ? '그다음 할 일' : '내가 할 일'), todo);
  }

  // 안 하면 생기는 일: 앞 두 문장만 보이고, 나머지 숫자·법 조문은 '자세히 보기'로 접어요
  function ignoreBox(r, L) {
    if (!str(r.ifIgnore)) return null;
    const ss = splitSent(r.ifIgnore);
    const head = ss.slice(0, 2).join(' ');
    // 엔진이 '자세한 설명'(ifIgnoreDetail)을 따로 주면 그것도 접힌 칸에 넣어요
    const rest = [ss.slice(2).join(' '), str(r.ifIgnoreDetail)].filter(Boolean).join(' ');
    const basis = str(r.basis);
    let more = null;
    if (rest || basis) {
      const title = basis ? '어디서 나온 말인지 자세히 보기' : '자세히 보기';
      // 근거 줄 이름은 엔진이 정한 것(법·경찰 안내·약관)을 써요. 없으면 '근거'
      const bt = str(r.basisTitle).replace(/[.\s]*(?:근거\s*)?자세히\s*보기\s*$/, '').trim() || '근거';
      more = fold('ignore-more', title, h('div', { class: 'more' },
        rest ? h('p', { text: rest }) : null,
        basis ? h('p', { class: 'basis' }, h('b', { class: 'basis__k', text: bt }), h('span', { text: '근거: ' + basis })) : null), false);
    }
    return h('section', { class: 'card sec', 'aria-labelledby': 'h-ign' },
      h('h3', { id: 'h-ign' }, h('span', { class: 'num', 'aria-hidden': 'true', text: String(L.num.ignore) }), r.type.key === 'smishing' ? (arr(r.urls).length ? '누르면 생기는 일' : '속으면 생기는 일') : '안 하면 생기는 일'),
      h('p', { class: 'ignore', text: head }),
      more);
  }

  // 물어볼 곳: 가장 알맞은 번호 하나는 큰 '전화하기' 버튼, 나머지는 접어 둬요
  function contactsBox(r, L) {
    // 사기 의심(중간 이상) 문자 속 번호는 '전화하기' 버튼으로 내세우지 않아요("문자 속 번호 말고"와 어긋나지 않게)
    const suspect = (r.scam.level === 'mid' || r.scam.level === 'high') && !r.scam.maybeReal;
    // 대표번호와 다른 번호가 있으면, 그 기관 대표번호를 큰 '전화하기' 버튼으로 올려요
    const offNums = arr(r.contactChecks).flatMap(x => str(x && x.official).split('·')).filter(Boolean);
    const rank = c => c.mismatch === true ? 2 : offNums.includes(str(c.number)) ? 0 : 1;
    const list0 = r.contacts.filter(c => String(c.number || '').replace(/[^\d]/g, ''))
      .map(c => suspect && c.fromDoc && !c.warn ? Object.assign({}, c, { warn: true }) : c)
      // 기관 대표번호와 다른 번호는 이름 뒤 괄호 대신 '대표번호와 다름' 표로 보여 주고, 큰 '전화하기' 버튼에서는 뒤로 미뤄요
      .map(c => c.mismatch === true ? Object.assign({}, c, { name: str(c.name).replace(/\s*\([^()]*대표번호와 달라요\)\s*$/, '') || '문서에 적힌 번호' }) : c)
      .sort((a, b) => rank(a) - rank(b));
    if (!list0.length) return null;
    const mis = c => c.mismatch === true ? h('span', { class: 'call__mis', text: '대표번호와 다름' }) : null;
    const callEl = (c, main) => {
      const num = String(c.number || '').replace(/[^\d]/g, '');
      const sub = c.warn ? '문자에 적힌 번호예요. 걸지 마세요' : c.fromDoc ? '문서에 적힌 번호' : '공식 대표번호';
      const showSub = c.warn || !/문서에 적힌/.test(c.name);
      if (c.warn) return h('div', { class: 'call call--warn' }, h('span', null, c.name, mis(c), h('small', { text: sub })), h('b', null, c.number));
      if (main) {
        return h('a', { class: 'call call--main', href: 'tel:' + num, 'data-fkey': 'call-main', 'data-dock': 'call', 'data-num': c.number, 'data-name': c.name },
          h('span', null, h('span', { class: 'call__go', text: '전화하기' }), c.name, mis(c), showSub ? h('small', { text: sub }) : null),
          h('b', null, svg('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2', 20, '0 0 24 24', 2.2), c.number));
      }
      return h('a', { class: 'call' + (c.mismatch === true ? ' call--mis' : ''), href: 'tel:' + num }, h('span', null, c.name, mis(c), showSub ? h('small', { text: sub }) : null), h('b', null, c.number));
    };
    const warn = list0.filter(c => c.warn);
    const okList = list0.filter(c => !c.warn);
    const box = h('div', { class: 'contacts' });
    if (okList[0]) box.append(callEl(okList[0], true));
    warn.forEach(c => box.append(callEl(c, false)));
    const rest = okList.slice(1);
    if (rest.length) {
      const f = fold('contacts-more', `다른 번호 ${rest.length}개 더 보기`, h('div', { class: 'contacts' }, rest.map(c => callEl(c, false))), false, 'contacts__more');
      box.append(f);
    }
    return h('section', { class: 'card sec', 'aria-labelledby': 'h-call' },
      h('h3', { id: 'h-call' }, h('span', { class: 'num', 'aria-hidden': 'true', text: String(L.num.contacts) }), '물어볼 곳'), box);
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

  // 이미 문장에서 풀어 쓴 흔한 공문서 말(귀하·경과·의거…)은 엔진이 minor 로 표시해요. 그 말은 뒤로 보내 '더 보기'로 접어 둬요.
  // 순서는 엔진이 정한 대로(돈·기한·권리가 걸린 important 낱말이 앞) 두어요
  const isCommonTerm = t => !!(t && t.minor === true);
  function termsBox(r) {
    if (!r.terms.length) return null;
    let main = r.terms.filter(t => !isCommonTerm(t)), common = r.terms.filter(isCommonTerm);
    if (!main.length) { main = common; common = []; }
    const row = t => h('div', { class: 'term' }, h('b', { text: t.word }), h('span', { text: t.meaning }));
    const body = h('div', null, h('div', { class: 'terms' }, main.map(row)),
      common.length ? fold('terms-common', `자주 나오는 공문서 말 ${common.length}개 더 보기`, h('div', { class: 'terms' }, common.map(row)), false, 'terms__common') : null);
    const el = fold('terms', `어려운 낱말 풀이 ${main.length}개`, body, false);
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
    let srcSeen = true;
    dockObs = new IntersectionObserver(([e]) => { srcSeen = e.isIntersecting; syncDock(); });
    dockObs.observe(src);
    dockSync = () => {
      // 첫 화면에서 결론 카드(사기 문자면 경고 카드)의 아래쪽이 버튼 자리에 걸쳐 있으면 아직 띄우지 않아요.
      // (마감 칸 아래 보조 줄 같은 글을 가리지 않게. 조금만 내려도 카드가 다 보이거나 지나가면 떠요)
      // 결론 카드 바로 아래 AI 상태 줄('AI로 더 쉽게 보기' 버튼·'AI가 쉽게 고쳐 썼어요')도 첫 화면에서 가리지 않아요
      const first = result.querySelector('.slot--main:not(:empty) + .slot--band > .band') || result.querySelector('.slot--main > .main') || result.querySelector('.slot--alert > .alert');
      let clear = true;
      if (first) {
        const rb = first.getBoundingClientRect().bottom;
        const dh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dock-h')) || 72;
        clear = rb <= innerHeight - dh - 8 || rb <= 0;
      }
      const show = !srcSeen && clear && document.body.classList.contains('has-result');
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
  document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('input[type="text"], textarea')) document.body.classList.add('typing'); });
  document.addEventListener('focusout', () => document.body.classList.remove('typing'));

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
    const hasDue = r0.deadline && r0.deadline.dday >= 0;

    if (hasDue) {
      const cal = h('button', { type: 'button', class: 'act act--primary', 'data-fkey': 'cal', 'data-dock': 'cal' }, svg(ICON.cal), calLabel(r0.deadline));
      cal.addEventListener('click', () => addToCalendar(r()));
      box.append(cal);
    }
    speakBtn = h('button', { type: 'button', class: 'act', 'data-fkey': 'speak', 'aria-pressed': 'false' });
    setSpeakBtn();
    speakBtn.addEventListener('click', () => speaking ? stopSpeak() : speak(r()));
    if (!('speechSynthesis' in window)) speakBtn.disabled = true;
    sub.append(speakBtn);

    const share = h('button', { type: 'button', class: 'act', 'data-fkey': 'share', 'data-dock': 'share' }, svg(ICON.share), '가족에게 물어보기');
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
    return h('section', { class: 'card wrapup', 'aria-labelledby': 'h-wrap' },
      h('h3', { id: 'h-wrap', class: 'wrapup__k', text: '정리하면, 이것만 하세요' }),
      h('p', { class: 'wrapup__line' }, w.main, w.sub ? h('span', { class: 'wrapup__sub', text: w.sub }) : null),
      box);
  }
  function calLabel(d) { return isEvent(d) ? `${str(d.label)}을 달력에 넣기`.replace('날짜을', '날짜를') : '마감일을 달력에 넣기'; }
  function addToCalendar(r) {
    const ev = isEvent(r.deadline);
    const title = `[${ev ? str(r.deadline.label) : '마감'}] ${r.type.label}${ev && str(r.deadline.time) ? ' ' + str(r.deadline.time) : ''}${r.amount ? ' ' + r.amount.text : ''}`;
    const when = `${ev ? str(r.deadline.label) : '마감'}: ${r.deadline.text}${str(r.deadline.time) ? ' ' + str(r.deadline.time) : ''}${str(r.deadline.note) ? ' (' + str(r.deadline.note) + ')' : ''}`;
    const details = r.summary + '\n' + when + '\n\n할 일:\n- ' + r.actions.join('\n- ') + '\n\n(풀어줌으로 정리함)';
    const isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document;
    if (isApple) {
      const blob = new Blob([E.makeICS(title, r.deadline.iso, details, { event: ev })], { type: 'text/calendar' });
      const a = h('a', { href: URL.createObjectURL(blob), download: ev ? 'pureojum-일정.ics' : 'pureojum-마감.ics' }); document.body.append(a); a.click(); a.remove();
      toast(ev ? '달력 파일을 열어 추가하세요. 그날 하루 전과 사흘 전에 알림이 가요.' : '달력 파일을 열어 추가하세요. 마감 하루 전과 사흘 전에 알림이 가요.');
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
  function speak(r) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const parts = [];
    if (r.scam.level === 'high') parts.push('주의하세요. 사기일 가능성이 높아요.');
    if (r.caution) parts.push(r.caution);
    warningTexts(r).forEach(w => parts.push(w));
    parts.push(r.summary);
    if (r.deadline) parts.push(`${isEvent(r.deadline) ? str(r.deadline.label) + (/짜$/.test(str(r.deadline.label)) ? '는' : '은') : '마감은'} ${String(r.deadline.text).replace(/\(.\)/, '')}${str(r.deadline.time) ? ' ' + str(r.deadline.time) : ''}이에요. ${dueWordFor(r.deadline).replace(/\((.+)\)/, '. $1')}.`);
    if (r.amount) parts.push(`금액은 ${r.amount.text}이에요.`);
    if (r.actions.length) { parts.push('할 일은 이래요.'); r.actions.forEach((a, i) => parts.push(`${i + 1}. ${a}`)); }
    const u = new SpeechSynthesisUtterance(parts.join(' ').replace(/D-(\d+)/g, '$1일 남음'));
    u.lang = 'ko-KR'; u.rate = rateOf(0.92);
    const ko = speechSynthesis.getVoices().find(v => /ko/i.test(v.lang));
    if (ko) u.voice = ko;
    // 빠르기를 바꿔 다시 읽을 때, 앞 문장의 '끝남' 신호가 새로 읽는 중을 끄지 않게 해요
    curUtter = u;
    u.onend = u.onerror = () => { if (curUtter !== u) return; if (speaking) { speaking = false; setSpeakBtn(); announce('소리로 읽기를 마쳤어요.'); } };
    speaking = true; setSpeakBtn();
    announce('소리로 읽고 있어요.');
    speechSynthesis.speak(u);
  }
  function stopSpeak() {
    curUtter = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (speaking) { speaking = false; setSpeakBtn(); }
  }

  /* ---------- 물어보기 ---------- */
  const QUICK = ['안 하면 어떻게 돼요?', '진짜 보낸 거 맞아요?', '어디에 물어보면 돼요?', '나눠서 낼 수 있어요?'];
  const norm = q => String(q || '').replace(/[\s?？.!]/g, '');
  function localAnswer(q, r) {
    if (/안\s*(?:내|하)|늦|넘기|지나/.test(q)) return r.ifIgnore + (r.basis ? `\n(근거: ${r.basis})` : '');
    if (/진짜|가짜|사기|믿/.test(q)) {
      if (r.scam.maybeReal) return '사기 신호가 있지만, 진짜 독촉장일 수도 있어요. 문서 속 번호 말고, 보낸 기관 누리집(홈페이지)에서 찾은 대표번호로 확인한 뒤 내세요.';
      return r.scam.level === 'low'
        ? '사기 신호는 찾지 못했어요. 그래도 문서 속 번호 말고, 보낸 기관 누리집(홈페이지)에서 찾은 대표번호로 확인하면 가장 안전해요.'
        : '사기 신호가 있어요. ' + r.scam.reasons.join(' ') + '\n링크를 누르지 말고 대표번호로 확인하세요.';
    }
    if (/나눠|분할|돈이\s*없|형편/.test(q)) return '나눠 내기(분할납부)나 내는 날 미루기(징수유예)는 기관마다 조건이 달라요. 문서에 적힌 담당 부서에 "나눠 내도 되나요?"라고 물어보세요.';
    if (/어디|누구|전화|문의/.test(q)) {
      const suspect = (r.scam.level === 'mid' || r.scam.level === 'high') && !r.scam.maybeReal;
      const ok = r.contacts.filter(c => !c.warn && !(suspect && c.fromDoc));
      return ok.length ? '아래 번호로 물어보세요.\n' + ok.map(c => `${c.name} ${c.number}`).join('\n') : '문서에 연락처가 없어요. 정부민원안내콜센터 110에 물어볼 수 있어요.';
    }
    return null;
  }
  function askBox(r0) {
    const input = h('input', { type: 'text', id: 'ask-input', placeholder: '예) 이거 안 내면 어떻게 돼요?', maxlength: '200', 'data-fkey': 'ask-input' });
    const btn = h('button', { type: 'button', text: '물어보기', 'data-fkey': 'ask-btn' });
    // 답은 #live 한 곳에서만 읽어 줘요(여러 곳이 동시에 읽지 않게)
    const out = h('div', { class: 'ask__a' });
    const r = () => current.merged || merged();
    const show = (text, src) => { out.replaceChildren(text, src ? h('span', { class: 'ask__src', text: src }) : ''); announce('답: ' + text); };
    function faqAnswer(q) {
      return arr(r().faq).find(x => norm(x.q) === norm(q)) || null;
    }
    async function ask(q, quick) {
      q = (q || input.value).trim();
      if (!q) { input.focus(); return; }
      const rr = r();
      const f = faqAnswer(q);
      if (f && str(f.a)) { show(f.a, f.src === 'ai' ? 'AI가 미리 준비한 답이에요. 숫자는 원문과 맞춰 봤어요.' : '이 휴대폰 안에서 찾은 답이에요.'); return; }
      // 휴대폰 안 답: 화면의 빠른 질문 답이 먼저, 없으면 ai.js 의 분석기 답(localAsk: 사기 단계·진위 질문을 같은 자물쇠로 봐요)
      const L = current.local;
      let viaAI = '';
      try { viaAI = AI && typeof AI.localAsk === 'function' ? str(AI.localAsk(mask(q).text, L)) : ''; } catch (_) { viaAI = ''; }
      const fallback = localAnswer(q, rr) || viaAI;
      const LOCAL_SRC = '이 휴대폰 안에서 찾은 답이에요.';
      if (quick && fallback) { show(fallback, LOCAL_SRC); return; }
      if (!useAI.checked || !AI) { show(fallback || '이 질문은 AI를 켜야 답할 수 있어요. 위 "AI로 더 쉽게 보기"를 누르거나, 보낸 기관에 물어보세요.', fallback ? LOCAL_SRC : ''); return; }
      const wait = AI.waitLeft ? AI.waitLeft() : 0;
      if (wait > 0) { show(fallback || `무료 AI가 ${Math.ceil(wait / 1000)}초 쉬는 중이에요. 잠시 뒤 다시 물어보세요.`, fallback ? LOCAL_SRC : ''); return; }
      btn.disabled = true; out.replaceChildren(h('span', { class: 'spinner', 'aria-hidden': 'true' }), ' 답을 찾고 있어요…');
      try {
        const m = masked || mask(current.local.text);
        const mq = mask(q).text;   // 질문 속 이름·번호도 가린 뒤에 보내요
        const lvl = (rr.scam && rr.scam.level) || 'low';
        // 사기 의심·진위 질문이면 ai.js 가 AI를 부르지 않고 분석기 답(source 'local')을 줘요. 검사에 걸린 AI 답(rejected)도 같아요.
        const res = typeof AI.askDetailed === 'function'
          ? await AI.askDetailed(m.text, mq, { scamLevel: lvl, local: L })
          : { answer: str(await AI.ask(m.text, mq, { scamLevel: lvl })), source: 'ai' };
        const a = str(res && res.answer);
        // ai.js 의 '확실히 답할 수 없어요'(분석기 답이 없을 때의 말)보다 화면이 찾은 휴대폰 안 답을 먼저 보여 줘요
        const localA = /확실히 답할 수 없어요/.test(a) ? (fallback || a) : (a || fallback);
        if (!res || res.source !== 'ai') { show(localA || '이 질문에는 확실히 답할 수 없어요. 보낸 곳 대표번호로 직접 확인하세요.', LOCAL_SRC); return; }
        if (!a) throw new Error('empty');
        // 한 번 더: 안심 문구·위험 행동·원문에 없는 숫자가 있으면 AI 답으로 내세우지 않아요
        const risky = /확실히 답할 수 없어요/.test(a) || reassuring(a) || (typeof AI.unsafeClaim === 'function' && !!AI.unsafeClaim(a, { scamLevel: lvl }));
        if (risky || unsupported(L.text, a)) show(fallback || '이 질문에는 확실히 답할 수 없어요. 보낸 곳 대표번호로 직접 확인하세요.', fallback ? LOCAL_SRC : '');
        else show(a, 'AI 답이에요. 중요한 것은 보낸 기관에 확인하세요.');
      } catch (e) {
        show(fallback || '지금은 AI에 연결하지 못했어요. 잠시 뒤 다시 물어보세요.', fallback ? LOCAL_SRC : '');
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
      h('p', { class: 'ask__note', text: '이름·전화번호는 쓰지 마세요. 번호는 가린 뒤에 AI에 보내지만, 이름은 못 가릴 수 있어요.' }));
    const el = fold('ask', '더 궁금한 것 물어보기', body, false);
    el.classList.add('card');
    return el;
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
    open.addEventListener('click', () => { doc.value = s.text(); onInput(); selectTab(0); run(); });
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
          r.amount ? h('span', { class: 'peek__fact' }, h('span', { class: 'peek__fk', text: '금액' }), h('b', { text: r.amount.text })) : null) : null,
        open));
    peekBox.hidden = false;
    placePeek();
    if (wideMQ) { if (wideMQ.addEventListener) wideMQ.addEventListener('change', placePeek); else if (wideMQ.addListener) wideMQ.addListener(placePeek); }
  }
  try { buildPeek(); } catch (_) { if (peekBox) peekBox.hidden = true; }

  // 시험용: 화면 문구 함수(남은 날 말) — node 테스트나 콘솔에서 확인할 수 있어요
  window.PureoApp = { dueWord, dueTone, similar, reassuring };

  onInput();
  // 주소에 ?sample=fine 처럼 붙이면 그 예시를 바로 보여 줘요(시연용)
  const qs = new URLSearchParams(location.search);
  if (qs.get('ai') === '0') { useAI.checked = false; syncAIState(); }
  if (qs.get('ai') === '1' && !useAI.checked) askAIConsent(null);
  const pick = qs.get('sample');
  if (pick) {
    const s = window.PureoSamples.SAMPLES.find(x => x.id === pick);
    if (s) { sampleMode = true; doc.value = s.text(); onInput(); run(); }
  }
})();
