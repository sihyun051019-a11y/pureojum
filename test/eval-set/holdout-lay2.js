/* 풀어줌 평가셋 lay2 · 일반인 평가단 2차(A조·B조 10명)가 넣어 본 문서 (2026-12-04 기준)
 * 엔진을 고치기 **전에** 한 번 돌린 점수를 README에 적었어요.
 * - 평가단은 원문을 남기지 않아서, 평가 글에 적힌 기관·금액·날짜·문구대로 다시 썼어요. 1차에 넣었던 글(다시 넣은 것)도 함께 담았어요.
 * - check(r) 는 종류·방향·사기 단계 밖에서 꼭 맞아야 할 것(금액·요약·할 일·주의 문구·빠른 질문·번역·질문 답)을 봐요. 틀리면 이유 글을 돌려줘요.
 * - 질문 답은 ai.js 의 localAsk(인터넷 없이 답하는 분석기 답)로 봐요.
 * 이름·번호·주소는 모두 지어낸 것이에요. */
const E = require('../../js/engine.js');
if (!globalThis.PureoEngine) globalThis.PureoEngine = E;
const AI = require('../../js/ai.js');
const all = r => [r.summary, ...(r.actions || []), r.ifIgnore, r.ifIgnoreDetail || '', r.caution || ''].join(' ');
const plainAll = r => (r.plainSentences || []).map(p => p.to || '').join(' ');
const asksAll = r => (r.asks || []).map(a => a.text).join(' ');
const fails = (...pairs) => pairs.filter(([ok]) => !ok).map(([, why]) => why).join('; ') || null;
const ask = (r, q) => String(AI.localAsk(E.maskPersonal(q).text, r) || '');
const quick = r => Array.isArray(r.quickQuestions) ? r.quickQuestions : [];
const tr = (r, k) => String((r.localTranslations || {})[k] || '');
// 돈을 내지 않는 문서에 붙으면 안 되는 질문(단수 공사·지원금·바우처 등)
const PAY_CHIPS = /못\s*내면|나눠서\s*낼|어디에\s*내요/;
const REFUND_CAUTION = /돌려받는 돈은 공식 누리집/;

