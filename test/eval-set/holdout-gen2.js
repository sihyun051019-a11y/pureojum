/* 풀어줌 평가셋 gen2 · 일반화 검사 2차 '처음 보는 종류' 30건 (2026-12-04 기준)
 * 제3자 블라인드 평가(30건 중 17건, 네 칸 모두 맞음)가 보여 준 틀린 '갈래'만 듣고, 엔진을 고치기 **전에** 새로 지어 쓴 문서예요.
 * 블라인드 문서 원문은 보지 않았어요. 앞의 어떤 평가셋에도 없는 종류예요
 * (보증보험 갱신·정화조 청소·소방안전교육·건강검진 미수검·대출 이자·전입신고·주차 정기권·적금 만기·가스 점검(YY.MM.DD)·
 *  국가장학금(빗금 날짜)·결핵 재검사·공공근로 안전교육·공청회·단수(하이픈 날짜)·분리배출 요일 변경·환급 사칭·검찰 사칭·
 *  장애 재판정·주거급여 서류·자동차 정기검사(긴 글·짧은 문자)·실업인정 출석·근로장려금 확인조사·기초연금 동의서·
 *  아동수당·초등 체험학습·어린이집 현장학습·계량기 보온재·임대차 신고·건축물 점검 수수료).
 * 채점은 블라인드 평가와 같은 네 칸이에요: 방향 · 사기 단계 · 주 마감(r.deadline.iso) · 주 금액(r.amount.value).
 * 종류(type)는 채점하지 않아요(expect.type 없음). 대신 check(r) 가 '낱말 하나로 종류가 뒤집혔는지'(연금 보험료·집 계약·소송·검찰),
 * '요약과 금액·마감 칸이 같은 것을 말하는지'를 봐요. 이름·번호는 모두 지어낸 것이에요. */
const E = require('../../js/engine.js');
const all = r => [r.summary, ...(r.actions || []), r.ifIgnore, r.ifIgnoreDetail || '', r.caution || ''].join(' ');
const fails = (...pairs) => pairs.filter(([ok]) => !ok).map(([, why]) => why).join('; ') || null;
const fmtMD = iso => { const [, m, d] = iso.split('-').map(Number); return `${m}월 ${d}일`; };
// 요약과 칸이 같은 선택에서 나왔는지: 요약에 금액이 있으면 그중 하나는 금액 칸이어야 하고, 마감 칸 날짜는 요약에 나와야 해요
function consistent(r) {
  const out = [];
  const s = String(r.summary || '');
  // 안 하면 생기는 돈(과태료 최대 ○원)·기준 금액(보증금액)은 '낼 돈'이 아니라서 요약에 있어도 돼요
  const said = (r.amounts || []).filter(a => s.includes(a.text) && !/나올 수 있는|기준 금액|빠지는 돈|단가|참고|수수료|매출|마감 지나면/.test(a.label));
  if (said.length && (!r.amount || !s.includes(r.amount.text))) out.push(`요약 금액(${said.map(a => a.text).join(',')})과 금액 칸(${r.amount ? r.amount.text : '없음'})이 달라요`);
  if (r.deadline && r.direction !== 'warn' && !s.includes(fmtMD(r.deadline.iso)) && /\d+월 \d+일/.test(s)) out.push(`요약 날짜와 마감 칸(${r.deadline.iso})이 달라요`);
  return out;
}
const C = (...pairs) => r => { const f = [consistent(r).join('; '), fails(...pairs.map(p => p(r)))].filter(Boolean).join('; '); return f || null; };

