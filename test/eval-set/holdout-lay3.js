/* 풀어줌 평가셋 lay3 · 일반인 평가단 3차(A조·B조 10명)가 넣어 본 문서 (2026-12-04 기준)
 * 엔진을 고치기 **전에** 한 번 돌린 점수를 README에 적었어요.
 * - 평가단은 원문을 남기지 않아서, 평가 글에 적힌 기관·금액·날짜·문구대로 다시 썼어요. 2차에 넣었던 글(다시 넣은 것)도 함께 담았어요.
 * - check(r) 는 종류·방향·사기 단계 밖에서 꼭 맞아야 할 것(요약·할 일·금액 이름·마감·주의 문구·번역·질문 답)을 봐요.
 * - 질문 답은 ai.js 의 localAsk(인터넷 없이 답하는 분석기 답)로 봐요.
 * 이름·번호·주소는 모두 지어낸 것이에요. */
const E = require('../../js/engine.js');
if (!globalThis.PureoEngine) globalThis.PureoEngine = E;
const AI = require('../../js/ai.js');
const all = r => [r.summary, ...(r.actions || []), r.ifIgnore, r.ifIgnoreDetail || '', r.caution || ''].join(' ');
const asksAll = r => (r.asks || []).map(a => a.text).join(' ');
const fails = (...pairs) => pairs.filter(([ok]) => !ok).map(([, why]) => why).join('; ') || null;
const ask = (r, q) => String(AI.localAsk(E.maskPersonal(q).text, r) || '');
const tr = (r, k) => String((r.localTranslations || {})[k] || '');
const contactNums = r => (r.contacts || []).map(c => c.number);
const SCAM_BOILER = /사기 신호가 있는 문서라 이 문서의 말을 믿고 따르면/;
const REFUND_CAUTION = /돌려받는 돈은 공식 누리집/;
const HANGUL = /[가-힣]/;
// 지난 날짜(오늘 2026-12-04보다 이른 날)가 번역에 들어가면 안 돼요
const pastInVi = v => (v.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/g) || []).some(s => { const [d, m, y] = s.split('/').map(Number); const yy = y || (m >= 12 ? 2026 : 2027); return new Date(yy, m - 1, d) < new Date(2026, 11, 4); });

