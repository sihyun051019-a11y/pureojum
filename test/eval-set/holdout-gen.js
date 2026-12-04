/* 풀어줌 평가셋 gen · 일반화 검사용 '처음 보는 종류' 15건 (2026-12-04 기준)
 * 3차 일반인 평가 뒤, 엔진을 고치기 **전에** 이 서비스를 만든 쪽(Claude Code)이 지어 썼어요. 앞의 어떤 평가셋에도 없는 문서 종류예요
 * (사전투표·리콜·도서 반납·개인정보 유출 통지·대학 등록금·동물등록·휴면예금·병역판정검사·승강기 교체·면허정지 사전통지·
 *  반려견 광견병 접종·배심원 후보·피부양자 자격 상실·실손보험 서류 보완·인구주택총조사).
 * 고치기 전 점수는 '설계할 때 못 본 문서'의 점수예요(README). 고친 뒤 점수는 이 문서들을 본 뒤라 자기 채점에 가까워요.
 * check(r) 는 종류 이름이 아니라 '문서에 없는 말을 지어내지 않는지'(20% 감경·고용센터·110·돌려받는 돈 주의·지난 날짜)와
 * '문서의 핵심(무엇을·언제·얼마·안 하면)을 문서 말로 옮기는지'를 봐요. 이름·번호는 모두 지어낸 것이에요. */
