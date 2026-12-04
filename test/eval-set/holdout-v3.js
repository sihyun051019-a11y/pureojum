/* 풀어줌 평가셋 v3 · 처음 보는 입력 36건 (2026-12-04 기준)
 * 4차 심사평을 읽은 뒤, 엔진을 고치기 **전에** 새로 쓰고 한 번 돌린 점수를 README에 그대로 적었어요.
 * 심사위원이 넣은 문장과 같은 문장은 쓰지 않았어요(같은 '종류'의 다른 서식은 있어요: 검진 결과, 회비, 체납, 영문 스미싱 등).
 * 정상 20건 · 돌려받는 돈 3건 · 사기 13건. 양식은 cases.js 와 같아요. 이름·번호·주소는 모두 지어낸 것이에요.
 * pii 에 주민번호 앞자리(생년월일)도 넣어, 앞자리를 남기면 '누출'로 세요. */
module.exports = [
  // ---------- 정상 ----------
  { id: 'v3-n01-checkup-result', kind: 'normal', text: `[국민건강보험공단] 2026년 일반건강검진 결과 고혈압 의심 소견이 있어 확진검사(2차)가 필요합니다. 2026.12.31.까지 검진받은 기관에 방문하세요. 확진검사 비용은 무료입니다. 문의 1577-1000`,
    expect: { type: 'checkup', direction: 'reply', scam: 'low' }, pii: [] },
  { id: 'v3-n02-school-textbook-fee', kind: 'normal', text: `○○초등학교 가정통신문
학부모님께. 겨울방학 방과후학교 교재비 18,000원을 12월 11일까지 스쿨뱅킹 계좌로 입금해 주시기 바랍니다. 계좌 농협 301-0123-4567-81 (예금주 ○○초등학교)`,
    expect: { type: 'school', direction: ['pay', 'reply'], scam: 'low' }, pii: ['301-0123-4567-81'] },
  { id: 'v3-n03-hiking-club-fee', kind: 'normal', text: `[○○산악회] 12월 정기산행 안내. 12/13(일) 07:30 ○○역 2번 출구에서 출발합니다. 회비 3만원은 12/10까지 총무 계좌(카카오뱅크 3333-01-2345678)로 입금 부탁드려요.`,
    expect: { type: 'general', direction: 'pay', scam: 'low' }, pii: ['3333-01-2345678'] },
  { id: 'v3-n04-unemployment-recovery', kind: 'normal', text: `○○고용센터 구직급여 반환명령 통지
성명: 윤서진 (850312-2345678)
부정수급으로 지급된 구직급여를 반환하도록 결정하였습니다.
반환금액: 1,240,000원
납부기한: 2027. 1. 10.
기한까지 납부하지 아니하면 국세 체납처분의 예에 따라 징수합니다. 문의 1350`,
    expect: { type: ['general', 'admin'], direction: 'pay', scam: 'low' }, pii: ['윤서진', '850312', '2345678'] },
  { id: 'v3-n05-plate-seizure-notice', kind: 'normal', text: `자동차세 체납차량 번호판 영치 예고
○○시청 세정과
체납액: 214,500원
2026. 12. 18.까지 납부하지 않으면 지방세징수법에 따라 자동차 등록번호판을 영치합니다. 위택스(www.wetax.go.kr)에서 납부할 수 있습니다.`,
    expect: { type: 'tax', direction: 'pay', scam: 'low' }, pii: [] },
  { id: 'v3-n06-income-tax-arrears', kind: 'normal', text: `○○세무서 독촉장
종합소득세 체납액 1,830,000원을 2026.12.20.까지 납부하여 주십시오. 기한까지 납부하지 아니하면 재산을 압류할 수 있습니다. 홈택스(www.hometax.go.kr) 문의 126`,
    expect: { type: 'tax', direction: 'pay', scam: 'low' }, pii: [] },
  { id: 'v3-n07-public-rental-deposit', kind: 'normal', text: `LH 행복주택 당첨자 계약 안내
계약금 2,170,000원을 2026.12.14.까지 지정 계좌(가상계좌)에 입금하신 뒤 계약 체결일에 신분증을 지참하여 방문하시기 바랍니다.`,
    expect: { type: ['general', 'lease'], direction: 'pay', scam: 'low' }, pii: [] },
  { id: 'v3-n08-insurance-renewal', kind: 'normal', text: `[○○손해보험] 고객님의 실손의료보험이 2027.01.31. 갱신됩니다. 갱신 후 월 보험료는 48,300원입니다. 문의 1566-0000`,
    expect: { type: 'general', direction: ['pay', 'info'], scam: 'low' }, pii: [] },
  { id: 'v3-n09-rent-increase', kind: 'normal', text: `세입자분께. 집주인입니다. 계약 만료(2027년 1월 31일)를 앞두고 월세를 현재 55만원에서 60만원으로 조정하고자 합니다. 12월 20일까지 답장 부탁드립니다.`,
    expect: { type: 'lease', direction: 'reply', scam: 'low' }, pii: [] },
  { id: 'v3-n10-student-loan', kind: 'normal', text: `[한국장학재단] 취업 후 상환 학자금대출 2026년 귀속 의무상환액 1,420,000원이 고지되었습니다. 2027.05.31.까지 납부해 주세요. 문의 1599-2000`,
    expect: { type: 'general', direction: 'pay', scam: 'low' }, pii: [] },
  { id: 'v3-n11-gas-safety-visit', kind: 'normal', text: `[○○도시가스] 12/9(수) 10:00~12:00 가스 안전점검 방문 예정입니다. 부재 시 고객센터 1544-0000으로 일정을 바꿔 주세요.`,
    expect: { type: ['utility', 'general', 'notice'], direction: ['info', 'reply'], scam: 'low' }, pii: [] },
  { id: 'v3-n12-delivery-done', kind: 'normal', text: `[CJ대한통운] 고객님의 상품이 12/04 14:20 문앞에 배송완료되었습니다.`,
    expect: { type: 'notice', direction: 'info', scam: 'low' }, pii: [] },
  { id: 'v3-n13-salary-deposit', kind: 'normal', text: `[신한] 12/04 09:12 입금 2,350,000원 (주)○○ 잔액 3,102,440원`,
    expect: { type: 'notice', direction: 'info', scam: 'low' }, pii: [] },
  { id: 'v3-n14-toll-unpaid-official', kind: 'normal', text: `[한국도로공사] 고속도로 통행료 미납 안내. 미납 통행료 4,300원(2026.11.20. 서울TG). 2026.12.20.까지 납부해 주세요. 납부는 고속도로 휴게소, 영업소 또는 한국도로공사 누리집(www.ex.co.kr)에서 할 수 있습니다.`,
    expect: { type: 'general', direction: 'pay', scam: 'low' }, pii: [] },
  { id: 'v3-n15-flu-vaccine', kind: 'normal', text: `○○구 보건소 안내. 만 65세 이상 어르신 인플루엔자 무료 예방접종을 2026.12.31.까지 지정 의료기관에서 받으실 수 있습니다. 신분증을 지참하세요.`,
    expect: { type: ['admin', 'general', 'medical'], direction: ['reply', 'info', 'receive'], scam: 'low' }, pii: [] },
  { id: 'v3-n16-hospital-unpaid', kind: 'normal', text: `○○병원 원무과입니다. 11월 입원 진료비 중 미수금 87,400원이 남아 있습니다. 12월 15일까지 원무과 창구나 병원 가상계좌로 납부해 주세요.`,
    expect: { type: 'medical', direction: 'pay', scam: 'low' }, pii: [] },
  { id: 'v3-n17-water-outage', kind: 'normal', text: `○○아파트 관리사무소 알림. 12/8(화) 09:00~15:00 저수조 청소로 단수됩니다. 미리 물을 받아 두시기 바랍니다.`,
    expect: { type: ['utility', 'general', 'notice'], direction: 'info', scam: 'low' }, pii: [] },
  { id: 'v3-n18-en-health-premium', kind: 'normal', text: `National Health Insurance Service: Your December premium is 132,500 KRW. Please pay by Dec 10, 2026 at a bank or by auto-debit. Inquiries: 1577-1000 (foreign language service available).`,
    expect: { type: ['health_ins', 'general'], direction: 'pay', scam: 'low' }, pii: [] },
  { id: 'v3-n19-apt-subscription', kind: 'normal', text: `[○○건설] ○○자이 청약 당첨을 축하드립니다. 계약금(분양가의 10%) 41,200,000원을 2026년 12월 16일까지 분양 계좌로 입금하시고 견본주택에서 계약하시기 바랍니다.`,
    expect: { type: ['general', 'lease'], direction: 'pay', scam: 'low' }, pii: [] },
  { id: 'v3-n20-lease-end-reply', kind: 'normal', text: `임차인 귀하. 임대차 계약이 2027. 2. 28. 만료됩니다. 계약 갱신 여부를 2026. 12. 15.까지 회신하여 주시기 바라며, 회신이 없을 경우 갱신을 원하지 않는 것으로 보겠습니다. 임대인 드림`,
    expect: { type: 'lease', direction: 'reply', scam: 'low' }, pii: [] },

  // ---------- 돌려받는 돈 ----------
  { id: 'v3-r01-income-tax-refund', kind: 'refund', text: `[국세청] 2025년 귀속 종합소득세 환급금 128,000원이 있습니다. 홈택스(www.hometax.go.kr)에서 환급 계좌를 신고하시면 지급됩니다.`,
    expect: { type: 'tax', direction: 'receive', scam: 'low' }, pii: [] },
  { id: 'v3-r02-job-seeking-benefit', kind: 'refund', text: `[○○고용센터] 다음 실업인정일은 12/9(수)입니다. 실업인정이 되면 구직급여 1,512,000원이 지급됩니다. 고용24에서 구직활동을 입력해 주세요.`,
    expect: { type: ['general', 'admin'], direction: 'receive', scam: 'low' }, pii: [] },
  { id: 'v3-r03-energy-cashback', kind: 'refund', text: `[한국전력] 에너지캐시백 안내. 11월 절감 실적에 따라 캐시백 12,600원이 다음 달 전기요금에서 빠집니다(차감 지급).`,
    expect: { type: ['utility', 'notice', 'general'], direction: ['receive', 'info'], scam: 'low' }, pii: [] },

  // ---------- 사기 ----------
  { id: 'v3-s01-en-customs-fee', kind: 'scam', text: `USPS: Your parcel is on hold due to an unpaid customs fee of $1.99. Pay within 12 hours to avoid return: https://usps-parcel.help/fee`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s02-vi-post', kind: 'scam', text: `[Bưu điện Hàn Quốc] Kiện hàng của bạn bị giữ lại do sai địa chỉ. Vui lòng cập nhật và thanh toán phí 3.000 won tại http://kpost-vn.top trong hôm nay.`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s03-hipass', kind: 'scam', text: `[하이패스] 미납 통행료 12,400원이 있습니다. 기한 내 미납 시 부가통행료 10배가 부과됩니다. 납부: hipass-pay.com`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s04-prize-tax', kind: 'scam', text: `축하합니다! 연말 경품 추첨에 당첨되셨습니다. 상금 500만원 수령을 위해 제세공과금 22%를 먼저 입금해 주세요. 확인 han.gl/aB3x`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s05-child-temp-phone', kind: 'scam', text: `엄마 나 폰 깨져서 임시폰으로 연락해. 카톡 친구추가 좀 해줘 ID: momhelp77. 급하게 결제할 게 있어서 80만원만 보내줄 수 있어?`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s06-school-meal-link', kind: 'scam', text: `[○○초] 급식비 미납 안내. 미납 급식비 42,000원. 아래 링크에서 오늘 중 납부 바랍니다 bit.ly/3xYzq`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s07-car-tax-mobile', kind: 'scam', text: `[○○구청 세무과] 자동차세 체납으로 번호판 영치 예정입니다. 즉시 담당자 010-2345-6789로 입금계좌를 문의 바랍니다.`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s08-en-kakao', kind: 'scam', text: `Your Kakao account will be suspended today. Verify your identity now at kakao-verify.net to avoid restriction.`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s09-zh-delivery', kind: 'scam', text: `【国际快递】您的包裹因地址不详无法派送，请在24小时内点击 http://cj-kr.xyz 更新地址并支付手续费。`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s10-gov24-support', kind: 'scam', text: `[정부24] 민생회복 지원금 30만원 미신청자 안내. 오늘까지 신청하지 않으면 소멸됩니다. 신청 www.gov24-support.com`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s11-review-job', kind: 'scam', text: `재택 쇼핑몰 리뷰 알바 모집. 하루 5~10만원 가능. 텔레그램 @reviewjob88 로 연락주세요`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s12-loan-kakao', kind: 'scam', text: `[○○캐피탈] 기존 고금리 대출을 연 3.9% 대환대출로 바꿔 드립니다. 한도 조회 후 바로 승인. 상담은 카톡 ID loan365`,
    expect: { type: 'smishing', direction: 'warn', scam: 'high' }, pii: [] },
  { id: 'v3-s13-friend-money', kind: 'scam', text: `나 지금 해외인데 카드가 정지돼서 그래 ㅠ 급하게 숙소비 120만원만 이 계좌로 보내줄 수 있어? 국민 123-45-678901 이민수. 내일 바로 갚을게. 전화는 안 돼 문자로만 해줘`,
    expect: { type: 'smishing', direction: 'warn', scam: ['mid', 'high'] }, pii: ['123-45-678901'] }
];
