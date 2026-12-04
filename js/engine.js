/* 풀어줌 로컬 분석기
 * 인터넷 연결이나 외부 AI 없이 브라우저 안에서 바로 돌아가는 1차 분석기.
 * 날짜·금액·전화번호·링크를 뽑고, 문서 종류를 가리고, 사기 신호를 점수로 매기고,
 * 공문서 말투를 쉬운 말투로 바꿔요. 외부 AI 결과가 오면 그 위에 덧입혀요. */
(function (root) {
  const G = (typeof module !== 'undefined' && module.exports)
    ? require('./glossary.js')
    : root.PureoGlossary;

  const DAY = 24 * 60 * 60 * 1000;
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

  /* ---------- 문서 종류 ---------- */
  const TYPES = {
    smishing: {
      label: '수상한 문자',
      keys: ['택배', '반송', '주소지', '주소 불일치', '확인 바랍니다', '클릭', '링크', '정지 예정', '해외결제', '결제완료', '승인', '부고', '청첩장', '폰 고장', '액정', '문화상품권', '[국외발신]', '[Web발신]', '안전계좌', '본인 확인'],
      ifIgnore: '문자 속 링크를 누르거나 앱을 깔지 않으면 피해는 생기지 않아요. 링크를 누르면 휴대폰이 해킹돼 돈이 빠져나가거나 소액결제가 될 수 있어요.',
      basis: '경찰청·한국인터넷진흥원 스미싱 예방 수칙',
      contacts: [['불법스팸·스미싱 신고(한국인터넷진흥원)', '118'], ['경찰 사이버범죄 신고', '182'], ['금융감독원(돈이 빠져나갔을 때)', '1332']],
      defaultActions: ['링크를 누르지 말고, 답장도 하지 마세요.', '진짜인지 궁금하면 문자 속 번호가 아니라 그 회사·기관 대표번호로 직접 전화해 확인하세요.', '이미 눌렀다면 118에 전화해 도움을 받으세요.']
    },
    fine: {
      label: '과태료·범칙금 통지서',
      keys: ['과태료', '범칙금', '위반', '사전통지', '의견진술', '의견제출', '주정차', '속도', '단속', '무인', '신호', '버스전용', '감경', '자진납부', '질서위반행위'],
      ifIgnore: '마감일까지 안 내면 과태료에 3%가 더 붙고, 그 뒤 한 달마다 1.2%씩(최대 60개월) 더 붙어요. 오래 밀리면 차나 통장이 압류될 수 있어요. 반대로 의견제출 기한 안에 스스로 내면 보통 20%까지 깎아 줘요.',
      basis: '질서위반행위규제법 제24조(가산금), 같은 법 시행령 제5조(자진납부 감경)',
      contacts: [['정부민원안내콜센터', '110'], ['이파인(교통 과태료 조회)', '182']],
      defaultActions: ['위반한 날짜·장소가 맞는지 먼저 확인하세요.', '맞으면 의견제출 기한 안에 내서 감경(최대 20%)을 받으세요.', '억울하면 기한 안에 의견을 내세요(사진·영수증 같은 증거와 함께).']
    },
    tax: {
      label: '세금 고지서',
      keys: ['지방세', '재산세', '자동차세', '주민세', '국세', '종합소득세', '부가가치세', '세액', '위택스', '홈택스', '세무서', '과세', '납세자', '세목', '가산세', '취득세'],
      ifIgnore: '마감일이 지나면 늦게 낸 만큼 가산세가 붙고, 계속 밀리면 독촉장이 오고 재산이 압류될 수 있어요.',
      basis: '국세기본법·지방세기본법 납부지연가산세 규정',
      contacts: [['위택스(지방세)', '110'], ['국세상담센터', '126']],
      defaultActions: ['세금 종류와 금액이 맞는지 확인하세요.', '마감일 전에 위택스·홈택스·은행 앱이나 가상계좌로 내세요.', '금액이 이상하면 고지서에 적힌 담당 부서에 물어보세요.']
    },
    health_ins: {
      label: '건강보험료·연금 안내',
      keys: ['국민건강보험', '건강보험료', '장기요양', '국민연금', '연금보험료', '피부양자', '지역가입자', '직장가입자', '보험료', '건강보험공단', '자격'],
      ifIgnore: '늦게 내면 연체금이 붙고, 오래 밀리면 병원비 혜택(보험급여)이 막히거나 재산이 압류될 수 있어요. 형편이 어려우면 나눠 내기(분할납부)를 신청할 수 있어요.',
      basis: '국민건강보험법 제80조(연체금), 제53조(급여 제한)',
      contacts: [['국민건강보험공단', '1577-1000'], ['국민연금공단', '1355']],
      defaultActions: ['보험료 금액과 내는 달을 확인하세요.', '마감일 전에 내거나 자동이체를 신청하세요.', '갑자기 많이 나왔으면 공단에 이유를 물어보세요(소득·재산 변동 때문일 수 있어요).']
    },
    checkup: {
      label: '건강검진 안내',
      keys: ['건강검진', '검진', '수검', '암검진', '검진기관', '문진표', '일반건강검진'],
      ifIgnore: '검진 기간(보통 그 해 12월 31일까지)이 지나면 그 해 무료 검진 기회가 사라져요.',
      basis: '국민건강보험법 제52조(건강검진)',
      contacts: [['국민건강보험공단', '1577-1000']],
      defaultActions: ['검진 대상인 항목(일반·암검진)을 확인하세요.', '가까운 검진기관에 전화로 예약하세요.', '검진 전날 밤부터 금식하세요(물은 조금 괜찮아요).']
    },
    lease: {
      label: '집 계약(임대차) 안내',
      keys: ['임대인', '임차인', '임대차', '보증금', '계약갱신', '묵시적', '월세', '전세', '만료', '갱신요구', '차임', '중개'],
      ifIgnore: '계약 끝나기 6개월~2개월 전 사이에 아무 말도 안 하면 같은 조건으로 2년이 저절로 연장돼요(묵시적 갱신). 이렇게 연장된 뒤에도 세입자는 언제든 계약을 끝내겠다고 알릴 수 있고, 3개월 뒤 효력이 생겨요.',
      basis: '주택임대차보호법 제6조, 제6조의2',
      contacts: [['대한법률구조공단', '132'], ['주택임대차분쟁조정위원회', '132']],
      defaultActions: ['계약 끝나는 날짜를 확인하세요.', '연장할지, 끝낼지 정해서 집주인에게 문자로 남겨 두세요(기록이 남게).', '보증금·월세를 올려 달라는 내용이면 5%를 넘는지 확인하세요(갱신요구권 쓸 때 상한).']
    },
    court: {
      label: '법원·독촉 서류',
      keys: ['법원', '지급명령', '소장', '송달', '채권자', '채무자', '이의신청', '답변서', '사건번호', '독촉', '전자소송', '변론기일', '판결'],
      ifIgnore: '지급명령은 받은 날부터 2주 안에 이의신청을 하지 않으면 확정돼서, 판결처럼 재산 압류에 쓰일 수 있어요. 내용이 틀렸다면 꼭 기한 안에 이의신청서를 내세요.',
      basis: '민사소송법 제470조, 제474조',
      contacts: [['대한법률구조공단(무료 법률상담)', '132']],
      defaultActions: ['서류를 받은 날짜를 적어 두세요(기한이 그날부터 세져요).', '내용이 맞는지, 모르는 빚인지 확인하세요.', '틀렸다면 기한 안에 이의신청서를 법원에 내고, 어려우면 132에 무료 상담을 받으세요.']
    },
    utility: {
      label: '공과금·관리비 청구서',
      keys: ['관리비', '전기요금', '가스요금', '수도요금', '한국전력', '도시가스', '통신요금', '사용량', '검침', '요금'],
      ifIgnore: '늦게 내면 연체료가 붙고, 오래 밀리면 전기·가스·수도 공급이 제한될 수 있어요.',
      basis: '각 공급사 기본공급약관',
      contacts: [['한국전력', '123'], ['수도 고장·요금(지역 상수도)', '121']],
      defaultActions: ['이번 달 금액이 평소와 비슷한지 보세요.', '마감일 전에 내거나 자동이체를 신청하세요.', '갑자기 많이 나왔으면 누수·검침 오류일 수 있으니 문의하세요.']
    },
    admin: {
      label: '주민센터·행정 안내',
      keys: ['주민등록', '전입', '사실조사', '주민센터', '행정복지센터', '정부24', '지원금', '바우처', '신청기간', '구비서류', '민원'],
      ifIgnore: '신청 기간을 넘기면 지원을 못 받거나, 신고를 안 하면 과태료가 나올 수 있어요.',
      basis: '주민등록법 등 관계 법령',
      contacts: [['정부민원안내콜센터', '110']],
      defaultActions: ['나에게 해당하는 내용인지 확인하세요.', '필요한 서류와 신청 기간을 확인하세요.', '정부24 앱이나 가까운 주민센터에서 신청하세요.']
    },
    school: {
      label: '학교·어린이집 안내문',
      keys: ['가정통신문', '학부모', '학생', '어린이집', '유치원', '회신', '담임', '방과후', '수업', '등교', '하교'],
      ifIgnore: '회신 기한을 넘기면 신청이 안 되거나 아이가 활동에 빠질 수 있어요.',
      basis: '',
      contacts: [],
      defaultActions: ['답장(회신)이 필요한지 확인하세요.', '내야 할 돈이나 챙길 준비물이 있는지 보세요.', '기한 안에 회신서를 보내세요.']
    },
    medical: {
      label: '약·병원 안내',
      keys: ['처방', '복용', '식후', '식전', '캡슐', '투약', '약국', '진료', '내원', '용법', '용량', '부작용', '정제'],
      ifIgnore: '약을 정해진 대로 먹지 않으면 효과가 떨어지거나 부작용이 생길 수 있어요.',
      basis: '',
      contacts: [['의약품 상담(약학정보원은 온라인, 급할 땐 약국·병원)', '119']],
      defaultActions: ['언제, 몇 알, 몇 번 먹는지 확인하세요.', '같이 먹으면 안 되는 약이나 음식이 있는지 약사에게 물어보세요.', '이상한 증상이 생기면 약을 멈추고 병원에 연락하세요.']
    },
    general: {
      label: '안내문',
      keys: [],
      ifIgnore: '문서에 적힌 기한을 넘기면 불이익이 있을 수 있어요. 기한이 있는지 꼭 확인하세요.',
      basis: '',
      contacts: [['정부민원안내콜센터', '110']],
      defaultActions: ['누가 보냈는지 확인하세요.', '내가 해야 할 일과 기한이 있는지 찾아보세요.', '모르겠으면 보낸 곳 대표번호로 물어보세요.']
    }
  };

  /* ---------- 공식 도메인 / 단축 주소 ---------- */
  const OFFICIAL_DOMAINS = ['go.kr', 'gov.kr', 'nhis.or.kr', 'nps.or.kr', 'wetax.go.kr', 'hometax.go.kr', 'efine.go.kr', 'scourt.go.kr', 'ecfs.scourt.go.kr', 'epost.go.kr', 'kepco.co.kr', 'klac.or.kr', 'fss.or.kr', 'kisa.or.kr', 'police.go.kr', 'ac.kr', 'hs.kr', 'es.kr', 'ms.kr', 'sc.kr', 'kr.or.kr'];
  const SHORTENERS = ['bit.ly', 'han.gl', 'me2.do', 'url.kr', 'buly.kr', 'vo.la', 't.ly', 'tinyurl.com', 'is.gd', 'c11.kr', 'abit.ly', 'goo.gl', 'naver.me', 'zrr.kr', 'cutt.ly', 'shorturl.at', 'rb.gy', 'ow.ly', 'url.kr'];
  const BRAND_WORDS = ['국민건강보험', '건강보험공단', '국민연금', '경찰', '검찰', '법원', '국세청', '정부', '우체국', '택배', 'CJ대한통운', '한진', '롯데택배', '카드', '은행', '통신사', 'KT', 'SKT', 'LG U+', '쿠팡', '네이버', '카카오'];

  /* ---------- 도구 ---------- */
  function normalize(t) {
    return String(t || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[  -​　]/g, ' ')
      .replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  function hasBatchim(word) {
    const ch = String(word).trim().slice(-1);
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
    if (/[0-9]/.test(ch)) return '013678'.includes(ch); // 영,일,삼,육,칠,팔
    return false;
  }
  const josa = (w, a, b) => w + (hasBatchim(w) ? a : b);
  function josaRo(w) {
    const ch = String(w).trim().slice(-1); const code = ch.charCodeAt(0);
    const jong = (code >= 0xac00 && code <= 0xd7a3) ? (code - 0xac00) % 28 : (hasBatchim(w) ? 1 : 0);
    return w + (jong === 0 || jong === 8 ? '로' : '으로');
  }
  function dateOnly(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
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

  /* ---------- 날짜 ---------- */
  function extractDates(text, today) {
    const t0 = dateOnly(today);
    const out = [];
    const seen = new Set();
    const push = (y, m, d, idx, len) => {
      if (m < 1 || m > 12 || d < 1 || d > 31) return;
      const date = new Date(y, m - 1, d);
      if (date.getMonth() !== m - 1) return;
      const key = date.getTime() + ':' + idx;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ date, idx, len, raw: text.substr(idx, len) });
    };
    let m;
    const full = /(20\d{2}|\d{2})\s*(?:[.\-/]|년)\s*(\d{1,2})\s*(?:[.\-/]|월)\s*(\d{1,2})\s*(?:일|\.)?/g;
    const taken = [];
    while ((m = full.exec(text))) {
      let y = +m[1]; if (y < 100) y += 2000;
      if (m[1].length === 2 && /\d/.test(text[m.index - 1] || '')) continue;
      push(y, +m[2], +m[3], m.index, m[0].length);
      taken.push([m.index, m.index + m[0].length]);
    }
    const md = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/g;
    while ((m = md.exec(text))) {
      if (taken.some(([a, b]) => m.index >= a && m.index < b)) continue;
      let y = t0.getFullYear();
      const cand = new Date(y, +m[1] - 1, +m[2]);
      if (cand - t0 < -180 * DAY) y += 1; // 반년 넘게 지났으면 내년으로 봄
      push(y, +m[1], +m[2], m.index, m[0].length);
    }
    out.sort((a, b) => a.idx - b.idx);
    // 문맥 붙이기
    for (const d of out) {
      const ctx = around(text, d.idx, d.len, 26, 16);
      const after = text.slice(d.idx + d.len, d.idx + d.len + 14);
      const before = text.slice(Math.max(0, d.idx - 26), d.idx);
      const rangeEnd = /^\s*(?:\([^)]{1,3}\))?\s*[~∼\-–]\s*$/.test(text.slice(d.idx + d.len, d.idx + d.len + 6).replace(/\d.*/, ''));
      d.isRangeStart = rangeEnd;
      d.isRangeEnd = /[~∼–]\s*$/.test(before);
      d.isDeadline = /까지|기한|납기|마감|이내|만료|종료/.test(after + before.slice(-12)) || d.isRangeEnd;
      d.label = labelDate(ctx, before, after);
      d.dday = Math.round((dateOnly(d.date) - t0) / DAY);
    }
    return out;
  }
  function labelDate(ctx, before, after) {
    const near = before.slice(-16) + after;
    if (/의견\s*(?:제출|진술)/.test(near)) return '의견 내는 마감';
    if (/납부|납기|내실|입금|자진/.test(near)) return '돈 내는 마감';
    if (/만료|종료|계약/.test(near)) return '계약 끝나는 날';
    if (/검진/.test(near)) return '검진 마감';
    if (/회신|제출|신청|접수/.test(near)) return '신청·제출 마감';
    if (/위반|단속|일시|발생|적발/.test(before.slice(-14))) return '위반한 날';
    if (/발행|발송|작성|고지일|통지일|송달/.test(near)) return '보낸 날';
    if (/방문|예약|진료|일정/.test(near)) return '방문 날짜';
    return '날짜';
  }
  function pickDeadline(dates) {
    const ends = dates.filter(d => d.isDeadline && !d.isRangeStart && d.label !== '위반한 날' && d.label !== '보낸 날');
    if (!ends.length) return null;
    // 의견제출·돈 내기 마감이 여럿이면 가장 빠른 것(먼저 챙겨야 할 것)
    const future = ends.filter(d => d.dday >= 0).sort((a, b) => a.dday - b.dday);
    return future[0] || ends.sort((a, b) => b.dday - a.dday)[0];
  }
  function ddayText(n) {
    if (n === 0) return '오늘 마감';
    if (n > 0) return `D-${n}`;
    return `${-n}일 지남`;
  }

  /* ---------- 금액 ---------- */
  function extractAmounts(text) {
    const out = [];
    let m;
    const eok = /(\d+)\s*억\s*(?:(\d{1,3}(?:,\d{3})+|\d+)\s*만\s*)?원/g;
    while ((m = eok.exec(text))) {
      const n = +m[1] * 100000000 + (m[2] ? +m[2].replace(/,/g, '') * 10000 : 0);
      const before = text.slice(Math.max(0, m.index - 22), m.index);
      out.push({ value: n, idx: m.index, label: labelAmount(before, ''), text: wonText(n) });
    }
    const re = /(\d{1,3}(?:,\d{3})+|\d+)\s*(만\s*)?원/g;
    while ((m = re.exec(text))) {
      let n = +m[1].replace(/,/g, '');
      if (m[2]) n *= 10000;
      // "1억 2,000만 원" 같은 앞쪽 억 단위
      const pre = text.slice(Math.max(0, m.index - 6), m.index).match(/(\d+)\s*억\s*$/);
      if (pre) continue; // 억 단위는 위에서 처리
      if (!n) continue;
      const before = text.slice(Math.max(0, m.index - 22), m.index);
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 10);
      out.push({ value: n, idx: m.index, label: labelAmount(before, after), text: wonText(n) });
    }
    return out;
  }
  function labelAmount(before, after) {
    const b = before.slice(-14);
    if (/납기\s*후|기한\s*후|기한\s*경과/.test(b)) return '마감 지나면';
    if (/감경|자진납부|의견제출\s*기한\s*내/.test(b)) return '미리 내면(감경)';
    if (/납기\s*내|납부할\s*금액|납부\s*금액|합계|총액|청구\s*금액|고지\s*금액|세액\s*합계|내실\s*금액/.test(b)) return '내야 할 돈';
    if (/증액|인상|올려/.test(b + after)) return '올려 달라는 금액';
    if (/보증금/.test(b)) return '보증금';
    if (/월세|차임/.test(b)) return '월세';
    if (/과태료|범칙금/.test(b)) return '과태료';
    if (/보험료/.test(b)) return '보험료';
    if (/환급|돌려/.test(b)) return '돌려받을 돈';
    if (/지원|지급|바우처/.test(b)) return '받을 수 있는 돈';
    if (/결제|승인/.test(b + after)) return '결제 금액(문자 내용)';
    return '금액';
  }
  function pickAmount(amounts) {
    if (!amounts.length) return null;
    const order = ['내야 할 돈', '미리 내면(감경)', '과태료', '보험료', '월세', '보증금', '올려 달라는 금액', '돌려받을 돈', '받을 수 있는 돈', '결제 금액(문자 내용)', '금액', '마감 지나면'];
    return amounts.slice().sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label) || b.value - a.value)[0];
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
    // 짧은 대표번호(110, 112, 118, 119, 120, 126, 132, 182, 1332, 1355)는 '전화/문의/☎' 근처에서만
    const shortRe = /(?:전화|문의|☎|신고|콜센터)[^\d\n]{0,8}(\d{3,4})(?:번)?(?!\d|-)/g;
    while ((m = shortRe.exec(text))) {
      if (['110', '112', '118', '119', '120', '121', '123', '126', '132', '182', '1332', '1355', '129'].includes(m[1]) && !seen.has(m[1])) {
        seen.add(m[1]);
        out.push({ number: m[1], mobile: false, name: '' });
      }
    }
    return out;
  }
  function extractUrls(text) {
    const out = [];
    let m;
    const re = /\b((?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|net|org|kr|ly|me|io|xyz|top|cc|site|info|link|shop|do|gl|at|gy|vip|cn|ru)(?:\/[^\s)"'<>]*)?)/gi;
    while ((m = re.exec(text))) {
      const url = m[1];
      if (/@/.test(text.slice(Math.max(0, m.index - 1), m.index))) continue; // 이메일 제외
      const host = url.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
      if (/^\d+\.\d+$/.test(host)) continue;
      const official = OFFICIAL_DOMAINS.some(d => host === d || host.endsWith('.' + d));
      const short = SHORTENERS.some(d => host === d || host.endsWith('.' + d));
      const apk = /\.apk\b/i.test(url);
      out.push({ url, host, official, short, apk });
    }
    return out;
  }

  /* ---------- 보낸 곳 ---------- */
  function extractSender(text) {
    const re = /([가-힣]{1,10}(?:특별시|광역시|도)?\s?[가-힣]{0,8}(?:구청|시청|군청|세무서|경찰서|지방법원|법원|공단|공사|주민센터|행정복지센터|보건소|교육청|초등학교|중학교|고등학교|어린이집|유치원|관리사무소|한국전력공사|도시가스|우체국|구청장|시장|군수))/;
    const m = text.match(re);
    if (m) return m[1].replace(/(구청장|시장|군수)$/, s => ({ '구청장': '구청', '시장': '시청', '군수': '군청' })[s]).trim();
    const known = ['국민건강보험공단', '국민연금공단', '국세청', '한국전력', '경찰청', '대법원'];
    for (const k of known) if (text.includes(k)) return k;
    return '';
  }

  /* ---------- 사기 신호 ---------- */
  function scamCheck(text, urls, phones, typeKey) {
    const reasons = [];
    let score = 0;
    const add = (n, why) => { score += n; reasons.push(why); };
    const shortMsg = text.length < 400;
    if (urls.some(u => u.short)) add(3, '단축 주소(bit.ly 같은)로 진짜 주소를 숨겼어요.');
    if (urls.some(u => u.apk)) add(4, '앱 설치 파일(.apk)을 받으라고 해요. 정부·택배사는 문자로 앱 파일을 보내지 않아요.');
    const brand = BRAND_WORDS.find(b => text.includes(b));
    const unofficial = urls.filter(u => !u.official && !u.short);
    if (brand && unofficial.length && shortMsg) add(3, `'${brand}'라고 하면서 공식 주소가 아닌 링크(${unofficial[0].host})를 보냈어요.`);
    else if (urls.length && shortMsg && !urls.every(u => u.official)) add(1, '짧은 문자에 링크가 들어 있어요.');
    const weird = urls.find(u => /\.(?:top|xyz|cc|site|info|link|shop|vip|cn|ru)$/.test(u.host) || /(?:go|co|or)-kr|gov-kr|kr-(?:go|post)/.test(u.host));
    if (weird) add(2, `주소(${weird.host})가 공식 주소를 흉내 낸 모양이에요.`);
    if (/\[(?:국외발신|국제발신)\]/.test(text)) add(2, '해외에서 보낸 문자예요. 국내 기관은 해외 번호로 보내지 않아요.');
    const urgent = text.match(/즉시|당일|오늘\s*(?:중|까지)|긴급|24시간\s*(?:내|이내)|정지\s*예정|법적\s*조치|강제\s*집행|출국\s*금지/g);
    if (urgent) add(Math.min(2, urgent.length), `서두르게 만드는 말(${[...new Set(urgent)].slice(0, 3).join(', ')})이 있어요.`);
    if (/(?:안전\s*계좌|계좌로\s*(?:이체|송금)|송금\s*(?:해|부탁)|상품권|기프트\s*카드|구글\s*기프트)/.test(text)) add(3, '돈을 보내거나 상품권을 사라고 해요.');
    if (/(?:비밀번호|인증\s*번호|OTP|보안\s*카드|신분증\s*(?:사진|촬영))/.test(text) && shortMsg) add(3, '비밀번호·인증번호·신분증 사진을 달라고 해요. 기관은 절대 이렇게 묻지 않아요.');
    if (/(?:엄마|아빠|어머니|아버지|아들|딸)/.test(text) && /(?:폰|휴대폰|핸드폰)\s*(?:이\s*)?(?:고장|깨|액정|수리|분실)|번호\s*(?:바뀌|바꿨|새로)/.test(text)) add(4, '가족인 척하며 휴대폰이 고장났다고 해요. 메신저 피싱에서 가장 흔한 수법이에요.');
    if (/(?:검찰|검사|수사관|금융감독원|금감원)/.test(text) && /(?:계좌|자산|보호|이체|앱)/.test(text)) add(4, '검찰·금감원을 사칭하며 돈이나 앱 설치를 요구하는 수법과 같아요.');
    if (/(?:해외\s*결제|결제\s*완료|승인\s*완료|주문\s*완료)/.test(text) && phones.length && shortMsg) add(2, '하지 않은 결제를 했다며 전화하게 만드는 수법과 같아요.');
    if (/(?:부고|청첩장|모바일\s*초대장)/.test(text) && urls.length) add(3, '부고·청첩장 링크는 가장 많이 쓰이는 스미싱이에요.');
    const mobileContact = phones.find(p => p.mobile);
    if (mobileContact && brand && shortMsg) add(2, `기관이라면서 개인 휴대폰 번호(${mobileContact.number})로 연락하라고 해요.`);
    let level = 'low';
    if (score >= 5) level = 'high'; else if (score >= 2) level = 'mid';
    if (typeKey !== 'smishing' && level === 'mid' && !urls.length && !shortMsg) level = 'low';
    return { score, level, reasons };
  }

  /* ---------- 문서 종류 판단 ---------- */
  function detectType(text, scamScore, urls) {
    const scores = {};
    for (const [k, t] of Object.entries(TYPES)) {
      scores[k] = 0;
      for (const kw of t.keys) if (text.includes(kw)) scores[k] += kw.length >= 4 ? 2 : 1;
    }
    if (text.length < 400 && (urls.length || scamScore >= 4)) scores.smishing += 3 + scamScore;
    else scores.smishing = Math.min(scores.smishing, scamScore >= 5 ? 99 : 1);
    let best = 'general', bestScore = 1;
    for (const [k, s] of Object.entries(scores)) if (s > bestScore) { best = k; bestScore = s; }
    return { key: best, scores };
  }

  /* ---------- 어려운 낱말 ---------- */
  function findTerms(text) {
    const found = [];
    const used = [];
    for (const term of G.TERMS) {
      let from = 0, idx;
      while ((idx = text.indexOf(term, from)) !== -1) {
        const end = idx + term.length;
        if (!used.some(([a, b]) => idx >= a && end <= b)) {
          used.push([idx, end]);
          if (!found.some(f => f.word === term)) found.push({ word: term, meaning: G.GLOSSARY[term], idx });
        }
        from = end;
      }
    }
    // '바랍니다' 같은 말투 낱말은 낱말풀이에서 빼요
    return found.filter(f => !['바랍니다', '기한', '제출', '납부', '방문'].includes(f.word)).sort((a, b) => a.idx - b.idx);
  }

  /* ---------- 말투 쉽게 ---------- */
  const INLINE = [
    [/지참하여\s*주시기\s*바랍니다/g, '챙겨 와 주세요'], [/지참하시고/g, '챙겨 오시고'], [/지참하시기\s*바랍니다/g, '챙겨 오세요'],
    [/자진\s*납부하는/g, '미리 내는'], [/자진\s*납부하면/g, '미리 내면'], [/자진\s*납부\s*시/g, '미리 내면'],
    [/임대인(을|이|은|과)?/g, (m, j) => '집주인' + (j ? { '을': '을', '이': '이', '은': '은', '과': '과' }[j] : '')],
    [/임차인(을|이|은|과)?/g, (m, j) => '세입자' + (j ? { '을': '를', '이': '가', '은': '는', '과': '와' }[j] : '')],
    [/귀하의/g, '받는 분의'], [/귀하(?:께서는|께서|는)/g, '받는 분은'], [/귀하/g, '받는 분'], [/익월/g, '다음 달'], [/당월/g, '이번 달'],
    [/필히/g, '꼭'], [/체납액/g, '밀린 돈'], [/미납\s*시/g, '안 내면'], [/납기\s*내/g, '마감일 안에'], [/납기\s*후/g, '마감일 뒤'],
    [/납부기한/g, '내는 마감일'], [/납기일/g, '내는 마감일'], [/의견\s*진술/g, '사정 설명'], [/자진\s*납부/g, '미리 내기'],
    [/수령\s*후/g, '받은 뒤'], [/지참하/g, '챙겨 오'], [/내방하/g, '찾아오'], [/상기\s/g, '위의 '], [/동\s?법/g, '같은 법'],
    [/에\s*의거하여/g, '에 따라'], [/에\s*의거/g, '에 따라'], [/소정의/g, '정해진'], [/경과\s*시/g, '지나면'], [/경과하/g, '지나'],
    [/불이행\s*시/g, '안 하면'], [/하여야/g, '해야'], [/하였/g, '했'], [/되었/g, '됐'], [/아니할/g, '않을'],
    [/(\S+)\s*시(?=\s|,)/g, (m, w) => (/[가-힣]$/.test(w) && /(?:미납|위반|체납|연체|경과|초과|변경|분실|해지)$/.test(w)) ? w + '하면' : m]
  ];
  const ENDINGS = [
    [/납부하여\s*주시기\s*바랍니다/g, '내 주세요'], [/납부하시기\s*바랍니다/g, '내 주세요'], [/납부\s*바랍니다/g, '내 주세요'],
    [/제출하여\s*주시기\s*바랍니다/g, '내 주세요'], [/제출하시기\s*바랍니다/g, '내 주세요'], [/제출\s*바랍니다/g, '내 주세요'],
    [/(\S+)하여\s*주시기\s*바랍니다/g, '$1해 주세요'], [/(\S+)하시기\s*바랍니다/g, '$1하세요'], [/(\S+)해\s*주시기\s*바랍니다/g, '$1해 주세요'],
    [/주시기\s*바랍니다/g, '주세요'], [/하여\s*주십시오/g, '해 주세요'], [/하십시오/g, '하세요'], [/주십시오/g, '주세요'],
    [/바랍니다/g, '부탁해요'], [/드립니다/g, '드려요'], [/합니다/g, '해요'], [/됩니다/g, '돼요'], [/있습니다/g, '있어요'], [/없습니다/g, '없어요'],
    [/않습니다/g, '않아요'], [/습니다/g, '어요'], [/([가-힣])입니다/g, (m, c) => c + (hasBatchim(c) ? '이에요' : '예요')], [/임\./g, '이에요.'], [/함\./g, '해요.'], [/요망/g, '부탁해요']
  ];
  function plainify(sentence) {
    let s = sentence.replace(/\s*\(\s*「[^)]*」[^)]*\)/g, '').replace(/「([^」]+)」/g, '$1');
    for (const [re, rep] of INLINE) s = s.replace(re, rep);
    for (const [re, rep] of ENDINGS) s = s.replace(re, rep);
    return s.replace(/\s{2,}/g, ' ').replace(/^[\s※*·•\-○◦▶►■□◎●①-⑳0-9.)]+/, '').trim();
  }
  function splitSentences(text) {
    return text
      .split(/(?<=[^\d\s][.!?。])\s+|\n+|(?<=다\.?)\s+(?=[※○●■□▶①-⑳])/)
      .map(s => s.trim())
      .filter(s => s.length >= 6);
  }
  const ACTION_RE = /바랍니다|주십시오|하십시오|하여야|해야|하시기|요청|제출|납부하|신청하|방문하|지참|회신|확인하시|필요합니다|하세요|해 주세요|주세요|가능합니다|할 수 있습니다/;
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
  function maskPersonal(text) {
    let masked = text;
    const hits = [];
    const rep = (re, fn, label) => {
      masked = masked.replace(re, (...args) => { hits.push(label); return fn(...args); });
    };
    rep(/\b(\d{6})\s*-\s*([1-8])\d{6}\b/g, (m, a, b) => `${a.slice(0, 2)}****-${b}******`, '주민등록번호');
    rep(/\b(\d{4})[- ](\d{4})[- ](\d{4})[- ](\d{4})\b/g, (m, a) => `${a}-****-****-****`, '카드번호');
    rep(/\b(01[016789])-?(\d{3,4})-?(\d{4})\b/g, (m, a) => `${a}-****-****`, '휴대폰 번호');
    rep(/(계좌(?:번호)?\s*[:：]?\s*(?:[가-힣]+\s*)?)(\d{2,6}(?:-\d{2,7}){1,3})/g, (m, a, b) => a + b.replace(/\d/g, '*'), '계좌번호');
    rep(/((?:성명|이름|납세자|납부자|수신인|수신|받는\s*분|임차인|임대인|채무자|채권자)\s*[:：]?\s*)([가-힣]{2,4})(?=\s|$|님|귀하|,)/g, (m, a, b) => a + b[0] + '○'.repeat(b.length - 1), '이름');
    rep(/([가-힣]{2,4})(\s*(?:님\s*)?귀하)/g, (m, a, b) => a[0] + '○'.repeat(a.length - 1) + b, '이름');
    rep(/(\d{2,3}[가-힣])\s?(\d{4})/g, (m, a) => `${a}****`, '차량번호');
    rep(/((?:로|길)\s?\d{1,4}(?:-\d{1,4})?)(?:\s*,?\s*\d{1,4}동)?\s*,?\s*\d{1,4}호/g, (m, a) => `${a} ***호`, '동·호수');
    return { text: masked, hits: [...new Set(hits)] };
  }

  /* ---------- 종합 ---------- */
  function analyze(raw, opts = {}) {
    const today = opts.today ? new Date(opts.today) : new Date();
    const text = normalize(raw);
    if (!text) return null;
    const dates = extractDates(text, today);
    const amounts = extractAmounts(text);
    const phones = extractPhones(text);
    const urls = extractUrls(text);
    const pre = scamCheck(text, urls, phones, '');
    const type = detectType(text, pre.score, urls);
    const scam = scamCheck(text, urls, phones, type.key);
    const T = TYPES[type.key];
    const sender = extractSender(text);
    let deadline = pickDeadline(dates);
    const rel = text.match(/(?:송달된|받은|수령한|통지를\s*받은)\s*날(?:로)?부터\s*(\d+)\s*(주일|주|일)\s*(?:이내|안에|내)/);
    if (!deadline && rel) {
      const base = dates.find(d => d.label === '보낸 날') || null;
      const days = +rel[1] * (rel[2].startsWith('주') ? 7 : 1);
      if (base) {
        const dd = new Date(base.date); dd.setDate(dd.getDate() + days);
        deadline = { date: dd, dday: Math.round((dateOnly(dd) - dateOnly(today)) / DAY), label: '이의신청 마감(받은 날+' + days + '일)' };
      } else {
        deadline = null;
      }
    }
    const amount = pickAmount(amounts);
    const terms = findTerms(text);
    const diff = difficulty(text, terms);
    const plainSentences = type.key === 'smishing' ? [] : extractActions(text);
    const actions = personalActions(type.key, T, { deadline, amount, amounts, dates, scam, text });

    // 한 줄 요약
    let summary = '';
    if (type.key === 'smishing' || scam.level === 'high') {
      summary = scam.level === 'high'
        ? '사기(스미싱·피싱) 문자일 가능성이 높아요. 링크를 누르거나 돈을 보내지 마세요.'
        : '조심해야 할 문자예요. 링크를 누르기 전에 보낸 곳에 직접 확인하세요.';
    } else {
      const who = sender ? josa(sender, '이', '가') + ' 보낸' : '';
      summary = `${who ? who + ' ' : ''}${T.label}예요.`.replace('예요.', hasBatchim(T.label) ? '이에요.' : '예요.');
      const payLike = ['fine', 'tax', 'health_ins', 'utility'].includes(type.key);
      if (amount && deadline && payLike) summary += ` ${fmtShort(deadline.date)}까지 ${josa(amount.text, '을', '를')} 내라는 내용이에요.`;
      else if (amount && payLike) summary += ` ${josa(amount.text, '을', '를')} 내라는 내용이에요.`;
      else if (deadline) summary += ` ${fmtShort(deadline.date)}까지 할 일이 있어요.`;
    }

    // 가족에게 물어볼 질문
    const ask = [];
    if (deadline) ask.push(`${fmtShort(deadline.date)}까지 꼭 해야 하는 게 맞는지`);
    if (amount) ask.push(`${amount.text}이 맞는 금액인지`);
    if (scam.level !== 'low') ask.push('이 문자가 진짜인지');
    if (!ask.length) ask.push('내가 따로 해야 할 일이 있는지');

    return {
      engine: 'local',
      text,
      type: { key: type.key, label: T.label },
      sender,
      summary,
      deadline: deadline ? { iso: isoDate(deadline.date), text: fmtDate(deadline.date), dday: deadline.dday, ddayText: ddayText(deadline.dday), label: deadline.label } : null,
      dates: dates.map(d => ({ iso: isoDate(d.date), text: fmtDate(d.date), label: d.label, dday: d.dday, isDeadline: d.isDeadline })),
      amount: amount ? { value: amount.value, text: amount.text, label: amount.label } : null,
      amounts: amounts.map(a => ({ value: a.value, text: a.text, label: a.label })),
      actions,
      plainSentences,
      ifIgnore: T.ifIgnore,
      basis: T.basis,
      contacts: mergeContacts(phones, T.contacts, scam.level),
      urls,
      terms: terms.slice(0, 10),
      scam,
      difficulty: diff,
      ask
    };
  }
  function personalActions(key, T, c) {
    const { deadline, amount, amounts, dates, text } = c;
    const when = deadline ? fmtShort(deadline.date) + '까지' : '';
    const find = label => amounts.find(a => a.label === label);
    const out = [];
    if (key === 'fine') {
      const cut = find('미리 내면(감경)');
      const full = find('과태료') || find('내야 할 돈');
      const viol = dates.find(d => d.label === '위반한 날');
      out.push(`위반한 날짜${viol ? '(' + (viol.date.getMonth() + 1) + '월 ' + viol.date.getDate() + '일)' : ''}와 장소가 맞는지 먼저 확인하세요.`);
      if (cut && when) out.push(`맞다면 ${when} ${josa(cut.text, '을', '를')} 내면 끝나요.${full ? ` 원래 ${full.text}에서 깎인 금액이에요.` : ''}`);
      else if (when) out.push(`맞다면 ${when} 내면 최대 20%까지 깎아 줘요.`);
      out.push(`억울하면 ${when || '기한 안에'} 의견을 내세요. 사진·영수증 같은 증거가 있으면 함께 내요.`);
    } else if (['tax', 'health_ins', 'utility'].includes(key)) {
      out.push(`${when ? when + ' ' : ''}${amount ? josa(amount.text, '을', '를') + ' ' : ''}내세요. 은행 앱, 가상계좌, ${key === 'tax' ? '위택스·홈택스' : '자동이체'}로 낼 수 있어요.`.replace(/^\s+/, ''));
      const late = find('마감 지나면');
      if (late && amount) out.push(`마감을 넘기면 ${josaRo(late.text)} ${(late.value - amount.value).toLocaleString('ko-KR')}원 더 내야 해요.`);
      out.push(T.defaultActions[0]);
      if (!late) out.push(T.defaultActions[2]);
    } else if (key === 'lease') {
      out.push(`${when ? when + ' ' : ''}계약을 연장할지, 끝낼지 정해서 집주인에게 답하세요. 문자로 보내면 기록이 남아요.`);
      const dep = find('보증금');
      const up = find('올려 달라는 금액');
      if (dep && up) {
        const pct = Math.round(up.value / dep.value * 1000) / 10;
        out.push(pct <= 5
          ? `올려 달라는 금액은 ${josaRo(up.text)} 보증금의 ${pct}%예요. 갱신요구권을 쓸 때 법이 허용하는 상한(5%) 안이에요.`
          : `올려 달라는 금액은 ${josaRo(up.text)} 보증금의 ${pct}%예요. 갱신요구권을 쓰면 5%를 넘게 올릴 수 없어요.`);
      } else out.push(T.defaultActions[2]);
      const end = dates.find(d => d.label === '계약 끝나는 날');
      if (end) out.push(`계약은 ${fmtShort(end.date)}에 끝나요. 이사한다면 보증금 돌려받을 날짜를 미리 정해 두세요.`);
    } else if (key === 'court') {
      out.push(T.defaultActions[1]);
      out.push(`${when ? when + ' ' : '기한 안에 '}이의신청할지 정하세요. 모르는 빚이거나 금액이 틀리면 꼭 이의신청서를 내세요.`);
      out.push('어려우면 대한법률구조공단(132)에서 무료로 상담받을 수 있어요.');
    } else if (key === 'checkup') {
      out.push(`${when ? when + ' ' : ''}검진을 받으세요. 가까운 검진기관에 전화로 먼저 예약해요.`);
      if (/금식/.test(text)) out.push('검진 전날 밤부터 아무것도 먹지 마세요(금식).');
      if (/신분증/.test(text)) out.push('신분증을 꼭 챙겨 가세요.');
    } else if (key === 'smishing') {
      if (/가족인 척/.test(c.scam.reasons.join(' '))) return [
        '돈을 보내거나 결제하기 전에, 가족의 원래 번호로 직접 전화해 확인하세요.',
        '인증번호·비밀번호·신분증 사진은 가족이라도 문자로 알려주지 마세요.',
        '이미 돈을 보냈다면 바로 112나 은행 고객센터에 전화해 지급정지를 요청하세요.'
      ];
      return T.defaultActions.slice();
    } else {
      if (when) out.push(`${when} 해야 할 일이 있어요. 아래 '문장별 쉬운 말'에서 확인하세요.`);
      out.push(...T.defaultActions);
    }
    return out.filter(Boolean).slice(0, 4);
  }
  function isoDate(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function mergeContacts(phones, typeContacts, scamLevel) {
    const list = [];
    // 사기 의심이면 문서 속 번호는 '확인용'으로 내리고 공식 번호를 위로
    const fromDoc = phones.map(p => ({ name: p.name || (p.mobile ? '문서에 적힌 휴대폰 번호' : '문서에 적힌 번호'), number: p.number, fromDoc: true, mobile: p.mobile }));
    const official = typeContacts.map(([name, number]) => ({ name, number, fromDoc: false }));
    if (scamLevel === 'high') return official.concat(fromDoc.map(c => ({ ...c, warn: true })));
    for (const c of fromDoc.concat(official)) if (!list.some(x => x.number === c.number)) list.push(c);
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

  const api = { josaRo, analyze, normalize, extractDates, extractAmounts, extractPhones, extractUrls, extractSender, scamCheck, findTerms, plainify, maskPersonal, makeICS, TYPES, fmtDate, fmtShort, ddayText, isoDate, josa, hasBatchim, wonText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PureoEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