const T = {
  guarantee: '[○○주택보증] 전세보증금반환보증 갱신 안내\n보증금액: 1억 5천만원\n보증기간 만기일: 2027-01-10\n갱신 보증료: 312,500원\n납부기한: 2026-12-28\n가상계좌(국민) 123-456-7890123 으로 납부해 주시기 바랍니다.\n기한 내 미납 시 보증이 해지될 수 있습니다.\n문의 1566-9009',
  septic: '[○○구청 청소행정과] 정화조 내부청소 안내\n귀 건물의 정화조는 연 1회 이상 내부청소를 하여야 합니다.\n2026년 12월 23일까지 구청에 등록된 청소업체에 청소를 맡기시고, 청소 완료 확인서를 구청에 제출하여 주십시오.\n미이행 시 하수도법에 따라 과태료 최대 30만원이 부과될 수 있습니다.\n문의 청소행정과 02-2600-3456',
  fireEdu: '[한국소방안전원] 소방안전관리자 실무교육 안내\n교육 일시: 2027년 1월 12일 09:00~18:00\n교육 장소: 서울지부 3층 강의실\n교육비 40,000원을 2026년 12월 30일까지 누리집(www.kfsi.or.kr)에서 결제하여 주십시오.\n실무교육 미이수 시 과태료 50만원 이하가 부과됩니다.\n문의 02-2671-8690',
  checkupMiss: '[국민건강보험공단] 2026년 일반건강검진 미수검 안내\n아직 올해 건강검진을 받지 않으셨습니다. 검진기간은 2026년 12월 31일까지입니다.\n가까운 검진기관에 예약 후 신분증을 가지고 방문하세요. 검진비용은 무료입니다.\n직장가입자가 검진을 받지 않으면 사업주에게 과태료가 부과될 수 있습니다.\n문의 1577-1000',
  loanInterest: '[○○새마을금고] 대출 이자 납입 안내\n대출금액: 30,000,000원\n이번 달 납입하실 이자: 118,750원\n납입일: 2026.12.15\n연결 계좌 잔액이 부족하면 연체이자가 부과됩니다. 납입일 전날까지 잔액을 확인해 주세요.\n문의 02-555-1234',
  moveIn: '[○○동 행정복지센터] 전입신고 안내\n새 주소로 이사하신 날부터 14일 이내에 전입신고를 하셔야 합니다.\n2026년 12월 18일까지 신분증을 지참하여 방문하시거나 정부24(www.gov.kr)에서 신고하십시오.\n정당한 사유 없이 기간 내 신고하지 않으면 과태료 5만원 이하가 부과됩니다.\n문의 02-3150-1234',
  parkPass: '[○○시설관리공단] 공영주차장 월 정기권 연장 안내\n현재 정기권 이용기간: 2026/12/31 까지\n1월분 정기권 요금 50,000원을 2026/12/26 까지 납부하시면 자동 연장됩니다.\n(감면 한도: 월 최대 25,000원, 장애인·국가유공자 해당)\n미납 시 정기권이 해지되며 대기자에게 배정됩니다.\n문의 02-2600-7000',
  savings: '[○○은행] 정기적금 만기 안내\n상품명: 행복적금\n만기일: 2027-01-10\n만기 예상 수령액: 6,215,000원\n만기일 이후 영업점 방문 또는 인터넷뱅킹으로 해지하시면 연결계좌로 입금됩니다.\n문의 1588-9999',
  gasCheck: '[○○도시가스] 안전점검 방문 안내\n점검일: 26.12.16 (오후 1시~5시)\n점검원이 방문하여 가스 누출 여부를 무료로 점검합니다.\n부재 시 26.12.22까지 고객센터로 연락하여 다시 날짜를 잡아 주세요.\n점검을 거부하면 가스 공급이 제한될 수 있습니다.\n문의 1588-5788',
  scholarship: '○○대학교 국가장학금 2차 신청 안내\n신청기간: 2026/12/07 ~ 2026/12/29 18:00\n한국장학재단 누리집(www.kosaf.go.kr)에서 신청하고, 가구원 정보제공 동의를 해 주십시오.\n동의를 하지 않으면 장학금을 받을 수 없습니다.\n문의 1599-2000',
  tbRecheck: '[○○구 보건소] 결핵 검진 결과 재검사 안내\n지난 검진에서 흉부 X선 재검사가 필요하다는 결과가 나왔습니다.\n재검사 기한: 2026.12.30.\n보건소 1층 결핵실로 신분증을 가지고 오십시오. 재검사 비용은 없습니다.\n문의 02-2600-5937',
  safetyEdu: '[○○구청 일자리정책과] 공공근로 참여자 안전교육 출석 안내\n교육일시: 2026년 12월 10일(목) 오전 10시\n장소: 구청 별관 2층 대회의실\n반드시 참석 바랍니다. 부득이하게 참석하지 못하는 분은 12월 17일까지 온라인(동영상) 교육으로 대체할 수 있습니다.\n교육에 불참하면 참여가 취소될 수 있습니다.\n문의 02-2600-6123',
  hearing: '[○○시 도시계획과] 도시관리계획 변경 주민 공청회 개최 안내\n일시: 2026. 12. 15.(화) 14:00\n장소: ○○시청 대강당\n주민 누구나 참석하여 의견을 말할 수 있습니다.\n공청회에 오지 못하는 분은 2026. 12. 22.까지 서면으로 이의 의견을 제출할 수 있습니다.\n문의 031-123-4567',
  waterOff: '[○○시 상수도사업본부] 단수 안내\n상수도관 교체 공사로 아래와 같이 물 공급이 중단됩니다.\n단수 일시: 2026-12-11 09:00 ~ 18:00\n대상: ○○동 1~3통\n미리 물을 받아 두시기 바랍니다.\n문의 02-3146-1234',
  recycleDay: '[○○구청 자원순환과] 재활용품 분리배출 요일 변경 안내\n2027년 1월 1일부터 우리 동네 재활용품 배출 요일이 바뀝니다.\n변경 전: 월·목 → 변경 후: 화·금\n배출 시간은 해 진 뒤부터 다음 날 새벽 4시까지입니다.\n지정된 요일 외에 내놓으면 수거하지 않습니다.\n문의 자원순환과 02-2600-4321',
  scamRefund: '[Web발신]\n[국민건강보험] 고객님 건강검진 환급금 158,000원 미수령 상태입니다. 12월 8일까지 신청하지 않으면 소멸됩니다. 신청: nhis-refund.kr-go.top',
  scamProsecutor: '서울중앙지검 수사관 김민수입니다. 귀하 명의 계좌가 범죄에 연루되어 12월 7일까지 안전계좌로 이체하지 않으면 구속 수사됩니다. 010-9876-5432 로 즉시 연락바랍니다.',
  disability: '[○○구청 장애인복지과] 장애 정도 재판정 안내\n귀하는 장애 정도 재판정 대상자입니다.\n2027년 1월 15일까지 병원에서 장애진단서와 진료기록지를 발급받아 행정복지센터에 제출하십시오.\n기한 내 제출하지 않으면 장애인 등록이 취소되거나 장애 정도가 조정될 수 있습니다.\n심사는 국민연금공단에서 하며, 결과는 우편으로 알려 드립니다.\n문의: 국민연금공단 장애심사센터 1355, 장애인복지과 02-2600-2345',
  housingBenefit: '[○○동 행정복지센터] 주거급여 신청 서류 안내\n주거급여를 신청하시려면 아래 서류를 2026년 12월 21일까지 제출해 주십시오.\n제출 서류: 신분증, 임대차계약서 사본, 통장 사본, 금융정보 제공 동의서\n서류가 모두 접수되면 조사 후 결과를 알려 드립니다.\n문의 02-2600-7788',
  carInspect: '[한국교통안전공단] 자동차 정기검사 안내\n차량번호 12가3456 의 정기검사 유효기간이 2027년 1월 20일 만료됩니다.\n검사 기간: 2026년 11월 21일 ~ 2027년 1월 20일\n가까운 검사소에 예약 후 방문하세요. 예약: www.cyberts.kr 또는 1577-0990\n검사를 받지 않으면 과태료가 부과되며, 검사기간 만료 후 30일 이내 4만원, 이후 3일 초과 시마다 2만원이 더해져 최대 60만원까지 부과됩니다.',
  carInspectSms: '[Web발신] [한국교통안전공단] 고객님 차량(34나5678) 종합검사 기간은 12.1~12.30 입니다. 기간 내 미수검 시 과태료 최대 60만원. 예약 www.kotsa.or.kr 문의 1577-0990',
  jobseekerAttend: '[○○고용센터] 실업인정 출석 안내\n구직급여 수급자는 지정된 실업인정일에 출석하여 실업인정을 받아야 합니다.\n제3차 실업인정일: 2026년 12월 14일(월) 10:00\n장소: ○○고용센터 2층 실업급여 창구\n출석하지 않으면 해당 기간의 구직급여가 지급되지 않습니다.\n문의 1350',
  eitcCheck: '[○○세무서] 근로장려금 확인조사 서류 제출 요청\n신청하신 근로장려금 심사를 위해 아래 서류 제출을 요청합니다.\n제출 서류: 2026년 1~6월 급여 통장 사본, 근로계약서\n제출 기한: 2026. 12. 18.\n홈택스(www.hometax.go.kr) 또는 세무서 방문으로 제출하십시오.\n기한까지 제출하지 않으면 근로장려금 지급이 제외될 수 있습니다.\n문의 126',
  pensionConsent: '[○○구청 노인복지과] 기초연금 수급자 확인조사 안내\n기초연금을 계속 받으시려면 금융정보 등 제공 동의서를 다시 제출하셔야 합니다.\n동의서를 작성하여 2026년 12월 24일까지 행정복지센터에 내 주시기 바랍니다.\n동의서를 제출하지 않으면 기초연금 지급이 정지될 수 있습니다.\n월 기초연금액: 342,510원 (변동 없음)\n문의 02-2600-1111',
  childAllowance: '[○○동 행정복지센터] 아동수당 신청 안내\n2026년 11월에 태어난 아이는 아동수당(월 10만원) 대상입니다.\n출생일로부터 60일 이내인 2027년 1월 29일까지 신청하세요. 기한이 지나면 지난 달 수당은 받을 수 없습니다.\n신청은 행정복지센터 방문 또는 복지로(www.bokjiro.go.kr)에서 할 수 있습니다.\n문의 02-2600-2222',
  fieldTrip: '○○초등학교 4학년 현장체험학습 안내\n일시: 2026년 12월 17일(목) 08:50~15:00\n장소: 국립과천과학관\n참가비: 18,000원 (버스비·입장료)\n참가 동의서를 12월 9일까지 담임선생님께 제출해 주시고, 참가비는 12월 11일까지 스쿨뱅킹 계좌(농협 301-1234-5678-91)로 입금해 주십시오.\n문의 교무실 02-345-6789',
  daycareTrip: '[햇살어린이집] 겨울 현장학습 안내\n12월 15일(화) 눈썰매장으로 현장학습을 갑니다.\n참가 동의서를 12월 10일까지 제출해 주세요.\n체험비 12,000원은 12월 10일까지 아래 계좌로 보내 주세요.\n신한 110-123-456789 (예금주 햇살어린이집)\n따뜻한 옷과 여벌 장갑을 챙겨 주세요.\n문의 원장 010-2345-6789',
  meterCover: '[○○아파트 관리사무소] 동절기 수도 계량기 동파 방지 안내 및 보온재 신청\n계량기 보온재가 필요한 세대는 12월 11일까지 관리사무소에 신청해 주세요.\n보온재 값 3,000원은 관리비에 함께 부과됩니다.\n계량기가 얼어 터지면 교체 비용(약 5만원)은 세대가 부담합니다.\n문의 관리사무소 031-987-6543',
  leaseReport: '[○○구청 부동산정보과] 주택 임대차 신고 안내\n임대차 계약을 맺은 날부터 30일 이내에 신고하여야 합니다.\n계약금액: 보증금 2억원\n신고 기한: 2026년 12월 22일\n부동산거래관리시스템(rtms.molit.go.kr) 또는 행정복지센터에서 신고하십시오.\n신고하지 않으면 과태료 최대 100만원이 부과될 수 있습니다.\n문의 02-2600-3333',
  buildingFee: '[○○시 건축과] 소규모 노후 건축물 안전점검 수수료 납부 안내\n귀 건축물은 정기 안전점검 대상입니다.\n점검 수수료 220,000원을 2026년 12월 29일까지 아래 가상계좌로 납부하여 주십시오.\n가상계좌: 우리은행 555-012-345678\n점검을 받지 않거나 수수료를 내지 않으면 건축물관리법에 따라 과태료 최대 500만원이 부과될 수 있습니다.\n문의 건축과 031-222-3333'
};