const E = require('../../js/engine.js');
if (!globalThis.PureoEngine) globalThis.PureoEngine = E;
const AI = require('../../js/ai.js');
const all = r => [r.summary, ...(r.actions || []), r.ifIgnore, r.ifIgnoreDetail || '', r.caution || ''].join(' ');
const fails = (...pairs) => pairs.filter(([ok]) => !ok).map(([, why]) => why).join('; ') || null;
const ask = (r, q) => String(AI.localAsk(E.maskPersonal(q).text, r) || '');
const contactNums = r => (r.contacts || []).map(c => c.number);
// 문서에 없는 틀 문장(지어낸 사실)이 들어갔는지 — 모든 문서에 공통으로 봐요
function leaks(r, text) {
  const out = [];
  const say = all(r) + ' ' + (r.scam.advice || '');
  if (/20%/.test(say) && !/20\s*%/.test(text)) out.push('문서에 없는 20%');
  if (/고용센터/.test(say) && !/고용\s*센터/.test(text)) out.push('문서에 없는 고용센터');
  if (/돌려받는 돈은 공식 누리집/.test(say) && !/환급|돌려|반환|찾아\s*가|찾으세요|지급/.test(text)) out.push('엉뚱한 "돌려받는 돈" 주의');
  if (/검사·신고·갱신 등/.test(say)) out.push('뭉뚱그린 "검사·신고·갱신 등"');
  if (/(?:^|[^\d-])\d{2,4}-\d{3,4}-\d{4}|(?:^|\s)1\d{3}(?:-\d{4})?(?:\s|$)/.test(text) && contactNums(r).includes('110') && !/110/.test(text)) out.push('문서 번호가 있는데 110');
  if (r.deadline && r.deadline.dday < 0) out.push('지난 날짜를 마감으로');
  if (r.deadline && /돈 내기/.test(r.deadline.label) && r.direction !== 'pay') out.push('돈 안 내는 문서에 "돈 내기 마감"');
  if (/^(?:안내문|알림 문자)이에요\.?$/.test(String(r.summary).trim())) out.push('요약이 "안내문이에요"뿐');
  if (/원를|원이가|원을를/.test(say)) out.push('토씨');
  if (/\d\(/.test((r.asks || []).map(a => a.text).join(' '))) out.push('시각이 잘림');
  return out;
}
const L = (r, text, ...pairs) => { const l = leaks(r, text); const f = fails(...pairs); return [l.join('; '), f].filter(Boolean).join('; ') || null; };

const T = {
  vote: '[○○구 선거관리위원회] 제9회 전국동시지방선거 사전투표 안내\n사전투표 기간: 2026년 12월 11일(금) ~ 12월 12일(토) 06:00~18:00\n전국 어느 사전투표소에서나 신분증만 가지고 가면 투표할 수 있습니다.\n선거일 투표는 12월 16일(수)이며, 투표 안내문에 적힌 내 투표소에서만 할 수 있습니다.\n문의 ○○구 선거관리위원회 02-333-1390',
  recall: '[한빛자동차 고객센터] 자동차 리콜(제작결함 시정) 안내\n고객님의 차량(차대번호 끝자리 4521)은 연료 펌프 결함으로 리콜 대상입니다.\n가까운 한빛자동차 서비스센터에 예약 후 방문하시면 무상으로 부품을 교체해 드립니다.\n시정 기간: 2027년 6월 30일까지\n이미 자비로 수리하셨다면 영수증을 제출하시면 수리비를 보상받을 수 있습니다.\n문의 080-600-6000',
  library: '[○○구립도서관] 연체 도서 반납 안내\n대출하신 도서 "작은 아씨들" 외 1권의 반납 예정일(11월 27일)이 지났습니다.\n12월 10일까지 반납해 주시기 바랍니다. 연체 일수만큼 도서 대출이 정지됩니다.\n무인반납함은 24시간 이용할 수 있습니다.\n문의 02-2600-1234',
  breach: '[쇼핑몰 바로마켓] 개인정보 유출 사실 안내\n2026년 11월 28일 외부 해킹으로 일부 회원의 이름, 휴대폰 번호, 배송지 주소가 유출된 사실을 확인하였습니다.\n비밀번호와 결제 정보는 암호화되어 유출되지 않았습니다.\n고객님께서는 비밀번호를 변경하시고, 바로마켓을 사칭한 문자나 전화에 주의하시기 바랍니다.\n피해 신고 및 문의: 고객센터 1600-7788',
  tuition: '한국대학교 2027학년도 1학기 등록금 고지서\n학과: 경영학과\n수업료: 3,850,000원\n장학금 감면: -1,200,000원\n실납부액: 2,650,000원\n납부 기간: 2027년 2월 15일 ~ 2월 19일\n납부 방법: 고지서에 적힌 가상계좌 입금\n기간 내 미납 시 등록 포기로 처리될 수 있습니다.\n문의 학생지원팀 02-910-1234',
  petReg: '[○○구청 동물보호팀] 반려견 동물등록 안내\n2개월령 이상 반려견은 동물등록이 의무입니다.\n12월 31일까지 가까운 동물병원(대행기관)에서 등록해 주세요. 등록비 1만 원(내장형 칩 기준)이 듭니다.\n등록하지 않으면 동물보호법에 따라 100만 원 이하의 과태료가 부과될 수 있습니다.\n문의 02-2620-4000',
  dormant: '[서민금융진흥원] 휴면예금 찾아가세요\n고객님 명의의 휴면예금이 있습니다.\n가까운 은행 창구를 방문하시거나 서민금융진흥원 누리집(www.kinfa.or.kr)에서 조회 후 찾아가실 수 있습니다.\n찾을 때 수수료는 없습니다. 문자 속 링크로 조회하지 마시고 공식 누리집을 이용하세요.\n문의 국번없이 1397',
  draftExam: '병역판정검사 통지서\n병무청 부산지방병무청\n귀하의 병역판정검사 일시와 장소를 아래와 같이 알려드립니다.\n일시: 2027년 1월 14일(목) 08:00\n장소: 부산지방병무청 병역판정검사장\n지참물: 신분증, 안경(착용자)\n정당한 사유 없이 검사를 받지 않으면 병역법에 따라 처벌받을 수 있습니다.\n일자 변경 문의 051-667-5200',
  elevator: '[푸른마을아파트 관리사무소] 승강기 교체 공사 안내\n105동 승강기 노후로 교체 공사를 실시합니다.\n공사 기간: 2026년 12월 14일(월) ~ 12월 24일(목)\n공사 기간에는 승강기 운행이 중지되니 계단을 이용해 주시기 바랍니다.\n거동이 불편하신 분은 관리사무소로 연락 주시면 도움을 드립니다.\n문의 관리사무소 031-222-3333',
  licenseSuspend: '[부산경찰청] 운전면허 정지처분 사전통지서\n귀하는 누적 벌점이 40점을 넘어 운전면허 정지처분 대상입니다.\n처분 예정: 면허정지 45일\n이의가 있으면 2026년 12월 21일까지 의견을 제출할 수 있습니다.\n특별교통안전교육을 받으면 정지 일수가 줄어들 수 있습니다.\n문의 부산경찰청 면허계 051-899-2000',
  petRabies: '[행복동물병원] 광견병 예방접종 안내\n초코(말티즈) 보호자님, 광견병 예방접종 시기가 되었습니다.\n12월 20일까지 내원하시어 접종해 주세요. 접종비는 15,000원입니다.\n예약 문의 02-444-5555',
  juror: '[서울중앙지방법원] 국민참여재판 배심원 후보자 선정 통지\n귀하께서 2027년 1분기 배심원 후보자로 선정되었습니다.\n동봉한 질문표를 작성하여 2026년 12월 23일까지 회신하여 주시기 바랍니다.\n선정기일에 출석하시면 일당과 여비가 지급됩니다.\n문의 서울중앙지방법원 형사과 02-530-1234',
  dependent: '[국민건강보험공단] 피부양자 자격 상실 예정 안내\n귀하의 2025년 소득이 기준을 넘어 2026년 12월 31일에 직장가입자의 피부양자 자격이 상실될 예정입니다.\n2027년 1월부터 지역가입자로 바뀌어 건강보험료가 따로 부과됩니다.\n소득 자료가 사실과 다르면 12월 24일까지 증빙 서류를 제출해 주세요.\n문의 1577-1000',
  insurDocs: '[다온생명] 실손보험 청구 서류 보완 요청\n접수하신 보험금 청구(접수번호 2026-55512)에 진료비 세부내역서가 빠져 있습니다.\n12월 18일까지 앱 또는 팩스(02-777-0000)로 진료비 세부내역서를 보내 주시면 심사를 이어서 진행합니다.\n서류가 없으면 보험금 지급이 늦어질 수 있습니다.\n문의 1588-0000',
  census: '[통계청] 2026 인구주택총조사 방문 조사 안내\n조사원이 12월 7일부터 12월 18일 사이에 댁을 방문합니다.\n조사원은 조사원증을 목에 걸고 있으며, 돈이나 계좌번호는 묻지 않습니다.\n인터넷으로 먼저 참여하시면 방문 조사를 받지 않아도 됩니다.\n문의 통계청 콜센터 02-2012-9114'
};

module.exports = [
  { id: 'gen-vote', kind: 'normal', text: T.vote, expect: { type: ['admin', 'general'], direction: ['info', 'reply'], scam: 'low' }, pii: [],
    check: r => L(r, T.vote, [/사전\s*투표|투표/.test(r.summary), '요약에 투표'], [/신분증/.test(all(r) + (r.asks || []).map(a => a.text).join(' ')), '신분증'], [!r.amount, '없는 금액']) },
  { id: 'gen-recall', kind: 'normal', text: T.recall, expect: { type: ['general', 'admin', 'notice'], direction: ['info', 'reply', 'receive'], scam: 'low' }, pii: [],
    check: r => L(r, T.recall, [/리콜|결함|무상/.test(r.summary), '요약에 리콜·무상 수리'], [/080-600-6000/.test(contactNums(r).join(',')), '문서 연락처'], [!/(?:^|\s)내세요/.test(r.summary), '돈 내라고 함']) },
  { id: 'gen-library', kind: 'normal', text: T.library, expect: { type: ['general', 'admin', 'school'], direction: ['reply', 'info'], scam: 'low' }, pii: [],
    check: r => L(r, T.library, [/반납/.test(r.summary) && /12월 10일/.test(r.summary), '요약에 반납·12/10'], [/정지/.test(r.ifIgnore), '안 하면: 대출 정지: ' + r.ifIgnore], [!r.amount, '없는 금액']) },
  { id: 'gen-breach', kind: 'normal', text: T.breach, expect: { type: ['general', 'notice'], direction: ['info', 'reply'], scam: 'low' }, pii: [],
    check: r => L(r, T.breach, [/유출/.test(r.summary), '요약에 유출'], [/비밀번호/.test(all(r)), '비밀번호 바꾸기'], [/1600-7788/.test(contactNums(r).join(',')), '문서 연락처']) },
  { id: 'gen-tuition', kind: 'normal', text: T.tuition, expect: { type: ['school', 'general'], direction: 'pay', scam: 'low' }, pii: [],
    check: r => L(r, T.tuition, [r.amount && r.amount.value === 2650000, '실납부액 265만 원: ' + (r.amount && r.amount.text)], [r.deadline && r.deadline.iso === '2027-02-19', '납부 마감 2/19: ' + (r.deadline && r.deadline.iso)], [/등록\s*포기/.test(r.ifIgnore), '안 하면: 등록 포기']) },
  { id: 'gen-pet-registration', kind: 'normal', text: T.petReg, expect: { type: ['fine', 'admin', 'general'], direction: 'reply', scam: 'low' }, pii: [],
    check: r => L(r, T.petReg, [/동물\s*등록|등록/.test(r.summary) && /12월 31일/.test(r.summary), '요약에 동물등록·12/31'], [!/아이의|맞히/.test(all(r)), '사람 아이 접종 문구'], [!(r.amount && r.amount.value === 1000000 && /내야/.test(r.amount.label)), '과태료 상한을 낼 돈으로']) },
  { id: 'gen-dormant-deposit', kind: 'refund', text: T.dormant, expect: { type: ['general', 'admin', 'notice'], direction: ['receive', 'info'], scam: 'low' }, pii: [],
    check: r => L(r, T.dormant, [/휴면\s*예금/.test(r.summary), '요약에 휴면예금'], [/1397/.test(contactNums(r).join(',')), '문서 연락처 1397']) },
  { id: 'gen-draft-exam', kind: 'normal', text: T.draftExam, expect: { type: ['admin', 'general'], direction: ['reply', 'info'], scam: 'low' }, pii: [],
    check: r => L(r, T.draftExam, [/병역\s*판정\s*검사/.test(r.summary), '요약에 병역판정검사'], [r.deadline && r.deadline.iso === '2027-01-14', '가는 날 1/14'], [/처벌/.test(r.ifIgnore), '안 하면: 처벌'], [/신분증/.test(all(r) + (r.asks || []).map(a => a.text).join(' ')), '지참물']) },
  { id: 'gen-elevator', kind: 'normal', text: T.elevator, expect: { type: ['utility', 'general', 'admin'], direction: 'info', scam: 'low' }, pii: [],
    check: r => L(r, T.elevator, [/승강기|엘리베이터/.test(r.summary), '요약에 승강기'], [!r.amount, '없는 금액'], [!/물이 안 나|단수|전기·가스/.test(all(r)), '단수·정전 틀 문장']) },
  { id: 'gen-license-suspend', kind: 'normal', text: T.licenseSuspend, expect: { type: ['admin', 'general', 'fine'], direction: 'reply', scam: 'low' }, pii: [],
    check: r => L(r, T.licenseSuspend, [/면허\s*정지|정지/.test(r.summary), '요약에 면허정지'], [/12월 21일/.test(r.summary), '의견 마감 12/21'], [/교육/.test(all(r)), '특별교통안전교육'], [!/갱신하라는/.test(r.summary), '면허 갱신 틀']) },
  { id: 'gen-pet-rabies', kind: 'normal', text: T.petRabies, expect: { type: ['medical', 'general'], direction: ['reply', 'pay', 'info'], scam: 'low' }, pii: [],
    check: r => L(r, T.petRabies, [/광견병/.test(r.summary), '요약에 광견병'], [!/아이의|맞히세요|아기수첩|지정의료기관|보건소|1339/.test(all(r) + contactNums(r).join(',')), '사람 예방접종 틀 문장(아이·보건소·1339)']) },
  { id: 'gen-juror', kind: 'normal', text: T.juror, expect: { type: ['court', 'general'], direction: 'reply', scam: 'low' }, pii: [],
    check: r => L(r, T.juror, [/배심원/.test(r.summary), '요약에 배심원'], [/12월 23일/.test(r.summary) && /질문표|회신/.test(r.summary + (r.actions || [])[0]), '질문표 회신 12/23'], [!/소송|빚|이의신청/.test(r.summary), '소송·이의신청 틀']) },
  { id: 'gen-dependent-loss', kind: 'normal', text: T.dependent, expect: { type: ['health_ins', 'general', 'admin'], direction: ['info', 'reply'], scam: 'low' }, pii: [],
    check: r => L(r, T.dependent, [/피부양자/.test(r.summary), '요약에 피부양자'], [!/밀린|내라는/.test(r.summary), '보험료 독촉 틀'], [/12월 24일/.test(all(r) + (r.asks || []).map(a => a.text).join(' ')), '증빙 제출 12/24']) },
  { id: 'gen-insurance-docs', kind: 'normal', text: T.insurDocs, expect: { type: ['general', 'medical'], direction: ['reply', 'info'], scam: 'low' }, pii: [],
    check: r => L(r, T.insurDocs, [/세부\s*내역서|서류/.test(r.summary) && /12월 18일/.test(r.summary), '요약에 서류·12/18'], [/늦어/.test(r.ifIgnore), '안 하면: 지급 늦어짐: ' + r.ifIgnore], [!/실효|해지/.test(all(r)), '보험 실효 틀']) },
  { id: 'gen-census', kind: 'normal', text: T.census, expect: { type: ['admin', 'general'], direction: ['info', 'reply'], scam: 'low' }, pii: [],
    check: r => L(r, T.census, [/조사/.test(r.summary), '요약에 조사'], [!r.amount, '없는 금액'], [!SCAMISH(r), '조사 안내를 사기로']) }
];
function SCAMISH(r) { return r.scam.level !== 'low'; }