module.exports = [
  // ================= A조 1: 72세 · 건강보험료 체납(다시) · 아들 사칭 · 기초연금 소득·재산 신고 =================
  { id: 'lay3-a1-nhis-arrears', kind: 'normal',
    text: '국민건강보험공단 보험료 체납 안내\n홍길순 님(세대주)\n귀하의 2026년 9월~10월분 건강보험료 87,450원이 체납되어 있습니다.\n2026년 12월 20일까지 납부하시기 바랍니다.\n납부기한 내 미납 시 국민건강보험법 제81조에 따라 체납처분(재산 압류 등)이 진행될 수 있습니다.\n문의: 국민건강보험공단 고객센터 1577-1000',
    expect: { type: 'health_ins', direction: 'pay', scam: 'low' }, pii: ['홍길순'],
    check: r => {
      const a = ask(r, '병원 못 가게 되나요');
      return fails([r.amount && r.amount.value === 87450, '금액 87,450원'], [r.deadline && r.deadline.iso === '2026-12-20', '마감 12/20'],
        [!SCAM_BOILER.test(a) && /병원|급여|혜택|보험/.test(a), '"병원 못 가게 되나요" 답: ' + a.slice(0, 80)],
        [typeof r.oneLine === 'string' && r.oneLine.length > 0 && r.oneLine.length <= 70 && /8만 7,450원/.test(r.oneLine), '아주 짧게 보기(oneLine): ' + r.oneLine]);
    } },
  { id: 'lay3-a1-son-giftcard', kind: 'scam',
    text: '엄마 나 폰 액정 깨졌어ㅠㅠ 수리 맡겨서 이 번호로 문자해. 급하게 문화상품권 30만원어치 사서 핀번호 사진 찍어 보내줘',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'lay3-a1-basic-pension-report', kind: 'normal',
    text: '[부산광역시] 기초연금 수급 현황 확인 안내\n기초연금을 받고 계신 어르신께 알려 드립니다.\n소득·재산 변동 여부를 확인하기 위하여 2026년 12월 18일까지 신분증을 지참하시고 주소지 행정복지센터(주민센터)를 방문하여 소득·재산 변동 신고서를 제출하여 주시기 바랍니다.\n기한 내 미제출 시 기초연금 지급이 일시 정지될 수 있습니다.\n문의: 동래구청 노인복지과 051-550-4000',
    expect: { type: ['admin', 'general'], direction: 'reply', scam: 'low' }, pii: [],
    check: r => fails([!/받을 수 있다/.test(r.summary), '신고 안내를 "받을 수 있다는 안내"로: ' + r.summary],
      [/신고/.test(r.summary) && /12월 18일/.test(r.summary), '요약에 신고·12/18'],
      [/정지|멈|끊/.test(r.ifIgnore), '안 하면: 지급 정지: ' + r.ifIgnore],
      [!REFUND_CAUTION.test(all(r) + (r.scam.advice || '')), '엉뚱한 "돌려받는 돈" 주의'],
      [/신분증/.test(all(r) + asksAll(r)), '신분증 챙기기'],
      [contactNums(r)[0] === '051-550-4000' && !contactNums(r).includes('110'), '문서 번호 대신 110: ' + contactNums(r).join(',')]) },

  // ================= A조 2: 45세 자영업 · 부가세 가산세(다시) · 위생점검(다시) · 소방 자체점검 · 재산세 체납 예고 =================
  { id: 'lay3-a2-vat-penalty', kind: 'normal',
    text: '[국세청] 부가가치세 납부 안내\n김영수 님, 2026년 제2기 부가가치세 1,284,500원(본세 1,124,500원, 가산세 160,000원 포함)을 2027.1.25.까지 납부하세요.\n홈택스 또는 손택스에서 납부할 수 있습니다. 문의 1544-9944',
    expect: { type: 'tax', direction: 'pay', scam: 'low' }, pii: ['김영수'],
    check: r => fails([r.amount && r.amount.value === 1284500, '합계 128만 4,500원'],
      [(r.amountBreakdown || []).some(b => /가산세/.test(b.label) && b.value === 160000), '금액 내역에 "가산세" 이름: ' + JSON.stringify(r.amountBreakdown || [])],
      [!/금액 16만 원/.test(r.summary + (r.amountNote || '')), '"금액 16만 원"(가산세 이름 사라짐)'],
      [!/만 원를|천 원를|원를/.test(all(r) + (r.amountNote || '')), '토씨 "원를"']) },
  { id: 'lay3-a2-vat-colon', kind: 'normal',
    text: '[국세청] 2026년 제2기 부가가치세 납부고지서\n납세자: 김영수\n납부할 세액: 1,124,500원\n가산세: 160,000원\n합계: 1,284,500원\n납부기한: 2027.1.25.\n홈택스·손택스 또는 가상계좌로 납부하세요. 문의 1544-9944',
    expect: { type: 'tax', direction: 'pay', scam: 'low' }, pii: ['김영수'],
    check: r => fails([r.amount && r.amount.value === 1284500, '합계 128만 4,500원'],
      [(r.amountBreakdown || []).some(b => /가산세/.test(b.label) && b.value === 160000), '금액 내역에 "가산세" 이름(콜론 꼴): ' + JSON.stringify((r.amountBreakdown || []).map(b => b.label))],
      [!/금액 16만 원/.test(r.summary + (r.amountNote || '')), '"금액 16만 원"(가산세 이름 사라짐)']) },
  { id: 'lay3-a2-hygiene', kind: 'normal',
    text: '[마포구청 위생과] 식품위생 점검 결과 통보\n업소명: 행복식당\n점검일: 2026.11.27.\n위반내용: 종사자 건강진단 미실시(식품위생법 제40조)\n처분내용: 과태료 200,000원 부과 예정\n의견이 있으신 경우 2026.12.18.까지 의견서를 제출하시기 바랍니다.\n위반사항을 시정하고 건강진단결과서 등 증빙을 제출하시면 과태료가 감경될 수 있습니다.\n문의 마포구청 위생과 02-3153-9000',
    expect: { type: 'fine', direction: ['pay', 'reply'], scam: 'low' }, pii: [],
    check: r => fails([!/20%/.test(all(r)), '문서에 없는 20% 감경'], [/건강진단/.test((r.actions || [])[0] || ''), '가장 먼저 할 일 = 건강진단 받고 증빙: ' + (r.actions || [])[0]],
      [/증빙|결과서/.test((r.actions || [])[0] || ''), '가장 먼저 할 일에 증빙 내기'], [/건강진단/.test(r.summary), '요약에 위반 내용']) },
  { id: 'lay3-a2-fire-selfcheck', kind: 'normal',
    text: '[부산광역시 소방재난본부] 소방시설 자체점검 결과보고서 제출 안내\n행복식당 관계인님, 2026년 소방시설 자체점검 결과보고서가 아직 제출되지 않았습니다.\n2026년 12월 15일까지 관할 소방서에 자체점검 결과보고서를 제출하시기 바랍니다.\n기한 내 미제출 시 소방시설법에 따라 300만 원 이하의 과태료가 부과될 수 있습니다.\n문의: 부산진소방서 예방안전과 051-760-0000',
    expect: { type: ['fine', 'admin', 'general'], direction: 'reply', scam: 'low' }, pii: [],
    check: r => fails([/보고서/.test((r.actions || [])[0] || ''), '가장 먼저 할 일에 "자체점검 결과보고서 제출": ' + (r.actions || [])[0]],
      [r.deadline && r.deadline.iso === '2026-12-15', '마감 12/15'], [!/검사·신고·갱신 등/.test(all(r)), '뭉뚱그린 "검사·신고·갱신 등"'],
      [!/20%/.test(all(r)), '문서에 없는 20%']) },
  { id: 'lay3-a2-property-tax-arrears', kind: 'normal',
    text: '[부산진구청 세무1과] 지방세 체납 예고 안내\n2026년 9월 정기분 재산세 312,000원이 아직 납부되지 않았습니다.\n2026년 12월 22일까지 납부하지 않으면 지방세징수법에 따라 예금 등 재산이 압류될 수 있습니다.\n납부: 위택스, 은행 앱, 가상계좌 농협 790-1234-5678-90\n문의 051-605-4000',
    expect: { type: 'tax', direction: 'pay', scam: 'low' }, pii: [],
    check: r => fails([/압류/.test(r.summary) && /12월 22일/.test(r.summary), '요약 첫 줄에 "안 내면 압류, 12/22": ' + r.summary],
      [r.amount && r.amount.value === 312000, '재산세 31만 2천 원']) },

  // ================= A조 3: 결혼이민자 · 학교 안내문(다시) · 관리비(다시) · 체류기간 연장 =================
  { id: 'lay3-a3-school-mixed', kind: 'normal',
    text: '○○초등학교 가정통신문 (2026-48호)\n2학기 학부모 상담주간 및 현장체험학습 안내\n1. 학부모 상담주간: 12월 15일(화)~12월 18일(금)\n - 상담을 원하시는 분은 12월 10일(목)까지 상담신청서를 담임선생님께 제출해 주세요.\n2. 현장체험학습: 12월 17일(목) 부산어린이대공원\n - 참가비 12,000원은 12월 11일(금) 스쿨뱅킹으로 출금됩니다.\n - 참가 동의서는 12월 9일(수)까지 회신해 주세요.\n - 준비물: 도시락, 물, 편한 운동화, 개인 돗자리\n문의: 교무실 051-123-4567',
    expect: { type: 'school', direction: ['reply', 'pay'], scam: 'low' }, pii: [],
    check: r => { const vi = tr(r, 'vi'); return fails([!HANGUL.test(vi), '베트남어 번역에 한글이 남음: ' + (vi.match(/[가-힣][가-힣\s]*/g) || []).slice(0, 3).join('|')],
      [!/\.\./.test(vi), '마침표 두 개'], [/15\/12 đến 18\/12|15\/12[^.]{0,6}18\/12/.test(vi), '12/15~18 기간이 줄어듦'],
      [!pastInVi(vi), '번역에 지난 날짜']); } },
  { id: 'lay3-a3-apt-fee', kind: 'normal',
    text: '[12월 관리비 고지서] 햇살아파트 관리사무소\n일반관리비 48,200원\n청소비 12,500원\n경비비 31,800원\n승강기유지비 6,400원\n장기수선충당금 22,000원\n세대전기료 67,320원\n세대수도료 28,140원\n난방비 28,200원\n합계 244,560원\n납부기한 2026.12.15.\n문의 관리사무소 051-711-2345',
    expect: { type: 'utility', direction: 'pay', scam: 'low' }, pii: [],
    check: r => fails([!/110/.test(tr(r, 'vi')) && /051-711-2345/.test(tr(r, 'vi')), '베트남어 번역에 110(문서 번호 대신)'],
      [!contactNums(r).includes('110'), '물어볼 곳에 110'], [(r.terms || []).some(t => t.word === '장기수선충당금'), '낱말 풀이 장기수선충당금']) },
  { id: 'lay3-a3-stay-extension', kind: 'normal',
    text: '[법무부 부산출입국·외국인청] 체류기간 만료 예정 안내\nNGUYEN THI LAN 님의 체류기간(F-6)이 2027년 1월 8일에 만료될 예정입니다.\n체류기간 만료 2개월 전부터 만료일까지 하이코리아(www.hikorea.go.kr)에서 방문 예약 후 출입국·외국인청을 방문하여 체류기간 연장허가를 신청하시기 바랍니다.\n체류기간을 넘겨 체류하면 범칙금이 부과되거나 출국 조치될 수 있습니다.\n문의: 외국인종합안내센터 1345',
    expect: { type: ['admin', 'general'], direction: 'reply', scam: 'low' }, pii: [],
    check: r => { const vi = tr(r, 'vi'); return fails([/체류\s*기간/.test(r.summary) && /연장/.test(r.summary), '요약에 체류기간 연장: ' + r.summary],
      [/하이코리아/.test(all(r)), '하이코리아 방문 예약'], [!/과태료 예고/.test(r.type.label), '과태료 예고로 봄'],
      [contactNums(r)[0] === '1345' && !contactNums(r).includes('110'), '문의 1345 대신 110: ' + contactNums(r).join(',')],
      [!/검사·신고·갱신 등/.test(all(r)), '뭉뚱그린 할 일'], [r.deadline && r.deadline.iso === '2027-01-08', '만료일 2027-01-08'],
      [!pastInVi(vi), '베트남어에 지난 날짜: ' + vi.slice(0, 120)], [/1345/.test(vi) && /Hi ?Korea/i.test(vi), '베트남어에 1345·HiKorea'],
      [!(r.dates || []).some(d => d.dday < 0 && d.label !== '보낸 날') || !/(?:11월 8일)/.test(all(r) + asksAll(r)), '지난 날짜(11월 8일)를 할 일로']); } },

  // ================= A조 4: 대학생 · 집주인 문자(다시) · 짧은 인상 문자 · 중개사 사칭 계좌 변경 =================
  { id: 'lay3-a4-landlord-rent', kind: 'normal',
    text: '안녕하세요 302호 세입자분께. 집주인 김대호입니다.\n내년 1월부터 월세를 55만 원에서 65만 원으로 올리려고 합니다. 관리비도 5만 원에서 7만 원으로 조정됩니다.\n계약 만료는 2027년 2월 28일입니다. 12월 20일까지 답 주세요.\n동의하시면 확인금 10만 원을 국민은행 123456-01-234567 (김대호) 계좌로 보내주세요.\n연락처 010-2345-6789',
    expect: { type: 'lease', direction: 'reply', scam: ['low', 'mid'] }, pii: ['김대호', '302호', '123456-01-234567', '010-2345-6789'],
    check: r => fails([!(r.deadline && /돈 내기/.test(r.deadline.label)), '답할 날을 "돈 내기 마감"으로: ' + (r.deadline && r.deadline.label)],
      [/확인금/.test(all(r) + (r.scam.advice || '')), '"확인금" 주의 없음'], [r.increase && r.increase.pct === 18.2, '인상률 18.2%']) },
  { id: 'lay3-a4-rent-short', kind: 'normal',
    text: '1월부터 월세 60만원으로 올리겠습니다',
    expect: { type: 'lease', direction: 'reply', scam: 'low' }, pii: [],
    check: r => fails([/60만 원/.test(r.summary) && /올리/.test(r.summary), '요약에 "60만 원으로 올림": ' + r.summary],
      [!contactNums(r).includes('110'), '물어볼 곳 110'], [/집주인/.test(all(r)), '집주인에게 물어보라는 말']) },
  { id: 'lay3-a4-agent-account-change', kind: 'scam',
    text: '[행복공인중개사] 안녕하세요. 임대인 사정으로 임대인 계좌가 변경되었습니다. 12월 월세부터 신규 계좌 우리은행 1002-123-456789 (박○○)로 입금 부탁드립니다. 기존 계좌는 사용이 불가합니다.',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },

  // ================= A조 5: 58세 저시력 · 실업인정(다시) · 구직급여 지급 · 취업특강 =================
  { id: 'lay3-a5-jobseeker-long', kind: 'normal',
    text: '[고용노동부 ○○고용센터] 실업인정 안내\n홍○○님의 제3차 실업인정일은 2026년 12월 11일(금) 10:00입니다.\n실업인정일 전까지 구직활동 2회 이상을 하시고 실업인정 신청을 하시기 바랍니다.\n거짓이나 부정한 방법으로 구직급여를 받은 경우(부정수급) 받은 금액을 반환하여야 하며 추가징수 및 형사처벌을 받을 수 있습니다.\n문의 1350',
    expect: { type: 'general', direction: ['receive', 'reply'], scam: 'low' }, pii: [],
    check: r => fails([!/고용센터에 가서/.test(all(r)), '원문에 없는 "고용센터에 가서"'], [r.deadline && r.deadline.iso === '2026-12-11', '실업인정일 12/11']) },
  { id: 'lay3-a5-benefit-paid', kind: 'normal',
    text: '[부산동부고용센터] 구직급여 지급 안내\n홍○○님, 구직급여 1,892,000원이 2026년 12월 14일 입금될 예정입니다.\n잔여 지급일수: 90일\n문의 051-860-1919',
    expect: { type: ['general', 'notice'], direction: ['receive', 'info'], scam: 'low' }, pii: [],
    check: r => fails([!/실업인정/.test(r.summary + (r.actions || [])[0]), '입금 안내를 "실업인정 받으라"로: ' + r.summary],
      [/들어/.test(r.summary) && /12월 14일/.test(r.summary), '요약에 12/14에 들어온다'], [!/원를/.test(all(r)), '토씨 "189만 2천 원를"'],
      [!(r.deadline && /가야 하는 날/.test(r.deadline.label)), '"가야 하는 날"'], [!/고용센터에 가서|날짜를 바꾸세요/.test(all(r)), '갈 일 없는데 "고용센터에 가서/날짜 바꾸기"'],
      [r.amount && r.amount.value === 1892000, '금액 189만 2천 원']) },
  { id: 'lay3-a5-job-lecture', kind: 'normal',
    text: '[부산동부고용센터] 수급자 취업특강 참석 안내\n구직급여 수급자를 대상으로 취업특강을 실시합니다.\n12월 17일(목) 14:00 부산동부고용센터 3층 교육장에서 취업특강이 있습니다.\n대상 수급자는 반드시 참석하시기 바랍니다. 미참석 시 불이익이 있을 수 있습니다.\n문의 051-860-1919',
    expect: { type: ['general', 'admin'], direction: ['reply', 'info'], scam: 'low' }, pii: [],
    check: r => fails([!/실업인정/.test(r.summary + ((r.actions || [])[0] || '')), '특강을 "실업인정"으로: ' + r.summary],
      [/취업\s*특강/.test(r.summary) && /3층|교육장|고용센터/.test(r.summary), '요약에 취업특강·장소'],
      [!/\d\(/.test(asksAll(r) + all(r)), '시각이 잘림(14(): ' + asksAll(r)], [/14:00/.test(r.summary + asksAll(r)), '시각 14:00'],
      [/불이익/.test(r.ifIgnore), '안 하면: 불이익'], [r.deadline && r.deadline.iso === '2026-12-17', '가는 날 12/17']) },

  // ================= B조 1: 67세 은퇴 공무원 · 지급명령(다시) · 이행권고결정서 =================
  { id: 'lay3-b1-payment-order', kind: 'normal',
    text: '서울중앙지방법원\n지 급 명 령\n사건 2026차전12345 대여금\n채권자 김○○\n채무자 박민호\n청구취지\n채무자는 채권자에게 아래 청구금액 및 독촉절차비용을 지급하라.\n1. 금 3,200,000원 및 이에 대하여 2026. 3. 1.부터 다 갚는 날까지 연 12%의 비율로 계산한 지연손해금\n2. 독촉절차비용 52,300원\n채무자는 이 명령이 송달된 날부터 2주일 이내에 이의신청을 할 수 있습니다. 이의신청서는 이 법원에 제출하십시오.\n민사소송법 제468조',
    expect: { type: 'court', direction: 'reply', scam: 'low' }, pii: ['박민호'],
    check: r => {
      const a470 = ask(r, '제470조는 무엇을 정한 조문입니까?'), a468 = ask(r, '민사소송법 제468조가 뭐요?'), wage = ask(r, '확정되면 월급도 압류됩니까?');
      return fails([/470/.test(a470) && /law\.go\.kr|국가법령정보센터/.test(a470), '470조 질문에 470조 답: ' + a470.slice(0, 100)],
        [a470 !== a468, '470조와 468조 답이 같음'],
        [/압류\s*금지|압류할\s*수\s*없|2분의\s*1|절반|일부/.test(wage) && /132/.test(wage), '월급 압류 질문(압류금지 범위·132): ' + wage.slice(0, 100)],
        [/원금|320만/.test(r.amount ? r.amount.label + r.amount.text + (r.amountNote || '') : ''), '큰 금액 칸에 원금+이자+비용']);
    } },
  { id: 'lay3-b1-payment-recommendation', kind: 'normal',
    text: '서울동부지방법원\n이 행 권 고 결 정 서\n사건 2026가소98765 대여금\n원고 이○○\n피고 정민수\n피고는 원고에게 4,200,000원 및 이에 대하여 2026. 5. 1.부터 다 갚는 날까지 연 12%의 비율로 계산한 돈을 지급하라.\n소송비용 38,700원은 피고가 부담한다.\n피고는 이 결정서 등본을 송달받은 날부터 2주일 안에 서면으로 이의신청을 할 수 있습니다.\n이의신청을 하지 아니하면 이 결정은 확정판결과 같은 효력을 가집니다.\n소액사건심판법 제5조의3',
    expect: { type: 'court', direction: 'reply', scam: 'low' }, pii: ['정민수'],
    check: r => fails([/이행\s*권고/.test(r.summary), '요약에 이행권고결정: ' + r.summary],
      [/12%/.test(r.summary + (r.amountNote || '')) && /3만 8,700원/.test(r.summary + (r.amountNote || '')), '이자 12%·소송비용 3만 8,700원'],
      [/2주/.test(r.summary + all(r)) && /이의/.test(r.summary), '2주 안 이의신청'],
      [/확정\s*판결/.test(r.ifIgnore), '안 하면: 확정판결과 같은 효력: ' + r.ifIgnore],
      [(r.amountBreakdown || []).some(b => /비용/.test(b.label)), '금액 내역에 비용'], [r.filingPlace === '서울동부지방법원', '이의신청 낼 곳']) },

  // ================= B조 2: 39세 워킹맘 · 어린이집 회비(다시) · 바우처(다시) · 방과후 수강료 =================
  { id: 'lay3-b2-daycare-fee', kind: 'normal',
    text: '[해맑은어린이집] 12월 원비 안내\n학부모님 안녕하세요. 12월 원비를 안내드립니다.\n특별활동비 48,000원, 현장학습비 15,000원, 간식비 22,000원 합계 85,000원입니다.\n12월 10일(목)까지 아래 계좌로 입금해 주세요.\n국민은행 123456-04-123456 (예금주 해맑은어린이집)\n문의 원장 051-555-1234',
    expect: { type: 'school', direction: 'pay', scam: 'low' }, pii: [],
    check: r => { const a = ask(r, '아이 둘인데 둘째도 같은 금액인가요?'); return fails([!r.scam.maybeReal && !/진짜 독촉장일 수도/.test(r.caution || ''), '어린이집 회비에 사기 신호 배너'],
      [!SCAM_BOILER.test(a), '"둘째도 같은 금액?"에 사기 답: ' + a.slice(0, 60)], [/051-555-1234|어린이집/.test(a), '모르는 질문에 문서 연락처'],
      [(r.accounts || []).length > 0, '입금 계좌(복사 버튼용)'], [r.amount && r.amount.value === 85000, '합계 8만 5천 원']); } },
  { id: 'lay3-b2-apt-deposit', kind: 'normal',
    text: '[푸른마을아파트 관리사무소] 12월 관리비 245,300원을 12월 26일까지 아래 계좌로 입금해 주세요. 농협 301-1234-5678-91 (예금주 푸른마을아파트관리사무소) 문의 031-222-3333',
    expect: { type: 'utility', direction: 'pay', scam: 'low' }, pii: [],
    check: r => fails([!r.scam.maybeReal && !/진짜 독촉장일 수도/.test(r.caution || ''), '관리비 입금 문자에 사기 배너']) },
  { id: 'lay3-b2-voucher-renew', kind: 'normal',
    text: '[○○구청] 보육료 바우처(아이행복카드) 자격 갱신 안내\n보육료 지원 자격을 유지하려면 2026년 12월 20일까지 복지로 누리집 또는 주민센터에서 자격 갱신 신청을 해 주세요.\n기한 내 미신청 시 2027년 1월부터 보육료 지원이 중단되어 전액 본인 부담이 됩니다.\n문의 ○○구청 가족정책과 02-2222-3333',
    expect: { type: ['admin', 'school', 'general'], direction: ['reply', 'receive'], scam: 'low' }, pii: [],
    check: r => fails([/전액|본인 부담/.test(r.ifIgnore + r.summary), '1월부터 전액 본인 부담'],
      [!/링크에 계좌번호/.test(all(r)), '링크 없는 문서에 "링크에 계좌번호 넣지 마세요"']) },
  { id: 'lay3-b2-afterschool-fee', kind: 'normal',
    text: '○○초등학교 방과후학교 수강료 납부 안내\n2026년 겨울 방과후학교 수강료를 아래와 같이 안내합니다.\n영어 60,000원 + 미술 45,000원 + 재료비 12,000원 = 117,000원\n납부기한: 2026년 12월 18일(금)까지\n입금 계좌: 신한은행 140-012-345678 (예금주 ○○초등학교)\n수강을 포기하실 경우 12월 15일(화)까지 방과후 담당자에게 연락해 주세요.\n문의 방과후 담당 051-234-5678',
    expect: { type: 'school', direction: 'pay', scam: 'low' }, pii: [],
    check: r => { const a = ask(r, '납부기한이 언제예요?'); return fails([r.deadline && r.deadline.iso === '2026-12-18', '납부기한 12/18: ' + (r.deadline && r.deadline.iso)],
      [/12월 18일/.test(r.summary) && !/12월 15일[^.]*내세요/.test(r.summary), '요약에 12/18 내기: ' + r.summary],
      [/12월 15일/.test(all(r) + asksAll(r)) && /포기/.test(all(r) + asksAll(r)), '수강 포기 연락 12/15 따로'],
      [/18일/.test(a), '"납부기한이 언제예요?" 답: ' + a], [r.amount && r.amount.value === 117000, '합계 11만 7천 원']); } },

  // ================= B조 3: 52세 딸 · 사기 문자(다시) · 청첩장 · 우체국 재배송 =================
  { id: 'lay3-b3-cj-return', kind: 'scam',
    text: '[CJ대한통운] 고객님 택배가 주소불명으로 반송 예정입니다. 주소 수정 https://cj-delivery-kr.top/a',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [],
    check: r => { const a = ask(r, '엄마 폰 어떻게 해요'); return fails([!SCAM_BOILER.test(a), '"엄마 폰 어떻게 해요"에 사기 상투 답: ' + a.slice(0, 60)], [/비행기|118|앱/.test(a), '휴대폰 조치 단계']); } },
  { id: 'lay3-b3-mom-giftcard', kind: 'scam',
    text: '엄마 나 폰 깨져서 이 번호로 연락해. 급하게 문화상품권 50만원어치 사서 핀번호 보내줘',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [],
    check: r => { const a = ask(r, '엄마 폰 어떻게 해요'); return fails([!SCAM_BOILER.test(a), '"엄마 폰 어떻게 해요"에 사기 상투 답: ' + a.slice(0, 60)]); } },
  { id: 'lay3-b3-wedding-link', kind: 'scam',
    text: '[모바일 청첩장] 저희 결혼합니다. 소중한 걸음 부탁드립니다. 청첩장 보기 https://bit.ly/wed1219 (앱 설치 후 확인 가능)',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [],
    check: r => fails([!/은행·카드사/.test(all(r) + (r.scam.advice || '')), '청첩장에 "은행·카드사" 줄']) },
  { id: 'lay3-b3-epost-redeliver', kind: 'scam',
    text: '[우체국택배] 부재로 배송하지 못했습니다. 재배송 신청 https://koreapost-info.cfd/re',
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },

  // ================= B조 4: 29세 농인 · 자동차세 영치(다시) · 정기검사 과태료(다시) · 의무보험 미가입 과태료 =================
  { id: 'lay3-b4-cartax-plate', kind: 'normal',
    text: '해운대구청 자동차세 체납 안내\n2026년 제2기분 자동차세 187,400원을 납부기한까지 납부하지 아니하여 체납 중입니다.\n2026년 12월 11일까지 납부하지 않으면 자동차 번호판이 영치되고 재산이 압류될 수 있습니다.\n납부: 위택스, 은행 앱, 가상계좌\n문의: 해운대구청 세무1과 051-749-0000',
    expect: { type: 'tax', direction: 'pay', scam: 'low' }, pii: [],
    check: r => { const a = ask(r, '번호판 영치가 뭐예요?'); return fails([/떼어|가져가|보관/.test(a) && !/물어보세요\.?$/.test(a.trim()), '"번호판 영치가 뭐예요?"에 낱말 뜻: ' + a.slice(0, 80)],
      [!(r.amount && r.amount.label === '금액'), '금액 칸 이름이 "금액"']); } },
  { id: 'lay3-b4-inspection-fine', kind: 'normal',
    text: '[강남구청 교통행정과] 자동차 정기검사 미이행 과태료 부과 사전통지\n위반내용: 자동차 정기검사 기간(2026.9.1.~2026.10.31.) 경과 후 검사 미이행\n과태료: 30,000원(자동차관리법 제84조)\n의견제출 기한: 2026.12.14.\n문의 강남구청 교통행정과 02-3423-0000',
    expect: { type: 'fine', direction: ['pay', 'reply'], scam: 'low' }, pii: [],
    check: r => fails([/정기\s*검사/.test(r.summary) && /안 받|받지 않/.test(r.summary), '요약에 무슨 위반인지(정기검사 안 받음): ' + r.summary]) },
  { id: 'lay3-b4-insurance-fine', kind: 'normal',
    text: '[서울특별시] 의무보험 미가입 과태료 부과 사전통지\n위반내용: 자동차 의무보험(책임보험) 미가입 기간 2026.10.1.~2026.10.30.\n과태료: 90,000원\n의견제출 기한: 2026.12.18.\n지금이라도 책임보험에 가입하고 가입증명서를 제출하시면 과태료가 감경될 수 있습니다.\n납부 및 문의: 서울시 이택스(etax.seoul.go.kr) 또는 관할 구청 방문',
    expect: { type: 'fine', direction: ['pay', 'reply'], scam: 'low' }, pii: [],
    check: r => fails([/의무\s*보험|책임\s*보험/.test(r.summary) && /가입/.test(r.summary), '요약에 무슨 위반(보험 미가입): ' + r.summary],
      [/가입/.test((r.actions || [])[0] || '') && /증명서/.test((r.actions || []).slice(0, 2).join(' ')), '가장 먼저 할 일: 보험 가입하고 증명서 내기: ' + (r.actions || [])[0]],
      [!/구청이 보낸|^구청/.test(r.summary) && !contactNums(r).includes('110'), '보낸 곳·연락처를 구청·110으로 바꿈'],
      [!/20%/.test(all(r)), '문서에 없는 20%']) },

  // ================= B조 5: 61세 농민 · 경영체 변경 신고 =================
  { id: 'lay3-b5-farm-registry', kind: 'normal',
    text: '[장흥군] 농업경영체 등록정보 변경 신고 안내\n농업경영체에 등록하신 농업인께서는 경작 농지, 품목 등 등록정보가 바뀐 경우 2026년 12월 31일까지 주소지 읍·면사무소 또는 농관원에 변경 신고를 하셔야 합니다.\n기한 내 변경 신고를 하지 않으면 2027년 공익직불금 지급 대상에서 제외될 수 있습니다.\n문의 국립농산물품질관리원 장흥사무소 061-860-1234',
    expect: { type: ['admin', 'general'], direction: 'reply', scam: 'low' }, pii: [],
    check: r => { const a = ask(r, '어디로 가야 쓰까요'); return fails([/직불금/.test(r.summary + r.ifIgnore) && /제외|못 받/.test(r.summary + r.ifIgnore), '"내년 직불금 제외" 빠짐: ' + r.ifIgnore],
      [/변경\s*신고/.test(r.summary) && /12월 31일/.test(r.summary), '요약에 변경 신고·12/31'], [!/^안내문이에요/.test(r.summary), '요약이 "안내문이에요"'],
      [/면사무소|농관원/.test(a), '"어디로 가야 쓰까요" 답에 읍·면사무소: ' + a.slice(0, 80)]); } }
];