const noWord = (re, why) => r => [!re.test(r.summary), why + ': ' + r.summary];
const hasAll = (re, why) => r => [re.test(all(r)), why];

module.exports = [
  // 1. 벌칙·참고 금액을 낼 돈으로 잡기
  { id: 'g2-guarantee-fee', kind: 'normal', text: T.guarantee, expect: { direction: 'pay', scam: 'low', deadline: '2026-12-28', amount: 312500 }, pii: [],
    check: C(noWord(/과태료/, '과태료라고 함')) },
  { id: 'g2-septic-cleaning', kind: 'normal', text: T.septic, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-23', amount: null }, pii: [],
    check: C(hasAll(/정화조|청소/, '정화조 청소')) },
  { id: 'g2-fire-edu-fee', kind: 'normal', text: T.fireEdu, expect: { direction: 'pay', scam: 'low', deadline: '2026-12-30', amount: 40000 }, pii: [] , check: C() },
  { id: 'g2-checkup-missed', kind: 'normal', text: T.checkupMiss, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-31', amount: null }, pii: [], check: C() },
  { id: 'g2-loan-interest', kind: 'normal', text: T.loanInterest, expect: { direction: 'pay', scam: 'low', deadline: '2026-12-15', amount: 118750 }, pii: [], check: C() },
  { id: 'g2-move-in-report', kind: 'normal', text: T.moveIn, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-18', amount: null }, pii: [],
    check: C(noWord(/과태료를 내/, '과태료를 내라고 함')) },
  { id: 'g2-parking-pass', kind: 'normal', text: T.parkPass, expect: { direction: 'pay', scam: 'low', deadline: '2026-12-26', amount: 50000 }, pii: [], check: C() },
  { id: 'g2-building-check-fee', kind: 'normal', text: T.buildingFee, expect: { direction: 'pay', scam: 'low', deadline: '2026-12-29', amount: 220000 }, pii: [], check: C() },
  { id: 'g2-lease-report', kind: 'normal', text: T.leaseReport, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-22', amount: null }, pii: [],
    check: C(noWord(/집주인|갱신|보증금을/, '집 계약 틀')) },
  // 2. 하이픈·점·빗금·두 자리 해 날짜
  { id: 'g2-savings-maturity', kind: 'refund', text: T.savings, expect: { direction: 'receive', scam: 'low', deadline: '2027-01-10', amount: 6215000 }, pii: [], check: C() },
  { id: 'g2-gas-check-yy', kind: 'normal', text: T.gasCheck, expect: { direction: ['info', 'reply'], scam: 'low', deadline: '2026-12-16', amount: null }, pii: [], check: C() },
  { id: 'g2-scholarship-slash', kind: 'normal', text: T.scholarship, expect: { direction: ['reply', 'receive'], scam: 'low', deadline: '2026-12-29', amount: null }, pii: [], check: C() },
  { id: 'g2-tb-recheck-dot', kind: 'normal', text: T.tbRecheck, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-30', amount: null }, pii: [], check: C() },
  // 3. 주 마감 고르기
  { id: 'g2-safety-edu-attend', kind: 'normal', text: T.safetyEdu, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-10', amount: null }, pii: [], check: C() },
  { id: 'g2-public-hearing', kind: 'normal', text: T.hearing, expect: { direction: ['info', 'reply'], scam: 'low', deadline: '2026-12-15', amount: null }, pii: [], check: C() },
  { id: 'g2-water-off-hyphen', kind: 'normal', text: T.waterOff, expect: { direction: 'info', scam: 'low', deadline: ['2026-12-11', null], amount: null }, pii: [], check: C() },
  { id: 'g2-recycle-day', kind: 'normal', text: T.recycleDay, expect: { direction: 'info', scam: 'low', deadline: null, amount: null }, pii: [],
    check: C(noWord(/소송|법원|재판|과태료/, '소송·과태료 틀')) },
  { id: 'g2-scam-refund-date', kind: 'scam', text: T.scamRefund, expect: { direction: 'warn', scam: 'high', deadline: '2026-12-08', amount: 158000 }, pii: [], check: C() },
  { id: 'g2-scam-prosecutor-date', kind: 'scam', text: T.scamProsecutor, expect: { direction: 'warn', scam: 'high', deadline: '2026-12-07', amount: null }, pii: [], check: C() },
  // 4. 낱말 하나로 종류 뒤집기
  { id: 'g2-disability-recheck', kind: 'normal', text: T.disability, expect: { direction: 'reply', scam: 'low', deadline: '2027-01-15', amount: null }, pii: [],
    check: C(noWord(/보험료|연금을? 내/, '연금 보험료 틀')) },
  { id: 'g2-housing-benefit-docs', kind: 'normal', text: T.housingBenefit, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-21', amount: null }, pii: [],
    check: C(noWord(/집주인|계약을|갱신/, '집 계약 틀')) },
  { id: 'g2-car-inspection-long', kind: 'normal', text: T.carInspect, expect: { direction: 'reply', scam: 'low', deadline: '2027-01-20', amount: null }, pii: [],
    check: C(noWord(/검찰|사기/, '검찰 사칭')) },
  { id: 'g2-car-inspection-sms', kind: 'normal', text: T.carInspectSms, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-30', amount: null }, pii: [],
    check: C(noWord(/검찰|사기/, '검찰 사칭')) },
  { id: 'g2-jobseeker-attend', kind: 'normal', text: T.jobseekerAttend, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-14', amount: null }, pii: [], check: C() },
  // 5. 답하기 문서
  { id: 'g2-eitc-docs', kind: 'normal', text: T.eitcCheck, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-18', amount: null }, pii: [], check: C() },
  { id: 'g2-pension-consent', kind: 'normal', text: T.pensionConsent, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-24', amount: [null, 342510] }, pii: [], check: C() },
  { id: 'g2-child-allowance', kind: 'normal', text: T.childAllowance, expect: { direction: ['reply', 'receive'], scam: 'low', deadline: '2027-01-29', amount: [null, 100000] }, pii: [], check: C() },
  { id: 'g2-school-trip-consent-fee', kind: 'normal', text: T.fieldTrip, expect: { direction: 'pay', scam: 'low', deadline: ['2026-12-09', '2026-12-11'], amount: 18000 }, pii: [],
    check: C(r => [/동의서/.test((r.actions || []).join(' ')) && /참가비|입금|내세요/.test((r.actions || []).join(' ')), '할 일에 동의서와 참가비 둘 다']) },
  // 6. 사기 오경고
  { id: 'g2-daycare-trip-account', kind: 'normal', text: T.daycareTrip, expect: { direction: 'pay', scam: 'low', deadline: '2026-12-10', amount: 12000 }, pii: [],
    check: C(r => [/동의서/.test((r.actions || []).join(' ')), '할 일에 동의서']) },
  { id: 'g2-apt-meter-cover', kind: 'normal', text: T.meterCover, expect: { direction: 'reply', scam: 'low', deadline: '2026-12-11', amount: [null, 3000] }, pii: [], check: C() }
];
module.exports.TEXTS = T;