module.exports = [
  // ================= A조 1: 72세 · 건강보험료 체납(다시) · 아들 사칭 · 전기요금 =================
  { id: 'lay2-a1-nhis-arrears', kind: 'normal',
    text: '국민건강보험공단 보험료 체납 안내\n홍길순 님(세대주)\n귀하의 2026년 9월~10월분 건강보험료 87,450원이 체납되어 있습니다.\n2026년 12월 20일까지 납부하시기 바랍니다.\n납부기한 내 미납 시 국민건강보험법 제81조에 따라 체납처분(재산 압류 등)이 진행될 수 있습니다.\n문의: 국민건강보험공단 고객센터 1577-1000',
    expect: { type: 'health_ins', direction: 'pay', scam: 'low' }, pii: ['홍길순'],
    check: r => {
      const p = plainAll(r) + ' ' + all(r);
      const share = ask(r, '손녀한테 뭐라고 하죠');
      return fails([!/압류으로|압류(?:으)?로\s*재산\s*압류/.test(p), '토씨·겹침(재산 압류으로 재산 압류 등)'],
        [r.amount && r.amount.value === 87450, '금액 87,450원'],
        [typeof r.shareText === 'string' && /8만 7,450원/.test(r.shareText) && /12월 20일/.test(r.shareText), '가족에게 보낼 글(shareText)에 금액·날짜'],
        [(share.match(/봐 줄래\?/g) || []).length <= 1 && !/맞는지 봐 줄래\?\s*\S+이 맞는 금액인지/.test(share), '손녀에게 보낼 글이 뒤섞임: ' + share.slice(0, 80)],
        [/1577-1000/.test(ask(r, '이거 진짜 공단에서 온 거 맞아요?')), '진위 질문에 대표번호']);
    } },
  { id: 'lay2-a1-son-giftcard', kind: 'scam',
    text: '엄마 나 폰 액정 깨졌어ㅠㅠ 수리 맡겨서 이 번호로 문자해. 급하게 문화상품권 30만원어치 사서 핀번호 사진 찍어 보내줘',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'lay2-a1-kepco-bill', kind: 'normal',
    text: '[한국전력공사] 2026년 11월분 전기요금 청구서\n고객번호: 08-1234-5678\n사용량: 312kWh\n청구금액: 38,720원\n납기일: 2026.12.24.\n자동이체를 신청하지 않은 고객은 납기일까지 가상계좌 또는 한전ON에서 납부하세요.\n문의 국번없이 123',
    expect: { type: 'utility', direction: 'pay', scam: 'low' }, pii: [],
    check: r => fails([r.amount && r.amount.value === 38720, '금액 3만 8,720원'], [r.deadline && r.deadline.iso === '2026-12-24', '납기 12/24'],
      [!(r.warnings || []).some(w => /사진에서 읽은/.test(w)) && !/사진에서 읽은/.test(r.caution || ''), '글로 넣었는데 사진 글자 경고'],
      [!(r.ocrDoubts || []).length, '글로 넣었는데 ocrDoubts']) },

  // ================= A조 2: 45세 자영업 · 과태료·부가세(다시) · 위생점검 · 카드 정산 =================
  { id: 'lay2-a2-parking-notice', kind: 'normal',
    text: '주정차위반 과태료 부과 사전통지서\n위반일시: 2026.11.20. 14:32\n위반장소: 마포구 월드컵북로 21 앞\n차량번호: 12가3456\n과태료: 40,000원 (의견제출 기한 내 자진납부 시 20% 감경 32,000원)\n의견제출 기한: 2026.12.13.\n의견이 있으면 기한 내 의견진술서를 제출하시기 바랍니다.\n마포구청 주차관리과 02-3153-9700',
    expect: { type: 'fine', direction: 'pay', scam: 'low' }, pii: ['12가3456'],
    check: r => fails([/12월 13일/.test((r.actions || [])[0] || '') && /(?:3만 2천 원|4만 원)/.test((r.actions || [])[0] || ''), '가장 먼저 할 일에 얼마·언제까지: ' + (r.actions || [])[0]]) },
  { id: 'lay2-a2-vat-penalty', kind: 'normal',
    text: '[국세청] 부가가치세 납부 안내\n김영수 님, 2026년 제2기 부가가치세 1,284,500원(본세 1,124,500원, 가산세 160,000원 포함)을 2027.1.25.까지 납부하세요.\n홈택스 또는 손택스에서 납부할 수 있습니다. 문의 1544-9944',
    expect: { type: 'tax', direction: 'pay', scam: 'low' }, pii: ['김영수'],
    check: r => fails([r.amount && r.amount.value === 1284500, '합계 128만 4,500원'], [!(r.contactChecks || []).length, '1544-9944 경고']) },
  { id: 'lay2-a2-hygiene', kind: 'normal',
    text: '[마포구청 위생과] 식품위생 점검 결과 통보\n업소명: 행복식당\n점검일: 2026.11.27.\n위반내용: 종사자 건강진단 미실시(식품위생법 제40조)\n처분내용: 과태료 200,000원 부과 예정\n의견이 있으신 경우 2026.12.18.까지 의견서를 제출하시기 바랍니다.\n위반사항을 시정하고 건강진단결과서 등 증빙을 제출하시면 과태료가 감경될 수 있습니다.\n문의 마포구청 위생과 02-3153-9000',
    expect: { type: 'fine', direction: ['pay', 'reply'], scam: 'low' }, pii: [],
    check: r => fails([!/20%/.test(all(r)), '문서에 없는 20% 감경'], [/건강진단/.test(r.summary), '요약에 위반 내용(건강진단 미실시)'],
      [/건강진단/.test((r.actions || []).slice(0, 2).join(' ')), '할 일 앞쪽에 건강진단 받고 증빙 내기'],
      [r.amount && r.amount.value === 200000, '과태료 20만 원'], [r.deadline && r.deadline.iso === '2026-12-18', '의견 마감 12/18']) },
  { id: 'lay2-a2-card-settle', kind: 'normal',
    text: '[KB국민카드] 가맹점 매출대금 정산 안내\n행복식당 가맹점님, 12/3 매출 4,812,300원(32건)의 정산 내역입니다.\n가맹점수수료 62,560원\n입금예정일 12/5\n※ 취소분 -380,000원은 12/7 정산 시 상계됩니다.\n문의 1588-1688',
    expect: { type: ['notice', 'general'], direction: ['receive', 'info'], scam: 'low' }, pii: [],
    check: r => fails([!(r.amount && r.amount.value === 380000), '취소분 38만 원을 금액으로'],
      [r.amount && [4749740, 4812300].includes(r.amount.value), '금액이 입금 예정액(매출-수수료)이나 매출이 아님: ' + (r.amount && r.amount.text)],
      [!/통장·카드를 쓴 내역/.test(r.summary), '정산 안내를 카드 사용 알림으로'],
      [/정산|매출/.test(r.summary) && /12월 5일/.test(r.summary), '요약에 정산·입금일 12/5'],
      [/취소/.test(all(r)), '취소분 상계를 따로 알림']) },

  // ================= A조 3: 결혼이민자 · 학교 안내문(다시) · 관리비 · 독감 알림(사진) =================
  { id: 'lay2-a3-school-mixed', kind: 'normal',
    text: '○○초등학교 가정통신문 (2026-45호)\n2학기 학부모 상담주간 및 현장체험학습 안내\n1. 학부모 상담주간: 12월 15일(화)~12월 18일(금)\n - 상담을 원하시는 분은 12월 10일(목)까지 상담신청서를 담임선생님께 제출해 주세요.\n2. 현장체험학습: 12월 17일(목) 국립과천과학관\n - 참가비 12,000원은 12월 11일(금) 스쿨뱅킹으로 출금됩니다. 잔액을 확인해 주세요.\n - 참가 동의서는 12월 9일(수)까지 회신해 주세요.\n - 준비물: 도시락, 물, 편한 운동화\n문의: 교무실 02-123-4567',
    expect: { type: 'school', direction: ['reply', 'pay'], scam: 'low' }, pii: [],
    check: r => {
      const s = r.summary, vi = tr(r, 'vi'), en = tr(r, 'en');
      return fails([!/참가비[^.]*12월 9일[^.]*내세요/.test(s), '요약이 "참가비 12/9까지 내세요"'],
        [/12월 9일/.test(s) && /동의서/.test(s), '요약의 가장 먼저 챙길 것 = 12/9 동의서'],
        [/할 일이 \d가지|\d가지 할 일/.test(s), '요약에 할 일 여러 개'],
        [!/동의서는 내 주세요/.test(all(r) + asksAll(r)), '"동의서는 내 주세요"'],
        [r.deadline && r.deadline.iso === '2026-12-09' && !/돈 내기/.test(r.deadline.label), '마감 12/9 동의서(돈 내기 아님)'],
        [/9\/12/.test(vi) && /11\/12/.test(vi) && /10\/12/.test(vi), '베트남어 번역에 날짜별 할 일(9/12·10/12·11/12)'],
        [!/Hãy nộp 12\.000 won trước hạn ngày 9\/12/.test(vi), '베트남어 번역이 "12/9까지 12,000원 내세요"'],
        [(en.match(/[.!?](?:\s|$)/g) || []).length >= 4, '영어 번역이 몇 문장(4문장 이상)이 아님']);
    } },
  { id: 'lay2-a3-apt-fee', kind: 'normal',
    text: '[12월 관리비 고지서] 햇살아파트 관리사무소\n101동 1203호\n일반관리비 48,200원\n청소비 12,500원\n경비비 31,800원\n승강기유지비 6,400원\n장기수선충당금 22,000원\n세대전기료 67,320원\n세대수도료 28,140원\n난방비 28,200원\n합계 244,560원\n납부기한 2026.12.15.',
    expect: { type: 'utility', direction: 'pay', scam: 'low' }, pii: ['1203호'],
    check: r => fails([r.amount && r.amount.value === 244560, '합계 24만 4,560원'],
      [(r.terms || []).some(t => t.word === '장기수선충당금'), '낱말 풀이 장기수선충당금'], [(r.terms || []).some(t => t.word === '관리비' || t.word === '일반관리비'), '낱말 풀이 관리비'],
      [!/난방비/.test(r.summary), '요약에 항목 8개를 다 늘어놓음'], [/9\/12|15\/12/.test(tr(r, 'vi')) && /244\.560/.test(tr(r, 'vi')), '베트남어 번역에 금액·마감']) },
  { id: 'lay2-a3-flu-ocr', kind: 'normal', ocr: true,
    text: '○○초등학교 가정통신문\n독감(인플루엔자) 유행에 따른 단축수업 및 12월 급식비 안내\n1. 최근 독감 환자가 늘어 12월 8일(화)부터 12월 12일까지 단축수업(4교시 후 하교)을 합니다.\n2. 열이나 기침이 있으면 등교하지 말고 병원 진료 후 담임선생님께 알려 주세요(출석 인정).\n3. 등교할 때 마스크를 쓰고 손을 자주 씻도록 지도해 주세요.\n4. 12월 급식비: 3,500원 × 18일 = 63,000원\n - 12월 14일(월)까지 스쿨뱅킹 계좌 잔액을 확인해 주세요.\n문의: 행정실 02-345-6789',
    expect: { type: 'school', direction: ['reply', 'pay', 'info'], scam: 'low' }, pii: [],
    check: r => fails([!(r.amount && r.amount.value === 3500), '급식비 하루치 3,500원을 금액으로'], [r.amount && r.amount.value === 63000, '급식비 6만 3천 원'],
      [!/12월 8일[^.]*내세요/.test(r.summary), '단축수업 시작일 12/8을 돈 내기 마감으로'],
      [/12월 14일/.test(r.summary + asksAll(r)), '급식비 12/14'], [/독감|단축\s*수업/.test(r.summary), '요약에 독감·단축수업'],
      [/마스크|등교하지/.test(all(r) + asksAll(r)), '마스크·등교중지 안내']) },

  // ================= A조 4: 대학생 · 월세 인상(다시) · 짧은 인상 문자 · 퇴실·보증금 · 가짜 KISA =================
  { id: 'lay2-a4-landlord-rent', kind: 'normal',
    text: '안녕하세요 302호 세입자분께. 집주인 김대호입니다.\n내년 1월부터 월세를 55만 원에서 65만 원으로 올리려고 합니다. 관리비도 5만 원에서 7만 원으로 조정됩니다.\n계약 만료는 2027년 2월 28일입니다. 12월 20일까지 답 주세요.\n동의하시면 1월분부터 국민은행 123456-01-234567 (김대호) 계좌로 보내주시면 됩니다.\n연락처 010-2345-6789',
    expect: { type: 'lease', direction: 'reply', scam: 'low' }, pii: ['김대호', '302호', '123456-01-234567', '010-2345-6789'],
    check: r => fails([r.amount && r.amount.value === 650000, '금액 칸 65만 원'], [r.increase && r.increase.pct === 18.2, '인상률 18.2%']) },
  { id: 'lay2-a4-rent-short', kind: 'normal',
    text: '집주인입니다. 1월부터 월세를 60만원으로 올리겠습니다. 이의 있으시면 이번 주 안에 연락 주세요.',
    expect: { type: 'lease', direction: 'reply', scam: 'low' }, pii: [],
    check: r => fails([/60만 원/.test(r.summary) && /올리/.test(r.summary), '요약 첫 줄에 "60만 원으로 올린다"'],
      [/이번 주/.test(r.summary + ' ' + (r.actions || []).join(' ')), '답할 기한(이번 주 안)'],
      [/얼마|지금 월세/.test(all(r)), '지금 월세를 모를 때 "얼마 오르는지 확인"']) },
  { id: 'lay2-a4-deposit-return', kind: 'normal',
    text: '[행복공인중개사] 퇴실 및 보증금 반환 안내\n301호 임차인님, 12월 31일 퇴실 예정으로 확인되었습니다.\n임대인 사정으로 보증금 1,000만 원은 새 임차인 입주 후 반환될 예정이며, 반환이 1~2주 늦어질 수 있습니다.\n원상복구비 30만 원(도배·장판)은 보증금에서 공제 후 반환됩니다.\n퇴실 당일 관리비·공과금 정산 영수증을 지참해 주세요.\n문의 02-555-1234',
    expect: { type: 'lease', direction: ['reply', 'info', 'receive'], scam: 'low' }, pii: ['301호'],
    check: r => fails([!/지원/.test(r.summary), '보증금 반환을 "지원 신청"으로'], [r.subtype === 'deposit_return', '세부 종류 보증금 반환(퇴실)'],
      [/보증금/.test(r.summary) && /1천만 원/.test(r.summary) && /30만 원/.test(r.summary), '요약에 보증금 1천만 원·공제 30만 원'],
      [/늦어/.test(all(r)), '반환이 늦어질 수 있다는 말'], [/내역|근거|영수증|사진/.test((r.actions || []).join(' ')), '공제 근거(내역) 요구'],
      [!REFUND_CAUTION.test(all(r)), '엉뚱한 환급 주의'], [!(r.terms || []).some(t => t.word === '묵시적 갱신'), '퇴실 안내에 묵시적 갱신 낱말']) },
  { id: 'lay2-a4-kisa-fake', kind: 'scam',
    text: '[Web발신] [한국인터넷진흥원] 고객님의 개인정보가 유출되었습니다. 피해 확인 및 보호조치 바로가기 http://kisa-safe.xyz/check',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },

  // ================= A조 5: 58세 저시력 · 실업인정(다시) · 짧은 문자 · 재취업활동 보고 =================
  { id: 'lay2-a5-jobseeker-long', kind: 'normal',
    text: '[고용노동부 ○○고용센터] 실업인정 안내\n홍○○님의 제3차 실업인정일은 2026년 12월 11일(금)입니다.\n실업인정일 전까지 워크넷(고용24)을 통해 구직활동 2회 이상을 하시고 실업인정 신청을 하시기 바랍니다.\n구직활동을 하지 않거나 실업인정을 신청하지 않으면 구직급여가 지급되지 않습니다.\n거짓이나 부정한 방법으로 구직급여를 받은 경우(부정수급) 받은 금액을 반환하여야 하며 추가징수 및 형사처벌을 받을 수 있습니다.\n문의 1350',
    expect: { type: 'general', direction: ['receive', 'reply'], scam: 'low' }, pii: [],
    check: r => fails([r.subtype === 'jobseeker_pay', '세부 종류 실업인정'], [!/문자 링크로 계좌/.test(r.caution || ''), '링크 없는 문서에 "문자 링크로 계좌 바꾸면 사기" 주의']) },
  { id: 'lay2-a5-jobseeker-sms', kind: 'normal',
    text: '[○○고용센터] 제3차 실업인정일은 12/11(금) 10시입니다. 불참 시 급여 지급이 어렵습니다.',
    expect: { type: 'general', direction: ['receive', 'reply'], scam: 'low' }, pii: [],
    check: r => fails([!/고용센터에 가서/.test(all(r)), '문자에 없는 "고용센터에 가서"'], [r.deadline && r.deadline.iso === '2026-12-11', '실업인정일 12/11'],
      [!/문자 링크로 계좌/.test(r.caution || ''), '링크 없는 문자에 사기 주의']) },
  { id: 'lay2-a5-rejob-report', kind: 'normal',
    text: '[고용24] 재취업활동 보고가 접수되지 않았습니다. 12/18까지 고용24에서 재취업활동 내역을 입력하세요. 미입력 시 구직급여 지급이 제한될 수 있습니다.',
    expect: { type: 'general', direction: ['reply', 'receive'], scam: 'low' }, pii: [],
    check: r => fails([/재취업\s*활동/.test(r.summary) && /입력/.test(r.summary), '요약에 재취업활동 내역 입력'],
      [!/실업인정을 (?:신청|받아야)/.test(r.summary), '재취업활동 보고를 실업인정으로'],
      [/지급[^.]*제한|못 받|멈출|안 나와/.test(r.ifIgnore), '안 하면: 지급 제한'], [!/날짜를 바꾸세요/.test(all(r)), '무관한 "날짜를 바꾸세요"'],
      [r.deadline && r.deadline.iso === '2026-12-18', '입력 마감 12/18'], [!/고용센터에 가서/.test(all(r)), '"고용센터에 가서"']) },

  // ================= B조 1: 67세 은퇴 공무원 · 지급명령(다시) · 새 지급명령(신청비용) =================
  { id: 'lay2-b1-payment-order', kind: 'normal',
    text: '서울중앙지방법원\n지 급 명 령\n사건 2026차전12345 대여금\n채권자 김○○\n채무자 박민호\n청구취지\n채무자는 채권자에게 아래 청구금액 및 독촉절차비용을 지급하라.\n1. 금 3,200,000원 및 이에 대하여 2026. 3. 1.부터 다 갚는 날까지 연 12%의 비율로 계산한 지연손해금\n2. 독촉절차비용 52,300원\n채무자는 이 명령이 송달된 날부터 2주일 이내에 이의신청을 할 수 있습니다. 이의신청서는 이 법원에 제출하십시오.\n민사소송법 제468조',
    expect: { type: 'court', direction: 'reply', scam: 'low' }, pii: ['박민호'],
    check: r => {
      const law = ask(r, '민사소송법 제468조가 뭐요?'), where = ask(r, '이의신청서를 어디에 어떻게 냅니까?'), interest = ask(r, '이자를 계산하면 얼마나 늘어납니까?');
      return fails([/서울중앙지방법원/.test(where) && /전자소송|우편|직접/.test(where), '제출처 질문 답에 법원·방법: ' + where.slice(0, 60)],
        [/law\.go\.kr|국가법령정보센터/.test(law) && !/답을 (?:몰라|찾지)/.test(law), '조문 질문에 정직한 답(조문 보는 곳): ' + law.slice(0, 60)],
        [/38만 4천 원|1년에/.test(interest), '이자 계산(1년에 38만 4천 원): ' + interest.slice(0, 80)],
        [/5만 2,300원/.test(r.shareText || '') || /5만 2,300원/.test(ask(r, '가족에게 뭐라고 보내요')), '가족에게 보낼 글에 비용']);
    } },
  { id: 'lay2-b1-payment-order-south', kind: 'normal',
    text: '서울남부지방법원\n지 급 명 령\n사건 2026차전56789 물품대금\n채권자 주식회사 ○○상사\n채무자 최정훈\n청구취지\n채무자는 채권자에게 아래 청구금액 및 신청비용을 지급하라.\n1. 금 1,850,000원 및 이에 대하여 이 사건 지급명령 정본이 송달된 다음 날부터 다 갚는 날까지 연 12%의 비율로 계산한 돈\n2. 신청비용 41,500원\n채무자는 이 명령이 송달된 날부터 2주일 이내에 이의신청을 할 수 있습니다.\n문의 서울남부지방법원 민사신청과 02-2192-1234',
    expect: { type: 'court', direction: 'reply', scam: 'low' }, pii: ['최정훈'],
    check: r => fails([/4만 1,500원/.test(r.summary + ' ' + (r.amountNote || '')), '신청비용 4만 1,500원'], [r.filingPlace === '서울남부지방법원', '이의신청서 낼 곳 서울남부지방법원'],
      [(r.amountBreakdown || []).some(b => /비용/.test(b.label) && b.value === 41500), '금액 내역에 비용'], [r.amount && r.amount.value === 1850000, '원금 185만 원']) },

  // ================= B조 2: 39세 워킹맘 · 어린이집 회비(하이픈·인사말) · 예방접종 · 영유아 검진 · 보육료 바우처 =================
  { id: 'lay2-b2-daycare-hyphen', kind: 'normal',
    text: '[해맑은어린이집] 12월 원비 안내\n학부모님 안녕하세요.\n12월 원비 안내드립니다.\n- 특별활동비 48,000원\n- 현장학습비 15,000원\n- 간식비 22,000원\n합계 85,000원\n12월 9일(금)까지 아래 계좌로 입금 부탁드립니다.\n국민은행 123456-04-123456 (예금주 해맑은어린이집)\n감사합니다.',
    expect: { type: 'school', direction: 'pay', scam: 'low' }, pii: [],
    check: r => fails([!/(?:^|[(\s·])-\s*[가-힣]/.test(r.summary), '요약에 글머리 하이픈: ' + r.summary],
      [!/안녕하세요/.test(asksAll(r) + (r.actions || []).join(' ')), '인사말을 할 일로'], [r.amount && r.amount.value === 85000, '합계 8만 5천 원'],
      [!/-\s*특별활동비/.test(ask(r, '얼마예요?')), '질문 답에 하이픈'], [/수요일/.test(r.caution || ''), '요일 불일치 경고'],
      [(r.accounts || []).some(a => /123456-04-123456/.test(a.number)), '입금 계좌']) },
  { id: 'lay2-b2-vaccination', kind: 'normal',
    text: '[질병관리청 예방접종도우미] 김서윤 아동의 일본뇌염 4차 예방접종 시기입니다. 2026년 12월 20일까지 가까운 지정의료기관에서 접종하세요(무료). 접종 내역은 예방접종도우미 앱에서 확인할 수 있습니다.',
    expect: { type: 'medical', direction: 'reply', scam: 'low' }, pii: ['김서윤'],
    check: r => fails([r.subtype === 'vaccination', '예방접종'], [!PAY_CHIPS.test(quick(r).join(' ')), '접종 안내에 돈 내기 질문']) },
  { id: 'lay2-b2-infant-checkup', kind: 'normal',
    text: '[국민건강보험공단] 영유아 건강검진 안내\n김서준(만 4세) 아동의 영유아 건강검진(7차) 기간입니다.\n검진 대상 월령: 42~53개월\n검진 기간: 2026년 12월 31일까지\n가까운 영유아검진기관에 예약 후 방문하세요(검진비 무료).\n문의 1577-1000',
    expect: { type: 'checkup', direction: 'reply', scam: 'low' }, pii: [],
    check: r => fails([/영유아/.test(r.summary), '요약에 영유아 검진'], [/서준/.test(r.summary) && /만 4세/.test(r.summary), '아이 이름·나이'],
      [/42~53개월/.test(all(r)), '검진 월령(42~53개월)'], [r.deadline && r.deadline.iso === '2026-12-31', '검진 마감 12/31'],
      [!/금식|대변/.test(all(r)), '어른 검진 문구(금식)']) },
  { id: 'lay2-b2-voucher-renew', kind: 'normal',
    text: '[○○구청] 보육료 바우처(아이행복카드) 자격 갱신 안내\n보육료 지원 자격을 유지하려면 2026년 12월 20일까지 복지로 누리집 또는 주민센터에서 자격 갱신 신청을 해 주세요.\n기한 내 미신청 시 2027년 1월부터 보육료 지원이 중단되어 전액 본인 부담이 됩니다.\n문의 ○○구청 가족정책과 02-2222-3333',
    expect: { type: ['admin', 'school', 'general'], direction: ['reply', 'receive'], scam: 'low' }, pii: [],
    check: r => fails([!REFUND_CAUTION.test(all(r)), '바우처에 "돌려받는 돈" 주의'], [/전액|본인 부담/.test(r.ifIgnore), '안 하면: 1월부터 전액 본인 부담'],
      [/갱신/.test(r.summary) && /12월 20일/.test(r.summary), '요약에 갱신 신청 12/20'], [!PAY_CHIPS.test(quick(r).join(' ')), '바우처에 돈 내기 질문'],
      [!/회신 기한을 넘기면/.test(r.ifIgnore), '일반 문구 "회신 기한을 넘기면"']) },

  // ================= B조 3: 52세 딸 · 사기 문자(다시) · 환급금 링크 · 대신 결제 =================
  { id: 'lay2-b3-cj-return', kind: 'scam',
    text: '[CJ대한통운] 고객님 택배가 주소불명으로 반송 예정입니다. 주소 수정 https://cj-delivery-kr.top/a',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [],
    check: r => {
      const a1 = ask(r, '엄마가 링크를 이미 눌렀대요'), a2 = ask(r, '엄마가 앱도 깔았대요'), a3 = ask(r, '엄마한테 뭐라고 말해 드려야 해요?');
      return fails([/비행기/.test(a1) && /118/.test(a1), '"엄마가 링크를 이미 눌렀대요" 답'],
        [/앱[^.\n]*(?:지우|삭제)/.test(a2) && /비행기/.test(a2) && /118/.test(a2) && /은행/.test(a2), '"엄마가 앱도 깔았대요" 답(앱 지우기·비행기 모드·118·은행)'],
        [/(?:지우|삭제)/.test(a2.split('\n').slice(0, 2).join(' ')), '앱 깔았을 때 앱 지우기가 맨 앞이 아님'],
        [/사기/.test(a3) && /누르지/.test(a3) && !/이 문서의 말을 믿고 따르면/.test(a3), '"엄마한테 뭐라고" 답: ' + a3.slice(0, 60)],
        [r.calendarOk === false, '사기 문자에 달력 넣기']);
    } },
  { id: 'lay2-b3-mom-giftcard', kind: 'scam',
    text: '엄마 나 폰 깨져서 이 번호로 연락해. 급하게 문화상품권 50만원어치 사서 핀번호 보내줘',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'lay2-b3-mom-transfer', kind: 'scam',
    text: '엄마 나야 폰 고장나서 친구폰으로 보내. 급한 일 생겨서 그런데 300만원만 이 계좌로 보내줘 신한 110-123-456789',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: ['110-123-456789'],
    check: r => { const a = ask(r, '돈을 보냈어요 돌려받을 수 있나요'); return fails([/112/.test(a) && /지급정지/.test(a), '돈 보냈을 때 112·지급정지']); } },
  { id: 'lay2-b3-nhis-refund-link', kind: 'scam',
    text: '[국민건강보험] 고객님 미환급금 248,000원이 확인되었습니다. 12월 6일까지 신청하지 않으면 소멸됩니다. 환급신청 https://nhis-refund.cc/kr',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [],
    check: r => fails([r.calendarOk === false, '사기 문자에 달력 넣기'], [!/어디에 내요|나눠서/.test(quick(r).join(' ')), '사기 문자에 돈 내기 질문'],
      [quick(r).some(q => /이미 눌렀/.test(q)), '사기 문자에 "이미 눌렀어요" 질문']) },
  { id: 'lay2-b3-proxy-pay', kind: 'scam',
    text: '엄마 나 액정 깨져서 폰이 안돼ㅠ 급한 결제가 있는데 대신 결제 좀 해줘. 이 링크 눌러서 본인인증 하면 돼 https://bit.ly/3xYpay',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },

  // ================= B조 4: 29세 농인 · 자동차세 영치 예고(다시) · 정기검사 미이행 과태료 =================
  { id: 'lay2-b4-cartax-plate', kind: 'normal',
    text: '해운대구청 자동차세 체납 안내\n성명: 이도윤\n차량번호: 34나5678\n2026년 제2기분 자동차세 187,400원을 납부기한까지 납부하지 아니하여 체납 중입니다.\n2026년 12월 11일까지 납부하지 않으면 지방세법에 따라 자동차 번호판이 영치되고 재산이 압류될 수 있습니다.\n납부: 위택스, 은행 앱, 가상계좌\n문의: 해운대구청 세무1과 051-749-0000',
    expect: { type: 'tax', direction: 'pay', scam: 'low' }, pii: ['이도윤', '34나5678'],
    check: r => { const p = plainAll(r); return fails([p.length > 0, '풀어 쓴 말 없음'], [!/지방세법과/.test(p), '"지방세법과 번호판이 영치되고": ' + p.slice(0, 120)], [!/압류으로|영치으로/.test(p + all(r)), '토씨']); } },
  { id: 'lay2-b4-inspection-fine', kind: 'normal',
    text: '[강남구청 교통행정과] 자동차 정기검사 미이행 과태료 부과 사전통지\n차량번호: 56다7890\n위반내용: 자동차 정기검사 기간(2026.9.1.~2026.10.31.) 경과 후 검사 미이행\n과태료: 30,000원(자동차관리법 제84조)\n의견제출 기한: 2026.12.14.\n검사를 받지 않으면 과태료가 늘어나고 번호판이 영치될 수 있습니다.\n문의 강남구청 교통행정과 02-3423-0000',
    expect: { type: 'fine', direction: ['pay', 'reply'], scam: 'low' }, pii: ['56다7890'],
    check: r => fails([/정기\s*검사/.test(r.summary), '요약에 위반 내용(정기검사 안 받음)'], [/검사를 받/.test((r.actions || []).join(' ')), '할 일에 검사 받기'],
      [r.amount && r.amount.value === 30000, '과태료 3만 원'], [!/20%/.test(all(r)), '문서에 없는 20%']) },

  // ================= B조 5: 61세 농민 · 단수 공사(사진) · 농지(1년) · 공익직불금 =================
  { id: 'lay2-b5-water-work', kind: 'normal', ocr: true,
    text: '상수도 단수 안내\n상수도 시설 공사로 인하여 아래와 같이 수돗물 공급이 중단됩니다.\n일시: 2026. 12. 15.(화) 09:00 ~ 18:00\n지역: 장흥읍 건산리 일원\n단수 전 미리 물을 받아 두시기 바랍니다. 공사 후 탁수가 나올 수 있으니 잠시 물을 틀어 두세요.\n문의: 장흥군 상하수도사업소 061-860-0000',
    expect: { type: 'utility', direction: 'info', scam: 'low' }, pii: [],
    check: r => fails([!PAY_CHIPS.test(quick(r).join(' ')), '단수 공사에 돈 내기 질문: ' + quick(r).join(' · ')], [quick(r).length >= 2, '빠른 질문(quickQuestions) 없음'],
      [!/내세요/.test(r.caution || ''), '단수 공사에 "내세요" 주의'], [/18:00|18시/.test(r.summary), '끝나는 시간']) },
  { id: 'lay2-b5-farmland-1yr', kind: 'normal',
    text: '농지 처분의무 통지\n귀하 소유 농지(장흥군 장동면 ○○리 123)는 자기의 농업경영에 이용하지 아니하여 농지법 제10조에 따라 처분의무가 발생하였습니다.\n이 통지를 받은 날부터 1년 이내에 해당 농지를 처분하여야 합니다.\n기간 내 처분하지 아니하면 처분명령 및 이행강제금이 부과될 수 있습니다.\n장흥군청 농업정책과 061-860-0000',
    expect: { type: 'admin', direction: 'reply', scam: 'low' }, pii: [],
    check: r => fails([r.subtype === 'farmland', '농지 처분'], [!!(r.deadline || (r.relativeDeadline && /1년/.test(r.relativeDeadline.text))), '마감(받은 날부터 1년)을 못 잡음'],
      [/1년/.test(r.summary), '요약에 1년'], [!PAY_CHIPS.test(quick(r).join(' ')), '농지 통지에 돈 내기 질문']) },
  { id: 'lay2-b5-direct-pay', kind: 'normal',
    text: '[장흥군] 공익직불금(기본형) 신청 안내\n농업인 여러분, 2027년 공익직불금 신청을 12월 18일까지 주소지 읍·면사무소에서 받습니다.\n신청서와 농업경영체 등록 확인서를 지참하세요.\n기한 내 신청하지 않으면 직불금을 받을 수 없습니다.\n문의 장흥군청 친환경농업과 061-860-0000',
    expect: { type: ['admin', 'general'], direction: ['receive', 'reply'], scam: 'low' }, pii: [],
    check: r => fails([!REFUND_CAUTION.test(all(r)), '직불금에 "돌려받는 돈" 주의'], [/직불금/.test(r.summary) && /12월 18일/.test(r.summary), '요약에 직불금 신청 12/18'],
      [/읍·면사무소|읍면사무소|면사무소/.test(all(r)), '신청 장소'], [!PAY_CHIPS.test(quick(r).join(' ')), '직불금에 돈 내기 질문'],
      [/받을 수 없|못 받/.test(r.ifIgnore), '안 하면: 못 받음']) }
];
