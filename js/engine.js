/* 풀어줌 로컬 분석기
 * 인터넷 연결이나 외부 AI 없이 브라우저 안에서 바로 돌아가는 1차 분석기.
 * 날짜·금액·전화번호·링크를 뽑고, 문서 종류와 방향(돈 내기/받기/답하기/알림/경고)을 가리고,
 * 사기 신호를 점수로 매기고, 공문서 말투를 쉬운 말투로 바꿔요. 외부 AI 결과가 오면 그 위에 덧입혀요.
 * 법령 수치는 2026년 12월 기준이에요. 법이 바뀌면 TYPES·REFINE 의 문장을 고쳐야 해요. */
(function (root) {
  const G = (typeof module !== 'undefined' && module.exports)
    ? require('./glossary.js')
    : root.PureoGlossary;

  const DAY = 24 * 60 * 60 * 1000;
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  const LAW_AS_OF = '2026년 12월 기준';

  /* ---------- 문서 종류 ----------
   * core: 이 낱말 하나만 있어도 그 종류일 가능성이 큰 핵심어(3점)
   * keys: 보조 낱말(4자 이상 2점, 짧으면 1점) */
  const TYPES = {
    smishing: {
      label: '수상한 문자', direction: 'warn', core: [], keys: [],
      ifIgnore: '링크를 누르거나 앱을 깔면 휴대폰을 남에게 뺏길 수 있어요. 그러면 내 돈이 빠져나가거나, 모르는 결제가 될 수 있어요. 누르지 않으면 안전해요.',
      basis: '경찰청·한국인터넷진흥원 스미싱 예방 수칙',
      contacts: [['경찰(사기 신고·지급정지 요청)', '112'], ['불법스팸·스미싱 신고(한국인터넷진흥원)', '118'], ['금융감독원(돈이 빠져나갔을 때)', '1332'], ['경찰민원콜센터(사이버범죄 신고 안내)', '182']],
      defaultActions: ['링크를 누르지 말고, 답장도 하지 마세요.', '궁금하면 그 회사·기관 대표번호로 직접 전화해 확인하세요.', '이미 링크를 눌렀다면 118에 전화해 도움을 받으세요.', '이미 돈을 보냈다면 바로 112와 금융회사에 지급정지를 요청하세요.']
    },
    notice: {
      label: '알림 문자', direction: 'info',
      core: ['배송완료', '배송 완료', '배달완료', '배달 완료', '출금', '입금', '잔액'],
      keys: ['배송', '도착', '결제 승인', '승인', '이용금액', '누적', '인증번호', '본인확인', '운송장'],
      ifIgnore: '따로 할 일은 없어요. 내가 한 일이 아니라면 그 회사에 바로 확인하세요.',
      basis: '',
      contacts: [],
      defaultActions: ['사기 신호는 찾지 못했어요. 내가 한 주문·거래가 맞는지만 확인하세요.', '모르는 거래면 문자 속 번호 말고, 카드사·은행·택배사 앱이나 대표번호로 확인하세요.']
    },
    fine: {
      label: '과태료 통지서', direction: 'pay',
      core: ['과태료', '범칙금'],
      keys: ['위반', '사전통지', '의견진술', '의견제출', '주정차', '속도', '단속', '무인', '신호', '버스전용', '감경', '자진납부', '질서위반행위', '통고처분', '즉결심판'],
      ifIgnore: '마감일까지 안 내면 3%가 더 붙어요. 그 뒤로는 한 달마다 1.2%씩, 최대 60개월 동안 더 붙어요. 오래 밀리면 차나 통장이 압류될 수 있어요.',
      basis: '질서위반행위규제법 제24조(가산금)',
      contacts: [['정부민원안내콜센터', '110']],
      defaultActions: ['위반한 날짜와 장소가 맞는지 먼저 확인하세요.', '맞으면 마감일 안에 내세요.', '억울하면 보낸 기관에 이유를 적어 내세요.']
    },
    tax: {
      label: '세금 고지서', direction: 'pay',
      core: ['자동차세', '재산세', '주민세', '종합소득세', '지방소득세', '부가가치세', '취득세', '지방세', '국세'],
      keys: ['세액', '위택스', '홈택스', '세무서', '과세', '납세자', '세목', '가산세', '국세청', '연납'],
      ifIgnore: '마감일이 지나면 늦은 날만큼 세금이 더 붙어요. 계속 밀리면 독촉장이 오고, 재산이 압류될 수 있어요.',
      basis: '국세기본법·지방세기본법 납부지연가산세 규정',
      contacts: [['정부민원안내콜센터(지방세 문의 안내)', '110'], ['국세상담센터', '126']],
      defaultActions: ['세금 종류와 금액이 맞는지 확인하세요.', '마감일 전에 위택스·홈택스·은행 앱이나 가상계좌로 내세요.', '금액이 이상하면 고지서에 적힌 담당 부서에 물어보세요.']
    },
    health_ins: {
      label: '건강보험료 안내', direction: 'pay',
      core: ['건강보험료', '국민건강보험', '장기요양보험료'],
      keys: ['장기요양', '피부양자', '지역가입자', '직장가입자', '보험료', '건강보험공단', '자격', '정산'],
      ifIgnore: '늦게 내면 연체금이 붙어요. 오래 밀리면 병원비 혜택(보험급여)이 막히거나 재산이 압류될 수 있어요. 형편이 어려우면 나눠 내기(분할납부)를 신청할 수 있어요.',
      basis: '국민건강보험법 제80조(연체금), 제53조(급여 제한)',
      contacts: [['국민건강보험공단', '1577-1000']],
      defaultActions: ['보험료 금액과 내는 달을 확인하세요.', '마감일 전에 내거나 자동이체를 신청하세요.', '갑자기 많이 나왔으면 공단에 이유를 물어보세요. 소득·재산이 바뀌어서일 수 있어요.']
    },
    pension: {
      label: '국민연금 보험료 안내', direction: 'pay',
      core: ['국민연금', '연금보험료'],
      keys: ['국민연금공단', '납부예외', '가입기간', '노령연금', '보험료'],
      ifIgnore: '늦게 내면 연체금이 붙어요. 오래 밀리면 재산이 압류될 수 있어요. 안 낸 기간은 나중에 연금을 받을 때 가입 기간에서 빠질 수 있어요.',
      basis: '국민연금법 제95조(연금보험료 등의 독촉 및 체납처분)와 연체금 규정',
      contacts: [['국민연금공단', '1355']],
      defaultActions: ['보험료 금액과 밀린 달을 확인하세요.', '마감일 전에 내거나 자동이체를 신청하세요.', '형편이 어려우면 1355에 납부예외나 나눠 내기를 물어보세요.']
    },
    checkup: {
      label: '건강검진 안내', direction: 'reply',
      core: ['건강검진', '암검진'],
      keys: ['검진', '수검', '검진기관', '문진표', '일반건강검진'],
      ifIgnore: '검진 기간(보통 그해 12월 31일까지)이 지나면 그해 무료 검진 기회가 사라져요.',
      basis: '국민건강보험법 제52조(건강검진)',
      contacts: [['국민건강보험공단', '1577-1000']],
      defaultActions: ['내가 받을 검진 항목(일반·암검진)을 확인하세요.', '가까운 검진기관에 전화로 예약하세요.', '금식 시간은 검진기관 안내를 따르세요.']
    },
    lease: {
      label: '집 계약 안내', direction: 'reply',
      core: ['임대차', '임대인', '임차인', '집주인', '세입자'],
      keys: ['보증금', '계약갱신', '묵시적', '월세', '전세', '만료', '갱신요구', '차임', '중개', '명도', '갱신'],
      ifIgnore: '세입자는 계약이 끝나기 2개월 전까지 집주인에게 알려야 해요. 집주인과 세입자 모두 아무 말이 없으면 같은 조건으로 2년이 저절로 이어져요(묵시적 갱신). 그 뒤에는 세입자가 언제든 끝내겠다고 알릴 수 있고, 3개월 뒤에 끝나요.',
      basis: '주택임대차보호법 제6조(계약의 갱신), 제6조의2, 제6조의3(계약갱신 요구), 제7조(증액 5% 상한)',
      contacts: [['대한법률구조공단(무료 법률상담)', '132']],
      defaultActions: ['계약 끝나는 날짜를 확인하세요.', '계약을 이어 갈지 정해서 집주인에게 문자로 알리세요. 기록이 남아요.', '보증금·월세를 올려 달라고 하면 5%를 넘는지 확인하세요.']
    },
    court: {
      label: '법원 서류', direction: 'reply',
      core: ['지급명령', '소장', '법원', '가압류', '가처분'],
      keys: ['송달', '채권자', '채무자', '이의신청', '답변서', '사건번호', '독촉절차', '전자소송', '변론기일', '판결', '원고', '피고'],
      ifIgnore: '법원 서류는 종류마다 기한이 달라요. 기한을 놓치면 되돌리기 어려우니 서류에 적힌 기한을 꼭 확인하세요.',
      basis: '',
      contacts: [['대한법률구조공단(무료 법률상담)', '132']],
      defaultActions: ['서류를 받은 날짜를 적어 두세요. 기한은 그날부터 세요.', '내용이 맞는지, 모르는 빚인지 확인하세요.', '헷갈리면 대한법률구조공단(132)에 무료로 물어보세요.']
    },
    utility: {
      label: '공과금 청구서', direction: 'pay',
      core: ['관리비', '전기요금', '가스요금', '수도요금', '통신요금', '일반관리비', '장기수선충당금'],
      keys: ['수선유지비', '전기료', '수도료', '관리사무소', '입주자대표회의', '한국전력', '도시가스', '사용량', '검침', '요금', '부과액', '난방비'],
      ifIgnore: '늦게 내면 연체료가 붙어요. 오래 밀리면 전기·가스 공급이 제한될 수 있어요.',
      basis: '각 공급사 기본공급약관',
      contacts: [],
      defaultActions: ['이번 달 금액이 평소와 비슷한지 보세요.', '마감일 전에 내거나 자동이체를 신청하세요.', '갑자기 많이 나왔으면 고지서에 적힌 곳에 물어보세요. 누수나 검침 실수일 수 있어요.']
    },
    admin: {
      label: '주민센터·행정 안내', direction: 'reply',
      core: ['주민등록', '사실조사', '전입신고', '주민센터', '행정복지센터', '지원금', '바우처'],
      keys: ['전입', '정부24', '신청기간', '구비서류', '민원', '지원 대상', '지원대상'],
      ifIgnore: '기간을 넘기면 신청이 안 되거나, 신고를 안 해서 과태료가 나올 수 있어요.',
      basis: '',
      contacts: [['정부민원안내콜센터', '110']],
      defaultActions: ['나에게 해당하는 내용인지 확인하세요.', '필요한 서류와 기간을 확인하세요.', '정부24 앱이나 가까운 주민센터에서 신청하세요.']
    },
    school: {
      label: '학교·어린이집 안내문', direction: 'reply',
      core: ['가정통신문', '학부모', '어린이집', '유치원'],
      keys: ['학생', '회신', '담임', '방과후', '수업', '등교', '하교', '체험학습'],
      ifIgnore: '회신 기한을 넘기면 신청이 안 되거나 아이가 활동에 빠질 수 있어요.',
      basis: '',
      contacts: [],
      defaultActions: ['답장(회신)이 필요한지 확인하세요.', '내야 할 돈이나 챙길 준비물이 있는지 보세요.', '기한 안에 회신서를 보내세요.']
    },
    medical: {
      label: '약·병원 안내', direction: 'info',
      core: ['복약', '처방전', '복용'],
      keys: ['처방', '식후', '식전', '캡슐', '투약', '약국', '진료', '내원', '용법', '용량', '부작용', '정제'],
      ifIgnore: '약을 정해진 대로 먹지 않으면 효과가 떨어지거나 부작용이 생길 수 있어요.',
      basis: '',
      contacts: [],
      defaultActions: ['언제, 몇 알, 몇 번 먹는지 확인하세요.', '같이 먹으면 안 되는 약이나 음식이 있는지 약사에게 물어보세요.', '이상한 증상이 생기면 약을 멈추고 병원이나 약국에 물어보세요.']
    },
    general: {
      label: '안내문', direction: 'info', core: [], keys: [],
      ifIgnore: '문서에 적힌 기한을 넘기면 불이익이 있을 수 있어요. 기한이 있는지 꼭 확인하세요.',
      basis: '',
      contacts: [['정부민원안내콜센터', '110']],
      defaultActions: ['누가 보냈는지 확인하세요.', '내가 할 일과 기한이 있는지 찾아보세요.', '모르겠으면 보낸 곳 대표번호로 물어보세요.']
    }
  };

  /* ---------- 공식 도메인 / 단축 주소 / 브랜드 ---------- */
  const OFFICIAL_DOMAINS = ['go.kr', 'gov.kr', 'nhis.or.kr', 'nps.or.kr', 'wetax.go.kr', 'hometax.go.kr', 'efine.go.kr', 'scourt.go.kr', 'ecfs.scourt.go.kr', 'epost.go.kr', 'kepco.co.kr', 'klac.or.kr', 'fss.or.kr', 'kisa.or.kr', 'police.go.kr', 'ac.kr', 'hs.kr', 'es.kr', 'ms.kr', 'sc.kr', 'kr.or.kr'];
  // 은행·통신·택배·포털의 실제 주소(공공기관은 아니지만 정상 주소)
  const BRAND_DOMAINS = ['kbstar.com', 'kbcard.com', 'shinhan.com', 'shinhancard.com', 'wooribank.com', 'kebhana.com', 'hanabank.com', 'nonghyup.com', 'ibk.co.kr', 'kakaobank.com', 'kakao.com', 'naver.com', 'coupang.com', 'cjlogistics.com', 'lotteglogis.com', 'hanjin.com', 'kt.com', 'sktelecom.com', 'tworld.co.kr', 'lguplus.com', 'toss.im', 'samsungcard.com', 'hyundaicard.com'];
  const SHORTENERS = ['bit.ly', 'han.gl', 'me2.do', 'url.kr', 'buly.kr', 'vo.la', 't.ly', 'tinyurl.com', 'is.gd', 'c11.kr', 'abit.ly', 'goo.gl', 'naver.me', 'zrr.kr', 'cutt.ly', 'shorturl.at', 'rb.gy', 'ow.ly'];
  // 가짜 주소가 흉내 내는 이름(주소 안의 낱말)
  const BRAND_TOKENS = ['kt', 'skt', 'lg', 'uplus', 'lguplus', 'cj', 'kb', 'kbstar', 'nh', 'nonghyup', 'ibk', 'shinhan', 'woori', 'wooribank', 'hana', 'kebhana', 'kakao', 'kakaobank', 'naver', 'coupang', 'hometax', 'wetax', 'nhis', 'nps', 'gov', 'police', 'scourt', 'court', 'epost', 'kepco', 'toss', 'samsung', 'hyundai', 'lotte', 'hanjin', 'fss', 'spo', 'efine', 'minwon', 'post', 'tax', 'bank', 'card'];
  const BRAND_WORDS = ['국민건강보험', '건강보험공단', '국민연금', '경찰', '검찰', '지검', '법원', '국세청', '정부', '우체국', '택배', 'CJ대한통운', '한진', '롯데택배', '카드', '은행', '국민은행', 'KB', '통신사', 'KT', 'SKT', 'LG U+', '쿠팡', '네이버', '카카오'];
  // 개인 휴대폰으로 연락하라고 하면 이상한 곳(공공·금융). 택배 기사는 휴대폰을 쓰므로 뺐어요.
  const INST_WORDS = ['국민건강보험', '건강보험공단', '국민연금', '경찰', '검찰', '지검', '법원', '국세청', '정부', '금융감독원', '금감원', '은행', '카드사', '구청', '시청'];
  // 대표번호(문서에 없어도 안내해도 되는 번호)
  const KNOWN_NUMBERS = new Set(['110', '112', '118', '119', '120', '123', '126', '132', '182', '1332', '1355', '1577-1000']);

  /* ---------- 도구 ---------- */
  function normalize(t) {
    return String(t || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[  -​　]/g, ' ')
      .replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  function hasBatchim(word) {
    const s = String(word).trim().replace(/[)\]」』"'\s]+$/, '');
    const ch = s.slice(-1);
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
    if (/[0-9]/.test(ch)) return '013678'.includes(ch); // 영,일,삼,육,칠,팔
    if (ch === '%') return false; // 퍼센트
    return false;
  }
  const josa = (w, a, b) => w + (hasBatchim(w) ? a : b);
  function josaRo(w) {
    const ch = String(w).trim().slice(-1); const code = ch.charCodeAt(0);
    const jong = (code >= 0xac00 && code <= 0xd7a3) ? (code - 0xac00) % 28 : (hasBatchim(w) ? 1 : 0);
    return w + (jong === 0 || jong === 8 ? '로' : '으로');
  }
  function dateOnly(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { const x = dateOnly(d); x.setDate(x.getDate() + n); return x; }
  function addMonths(d, n) {
    const x = dateOnly(d); const day = x.getDate();
    x.setDate(1); x.setMonth(x.getMonth() + n);
    const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
    x.setDate(Math.min(day, last));
    return x;
  }
  function fmtDate(d) { return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일(${WEEK[d.getDay()]})`; }
  function fmtShort(d) { return `${d.getMonth() + 1}월 ${d.getDate()}일(${WEEK[d.getDay()]})`; }
  function wonText(n) {
    if (n >= 100000000) {
      const eok = Math.floor(n / 100000000), man = Math.floor((n % 100000000) / 10000);
      return `${eok}억${man ? ' ' + man.toLocaleString('ko-KR') + '만' : ''} 원`;
    }
    if (n >= 10000 && n % 10000 === 0) return `${(n / 10000).toLocaleString('ko-KR')}만 원`;
    return `${n.toLocaleString('ko-KR')}원`;
  }
  function around(text, idx, len, before = 24, after = 14) {
    return text.slice(Math.max(0, idx - before), Math.min(text.length, idx + len + after));
  }
  const daysBetween = (a, b) => Math.round((dateOnly(a) - dateOnly(b)) / DAY);

  /* ---------- 날짜 ---------- */
  function extractDates(text, today) {
    const t0 = dateOnly(today);
    const out = [];
    const seen = new Set();
    const taken = [];
    const push = (y, m, d, idx, len) => {
      if (m < 1 || m > 12 || d < 1 || d > 31) return false;
      const date = new Date(y, m - 1, d);
      if (date.getMonth() !== m - 1) return false;
      const key = date.getTime() + ':' + idx;
      if (seen.has(key)) return false;
      seen.add(key);
      out.push({ date, idx, len, raw: text.substr(idx, len) });
      taken.push([idx, idx + len]);
      return true;
    };
    const inTaken = i => taken.some(([a, b]) => i >= a && i < b);
    const guessYear = (mo, d) => {
      let y = t0.getFullYear();
      const cand = new Date(y, mo - 1, d);
      if (cand - t0 < -180 * DAY) y += 1; // 반년 넘게 지났으면 내년으로 봄
      return y;
    };
    let m;
    const full = /(20\d{2}|\d{2})\s*(?:[.\-/]|년)\s*(\d{1,2})\s*(?:[.\-/]|월)\s*(\d{1,2})\s*(?:일|\.)?/g;
    while ((m = full.exec(text))) {
      let y = +m[1]; if (y < 100) y += 2000;
      if (/\d/.test(text[m.index - 1] || '')) continue;
      if (m[1].length === 2 && /[\d,]/.test(text[m.index - 1] || '')) continue;
      push(y, +m[2], +m[3], m.index, m[0].length);
    }
    const md = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/g;
    while ((m = md.exec(text))) {
      if (inTaken(m.index)) continue;
      push(guessYear(+m[1], +m[2]), +m[1], +m[2], m.index, m[0].length);
    }
    // 12.25. 처럼 해 없이 쓴 날짜(뒤에 마침표가 있어야 해요)
    const dot = /(?<![\d.,])(\d{1,2})\.\s?(\d{1,2})\.(?!\d)/g;
    while ((m = dot.exec(text))) {
      if (inTaken(m.index)) continue;
      push(guessYear(+m[1], +m[2]), +m[1], +m[2], m.index, m[0].length);
    }
    out.sort((a, b) => a.idx - b.idx);
    for (const d of out) {
      const after = text.slice(d.idx + d.len, d.idx + d.len + 14);
      const before = text.slice(Math.max(0, d.idx - 26), d.idx);
      const rangeEnd = /^\s*(?:\([^)]{1,3}\))?\s*[~∼\-–]\s*$/.test(text.slice(d.idx + d.len, d.idx + d.len + 6).replace(/\d.*/, ''));
      d.isRangeStart = rangeEnd;
      d.isRangeEnd = /[~∼–]\s*$/.test(before);
      d.isDeadline = /까지|기한|납기|마감|이내|만료|종료/.test(after + before.slice(-12)) || d.isRangeEnd;
      d.label = labelDate(before, after);
      d.dday = daysBetween(d.date, t0);
      // 문서에 적힌 요일과 실제 요일 비교
      const wd = after.match(/^\s*\(\s*([월화수목금토일])\s*\)/);
      if (wd && wd[1] !== WEEK[d.date.getDay()]) d.weekdayMismatch = { written: wd[1], actual: WEEK[d.date.getDay()] };
    }
    return out;
  }
  function labelDate(before, after) {
    const lab = before.slice(-12);
    const near = before.slice(-16) + after;
    if (/위반\s*(?:일시|일자|날짜)|단속\s*(?:일시|일자)|적발\s*일/.test(lab)) return '위반한 날';
    if (/송달\s*일|수령\s*일|도달\s*일|받은\s*날\s*[:：]?\s*$/.test(lab)) return '받은 날';
    if (/(?:발송|발행|작성|고지|통지|통고)\s*일\s*[:：]?\s*$/.test(lab)) return '보낸 날';
    if (/의견\s*(?:제출|진술)/.test(near)) return '의견 내는 마감';
    if (/납부|납기|내실|입금|자진|밀린|월세|차임/.test(near)) return '돈 내는 마감';
    if (/명도|퇴거|집을\s*비우|이사/.test(after)) return '집 비우는 날';
    if (/해지/.test(after)) return '계약을 끝낸다는 날';
    if (/만료|종료|계약\s*(?:기간|끝)/.test(near)) return '계약 끝나는 날';
    if (/검진/.test(near)) return '검진 마감';
    if (/회신|제출|신청|접수|방문/.test(near)) return '신청·제출 마감';
    if (/위반|단속|일시|발생|적발/.test(before.slice(-14))) return '위반한 날';
    if (/발행|발송|작성|고지일|통지일/.test(near)) return '보낸 날';
    if (/예약|진료|일정/.test(near)) return '방문 날짜';
    return '날짜';
  }
  const NOT_DEADLINE = ['위반한 날', '보낸 날', '받은 날', '계약 끝나는 날', '계약을 끝낸다는 날'];
  function pickDeadline(dates) {
    const ends = dates.filter(d => d.isDeadline && !d.isRangeStart && !NOT_DEADLINE.includes(d.label));
    if (!ends.length) return null;
    // 마감이 여럿이면 앞으로 올 것 중 가장 빠른 것(먼저 챙겨야 할 것)
    const future = ends.filter(d => d.dday >= 0).sort((a, b) => a.dday - b.dday);
    return future[0] || ends.slice().sort((a, b) => b.dday - a.dday)[0];
  }
  function ddayText(n) {
    if (n === 0) return '오늘 마감';
    if (n > 0) return `D-${n}`;
    return `${-n}일 지남`;
  }

  /* ---------- 금액 ----------
   * 184,200원 / 5만원 / 2억 원 / 2억 1천만 원 / 1억 2,000만원 / 1천5백만 원 */
  const UNIT = '(?:억|천만|백만|십만|만|천|백)';
  const AMOUNT_RE = new RegExp(`(?<![\\d,.])((?:\\d[\\d,]*\\s*${UNIT}\\s*)*\\d[\\d,]*\\s*${UNIT}?|(?:\\d[\\d,]*\\s*${UNIT}\\s*)+)\\s*원(?![금래본장칙인고활단])`, 'g');
  function parseKoreanNumber(s) {
    let total = 0, cur = 0;
    const re = /(\d[\d,]*)\s*(억|천만|백만|십만|만|천|백)?/g;
    let m;
    while ((m = re.exec(s))) {
      const n = +m[1].replace(/,/g, '');
      const u = m[2] || '';
      if (u === '억') { total += (cur + n) * 1e8; cur = 0; }
      else if (u === '만') { total += (cur + n) * 1e4; cur = 0; }
      else if (u) {
        cur += n * ({ 천: 1000, 백: 100, 십: 10 })[u[0]];
        if (u.endsWith('만') && u.length === 2) { total += cur * 1e4; cur = 0; }
      } else cur += n;
    }
    return total + cur;
  }
  function extractAmounts(text) {
    const out = [];
    let m;
    AMOUNT_RE.lastIndex = 0;
    while ((m = AMOUNT_RE.exec(text))) {
      const n = parseKoreanNumber(m[1]);
      if (!n || n > 1e13) continue;
      const before = text.slice(Math.max(0, m.index - 22), m.index);
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 12);
      out.push({ value: n, idx: m.index, raw: m[0], label: labelAmount(before, after), text: wonText(n) });
    }
    return out;
  }
  function labelAmount(before, after) {
    const b = before.slice(-14);
    if (/납기\s*후|기한\s*후|기한\s*경과|마감\s*후/.test(b)) return '마감 지나면';
    if (/감경|자진\s*납부|의견\s*제출\s*기한\s*내/.test(b)) return '미리 내면(감경)';
    if (/환급|돌려/.test(b) || /^\s*(?:을|를|이|가)?\s*(?:환급|돌려)/.test(after)) return '돌려받을 돈';
    if (/납기\s*내|납부(?:하실|할|하셔야\s*할)?\s*(?:총\s*)?(?:금액|보험료|세액)|납부\s*금액|합계|총액|청구\s*금액|고지\s*금액|세액\s*합계|내실\s*금액|부과액|추가\s*납부/.test(b)) return '내야 할 돈';
    if (/증액|인상|올려/.test(b + after)) return '올려 달라는 금액';
    if (/보증금/.test(b)) return '보증금';
    if (/월세|차임/.test(b)) return '월세';
    if (/과태료/.test(b)) return '과태료';
    if (/범칙금/.test(b)) return '범칙금';
    if (/보험료/.test(b)) return '보험료';
    if (/지원|지급|바우처|수당/.test(b) || /^\s*(?:을|를|이|가)?\s*(?:지원|지급|드립|드려)/.test(after)) return '받을 수 있는 돈';
    if (/결제|승인|출금|입금|잔액/.test(b + after)) return '결제 금액(문자 내용)';
    return '금액';
  }
  function pickAmount(amounts, direction) {
    if (!amounts.length) return null;
    const order = direction === 'receive'
      ? ['돌려받을 돈', '받을 수 있는 돈', '내야 할 돈', '금액']
      : ['내야 할 돈', '미리 내면(감경)', '과태료', '범칙금', '보험료', '월세', '보증금', '올려 달라는 금액', '돌려받을 돈', '받을 수 있는 돈', '결제 금액(문자 내용)', '금액', '마감 지나면'];
    const rank = a => { const i = order.indexOf(a.label); return i < 0 ? 99 : i; };
    return amounts.slice().sort((a, b) => rank(a) - rank(b) || b.value - a.value)[0];
  }

  /* ---------- 전화번호·링크 ---------- */
  function extractPhones(text) {
    const out = [];
    const seen = new Set();
    let m;
    const re = /(?<![\d-])(0\d{1,2}-\d{3,4}-\d{4}|1[5-9]\d{2}-\d{4}|0\d{9,10})(?![\d-])/g;
    while ((m = re.exec(text))) {
      const num = m[1];
      if (seen.has(num)) continue;
      seen.add(num);
      const before = text.slice(Math.max(0, m.index - 20), m.index);
      const name = (before.match(/([가-힣A-Za-z]{2,14}(?:과|팀|센터|실|부|청|소|원|공단|사무소|콜센터|고객센터))\s*[:☎(]?\s*(?:전화|문의|☎|Tel|TEL)?\s*[:)]?\s*$/) || [])[1];
      out.push({ number: num, mobile: /^01[016789]/.test(num), name: name || '' });
    }
    // 짧은 대표번호는 '전화/문의/☎' 근처에서만
    const shortRe = /(?:전화|문의|☎|신고|콜센터|상담)[^\d\n]{0,8}(\d{3,4})(?:번)?(?!\d|-)/g;
    while ((m = shortRe.exec(text))) {
      if (['110', '112', '118', '119', '120', '121', '123', '126', '129', '132', '182', '1332', '1355'].includes(m[1]) && !seen.has(m[1])) {
        seen.add(m[1]);
        out.push({ number: m[1], mobile: false, name: '' });
      }
    }
    return out;
  }
  function registrable(host) {
    const p = host.split('.');
    if (p.length >= 3 && /^(?:co|or|go|ac|ne|re|pe|hs|es|ms|sc|mil)$/.test(p[p.length - 2]) && p[p.length - 1] === 'kr') return p.slice(-3).join('.');
    return p.slice(-2).join('.');
  }
  function extractUrls(text) {
    const out = [];
    let m;
    const re = /\b((?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|net|org|kr|ly|me|io|im|xyz|top|cc|site|info|link|shop|do|gl|at|gy|vip|cn|ru|biz|club|online|store|app|pw|tk|ml|ga|cf)(?:\/[^\s)"'<>]*)?)/gi;
    while ((m = re.exec(text))) {
      const url = m[1];
      if (/[@\w.]/.test(text[m.index - 1] || '') && /@/.test(text.slice(Math.max(0, m.index - 40), m.index).split(/\s/).pop() || '')) continue; // 이메일 제외
      const host = url.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
      if (/^\d+\.\d+$/.test(host)) continue;
      const official = OFFICIAL_DOMAINS.some(d => host === d || host.endsWith('.' + d));
      const brandOk = BRAND_DOMAINS.some(d => host === d || host.endsWith('.' + d));
      const short = SHORTENERS.some(d => host === d || host.endsWith('.' + d));
      const apk = /\.apk\b/i.test(url);
      const reg = registrable(host);
      // kbstar.com.evil.xyz 처럼 진짜 주소를 앞에 붙이고 실제 주소는 뒤에 숨긴 모양
      const spoofOf = (!official && !brandOk) ? (OFFICIAL_DOMAINS.concat(BRAND_DOMAINS).find(d => d.includes('.') && host.includes(d + '.')) || '') : '';
      // kt-pay.com, cj-deliv.co-kr.top, scourt-go.top 처럼 이름을 흉내 낸 주소
      let mimic = '';
      if (!official && !brandOk && !short && !spoofOf) {
        const tokens = host.replace(/\.(?:com|net|org|kr|xyz|top|cc|site|info|link|shop|vip|cn|ru|biz|club|online|store|app|pw|tk|ml|ga|cf|io|me)$/, '').split(/[.-]/);
        mimic = tokens.find(t => BRAND_TOKENS.includes(t) || BRAND_TOKENS.some(b => b.length >= 5 && t.startsWith(b))) || '';
      }
      out.push({ url, host, domain: reg, official, brandOk, short, apk, spoofOf, mimic });
    }
    return out;
  }

  /* ---------- 보낸 곳 ---------- */
  const ORG_SUFFIX = '(?:지방법원|가정법원|법원|지방검찰청|구청|시청|군청|도청|세무서|경찰서|공단|공사|주민센터|행정복지센터|보건소|교육청|초등학교|중학교|고등학교|어린이집|유치원|관리사무소|한국전력공사|도시가스|우체국|구청장|시장|군수)';
  function extractSender(text) {
    const re = new RegExp(`((?:[가-힣]+(?:특별시|광역시|특별자치시|특별자치도|도|시|군|구)\\s)?(?:[가-힣]+(?:시|군|구)\\s)?[가-힣0-9]*${ORG_SUFFIX})`, 'g');
    const cands = [];
    let m;
    while ((m = re.exec(text))) {
      // '까지', '문의' 같은 앞말이 붙지 않게 낱말을 다시 확인
      let s = m[1].trim().split(/\s+/).filter(w => !/^(?:까지|문의|및|또는|에서|에게|위해|관련|발송|발신|담당|전화|수신|가까운|인근|관할)$/.test(w)).join(' ');
      if (!s || /^(?:시장|군수|공단|공사)$/.test(s)) continue;
      s = s.replace(/(구청장|시장|군수)$/, x => ({ '구청장': '구청', '시장': '시청', '군수': '군청' })[x]);
      const generic = new RegExp(`^${ORG_SUFFIX}$`).test(s);
      cands.push({ s, idx: m.index, generic });
    }
    for (const k of ['국민건강보험공단', '국민연금공단', '국세청', '한국전력', '경찰청', '대법원']) {
      const i = text.indexOf(k);
      if (i >= 0) cands.push({ s: k, idx: i, generic: false });
    }
    if (!cands.length) return '';
    cands.sort((a, b) => (a.generic - b.generic) || (a.idx - b.idx));
    return cands[0].s;
  }

  /* ---------- 사기 신호 ---------- */
  function scamCheck(text, urls, phones) {
    const reasons = [];
    let score = 0, strong = false;
    const add = (n, why, isStrong) => { score += n; reasons.push(why); if (isStrong) strong = true; };
    const shortMsg = text.length < 400;
    const badUrls = urls.filter(u => !u.official && !u.brandOk);
    if (urls.some(u => u.short)) add(3, '단축 주소(bit.ly 같은)로 진짜 주소를 숨겼어요.', true);
    if (urls.some(u => u.apk)) add(4, '앱 설치 파일(.apk)을 받으라고 해요. 정부·택배사는 문자로 앱 파일을 보내지 않아요.', true);
    const spoof = urls.find(u => u.spoofOf);
    if (spoof) add(5, `주소 앞에 '${spoof.spoofOf}'를 붙였지만, 진짜 주소는 '${spoof.domain}'이에요. 가장 흔한 가짜 주소 수법이에요.`, true);
    const mimic = urls.find(u => u.mimic);
    if (mimic) add(3, `주소(${mimic.host})가 '${mimic.mimic}'라는 이름을 흉내 냈어요. 공식 주소가 아니에요.`, true);
    const brand = BRAND_WORDS.find(b => text.includes(b));
    const plainBad = badUrls.filter(u => !u.short && !u.spoofOf && !u.mimic);
    if (brand && plainBad.length && shortMsg) add(3, `${josa(`'${brand}'`, '이라고', '라고')} 하면서 공식 주소가 아닌 링크(${plainBad[0].host})를 보냈어요.`, true);
    else if (plainBad.length && shortMsg) add(1, '짧은 문자에 공식 주소가 아닌 링크가 들어 있어요.');
    const weird = badUrls.find(u => /\.(?:top|xyz|cc|site|info|link|shop|vip|cn|ru|pw|tk|ml|ga|cf|club|online)$/.test(u.host) || /(?:go|co|or)-kr|gov-kr|kr-(?:go|post)/.test(u.host));
    if (weird) add(2, `주소(${weird.host})의 끝 모양이 공공기관·큰 회사가 쓰지 않는 모양이에요.`, true);
    if (/\[(?:국외발신|국제발신)\]/.test(text)) add(2, '해외에서 보낸 문자예요. 국내 기관은 해외 번호로 보내지 않아요.');
    const urgent = text.match(/즉시|당일|오늘\s*(?:중|까지)|긴급|급해|24시간\s*(?:내|이내)|정지\s*예정|법적\s*조치|강제\s*집행|출국\s*금지|계좌\s*동결/g);
    if (urgent) add(Math.min(2, urgent.length), `서두르게 만드는 말(${[...new Set(urgent)].slice(0, 3).join(', ')})이 있어요.`);
    const credAsk = text.replace(/[^.\n]*(?:묻지|요구하지|요청하지|알려\s*주지|보내지|받지)\s*않[^.\n]*/g, '');
    const transfer = /(?:안전\s*계좌|계좌로\s*(?:이체|송금|입금)|송금\s*(?:해|부탁)|돈\s*(?:좀\s*)?보내)/.test(credAsk);
    const gift = /(?:상품권|문상|기프트\s*카드|구글\s*(?:기프트|카드|플레이\s*카드)|대리\s*구매|편의점\s*카드)/.test(text);
    if (gift) add(3, '상품권을 사서 보내라고 해요. 상품권 번호를 보내는 건 돈을 보내는 것과 같아요.', true);
    else if (transfer) add(3, '돈을 계좌로 보내라고 해요.');
    if (/핀\s*번호|PIN\s*번호|상품권\s*번호|카드\s*뒷면/.test(text)) add(2, '상품권 핀번호나 카드 뒷면 사진을 달라고 해요.', true);
    if (/(?:비밀번호|인증\s*번호|OTP|보안\s*카드|신분증\s*(?:사진|촬영))/.test(credAsk) && shortMsg) add(3, '비밀번호·인증번호·신분증 사진을 달라고 해요. 기관과 가족 누구도 문자로 이렇게 묻지 않아요.', true);
    if (/(?:엄마|아빠|어머니|아버지|아들|딸|이모|삼촌)/.test(text) && /(?:폰|휴대폰|핸드폰)\s*(?:이\s*)?(?:고장|깨|액정|수리|분실|잃어)|번호\s*(?:바뀌|바꿨|새로)/.test(text)) add(4, '가족인 척하며 휴대폰이 고장 났다고 해요. 메신저 피싱에서 가장 흔한 수법이에요.', true);
    const prosecutor = /(?:검찰|지검|지청|검사|수사관|금융감독원|금감원|사이버수사대)/.test(text);
    const proSignal = text.match(/대포\s*통장|출석\s*요구서|명의\s*(?:도용|가\s*도용)|계좌\s*동결|비밀\s*유지|수사\s*협조|사건\s*(?:에\s*)?연루|자산\s*보호|안전\s*계좌|약식\s*기소/g);
    if (prosecutor && (proSignal || /(?:계좌|자산|보호|이체|앱|링크|https?:)/.test(text))) {
      add(4, '검찰·법원·금감원을 사칭하는 수법과 같아요. 검찰·경찰·금감원은 전화나 문자로 돈을 옮기라고 하지 않아요.', true);
      if (proSignal && proSignal.length >= 2) add(1, `사칭에 자주 쓰는 말(${[...new Set(proSignal)].slice(0, 3).join(', ')})이 있어요.`);
      if (badUrls.length) add(2, '기관 이름과 가짜 링크가 함께 있어요.', true);
    }
    if (/(?:해외\s*결제|결제\s*완료|승인\s*완료|주문\s*완료)/.test(text) && phones.length && shortMsg && /(?:본인이\s*아닐|아니시면|문의|취소)/.test(text) && badUrls.length + phones.filter(p => !/^1[5-9]/.test(p.number)).length) add(2, '하지 않은 결제를 했다며 전화하게 만드는 수법과 같아요.');
    if (/(?:미납|연체|정지\s*예정|요금\s*체납)/.test(text) && badUrls.length && shortMsg) add(2, '돈이 밀렸다며 링크를 누르게 해요. 진짜 요금 안내는 공식 앱이나 고지서로 와요.', true);
    if (/(?:부고|청첩장|모바일\s*초대장)/.test(text) && badUrls.length) add(3, '부고·청첩장 링크는 가장 많이 쓰이는 스미싱이에요.', true);
    const mobileContact = phones.find(p => p.mobile);
    const inst = INST_WORDS.find(b => text.includes(b));
    if (mobileContact && inst && shortMsg) add(2, `기관이라면서 개인 휴대폰 번호(${mobileContact.number})로 연락하라고 해요.`, true);

    let level = score >= 5 ? 'high' : score >= 2 ? 'mid' : 'low';
    // 진짜 독촉장일 수도 있는 경우: 링크·개인 휴대폰 없이 '계좌 이체'와 독촉하는 말만 있을 때
    const docLike = text.length >= 400 || /사건번호|고지번호|전자납부번호|납세번호|관리번호|납부자번호|고객번호|예금주/.test(text)
      || /(?:독촉|고지서|과태료|세금|보험료|체납|미납|관리비|납부기한)/.test(text);
    const maybeReal = !strong && !badUrls.length && !mobileContact && docLike && (transfer || !!urgent) && score >= 2;
    if (maybeReal) level = 'mid';
    if (!strong && level === 'mid' && !badUrls.length && !shortMsg && !maybeReal) level = 'low';
    return { score, level, reasons, maybeReal, strong, prosecutor: prosecutor && !!(proSignal || badUrls.length) };
  }
  function scamAdvice(scam, typeKey) {
    if (scam.level === 'high') {
      const base = '링크를 누르거나, 문자 속 번호로 전화하거나, 돈을 보내지 마세요. 이미 돈을 보냈다면 바로 112와 금융회사에 지급정지를 요청하세요.';
      return scam.prosecutor ? '검찰·경찰·금감원은 전화나 문자로 돈을 옮기라고 하지 않아요. ' + base : base;
    }
    if (scam.maybeReal) {
      const nums = { fine: '110', tax: '110이나 126', health_ins: '1577-1000', pension: '1355' }[typeKey] || '110';
      return `진짜 독촉장일 수도 있어요. 문서 속 계좌로 바로 보내지 말고, 기관 대표번호(${nums})로 확인한 뒤 내세요.`;
    }
    if (scam.level === 'mid') return '링크는 누르지 마세요. 보낸 곳 대표번호로 직접 전화해 확인하세요.';
    return '사기 신호는 찾지 못했어요. 그래도 돈을 보내기 전에는 보낸 곳에 한 번 더 확인하세요.';
  }

  /* ---------- 문서 종류 판단 ---------- */
  function detectType(text, scam, urls) {
    const scores = {};
    for (const [k, t] of Object.entries(TYPES)) {
      scores[k] = 0;
      for (const kw of t.core) if (text.includes(kw)) scores[k] += 3;
      for (const kw of t.keys) if (text.includes(kw)) scores[k] += kw.length >= 4 ? 2 : 1;
    }
    // 국민연금은 건강보험과 따로 봐요
    if (/국민연금|연금보험료/.test(text) && !/건강보험료|국민건강보험/.test(text)) scores.health_ins = Math.min(scores.health_ins, 1);
    // 과태료 사전통지 안의 '주민등록법' 같은 말이 행정 안내로 끌고 가지 않게
    if (/과태료|범칙금/.test(text) && /부과|사전통지|납부|통고/.test(text)) scores.fine += 2;
    const badUrl = urls.some(u => !u.official && !u.brandOk);
    let best = 'general', bestScore = 2;
    for (const [k, s] of Object.entries(scores)) if (k !== 'smishing' && s > bestScore) { best = k; bestScore = s; }
    if (scam.level === 'high') best = 'smishing';
    else if (scam.level === 'mid' && !scam.maybeReal && text.length < 400 && (badUrl || bestScore < 4)) best = 'smishing';
    else if (best !== 'notice' && scores.notice >= 3 && text.length < 200 && bestScore < 5 && scam.level === 'low') best = 'notice';
    if (best === 'notice' && scam.level !== 'low') best = 'smishing';
    return { key: best, scores };
  }

  /* ---------- 방향(돈 내기/받기/답하기/알림/경고) ---------- */
  function detectDirection(key, text, amounts) {
    if (key === 'smishing') return 'warn';
    if (key === 'notice' || key === 'medical') return 'info';
    let pay = 0, recv = 0;
    if (amounts.some(a => ['내야 할 돈', '과태료', '범칙금', '보험료', '미리 내면(감경)'].includes(a.label))) pay += 2;
    if (/납부(?:하|해|기한|할|하실|바랍)|내세요|내 주세요|추가\s*납부|청구\s*금액|체납|미납|독촉|입금하/.test(text)) pay += 1;
    if (amounts.some(a => ['돌려받을 돈', '받을 수 있는 돈'].includes(a.label))) recv += 2;
    if (/환급금|환급\s*받|환급해|돌려\s*받|돌려\s*드|지원합니다|지원해\s*드|지원금|지급(?:합니다|됩니다|해\s*드|\s*예정)|받으실\s*수|입금해\s*드|수당|바우처/.test(text)) recv += 2;
    if (/(?:환급|돌려\s*받)[^.\n]{0,14}(?:없습니다|없어요|없음|아닙니다|대상이\s*아)/.test(text)) recv -= 3;
    if (/추가\s*(?:로\s*)?(?:납부|내)/.test(text)) pay += 2;
    if (recv > 0 && recv >= pay) return 'receive';
    if (['fine', 'tax', 'health_ins', 'pension', 'utility'].includes(key)) return 'pay';
    if (key === 'lease' && /(?:월세|차임)[^.\n]{0,16}(?:연체|밀|미납)/.test(text) && /해지/.test(text)) return 'pay';
    if (key === 'general') return pay >= 2 ? 'pay' : 'info';
    return TYPES[key].direction;
  }

  /* ---------- 세부 종류 ---------- */
  function detectSubtype(key, text) {
    if (key === 'court') {
      if (/가압류|가처분|\d{4}\s?카(?:단|합|기)\s?\d/.test(text)) return 'provisional';
      if (/소장\s*부본|답변서|\d{4}\s?가(?:소|단|합)\s?\d|변론\s*기일/.test(text)) return 'complaint';
      if (/지급\s*명령|\d{4}\s?차(?:전)?\s?\d/.test(text)) return 'payment_order';
      return '';
    }
    if (key === 'fine') {
      const ticket = (text.match(/범칙금/g) || []).length, fine = (text.match(/과태료/g) || []).length;
      if (ticket && (!fine || /통고\s*처분|납부\s*통고서|즉결\s*심판/.test(text) && ticket >= fine)) return 'penalty_ticket';
      return 'fine';
    }
    if (key === 'lease') {
      if (/(?:월세|차임)[^.\n]{0,16}(?:연체|밀|미납)/.test(text) && /해지/.test(text)) return 'arrears';
      if (/해지/.test(text) && /(?:통보|통지|알려)/.test(text) && !/갱신을\s*원하|갱신\s*여부|갱신이\s*가능/.test(text)) return 'termination';
      return 'renewal';
    }
    if (key === 'utility') {
      if (/관리비|관리사무소|일반관리비|장기수선충당금/.test(text)) return 'apartment';
      if (/전기요금|한국전력/.test(text)) return 'electric';
      if (/가스요금|도시가스/.test(text)) return 'gas';
      if (/수도요금|상수도/.test(text)) return 'water';
      if (/통신요금|휴대폰\s*요금/.test(text)) return 'telecom';
      return '';
    }
    if (key === 'admin') {
      if (/사실\s*조사/.test(text)) return 'fact_check';
      return '';
    }
    if (key === 'notice') {
      if (/배송|배달|택배|운송장/.test(text)) return 'delivery';
      if (/출금|입금|잔액|결제|승인|이용금액/.test(text)) return 'bank';
      if (/인증\s*번호/.test(text)) return 'auth';
      return '';
    }
    return '';
  }

  /* ---------- 어려운 낱말 ---------- */
  function findTerms(text) {
    const found = [];
    const used = [];
    for (const term of G.TERMS) {
      let from = 0, idx;
      while ((idx = text.indexOf(term, from)) !== -1) {
        const end = idx + term.length;
        if (!used.some(([a, b]) => idx < b && end > a)) {
          used.push([idx, end]);
          if (!found.some(f => f.word === term)) found.push({ word: term, meaning: G.GLOSSARY[term], idx });
        }
        from = end;
      }
    }
    // 말투 낱말이나 너무 쉬운 낱말은 낱말풀이에서 빼요
    return found.filter(f => !['바랍니다', '기한', '제출', '납부', '방문'].includes(f.word)).sort((a, b) => a.idx - b.idx);
  }

  /* ---------- 말투 쉽게 ---------- */
  const withJosa = (w, a, b) => josa(w, a, b);
  const INLINE = [
    [/(\d+)\s*분의\s*(\d+)(을|를|이|가|은|는)?/g, (m, a, b, j) => { const p = Math.round(+b / +a * 1000) / 10 + '%'; return p + (j ? ({ 을: '를', 를: '를', 이: '가', 가: '가', 은: '는', 는: '는' })[j] : ''); }],
    [/2주일/g, '2주'], [/(\d+\s*(?:일|주|개월))\s*이내에?/g, '$1 안에'],
    [/지참하여\s*주시기\s*바랍니다/g, '챙겨 오세요'], [/지참하시기\s*바랍니다/g, '챙겨 오세요'], [/지참하시고/g, '챙기고'], [/지참하/g, '챙겨 오'],
    [/금식하시기\s*바랍니다/g, '아무것도 먹지 마세요'],
    [/내원하시기\s*바랍니다/g, '찾아가세요'], [/내원하여\s*주시기\s*바랍니다/g, '찾아가세요'], [/내원\s*시/g, '병원에 갈 때'], [/내원하/g, '찾아가'],
    [/사전\s+(예약|신청|등록|연락|접수)\s*후/g, '미리 $1한 뒤'], [/사전\s+(예약|신청|등록|연락|접수)/g, '미리 $1'],
    [/채변\s*용기(을|를)?/g, (m, j) => '대변 담는 통' + (j ? '을' : '')], [/시행되며/g, '하며'], [/시행됩니다/g, '해요'],
    [/자진\s*납부하는/g, '미리 내는'], [/자진\s*납부하면/g, '미리 내면'], [/자진\s*납부\s*시/g, '미리 내면'], [/자진\s*납부하/g, '미리 내'],
    [/감경합니다/g, '깎아 줘요'], [/감경해\s*드립니다/g, '깎아 드려요'], [/감경\s*(?:된|받은)\s*금액/g, '깎인 금액'], [/감경\s*받을/g, '깎아 받을'],
    [/([가-힣]+)이\s*송달된\s*날/g, '$1을 받은 날'], [/송달\s*받은/g, '받은'], [/송달된/g, '받은'], [/송달일/g, '받은 날'],
    [/임대인(을|이|은|과|의|에게)?/g, (m, j) => '집주인' + (j || '')],
    [/임차인(을|이|은|과|의|에게)?/g, (m, j) => '세입자' + (j ? { '을': '를', '이': '가', '은': '는', '과': '와', '의': '의', '에게': '에게' }[j] : '')],
    [/본\s+집주인/g, '집주인'],
    [/귀하와\s*체결한/g, '세입자와 맺은'], [/체결한/g, '맺은'], [/체결/g, '맺기'],
    [/갱신\s*여부를/g, '계약을 이어 갈지'],
    [/귀하의\s*/g, '이 '], [/귀하(?:께서는|께서|는)\s*/g, ''], [/익월/g, '다음 달'], [/당월/g, '이번 달'],
    [/필히/g, '꼭'], [/체납액/g, '밀린 돈'], [/미납\s*시/g, '안 내면'], [/납기\s*내/g, '마감일 안에'], [/납기\s*후/g, '마감일 뒤'],
    [/의견\s*제출\s*기한\s*내에?/g, '마감일까지'], [/기한\s*내(?:에)?(?![가-힣])/g, '기한 안에'],
    [/납부\s*기한|납기일/g, '마감일'],
    [/(마감일|기한)\s*(?:경과\s*시|이\s*지나면|을\s*넘기면)/g, '$1이 지나면'],
    [/([가-힣]+)\s+부과\s*후/g, (m, w) => withJosa(w, '이', '가') + ' 정해진 뒤'],
    [/(가산금|중가산금|가산세|연체금|연체료|이자)(이|가)\s*(?:부과|가산)(?:됩니다|돼요)/g, '$1$2 붙어요'],
    [/부과됩니다/g, '매겨져요'], [/부과되며/g, '붙고'], [/불응\s*시/g, '응하지 않으면'], [/복용하시기\s*바랍니다|복용하세요/g, '드세요'], [/문의하시기\s*바랍니다|문의\s*바랍니다|문의하세요/g, '물어보세요'], [/가산됩니다/g, '더 붙어요'], [/가산되며/g, '더 붙고'],
    [/의견\s*진술/g, '사정 설명'], [/자진\s*납부/g, '미리 내기'],
    [/있으신\s*경우|있는\s*경우|있을\s*경우/g, '있으면'], [/없는\s*경우|없을\s*경우/g, '없으면'], [/([가-힣]+)할\s*경우/g, '$1하면'], [/([가-힣]*[^가-힣\s]?[가-힣])는\s*경우/g, (m, w) => w + '면'], [/원하실\s*경우|원하시는\s*경우/g, '원하면'], [/하는\s*경우/g, '하면'],
    [/간주하며/g, '보며'], [/간주하고/g, '보고'], [/간주합니다/g, '봐요'], [/간주하/g, '보'],
    [/납부하지\s*아니하(?:시)?면/g, '내지 않으면'], [/하지\s*아니하(?:시)?면/g, '하지 않으면'], [/아니하(?:시)?면/g, '않으면'],
    [/납부하시면/g, '내면'], [/납부하지/g, '내지'], [/납부하여야/g, '내야'], [/납부할/g, '낼'], [/납부한/g, '낸'],
    [/수령\s*후/g, '받은 뒤'], [/내방하/g, '찾아오'], [/상기\s/g, '위의 '], [/동\s?법/g, '같은 법'],
    [/에\s*의거하여/g, '에 따라'], [/에\s*의거/g, '에 따라'], [/소정의/g, '정해진'], [/경과\s*시/g, '지나면'], [/경과하/g, '지나'],
    [/불이행\s*시/g, '안 하면'], [/하여야/g, '해야'], [/하였으므로/g, '해서'], [/하였/g, '했'], [/되었/g, '됐'], [/아니할/g, '않을'], [/하오니/g, '하니'],
    [/효력이\s*있습니다/g, '힘이 있어요'],
    [/([가-힣])\s+및\s+/g, (m, c) => c + (hasBatchim(c) ? '과 ' : '와 ')],
    [/(\S+)\s*시(?=\s|,)/g, (m, w) => (/[가-힣]$/.test(w) && /(?:미납|위반|체납|연체|경과|초과|변경|분실|해지)$/.test(w)) ? w + '하면' : m]
  ];
  // '제출/납부/회신하여 주시기 바랍니다' 는 무엇을 내는지(목적어)를 살려서 '~하세요'로
  function objectFor(before, verb) {
    if (/[을를]\s*(?:\S+\s+){0,3}$/.test(before) || /[을를]\s*$/.test(before)) return '';
    if (verb === '납부') return /보험료/.test(before) ? '보험료를 ' : /세금|세액/.test(before) ? '세금을 ' : '돈을 ';
    if (/의견/.test(before)) return '의견을 ';
    const doc = before.match(/(이의신청서|답변서|신청서|회신서|구비서류|증빙\s*서류|서류)/);
    if (doc) return josa(doc[1], '을', '를') + ' ';
    return verb === '회신' ? '답을 ' : '서류를 ';
  }
  const ENDINGS = [
    [/(납부|제출|회신)(?:하여|해)\s*주시기\s*바랍니다|(납부|제출|회신)하시기\s*바랍니다|(납부|제출|회신)\s*바랍니다/g, null],
    [/(\S+)하여\s*주시기\s*바랍니다/g, '$1하세요'], [/(\S+)하시기\s*바랍니다/g, '$1하세요'], [/(\S+)해\s*주시기\s*바랍니다/g, '$1하세요'],
    [/주시기\s*바랍니다/g, '주세요'], [/하여\s*주십시오/g, '하세요'], [/하십시오/g, '하세요'], [/주십시오/g, '주세요'],
    [/요청\s*드립니다/g, '부탁해요'], [/바랍니다/g, '부탁해요'], [/드립니다/g, '드려요'], [/합니다/g, '해요'], [/됩니다/g, '돼요'], [/있습니다/g, '있어요'], [/없습니다/g, '없어요'],
    [/않습니다/g, '않아요'], [/습니다/g, '어요'], [/([가-힣])입니다/g, (m, c) => c + (hasBatchim(c) ? '이에요' : '예요')], [/임\./g, '이에요.'], [/함\./g, '해요.'], [/요망/g, '부탁해요']
  ];
  function plainify(sentence) {
    let s = sentence.replace(/\s*\(\s*「[^)]*」[^)]*\)/g, '').replace(/「([^」]+)」/g, '$1');
    for (const [re, rep] of INLINE) s = s.replace(re, rep);
    for (const [re, rep] of ENDINGS) {
      if (rep === null) {
        s = s.replace(re, (m, a, b, c, off, all) => {
          const verb = a || b || c;
          const obj = objectFor(all.slice(Math.max(0, off - 20), off), verb);
          const v = verb === '회신' ? (obj === '답을 ' ? '보내세요' : '보내세요') : '내세요';
          return obj + v;
        });
      } else s = s.replace(re, rep);
    }
    s = s.replace(/\s{2,}/g, ' ').replace(/\s+([.,])/g, '$1');
    // 줄머리 기호·번호만 지워요(2026.12.31. 같은 날짜는 지키기)
    s = s.replace(/^\s*(?:[※*·•\-○◦▶►■□◎●]+|[①-⑳]|\(\d{1,2}\)|\d{1,2}[.)](?![\d.])|[가-하][.)](?=\s))\s*/, '');
    return s.trim();
  }
  function splitSentences(text) {
    return text
      .split(/(?<=[^\d\s][.!?。])\s+|\n+|(?<=다\.?)\s+(?=[※○●■□▶①-⑳])/)
      .map(s => s.trim())
      .filter(s => s.length >= 6);
  }
  const ACTION_RE = /바랍니다|주십시오|하십시오|하여야|해야|하시기|요청|제출|납부하|신청하|방문하|지참|회신|확인하시|필요합니다|하세요|해 주세요|주세요|가능합니다|할 수 있습니다|수 있습니다|됩니다/;
  function extractActions(text) {
    const sents = splitSentences(text);
    const acts = [];
    for (const s of sents) {
      if (!ACTION_RE.test(s)) continue;
      if (!/(?:니다|세요|십시오|바람|요망|하라|할 것|주세요|있음|가능)[.)\s]*$/.test(s)) continue;
      if (s.length > 160) continue;
      const p = plainify(s);
      if (p.length < 6) continue;
      if (!acts.some(a => a.to === p)) acts.push({ from: s, to: p, changed: p !== s });
      if (acts.length >= 6) break;
    }
    return acts;
  }

  /* ---------- 읽기 난이도 ---------- */
  function difficulty(text, terms) {
    const sents = splitSentences(text);
    const avg = sents.length ? Math.round(sents.reduce((a, s) => a + s.length, 0) / sents.length) : text.length;
    const hanja = (text.match(/[一-鿿]/g) || []).length;
    let score = 0;
    score += Math.min(4, Math.floor(avg / 20));
    score += Math.min(4, Math.floor(terms.length / 3));
    score += Math.min(2, Math.ceil(hanja / 5));
    const level = score >= 6 ? '어려움' : score >= 3 ? '보통' : '쉬움';
    return { avgSentence: avg, hardWords: terms.length, level, score };
  }

  /* ---------- 개인정보 가리기(외부 AI로 보내기 전) ---------- */
  const SURNAMES = '김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예봉경사부가복태목형피두감음빈동온호범좌라';
  const DOUBLE_SURNAMES = ['남궁', '황보', '제갈', '선우', '독고', '사공', '서문'];
  const NOT_NAMES = new Set(('고객 고객님 회원 선생 선생님 부모 부모님 학부모 보호자 가입자 신청인 신청자 대상자 수급자 납세자 납부자 사용자 이용자 이용객 조합원 입주민 주민 세대주 세입자 집주인 임차인 임대인 채무자 채권자 '
    + '관계자 담당자 관리자 상담사 수험생 어르신 할머니 할아버지 아버지 어머니 어머님 아버님 손님 형님 언니 오빠 동생 가족 여러분 원고 피고 소유자 사업자 배우자 '
    + '안내 안내문 안전 안녕 정보 정부 정회원 전입자 전체 소비자 방문객 가구원 구성원 구독자 한부모 노인 차주 공무원 기사 기사님 사장 사장님 반장 동장 동대표 하객 남편 '
    + '연구원 위원장 진료 지원자 지원 지인 문의 성함 유가족 유족 서장 장모 장인 원장 교장 국장 국민 기관장 현역 도민 민원인 진행자 수신 수신자 발신 발신자 '
    + '번호 주소 금액 금일 금월 이번 이번달 이달 이후 이전 이상 이하 이내 이의 이용 이름 성명 본인 귀하 주식회사 유한회사 사단법인 재단법인 공단 법원 은행 '
    + '동의 동일 정상 정기 정기분 정산 정도 조사 조치 신고 신청 신규 전화 전세 전달 전기 고지 고지서 부과 부과액 사전 사실 사실조사 기한 기간 기준 방법 장소 '
    + '오늘 내일 모레 오전 오후 지금 지난 마감 우리 우리집 구청 시청 군청 주민센터 경우 결과 계약 계좌 보험 보험료 연금 연체 한국 한전 차량 차량번호 '
    + '송장 운송장 고객센터 상품 상담 상담원 회사 학생 환자 환자분 어린이 아동 청소년 김씨 이씨 박씨').split(/\s+/));
  const ORG_END = /(?:회사|공단|은행|센터|구청|시청|군청|법원|학교|사무소|기관|본부|협회|조합|위원회|번호|금액|주소|보험|캐피탈|카드|증권|생명|화재|공사|청)$/;
  function looksLikeName(w, strict) {
    if (!w || w.length < 2 || w.length > 4) return false;
    if (NOT_NAMES.has(w) || ORG_END.test(w)) return false;
    const dbl = DOUBLE_SURNAMES.some(s => w.startsWith(s));
    if (!dbl && !SURNAMES.includes(w[0])) return false;
    if (strict) { // 라벨 없이 '님·귀하' 앞에 올 때: 3자(복성은 4자)만
      if (w.length === 3) return !dbl;
      if (w.length === 4) return dbl;
      return false;
    }
    return true;
  }
  const maskName = w => w[0] + '○'.repeat(w.length - 1);
  function maskPersonal(text) {
    let masked = String(text || '');
    const hits = [];
    let count = 0;
    const names = new Set();
    const rep = (re, fn, label) => {
      masked = masked.replace(re, (...args) => {
        const r = fn(...args);
        if (r !== args[0]) { hits.push(label); count++; }
        return r;
      });
    };
    rep(/(?<!\d)(\d{6})\s*-\s*([1-8])\d{6}(?!\d)/g, (m, a, b) => `${a.slice(0, 2)}****-${b}******`, '주민등록번호');
    rep(/(?<!\d)(\d{4})[- ](\d{4})[- ](\d{4})[- ](\d{4})(?!\d)/g, (m, a) => `${a}-****-****-****`, '카드번호');
    rep(/(?<![\d-])(01[016789])[- ]?(\d{3,4})[- ]?(\d{4})(?![\d-])/g, (m, a) => `${a}-****-****`, '휴대폰 번호');
    rep(/([A-Za-z0-9])[A-Za-z0-9._%+-]*@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g, (m, a, d) => `${a}***@${d}`, '이메일');
    rep(/((?:입금\s*|가상\s*|환급\s*)?계좌(?:번호)?\s*[:：]?\s*(?:[가-힣]+\s*)?)(\d{2,6}(?:[- ]\d{2,7}){1,4})/g, (m, a, b) => a + b.replace(/\d/g, '*'), '계좌번호');
    rep(/((?:납부자|전자\s*납부|고객|가입자|회원|운송장|송장|증권|계약|관리|고지|납세|사업자(?:\s*등록)?|여권|외국인\s*등록|운전\s*면허|면허|수용가|명세서|주문|접수|조회|가상계좌|카드|환자|등록|사원|학번|학생)\s*번호\s*[:：]?\s*)([A-Za-z0-9][A-Za-z0-9\- ]{2,30}[0-9])/g, (m, a, b) => a + b.replace(/\d/g, '*'), '고객·납부 번호');
    // 이름: 라벨 뒤(성명: 홍길동, 임대인 박정수는)
    const NAME_TAIL = '(?=(?:은|는|이|가|을|를|의|에게|께서|께|님|씨|\\s*귀하)?(?:[\\s,.)\\]:/]|$))';
    const strongLabels = '성명|이름|성함|수신인|수신자|수신|받는\\s*분|받는\\s*사람|납세자|납세의무자|납부자(?!\\s*번호)|임차인|임대인|채무자|채권자|원고|피고|신청인|피신청인|예금주|세대주|보호자|소유자|대표자|가입자|수진자|환자명|학생명|고객명|성\\s*명';
    rep(new RegExp(`((?:${strongLabels})\\s*(?:\\(한글\\))?\\s*[:：]?\\s*)([가-힣]{2,4}?)${NAME_TAIL}`, 'g'), (m, a, b) => {
      if (!looksLikeName(b, false)) return m;
      names.add(b); return a + maskName(b);
    }, '이름');
    // 이름: 라벨 없이 '님·씨·귀하' 앞(이철수님, 홍길동 고객님, 김민수 귀하)
    rep(/(^|[^가-힣])([가-힣]{3,4})(\s*(?:님|씨|귀하|고객님|어르신|학생|학부모님|보호자님|선생님|님께))/g, (m, p, b, c) => {
      if (!looksLikeName(b, true)) return m;
      names.add(b); return p + maskName(b) + c;
    }, '이름');
    // 이름: 가족 관계 말 앞(질문 속 '김민수 아들인데', '박정수 어머니예요')
    rep(/(^|[^가-힣])([가-힣]{3})(\s*(?:의\s*)?(?:아들|딸|엄마|아빠|어머니|어머님|아버지|아버님|남편|아내|부인|할머니|할아버지|손자|손녀|며느리|사위|동생|형|누나|언니|오빠|보호자)(?:[이가은는을를의에]|인데|이에요|예요|입니다|이고|\s|[,.?!]|$))/g, (m, p, b, c) => {
      if (!looksLikeName(b, true)) return m;
      names.add(b); return p + maskName(b) + c;
    }, '이름');
    // 한 번 이름으로 찾은 낱말은 문서 다른 곳에서도 가려요
    for (const n of names) {
      const re = new RegExp(`(^|[^가-힣])${n}(?![가-힣]{2})`, 'g');
      rep(re, (m, p) => p + maskName(n), '이름');
    }
    // 동·호수
    rep(/(?<!\d)\d{1,4}\s*동\s*\d{1,4}\s*호(?![가-힣])/g, () => '***동 ***호', '동·호수');
    // 도로명 주소(시·구 + ~로/~길 + 번호)
    rep(/((?:[가-힣]+(?:특별시|광역시|특별자치시|특별자치도|도|시|군|구)\s+){1,3}[가-힣0-9]+(?:대로|로|길)(?:\s?\d+번?길)?)\s?(\d{1,4}(?:-\d{1,4})?)(?![\d가-힣])/g, (m, a) => `${a} ***`, '주소');
    // 지번 주소(시·구 + ~동/~리 + 번지)
    rep(/((?:[가-힣]+(?:시|군|구)\s+)[가-힣0-9]+(?:동|리|가|읍|면)\s?)(\d{1,5}(?:-\d{1,5})?)(\s?번지)?(?![\d가-힣])/g, (m, a, b, c) => `${a}***${c || ''}`, '주소');
    rep(/([가-힣]+(?:동|리))\s?(\d{1,5}(?:-\d{1,5})?)\s?번지/g, (m, a) => `${a} ***번지`, '주소');
    rep(/((?:주소|주소지|소재지|거주지|도로명\s*주소|지번\s*주소|배송지|사는\s*곳)\s*[:：]\s*)([^\n]{4,80})/g, (m, a, b) => a + b.replace(/\d/g, '*'), '주소');
    // 차량번호(12가3456). 사건번호(2026차123456)는 건드리지 않아요.
    rep(/(?<!\d)(\d{2,3}[가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주아바사자배하허호])\s?(\d{4})(?!\d)/g, (m, a) => `${a}****`, '차량번호');
    // 라벨 없는 긴 숫자(10자리 이상). 기관 전화번호·날짜·사건번호는 빼요.
    rep(/(?<![\d*])\d[\d-]{8,}\d(?![\d*])/g, m => {
      const digits = m.replace(/\D/g, '');
      if (digits.length < 10) return m;
      if (/^0\d{1,2}-\d{3,4}-\d{4}$/.test(m) || /^1\d{3}-\d{4}$/.test(m)) return m;
      return m.slice(0, 2) + m.slice(2).replace(/\d/g, '*');
    }, '긴 번호');
    return { text: masked, hits: [...new Set(hits)], count };
  }

  /* ---------- 원문에 없는 숫자 찾기(AI 문장 검증) ---------- */
  function phoneDigits(s) { return String(s).replace(/\D/g, ''); }
  const knownDigits = new Set();
  for (const n of KNOWN_NUMBERS) knownDigits.add(phoneDigits(n));
  for (const t of Object.values(TYPES)) for (const [, n] of t.contacts) knownDigits.add(phoneDigits(n));
  function unsupported(sourceText, sentence, opts = {}) {
    const src = normalize(sourceText);
    const s = normalize(sentence);
    if (!s) return [];
    const today = opts.today ? new Date(opts.today) : new Date();
    const out = [];
    // 금액: 원문 금액 또는 원문 금액끼리의 차이만 인정
    const srcVals = extractAmounts(src).map(a => a.value);
    const okVals = new Set(srcVals);
    for (const a of srcVals) for (const b of srcVals) if (a > b) okVals.add(a - b);
    for (const a of extractAmounts(s)) if (!okVals.has(a.value)) out.push(a.raw.trim());
    // 날짜: 원문 날짜와 분석기가 계산한 마감일만 인정(월·일로 비교)
    const okDays = new Set(extractDates(src, today).map(d => `${d.date.getMonth() + 1}-${d.date.getDate()}`));
    const res = src ? analyze(src, { today }) : null;
    if (res && res.deadline && res.deadline.iso) { const [, mm, dd] = res.deadline.iso.split('-'); okDays.add(`${+mm}-${+dd}`); }
    for (const d of extractDates(s, today)) if (!okDays.has(`${d.date.getMonth() + 1}-${d.date.getDate()}`)) out.push(d.raw.trim());
    // 전화번호: 원문에 있거나 대표번호 목록에 있는 것만 인정
    const srcNums = new Set((src.match(/\d[\d-]{1,}\d/g) || []).map(phoneDigits));
    const phoneRe = /(?<![\d-])(0\d{1,2}-?\d{3,4}-?\d{4}|1[5-9]\d{2}-?\d{4})(?![\d-])/g;
    let m;
    while ((m = phoneRe.exec(s))) {
      const d = phoneDigits(m[1]);
      if (!srcNums.has(d) && !knownDigits.has(d)) out.push(m[1]);
    }
    const shortRe = /(?<![\d,.\-])(1\d{2,3})(?![\d,.\-%])(?=\s*(?:번|에\s|에게|으로|로\s|\)|에 전화|전화|콜센터|$))/g;
    while ((m = shortRe.exec(s))) {
      const ctx = s.slice(Math.max(0, m.index - 12), m.index + m[0].length + 8);
      if (!/전화|문의|신고|상담|콜센터|번|☎|\(/.test(ctx)) continue;
      if (!srcNums.has(m[1]) && !knownDigits.has(m[1])) out.push(m[1]);
    }
    return [...new Set(out)];
  }

  /* ---------- 문서에 적힌 법 조문 ---------- */
  function citedLaws(text) {
    const out = [];
    const re = /「?([가-힣]{2,20}법(?:\s*시행령|\s*시행규칙)?)」?\s*제\s*(\d+)\s*조(?:의\s*(\d+))?/g;
    let m;
    while ((m = re.exec(text))) {
      const s = `${m[1].replace(/\s+/g, ' ')} 제${m[2]}조${m[3] ? '의' + m[3] : ''}`;
      if (!out.includes(s)) out.push(s);
    }
    return out.slice(0, 4);
  }

  /* ---------- 세부 종류별 안내(법령 2026년 12월 기준) ---------- */
  function refine(key, subtype, text, base, c) {
    const r = { label: base.label, ifIgnore: base.ifIgnore, basis: base.basis, contacts: base.contacts.slice() };
    if (key === 'fine') {
      if (subtype === 'penalty_ticket') {
        r.label = '범칙금 통고서';
        r.ifIgnore = '통고서를 받은 날부터 10일 안에 내야 해요. 넘기면 그다음 20일 안에 20%를 더해서(원래 금액의 120%) 내야 해요. 그래도 안 내면 즉결심판(간단한 재판)으로 넘어가요. 즉결심판 전까지 50%를 더해 내면 재판을 피할 수 있어요.';
        r.basis = '도로교통법 제164조(범칙금의 납부), 제165조(통고처분 불이행자 등의 처리)';
        r.contacts = [['경찰민원콜센터', '182'], ['정부민원안내콜센터', '110']];
      } else if (c.stage === 'notice') {
        r.label = '과태료 사전통지서';
        r.ifIgnore = '의견을 낼 수 있는 마감일 안에 스스로 내면 20%까지 깎아 줘요. 이 감경은 지금 같은 사전통지 단계에서만 받을 수 있어요. 마감일이 지나면 과태료가 정해지고, 그 뒤에도 안 내면 3%가 더 붙어요. 그 뒤로는 한 달마다 1.2%씩, 최대 60개월 동안 더 붙어요.';
        r.basis = '질서위반행위규제법 제16조(사전통지와 의견 제출), 제18조(자진납부자 감경), 같은 법 시행령 제5조, 제24조(가산금)';
      } else if (c.stage === 'overdue') {
        r.label = '과태료 독촉장';
      }
    } else if (key === 'tax' && c.direction === 'receive') {
      r.label = '세금 환급 안내';
      r.ifIgnore = /국고\s*(?:로\s*)?귀속/.test(text)
        ? '신청하지 않으면 돈을 못 받아요. 오래 지나면 돈이 나라로 넘어가 받을 수 없게 될 수 있어요.'
        : '신청하지 않으면 돈을 못 받을 수 있어요.';
      r.basis = '';
      r.contacts = /국세|국세청|홈택스|종합소득세|부가가치세|세무서/.test(text) ? [['국세상담센터', '126']] : [['정부민원안내콜센터(지방세 문의 안내)', '110']];
    } else if (key === 'health_ins' && c.direction === 'receive') {
      r.label = '건강보험료 환급 안내';
      r.ifIgnore = '신청하지 않으면 돌려받을 돈을 못 받을 수 있어요.';
    } else if (key === 'lease') {
      if (subtype === 'termination') {
        r.label = '집 계약 해지 통보';
        r.ifIgnore = '계약 기간이 남았으면, 집주인 혼자 계약을 끝낼 수 없는 게 원칙이에요. 서두르다 보증금을 못 받는 일이 없게 먼저 상담하세요.';
        r.basis = '주택임대차보호법 제6조(계약의 갱신), 제6조의3(계약갱신 요구와 거절)';
      } else if (subtype === 'arrears') {
        r.label = '월세 연체 통지';
        r.ifIgnore = '월세가 많이 밀리면 집주인이 계약을 끝낼 수 있어요. 마감일 안에 내거나, 집주인과 날짜를 다시 정하세요.';
        r.basis = '민법 제640조(차임연체와 해지), 주택임대차보호법 제6조의3';
      } else {
        r.label = '집 계약 갱신 안내';
      }
    } else if (key === 'court') {
      if (subtype === 'payment_order') {
        r.label = '지급명령(법원)';
        r.ifIgnore = '서류를 받은 날부터 2주 안에 이의신청을 안 하면 지급명령이 확정돼요. 확정되면 판결과 같은 힘이 생겨서, 이걸로 재산을 압류할 수 있어요.';
        r.basis = '민사소송법 제470조(이의신청 2주), 제474조(확정된 지급명령의 효력)';
      } else if (subtype === 'complaint') {
        r.label = '소장(법원 소송 서류)';
        r.ifIgnore = '소장을 받은 날부터 30일 안에 답변서를 안 내면, 법원이 재판 없이 상대방 말대로 판결할 수 있어요(무변론 판결).';
        r.basis = '민사소송법 제256조(답변서 제출 30일), 제257조(변론 없이 하는 판결)';
      } else if (subtype === 'provisional') {
        r.label = '가압류·가처분 결정(법원)';
        r.ifIgnore = '가압류·가처분은 재판 전에 재산을 임시로 묶어 두는 결정이에요. 결정이 틀렸다면 법원에 이의신청을 할 수 있어요. 상대에게 본 소송을 내라고 법원에 요청할 수도 있어요(제소명령).';
        r.basis = '민사집행법 제283조(가압류 이의신청), 제287조(본안의 제소명령)';
      }
    } else if (key === 'utility') {
      if (subtype === 'apartment') {
        r.label = '관리비 고지서';
        r.ifIgnore = '늦게 내면 단지 관리규약에 따라 연체료가 붙어요. 금액이 이상하면 관리사무소에 내역을 물어보세요.';
        r.basis = '공동주택관리법 제23조(관리비 등의 납부), 단지 관리규약';
        r.contacts = [['정부민원안내콜센터(관리비 민원 안내)', '110']];
      } else if (subtype === 'electric') {
        r.label = '전기요금 청구서';
        r.contacts = [['한국전력', '123']];
      } else if (subtype === 'telecom') {
        r.label = '통신요금 청구서';
      }
    } else if (key === 'admin') {
      if (subtype === 'fact_check') {
        r.label = '주민등록 사실조사 안내';
        r.ifIgnore = '조사에 응하지 않으면 주민등록이 직권으로 고쳐지거나 지워질 수 있어요(거주불명 등록 등). 과태료가 나올 수도 있어요.';
        r.basis = '주민등록법 제20조(사실조사와 직권조치), 제40조(과태료)';
      } else if (c.direction === 'receive') {
        r.label = '지원금 안내';
        r.ifIgnore = '신청 기간을 넘기면 지원을 못 받을 수 있어요.';
      } else {
        r.basis = '';
      }
    } else if (key === 'pension' && c.direction === 'receive') {
      r.label = '국민연금 안내';
      r.ifIgnore = '신청하지 않으면 받을 돈을 못 받을 수 있어요.';
    }
    const laws = citedLaws(text);
    if (laws.length && key !== 'smishing' && key !== 'notice') r.basis = r.basis ? `${r.basis} · 문서에 적힌 근거: ${laws.join(', ')}` : `문서에 적힌 근거: ${laws.join(', ')}`;
    if (r.basis && key !== 'smishing') r.basis += ` (${LAW_AS_OF}, 바뀔 수 있어요)`;
    return r;
  }

  const OVERDUE_RE = /독촉|\d\s*원\s*체납|체납\s*안내|체납\s*(?:액|된|중|하신|하셨|하였|보험료|금액|처분\s*(?:예고|예정))|미납\s*(?:액|된|하신|하셨|하였|금액|보험료|요금|상태)|연체\s*(?:중|된|액)|밀린/;

  /* ---------- 종합 ---------- */
  function analyze(raw, opts = {}) {
    const today = opts.today ? new Date(opts.today) : new Date();
    const t0 = dateOnly(today);
    const text = normalize(raw);
    if (!text) return null;
    const dates = extractDates(text, today);
    const amounts = extractAmounts(text);
    const phones = extractPhones(text);
    const urls = extractUrls(text);
    const scam = scamCheck(text, urls, phones);
    const type = detectType(text, scam, urls);
    const key = type.key;
    const direction = detectDirection(key, text, amounts);
    const subtype = detectSubtype(key, text);
    const stage = key === 'fine' && subtype === 'fine'
      ? (OVERDUE_RE.test(text) && !/사전\s*통지/.test(text) ? 'overdue' : /사전\s*통지|의견\s*(?:제출|진술)|부과\s*예정/.test(text) ? 'notice' : 'bill')
      : '';
    const sender = extractSender(text);
    const warnings = [];
    let deadline = pickDeadline(dates);
    let relativeDeadline = null;

    // 받은 날부터 세는 기한(지급명령 2주, 소장 30일, 범칙금 10일 등)
    const rel = text.match(/(?:송달\s*받은|송달된|받은|수령한|통지를\s*받은|통고(?:처분)?(?:서)?를?\s*받은)\s*날(?:로)?부터\s*(\d+)\s*(주일|주|일)\s*(?:이내|안에|내)/);
    let relDays = rel ? +rel[1] * (rel[2].startsWith('주') ? 7 : 1) : 0;
    if (!relDays && key === 'court' && subtype === 'payment_order') relDays = 14;
    if (!relDays && key === 'court' && subtype === 'complaint') relDays = 30;
    if (!relDays && key === 'fine' && subtype === 'penalty_ticket') relDays = 10;
    if (relDays && (key === 'court' || subtype === 'penalty_ticket' || !deadline)) {
      const what = key === 'court' ? (subtype === 'complaint' ? '답변서 마감' : '이의신청 마감') : '마감';
      relativeDeadline = { days: relDays, from: '서류를 받은 날', text: `서류를 받은 날부터 ${relDays % 7 === 0 ? relDays / 7 + '주' : relDays + '일'} 안` };
      const got = dates.find(d => d.label === '받은 날');
      if (got) {
        const dd = addDays(got.date, relDays);
        deadline = { date: dd, dday: daysBetween(dd, t0), label: `${what}(받은 날+${relDays}일, 받은 날 기준)` };
      } else {
        // 발송일만 있으면 마감을 단정하지 않아요(실제 받은 날은 더 늦어요)
        if (key === 'court' || subtype === 'penalty_ticket') deadline = null;
        if (dates.some(d => d.label === '보낸 날')) warnings.push(`기한은 보낸 날이 아니라 서류를 받은 날부터 세요. 받은 날짜를 적어 두세요.`);
      }
    }

    // 집 계약: 만료일로 법이 정한 기한 계산
    let leaseInfo = null;
    if (key === 'lease') {
      const end = dates.find(d => d.label === '계약 끝나는 날' && d.dday > 0);
      if (end) {
        const twoBefore = addMonths(end.date, -2), sixBefore = addMonths(end.date, -6);
        leaseInfo = { end: end.date, twoBefore, sixBefore };
        if (subtype === 'renewal') {
          if (t0 <= twoBefore) {
            const asked = deadline && deadline.label !== '계약 끝나는 날' ? deadline : null;
            if (!asked || dateOnly(asked.date) > twoBefore) {
              leaseInfo.askedBy = asked ? asked.date : null;
              deadline = { date: twoBefore, dday: daysBetween(twoBefore, t0), label: '세입자가 알릴 마감(계약 끝나기 2개월 전)' };
            }
          } else {
            warnings.push('계약 끝나기까지 2개월이 안 남았어요. 집주인이 6개월~2개월 전 사이에 아무 말도 안 했다면 계약이 저절로 이어졌을 수 있어요.');
            if (deadline && deadline.label === '계약 끝나는 날') deadline = null;
          }
          if (t0 < sixBefore) leaseInfo.early = true;
        }
      }
      if (deadline && deadline.label === '계약 끝나는 날') deadline = null;
      // 해지 통보의 '집 비우라는 날'은 마감으로 내세우지 않아요(일방 해지는 원칙적으로 안 돼요)
      if (subtype === 'termination') deadline = null;
    }

    // 문서의 요일이 달력과 다를 때
    for (const d of dates) if (d.weekdayMismatch) {
      warnings.push(`문서에는 ${d.date.getMonth() + 1}월 ${d.date.getDate()}일이 ${d.weekdayMismatch.written}요일로 적혀 있지만, 달력으로는 ${d.weekdayMismatch.actual}요일이에요. 날짜를 보낸 곳에 확인하세요.`);
      break;
    }

    if (deadline && deadline.label === '날짜') deadline.label = direction === 'receive' ? '신청 마감' : '마감';
    const amount = pickAmount(amounts, direction);
    const terms = findTerms(text);
    const diff = difficulty(text, terms);
    const plainSentences = key === 'smishing' ? [] : extractActions(text);
    const T = TYPES[key];
    const R = refine(key, subtype, text, T, { direction, stage });
    const ctx = { key, subtype, direction, stage, deadline, amount, amounts, dates, scam, text, leaseInfo, relativeDeadline, T, R };
    const actions = personalActions(ctx);
    let summary = makeSummary(ctx, sender);
    if (deadline && deadline.dday < 0 && key !== 'smishing' && key !== 'notice') summary += ` 마감일(${deadline.date.getMonth() + 1}월 ${deadline.date.getDate()}일)이 이미 지났어요. 보낸 곳에 바로 확인하세요.`;
    let ifIgnore = R.ifIgnore;
    if (key === 'checkup' && /금식/.test(text)) ifIgnore += ' 금식 시간은 검진기관 안내를 먼저 따르세요.';

    scam.advice = scamAdvice(scam, key);
    let caution = makeCaution(ctx);
    if (warnings.length && !caution) caution = warnings[0];

    // 가족에게 물어볼 질문
    const ask = [];
    if (deadline) ask.push(`${fmtShort(deadline.date)}까지 꼭 해야 하는 게 맞는지`);
    if (amount) ask.push(`${josa(amount.text, '이', '가')} 맞는 금액인지`);
    if (scam.level !== 'low') ask.push('이 문자가 진짜인지');
    if (!ask.length) ask.push('내가 따로 해야 할 일이 있는지');

    const result = {
      engine: 'local',
      text,
      type: { key, label: R.label },
      direction,
      subtype,
      stage,
      sender,
      summary,
      caution,
      warnings,
      deadline: deadline ? { iso: isoDate(deadline.date), text: fmtDate(deadline.date), dday: deadline.dday, ddayText: ddayText(deadline.dday), label: deadline.label } : null,
      relativeDeadline,
      dates: dates.map(d => ({ iso: isoDate(d.date), text: fmtDate(d.date), label: d.label, dday: d.dday, isDeadline: d.isDeadline })),
      amount: amount ? { value: amount.value, text: amount.text, label: amount.label } : null,
      amounts: amounts.map(a => ({ value: a.value, text: a.text, label: a.label })),
      actions,
      plainSentences,
      ifIgnore,
      basis: R.basis,
      contacts: mergeContacts(phones, R.contacts, scam.level),
      urls,
      terms: terms.slice(0, 10),
      scam,
      difficulty: diff,
      ask
    };
    result.faq = localFaq(result);
    return result;
  }

  function makeCaution(c) {
    const { key, subtype, direction, scam } = c;
    if (key === 'smishing') return null;
    if (scam.maybeReal) return scam.advice;
    if (key === 'court') return '법원 서류는 기한을 놓치면 되돌리기 어려워요. 결정하기 전에 법원이나 대한법률구조공단(132)에 꼭 확인하세요.';
    if (key === 'lease' && subtype === 'termination') return '집을 비우라는 말에 바로 따르지 마세요. 대한법률구조공단(132)에 먼저 상담하세요.';
    if (key === 'lease') return '집 계약은 큰돈이 걸려 있어요. 답하기 전에 계약서를 다시 보고, 헷갈리면 132에 물어보세요.';
    if (key === 'fine') return '돈을 내기 전에 위반 날짜·장소가 맞는지, 보낸 기관이 맞는지 확인하세요.';
    if (direction === 'receive') return '돌려받는 돈은 공식 누리집이나 기관 창구에서만 신청하세요. 문자 링크에 계좌번호를 넣지 마세요.';
    if (direction === 'pay' && ['tax', 'health_ins', 'pension', 'utility'].includes(key)) return '돈을 내기 전에 금액과 보낸 곳이 맞는지 확인하세요.';
    return null;
  }

  function makeSummary(c, sender) {
    const { key, subtype, direction, stage, deadline, amount, amounts, scam, relativeDeadline, text } = c;
    const when = deadline && deadline.dday >= 0 ? fmtShort(deadline.date) + '까지' : '';
    const amt = amount ? amount.text : '';
    const find = label => amounts.find(a => a.label === label);
    const obj = w => josa(w, '을', '를');
    if (key === 'smishing') {
      return scam.level === 'high'
        ? '사기(스미싱·피싱) 문자일 가능성이 높아요. 링크를 누르거나 돈을 보내지 마세요.'
        : '사기일 수도 있는 문자예요. 링크를 누르지 말고 보낸 곳에 직접 확인하세요.';
    }
    if (key === 'notice') {
      const what = subtype === 'delivery' ? '택배가 도착했다는' : subtype === 'bank' ? '통장·카드를 쓴 내역을 알려 주는' : subtype === 'auth' ? '인증번호를 알려 주는' : '';
      return `${what ? what + ' ' : ''}알림 문자예요. 사기 신호는 찾지 못했어요.`;
    }
    if (direction === 'receive') {
      const got = find('돌려받을 돈') || find('받을 수 있는 돈');
      const head = got ? `${obj(got.text)} 받을 수 있다는 안내예요.` : (key === 'tax' ? '낸 세금 일부를 돌려받을 수 있다는 안내예요.' : '돈이나 지원을 받을 수 있다는 안내예요.');
      return `${head} ${when ? when + ' 신청해야 받아요.' : '받으려면 신청이 필요한지 확인하세요.'}`;
    }
    if (key === 'fine') {
      if (subtype === 'penalty_ticket') return `교통 범칙금${amt ? ' ' + obj(amt) : '을'} 내라는 통고서예요. 받은 날부터 10일 안에 내세요.`;
      if (stage === 'notice') {
        const full = find('과태료') || amount;
        const cut = find('미리 내면(감경)');
        const head = `과태료${full ? ' ' + josa(full.text, '이', '가') : '가'} 매겨질 예정이라는 안내예요.`;
        if (cut && when) return `${head} ${when} 미리 내면 ${josaRo(cut.text)} 줄어요.`;
        return `${head} ${when ? when + ' 의견을 내거나 미리 낼 수 있어요.' : '의견을 내거나 미리 낼 수 있어요.'}`;
      }
      return `과태료${amt ? ' ' + obj(amt) : '를'} 내라는 ${stage === 'overdue' ? '독촉장이에요' : '안내예요'}.${when ? ' ' + when + ' 내세요.' : ''}`;
    }
    if (key === 'court') {
      if (subtype === 'payment_order') return `법원이 "돈을 갚으라"고 보낸 지급명령이에요. ${deadline ? when + ' 이의신청할 수 있어요.' : '서류를 받은 날부터 2주 안에 이의신청할 수 있어요.'}`;
      if (subtype === 'complaint') return `누군가 나를 상대로 법원에 소송을 냈다는 서류예요. ${deadline ? when + ' 답변서를 내야 해요.' : '받은 날부터 30일 안에 답변서를 내야 해요.'}`;
      if (subtype === 'provisional') return '법원이 내 재산을 임시로 묶어 두는 결정이에요. 틀렸다면 법원에 이의신청할 수 있어요.';
      return `법원에서 보낸 서류예요. ${relativeDeadline ? relativeDeadline.text + '에 할 일이 있어요.' : '서류에 적힌 기한을 꼭 확인하세요.'}`;
    }
    if (key === 'lease') {
      if (subtype === 'termination') return '집주인이 계약을 끝내겠다고 알린 통지예요. 바로 따르지 말고 먼저 상담하세요.';
      if (subtype === 'arrears') return `밀린 월세를 내지 않으면 계약을 끝내겠다는 통지예요.${when ? ' ' + when + ' 내야 해요.' : ''}`;
      return `집주인이 계약을 이어 갈지 묻는 안내예요.${when ? ' ' + when + ' 답해야 해요.' : ''}`;
    }
    if (direction === 'pay') {
      let what = '';
      if (key === 'tax') what = (text.match(/자동차세|재산세|주민세|종합소득세|지방소득세|부가가치세|취득세/) || ['세금'])[0];
      else if (key === 'health_ins') what = '건강보험료';
      else if (key === 'pension') what = '국민연금 보험료';
      else if (key === 'utility') what = subtype === 'apartment' ? '관리비' : subtype === 'electric' ? '전기요금' : subtype === 'gas' ? '가스요금' : subtype === 'water' ? '수도요금' : subtype === 'telecom' ? '통신요금' : '요금';
      else what = '돈';
      const overdue = OVERDUE_RE.test(text) && key !== 'utility';
      const doc = key === 'tax' ? '고지서' : key === 'utility' ? (subtype === 'apartment' ? '고지서' : '청구서') : overdue ? '독촉장' : '안내';
      const head = `${overdue ? '밀린 ' : ''}${what}${amt ? ' ' + obj(amt) : (hasBatchim(what) ? '을' : '를')} 내라는 ${doc}${hasBatchim(doc) ? '이에요' : '예요'}.`;
      return `${head}${when ? ' ' + when + ' 내세요.' : ''}`;
    }
    if (key === 'checkup') return `건강검진을 받으라는 안내예요.${when ? ' ' + when + ' 받으세요.' : ''}`;
    if (key === 'admin' && subtype === 'fact_check') return `주민등록 주소에 실제로 사는지 확인하는 조사예요.${when ? ' ' + when + ' 조사에 참여하세요.' : ''}`;
    if (key === 'school') return `${sender ? josa(sender, '이', '가') + ' 보낸' : '학교·어린이집에서 보낸'} 안내예요.${when ? ' ' + when + (/회신/.test(text) ? ' 답을 보내세요.' : ' 할 일을 확인하세요.') : ''}`;
    if (key === 'medical') return '약 먹는 방법과 주의할 점을 알려 주는 안내예요.';
    const label = c.R.label;
    const who = sender ? josa(sender, '이', '가') + ' 보낸 ' : '';
    return `${who}${label}${hasBatchim(label) ? '이에요' : '예요'}.${when ? ' ' + when + ' 할 일이 있는지 확인하세요.' : ''}`;
  }

  function personalActions(c) {
    const { key, subtype, direction, stage, deadline, amount, amounts, dates, text, leaseInfo, relativeDeadline, T, scam } = c;
    const when = deadline && deadline.dday >= 0 ? fmtShort(deadline.date) + '까지' : '';
    const find = label => amounts.find(a => a.label === label);
    const obj = w => josa(w, '을', '를');
    const out = [];
    if (key === 'smishing') {
      if (/가족인 척/.test(scam.reasons.join(' '))) return [
        '돈을 보내거나 상품권을 사기 전에, 가족의 원래 번호로 직접 전화해 확인하세요.',
        '인증번호·비밀번호·신분증 사진은 가족이라도 문자로 알려 주지 마세요.',
        '이미 돈을 보냈다면 바로 112와 금융회사에 지급정지를 요청하세요.'
      ];
      if (scam.prosecutor) return [
        '문자 속 링크와 번호는 쓰지 마세요. 검찰·법원은 문자로 돈이나 앱 설치를 요구하지 않아요.',
        '걱정되면 112에 전화해 진짜인지 물어보세요.',
        '이미 돈을 보냈다면 바로 112와 금융회사에 지급정지를 요청하세요.'
      ];
      return T.defaultActions.slice();
    }
    if (key === 'notice') return T.defaultActions.slice();
    if (direction === 'receive') {
      out.push(`${when ? when + ' ' : ''}문서에 적힌 방법으로 신청하세요.${/홈택스/.test(text) ? ' 홈택스나 세무서에서 할 수 있어요.' : ''}`);
      out.push('계좌번호는 공식 누리집이나 기관 창구에서만 넣으세요. 문자 링크로는 넣지 마세요.');
      const got = find('돌려받을 돈') || find('받을 수 있는 돈');
      if (got) out.push(`받을 금액이 ${josa(got.text, '이', '가')} 맞는지 보낸 기관에 확인하세요.`);
      return out.slice(0, 4);
    }
    if (key === 'fine') {
      const viol = dates.find(d => d.label === '위반한 날');
      out.push(viol ? `위반한 날짜(${viol.date.getMonth() + 1}월 ${viol.date.getDate()}일)와 장소가 맞는지 먼저 확인하세요.` : '적힌 위반 내용이 맞는지 먼저 확인하세요.');
      if (subtype === 'penalty_ticket') {
        out.push(`맞다면 통고서를 받은 날부터 10일 안에${amount ? ' ' + obj(amount.text) : ''} 내세요. 범칙금은 미리 낸다고 깎아 주지 않아요.`);
        out.push('억울하면 범칙금을 내지 말고 즉결심판에서 다툴 수 있어요. 통고서를 보낸 경찰서에 먼저 물어보세요.');
      } else if (stage === 'notice') {
        const cut = find('미리 내면(감경)');
        const full = find('과태료') || find('내야 할 돈');
        if (cut && when) out.push(`맞다면 ${when} ${obj(cut.text)} 내세요.${full ? ` 원래 ${full.text}에서 20% 깎인 금액이에요.` : ''}`);
        else if (when) out.push(`맞다면 ${when} 미리 내세요. 20%까지 깎아 줘요.`);
        else out.push('맞다면 의견을 낼 수 있는 마감일 안에 미리 내세요. 20%까지 깎아 줘요.');
        out.push(`억울하면 ${when || '마감일 안에'} 의견을 내세요. 사진·영수증 같은 증거가 있으면 함께 내세요.`);
      } else {
        out.push(`${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : ''}내세요.`.trim());
        if (scam.maybeReal) out.push('문서 속 계좌로 바로 보내지 말고, 보낸 기관 대표번호로 진짜인지 먼저 확인하세요.');
        out.push('형편이 어려우면 나눠 내거나 미룰 수 있는지 보낸 기관에 물어보세요.');
      }
      return out.slice(0, 4);
    }
    if (['tax', 'health_ins', 'pension', 'utility'].includes(key) || (key === 'general' && direction === 'pay')) {
      const via = key === 'tax' ? '위택스·홈택스·은행 앱' : key === 'utility' && subtype === 'apartment' ? '은행 앱이나 자동이체' : '은행 앱, 가상계좌, 자동이체';
      out.push(`${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : ''}내세요. ${josaRo(via)} 낼 수 있어요.`.replace(/^\s+/, ''));
      if (scam.maybeReal) out.push('문서 속 계좌로 바로 보내지 말고, 기관 대표번호로 진짜인지 먼저 확인하세요.');
      const late = find('마감 지나면');
      if (late && amount && late.value > amount.value) out.push(`마감을 넘기면 ${josaRo(late.text)} ${(late.value - amount.value).toLocaleString('ko-KR')}원 더 내야 해요.`);
      if (key === 'utility' && subtype === 'apartment') {
        if (/장기수선충당금/.test(text)) out.push('장기수선충당금은 집주인이 낼 몫이에요. 세입자라면 이사 나갈 때 돌려받을 수 있는지 집주인에게 물어보세요.');
        out.push('금액이 평소와 많이 다르면 관리사무소에 내역을 물어보세요.');
      } else if (key === 'pension') {
        out.push('형편이 어려우면 국민연금공단(1355)에 납부예외나 나눠 내기를 물어보세요.');
      } else if (key === 'health_ins') {
        out.push('형편이 어려우면 국민건강보험공단(1577-1000)에 나눠 내기를 물어보세요.');
      } else {
        out.push(T.defaultActions[0]);
        if (!late) out.push(T.defaultActions[2]);
      }
      return out.filter(Boolean).slice(0, 4);
    }
    if (key === 'lease') {
      if (subtype === 'termination') {
        out.push('바로 집을 비우겠다고 답하지 마세요. 계약 기간이 남았으면 집주인 혼자 계약을 끝낼 수 없는 게 원칙이에요.');
        out.push('집주인이 계약을 안 이어 가려면 끝나기 6개월~2개월 전에 알려야 해요. 그때 연락이 없었다면 계약이 저절로 이어졌을 수 있어요.');
        out.push('보증금을 돌려받기 전에는 이사하거나 주소를 옮기지 마세요. 보증금을 지킬 힘이 약해질 수 있어요.');
        out.push('대한법률구조공단(132)에 무료로 상담하세요.');
        return out;
      }
      if (subtype === 'arrears') {
        out.push(`${when ? when + ' ' : ''}밀린 월세를 내거나, 집주인과 낼 날짜를 다시 정하세요. 문자로 남기세요.`);
        out.push('밀린 금액이 맞는지 통장 기록으로 확인하세요.');
        out.push('나가라는 말이 이어지면 대한법률구조공단(132)에 상담하세요.');
        return out;
      }
      out.push(`${when ? when + ' ' : ''}계약을 이어 갈지 정해서 집주인에게 알리세요. 문자로 보내면 기록이 남아요.`);
      if (leaseInfo && leaseInfo.askedBy) out.push(`집주인은 ${fmtShort(leaseInfo.askedBy)}까지 답을 달라고 했어요. 법이 정한 마감은 그보다 빨라요.`);
      if (leaseInfo && leaseInfo.early) out.push(`갱신 요구는 계약 끝나기 6개월 전(${fmtShort(leaseInfo.sixBefore)})부터 할 수 있어요.`);
      const dep = find('보증금');
      const up = find('올려 달라는 금액');
      if (dep && up) {
        const inc = up.value > dep.value ? up.value - dep.value : up.value;
        const pct = Math.round(inc / dep.value * 1000) / 10;
        const incText = wonText(inc);
        out.push(pct <= 5
          ? `올려 달라는 금액은 ${josaRo(incText)} 보증금의 ${pct}%예요. 갱신요구권을 쓸 때 법이 정한 상한(5%) 안이에요.`
          : `올려 달라는 금액은 ${josaRo(incText)} 보증금의 ${pct}%예요. 갱신요구권을 쓰면 5%를 넘게 올릴 수 없어요.`);
      } else out.push(T.defaultActions[2]);
      if (leaseInfo) out.push(`계약은 ${fmtShort(leaseInfo.end)}에 끝나요. 이사할 거라면 보증금 돌려받을 날짜를 미리 정하세요.`);
      return out.slice(0, 4);
    }
    if (key === 'court') {
      const ddl = when || (relativeDeadline ? relativeDeadline.text + '에' : '기한 안에');
      if (subtype === 'payment_order') {
        out.push('서류를 받은 날짜를 적어 두세요. 기한은 그날부터 세요.');
        out.push(`${ddl} 이의신청할지 정하세요. 모르는 빚이거나 금액이 틀리면 꼭 이의신청서를 내세요.`);
      } else if (subtype === 'complaint') {
        out.push('소장을 받은 날짜를 적어 두세요. 기한은 그날부터 세요.');
        out.push(`${ddl} 답변서를 법원에 내세요. 상대 말이 틀린 부분을 적으면 돼요.`);
      } else if (subtype === 'provisional') {
        out.push('어떤 재산(통장, 집 등)이 묶였는지 확인하세요.');
        out.push('모르는 빚이면 법원에 이의신청할 수 있어요. 먼저 상담하세요.');
      } else {
        out.push(T.defaultActions[0]);
        out.push(T.defaultActions[1]);
      }
      out.push('어려우면 대한법률구조공단(132)에서 무료로 상담받으세요.');
      return out;
    }
    if (key === 'checkup') {
      out.push(`${when ? when + ' ' : ''}검진을 받으세요. 가까운 검진기관에 전화로 먼저 예약하세요.`);
      const nine = text.match(/전날\s*(저녁|밤)\s*(\d{1,2})\s*시/);
      if (/금식/.test(text)) out.push(nine ? `검진 전날 ${nine[1]} ${nine[2]}시 뒤로는 아무것도 먹지 마세요. 검진기관 안내를 먼저 따르세요.` : '금식 시간은 검진기관 안내를 따르세요.');
      if (/신분증/.test(text)) out.push('신분증을 꼭 챙겨 가세요.');
      out.push('먹는 약이 있으면 검사 날 먹어도 되는지 검진기관에 물어보세요.');
      return out.slice(0, 4);
    }
    if (key === 'admin' && subtype === 'fact_check') {
      out.push(`${when ? when + ' ' : ''}사실조사에 참여하세요. 방문이나 문서에 적힌 방법으로 하면 돼요.`);
      out.push('지금 사는 곳과 주민등록 주소가 같은지 확인하세요.');
      out.push('다르면 주민센터에 전입신고를 하세요.');
      return out;
    }
    if (key === 'school' && /회신/.test(text)) {
      out.push(`${when ? when + ' ' : ''}회신서를 보내세요.`);
      out.push(T.defaultActions[1]);
      return out;
    }
    if (when) out.push(`${when} 할 일을 아래 '문장별 쉬운 말'에서 확인하세요.`);
    out.push(...T.defaultActions);
    return out.filter(Boolean).slice(0, 4);
  }

  /* ---------- 빠른 질문 답(로컬) ---------- */
  function localFaq(r) {
    const faq = [];
    const k = r.type.key;
    faq.push({ q: '안 하면 어떻게 돼요?', a: r.ifIgnore });
    faq.push({
      q: '진짜 보낸 거 맞아요?',
      a: r.scam.level === 'high' ? '사기일 가능성이 높아요. ' + r.scam.advice
        : r.scam.level === 'mid' ? r.scam.advice
          : '사기 신호는 찾지 못했어요. 그래도 문서 속 번호 말고, 보낸 기관 대표번호로 확인하면 가장 안전해요.'
    });
    const safe = r.contacts.filter(c => !c.warn && c.number);
    faq.push({ q: '어디에 물어보면 돼요?', a: safe.length ? safe.slice(0, 3).map(c => `${c.name} ${c.number}`).join(', ') + '에 물어보세요.' : '문서를 보낸 곳에 물어보세요. 모르면 정부민원안내콜센터(110)에 물어보세요.' });
    if (r.direction === 'pay') {
      const a = {
        health_ins: '형편이 어려우면 나눠 내기(분할납부)를 신청할 수 있어요. 국민건강보험공단(1577-1000)에 물어보세요.',
        pension: '형편이 어려우면 납부예외나 나눠 내기를 물어볼 수 있어요. 국민연금공단(1355)에 물어보세요.',
        tax: '사정에 따라 미루거나 나눠 내는 제도가 있어요. 고지서에 적힌 담당 부서에 물어보세요.',
        fine: r.subtype === 'penalty_ticket' ? '나눠 낼 수 있는지는 통고서를 보낸 경찰서에 물어보세요.' : '형편이 어려우면 나눠 내거나 미룰 수 있는 경우가 있어요. 보낸 기관에 물어보세요.',
        utility: r.subtype === 'apartment' ? '관리사무소에 나눠 낼 수 있는지 물어보세요.' : '요금 회사 고객센터에 나눠 낼 수 있는지 물어보세요.'
      }[k] || '나눠 낼 수 있는지는 보낸 곳에 물어보세요.';
      faq.push({ q: '나눠서 낼 수 있어요?', a });
    }
    return faq;
  }

  function isoDate(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function mergeContacts(phones, typeContacts, scamLevel) {
    const list = [];
    // 사기 의심이면 문서 속 번호는 '확인용'으로 내리고 공식 번호를 위로
    const fromDoc = phones.map(p => ({ name: p.name || (p.mobile ? '문서에 적힌 휴대폰 번호' : '문서에 적힌 번호'), number: p.number, fromDoc: true, mobile: p.mobile }));
    const official = typeContacts.map(([name, number]) => ({ name, number, fromDoc: false }));
    if (scamLevel === 'high') return official.concat(fromDoc.filter(c => !official.some(o => o.number === c.number)).map(c => ({ ...c, warn: true })));
    for (const c of fromDoc.concat(official)) {
      const same = list.find(x => x.number === c.number);
      if (!same) list.push(c);
      else if (!c.fromDoc && same.fromDoc && /^문서에 적힌/.test(same.name)) Object.assign(same, { name: c.name });
    }
    return list.slice(0, 5);
  }

  /* ---------- 캘린더 파일 ---------- */
  function makeICS(title, isoDay, note) {
    const d = isoDay.replace(/-/g, '');
    const next = new Date(isoDay + 'T00:00:00'); next.setDate(next.getDate() + 1);
    const d2 = isoDate(next).replace(/-/g, '');
    const esc = s => String(s).replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//pureojum//KO', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      `UID:${d}-${Math.random().toString(36).slice(2)}@pureojum`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${d2}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(note || '')}`,
      'BEGIN:VALARM', 'TRIGGER:-P1DT-9H', 'ACTION:DISPLAY', `DESCRIPTION:${esc('내일 마감: ' + title)}`, 'END:VALARM',
      'BEGIN:VALARM', 'TRIGGER:-P3DT-9H', 'ACTION:DISPLAY', `DESCRIPTION:${esc('3일 남음: ' + title)}`, 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
  }

  const api = { josaRo, analyze, normalize, extractDates, extractAmounts, extractPhones, extractUrls, extractSender, scamCheck, findTerms, plainify, splitSentences, maskPersonal, unsupported, makeICS, TYPES, fmtDate, fmtShort, ddayText, isoDate, josa, hasBatchim, wonText, parseKoreanNumber, LAW_AS_OF };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PureoEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
