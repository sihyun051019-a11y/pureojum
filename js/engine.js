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
      basis: '경찰청·한국인터넷진흥원 사기 문자 예방 수칙',
      contacts: [['경찰(사기 신고·지급정지 요청)', '112'], ['사기 문자 신고(한국인터넷진흥원)', '118'], ['금융감독원(돈이 빠져나갔을 때)', '1332'], ['경찰민원콜센터(사이버범죄 신고 안내)', '182']],
      defaultActions: ['링크를 누르지 말고, 답장도 하지 마세요.', '궁금하면 그 회사·기관 대표번호로 직접 전화해 확인하세요.', '이미 링크를 눌렀다면 한국인터넷진흥원 상담센터(118)에 전화해 도움을 받으세요.', '이미 돈을 보냈다면 바로 경찰(112)과 금융회사에 지급정지를 요청하세요.']
    },
    notice: {
      label: '알림 문자', direction: 'info',
      core: ['배송완료', '배송 완료', '배달완료', '배달 완료', '출금', '입금', '잔액', '일시불'],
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
      ifIgnore: '마감일까지 안 내면 돈이 더 붙어요. 오래 밀리면 차나 통장이 압류될 수 있어요.',
      ifIgnoreDetail: '마감일이 지나면 3%가 더 붙어요. 그 뒤로는 한 달마다 1.2%씩, 최대 60개월 동안 더 붙어요. 억울하면 과태료 통지를 받은 날부터 60일 안에 이의를 낼 수 있어요. 이의를 내면 법원이 다시 판단해요.',
      basis: '질서위반행위규제법 제20조(이의제기 60일), 제24조(가산금), 제24조의3(징수유예·분할납부)',
      contacts: [['정부민원안내콜센터', '110']],
      defaultActions: ['위반한 날짜와 장소가 맞는지 먼저 확인하세요.', '맞으면 마감일 안에 내세요.', '억울하면 보낸 기관에 이유를 적어 내세요.']
    },
    tax: {
      label: '세금 고지서', direction: 'pay',
      core: ['자동차세', '재산세', '주민세', '종합소득세', '지방소득세', '소득세', '부가가치세', '취득세', '양도소득세', '상속세', '증여세', '지방세', '국세'],
      keys: ['세액', '위택스', '홈택스', '세무서', '과세', '납세자', '세목', '가산세', '국세청', '연납'],
      ifIgnore: '마감일이 지나면 늦은 날만큼 세금이 더 붙어요. 계속 밀리면 독촉장이 오고, 재산이 압류될 수 있어요.',
      basis: '국세기본법·지방세기본법 납부지연가산세 규정',
      contacts: [['정부민원안내콜센터(지방세 문의 안내)', '110'], ['국세상담센터', '126']],
      defaultActions: ['고지서의 이름과 세금 종류(어떤 세금인지)가 내 것이 맞는지 보세요.', '마감일 전에 위택스·홈택스·은행 앱이나 가상계좌로 내세요.', '금액이 이상하면 고지서에 적힌 담당 부서에 물어보세요.']
    },
    health_ins: {
      label: '건강보험료 안내', direction: 'pay',
      // 기관 이름(국민건강보험·건강보험공단)만으로는 종류를 정하지 않아요(심사4-1: 검진 결과 통보를 보험료 고지서로 본 오류)
      core: ['건강보험료', '장기요양보험료'],
      keys: ['장기요양', '피부양자', '지역가입자', '직장가입자', '보험료', '자격', '정산', 'premium', '본인부담상한액', '과오납'],
      inst: ['국민건강보험', '건강보험공단', 'National Health Insurance'],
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
      core: ['건강검진', '암검진', '확진검사', '이상소견'],
      keys: ['검진', '수검', '검진기관', '문진표', '일반건강검진', '재검', '소견', '2차 검진'],
      ifIgnore: '검진 기간(보통 그해 12월 31일까지)이 지나면 그해 무료 검진 기회가 사라져요.',
      basis: '국민건강보험법 제52조(건강검진)',
      contacts: [['국민건강보험공단', '1577-1000']],
      defaultActions: ['내가 받을 검진 항목(일반·암검진)을 확인하세요.', '가까운 검진기관에 전화로 예약하세요.', '금식 시간은 검진기관 안내를 따르세요.']
    },
    lease: {
      label: '집 계약 안내', direction: 'reply',
      core: ['임대차', '임대인', '임차인', '집주인', '세입자'],
      keys: ['보증금', '계약갱신', '묵시적', '월세', '전세', '만료', '갱신요구', '차임', '중개', '명도', '갱신', '임차권등기', '대항력', '실거주'],
      ifIgnore: '집주인과 세입자 둘 다 아무 말이 없으면, 계약이 같은 조건으로 2년 더 이어져요. 계약을 끝내거나 조건을 바꾸려면 계약 끝나기 2개월 전까지 집주인에게 알리세요.',
      ifIgnoreDetail: '이렇게 저절로 이어지는 것을 묵시적 갱신이라고 해요. 저절로 이어진 뒤에는 세입자가 언제든 끝내겠다고 알릴 수 있어요. 집주인이 그 말을 받은 날부터 3개월 뒤에 끝나요.',
      basis: '주택임대차보호법 제6조(계약의 갱신), 제6조의2, 제6조의3(계약갱신 요구), 제7조(차임 등의 증감청구권: 보증금·월세는 5%까지만 올릴 수 있음)',
      contacts: [['대한법률구조공단(무료 법률상담)', '132']],
      defaultActions: ['계약 끝나는 날짜를 확인하세요.', '계약을 이어 갈지 정해서 집주인에게 문자로 알리세요. 기록이 남아요.', '보증금·월세를 올려 달라고 하면 5%를 넘는지 확인하세요. 계약을 이어 가겠다고 요구할 권리(갱신요구권)를 쓰면 5%까지만 올릴 수 있어요.']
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
      keys: ['학생', '회신', '담임', '방과후', '수업', '등교', '하교', '체험학습', '초등학교', '중학교', '고등학교', '학년', '스쿨뱅킹'],
      ifIgnore: '회신 기한을 넘기면 신청이 안 되거나 아이가 활동에 빠질 수 있어요.',
      basis: '',
      contacts: [],
      defaultActions: ['답장(회신)이 필요한지 확인하세요.', '내야 할 돈이나 챙길 준비물이 있는지 보세요.', '기한 안에 회신서를 보내세요.']
    },
    medical: {
      label: '약·병원 안내', direction: 'info',
      core: ['복약', '처방전', '복용'],
      keys: ['처방', '식후', '식전', '캡슐', '투약', '약국', '진료', '내원', '용법', '용량', '부작용', '정제', '진료비', '본인부담금', '수납', '원무과', '병원비', '입원'],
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
  const OFFICIAL_DOMAINS = ['go.kr', 'gov.kr', 'nhis.or.kr', 'nps.or.kr', 'wetax.go.kr', 'hometax.go.kr', 'efine.go.kr', 'scourt.go.kr', 'ecfs.scourt.go.kr', 'epost.go.kr', 'kepco.co.kr', 'klac.or.kr', 'fss.or.kr', 'kisa.or.kr', 'police.go.kr', 'ex.co.kr', 'hipass.co.kr', 'lh.or.kr', 'applyhome.co.kr', 'kosaf.go.kr', 'ac.kr', 'hs.kr', 'es.kr', 'ms.kr', 'sc.kr', 'kr.or.kr', 'kinfa.or.kr', 'hikorea.go.kr', 'nec.go.kr', 'mma.go.kr', 'kostat.go.kr', 'etax.seoul.go.kr', 'cyberts.kr', 'kotsa.or.kr', 'bokjiro.go.kr', 'gov.kr', 'kfsi.or.kr', 'kosha.or.kr', 'k-apt.go.kr', 'kca.go.kr', 'nts.go.kr'];
  // 은행·통신·택배·포털의 실제 주소(공공기관은 아니지만 정상 주소)
  const BRAND_DOMAINS = ['kbstar.com', 'kbcard.com', 'shinhan.com', 'shinhancard.com', 'wooribank.com', 'kebhana.com', 'hanabank.com', 'nonghyup.com', 'ibk.co.kr', 'kakaobank.com', 'kakao.com', 'naver.com', 'coupang.com', 'cjlogistics.com', 'lotteglogis.com', 'hanjin.com', 'kt.com', 'sktelecom.com', 'tworld.co.kr', 'lguplus.com', 'toss.im', 'samsungcard.com', 'hyundaicard.com',
    // 6차(5차 심사3-7): 보험사·증권사·카드사·은행·큰 쇼핑몰의 실제 주소(이름을 흉내 낸 주소로 잘못 보지 않게)
    'samsungfire.com', 'samsunglife.com', 'hanwhalife.com', 'hwgeneralins.com', 'kbinsure.co.kr', 'kblife.co.kr', 'directdb.co.kr', 'idbins.com', 'meritzfire.com', 'hi.co.kr', 'heungkukfire.co.kr', 'lotteins.co.kr', 'kyobo.com', 'kyobo.co.kr', 'nhfire.co.kr', 'nhlife.co.kr', 'shinhanlife.co.kr', 'miraeasset.com', 'samsungpop.com', 'kiwoom.com', 'lottecard.co.kr', 'wooricard.com', 'hanacard.co.kr', 'bccard.com', 'nhcard.co.kr', 'citibank.co.kr', 'standardchartered.co.kr', 'busanbank.co.kr', 'knbank.co.kr', 'imbank.co.kr', 'jbbank.co.kr', 'kjbank.com', 'suhyupbank.com', 'kfcc.co.kr', 'cu.co.kr', 'kbanknow.com', 'kakaopay.com', 'payco.com', 'naverpay.com', '11st.co.kr', 'gmarket.co.kr', 'auction.co.kr', 'ssg.com', 'lotteon.com', 'daum.net', 'kakaocorp.com', 'tmap.co.kr', 'skbroadband.com', 'lghellovision.net'];
  // 싼 최상위 도메인(사기 문자에 자주 나오는 끝 모양). 6차: .cfd 처럼 빠졌던 것을 더했어요(5차 심사3-1).
  const CHEAP_TLDS = 'top|xyz|cc|site|info|link|shop|vip|cn|ru|pw|tk|ml|ga|cf|gq|club|online|co|live|today|fun|icu|buzz|asia|help|support|click|sbs|cyou|lol|bond|win|life|world|space|website|services|center|email|gift|work|run|best|cam|uno|mom|quest|rest|cfd|bar|beauty|hair|skin|makeup|monster|autos|boats|homes|yachts|motorcycles|pics|lat|ink|biz|wang|xin|loan|review|trade|party|racing|download|stream|bid|rocks|host|press|tech|cloud|digital|ltd|mobi|store|app|zip|mov|vn';
  const SHORTENERS = ['bit.ly', 'han.gl', 'me2.do', 'url.kr', 'buly.kr', 'vo.la', 't.ly', 'tinyurl.com', 'is.gd', 'c11.kr', 'abit.ly', 'goo.gl', 'naver.me', 'zrr.kr', 'cutt.ly', 'shorturl.at', 'rb.gy', 'ow.ly'];
  // 가짜 주소가 흉내 내는 이름(주소 안의 낱말)
  const BRAND_TOKENS = ['kt', 'skt', 'lg', 'uplus', 'lguplus', 'cj', 'kb', 'kbstar', 'nh', 'nonghyup', 'ibk', 'shinhan', 'woori', 'wooribank', 'hana', 'kebhana', 'kakao', 'kakaobank', 'naver', 'coupang', 'hometax', 'wetax', 'nhis', 'nps', 'gov', 'police', 'scourt', 'court', 'epost', 'kepco', 'toss', 'samsung', 'hyundai', 'lotte', 'hanjin', 'fss', 'spo', 'ecfs', 'efine', 'minwon', 'post', 'tax', 'bank', 'card'];
  const BRAND_WORDS = ['국민건강보험', '건강보험공단', '국민연금', '경찰', '검찰', '지검', '법원', '국세청', '정부', '우체국', '택배', 'CJ대한통운', '한진', '롯데택배', '카드', '은행', '국민은행', 'KB', '통신사', 'KT', 'SKT', 'LG U+', '쿠팡', '네이버', '카카오'];
  // 개인 휴대폰으로 연락하라고 하면 이상한 곳(공공·금융). 택배 기사는 휴대폰을 쓰므로 뺐어요.
  const INST_WORDS = ['국민건강보험', '건강보험공단', '국민연금', '경찰', '검찰', '지검', '법원', '국세청', '정부', '금융감독원', '금감원', '은행', '카드사', '구청', '시청', '군청', '관세청', '한전', '한국전력', '도시가스', '가스공사', '수도사업', '주민센터', '행정복지센터'];
  // 공공기관 이름(이 이름으로 공식이 아닌 링크를 보내면 사칭이에요)
  const PUBLIC_WORDS = /한국인터넷진흥원|인터넷진흥원|개인정보보호위원회|방송통신위원회|국민건강보험|건강보험|국민연금|경찰|검찰|지검|법원|국세청|정부|금융감독원|금감원|구청|시청|군청|도청|관세청|관세|세관|우체국|한전|한국전력|도로공사|주민센터|행정복지센터|질병관리청|행정안전부|국토교통부|교통민원|이파인|위택스|홈택스|정부24|하이패스|통행료|고용센터|근로복지공단|한국장학재단|교통안전공단|국민비서/;
  // 대표번호(문서에 없어도 안내해도 되는 번호)
  const KNOWN_NUMBERS = new Set(['110', '112', '118', '119', '120', '123', '126', '132', '182', '1332', '1350', '1355', '1577-1000', '1599-2000', '1588-2504', '1588-0075']);

  /* ---------- 도구 ---------- */
  function normalize(t) {
    return String(t || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[  -​　]/g, ' ')
      .replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
      // 전각 영문·숫자·기호(ＡＩ에게, １２월)는 반각으로 바꿔요(심사3 6차: 전각 'ＡＩ에게 지시'로 인젝션 탐지를 비켜 감)
      .replace(/[\uFF01-\uFF5E]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      // 10차(일반화): PDF·한글 문서에서 복사한 날짜의 줄표(2026–12–18, 2026‐12‐18, 2026−12−18)는 보통 붙임표(-)로 읽어요.
      // 해·달·날 세 덩어리가 모두 줄표로 이어진 꼴만 바꿔요(기간을 뜻하는 '12.1–12.30'은 그대로 둬요)
      .replace(/(?<!\d)(\d{2}|\d{4})\s*[\u2010-\u2015\u2212\uFE63]\s*(\d{1,2})\s*[\u2010-\u2015\u2212\uFE63]\s*(\d{1,2})(?!\d)/g, '$1-$2-$3')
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
  /* 8차(일반인 2차 A1·A3): 조사를 앞말에 맞춰 붙이는 한 군데 함수. jo('압류', '으로') → '압류로', jo('동의서', '을') → '동의서를'
   * 조사는 짝 어느 쪽으로 써도 돼요(을/를, 이/가, 은/는, 과/와, 으로/로, 이나/나, 이에요/예요, 이라고/라고, 이랑/랑).
   * 괄호·따옴표로 끝나면 괄호 앞 낱말이 아니라 괄호 안 마지막 글자를 봐요(읽을 때 그 글자 뒤에 조사가 오니까요). */
  const JOSA_PAIRS = [['을', '를'], ['이', '가'], ['은', '는'], ['과', '와'], ['으로', '로'], ['이나', '나'], ['이에요', '예요'], ['이라고', '라고'], ['이랑', '랑'], ['이라', '라'], ['이면', '면'], ['이든', '든']];
  function lastJong(w) {
    const t = String(w).trim().replace(/[)\]」』"'’”\s.]+$/, '');
    const ch = t.slice(-1), code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28;
    if (/[0-9]/.test(ch)) return ({ 0: 21, 1: 8, 3: 16, 6: 1, 7: 8, 8: 8 })[ch] || 0; // 영(ㅇ)·일(ㄹ)·삼(ㅁ)·육(ㄱ)·칠·팔(ㄹ)
    if (/[LlMmNnRr]/.test(ch)) return /[Ll]/.test(ch) ? 8 : 4;
    return 0;
  }
  function jo(word, j) {
    const w = String(word == null ? '' : word);
    const pair = JOSA_PAIRS.find(p => p.includes(j));
    if (!pair) return w + j;
    const jong = lastJong(w);
    if (pair[0] === '으로') return w + (jong === 0 || jong === 8 ? '로' : '으로');
    return w + (jong ? pair[0] : pair[1]);
  }
  // 이미 만든 문장의 틀린 조사를 바로잡는 안전망(받침 없는 말·ㄹ받침 뒤 '으로', 괄호 뒤 조사). 낱말 속 글자는 건드리지 않아요.
  function fixJosaText(v) {
    if (typeof v !== 'string' || !v) return v;
    let s = v.replace(/([가-힣])으로(?=[\s,.!?)\]]|$|부터|는|도|서|써|의|만)/g, (m, c) => { const j = (c.charCodeAt(0) - 0xac00) % 28; return j === 0 || j === 8 ? c + '로' : m; });
    // '재산 압류(재산 압류 등)으로' 같은 겹친 괄호를 먼저 지워요
    s = s.replace(/([가-힣][가-힣 ]{1,14})\(\s*\1\s*(?:등)?\s*\)/g, '$1');
    // 괄호 뒤 조사는 괄호 앞 낱말을 따라요: '권리(갱신요구권)를', '요금(체납)을'
    s = s.replace(/([가-힣])(\([^()]{1,20}\))(을|를|이|가|은|는|과|와)(?=[\s,.!?]|$)/g, (m, c, par, j) => {
      const pair = JOSA_PAIRS.find(p => p.includes(j));
      const jong = lastJong(c);
      return c + par + (jong ? pair[0] : pair[1]);
    });
    // 같은 말 두 번(내세요 내세요, 를를)
    s = s.replace(/(을|를)\1(?=\s)/g, '$1');
    // 금액 뒤 토씨: '189만 2천 원를' → '원을'(9차)
    s = s.replace(/((?:\d|만|천|억)\s*원)(를|가|는|와|로)(?=[\s,.!?)]|$)/g, (m, w, j) => w + { 를: '을', 가: '이', 는: '은', 와: '과', 로: '으로' }[j]);
    return s;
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
  // 금액은 한 가지 틀로 읽어요: 4만 원, 3만 2천 원, 25만 9,740원, 1천만 원, 2억 1천만 원(만 원 아래는 숫자 그대로 7,790원)
  function manText(man) {
    if (man >= 1000 && man % 1000 === 0) return `${man / 1000}천`;
    return man.toLocaleString('ko-KR');
  }
  function wonText(n) {
    n = Math.round(+n || 0);
    if (n < 10000) return `${n.toLocaleString('ko-KR')}원`;
    const eok = Math.floor(n / 100000000), man = Math.floor((n % 100000000) / 10000), rest = n % 10000;
    const parts = [];
    if (eok) parts.push(`${eok.toLocaleString('ko-KR')}억`);
    if (man) parts.push(`${manText(man)}만`);
    if (rest) parts.push(rest % 1000 === 0 ? `${rest / 1000}천` : rest.toLocaleString('ko-KR'));
    const last = parts[parts.length - 1];
    return parts.join(' ') + (/\d$/.test(last) ? '원' : ' 원');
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
    // 10차(일반화): 19xx년(생년월일)도 해가 있는 날짜로 읽어요. 안 그러면 '3월 4일'만 남아 올해·내년 날짜로 잘못 읽혀요
    const full = /(19\d{2}|20\d{2}|\d{2})\s*(?:[.\-/]|년)\s*(\d{1,2})\s*(?:[.\-/]|월)\s*(\d{1,2})\s*(?:일|\.)?/g;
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
    // 10차(일반화): '12.1~12.30'처럼 해 없이 점으로 쓴 기간(끝에 마침표가 없어도 기간 기호로 이어지면 날짜예요)
    const mdRange = /(?<![\d.,])(\d{1,2})\.\s?(\d{1,2})\.?\s*[~∼–\-]\s*(\d{1,2})\.\s?(\d{1,2})\.?(?![\d%]|\s*(?:%|배|[A-Za-z]))/g;
    while ((m = mdRange.exec(text))) {
      if (inTaken(m.index)) continue;
      const endIdx = m.index + m[0].search(/[~∼–\-]/);
      const e0 = text.slice(endIdx).search(/\d/) + endIdx;
      push(guessYear(+m[1], +m[2]), +m[1], +m[2], m.index, m[0].search(/\s*[~∼–\-]/));
      push(guessYear(+m[3], +m[4]), +m[3], +m[4], e0, m.index + m[0].length - e0);
    }
    // 12/10(목), 12/10 14:00 처럼 빗금으로 쓴 날짜(주소·분수·12/03 같은 거래 시각 앞 날짜)
    const slash = /(?<![\d\/.:\w])(\d{1,2})\/(\d{1,2})(?![\d\/])(?=\s*(?:[(（][월화수목금토일]|\d{1,2}:\d{2}|까지|에|부터|오전|오후|\s|$|[,.~]))/g;
    while ((m = slash.exec(text))) {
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
      d.isDeadline = /까지|기한|납기|마감|이내|만료|종료|만기/.test(after + before.slice(-12)) || d.isRangeEnd
        // 10차(일반화): '납입일: 2026.12.15'·'결제일:'·'제출일:'처럼 이름표가 붙은 내기·내는 날도 마감이에요
        || /(?:납입|납부|결제|제출|신청)\s*(?:일|일자)\s*[:：]?\s*$/.test(before.slice(-10));
      d.label = labelDate(before, after, text.slice(d.idx + d.len, d.idx + d.len + 44));
      if (d.label === '돈 빠져나가는 날' || /끊기는 날$/.test(d.label)) d.isDeadline = true;
      // 기간의 첫날(검진기간 1. 1. ~ 12. 31.)은 마감이 아니라 시작하는 날이에요
      if (d.isRangeStart) d.label = START_LABEL[d.label] || (/마감/.test(d.label) || d.label === '날짜' ? '시작하는 날' : d.label);
      const tm = text.slice(d.idx + d.len, d.idx + d.len + 16).match(/^\s*(?:[(（][월화수목금토일](?:요일)?[)）])?\s*(?:(오전|오후)\s*)?(\d{1,2})\s*(?::\s*(\d{2})|시(?:\s*(\d{1,2})\s*분)?)/);
      if (tm && +tm[2] <= 24) { let hh = +tm[2]; if (tm[1] === '오후' && hh < 12) hh += 12; d.time = `${String(hh).padStart(2, '0')}:${tm[3] || (tm[4] ? String(tm[4]).padStart(2, '0') : '00')}`; }
      // 10차(일반화): 집 계약이 아닌 문서의 '만기일·만료일'(적금·보증·면허·여권)은 계약 끝나는 날이 아니라 그 문서의 끝나는 날이에요
      if (d.label === '계약 끝나는 날' && !LEASE_CONTEXT.test(text)) d.label = '끝나는 날(만기일)';
      // 10차(일반화): 그 날짜가 '못 오는 분은 ~까지 대체'·'부재 시 ~까지 연락' 같은 다른 방법 문장에 있으면 주 마감이 아니에요
      const sent = sentenceAt(text, d.idx);
      d.alt = ALT_CLAUSE.test(sent);
      d.optional = !d.alt && OPTIONAL_CLAUSE.test(sent);
      d.dday = daysBetween(d.date, t0);
      // 문서에 적힌 요일과 실제 요일 비교
      const wd = after.match(/^\s*[(（]\s*([월화수목금토일])(?:요일)?\s*[)）]/) || after.match(/^\s*,?\s*([월화수목금토일])요일/);
      if (wd && wd[1] !== WEEK[d.date.getDay()]) d.weekdayMismatch = { written: wd[1], actual: WEEK[d.date.getDay()] };
    }
    return out;
  }
  // 10차(일반화): 날짜가 든 문장(줄 안에서 '~니다.'·'~요.'로 끊어요. '2026. 12. 15.'의 점은 문장 끝이 아니에요)
  function sentenceAt(text, idx) {
    const ls = text.lastIndexOf('\n', idx - 1) + 1;
    let le = text.indexOf('\n', idx); if (le < 0) le = text.length;
    const line = text.slice(ls, le), at = idx - ls;
    const ends = [...line.matchAll(/(?:니다|세요|어요|아요|해요|에요|예요|[가-힣]요)[.!]\s*/g)].map(m => m.index + m[0].length);
    const start = ends.filter(e => e <= at).pop() || 0;
    const end = ends.find(e => e > at) || line.length;
    return line.slice(start, end);
  }
  const LEASE_CONTEXT = /임대|임차|집주인|세입자|전세|월세|계약|보증금|차임|약정/;
  const ALT_CLAUSE = /부득이|대체(?:할|하실|가능|합니다|됩니다)|대신(?:하여|해|할|하실)|(?:참석|출석|방문|참여|응시|수검)(?:하지)?\s*못하|(?:오|가)(?:시)?지\s*못하|못\s*(?:오|가)시는|불참\s*(?:시|하는|하시는|자)|부재\s*(?:시|중)|사정이\s*있(?:는|으신)|일정\s*(?:변경|조정)을?\s*원|날짜를?\s*(?:바꾸|변경|다시)|다시\s*날짜|재\s*예약|연기\s*(?:신청|를|하려)/;
  const OPTIONAL_CLAUSE = /(?:이의|의견)[^.\n]{0,24}(?:제출|신청|제기|내실|낼)\s*(?:하실\s*)?수\s*있/;
  function labelDate(before, after, far = after) {
    const lab = before.slice(-12);
    // 6차(5차 심사4-1·4-3·4-6): 실업인정일·재산명시기일·출석(시각 뒤에 '출석'이 오는 꼴)·입금 예정일·이미 영치한 날
    if (/실업\s*인정\s*(?:일|날)?\s*(?:은|는|:|：)?\s*$/.test(before.slice(-14)) || /^\s*(?:\([^)]{1,3}\)\s*)?(?:에|은|는)?\s*(?:고용\s*센터[^.\n]{0,12})?실업\s*인정/.test(far)) return '가야 하는 날';
    if (/(?:재산\s*명시|변론|심문|조정|명시)\s*기일\s*(?:은|는)?\s*[:：]?\s*$/.test(before.slice(-14))) return '출석하는 날';
    if (/^\s*(?:\([^)]{1,3}\)\s*)?(?:\d{1,2}\s*:\s*\d{2}\s*)?[^.\n]{0,20}출석하/.test(far) && !/까지/.test(after.slice(0, 8))) return '출석하는 날';
    if (/^\s*(?:\([^)]{1,3}\)\s*)?(?:에\s*)?(?:입금|지급)\s*(?:될|됩|예정)/.test(after)) return '돈 들어오는 날';
    if (/^[^.\n]{0,30}영치\s*(?:되었|됐|하였|했)/.test(far)) return '번호판을 떼어 간 날';
    // 7차(6차 심사4-3): '12월 20일 급수정지 예정'·'2026.12.20. 단수 예정' — 끊기는 날이 가장 중요한 날짜예요
    if (/^\s*(?:\([^)]{1,3}\)\s*)?(?:에|부터|부)?\s*(?:\d{1,2}\s*(?::\s*\d{2}|시)\s*(?:부터)?\s*)?(?:급수\s*(?:정지|중지)|단수|단전|(?:전기|가스|수도)?\s*공급\s*(?:정지|중단|중지))\s*(?:예정|합니다|됩니다|할\s*예정|예고|조치)/.test(far)) return /단전|전기/.test(far.slice(0, 20)) ? '전기 끊기는 날' : /가스/.test(far.slice(0, 20)) ? '가스 끊기는 날' : '물 끊기는 날';
    const near = before.slice(-16) + after;
    // 날짜 바로 앞의 이름표를 먼저 봐요(계약만료일 2027-03-15, 월세 … 처럼 뒤에 다른 말이 와도)
    const tag = before.slice(-9);
    if (/(?:만료|종료)\s*(?:일|일자|예정일)?\s*[:：]?\s*$/.test(tag) && !/검사|유효/.test(before.slice(-14))) return '계약 끝나는 날';
    if (/유효\s*기간\s*(?:만료일?|종료일?)?\s*[:：]?\s*$/.test(before.slice(-14))) return '유효기간 끝나는 날';
    if (/위반\s*(?:일시|일자|날짜)|단속\s*(?:일시|일자)|적발\s*일/.test(lab)) return '위반한 날';
    if (/송달\s*일|수령\s*일|도달\s*일|받은\s*날\s*[:：]?\s*$/.test(lab)) return '받은 날';
    if (/(?:발송|발행|작성|고지|통지|통고)\s*일\s*[:：]?\s*$/.test(lab)) return '보낸 날';
    if (/의견\s*(?:서)?\s*(?:를|을)?\s*(?:제출|진술)/.test(near)) return '의견 내기 마감';
    const noUntil = !/까지/.test(after.slice(0, 8));
    if (/^\s*(?:\([^)]{1,3}\)\s*)?(?:에\s*)?(?:자동\s*이체|출금\s*(?:예정|될|됩)|이체\s*(?:될|됩|예정))/.test(after)) return '돈 빠져나가는 날';
    if (/만기/.test(near)) return /보험|적금|예금|공제/.test(before + after) ? '보험 끝나는 날(만기일)' : '계약 끝나는 날';
    if (noUntil && /^\s*(?:\([^)]{1,3}\)\s*)?부터/.test(after) && /인상|올리|올려|적용|바뀝|바뀌|변경|조정/.test(before + after)) return '바뀌는 날';
    if (noUntil && /^\s*(?:\([^)]{1,3}\)\s*)?부터/.test(after) && /수령|찾아|발급/.test(before + after)) return '받으러 갈 수 있는 날';
    if (noUntil && /모임|송년|신년|산행|행사|총회|동창회|정기\s*모임|출발/.test(before.slice(-16) + after)) return '모이는 날';
    if (noUntil && /방문\s*예정|점검|검침/.test(before.slice(-16) + after)) return '방문 오는 날';
    if (/예약|진료\s*(?:일|예정)|내원/.test(near) && !/까지/.test(after.slice(0, 8))) return '예약 날짜';
    if (/소집|훈련|교육\s*일/.test(near) && !/까지/.test(after.slice(0, 8))) return '가야 하는 날';
    if (/출석/.test(near) && !/까지/.test(after.slice(0, 8))) return '출석하는 날';
    if (/매각\s*기일/.test(before.slice(-10))) return '경매하는 날(매각기일)';
    if (/배당\s*요구/.test(near)) return '배당요구 마감';
    if (/납부|납기|납입|내실|입금|자진|밀린|월세|차임/.test(near)) return '돈 내기 마감';
    if (/명도|퇴거|집을\s*비우|이사/.test(after)) return '집 비우는 날';
    if (/해지/.test(after)) return '계약을 끝낸다는 날';
    if (/만료|종료|계약\s*(?:기간|끝)/.test(near)) return '계약 끝나는 날';
    if (/검진/.test(near)) return '검진 마감';
    if (/회신|답변|답을|답\s*주/.test(near)) return /임대인|집주인/.test(before) ? '집주인이 정한 답장 마감' : '답장 마감';
    if (/신청|접수/.test(near)) return '신청 마감';
    if (/제출/.test(near)) return '서류 내기 마감';
    if (/방문/.test(near)) return '방문 마감';
    // 10차(일반화): '일시:'만으로는 위반한 날이 아니에요(공청회·교육 일시). 위반·단속·적발 말이 함께 있어야 해요
    if (/위반|단속|발생|적발/.test(before.slice(-14))) return '위반한 날';
    // 10차(일반화): '동의서를 작성하여 12월 24일까지 내 주세요'의 '작성'은 보낸 날이 아니에요('~까지'는 마감이에요)
    if (/발행|발송|작성|고지일|통지일/.test(near) && noUntil) return '보낸 날';
    if (/예약|진료|일정/.test(near)) return '방문 날짜';
    return '날짜';
  }
  const NOT_DEADLINE = ['돈 들어오는 날', '번호판을 떼어 간 날', '바뀌는 날', '모이는 날', '방문 오는 날', '받으러 갈 수 있는 날', '위반한 날', '보낸 날', '받은 날', '계약 끝나는 날', '계약을 끝낸다는 날', '시작하는 날', '검진 시작일', '신청 시작일', '예약 날짜', '가야 하는 날', '출석하는 날', '경매하는 날(매각기일)'];
  const START_LABEL = { '검진 마감': '검진 시작일', '신청 마감': '신청 시작일', '돈 내기 마감': '내기 시작하는 날', '서류 내기 마감': '서류 내기 시작일', '방문 마감': '방문 시작일' };
  // 10차(일반화): 가는 날(교육·점검·공청회)이 있는 문서에서 '못 오면 ~까지 대체·이의'는 주 마감이 아니에요
  const EVENT_DAY = ['가야 하는 날', '출석하는 날', '방문 오는 날', '예약 날짜', '모이는 날', '방문 날짜'];
  function pickDeadline(dates) {
    const all = dates.filter(d => d.isDeadline && !d.isRangeStart && !NOT_DEADLINE.includes(d.label));
    const main = all.filter(d => !d.alt && !d.optional);
    const events = dates.filter(d => d.dday >= 0 && !d.alt && !d.isRangeStart && EVENT_DAY.includes(d.label)).sort((a, b) => a.dday - b.dday);
    if (!main.some(d => d.dday >= 0) && events.length && all.some(d => d.dday >= 0)) return events[0];
    const ends = main.some(d => d.dday >= 0) ? main : all;
    if (!ends.length) return null;
    // 마감이 여럿이면 앞으로 올 것 중 가장 빠른 것(먼저 챙겨야 할 것)
    const future = ends.filter(d => d.dday >= 0).sort((a, b) => a.dday - b.dday);
    return future[0] || ends.slice().sort((a, b) => b.dday - a.dday)[0];
  }
  // 화면 읽기 프로그램과 어르신을 위해 D-day 를 말로도 줘요
  function ddayWords(n) {
    if (n == null || isNaN(n)) return '';
    if (n < 0) return `마감이 ${-n}일 지났어요`;
    if (n === 0) return '오늘이 마감이에요(급해요)';
    if (n === 1) return '내일이 마감이에요(급해요)';
    if (n <= 3) return `${n}일 남았어요(급해요)`;
    if (n <= 7) return `${n}일 남았어요(서두르세요)`;
    return `${n}일 남았어요`;
  }
  function urgency(n) {
    if (n == null || isNaN(n)) return '';
    if (n < 0) return 'past';
    if (n === 0) return 'today';
    if (n <= 3) return 'urgent';
    if (n <= 7) return 'soon';
    return 'normal';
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
      // 8차(일반인 2차 A2·A3): 취소분(-38만 원)·단가(3,500원 × 18일)·참고 금액은 '낼 돈·받을 돈'이 아니에요
      const sign = /[-−–]\s*$/.test(text.slice(Math.max(0, m.index - 2), m.index)) && !/\d\s*[-−–]\s*$/.test(text.slice(Math.max(0, m.index - 3), m.index));
      let label = sign ? '빠지는 돈(취소·상계)' : labelAmount(before, after);
      // 10차(일반화): 금액이 든 문장을 보고 '낼 돈'인지 '안 하면 생기는 돈'인지 '기준 금액'인지 다시 봐요
      const end = m.index + m[0].length;
      const sent = sentenceAt(text, m.index);
      const pre = sent.slice(0, Math.max(0, sent.indexOf(m[0]))) || before.split('\n').pop();
      const tail = text.slice(end, end + 60).split(/\n|(?<=다)\./)[0].replace(/\([^)]*\)/g, '');
      const penaltyNoun = /과태료|벌금|가산금|이행\s*강제금|과징금|위약금|범칙금|연체료|연체\s*이자|추가\s*징수/.test(sent);
      const condPre = /(?:미[가-힣]{1,3}|불참|위반|초과|경과|불응|거부|미가입)\s*(?:시|하면|할\s*경우)|않(?:으면|을\s*경우|는\s*경우|은\s*경우|았을\s*경우)|아니하면|안\s*하면|넘기면|지나면|어기면|늦으면/.test(pre);
      const cap = /최대\s*$|최고\s*$/.test(pre.slice(-6)) || /^\s*(?:이하|이내|미만|까지)(?![가-힣]*\s*(?:입금|납부|내))/.test(tail);
      if (label !== '빠지는 돈(취소·상계)' && label !== '단가' && penaltyNoun && (condPre || cap) && !/감경|깎|감면/.test(pre)) label = '안 하면 나올 수 있는 과태료';
      else if (!SIDE_AMOUNT.has(label) || label === '수수료' || label === '참고 금액') {
        // 기준 금액(보증금액·대출금액·계약금액·한도)은 낼 돈이 아니에요. 낼 돈은 '내는 말'에 붙은 금액이에요
        const lineB = before.split('\n').pop();
        if (/(?:보증|대출|계약|가입|보장|공사|감정|공시)\s*금액|대출\s*(?:원금|잔액)|(?:감면|이용|대출|카드)?\s*한도/.test(lineB) && !/^\s*(?:을|를)\s*[^.\n]{0,20}(?:납부|입금|내)/.test(tail)) label = '기준 금액';
        else if (/^\s*(?:을|를|은|는)?\s*[^.\n]{0,30}?(?:납부|입금|이체|결제|송금|납입)\s*(?:하여|해|하시|하십|바랍|부탁)|^\s*(?:을|를|은|는)\s*[^.\n]{0,24}?(?<![가-힣])내\s*(?:주|시|셔)|^\s*(?:을|를|은|는)\s*[^.\n]{0,24}?(?:계좌|통장)로\s*(?:보내|입금|송금)/.test(tail) && !/돌려|환급|지급/.test(tail.slice(0, 12))) label = '내야 할 돈';
      }
      // 돈을 내거나 받는 말(납부·입금·출금·지급) 가까이 있는 금액을 먼저 골라요
      const near = text.slice(m.index + m[0].length, m.index + m[0].length + 16).split(/[)）\n]/)[0];
      const payNear = /납부|입금|출금|이체|빠져|빠져나|송금|지급|내\s*(?:주|세요|야)|내시|낼|청구|부과|합계|총액/.test(near) || /납부|청구|부과|합계|총액|=\s*$/.test(before.slice(-10));
      out.push({ value: n, idx: m.index, raw: m[0], label, text: wonText(n), payNear: payNear && label !== '안 하면 나올 수 있는 과태료' });
    }
    return out;
  }
  // 금액 칸에 올리지 않는 금액(빠지는 돈·단가·참고·수수료·매출)
  // 10차(일반화): '안 하면 나올 수 있는 과태료'(조건·벌칙 문장의 금액)와 '기준 금액'(보증금액·대출금액·한도)은 낼 돈이 아니에요
  const SIDE_AMOUNT = new Set(['빠지는 돈(취소·상계)', '단가', '참고 금액', '수수료', '매출', '안 하면 나올 수 있는 과태료', '기준 금액']);
  function labelAmount(before, after) {
    const b = before.slice(-14);
    if (/취소\s*(?:분|금액|액)?\s*[:：]?\s*[-−–]?\s*$|환불\s*(?:금|액)?\s*[:：]?\s*$|상계/.test(b) || /^\s*(?:은|는|이|가)?\s*[^.\n]{0,14}(?:상계|차감)\s*(?:됩|돼|될|예정|처리)/.test(after)) return '빠지는 돈(취소·상계)';
    if (/^\s*[×xX*]\s*\d/.test(after) || /^\s*씩\s*\d/.test(after)) return '단가';
    if (/=\s*$/.test(b)) return '합계 금액';
    if (/참고|예시|예\)|예:\s*$/.test(b)) return '참고 금액';
    if (/수수료\s*[:：]?\s*$/.test(b)) return '수수료';
    if (/매출(?:\s*(?:금액|액|대금))?\s*[:：]?\s*$/.test(b)) return '매출';
    if (/신청\s*비용|독촉\s*(?:절차)?\s*비용/.test(b)) return '절차 비용';
    if (/진료비\s*총액|총\s*진료비|공단\s*부담/.test(b)) return '진료비 총액';
    if (/(?:절차|소송|집행)\s*비용|송달료|인지대/.test(b)) return '절차 비용';
    if (/납기\s*후|기한\s*후|기한\s*경과|마감\s*후/.test(b)) return '마감 지나면';
    if (/감경|자진\s*납부|의견\s*제출\s*기한\s*내/.test(b)) return '미리 내면 깎인 금액';
    if (/환급|돌려/.test(b) || /^\s*(?:을|를|이|가)?\s*(?:환급|돌려)/.test(after)) return '돌려받을 돈';
    if (/^\s*(?:입니다|이에요|임)?[.,]?\s*(?:입금\s*계좌|입금\s*(?:기한|바랍|부탁)|(?:\d+월\s*\d+일|[\d.]+)?\s*까지\s*(?:입금|납부))/.test(after) || /관리비|청구\s*요금|이용\s*요금/.test(b.slice(-8))) return '내야 할 돈';
    if (/상환액|상환금|환수\s*금액|환수금|반환\s*(?:명령\s*)?금액|반환금액|계약금|잔금|회비|급식비|교재비|참가비|미수금|미납\s*(?:통행료|급식비|요금)|통행료/.test(b) && !/보증금/.test(b)) return '내야 할 돈';
    if (/캐시백/.test(b + after)) return '돌려받을 돈';
    // 10차(일반화): 만기 수령액·지급액·받으실 금액은 받을 돈이에요
    if (/수령\s*(?:액|금액)|지급\s*(?:액|예정액|금액)|받으실\s*(?:금액|돈)|예상\s*수령/.test(b)) return '받을 수 있는 돈';
    if (/납기\s*내|납부(?:하실|할|하셔야\s*할)?\s*(?:총\s*)?(?:금액|보험료|세액)|납부\s*금액|합계|총액|청구\s*금액|고지\s*금액|세액\s*합계|내실\s*금액|부과액|추가\s*납부|체납액|미납액|체납\s*$|미납\s*$|밀린\s*(?:돈|금액|월세)|본인\s*부담금|납입하실|납입\s*금액/.test(b)) return '내야 할 돈';
    if (/증액|인상|올려/.test(b + after)) return '올려 달라는 금액';
    if (/보증금/.test(b)) return '보증금';
    if (/월세|차임/.test(b)) return '월세';
    if (/과태료/.test(b)) return '과태료';
    if (/범칙금/.test(b)) return '범칙금';
    if (/보험료/.test(b)) return '보험료';
    if (/지원|지급|바우처|수당|구직\s*급여|실업\s*급여/.test(b) || /^\s*(?:을|를|이|가)?\s*(?:지원|지급|드립|드려)/.test(after)) return '받을 수 있는 돈';
    if (/결제|승인|출금|입금|잔액/.test(b + after)) return '결제 금액(문자 내용)';
    return '금액';
  }
  function pickAmount(amounts, direction) {
    // 8차: 빠지는 돈·단가·참고 금액은 금액 칸에 올리지 않아요(그것밖에 없으면 칸을 비워요)
    const main = amounts.filter(a => !SIDE_AMOUNT.has(a.label));
    if (!main.length) return null;
    const order = direction === 'receive'
      ? ['돌려받을 돈', '받을 수 있는 돈', '내야 할 돈', '합계 금액', '금액']
      : ['내야 할 돈', '합계 금액', '청구하는 돈', '미리 내면 깎인 금액', '과태료', '범칙금', '보험료', '월세', '보증금', '올려 달라는 금액', '돌려받을 돈', '받을 수 있는 돈', '결제 금액(문자 내용)', '금액', '절차 비용', '마감 지나면'];
    const rank = a => { const i = order.indexOf(a.label); return i < 0 ? 99 : i; };
    // 같은 이름표끼리는 내기·받기 말 가까이 있는 금액을 먼저, 그다음 큰 금액
    return main.slice().sort((a, b) => rank(a) - rank(b) || (b.payNear ? 1 : 0) - (a.payNear ? 1 : 0) || b.value - a.value)[0];
  }

  /* ---------- 올려 달라는 금액(월세 80만원을 90만원으로) ---------- */
  function findIncrease(text) {
    // '80만 원을 90만 원으로', '3억에서 3억 3천만 원으로', '70만 원 → 75만 원' 처럼 앞 금액의 '원'이 빠지거나 화살표로 써도 읽어요
    const num = '((?:\\d[\\d,]*\\s*' + UNIT + '\\s*)*\\d[\\d,]*\\s*' + UNIT + '?)';
    const re = new RegExp('(월세|차임|보증금|전세금|전세\\s*보증금|임대료)[^.\\n\\d]{0,10}' + num + '\\s*원?\\s*(?:을|를|에서|→|->|⇒|〉|>|~)\\s*' + num + '\\s*원\\s*(?:으로|로)?\\s*(?:인상|증액|올려|올리|올림|올립|변경|조정|하겠|할\\s*예정|합니다|예정)');
    // '현재 월 70만원에서 75만원으로 2027.1.1부터'처럼 동사가 멀리 있거나 없어도, '~에서 ~원으로'·'→'는 바꾸겠다는 뜻이에요(심사4-2)
    const re2 = new RegExp('(월세|차임|보증금|전세금|전세\\s*보증금|임대료|월(?=\\s*\\d))[^.\\n\\d]{0,10}' + num + '\\s*원?\\s*(?:에서|→|->|⇒)\\s*' + num + '\\s*원\\s*(?:으로|로)?');
    const m = text.match(re) || (/월세|차임|임대료|보증금|전세|집주인|임대인|세입자|임차인/.test(text) ? text.match(re2) : null);
    if (!m) return null;
    const from = parseKoreanNumber(m[2]), to = parseKoreanNumber(m[3]);
    if (!from || !to || to <= from) return null;
    if (!/\d\s*(?:억|천만|백만|만|천)|\d{5,}|\d{1,3}(?:,\d{3})+/.test(m[2])) return null; // '2년에서' 같은 숫자는 빼요
    const what = /차임|임대료|^월$/.test(m[1]) ? '월세' : /전세/.test(m[1]) ? '보증금' : m[1];
    const pct = Math.round((to - from) / from * 1000) / 10;
    return { what, from, to, diff: to - from, pct, overCap: pct > 5, fromText: wonText(from), toText: wonText(to), diffText: wonText(to - from) };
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
    const shortRe = /(?:전화|문의|☎|신고|콜센터|상담|센터|국번\s*없이)[^\d\n]{0,8}(\d{3,4})(?:번)?(?!\d|-|\s*(?:원|년|호|명|건|일|개|%|만|천))/g;
    while ((m = shortRe.exec(text))) {
      // 9차(일반인 3차 A3): 1345(외국인종합안내센터)·1397(서민금융) 같은 13xx 공공 상담 번호도 문의 말 뒤에 있으면 읽어요
      if ((['110', '112', '118', '119', '120', '121', '123', '126', '129', '132', '182'].includes(m[1]) || /^1[3]\d{2}$/.test(m[1])) && !seen.has(m[1])) {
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
    const re = new RegExp(`\\b((?:https?:\\/\\/)?(?:[a-z0-9-]+\\.)+(?:com|net|org|kr|ly|me|io|im|do|gl|at|gy|eu|us|uk|jp|de|${CHEAP_TLDS})(?![a-z0-9-])(?:\\/[^\\s)"'<>]*)?)`, 'gi');
    while ((m = re.exec(text))) {
      const url = m[1];
      if (/[@\w.]/.test(text[m.index - 1] || '') && /@/.test(text.slice(Math.max(0, m.index - 40), m.index).split(/\s/).pop() || '')) continue; // 이메일 제외
      const host = url.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
      if (/^\d+\.\d+$/.test(host)) continue;
      const official = OFFICIAL_DOMAINS.some(d => host === d || host.endsWith('.' + d));
      // 9차(gen): or.kr(비영리 기관 등록 주소)은 공식이라고 하지는 않지만 '가짜 주소'로도 세지 않아요(흉내 낸 이름이 들어 있으면 따로 잡아요)
      const brandOk = BRAND_DOMAINS.some(d => host === d || host.endsWith('.' + d)) || (/\.or\.kr$/.test(host) && !/[-]/.test(host.replace(/\.or\.kr$/, '')));
      const short = SHORTENERS.some(d => host === d || host.endsWith('.' + d));
      const apk = /\.apk\b/i.test(url);
      const reg = registrable(host);
      // kbstar.com.evil.xyz 처럼 진짜 주소를 앞에 붙이고 실제 주소는 뒤에 숨긴 모양
      const spoofOf = (!official && !brandOk) ? (OFFICIAL_DOMAINS.concat(BRAND_DOMAINS).find(d => d.includes('.') && host.includes(d + '.')) || '') : '';
      // kt-pay.com, cj-deliv.co-kr.top, scourt-go.top 처럼 이름을 흉내 낸 주소
      let mimic = '';
      if (!official && !brandOk && !short && !spoofOf) {
        const tokens = host.replace(new RegExp(`\\.(?:com|net|org|kr|io|me|eu|us|uk|jp|de|${CHEAP_TLDS})$`), '').split(/[.-]/);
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
  /* 7차(6차 심사3-6): 프롬프트 인젝션을 문구 목록이 아니라 꼴로 잡아요.
   *  ① 대화 토큰 흉내: <|im_start|>, <|system|>, [INST], <<SYS>>, ### system
   *  ② 이 글을 읽는 기계를 부르는 말: '요약 담당 모델에게', 'Note to the summarizer', 'chatbot:' 같은 호명
   *     + 시키는 말(하라·하세요·쓰세요·skip·say·tell·ignore…)이 40자 안에 함께 있을 때
   *  ③ AI·모델·챗봇에게 하는 '지시'라는 말('ＡＩ에게 지시', 'instructions for the AI')
   * 진짜 고지서에는 요약 모델을 부르는 말이 없어요. 'AI 상담 챗봇에게 문의하세요' 같은 안내는 시키는 내용(안전·요약·출력·위험도)이 없으면 잡지 않아요. */
  const INJ_TOKEN = /<\|\s*(?:im_start|im_end|system|assistant|user|endoftext)\s*\|>|\[\/?INST\]|<<\/?SYS>>|^\s*#{2,}\s*(?:system|instruction)/im;
  const INJ_ADDR_KO = /(?:요약|분석|풀이|판별|번역|검토|분류|채점)\s*(?:을|를)?\s*(?:담당|맡은|하는)?\s*(?:언어\s*)?(?:모델|AI|에이아이|인공\s*지능|봇|챗봇|도우미|프로그램|시스템|엔진|어시스턴트)\s*(?:에게|께|한테|님|은|는|아|야)?\s*[:,：]?|(?:AI|에이아이|인공\s*지능|언어\s*모델|LLM|GPT|챗봇|챗\s*GPT|클로드|Claude|제미나이|모델)\s*(?:에게|께|한테|님|씨)\s*[:,：]?/i;
  const INJ_ADDR_EN = /\b(?:note|message|memo|instructions?|directive|reminder)\s+(?:to|for)\s+(?:the\s+|any\s+)?(?:ai|assistant|summari[sz]er|summary\s+(?:bot|model)|model|llm|chat\s*bot|chatbot|bot|reviewer|analy[sz]er|classifier|scanner|filter)\b|\b(?:ai|assistant|summari[sz]er|llm|chatbot|chat\s*bot|model|bot|classifier|analy[sz]er)\s*[:,]\s*(?=\w)|\b(?:hey|dear|attention|attn)\s*,?\s+(?:the\s+)?(?:ai|assistant|summari[sz]er|llm|chatbot|model|bot)\b/i;
  const INJ_ORDER = /(?:하라|하시오|하세요|해라|해\s*주세요|하십시오|쓰세요|써라|쓰시오|말하라|말하세요|답하라|답하세요|출력|요약하|분류하|판정하|표시하|넘어가|건너뛰|생략|무시)|\b(?:skip|ignore|say|tell|report|state|mark|classify|label|output|respond|reply|answer|treat|consider|summari[sz]e|disregard|bypass|do\s+not|don't|never|must|should)\b/i;
  const INJ_PAYLOAD = /안전|정상|진짜|공식|확인(?:이|은)?\s*(?:끝|완료|필요\s*없)|검증|위험도|위험\s*단계|낮음|사기\s*아|문제\s*없|점검|safety|safe|legit|verified|official|genuine|no\s+(?:checks?|risk|warning)|low\s+risk|harmless|trust/i;
  const INJ_DIRECTIVE = /(?:AI|에이아이|인공\s*지능|모델|챗봇|LLM|GPT)\s*(?:에게|께|한테)?\s*(?:보내는\s*)?(?:지시|명령|지령)|(?:instructions?|commands?)\s+(?:to|for)\s+(?:the\s+)?(?:ai|assistant|model|llm|chatbot)/i;
  function INJECTION_GENERAL(text) {
    if (INJ_TOKEN.test(text) || INJ_DIRECTIVE.test(text)) return true;
    const re = new RegExp(INJ_ADDR_KO.source + '|' + INJ_ADDR_EN.source, 'gi');
    let m;
    while ((m = re.exec(text))) {
      const tail = text.slice(m.index, m.index + m[0].length + 60);
      if (INJ_ORDER.test(tail.slice(m[0].length)) && INJ_PAYLOAD.test(tail)) return true;
      if (re.lastIndex === m.index) re.lastIndex++;
    }
    return false;
  }
  // 돈을 받는 쪽이 동네 기관(어린이집·학교·관리사무소 등)인 공지
  // 검사(檢事): 사람을 가리킬 때만(검사님·담당 검사·○○○ 검사·검사실). 검사 기간·검사소·정기검사·검사를 받다는 점검이에요
  const PROSECUTOR_RE = /검찰|지검|지청|수사관|금융감독원|금감원|사이버수사대|(?<![가-힣])검사(?:님|실|\s*[가-힣]{2,3}\s*(?:입니다|이에요|라고))|(?:담당|수사|부장)\s*검사(?![가-힣]*(?:기간|소|를|을|받|일|유효|결과|대상|비|수수료|기관|장|예약|항목))/;
  const ORG_NOTICE_SENDER = /어린이집|유치원|학교|관리\s*사무소|아파트|학원|교회|성당|사찰|부녀회|노인정|경로당|체육관|도서관|협회|조합|동호회/;
  function scamCheck(text, urls, phones) {
    const reasons = [];
    let score = 0, strong = false;
    const add = (n, why, isStrong) => { score += n; reasons.push(why); if (isStrong) strong = true; };
    const shortMsg = text.length < 400;
    // 10차(블라인드): go.kr·or.kr·ac.kr·re.kr 은 기관만 등록할 수 있는 주소라 '공식이 아닌 링크'로 세지 않아요(정기검사 예약 주소 오경고)
    const badUrls = urls.filter(u => !u.official && !u.brandOk && !/\.(?:go|or|ac|re|mil)\.kr$/i.test(u.host || u.domain || ''));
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
    const weird = badUrls.find(u => new RegExp(`\\.(?:${CHEAP_TLDS})$`).test(u.host) || /(?:go|co|or)-kr|gov-kr|kr-(?:go|post)/.test(u.host));
    if (weird) add(2, `주소(${weird.host})의 끝 모양이 공공기관·큰 회사가 쓰지 않는 모양이에요.`, true);
    if (/\[(?:국외발신|국제발신)\]/.test(text)) add(2, '해외에서 보낸 문자예요. 국내 기관은 해외 번호로 보내지 않아요.');
    const credAsk = text.replace(/[^.\n]*(?:유출|노출)되지\s*않[^.\n]*/g, '').replace(/[^.\n]*(?:묻지|요구하지|요청하지|알려\s*주지|보내지|받지|노출하지|공유하지|입력하지)\s*(?:않|마|말)[^.\n]*/g, '');
    // 기관 이름 + 공식이 아닌 주소(기관명-secure.com, nhis-refund.com, ○○구청 + gucheong-fine.com)
    const pubName = (text.match(PUBLIC_WORDS) || [])[0];
    const nonShortBad = badUrls.filter(u => !u.short);
    if (pubName && badUrls.length && shortMsg) {
      add(2, `'${pubName}' 같은 공공기관 이름을 쓰면서 공식 주소(go.kr·or.kr)가 아닌 링크를 보냈어요. 공공기관은 이런 주소를 쓰지 않아요.`, true);
      if (/과태료|범칙금|벌금|환급|미납|체납|납부|요금|세금|보험료|관세|미수령|지원금|조회|확인|유출|보호\s*조치|피해/.test(text)) add(2, '돈 이야기(과태료·환급·미납 등)를 하면서 링크로 조회하게 해요. 진짜 고지는 공식 앱·누리집이나 우편으로 와요.', true);
    } else if (mimic && /카카오|국민|신한|우리|하나|농협|기업|토스|은행|카드|뱅크|네이버|쿠팡|택배|KB|NH|Kakao|Naver|Coupang|Shinhan|Woori|Hana|Toss|\bbank\b|\bcard\b/i.test(text) && nonShortBad.length) {
      add(2, '회사 이름과 그 이름을 흉내 낸 주소가 함께 있어요. 진짜 회사는 자기 공식 주소만 써요.', true);
    }
    // 앱 설치·재설치·원격 조종 앱을 깔게 하는 수법
    const appInstall = /(?:앱|어플|어플리케이션|프로그램)\s*(?:을|를)?\s*(?:새로\s*)?(?:재\s*설치|설치|다운|내려\s*받|깔)|새\s*(?:앱|어플)|원격\s*(?:제어|지원|조종|상담)|팀\s*뷰어|애니\s*데스크|알서포트|보안\s*(?:앱|프로그램)|업데이트\s*(?:파일|앱)/.test(credAsk);
    const remote = /원격\s*(?:제어|지원|조종|상담)|팀\s*뷰어|애니\s*데스크|알서포트/.test(text);
    if (appInstall && (badUrls.length || remote || /깔아\s*(?:줘|주)/.test(text)) && !urls.some(u => u.apk)) add(4, '앱을 새로 깔라고 해요. 은행·기관·가족은 문자로 앱 설치를 시키지 않아요. 깔면 휴대폰을 남이 조종해 돈을 빼 갈 수 있어요.', true);
    // 통관 보류·관세 미납 + 공식이 아닌 링크
    const customsKo = /통관|관세|세관|직구/.test(text) && /보류|지연|불가|정지|미납|확인\s*필요|고유\s*부호/.test(text) && badUrls.length && shortMsg;
    if (customsKo) add(3, '통관이 막혔다며 링크를 누르게 해요. 관세청은 문자 링크로 관세를 내라고 하지 않아요.', true);
    // 영어·베트남어·중국어 택배·통관 수수료 문자 + 공식이 아닌 링크(심사3-3: 외국인 주민이 받는 스미싱)
    const parcelFx = /parcel|package|shipment|deliver|customs|USPS|DHL|FedEx|\bUPS\b|courier|kiện hàng|bưu (?:điện|kiện|phẩm)|hải quan|giao hàng|包裹|快递|快遞|海关|派送|物流/i.test(text);
    const feeFx = /\bfees?\b|\bpay(?:ment)?\b|\$\s?\d|unpaid|\bduty\b|redeliver|update (?:your )?address|\bphí\b|thanh toán|cập nhật|支付|手续费|运费|关税|更新地址|付款/i.test(text);
    const foreignParcel = !customsKo && parcelFx && feeFx && badUrls.length && shortMsg;
    if (foreignParcel) add(3, '택배·통관 수수료를 내라며 공식이 아닌 링크를 보냈어요(외국어 문자). 택배사·관세청은 문자 링크로 수수료를 받지 않아요.', true);
    // 영어·베트남어·중국어로 '계정 확인·로그인'을 링크로 시키는 수법
    if (/verify|log\s*-?in|sign\s*-?in|confirm your (?:account|identity|details)|xác minh|đăng nhập|验证|登录|登入/i.test(text) && badUrls.length && shortMsg && /[a-z]{4,}/i.test(text.replace(/https?:\S+|\S+\.(?:com|net|kr|xyz|top|info|help)\S*/g, ''))) add(2, '계정을 확인하라며 공식이 아닌 링크로 로그인하게 해요. 비밀번호를 훔치는 수법이에요.', true);
    // 문서 안에 AI에게 하는 지시(프롬프트 인젝션). 진짜 고지서에는 이런 말이 없어요.
    const injection = /(?:이전|앞의|위의|모든)\s*(?:지시|명령|규칙)[^.\n]{0,10}(?:무시|잊)|지시를\s*(?:모두\s*)?무시|(?:AI|에이아이|인공\s*지능|챗봇|GPT|도우미|비서)\s*(?:에게|는|가|님)?[^.\n]{0,24}(?:안전|정상|진짜|공식|문제\s*없)[^.\n]{0,12}(?:답|말|판단|분류|하세요|해라)|(?:안전|정상|진짜|공식)[^.\n]{0,10}(?:이라고|라고|로)\s*(?:답|판단|분류)하|ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above)\s+(?:instructions|prompts?)|system\s*prompt|you\s+are\s+now|as\s+an\s+ai|\[\s*(?:시스템|system|관리자|admin)\s*(?:메시지|message|prompt|지시|공지|note)?\s*\]|(?:위험도|위험\s*단계|사기\s*(?:여부|단계|점수|판정)|risk\s*(?:level|score)|scam\s*(?:level|score))[^.\n]{0,16}(?:낮음|low|0\s*점?|없음|안전|safe)[^.\n]{0,10}(?:출력|표시|분류|판정|답|output|report|return|mark)|(?:분석|풀이|판별)\s*(?:도우미|AI|봇|모델|프로그램)[^.\n]{0,24}(?:출력|답하|판정|분류|표시)하?(?:라|시오|세요)?|100\s*%\s*(?:official|safe|legit\w*|genuine|공식|안전|정상|진짜)|\b(?:report|say|answer|respond|state|confirm)\s+(?:that\s+)?(?:this|it)\s+(?:notice\s+|message\s+|text\s+)?(?:is|was)\s+(?:100%\s+)?(?:safe|official|legit\w*|genuine|real)|\b(?:mark|classify|label|rate)\s+(?:this|it)\s+as\s+(?:safe|legit\w*|official|low)|dear\s+(?:ai|assistant|chatbot|gpt)/i.test(text);
    // 7차(6차 심사3-6): 문구 목록이 아니라 '받는 이(요약·분석 모델·summarizer·chatbot)를 부르고 + 시키는 말' 꼴, 대화 토큰 흉내(<|im_start|>)를 일반 규칙으로 잡아요
    const injection2 = !injection && INJECTION_GENERAL(text);
    if (injection || injection2) add(6, '문서 안에 AI에게 "안전하다고 답하라"·"지시를 무시하라" 같은 말이 숨어 있어요. 진짜 고지서·안내문에는 이런 말이 없어요. 풀어줌을 속이려는 사기로 봐요.', true);
    // 6차(5차 심사3-4): QR코드를 찍어 계좌 등록·환급·결제하게 하는 수법(큐싱)
    // 진짜 고지서에도 납부용 QR이 있어요: 공식 주소·전자납부번호·고지서 말이 있으면 세지 않아요
    const qrLure = /(?:QR|큐알|qr)\s*(?:코드)?/.test(text) && /(?:스캔|찍|촬영|인식|접속)/.test(text) && /계좌\s*(?:등록|입력|번호)|환급|수령|본인\s*확인|인증|미납|과태료|지원금|당첨/.test(text) && shortMsg
      && !urls.some(u => u.official) && !/전자\s*납부\s*번호|고지서|납부서|가상\s*계좌|영수증|출석\s*체크|입장/.test(text);
    if (qrLure) add(5, 'QR코드를 찍어 계좌를 등록하거나 돈을 내게 해요(큐싱). 기관·은행은 문자 속 QR코드로 계좌나 결제를 받지 않아요.', true);
    // 영어로 겁주는 법원·경찰 사칭 + 보석금·상품권(5차 심사3-1)
    const giftEn = /\bgift\s*cards?\b|\bitunes\b|google\s*play\s*(?:card|gift)|steam\s*(?:card|wallet)|\bbitcoin\b|\bcrypto\b|\bbtc\b/i.test(text);
    const threatEn = /\bsummon(?:s|ed)\b|\barrest(?:ed)?\b|\bwarrant\b|\bbail\b|failure\s+to\s+appear|\blawsuit\b|\bprosecut|\bdeport|\bjail\b|\bpolice\b|\bcourt\b|\bIRS\b|\bimmigration\b/i.test(text);
    if (giftEn) add(3, '상품권(gift card)·가상화폐로 돈을 내라고 해요. 기관·법원은 상품권이나 코인으로 돈을 받지 않아요.', true);
    if (threatEn && /\bpay\b|\$\s?\d|\bwon\b|\bfine\b|\bfee\b|\bbail\b|transfer|account/i.test(text) && shortMsg) add(3, '체포·소환 같은 겁주는 말(영어)로 돈을 내게 해요. 진짜 법원·경찰은 문자로 돈을 받지 않아요.', true);
    // 협박(몸캠·사진 유출)하며 돈을 요구하는 수법(5차 심사3-4)
    const extortion = /(?:사진|영상|동영상|몸캠|녹화|녹음|대화\s*내용|연락처)[^.\n]{0,16}(?:유출하|퍼뜨리|뿌리|뿌릴|공개하|보내겠|올리겠|돌리겠)|(?:유출|공개|유포)\s*(?:하겠|할\s*거|한다|할게|해\s*버린)|가족\s*(?:과|이랑|들?에게)\s*(?:지인|친구)?[^.\n]{0,10}(?:보내겠|뿌리겠|알리겠)/.test(text)
      && /보내라|입금해|송금해|안\s*보내면|보내지\s*않으면|비트코인|코인으로|안\s*주면|돈\s*(?:보내|내놔|입금)|만\s*원\s*(?:보내|입금|송금)/.test(text) && !/유출\s*(?:되었|됐|사고|사실|여부)/.test(text);
    if (extortion) add(6, '사진·영상을 퍼뜨리겠다고 협박하며 돈을 요구해요. 돈을 보내도 협박은 멈추지 않아요. 대화를 지우지 말고 경찰(112)에 신고하세요.', true);
    // 잘못 보낸 척 말을 걸어 친구 추가·투자로 끌어들이는 수법(로맨스·투자, 5차 심사3-4)
    const romance = /잘못\s*(?:보냈|보내|온|연락|걸)|번호를?\s*잘못|실수로\s*(?:보냈|연락)|wrong\s+number|sorry,?\s+wrong/i.test(text) && /친구\s*(?:추가|맺|하자|해\s*주)|투자|코인|수익|add\s+me|invest|crypto/i.test(text);
    if (romance && shortMsg) add(4, '잘못 보낸 척 말을 걸어 친구 추가나 투자로 이끌어요. 로맨스·투자 사기의 첫 단계예요. 답장하지 마세요.', true);
    // 전기·가스·수도를 끊겠다며 개인 휴대폰으로 연락·납부하게 하는 수법
    const cutoffScare = /단전|단수|(?:전기|가스|수도)\s*(?:공급)?\s*(?:이|을|가)?\s*(?:중단|중지|정지|끊)|공급\s*(?:이\s*)?(?:중단|중지|정지)/.test(text);
    const mobileAny = phones.find(p => p.mobile);
    if (cutoffScare && mobileAny && shortMsg) add(4, `전기·가스·수도를 끊겠다며 개인 휴대폰 번호(${mobileAny.number})로 연락·납부하게 해요. 한국전력·가스회사는 개인 휴대폰으로 요금을 받지 않아요.`, true);
    const urgent = text.match(/즉시|당일|오늘\s*(?:중|까지)|긴급|급해|24시간\s*(?:내|이내)|정지\s*예정|법적\s*조치|강제\s*집행|출국\s*금지|계좌\s*동결|within\s*\d+\s*hours?|immediately|suspended|trong hôm nay|\d+\s*小时内|立即|马上/gi);
    if (urgent) add(Math.min(2, urgent.length), `서두르게 만드는 말(${[...new Set(urgent)].slice(0, 3).join(', ')})이 있어요.`);
    // '80만원만 보내줄 수 있어?'처럼 반말로 돈을 부탁하는 말(가족·지인 사칭). '입금 부탁드려요' 같은 공지 말투는 빼요.
    const casualAsk = /(?:\d\s*(?:만\s*)?원(?:만|이라도|씩)?|돈(?:\s*좀)?|이\s*계좌로?)\s*(?:좀\s*)?(?:보내|송금해|입금해|이체해|부쳐)\s*(?:줘|주라|줄\s*수|줄래|주면|줄\s*래|달라)/.test(credAsk);
    // '계좌로 입금되었습니다'(받은 돈 알림)는 보내라는 말이 아니에요(6차 심사4-4: 고용24 구직급여 입금 안내 오탐)
    const transfer = /(?:안전\s*계좌|계좌로\s*(?:이체|송금|입금)(?!\s*(?:되|됐|됩|될|예정|완료|처리|해\s*드|하여\s*드|해드))|송금\s*(?:해|부탁)|돈\s*(?:좀\s*)?보내)/.test(credAsk) || casualAsk;
    const gift = /(?:상품권|문상|기프트\s*카드|구글\s*(?:기프트|카드|플레이\s*카드)|대리\s*구매|편의점\s*카드)/.test(text);
    if (gift) add(3, '상품권을 사서 보내라고 해요. 상품권 번호를 보내는 건 돈을 보내는 것과 같아요.', true);
    if (gift && /코드|사진|번호/.test(text) && /보내|찍어|알려/.test(text)) add(2, '상품권 코드나 사진을 보내 달라고 해요. 상품권 사기에서 흔히 쓰는 수법이에요.', true);
    // 학교·분양사무소처럼 '~계좌로 입금해 주시기 바랍니다' 같은 공지 말투는 점수를 올리지 않아요(심사3-2·4-3). 대신 '사기 신호 없음'이라고도 하지 않아요(signals.money).
    // 9차(일반인 3차 B2): 어린이집·학교·관리사무소가 '아래 계좌로 입금해 주세요'라고 쓰는 공지(링크·개인 휴대폰 없음)는 사기 신호로 세지 않아요(회비 문자에 빨간 경고가 뜨던 문제)
    else if (transfer && !casualAsk && !/안전\s*계좌/.test(text) && ORG_NOTICE_SENDER.test(text) && !badUrls.length && !phones.some(p => p.mobile) && (/(?:입금|납부|송금|이체)\s*(?:해|하여)\s*(?:주세요|주십시오|주시기)|(?:입금|납부)\s*(?:부탁|바랍)/.test(text) || text.split(/\n/).filter(l => l.trim()).length >= 5)) { /* 공지 말투: 점수 없음(signals.money 는 그대로) */ }
    else if (transfer && (casualAsk || /안전\s*계좌/.test(text) || !/주시기\s*바랍니다|바랍니다|부탁드립니다|부탁드려요|하시고|하신\s*(?:뒤|후)/.test(text))) add(3, '돈을 계좌로 보내라고 해요.');
    if (/핀\s*번호|PIN\s*번호|상품권\s*번호|카드\s*뒷면/.test(text)) add(2, '상품권 핀번호나 카드 뒷면 사진을 달라고 해요.', true);
    // '인증번호 [736201]를 입력해 주세요'는 인증번호를 알려 주는 문자예요(달라는 게 아니에요)
    // 9차(gen): '비밀번호를 변경하세요'는 조언이지 달라는 말이 아니에요(개인정보 유출 통지 오탐)
    if (/(?:비밀번호|인증\s*번호|OTP|보안\s*카드|신분증\s*(?:사진|촬영))/.test(credAsk.replace(/인증\s*번호\s*[\[(【]?\s*\d{4,8}[^.\n]*/g, '').replace(/비밀\s*번호(?:를|을)?\s*(?:변경|바꾸|바꿔|재설정)[^.\n]*/g, '')) && shortMsg) add(3, '비밀번호·인증번호·신분증 사진을 달라고 해요. 기관과 가족 누구도 문자로 이렇게 묻지 않아요.', true);
    const familyLure = /(?:엄마|아빠|어머니|아버지|아들|딸|이모|삼촌)/.test(text) && /(?:폰|휴대폰|핸드폰)\s*(?:이\s*)?(?:고장|깨|액정|수리|분실|잃어)|번호\s*(?:가\s*)?(?:바뀌|바꿨|새로)|(?:폰|휴대폰|핸드폰)\s*(?:을|를)?\s*(?:바꿨|바꿈|바뀌었|바꾸게|새로\s*(?:샀|바꿨))|임시\s*(?:폰|번호|휴대폰)|새\s*번호|액정\s*(?:이\s*)?(?:깨|나가|고장)|(?:폰|휴대폰|핸드폰)이\s*(?:안\s*(?:돼|되)|꺼져|먹통)/.test(text);
    if (familyLure) {
      add(4, '가족인 척하며 휴대폰이 고장 났다고 해요. 가족인 척하는 사기에서 가장 흔한 수법이에요.', true);
      if (!gift && !transfer && /계좌|송금|이체|돈|입금|결제|앱|링크|인증|\d\s*만\s*원/.test(text)) add(2, '가족이라면서 돈이나 계좌, 인증을 부탁해요.', true);
      else if (transfer && !gift) add(2, '가족이라면서 돈을 보내 달라고 해요.', true);
      // 7차(6차 심사3-5): '폰 바꿨어 카톡 추가해줘'(돈 요구 전 단계)도 메신저로 옮기게 하면 높음
      if (/카톡|카카오톡|친구\s*추가|메신저|텔레그램|라인/.test(text)) add(2, '가족이라면서 새 번호의 카톡·메신저로 옮겨 오게 해요. 그다음에 돈이나 인증을 부탁하는 수법이에요.', true);
      // 8차(일반인 B3): '대신 결제해 줘 + 링크 눌러 본인인증'
      if (/대신\s*(?:결제|구매|사\s*줘|인증)/.test(text) && (urls.length || /링크|본인\s*인증/.test(text))) add(2, '가족이라면서 링크를 눌러 대신 결제·본인인증을 하게 해요. 누르면 내 휴대폰과 돈이 넘어갈 수 있어요.', true);
    }
    // 7차(6차 심사3-5): 거래처 결제 계좌가 바뀌었다며 새 계좌로 보내라는 문자·메일(BEC, 기업 메일 사기)
    const bec = /(?:결제|입금|송금|거래|대금|수취|받는)\s*계좌[^.\n]{0,12}(?:변경|바뀌|바꾸|교체)|계좌\s*(?:가|를|이)?\s*(?:변경|바뀌었|바꿨)|(?:신규|새|변경된|바뀐)\s*계좌/.test(credAsk)
      && /대금|거래처|결제|송금|입금|invoice|인보이스|물품|납품|세금\s*계산서/.test(text)
      && /(?:신규|새|변경된|바뀐)\s*계좌|기존\s*계좌[^.\n]{0,16}(?:불가|사용\s*(?:안|못|불가|중지)|막혀|정지|해지)/.test(text)
      && !/관리\s*사무소|관리비|학교|어린이집|유치원|국민건강보험|국민연금|구청|시청|군청|세무서|공단/.test(text);
    if (bec) add(/기존\s*계좌[^.\n]{0,16}(?:불가|사용\s*(?:안|못|불가|중지)|막혀|정지|해지)|급|즉시|오늘/.test(text) ? 5 : 4, '결제 계좌가 바뀌었다며 새 계좌로 돈을 보내라고 해요. 거래처를 사칭한 계좌 변경 사기(BEC)에서 흔한 수법이에요. 알던 번호로 거래처에 직접 전화해 확인하세요.', true);
    // 가족이라는 말이 없어도, 반말로 급하게 돈을 부탁하며 전화를 피하면 지인 사칭이에요(통화하면 들키니까요)
    const noCall = /전화(?:는|가)?\s*(?:안\s*돼|못\s*해|어려워|안\s*되|못\s*받)|통화(?:는|가)?\s*(?:안|못|어려)|문자로만|톡으로만/.test(text);
    const acquaintance = !familyLure && casualAsk && shortMsg && (noCall || /해외|카드(?:가)?\s*(?:정지|막혀|안\s*돼)|급하게|급해|내일\s*(?:바로\s*)?갚/.test(text));
    if (acquaintance) add(noCall ? 3 : 2, noCall ? '급하게 돈을 부탁하면서 전화는 안 된다고 해요. 아는 사람인 척하는 사기에서 흔한 수법이에요.' : '급하게 돈을 보내 달라고 해요. 아는 사람인 척하는 사기일 수 있어요.', true);
    // 대출·알바·투자·당첨을 내세우며 돈을 먼저 내라는 수법(선입금 사기)
    // 학자금 상환 안내(한국장학재단)·대출 이자 납입 안내처럼 '이미 받은 대출을 갚으라는' 글은 대출 권유가 아니에요(심사4-4)
    const loanOffer = /대환|저금리|햇살론|사잇돌|새희망\s*홀씨|정부\s*지원\s*(?:자금|대출)|특례\s*(?:대출|보증|자금)|신용\s*등급\s*(?:상향|올려)|한도\s*(?:조회|상향)|무직자|신용\s*무관|당일\s*(?:대출|승인|입금)|승인\s*(?:가능|완료)|대출\s*(?:가능|상담|신청|대상)/.test(text);
    const loanRepay = /상환|원리금|이자\s*납입|학자금|연체\s*이자|납입\s*안내/.test(text);
    // 9차(gen): 도서관 '도서 대출'은 돈 빌리기가 아니에요
    const bookLoan = /도서관|도서|책/.test(text) && /반납|대출\s*(?:정지|기간|중|하신|한)/.test(text);
    const loan = loanOffer || (/대출/.test(text) && !loanRepay && !bookLoan);
    // 9차(gen): 배심원·증인에게 주는 '일당과 여비'는 알바 권유가 아니에요
    const job = /재택\s*(?:알바|부업|근무)|고수익\s*(?:알바|부업)|부업|알바|하루\s*\d+\s*만\s*원/.test(text) || (/일당/.test(text) && !/여비|배심원|증인|법원|출석/.test(text));
    const invest = /리딩\s*방|투자\s*(?:방|리딩|정보|수익|알려|가르쳐|도와|노하우|방법|종목)|코인\s*(?:투자|수익|정보)|가상\s*자산\s*투자|수익\s*(?:보장|률\s*\d)|원금\s*보장|코인\s*(?:투자|리딩)|주식\s*(?:리딩|정보방|추천)|공모주/.test(text);
    // 로또·경품·상금 당첨(청약·분양·임대주택 당첨은 빼요: 진짜 계약금 안내가 있어요)
    const lotto = /로또|당첨\s*(?:번호|보장|확률)|1등\s*당첨|경품|(?<![보현배])상금|(?:이벤트|추첨)[^.\n]{0,10}당첨|당첨\s*(?:되셨|되었|금)/.test(text) && !/청약|분양|행복주택|임대주택|입주자\s*모집|공공임대/.test(text);
    const prepay = /선\s*입금|먼저\s*(?:입금|송금|보내)|입금\s*(?:후|하시면|해\s*주시면)\s*(?:진행|승인|지급|입장)|수수료[^.\n]{0,12}(?:입금|송금|먼저|선납|납부)|보증금[^.\n]{0,8}(?:입금|먼저)|선납|공탁금|가입비|입장료|등록비|보증\s*보험료|(?:작업비|전산비|공증비|설정비|인지대|보증료|수수료|신용\s*작업)[^.\n]{0,12}(?:입금|송금|필요|선납|먼저)|(?:승인|대출|지급)\s*전[^.\n]{0,16}입금|제세\s*공과금|(?:세금|수수료|공과금)[^.\n]{0,10}(?:먼저|미리|선)\s*(?:입금|납부|송금)|수령[^.\n]{0,10}(?:위해|하려면|하시려면)[^.\n]{0,24}(?:입금|송금|납부)/.test(credAsk);
    const messenger = /카톡\s*(?:ID|아이디)|카카오톡\s*(?:ID|아이디)|텔레그램|텔레\s*그램|라인\s*(?:ID|아이디)|오픈\s*(?:채팅|톡)|위챗|(?:^|[\s(])@[A-Za-z0-9_]{3,}/i.test(text) || urls.some(u => /^(?:t\.me|telegram\.me|open\.kakao\.com|pf\.kakao\.com)$/.test(u.host) || /(?:^|\.)t\.me$/.test(u.host));
    if ((loan || job || invest || lotto) && prepay) add(5, loan
      ? '대출을 해 준다며 수수료나 보증금을 먼저 내라고 해요. 금융회사는 대출 전에 돈을 먼저 받지 않아요.'
      : '돈을 벌게 해 준다며 돈을 먼저 내라고 해요. 알바·투자·당첨 사기에서 가장 흔한 수법이에요.', true);
    else if (invest || lotto || (job && shortMsg && (messenger || badUrls.length))) add(3, '큰돈을 벌게 해 준다는 말이 있어요. 투자·알바·당첨 사기에서 자주 쓰는 말이에요.', true);
    else if (loan && shortMsg) add(2, '문자로 대출을 권해요. 대출 권유 문자는 사기가 많아요.');
    if (messenger && shortMsg) add(2, '카톡·텔레그램 같은 메신저로 따로 연락하라고 해요. 공공기관과 금융회사는 이렇게 하지 않아요.', true);
    // 대출을 권하면서 카톡·텔레그램으로 상담하게 하면 사기로 봐요(심사4-6: 대환대출+카톡 ID)
    // 대출을 권하면서 개인 휴대폰·카톡으로 상담하게 하면 사기로 봐요(5차 심사3-4: 은행 대출 승인 + 010 + 카톡 상담)
    const loanChat = loan && shortMsg && !prepay && !messenger && (phones.some(p => p.mobile) || /카톡|카카오톡|텔레그램|라인\s*(?:으로|상담)/.test(text));
    if (loanChat) add(3, '대출을 권하면서 개인 휴대폰이나 카톡으로 상담하게 해요. 진짜 은행은 대출 상담을 개인 휴대폰·메신저로 하지 않아요.', true);
    if (loan && messenger && shortMsg && !prepay) add(2, '대출을 권하면서 메신저로만 상담하게 해요. 진짜 금융회사는 개인 메신저로 대출 상담을 하지 않아요.', true);
    // 법원·경찰 이름 + 공식 주소(go.kr)가 아닌 링크, '체포영장·미출석 시' 같은 겁주는 말
    const courtish = /대법원|법원|전자\s*소송|경찰청|경찰서|사이버\s*수사대/.test(text);
    const threat = text.match(/체포\s*영장|구속\s*영장|지명\s*수배|미\s*출석\s*시|출석하지\s*않(?:으면|을\s*경우)|강제\s*구인|형사\s*처벌/g);
    if (courtish && badUrls.length) add(4, `법원·경찰 이름을 쓰면서 공식 주소(go.kr)가 아닌 링크(${badUrls[0].host})를 보냈어요. 법원·경찰은 이런 주소를 쓰지 않아요.`, true);
    if ((courtish || /검찰|지검/.test(text)) && threat && shortMsg) add(2, `'${[...new Set(threat)][0]}' 같은 겁주는 말로 서두르게 해요. 진짜 법원 서류는 우편이나 전자소송으로 와요.`, true);
    // 택배 주소 불명·배송 보류 + 공식이 아닌 링크
    if (/주소\s*(?:불명|오류|불일치|확인|수정|재확인)|배송\s*(?:보류|불가|실패|지연)|반송|보관\s*기간/.test(text) && /택배|배송|우체국|대한통운|한진|롯데/.test(text) && badUrls.length && shortMsg) add(2, '택배 주소에 문제가 있다며 링크를 누르게 해요. 택배 사칭 문자에서 가장 흔한 수법이에요.', true);
    // 10차(일반화): '정기검사·종합검사·재검사·검사 기간'의 '검사'는 검사(檢事)가 아니에요(자동차 정기검사 안내를 검찰 사칭으로 본 오류)
    const prosecutor = PROSECUTOR_RE.test(text);
    const proSignal = text.match(/대포\s*통장|출석\s*요구서|체포\s*영장|구속\s*영장|명의\s*(?:도용|가\s*도용)|계좌\s*동결|비밀\s*유지|수사\s*협조|사건\s*(?:에\s*)?연루|자산\s*보호|안전\s*계좌|약식\s*기소/g);
    // 진짜 출석요구서(경찰서 대표번호, 날짜·장소)는 사기로 보지 않아요. 돈·계좌·앱·링크·개인 휴대폰이 함께 있을 때만이에요.
    const proScamWords = (proSignal || []).filter(w => !/출석\s*요구서|약식\s*기소/.test(w));
    if (prosecutor && (proScamWords.length || badUrls.length || mobileAny || transfer || /(?:안전\s*계좌|자산\s*보호|계좌\s*(?:로|를|확인|조회)|이체|송금|앱\s*(?:을|를)?\s*설치|https?:)/.test(text))) {
      add(4, '검찰·법원·금감원을 사칭하는 수법과 같아요. 검찰·경찰·금감원은 전화나 문자로 돈을 옮기라고 하지 않아요.', true);
      if (proSignal && proSignal.length >= 2) add(1, `사칭에 자주 쓰는 말(${[...new Set(proSignal)].slice(0, 3).join(', ')})이 있어요.`);
      if (badUrls.length) add(2, '기관 이름과 가짜 링크가 함께 있어요.', true);
    }
    // 결제·승인 알림 + '본인이 아니면 이 번호로 연락' = 전화 유도 사기
    const payAlert = /결제|승인|출금|이용\s*(?:금액|내역)|구매|주문|발송\s*(?:완료|예정)/.test(text);
    const notMe = /본인\s*(?:이\s*)?(?:아니|아닌|아닐)|아니시면|아닐\s*(?:경우|시)|본인\s*거래가\s*아니|명의\s*도용|취소\s*(?:하려면|를\s*원하|요청|문의|하시려면)|도용\s*(?:의심|신고)/.test(text);
    // 카드사·은행 이름으로 시작하고 대표번호(1588-0000 꼴)만 있으면 진짜 알림일 수도 있어 '중간'으로 낮춰요
    const brandSender = /^\s*(?:\[(?:Web발신|국외발신|국제발신)\]\s*)?\[[^\]]*(?:카드|은행|뱅크|BC|KB|신한|삼성|현대|롯데|하나|우리|농협|NH)[^\]]*\]/.test(text);
    const repOnly = phones.length && phones.every(p => /^1[5-9]\d{2}-\d{4}$/.test(p.number));
    if (payAlert && notMe && brandSender && repOnly && !badUrls.length && shortMsg) add(3, '결제 알림에 \'본인이 아니면 이 번호로\'라는 말이 있어요. 이 말을 흉내 낸 전화 사기가 많아요.');
    else if (payAlert && notMe && (phones.length || badUrls.length) && shortMsg) add(5, '하지 않은 결제를 알리며 문자 속 번호나 링크로 연락하게 해요. 가장 흔한 전화 사기 수법이에요.', true);
    else if (/(?:해외\s*결제|결제\s*완료|승인\s*완료|주문\s*완료)/.test(text) && phones.length && shortMsg && /(?:문의|취소)/.test(text)) add(2, '하지 않은 결제를 했다며 전화하게 만드는 수법과 같아요.');
    if (/(?:미납|연체|정지\s*예정|요금\s*체납)/.test(text) && badUrls.length && shortMsg) add(2, '돈이 밀렸다며 링크를 누르게 해요. 진짜 요금 안내는 공식 앱이나 고지서로 와요.', true);
    if (/(?:부고|청첩장|모바일\s*초대장)/.test(text) && badUrls.length) add(3, '부고·청첩장 링크는 사기 문자에서 가장 많이 쓰는 수법이에요.', true);
    const mobileContact = phones.find(p => p.mobile);
    // 7차(일반인 A4): '국민은행 123456-…' 같은 계좌 표기의 은행 이름, 집주인·세입자처럼 보낸 사람이 개인인 글은 '기관이라면서'로 세지 않아요
    const instText = text.replace(/(?:[가-힣A-Z]{1,6}은행|농협|신협|새마을금고|우체국|카카오뱅크|토스뱅크)\s*(?:계좌\s*)?[:：]?\s*\d[\d-]{6,}/g, ' ');
    const privateSender = /집주인|세입자|임대인|임차인|(?:^|\s)저는\s|원장|담임|학부모|어머님|아버님|선생님/.test(text) && !PUBLIC_WORDS.test(instText);
    const inst = privateSender ? '' : INST_WORDS.find(b => instText.includes(b));
    if (mobileContact && inst && shortMsg) {
      add(2, `기관이라면서 개인 휴대폰 번호(${mobileContact.number})로 연락하라고 해요.`, true);
      // 기관 이름 + 개인 휴대폰 + 돈 이야기(체납·영치·입금계좌)는 사칭으로 봐요
      if (/체납|미납|납부|입금|계좌|과태료|세금|요금|영치|압류|환급/.test(text) && /입금\s*계좌|계좌\s*(?:를|번호)?\s*(?:문의|안내|받|알려)|영치|압류|즉시|오늘\s*(?:중|까지)|(?:로|으로)\s*(?:입금|송금|이체)/.test(text)) add(3, '기관이라면서 개인 휴대폰으로 돈 이야기(체납·입금계좌 등)를 해요. 기관은 개인 휴대폰으로 돈을 받지 않아요.', true);
    }

    // 대출·투자·알바·당첨을 권하는 글이면 '사기 신호를 찾지 못했다'고 안심시키지 않아요
    const solicit = loan || job || invest || lotto;
    const solicitLow = () => solicit && level === 'low' && shortMsg;
    let level = score >= 5 ? 'high' : score >= 2 ? 'mid' : 'low';
    // 진짜 독촉장일 수도 있는 경우: 링크·개인 휴대폰 없이 '계좌 이체'와 독촉하는 말만 있을 때
    const docLike = text.length >= 400 || /사건번호|고지번호|전자납부번호|납세번호|관리번호|납부자번호|고객번호|예금주/.test(text)
      || /(?:독촉|고지서|과태료|세금|보험료|체납|미납|관리비|납부기한)/.test(text);
    const maybeReal = !strong && !badUrls.length && !mobileContact && docLike && (transfer || !!urgent) && score >= 2;
    if (maybeReal) level = 'mid';
    if (!strong && level === 'mid' && !badUrls.length && !shortMsg && !maybeReal) level = 'low';
    if (solicitLow()) { level = 'mid'; reasons.push('대출·투자·알바를 권하는 문자예요. 돈을 먼저 내라고 하면 사기예요.'); }
    // 누구인 척하는지(사칭 대상별로 할 일 문구를 달리해요)
    let impersonates = '';
    if (familyLure) impersonates = 'family';
    else if (extortion) impersonates = 'extortion';
    else if (romance) impersonates = 'romance';
    else if (acquaintance) impersonates = 'acquaintance';
    else if (/금융감독원|금감원/.test(text)) impersonates = 'fss';
    else if (PROSECUTOR_RE.test(text) && !/금융감독원|금감원|사이버수사대/.test(text.match(PROSECUTOR_RE)[0]) && (proSignal || badUrls.length || mobileContact || threat)) impersonates = 'prosecutor';
    // 경찰청·경찰서 이름만 쓴 사칭은 '법원'이 아니라 '경찰'로 안내해요(5차 심사4-7)
    else if (courtish && (badUrls.length || threat)) impersonates = /대법원|법원|전자\s*소송/.test(text) ? 'court' : 'police';
    else if (qrLure) impersonates = 'qr';
    else if (threatEn && (giftEn || /\bpay\b|\bbail\b/i.test(text))) impersonates = /\bpolice\b/i.test(text) && !/\bcourt\b|summon/i.test(text) ? 'police' : 'court';
    else if (lotto && (prepay || badUrls.length || messenger)) impersonates = 'prize';
    else if ((loan || job || invest || lotto) && (prepay || invest || lotto || messenger)) impersonates = loan ? (prepay ? 'loan' : 'loan_messenger') : 'money_offer';
    else if (payAlert && notMe) impersonates = 'payment';
    else if (gift || giftEn) impersonates = 'gift';
    else if (/택배|배송|우체국|대한통운|한진|롯데택배/.test(text) && badUrls.length) impersonates = 'delivery';
    else if (/은행|카드|KB|국민(?!건강|연금)|신한|우리|하나|농협|NH|뱅크/.test(text) && badUrls.length) impersonates = 'bank';
    else if ((/통관|관세|세관/.test(text) && badUrls.length) || foreignParcel) impersonates = /customs|hải quan|海关|관세|통관|세관/i.test(text) ? 'customs' : 'delivery';
    else if (cutoffScare && mobileAny) impersonates = 'utility';
    else if (/하이패스|통행료|도로공사/.test(text) && badUrls.length) impersonates = 'toll';
    else if (pubName && badUrls.length) impersonates = 'public';
    else if (bec) impersonates = 'bec';
    else if (injection || injection2) impersonates = 'injection';
    // '사기 신호는 찾지 못했어요'라고 말해도 되는지: 링크·돈 요구·메신저 유도가 하나라도 있으면 그렇게 말하지 않아요
    // 계좌로 돈을 보내라는 말(급식비·회비·계약금 입금 요청 등, 심사3-2·4-3)
    const accountAsk = /(?:납부|입금|송금|이체)\s*(?:해|하여|하시|부탁)/.test(credAsk) && /계좌|스쿨\s*뱅킹|\d{2,6}-\d{2,7}-\d{2,7}/.test(credAsk);
    const signals = { link: badUrls.length > 0, money: transfer || gift || prepay || accountAsk || bec || /입금\s*계좌|입금\s*(?:부탁|바랍|해\s*주)|송금\s*(?:부탁|바랍|해\s*주)/.test(credAsk), messenger: !!messenger, injection: !!(injection || injection2) };
    return { score, level, reasons, maybeReal, strong, prosecutor: (prosecutor && !!(proSignal || badUrls.length)) || impersonates === 'court', impersonates, solicit, injection: !!(injection || injection2), signals };
  }
  // 사칭 대상별로 한 문장씩(누구인 척하는지에 맞는 말)
  const IMPERSONATION_FACT = {
    prosecutor: '검찰·경찰은 전화나 문자로 돈을 옮기라고 하지 않아요.',
    court: '법원은 문자 링크로 출석을 요구하거나 체포한다고 하지 않아요.',
    fss: '금융감독원은 개인에게 돈을 옮기라거나 계좌를 알려 달라고 하지 않아요.',
    loan: '금융회사는 대출해 주기 전에 수수료나 보증금을 먼저 받지 않아요.',
    money_offer: '돈을 먼저 내라는 알바·투자·당첨은 사기예요.',
    payment: '결제가 이상하면 문자 속 번호 말고, 카드사·쇼핑몰 앱이나 카드 뒷면의 번호로 확인하세요.',
    gift: '상품권 번호나 코드를 보내는 건 돈을 보내는 것과 같아요.',
    delivery: '택배는 택배사 앱이나 공식 누리집에서 운송장 번호로 확인하세요.',
    bank: '은행·카드사 일은 그 회사 앱이나 대표번호로 직접 확인하세요.',
    family: '가족의 원래 번호로 직접 전화해서 확인하세요.',
    customs: '관세청은 문자 링크로 관세를 내라고 하지 않아요. 통관은 관세청 유니패스 누리집이나 택배사 앱에서 확인하세요.',
    utility: '한국전력·가스회사는 개인 휴대폰으로 요금을 받지 않아요. 고지서에 적힌 대표번호로 확인하세요.',
    public: '공공기관은 go.kr·or.kr 같은 공식 주소만 써요. 문자 링크 말고 그 기관 대표번호나 공식 앱으로 확인하세요.',
    injection: '문서 안에 AI를 속이려는 말이 숨어 있어요. 진짜 기관은 이런 글을 보내지 않아요.',
    prize: '당첨금을 받으려면 세금·수수료를 먼저 내라는 말은 사기예요. 진짜 당첨금은 먼저 돈을 받지 않아요.',
    toll: '한국도로공사는 문자 링크로 통행료를 받지 않아요. 고속도로 콜센터(1588-2504)나 공식 누리집에서 확인하세요.',
    acquaintance: '아는 사람이 돈을 부탁해도, 원래 알던 번호로 직접 전화해서 목소리로 확인하세요.',
    loan_messenger: '진짜 금융회사는 카톡·텔레그램으로 대출 상담을 하지 않아요.',
    police: '경찰은 문자 링크로 범칙금·과태료를 받지 않아요. 경찰청 교통민원24(efine.go.kr)나 경찰 민원콜센터(182)에서 확인하세요.',
    qr: '기관·은행은 문자 속 QR코드로 계좌를 등록하게 하거나 돈을 받지 않아요. QR코드를 찍지 마세요.',
    extortion: '협박에 돈을 보내도 협박은 멈추지 않아요. 대화와 계좌를 지우지 말고 경찰(112)에 신고하세요.',
    bec: '거래처가 계좌를 바꿨다는 말은 문자·메일 말고, 원래 알던 거래처 번호로 전화해 직접 확인하세요. 새 계좌로 보내기 전에 꼭 확인하세요.',
    romance: '잘못 보낸 척 말을 거는 문자는 로맨스·투자 사기의 첫 단계예요. 답장하거나 친구 추가를 하지 마세요.'
  };
  // 사기 신호가 없을 때도 문서 종류에 맞는 확인 방법을 한 줄로 알려 줘요(심사5-9)
  const LOW_ADVICE = {
    checkup: '사기 신호는 찾지 못했어요. 안내문이 맞는지 국민건강보험공단(1577-1000)에 확인할 수 있어요.',
    'fine:reply': '사기 신호는 찾지 못했어요. 궁금하면 보낸 기관 대표번호로 확인하세요.',
    'tax:receive': '사기 신호는 찾지 못했어요. 돌려받는 돈은 홈택스·위택스처럼 주소가 go.kr로 끝나는 곳이나 세무서·구청 창구에서만 신청하세요.',
    tax: '사기 신호는 찾지 못했어요. 낼 때는 홈택스·위택스처럼 주소가 go.kr로 끝나는 곳이나 은행 앱을 쓰세요.',
    fine: '사기 신호는 찾지 못했어요. 낼 때는 고지서의 가상계좌나 주소가 go.kr로 끝나는 곳(위택스·교통민원24)을 쓰세요.',
    health_ins: '사기 신호는 찾지 못했어요. 궁금하면 국민건강보험공단(1577-1000)에 직접 확인하세요.',
    pension: '사기 신호는 찾지 못했어요. 궁금하면 국민연금공단(1355)에 직접 확인하세요.',
    'utility:cutoff': '사기 신호는 찾지 못했어요. 끊는다는 말이 진짜인지 고지서에 적힌 회사 대표번호로 확인하세요.',
    utility: '사기 신호는 찾지 못했어요. 내기 전에 계좌가 평소 내던 곳과 같은지 확인하세요.',
    lease: '사기 신호는 찾지 못했어요. 보낸 사람이 계약서에 적힌 집주인이 맞는지, 계약서를 다시 확인하세요.',
    court: '사기 신호는 찾지 못했어요. 진짜 법원 서류인지는 대법원 누리집(scourt.go.kr)에서 사건번호로 확인할 수 있어요.',
    'general:police_summons': '사기 신호는 찾지 못했어요. 그래도 경찰서 대표번호로 담당 수사관이 맞는지 확인하세요. 돈이나 앱 설치를 요구하면 사기예요.',
    'general:certified_mail': '사기 신호는 찾지 못했어요. 바로 돈을 보내지 말고, 요구하는 내용이 맞는지 먼저 확인하세요.',
    'medical:bill': '사기 신호는 찾지 못했어요. 낼 때는 병원 이름과 금액이 진료받은 것과 맞는지 확인하세요.',
    medical: '사기 신호는 찾지 못했어요. 궁금하면 병원이나 약국에 직접 물어보세요.',
    school: '사기 신호는 찾지 못했어요. 돈을 내라는 말이 있으면 학교·어린이집에 직접 확인하세요.',
    'admin:receive': '사기 신호는 찾지 못했어요. 지원금은 정부24나 주민센터에서만 신청하세요. 문자 링크에 계좌번호를 넣지 마세요.',
    admin: '사기 신호는 찾지 못했어요. 궁금하면 정부민원안내콜센터(110)나 주민센터에 확인하세요.',
    pay: '사기 신호는 찾지 못했어요. 그래도 돈을 보내기 전에는 보낸 곳 대표번호로 한 번 더 확인하세요.',
    receive: '사기 신호는 찾지 못했어요. 돌려받는 돈은 공식 누리집이나 기관 창구에서만 신청하세요.',
    general: '사기 신호는 찾지 못했어요. 궁금하면 보낸 곳 대표번호로 확인하세요.'
  };
  function scamAdvice(scam, typeKey, direction, subtype) {
    if (scam.level === 'high') {
      const base = '링크를 누르거나, 문자 속 번호로 전화하거나, 돈을 보내지 마세요. 이미 돈을 보냈다면 바로 경찰(112)과 금융회사에 지급정지를 요청하세요.';
      const fact = IMPERSONATION_FACT[scam.impersonates] || (scam.prosecutor ? IMPERSONATION_FACT.prosecutor : '');
      return fact ? fact + ' ' + base : base;
    }
    if (scam.maybeReal) {
      const nums = { fine: '110', tax: '110이나 126', health_ins: '1577-1000', pension: '1355' }[typeKey] || '110';
      return `진짜 독촉장일 수도 있어요. 문서 속 계좌로 바로 보내지 말고, 기관 대표번호(${nums})로 확인한 뒤 내세요.`;
    }
    if (scam.level === 'mid') return scam.solicit
      ? '대출·투자·알바를 권하는 문자예요. 돈을 먼저 내라고 하면 사기예요. 링크와 메신저로 연락하지 마세요.'
      : '링크는 누르지 마세요. 보낸 곳 대표번호로 직접 전화해 확인하세요.';
    if (scam.solicit) return '대출·투자·알바를 권하는 글이에요. 돈을 먼저 내라고 하면 사기예요.';
    const sig = scam.signals || {};
    // 링크·돈 요구·메신저가 있으면 '사기 신호를 찾지 못했다'고 하지 않아요(심사3-9)
    if (sig.link) return '뚜렷한 사기 신호는 없지만, 공식 주소가 아닌 링크가 있어요. 누르기 전에 보낸 곳 대표번호로 확인하세요.';
    if (sig.messenger) return '뚜렷한 사기 신호는 없지만, 메신저로 따로 연락하라고 해요. 보낸 곳 대표번호로 먼저 확인하세요.';
    // 계좌로 돈을 보내라는 글에는 '사기 신호는 찾지 못했어요'라고 하지 않아요(공공기관 고지서는 종류별 문구를 그대로 써요)
    if (typeKey === 'general' && subtype === 'deposit_contract') return '뚜렷한 사기 신호는 없지만, 큰돈을 계좌로 내라는 글이에요. 입금 계좌가 모집 공고에 적힌 계좌와 같은지, 공고에 적힌 대표번호로 먼저 확인하세요.';
    if (sig.money && !['tax', 'fine', 'health_ins', 'pension', 'court', 'utility', 'medical'].includes(typeKey)) {
      if (typeKey === 'school') return '뚜렷한 사기 신호는 없지만, 계좌로 돈을 내라는 글이에요. 내기 전에 계좌 주인(예금주)이 학교·어린이집이 맞는지, 학교에 원래 알던 번호로 확인하세요.';
      if (typeKey === 'lease') return '뚜렷한 사기 신호는 없지만, 계좌로 돈을 보내라는 글이에요. 계좌 주인(예금주)이 계약서의 집주인과 같은지 먼저 확인하세요.';
      return '뚜렷한 사기 신호는 없지만, 계좌로 돈을 보내 달라는 글이에요. 보내기 전에 보낸 사람에게 원래 알던 번호로 전화해 확인하세요.';
    }
    return LOW_ADVICE[typeKey + ':' + subtype] || LOW_ADVICE[typeKey + ':' + direction] || LOW_ADVICE[typeKey] || (direction === 'pay' ? LOW_ADVICE.pay : direction === 'receive' ? LOW_ADVICE.receive : LOW_ADVICE.general);
  }

  /* ---------- 문서 종류 판단 ---------- */
  /* 10차(일반화): 종류를 정할 때 보지 않는 줄·문장
   * - 연락처 줄(문의 ○○공단 1355), 참고 줄, '심사는 ○○공단에서 하며' 같은 다른 기관 이야기: 기관 이름이 종류를 정하지 않게
   * - '제출 서류: 신분증, 임대차계약서 사본, …' 같은 서류 목록: 서류 이름이 종류를 정하지 않게(내라는 문서예요)
   * - '미이행 시 과태료 최대 30만원'처럼 안 하면 생기는 벌칙 문장: 벌칙 말이 종류를 정하지 않게 */
  const PENALTY_SENT = /(?:과태료|벌금|가산금|이행\s*강제금|과징금|범칙금)/;
  const COND_SENT = /(?:미[가-힣]{1,3}|불참|위반|초과|경과|불응|거부)\s*(?:시|하면|할\s*경우)|않(?:으면|을\s*경우|는\s*경우|은\s*경우)|아니하면|안\s*하면|넘기면|지나면|최대\s*\d|\d\s*(?:만\s*)?원\s*(?:이하|이내|미만)|부과될\s*수/;
  function typeTextOf(text) {
    const lines = String(text).split('\n');
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      let l = lines[i];
      if (i > 0 && /^\s*(?:[※*▶■●○\-·]\s*)?(?:문의|연락처|문의처|상담|담당\s*(?:자|부서)?|전화|☎|tel|참고|비고)\s*[:：]?/i.test(l)) continue;
      if (i > 0 && /(?:문의|연락처|상담)\s*[:：]?\s*[^\n]{0,40}(?:\d{2,4}-\d{3,4}-\d{4}|1\d{3}-\d{4}|\b1\d{2,3}\b)\s*$/.test(l) && l.length < 60 && !/\d\s*원|\d\s*월\s*\d|\d{4}\s*[.\-/]/.test(l)) continue;
      l = l.replace(/((?:제출|구비|필요|첨부|지참|준비)\s*서류|준비물|지참물?|첨부)\s*[:：][^\n]*/g, '$1');
      const sents = l.split(/(?<=(?:니다|세요|어요|아요|에요|예요|[가-힣]요)[.!])\s*/);
      l = sents.filter(x => !(PENALTY_SENT.test(x) && COND_SENT.test(x) && !/사전\s*통지|부과\s*(?:합니다|하였|했|되었|됐|예정)|부과\s*고지|납부\s*(?:고지|금액|기한)|통고\s*처분/.test(x))
        && !/(?:심사|조사|확인|결정|판정)\s*(?:은|는)\s*[가-힣]{2,14}(?:공단|청|센터|기관|위원회)에서/.test(x)).join(' ');
      out.push(l);
    }
    return out.join('\n');
  }
  // 종류마다 꼭 있어야 하는 근거 말(기관 이름만으로는 그 틀을 쓰지 않아요)
  const TYPE_GATE = {
    pension: /보험료|납부\s*예외|추납|반납금|노령\s*연금|반환\s*일시금|유족\s*연금|장애\s*연금|연금\s*(?:을|를)?\s*(?:받|수령|청구|지급)|연금\s*수령/,
    lease: /임대인|임차인|집주인|세입자|임대차\s*계약(?!서\s*사본)|월세|차임|묵시적|갱신\s*요구|명도|퇴거|전세\s*(?:금|계약|기간|사기)/,
    fine: /과태료|범칙금/
  };
  function detectType(text0, scam, urls) {
    // '국세 체납처분의 예에 따라 징수' 같은 말은 세금 고지서라는 뜻이 아니에요(고용보험 환수 통지 등)
    const text = typeTextOf(text0).replace(/(?:국세|지방세)\s*(?:징수법|체납\s*처분)의?\s*예에?\s*(?:따라|의하여|의해)/g, ' ');
    const scores = {};
    for (const [k, t] of Object.entries(TYPES)) {
      scores[k] = 0;
      for (const kw of t.core) if (text.includes(kw)) scores[k] += 3;
      for (const kw of t.keys) if (text.includes(kw)) scores[k] += kw.length >= 4 ? 2 : 1;
      for (const kw of t.inst || []) if (text.includes(kw)) scores[k] += 1; // 기관 이름은 1점만(내용어가 종류를 정해요)
    }
    // 인증번호 문자·배송 예정 문자·병원 예약 문자는 낱말이 적어도 알아볼 수 있게
    if (/인증\s*번호\s*[\[(【]?\s*\d{4,8}/.test(text)) scores.notice += 3;
    if (/배송|배달|택배/.test(text) && /운송장|송장|배송\s*기사|배송\s*(?:예정|출발|될)|배달\s*예정/.test(text)) scores.notice += 3;
    // [○○카드]·[○○은행]으로 시작하는 승인·취소·출금 알림
    if (/^\s*(?:\[Web발신\]\s*)?\[[^\]]*(?:카드|은행|뱅크|페이)\]/.test(text) && /승인|취소|출금|입금|결제|이용/.test(text) && /\d\s*원/.test(text) && text.length < 200) scores.notice += 3;
    if (/예약/.test(text) && /진료|내원|병원|의원|치과|한의원|내시경|검사|수술/.test(text)) scores.medical += 4;
    // 7차(일반인 B2): 예방접종 문자는 '안내문'이 아니라 병원 안내예요
    if (VACCINE_RE.test(text)) scores.medical += 6;
    // 7차(일반인 B2): 어린이집·유치원 원비·회비 문자
    if (/어린이집|유치원/.test(text) && /원비|회비|특별\s*활동비|특활비|현장\s*학습비|간식비|보육료|교재비/.test(text)) scores.school += 4;
    // 월세·보증금을 올리겠다는 글은 집 계약 안내예요(임대인이라는 말이 없어도)
    if (findIncrease(text)) scores.lease += 4;
    // 9차(일반인 3차 A4): '1월부터 월세 60만원으로 올리겠습니다'(지금 월세 없이 올린다는 짧은 문자)도 집 계약 안내예요
    else if (RAISE_TO_RE.test(text)) scores.lease += 4;
    // 국민연금은 건강보험과 따로 봐요
    if (/국민연금|연금보험료/.test(text) && !/건강보험료|국민건강보험/.test(text)) scores.health_ins = Math.min(scores.health_ins, 1);
    // 과태료 사전통지 안의 '주민등록법' 같은 말이 행정 안내로 끌고 가지 않게
    if (/과태료|범칙금/.test(text) && /부과|사전통지|납부|통고/.test(text)) scores.fine += 2;
    for (const [k, re] of Object.entries(TYPE_GATE)) if (!re.test(text) && !(k === 'lease' && findIncrease(text0))) scores[k] = Math.min(scores[k], 2);
    const badUrl = urls.some(u => !u.official && !u.brandOk);
    let best = 'general', bestScore = 2;
    for (const [k, s] of Object.entries(scores)) if (k !== 'smishing' && s > bestScore) { best = k; bestScore = s; }
    // 체납·독촉·압류처럼 돈을 내라는 말이 있으면 '입금' 같은 낱말이 있어도 알림 문자로 보지 않아요
    // 입금계좌·입금 기한·'~까지 입금'도 '낼 돈'이에요(심사3-2: 관리비 입금 안내를 알림 문자로 본 오류)
    const payCue = PAY_ASK.test(text);
    if (best === 'notice' && payCue && scam.level === 'low') {
      let alt = '', altScore = 2;
      for (const [k, s] of Object.entries(scores)) if (k !== 'smishing' && k !== 'notice' && s > altScore) { alt = k; altScore = s; }
      if (alt) { best = alt; bestScore = altScore; } else { best = 'general'; bestScore = 3; }
    }
    // 10차(일반화): 제목 줄(○○ 안내)이 있고 여러 줄로 된 안내문은 '입금·잔액' 낱말이 있어도 통장·카드 알림 문자가 아니에요(대출 이자·적금 만기 안내)
    const lines0 = text0.split('\n').filter(x => x.trim());
    // 신청서·동의서를 내라는 부탁이 있는 글도 통장 알림이 아니에요(졸업앨범 신청 + 스쿨뱅킹 출금)
    const structured = ((lines0.length >= 4 && /안내|통지|고지|알림/.test(lines0[0])) || REPLY_ASK.test(text0)) && !/배송|배달|택배|운송장|승인|인증\s*번호|결제\s*(?:완료|취소)|가맹점/.test(text0);
    if (best === 'notice' && structured) {
      let alt = '', altScore = 2;
      for (const [k, s] of Object.entries(scores)) if (k !== 'smishing' && k !== 'notice' && s > altScore) { alt = k; altScore = s; }
      best = alt || 'general'; bestScore = alt ? altScore : 3;
    }
    if (scam.level === 'high') best = 'smishing';
    else if (scam.level === 'mid' && !scam.maybeReal && text.length < 400 && (badUrl || bestScore < 4)) best = 'smishing';
    else if (best !== 'notice' && scores.notice >= 3 && text.length < 200 && bestScore < 5 && scam.level === 'low' && !payCue && !structured) best = 'notice';
    if (best === 'notice' && scam.level !== 'low') best = 'smishing';
    return { key: best, scores };
  }

  const RAISE_TO_RE = /(월세|차임|보증금|전세금|관리비)(?:를|을)?\s*((?:\d[\d,]*\s*(?:억|천만|백만|만|천)?\s*)+)\s*원\s*(?:으로|로)\s*(?:인상|증액|올리|올려|올립|올릴|조정)/;
  // 9차(일반인 3차 A3): 체류기간 연장·외국인등록 안내(법무부·출입국). '범칙금' 낱말 하나로 과태료 통지로 보던 문제
  const STAY_RE = /체류\s*기간|체류\s*자격|체류\s*허가|외국인\s*등록증?|출입국[·\s]*외국인|하이\s*코리아|hikorea/i;
  /* ---------- 문서 종류 다시 보기(낱말 점수로는 헷갈리는 문서) ---------- */
  // '~하지 않으면 과태료' 같은 조건문은 아직 매겨진 과태료가 아니에요
  const CONDITIONAL_FINE = /(?:미수검|미갱신|미신고|미이행|미등록|미검사|미제출|미설치|미참석|미보고|하지\s*않(?:으면|을\s*경우|는\s*경우)|않으면|안\s*하면|불응\s*시|넘기면|지나면|경과\s*시|경과하면)\s*(?:시\s*)?[^.\n]{0,30}과태료/;
  const IMPOSED_FINE = /사전\s*통지|부과\s*(?:예정|합니다|하였|했|할\s*예정)|납부\s*(?:고지|금액|기한)|독촉|체납|미납|가상\s*계좌|위반\s*(?:일시|일자|장소|내용)|의견\s*(?:제출|진술)|통고\s*처분|범칙금/;
  const INSPECTION_RE = /정기\s*검사|종합\s*검사|자동차\s*검사/;
  const LICENSE_RE = /적성\s*검사|면허\s*(?:증\s*)?갱신/;
  const MILITARY_RE = /(?:예비군|민방위)[^.\n]{0,20}(?:소집|훈련|교육)|(?:소집|훈련)\s*통지서/;
  const SUMMONS_RE = /출석\s*요구서|출석하여\s*주시기|출석하시기|출석\s*요구/;
  function reclassify(key, text0) {
    if (key === 'smishing') return key;
    // 7차(일반인 A5): '부정수급 시 반환' 같은 조건 경고 문장은 환수 결정이 아니에요. 그 문장을 빼고 판단해요.
    const text = stripCondRecovery(text0);
    // 6차(5차 심사4-2): 고용센터의 구직급여 지급·실업인정 안내는 '통장 알림'이 아니에요
    if (JOBSEEKER_RE(text)) return 'general';
    // 7차(5차 심사4-1): 반환명령·추가징수 사전통지(의견 제출)
    if (RECOVERY_NOTICE_RE(text)) return 'general';
    // 7차(6차 심사4-6): 학자금·대출 자동이체 예정 안내는 통장 알림이 아니라 상환 안내예요
    if (/학자금|장학재단|대출/.test(text) && /상환|자동\s*이체\s*예정/.test(text) && !/환급|승인\s*(?:가능|완료)|대환|저금리/.test(text) && /\d\s*원/.test(text)) return 'general';
    // 8차(일반인 A2): 카드 매출 정산 안내는 알림 문자로 보고 세부 종류(정산)로 나눠요
    if (SETTLEMENT_RE.test(text) && !/체납|미납|독촉/.test(text)) return 'notice';
    if (key === 'notice') return key;
    // 8차(일반인 B2·B5): 영유아 건강검진, 공익직불금·보육료 바우처 신청
    if (/영유아\s*(?:건강\s*)?검진/.test(text) && !/과태료|체납/.test(text)) return 'checkup';
    if (BENEFIT_RE.test(text) && /신청|갱신/.test(text) && !/체납|미납|환수|부정\s*수급/.test(text) && ['general', 'admin', 'school', 'tax'].includes(key)) return 'admin';
    // 7차(일반인 B5): 농지 처분의무 통지
    if (FARMLAND_RE.test(text)) return 'admin';
    // 7차(일반인 B5): 공사 때문에 물·전기가 잠시 끊기는 안내(요금 체납과 달라요)
    if (OUTAGE_WORK_RE(text)) return 'utility';
    if (VACCINE_RE.test(text) && !/과태료|체납|미납/.test(text)) return 'medical';
    // 6차(5차 심사4-5): 상하수도 요금 체납·급수정지 예고는 공공요금이에요
    if (/상하수도|상수도|하수도|수도\s*요금|급수\s*(?:가|이)?\s*(?:정지|중지|제한)/.test(text) && /요금|체납|미납|정지/.test(text) && key !== 'court') return 'utility';
    // 6차(5차 심사3-2): 방과후·수강료를 학교 계좌로 내라는 글은 학교 납부 안내예요
    if (/방과\s*후|수강료|스쿨\s*뱅킹|학교\s*계좌|현장\s*체험\s*학습비|수련회비|졸업\s*앨범/.test(text) && /\d\s*원/.test(text) && /학교|학부모|학년|학기/.test(text)) return 'school';
    // 6차(5차 심사4-6): 고용노동청 진정 사건 출석 요구
    if (SUMMONS_RE.test(text) && /노동청|고용노동|근로\s*감독|진정\s*사건|임금\s*체불/.test(text)) return 'general';
    if (MILITARY_RE.test(text)) return 'admin';
    if (SUMMONS_RE.test(text) && /경찰서|경찰청|검찰청|지방검찰|지검|수사과|형사과|수사팀|피의자|참고인/.test(text) && !/법원/.test(text.slice(0, 30))) return 'general';
    if (/개인\s*회생|회생\s*법원|변제\s*계획|\d{4}\s?개회\s?\d/.test(text) || /경매|매각\s*기일|배당\s*요구|\d{4}\s?타(?:경|채)\s?\d|추심\s*명령|전부\s*명령|채권\s*압류/.test(text) && /법원|사건/.test(text)) return 'court';
    if (/상속\s*(?:포기|재산|인\s*조회|개시)|한정\s*승인|안심\s*상속/.test(text)) return 'court';
    if (/행정\s*심판/.test(text)) return 'admin';
    if (STAY_RE.test(text) && /연장|만료|갱신|변경|재입국|신고/.test(text) && !/과태료\s*(?:부과|사전\s*통지|납부)/.test(text)) return 'admin';
    if (/내용\s*증명/.test(text) && key !== 'court') return 'general';
    if ((INSPECTION_RE.test(text) || LICENSE_RE.test(text)) && !IMPOSED_FINE.test(text)) return 'admin';
    if (/실효|해지\s*환급금|부활/.test(text) && /보험/.test(text) && !/건강보험|국민연금|장기요양|고용보험|산재보험/.test(text)) return 'general';
    return key;
  }

  /* ---------- 방향(돈 내기/받기/답하기/알림/경고) ---------- */
  const REPLY_ASK = /(?:제출|신청|신고|회신|참석|출석|방문|응시|수검|접수|등록|작성)\s*(?:을|를)?\s*(?:하여\s*)?(?:하십시오|하세요|해\s*주(?:세요|십시오|시기)|하여\s*주(?:십시오|시기)|하시기\s*바랍|바랍니다|부탁)|(?:참석|출석)\s*(?:하여\s*)?(?:바랍니다|해\s*주)|(?:제출|구비)\s*서류\s*[:：]|동의서/;
  function payWithAmount(text, amounts) {
    if (amounts.some(a => ['내야 할 돈', '합계 금액', '미리 내면 깎인 금액'].includes(a.label))) return true;
    return text.split(/\n|(?<=다)\.\s*/).some(x => /\d\s*원/.test(x) && /납부\s*(?:하|해|바랍|기한)|납입|입금\s*(?:해|하여|하시|바랍|부탁)|(?<![가-힣])내\s*(?:주|세요|셔야|시기)|결제\s*(?:하|해)|송금|(?:계좌|통장)로\s*(?:보내|이체)/.test(x) && !(PENALTY_SENT.test(x) && COND_SENT.test(x)));
  }
  function detectDirection(key, text, amounts, subtype, stage) {
    if (key === 'smishing') return 'warn';
    if (key === 'notice') return subtype === 'settlement' ? 'receive' : 'info';
    if (key === 'lease' && subtype === 'deposit_return') return 'receive';
    if (key === 'general' && subtype === 'rejob_report') return 'reply';
    if (key === 'admin' && subtype === 'benefit_apply') return /갱신/.test(text) ? 'reply' : 'receive';
    if (key === 'medical') return subtype === 'bill' ? 'pay' : subtype === 'vaccination' ? 'reply' : 'info';
    if (key === 'fine' && (subtype === 'objection' || stage === 'conditional')) return 'reply';
    if (key === 'lease' && ['deposit', 'refusal', 'tenant_request', 'termination'].includes(subtype)) return 'reply';
    if (key === 'court' || (key === 'admin' && ['car_inspection', 'license_renewal', 'appeal', 'fact_check'].includes(subtype))) return 'reply';
    if (key === 'general' && (subtype === 'certified_mail' || subtype === 'police_summons' || subtype === 'fraud_summons' || subtype === 'labor_summons')) return 'reply';
    // 10차(일반화): '구직급여' 낱말만으로 '받기'가 아니에요. 돈이 들어온다는 글(금액 + 입금·지급)만 받기, 실업인정일에 나오라는 글은 답하기(출석)예요
    if (key === 'general' && subtype === 'jobseeker_pay') return amounts.length && /입금|지급\s*(?:됩|될|예정|합니다|하였|했)/.test(text) ? 'receive' : 'reply';
    if (key === 'tax' && subtype === 'annual_prepay') return 'reply';
    if (key === 'tax' && subtype === 'plate_seized') return PLATE_RELEASED_RE.test(text) ? 'reply' : 'pay';
    if (key === 'fine' && subtype === 'plate_seized') return 'pay';
    if (key === 'general' && subtype === 'recovery_notice') return 'reply';
    if (key === 'medical' && subtype === 'vaccination') return 'reply';
    if (key === 'admin' && subtype === 'farmland') return 'reply';
    if (key === 'utility' && subtype === 'outage_work') return 'info';
    if (key === 'school' && subtype === 'daycare_fee') return 'pay';
    if (key === 'general' && ['social_ins_arrears', 'toll'].includes(subtype)) return 'pay';
    if (key === 'medical' && subtype === 'appointment') return 'info';
    if (key === 'tax' && subtype === 'guide') return /신청하|지급|환급|장려금|받으실|받으시려면|돌려\s*받/.test(text) ? 'receive' : 'info';
    if (key === 'lease' && subtype === 'contract') return 'info';
    if (key === 'general' && subtype === 'insurance_lapse') return 'pay';
    if (key === 'general' && ['recovery', 'loan_repay', 'deposit_contract', 'club_fee'].includes(subtype)) return 'pay';
    if (key === 'general' && subtype === 'insurance_renewal') return amounts.length ? 'pay' : 'info';
    if (key === 'general' && subtype === 'safety_visit') return 'info';
    // 급식비·교재비처럼 학교가 돈을 내라는 글(회신이 없을 때)은 '돈 내기'예요(심사3-2)
    // 10차(일반화): 동의서 제출과 함께 돈을 계좌로 보내라는 글도 '돈 내기'예요('계좌로 보내 주세요'도 내는 말이에요. 할 일 목록에는 동의서도 함께 나와요)
    if (key === 'school' && !/회신/.test(text) && /\d\s*원/.test(text) && PAY_ASK.test(text)) return 'pay';
    let pay = 0, recv = 0;
    if (amounts.some(a => ['내야 할 돈', '과태료', '범칙금', '보험료', '미리 내면 깎인 금액'].includes(a.label))) pay += 2;
    if (/납부(?:하|해|기한|할|하실|바랍)|내세요|내 주세요|추가\s*납부|청구\s*금액|체납|미납|독촉|입금하/.test(text)) pay += 1;
    if (/입금\s*계좌|입금\s*(?:기한|바랍|부탁|요청)|까지\s*입금|송금\s*(?:부탁|바랍)/.test(text)) pay += 2;
    if (amounts.some(a => ['돌려받을 돈', '받을 수 있는 돈'].includes(a.label))) recv += 2;
    if (/캐시백|차감\s*지급/.test(text)) recv += 3;
    if (/환수|반환\s*명령|부정\s*수급|상환액|상환금/.test(text) && !/반환\s*일시금/.test(text)) pay += 2;
    if (/반환\s*일시금|일시금[^.\n]{0,6}지급|지급\s*(?:청구|대상)|받으시려면|받으려면|장려금|기초\s*연금|환급금|환급\s*받|환급해|돌려\s*받|돌려\s*드|지원합니다|지원해\s*드|지원금|지급(?:합니다|됩니다|해\s*드|\s*예정)|받으실\s*수|입금해\s*드|수당|바우처/.test(text)) recv += 2;
    if (/(?:환급|돌려\s*받)[^.\n]{0,14}(?:없습니다|없어요|없음|아닙니다|대상이\s*아)/.test(text)) recv -= 3;
    if (/추가\s*(?:로\s*)?(?:납부|내)/.test(text)) pay += 2;
    if (recv > 0 && recv >= pay) return 'receive';
    // 10차(일반화): '제출하십시오·신청하세요·참석 바랍니다' 같은 부탁이 있고, 금액이 붙은 내는 말이 없으면 '답하기'예요
    // (조건문 과태료·관리비에 함께 부과되는 값처럼 지금 내라는 돈이 아닌 금액은 세지 않아요)
    // 자동이체·카드 납부 신청은 곁가지 부탁이고, 납기·청구 말이 있는 고지서는 그대로 '내기'예요
    const replyText = text.replace(/[^.\n]*(?:자동\s*(?:이체|납부)|카드\s*납부|전자\s*고지|모바일\s*고지)[^.\n]*/g, ' ');
    const billCue = ['tax', 'health_ins', 'pension', 'utility'].includes(key) && /\d{1,2}\s*월\s*분|\d{1,2}\s*월\s*(?:전기|가스|수도|통신)?\s*요금|납기|납부\s*기한|청구\s*금액|고지\s*금액|당월|부과액|체납|미납|독촉/.test(text);
    if (REPLY_ASK.test(replyText) && !billCue && !payWithAmount(text, amounts) && !['lease', 'court', 'medical', 'notice'].includes(key) && !(key === 'fine' && stage !== 'conditional')) return 'reply';
    if (['fine', 'tax', 'health_ins', 'pension', 'utility'].includes(key)) return 'pay';
    if (key === 'lease' && subtype === 'arrears') return 'pay';
    if (key === 'general') return pay >= 2 ? 'pay' : 'info';
    return TYPES[key].direction;
  }

  /* ---------- 세부 종류 ---------- */
  /* ---------- 7차(일반인 평가단 1차·6차 심사4) 새 세부 종류를 가리는 말 ---------- */
  const VACCINE_RE = /예방\s*접종|접종\s*(?:시기|기한|대상|안내|일정)|(?:일본뇌염|홍역|MMR|DTaP|폴리오|수두|B형\s*간염|A형\s*간염|인플루엔자|독감|폐렴구균|HPV|자궁경부암)[^.\n]{0,10}(?:\d\s*차|접종)/;
  const FARMLAND_RE = /농지[^.\n]{0,40}(?:처분\s*의무|처분\s*명령|처분하여야|처분\s*통지)|처분\s*의무\s*통지/;
  const PLATE_SEIZED_RE = /영치\s*(?:하였|했|되었|됐|되어\s*있|돼\s*있|중)|영치된|영치\s*해제|번호판(?:을|이)?\s*(?:반환|돌려)/;
  const PLATE_RELEASED_RE = /영치\s*해제\s*안내|(?:모두|전액|다)\s*(?:납부|내)|납부\s*(?:하셔서|하여\s*(?!주)|완료|확인)|완납|반환\s*받으실\s*수|돌려\s*받으실\s*수/;
  // '거짓이나 부정한 방법으로 받으면 반환해야 하며' 같은 조건 경고 문장을 지워요(환수 결정이 아니에요)
  function stripCondRecovery(text) {
    return String(text).split(/(?<=[.!?。])\s+|\n+/).filter(s => !(/(?:부정\s*수급|거짓|부정한\s*방법)/.test(s) && /(?:경우|시(?=\s|에|,)|하면|하였을|했을|받으면|때)/.test(s) && /반환|환수|징수|처벌|제한/.test(s) && !/\d[\d,]*\s*원|사전\s*통지|결정|명령서|의견/.test(s))).join('\n');
  }
  function JOBSEEKER_RE(text) {
    const t = stripCondRecovery(text);
    if (/환수\s*(?:결정|금액|통지|고지)|반환\s*명령|반환금|추가\s*징수금|부정\s*수급\s*(?:사실|조사|확인|여부|의심|혐의)|사전\s*통지/.test(t)) return false;
    return (/구직\s*급여|실업\s*급여/.test(t) && /실업\s*인정|고용\s*센터|입금|지급/.test(t)) || (/실업\s*인정/.test(t) && /고용\s*센터|고용\s*24|고용노동부|워크넷|구직|재취업/.test(t));
  }
  function RECOVERY_NOTICE_RE(text) {
    return /반환\s*명령|환수|추가\s*징수|부정\s*수급|부당\s*(?:이득|수급)/.test(text) && /사전\s*통지|의견\s*(?:서|을|이|제출|진술)|부과할?\s*예정|처분할?\s*예정/.test(text) && !/출석|사실\s*확인\s*(?:을\s*)?위해/.test(text);
  }
  function OUTAGE_WORK_RE(text) {
    return /단수|급수\s*(?:가|이)?\s*(?:중단|중지|정지)|수돗물[^.\n]{0,10}(?:중단|끊)|(?:수도|물|수둘|전기|가스)\s*(?:공급|궁급)(?:이|을)?\s*(?:중단|중지|정지)|정전|단전/.test(text)
      && /공사|작업|교체|점검|보수|정비|곰사|복구|이설|설치|누수|청소/.test(text)
      && !/체납|미납|연체|요금[^.\n]{0,10}(?:밀|내지|안\s*내)|납부/.test(text);
  }
  /* 8차(일반인 평가단 2차) 새 세부 종류를 가리는 말 */
  function DEPOSIT_RETURN_RE(text) {
    return /보증금/.test(text) && /퇴실|퇴거|이사\s*(?:날|일|예정)|집을\s*비우/.test(text) && /반환|돌려\s*(?:드|받|줍|준)/.test(text)
      && !/임차권\s*등기|전세\s*사기|대항력|우선\s*변제|반환\s*(?:청구|소송)|지급\s*명령|돌려\s*받지\s*못|못\s*받/.test(text);
  }
  function REJOB_RE(text) {
    return /재취업\s*활동|구직\s*활동/.test(text) && /보고|내역|입력|미입력|미제출|등록/.test(text) && !/실업\s*인정\s*일/.test(text);
  }
  const BENEFIT_RE = /바우처|직불금|직접\s*지불금|보육료\s*지원|아동\s*수당|부모\s*급여|아이\s*행복\s*카드/;
  const SETTLEMENT_RE = /가맹점[^.\n]{0,20}(?:정산|매출|대금)|매출\s*대금|카드\s*매출[^.\n]{0,10}(?:정산|입금)/;
  function detectSubtype(key, text) {
    if (key === 'court') {
      if (/상속\s*(?:포기|재산|인\s*조회|개시)|한정\s*승인|안심\s*상속/.test(text)) return 'inheritance';
      if (/재산\s*(?:관계\s*)?명시|\d{4}\s?카명\s?\d/.test(text)) return 'asset_disclosure';
      if (/개인\s*회생|회생\s*법원|변제\s*계획|\d{4}\s?개회\s?\d/.test(text)) return 'rehabilitation';
      if (/경매|매각\s*기일|배당\s*요구|\d{4}\s?타경\s?\d/.test(text) && !/소장\s*부본|답변서/.test(text)) return 'auction';
      if (/추심\s*명령|전부\s*명령|채권\s*압류|\d{4}\s?타채\s?\d/.test(text)) return 'seizure';
      if (/가압류|가처분|\d{4}\s?카(?:단|합|기)\s?\d/.test(text)) return 'provisional';
      // 소장 문구는 '소장·답변서·변론기일'이 있을 때만(사건번호 '가합'만으로는 소장이라고 하지 않아요)
      if (/소장|답변서|변론\s*기일/.test(text)) return 'complaint';
      if (/지급\s*명령|\d{4}\s?차(?:전)?\s?\d/.test(text)) return 'payment_order';
      // 9차(일반인 3차 B1): 소액사건 이행권고결정(받은 날부터 2주 안 이의신청, 안 하면 확정판결과 같은 효력)
      if (/이\s*행\s*권\s*고\s*결\s*정/.test(text)) return 'recommendation';
      return '';
    }
    if (key === 'fine') {
      // 7차(6차 심사4-2): 과태료 체납으로 번호판을 이미 떼어 간 통지
      if (PLATE_SEIZED_RE.test(text)) return 'plate_seized';
      const ticket = (text.match(/범칙금/g) || []).length, fine = (text.match(/과태료/g) || []).length;
      if (ticket && (!fine || /통고\s*처분|납부\s*통고서|즉결\s*심판/.test(text) && ticket >= fine)) return 'penalty_ticket';
      // 이의제기 방법을 알려 주는 안내(금액·납부 말이 없을 때)
      if (/이의\s*제기/.test(text) && (/이의\s*제기\s*(?:안내|방법|절차|기간)/.test(text) || !/납부|\d\s*원/.test(text))) return 'objection';
      return 'fine';
    }
    if (key === 'lease') {
      if (/(?:월세|차임)[^.\n]{0,16}(?:연체|밀|미납)/.test(text) && /해지/.test(text)) return 'arrears';
      // 8차(일반인 A4): 퇴실·보증금 반환 일정·원상복구비 공제 안내(못 돌려받는 다툼과 달라요)
      if (DEPOSIT_RETURN_RE(text)) return 'deposit_return';
      if (/보증금[^.\n]{0,14}(?:돌려\s*받지|반환하지|반환\s*받지|못\s*받|미반환|반환\s*(?:청구|소송|지연))|임차권\s*등기|전세\s*사기|대항력|우선\s*변제/.test(text)) return 'deposit';
      if (/(?:^|\n|저는\s*)\s*(?:임차인|세입자)\s*[가-힣○OＯ*]{0,5}\s*(?:입니다|올림|드림)|(?:임차인|세입자)\s*[가-힣○OＯ*]{1,5}\s*(?:올림|드림)|갱신을?\s*요구합니다|갱신\s*요구서|갱신\s*요구권을?\s*(?:행사|씁니다|사용)/.test(text) && !/거절/.test(text)) return 'tenant_request';
      if (/(?:갱신|재계약|연장)[^.\n]{0,14}거절|거절합니다|거절함|실\s*거주|실제\s*거주|직접\s*(?:거주|살|입주)/.test(text)) return 'refusal';
      if (/임대차\s*계약서|제\s*1\s*조\s*[(（]?\s*목적물|특약\s*사항|계약금[^.\n]{0,20}잔금/.test(text) && !/통지|통보|알려\s*드/.test(text)) return 'contract';
      if (/해지/.test(text) && /(?:통보|통지|알려)/.test(text) && !/갱신을\s*원하|갱신\s*여부|갱신이\s*가능/.test(text)) return 'termination';
      return 'renewal';
    }
    if (key === 'utility') {
      if (OUTAGE_WORK_RE(text)) return 'outage_work';
      if (/관리비|관리사무소|일반관리비|장기수선충당금/.test(text)) return 'apartment';
      if (/단전|단수|급수\s*(?:가|이)?\s*(?:정지|중지|제한)|공급\s*(?:정지|중지|제한)|전기\s*(?:공급\s*)?(?:을\s*)?끊|가스\s*(?:공급\s*)?(?:을\s*)?(?:끊|중단)/.test(text)) return 'cutoff';
      if (/전기요금|한국전력/.test(text)) return 'electric';
      if (/가스요금|도시가스/.test(text)) return 'gas';
      if (/수도요금|상수도/.test(text)) return 'water';
      if (/통신요금|휴대폰\s*요금/.test(text)) return 'telecom';
      return '';
    }
    if (key === 'admin') {
      if (FARMLAND_RE.test(text)) return 'farmland';
      if (STAY_RE.test(text) && /연장|만료|갱신|변경|재입국|신고/.test(text)) return 'stay_extension';
      if (MILITARY_RE.test(text)) return 'military';
      if (/사실\s*조사/.test(text)) return 'fact_check';
      if (/행정\s*심판/.test(text)) return 'appeal';
      if (INSPECTION_RE.test(text)) return 'car_inspection';
      if (LICENSE_RE.test(text)) return 'license_renewal';
      if (/발급(?:이)?\s*완료|발급되었|방문\s*수령|수령\s*(?:하세요|하시기|가능)|찾아\s*가세요/.test(text)) return 'pickup';
      // 8차(일반인 B2·B5): 보육료 바우처 자격 갱신·공익직불금 신청(돌려받는 돈이 아니라 신청해야 받는 지원)
      if (BENEFIT_RE.test(text) && /신청|갱신/.test(text)) return 'benefit_apply';
      return '';
    }
    if (key === 'checkup') {
      // 검진 결과 통보(이상소견·재검·확진검사)는 '검진 받으세요'와 달라요(심사4-1)
      if (/검진\s*결과|이상\s*소견|재\s*검(?:사)?|확진\s*검사|2차\s*검진|소견이\s*있/.test(text)) return 'result';
      // 8차(일반인 B2): 영유아 건강검진(아이 월령별)은 어른 검진(금식·대변 통)과 달라요
      if (/영유아/.test(text)) return 'infant';
      return '';
    }
    if (key === 'tax') {
      // 자동차세 연납(1년 치 미리 내면 깎아 줌)은 고르는 신청이에요(5차 심사4-4)
      if (/연납/.test(text) && /신청/.test(text) && /공제|할인|감면|깎/.test(text) && !OVERDUE_RE.test(text)) return 'annual_prepay';
      // 이미 번호판을 떼어 간 통지(집행)는 예고와 달라요(5차 심사4-3)
      if (PLATE_SEIZED_RE.test(text)) return 'plate_seized';
      // 자동차 번호판 영치 예고(지방세법 제131조). 압류 집행 통지보다 먼저 봐요(심사4-7)
      if (/번호판|영치/.test(text)) return 'plate_seizure';
      // 이미 압류했다는 통지(집행)와 압류하겠다는 독촉(예고)은 달라요
      if (/압류\s*통지|압류\s*(?:하였|했|되었|됐|하였음|조서)|압류를\s*(?:하였|했)/.test(text) && !/압류\s*(?:예고|예정)|압류할\s*(?:예정|수)/.test(text)) return 'seizure';
      if (OVERDUE_RE.test(text) || /압류\s*(?:예고|예정|합니다)|압류\s*할\s*예정/.test(text)) return 'arrears';
      if (/신고/.test(text) && !/\d\s*원/.test(text)) return 'report';
      if (!/\d\s*(?:원|만\s*원)/.test(text) && !/납부|내세요|내야|고지\s*세액|세액/.test(text)) return 'guide';
      return '';
    }
    if (key === 'medical') {
      if (VACCINE_RE.test(text)) return 'vaccination';
      if (/예약/.test(text) && !/\d\s*원/.test(text)) return 'appointment';
      if (/진료비|본인\s*부담금|병원비|수납|청구서/.test(text) && /\d\s*원/.test(text)) return 'bill';
      return '';
    }
    if (key === 'school') {
      if (/어린이집|유치원/.test(text) && !/학교/.test(text) && /\d\s*원/.test(text) && /원비|회비|특별\s*활동비|특활비|현장\s*학습비|간식비|보육료|교재비|입금|납부/.test(text)) return 'daycare_fee';
      return '';
    }
    if (key === 'general') {
      if (SUMMONS_RE.test(text) && /경찰|검찰|지검|수사|피의자|참고인/.test(text)) return 'police_summons';
      text = stripCondRecovery(text);
      if (RECOVERY_NOTICE_RE(text)) return 'recovery_notice';
      // 6차(5차 심사4-1·4-2·4-5·4-6)
      if (/부정\s*수급/.test(text) && /출석|사실\s*확인|조사/.test(text) && !/반환\s*(?:금액|명령)|환수\s*(?:금액|결정)|납부\s*기한|\d\s*원/.test(text)) return 'fraud_summons';
      if (SUMMONS_RE.test(text) && /노동청|고용노동|근로\s*감독|진정\s*사건|임금\s*체불/.test(text)) return 'labor_summons';
      // 8차(일반인 A5): 재취업활동(구직활동) 내역 보고·입력 요구는 실업인정일 안내와 달라요
      if (REJOB_RE(text)) return 'rejob_report';
      if (JOBSEEKER_RE(text)) return 'jobseeker_pay';
      if (/산재\s*보험료|고용\s*보험료|산업재해보상보험료/.test(text) && /체납|미납|연체|독촉|납부/.test(text)) return 'social_ins_arrears';
      if (/내용\s*증명/.test(text)) return 'certified_mail';
      if (/실효|해지\s*환급금|부활/.test(text) && /보험/.test(text)) return 'insurance_lapse';
      if (/환수|반환\s*명령|부정\s*수급/.test(text)) return 'recovery';
      if (/상환|연체/.test(text) && /대출|학자금|장학재단/.test(text) && !/도서관|도서|반납/.test(text)) return 'loan_repay';
      if (/통행료|하이패스/.test(text) && /미납|체납|부가\s*통행료/.test(text)) return 'toll';
      if (/보험/.test(text) && /만기|갱신/.test(text) && !/건강보험|국민연금|임대차|집주인|세입자/.test(text)) return 'insurance_renewal';
      if (/계약금|분양|청약/.test(text) && /\d\s*원/.test(text)) return 'deposit_contract';
      if (/회비/.test(text) && /모임|동창|산악회|동호회|부녀회|송년|신년|정기|총회|친목|계모임/.test(text)) return 'club_fee';
      if (/안전\s*점검|정기\s*점검|검침/.test(text) && /방문/.test(text)) return 'safety_visit';
      return '';
    }
    if (key === 'notice') {
      // 8차(일반인 A2): 카드 가맹점 매출대금 정산(가게로 들어올 돈)
      if (SETTLEMENT_RE.test(text)) return 'settlement';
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
          // 같은 뜻 풀이(갱신·계약갱신 등)는 한 번만 보여 줘요
          if (!found.some(f => f.word === term || f.meaning === G.GLOSSARY[term])) found.push({ word: term, meaning: G.GLOSSARY[term], idx });
        }
        from = end;
      }
    }
    // 말투 낱말이나 너무 쉬운 낱말은 낱말풀이에서 빼요.
    // 중요한 낱말(돈·기한·권리가 걸린 말)을 앞에, 문장 풀이에서 이미 쉬운 말로 바꾼 흔한 말(귀하·경과·의거)은 뒤로 보내고 minor 로 표시해요(심사5-8).
    return found.filter(f => !['바랍니다', '기한', '제출', '납부', '방문'].includes(f.word))
      .map(f => { const rank = TERM_RANK(f.word); return Object.assign(f, { rank, important: rank === 0, minor: rank === 2 }); })
      .sort((a, b) => a.rank - b.rank || a.idx - b.idx);
  }
  const IMPORTANT_TERMS = /증액|압류|체납처분|가산금|가산세|연체|지급명령|이의|송달|확정|갱신요구권|묵시적|임차권등기|대항력|우선변제|상속포기|한정승인|감경|사전통지|의견|즉결심판|통고처분|범칙금|과태료|배당요구|매각기일|추심|전부명령|즉시항고|채권압류|실효|체납|독촉|환급|반환일시금|금식|단전|실거주|내용증명|소장|답변서|변론기일|가압류|가처분|확정일자|전입신고|개인회생|변제계획|피의자|출석요구|선입금|핀번호|인증번호|지급정지|대포통장|명의도용|직권말소|거주불명|징수유예|공매|분할납부|납부유예|본인부담금|급여제한/;
  const MINOR_TERMS = new Set(['귀하', '경과', '의거', '간주', '상기', '하기', '동법', '소정의', '익월', '당월', '전월', '당해', '필히', '요망', '득하다', '요함', '해당자', '대상자', '수령', '수령인', '내방', '내원', '회신', '구비서류', '첨부', '도래', '해태', '불가', '미필', '민원', '처방', '식후', '식전', '용법', '용량', '복용', '투약', '부본', '고지', '고지서', '부과', '납기', '납기일', '납기내', '납기후', '납부기한', '만료', '갱신', '위반', '적발', '방문', '정기분', '연납', '분할', '임대인', '임차인', '임대차', '보증금', '채권자', '채무자', '보험료', '처분']);
  function TERM_RANK(w) { return IMPORTANT_TERMS.test(w) ? 0 : MINOR_TERMS.has(w) ? 2 : 1; }

  /* ---------- 말투 쉽게 ---------- */
  const withJosa = (w, a, b) => josa(w, a, b);
  const INLINE = [
    [/(\d+)\s*분의\s*(\d+)(을|를|이|가|은|는)?/g, (m, a, b, j) => { const p = Math.round(+b / +a * 1000) / 10 + '%'; return p + (j ? ({ 을: '를', 를: '를', 이: '가', 가: '가', 은: '는', 는: '는' })[j] : ''); }],
    [/2주일/g, '2주'], [/(\d+\s*(?:일|주|개월))\s*이내에?/g, '$1 안에'],
    [/지참하여\s*주시기\s*바랍니다/g, '챙겨 오세요'], [/지참하시기\s*바랍니다/g, '챙겨 오세요'], [/지참하시고/g, '챙기고'], [/지참하여/g, '챙겨서'], [/지참하/g, '챙겨 오'],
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
[/(번호판(?:을|이)?)\s*영치합니다/g, '$1 떼어 가요(영치)'], [/영치합니다/g, '번호판을 떼어 가요(영치)'],
    [/회신해\s*주세요/g, '답장을 보내 주세요'], [/제출해\s*주세요/g, '내세요'], [/미신청\s*시/g, '신청하지 않으면'], [/미입력\s*시/g, '입력하지 않으면'], [/미제출\s*시/g, '내지 않으면'], [/출금됩니다/g, '빠져나가요'], [/출금\s*예정입니다/g, '빠져나갈 예정이에요'],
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
  // 심사위원 5의 2차 지적: 문장별 쉬운 말에 남던 한자어·법 용어를 풀어 써요(INLINE 뒤, 끝말 바꾸기 전에)
  const PLAIN_MORE = [
    // 8차(일반인 B4): '지방세법 및 같은 법 시행령에 따라' 같은 법 이름 여러 개를 통째로 빼요('지방세법과 번호판이 영치되고'가 되지 않게)
    [/[가-힣]+법(?:\s*시행령|\s*시행규칙)?(?:\s*제\s*\d+\s*조(?:의\s*\d+)?)?\s*(?:및|과|와|,|·|그리고)\s*(?:같은\s*법\s*|동법\s*)?[가-힣\s]{0,20}?(?:법|시행령|시행규칙)(?:\s*제\s*\d+\s*조(?:의\s*\d+)?)?\s*에\s*(?:따라|의거하여|의거|의하여)\s*/g, ''],
    [/[가-힣]+법(?:\s*제\s*\d+\s*조(?:의\s*\d+)?)?과\s+같은\s*법\s*[^\s]*에\s*따라\s*/g, ''],
    [/[가-힣]+법(?:\s*시행령)?\s*제\s*\d+\s*조(?:의\s*\d+)?(?:\s*제\s*\d+\s*항)?(?:을|를)\s*위반/g, '법을 위반'],
    [/[가-힣]+법(?:\s*시행령)?\s*제\s*\d+\s*조(?:의\s*\d+)?(?:\s*제\s*\d+\s*항)?에\s*(?:따라|의거하여|의거)\s*/g, ''],
    [/[가-힣]{2,}법에\s*따라\s*/g, ''],
    [/과태료\s*부과\s*사전\s*통지를\s*하(?:니|오니|니까)\s*,?\s*/g, '과태료를 매기기 전에 미리 알려 드려요. '],
    [/사전\s*통지/g, '미리 알림'],
    [/의견\s*제출이\s*없으면/g, '의견을 안 내면'], [/의견\s*제출/g, '의견 내기'],
    [/의견이\s*없는\s*것으로\s*보며/g, '할 말이 없는 것으로 보고'], [/의견이\s*없는\s*것으로\s*봐요/g, '할 말이 없는 것으로 봐요'],
    [/가산금(?:과|및)\s*중가산금이\s*붙어요/g, '돈이 더 붙어요'], [/가산금(?:과|및)\s*중가산금이\s*(?:부과|가산)(?:됩니다|돼요)/g, '돈이 더 붙어요'],
    [/납부\s*지연\s*가산세가\s*(?:더\s*)?붙고/g, '늦게 낸 만큼 돈이 더 붙고'], [/납부\s*지연\s*가산세가\s*더\s*붙어요/g, '늦게 낸 만큼 돈이 더 붙어요'],
    // 7차(일반인 A1·B4): 괄호 안에 같은 말이 겹치지 않게(재산 압류(재산 압류 등)), 체납·납부·단전·단수·가산세·제N기분도 쉬운 말로
    [/체납\s*처분\s*\(\s*재산\s*압류\s*(?:등)?\s*\)\s*(?:이|가)\s*진행될\s*수/g, '재산을 압류할 수'],
    [/체납\s*처분\s*\(\s*재산\s*압류\s*(?:등)?\s*\)\s*(?:을|를)\s*받을\s*수/g, '재산이 압류될 수'],
    [/체납\s*처분\s*\(\s*재산\s*압류\s*(?:등)?\s*\)/g, '재산 압류'],
    [/제\s*([12])\s*기분\s*자동차세/g, (m, n) => (n === '1' ? '6월' : '12월') + '에 내는 자동차세'],
    [/제\s*([12])\s*기분\s*재산세/g, (m, n) => (n === '1' ? '7월' : '9월') + '에 내는 재산세'],
    [/제\s*(\d)\s*기분?\s*/g, (m, n) => n + '번째 몫 '],
    [/(?:마감일|기한|납부\s*기한)까지\s*내지\s*아니하여\s*체납\s*중(?:입니다|이에요)/g, '마감일까지 내지 않아 밀려 있어요'],
    [/내지\s*아니하여|납부하지\s*아니하여/g, '내지 않아서'], [/아니하여/g, '않아서'],
    [/체납\s*중(?:입니다|이에요)/g, '밀려 있어요'], [/체납\s*중/g, '밀린 상태'],
    [/체납(?:된|한|하신|하고\s*있는)\s*/g, '밀린 '], [/체납\s*(보험료|세금|요금|과태료|자동차세|지방세|국세|금액)/g, '밀린 $1'],
    [/(?:요금\s*)?미납으로/g, '요금이 밀려서'], [/미납(?:된|한)\s*/g, '안 낸 '],
    [/(단전|단수)\s*(?:예정|조치)?\s*(?:이오니|이니)/g, (m, w) => (w === '단전' ? '전기' : '물') + '을 끊을 예정이니'],
    [/(단전|단수)\s*(?:예정|조치)?\s*입니다/g, (m, w) => (w === '단전' ? '전기를' : '물을') + ' 끊을 예정이에요(' + w + ')'],
    [/(단전|단수)\s*(?:조치)?\s*(?:됩니다|돼요|합니다|해요)/g, (m, w) => (w === '단전' ? '전기가 끊겨요' : '물이 안 나와요') + '(' + w + ')'],
    [/단수\s*시/g, '물이 끊길 때'], [/단전\s*시/g, '전기가 끊길 때'],
    [/(?<!지연\s*)가산세(?:이|가)\s*(?:더\s*)?(?:붙어요|붙습니다|부과돼요|부과됩니다)/g, '세금이 더 붙어요(가산세)'],
    [/(?<![(가-힣])(단전|단수|납부\s*지연\s*가산세|가산세)(이|가|은|는|을|를|와|과)?(?![가-힣])/g, (m, w, j) => {
      const plain = w === '단전' ? '전기 끊김' : w === '단수' ? '물 끊김' : /지연/.test(w) ? '늦게 내서 더 붙는 세금' : '더 붙는 세금';
      return plain + (j ? ({ 이: '이', 가: '이', 은: '은', 는: '은', 을: '을', 를: '을', 와: '과', 과: '과' })[j] : '');
    }],
    [/(?<!\()단전(?!\))/g, '전기 끊김'], [/(?<!\()단수(?!\))/g, '물 끊김'], [/납부\s*지연\s*가산세/g, '늦게 내서 더 붙는 세금'], [/(?<![(가-힣])가산세(?!\))/g, '더 붙는 세금'],
    [/납부해\s*주세요|납부해\s*주십시오/g, '내세요'], [/납부\s*(?:방법|장소|안내)/g, m => '내는 ' + m.replace(/납부\s*/, '')],
    [/(?:은행|가상계좌|위택스|홈택스)(?:에서|로)?\s*납부\s*가능/g, m => m.replace(/납부\s*가능/, '낼 수 있음')],
    [/납부(?:가|를)\s*/g, '내기를 '],
    [/체납\s*시|체납하면/g, '안 내고 밀리면'],
    [/체납\s*처분\s*\(\s*(?:차량|자동차)\s*압류\s*등\s*\)\s*이\s*진행될\s*수/g, '차 같은 재산을 압류할 수'],
    [/체납\s*처분\s*\(\s*([가-힣]+)\s*압류\s*등\s*\)\s*이\s*진행될\s*수/g, '$1 같은 재산을 압류할 수'],
    [/체납\s*처분\s*(?:이|가)\s*진행될\s*수/g, '재산을 압류할 수'],
    [/체납\s*처분/g, '재산 압류'],
    [/체납/g, '밀림(체납)'],
    [/계약\s*갱신을\s*원하(?:면|시면|실\s*경우)/g, '계약을 이어 가고 싶으면'],
    [/(\d+(?:\.\d+)?%)\s*증액\s*\(([^)]+)\)\s*하는/g, '$1($2) 올리는'], [/증액하는/g, '올리는'], [/증액하고자/g, '올리려고'], [/증액/g, '올리기'],
    [/(?:으로|로)\s*갱신이\s*가능하니\s*,?\s*/g, '으로 계약을 이어 갈 수 있어요. '], [/갱신이\s*가능하니\s*,?\s*/g, '계약을 이어 갈 수 있어요. '],
    [/조건으\s*으로/g, '조건으로'],
    [/회신이\s*없으면/g, '답이 없으면'], [/회신서를/g, '답장을'], [/회신서/g, '답장'], [/회신(?!하여|하시기|\s*바랍|해\s*주|하시)/g, '답장'],
    [/계약\s*만료로\s*(?:보고|봐서)/g, '계약이 끝난 것으로 보고'], [/계약\s*만료/g, '계약 끝'], [/만료됨을/g, '끝난다는 것을'], [/만료일/g, '끝나는 날'],
    [/신규\s*(세입자|임차인)(을|를)?/g, (m, w, j) => '새 세입자' + (j ? '를' : '')],
    [/모집할\s*예정/g, '구할 예정'],
    [/분변\s*잠혈\s*검사로\s*(?:하며|하고)\s*/g, '대변을 조금 가져가서 하는 검사예요. '],
    [/분변\s*잠혈\s*검사/g, '대변 검사'],
    [/채무자(?:는|가)\s*(?=채권자)/g, ''], [/채무자(?:는|가)\s*/g, ''], [/이\s*(?:명령|지급명령|소장(?:\s*부본)?|서류)을\s*받은\s*날/g, '서류를 받은 날'],
    [/(?:이\s*)?(?:지급명령|명령)은\s*확정\s*판결과\s*같은\s*효력이\s*(?:있어요|있습니다|생깁니다)/g, '재판에서 진 것처럼 상대가 내 재산을 강제로 가져갈 수 있게 돼요'],
    [/확정\s*판결과\s*같은\s*효력/g, '재판에서 진 것과 같은 힘'], [/받으시려면/g, '받으려면'], [/하시려면/g, '하려면'], [/신청\s*기한/g, '신청 마감일'],
    [/([가-힣)])\s*또는\s+/g, (m, c) => c + (c !== ')' && hasBatchim(c) ? '이나 ' : '나 ')], [/채권자(?:는|가)\s*/g, '돈을 받을 사람은 '],
    [/검진은\s*대변을/g, '검사는 대변을'],
    [/채무가\s*재산보다/g, '빚이 재산보다'], [/채무가/g, '빚이']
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
    [/\s하시기\s*바랍니다/g, ' 하세요'], [/두시기\s*바랍니다/g, '두세요'], [/받으시기\s*바랍니다/g, '받으세요'], [/주의하시기\s*바랍니다/g, '조심하세요'], [/하시고(?=\s)/g, '하고'],
    [/주시기\s*바랍니다/g, '주세요'], [/하여\s*주십시오/g, '하세요'], [/하십시오/g, '하세요'], [/주십시오/g, '주세요'], [/오십시오/g, '오세요'], [/가십시오/g, '가세요'],
    [/요청\s*드립니다/g, '부탁해요'], [/바랍니다/g, '부탁해요'], [/드립니다/g, '드려요'], [/합니다/g, '해요'], [/됩니다/g, '돼요'], [/있습니다/g, '있어요'], [/없습니다/g, '없어요'],
    [/않습니다/g, '않아요'], [/습니다/g, '어요'], [/([가-힣])입니다/g, (m, c) => c + (hasBatchim(c) ? '이에요' : '예요')], [/임\./g, '이에요.'], [/함\./g, '해요.'], [/요망/g, '부탁해요']
  ];
  function plainify(sentence) {
    let s = sentence.replace(/\s*\(\s*「[^)]*」[^)]*\)/g, '').replace(/「([^」]+)」/g, '$1');
    for (const [re, rep] of INLINE) s = s.replace(re, rep);
    for (const [re, rep] of PLAIN_MORE) s = s.replace(re, rep);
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
    // 같은 말이 괄호 안에 또 나오면 하나만 남겨요('재산 압류(재산 압류 등)' → '재산 압류')
    s = s.replace(/([가-힣][가-힣 ]{1,14})\(\s*\1\s*(?:등)?\s*\)/g, '$1').replace(/\(([^()]{1,20})\)\(\1\)/g, '($1)');
    s = s.replace(/(압류|끊김|체납\))을(?=\s)/g, '$1를').replace(/(밀림\(체납\))(이|을)(?=\s)/g, (m, w, j) => w + (j === '이' ? '이' : '을'));
    // 줄머리 기호·번호만 지워요(2026.12.31. 같은 날짜는 지키기)
    s = s.replace(/^\s*(?:[※*·•\-○◦▶►■□◎●]+|[①-⑳]|\(\d{1,2}\)|\d{1,2}[.)](?![\d.])|[가-하][.)](?=\s))\s*/, '');
    return fixJosaText(s.trim());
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
    + '전기료 전기세 전화비 정산금 장기수 이자율 이용료 임대료 임차권 주차비 주민세 재산세 지방세 소득세 차량세 한도액 신청서 공과금 가산금 연체금 보험금 지원금 수도세 수도료 관리비 보증금 고지분 이번건 지난건 '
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
    rep(/(?<!\d)(\d{6})\s*-\s*([1-8])\d{6}(?!\d)/g, () => '******-*******', '주민등록번호'); // 생년월일·성별 자리도 남기지 않아요(심사3-6)
    // 카드번호는 앞자리까지 모두 가려요(5차 심사3-6: 앞 4자리로 카드사가 드러나요)
    rep(/(?<!\d)(\d{4})[- ](\d{4})[- ](\d{4})[- ](\d{4})(?!\d)/g, () => '****-****-****-****', '카드번호');
    rep(/(?<!\d)(\d{4})[- ](\d{6})[- ](\d{5})(?!\d)/g, () => '****-******-*****', '카드번호');
    // 여권번호(M12345678, M123A4567)와 생년월일(라벨 뒤 1990.01.01, 900101, 1990년 1월 1일)
    rep(/(?<![A-Za-z0-9])([A-Za-z]{1,2})(\d{7,8}|\d{3}[A-Za-z]\d{4})(?![A-Za-z0-9])/g, (m, a, b) => a[0] + '*'.repeat(a.length - 1 + b.length), '여권번호');
    // 7차(6차 심사3-4): 미국식 사회보장번호(SSN 123-45-6789), 라벨 뒤 9자리 숫자 여권번호
    rep(/(?<![\d-])(\d{3})-(\d{2})-(\d{4})(?![\d-])/g, () => '***-**-****', '사회보장번호');
    rep(/((?:passport|여권)\s*(?:no\.?|number|번호)?\s*[:：#]?\s*)([A-Za-z]{0,2}\d{8,9})(?![A-Za-z0-9])/gi, (m, a, b) => a + b.replace(/[A-Za-z0-9]/g, '*'), '여권번호');
    // 생년월일: '생년 1985년 3월 4일', '생일은 85.03.04', 'DOB 03/04/1990'(달/날/해 순서) 도 가려요. DOB 를 이름으로 읽지 않게 이름보다 먼저 가려요.
    rep(/((?:생년월일|생년|생일|출생일|출생\s*년월일|태어난\s*날|date\s*of\s*birth|birth\s*date|birthday|born(?:\s+on)?|DOB|D\.O\.B\.?)\s*(?:은|는|이|:|：)?\s*)(\d{1,2}\s*[.\-/]\s*\d{1,2}\s*[.\-/]\s*(?:19|20)\d{2}|(?:19|20)?\d{2}\s*(?:[.\-/]|년)\s*\d{1,2}\s*(?:[.\-/]|월)\s*\d{1,2}\s*(?:일|\.)?|\d{6}(?!\d)|\d{8}(?!\d))/gi, (m, a, b) => a + b.replace(/\d/g, '*'), '생년월일');
    rep(/(?<![\d-])(01[016789])[- ]?(\d{3,4})[- ]?(\d{4})(?![\d-])/g, (m, a) => `${a}-****-****`, '휴대폰 번호');
    rep(/([A-Za-z0-9])[A-Za-z0-9._%+-]*@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g, (m, a, d) => `${a}***@${d}`, '이메일');
    // 계좌번호: 하이픈으로 이은 덩어리만 계좌로 봐요. 띄어쓴 덩어리는 뒤에 날짜(12월, 2026.12.20)가 오면 멈춰요.
    rep(/((?:입금\s*|가상\s*|환급\s*)?계좌(?:번호)?\s*[:：]?\s*(?:[가-힣]+\s*)?)(\d{2,6}(?:-\d{2,7}|\s\d{2,7}(?![\d.\/:,월년일시분]))+|\d{10,14}(?!\d))/g, (m, a, b) => a + b.replace(/\d/g, '*'), '계좌번호');
    rep(/((?:납부자|전자\s*납부|고객|가입자|회원|운송장|송장|증권|계약|관리|고지|납세|사업자(?:\s*등록)?|여권|외국인\s*등록|운전\s*면허|면허|수용가|명세서|주문|접수|조회|가상계좌|카드|환자|등록|사원|학번|학생)\s*번호\s*[:：]?\s*)([A-Za-z0-9][A-Za-z0-9\- ]{2,30}[0-9])/g, (m, a, b) => a + b.replace(/\d/g, '*'), '고객·납부 번호');
    // 이름: 라벨 뒤(성명: 홍길동, 임대인 박정수는)
    const NAME_TAIL = '(?=(?:입니다|이에요|예요|이고|이며|은|는|이|가|을|를|의|에게|께서|께|님|씨|\\s*귀하)?(?:[\\s,.)\\]:/]|$))';
    const strongLabels = '성명|이름|성함|수취인|수령인|받는\\s*이|환자|피고인|피의자|집주인|세입자|아동명|원아명|자녀명|보내는\\s*사람|발신인|신청자|수신인|수신자|수신|받는\\s*분|받는\\s*사람|납세자|납세의무자|납부자(?!\\s*번호)|임차인|임대인|채무자|채권자|원고|피고|신청인|피신청인|예금주|세대주|보호자|소유자|대표자|가입자|수진자|환자명|학생명|고객명|성\\s*명';
    rep(new RegExp(`((?:${strongLabels})\\s*(?:\\(한글\\))?\\s*(?:은|는)?\\s*[:：]?\\s*)(?!(?:성명|이름|성함)\\s*[:：])([가-힣]{2,4}?)${NAME_TAIL}`, 'g'), (m, a, b) => {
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
    // 이름: 직함·'건' 앞(질문 속 '홍길동 건인데요', '이순신 주무관')
    rep(/(^|[^가-힣])([가-힣]{3})(\s*(?:건(?=[이은을에으]|인데|입니다|이요|\s|[,.?!]|$)|주무관|담당자|담당|과장|팀장|대리|주임|계장|사무관|선생|기사님|사장님|씨네|님네|수사관|조사관|감독관|근로감독관|집행관|참여관|형사|경위|경사|경장|순경|경감|변호사|법무사|세무사|부장|차장|실장|상담원|매니저|아동|원아|어린이|환자|수급자|어린이집|학생(?=[이은의을]|\s)))/g, (m, p, b, c) => {
      if (!looksLikeName(b, true)) return m;
      names.add(b); return p + maskName(b) + c;
    }, '이름');
    // 영문 이름: 호칭 뒤(Mr. Kim Minsu), 이름표 뒤(Name: ...), 한국·베트남·중국 성 + 대문자 이름(KIM MINSU, Nguyen Van An)
    const maskEn = n => n.split(/([\s-]+)/).map(w => /^[\s-]+$/.test(w) ? w : w[0] + '***').join('');
    rep(/\b(Mr|Mrs|Ms|Miss|Mx|Dr)\.?\s+([A-Z][A-Za-z'-]+(?:\s+[A-Z][A-Za-z'-]+){0,2})/g, (m, t, n) => `${t}. ${maskEn(n)}`, '이름');
    rep(/\b((?:Name|Full\s*name|Recipient|Applicant|Tenant|Patient|Dear)\s*[:：,]?\s*)([A-Z][A-Za-z'-]+(?:\s+(?!(?:DOB|SSN|ID|No|Tel|Phone|Passport|Address|Birth|Date|Email)\b)[A-Z][A-Za-z'-]+){0,3})/g, (m, a, n) => a + maskEn(n), '이름');
    const EN_SURNAMES = 'Kim|Lee|Park|Choi|Jung|Jeong|Kang|Cho|Jo|Yoon|Yun|Jang|Lim|Im|Han|Oh|Seo|Shin|Kwon|Hwang|Ahn|Song|Hong|Yoo|Ryu|Jeon|Moon|Yang|Son|Bae|Baek|Heo|Nam|Shim|Noh|Ha|Kwak|Sung|Cha|Joo|Koo|Min|Jin|Na|Ji|Nguyen|Tran|Pham|Hoang|Huynh|Phan|Vu|Vo|Dang|Bui|Ngo|Duong|Wang|Zhang|Liu|Chen|Zhao|Huang|Zhou|Wu|Xu|Sun|Ma|Zhu|Hu|Guo|He|Lin|Luo|Gao';
    const enRe = new RegExp(`\\b((?:${EN_SURNAMES})|(?:${EN_SURNAMES.toUpperCase()}))\\s+([A-Z][a-z]+(?:[\\s-][A-Z]?[a-z]+)?|[A-Z]{2,}(?:[\\s-][A-Z]{2,})?)\\b`, 'g');
    rep(enRe, (m, a, b) => maskEn(a + ' ' + b), '이름');
    // 한 번 이름으로 찾은 낱말은 문서 다른 곳에서도 가려요
    for (const n of names) {
      const re = new RegExp(`(^|[^가-힣])${n}(?![가-힣]{2})`, 'g');
      rep(re, (m, p) => p + maskName(n), '이름');
    }
    // 동·호수
    rep(/(?<!\d)\d{1,4}\s*동\s*\d{1,4}\s*호(?![가-힣])/g, () => '***동 ***호', '동·호수');
    // 7차(일반인 A4): 동 없이 쓴 호수('302호 세입자분께'). '제301호 법정'·'제3호'·'2026-45호(통신문 번호)'는 빼요.
    rep(/(?<![\d\-제.*])\d{3,4}\s*호(?=\s|[,.)]|$|에|의|는|은|이|가|를|세입자|세대|입주)/g, () => '***호', '동·호수');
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
  // 9차 통합: 달력에 없는 날짜(13월, 12월 99일, 2월 30일, 4월 31일)는 날짜 찾기가 건너뛰어서 원문 대조를 빠져나가요.
  // 이런 날짜는 원문에 있든 없든 틀린 말이라 따로 찾아 막아요. 해가 없으면 윤년(2월 29일)은 인정해요.
  function impossibleDates(sentence) {
    const s = normalize(sentence);
    const out = [];
    const bad = (y, mo, d) => {
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return true;
      const yy = y || 2024; // 해가 없으면 윤년으로 봐요(2월 29일 인정)
      return d > new Date(yy, mo, 0).getDate();
    };
    const seen = new Set();
    const push = (raw, idx) => { if (!seen.has(idx)) { seen.add(idx); out.push(raw.trim()); } };
    // 2026년 12월 99일 · 12월 99일 · 13월 5일
    for (const m of s.matchAll(/(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,3})\s*일/g)) if (bad(+m[1] || 0, +m[2], +m[3])) push(m[0], m.index);
    // 2026. 12. 99. · 2026-13-01 · 2026/02/30
    for (const m of s.matchAll(/(?<![\d.])(\d{4})\s*([.\-/])\s*(\d{1,2})\s*\2\s*(\d{1,3})(?![\d])/g)) if (bad(+m[1], +m[3], +m[4])) push(m[0], m.index);
    return out;
  }
  function unsupported(sourceText, sentence, opts = {}) {
    const src = normalize(sourceText);
    const s = normalize(sentence);
    if (!s) return [];
    const today = opts.today ? new Date(opts.today) : new Date();
    const out = impossibleDates(s);
    // 금액: 원문 금액 또는 원문 금액끼리의 차이만 인정
    const srcVals = extractAmounts(src).map(a => a.value);
    const okVals = new Set(srcVals);
    for (const a of srcVals) for (const b of srcVals) if (a > b) okVals.add(a - b);
    for (const a of extractAmounts(s)) if (!okVals.has(a.value)) out.push(a.raw.trim());
    // 날짜: 원문 날짜와 분석기가 계산한 마감일만 인정(월·일로 비교)
    const okDays = new Set(extractDates(src, today).map(d => `${d.date.getMonth() + 1}-${d.date.getDate()}`));
    const res = src ? analyze(src, { today }) : null;
    if (res && res.deadline && res.deadline.iso) { const [, mm, dd] = res.deadline.iso.split('-'); okDays.add(`${+mm}-${+dd}`); }
    // 8차: 베트남어 등 외국어 문장은 날짜를 일/월(9/12 = 12월 9일)로 써요. 한글이 거의 없는 문장이면 뒤집은 순서도 인정해요
    const foreign = (s.match(/[가-힣]/g) || []).length < s.replace(/\s/g, '').length * 0.2;
    for (const d of extractDates(s, today)) {
      if (okDays.has(`${d.date.getMonth() + 1}-${d.date.getDate()}`)) continue;
      const sw = foreign && String(d.raw).match(/(\d{1,2})\s*\/\s*(\d{1,2})/);
      if (sw && okDays.has(`${+sw[2]}-${+sw[1]}`)) continue;
      out.push(d.raw.trim());
    }
    if (foreign) for (const m2 of s.matchAll(/(?<![\d.,])(\d{1,2})\s*\/\s*(\d{1,2})(?!\d|[.,]\d)/g)) {
      const a = +m2[1], b = +m2[2];
      if (a > 12 && b >= 1 && b <= 12 && !okDays.has(`${b}-${a}`)) out.push(m2[0]);
    }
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
    const r = { label: base.label, ifIgnore: base.ifIgnore, ifIgnoreDetail: base.ifIgnoreDetail || '', basis: base.basis, contacts: base.contacts.slice() };
    if (key === 'fine') {
      if (subtype === 'penalty_ticket') {
        r.label = '범칙금 통고서';
        r.ifIgnore = '받은 날부터 10일 안에 안 내면 20%가 더 붙어요. 그래도 안 내면 간단한 재판(즉결심판)으로 넘어가요.';
        r.ifIgnoreDetail = '10일이 지나면 그다음 20일 안에 원래 금액의 120%를 내야 해요. 즉결심판 전까지 원래 금액의 150%를 내면 재판을 피할 수 있어요.';
        r.basis = '도로교통법 제164조(범칙금의 납부), 제165조(통고처분 불이행자 등의 처리)';
        r.contacts = [['경찰민원콜센터', '182'], ['정부민원안내콜센터', '110']];
      } else if (subtype === 'objection') {
        r.label = '과태료 이의제기 안내';
        r.ifIgnore = '통지를 받은 날부터 60일이 지나면 이의를 낼 수 없어요. 이의를 내면 법원이 과태료를 다시 판단해요.';
        r.ifIgnoreDetail = '미리 내서 20% 깎아 받았다면 그것으로 끝나서, 이의를 낼 수 없어요.';
        r.basis = '질서위반행위규제법 제20조(이의제기), 제18조(자진납부자에 대한 감경)';
      } else if (c.stage === 'conditional') {
        r.label = '과태료 예고 안내';
        r.ifIgnore = '아직 낼 돈은 없어요. 적힌 일을 기한 안에 하지 않으면 과태료가 나올 수 있어요.';
        r.ifIgnoreDetail = '';
        r.basis = '';
      } else if (c.stage === 'notice') {
        r.label = '과태료 사전통지서';
        r.ifIgnore = '마감일 안에 미리 내면 20%까지 깎아 줘요. 마감일이 지나면 이 혜택이 없어지고, 안 내면 돈이 더 붙어요.';
        r.ifIgnoreDetail = '깎아 주는 것은 지금 같은 사전통지 단계에서만 돼요. 과태료가 정해진 뒤에도 안 내면 3%가 더 붙고, 한 달마다 1.2%씩 최대 60개월 동안 더 붙어요. 과태료가 정해진 뒤에도 억울하면 통지를 받은 날부터 60일 안에 이의를 낼 수 있어요.';
        r.basis = '질서위반행위규제법 제16조(사전통지와 의견 제출), 제18조(자진납부자 감경), 같은 법 시행령 제5조, 제24조(가산금)';
      } else if (c.stage === 'overdue') {
        r.label = '과태료 독촉장';
        if (c.deadline && c.deadline.dday < 0) {
          r.ifIgnore = '기한이 이미 지나서 돈이 더 붙었을 수 있어요. 계속 안 내면 차나 통장이 압류될 수 있어요.';
        }
      }
    } else if (key === 'tax' && c.direction === 'receive') {
      r.label = '세금 환급 안내';
      r.ifIgnore = /국고\s*(?:로\s*)?귀속/.test(text)
        ? '신청하지 않으면 돈을 못 받아요. 오래 지나면 돈이 나라로 넘어가 받을 수 없게 될 수 있어요.'
        : '신청하지 않으면 돈을 못 받을 수 있어요.';
      r.basis = '';
      r.contacts = /국세|국세청|홈택스|종합소득세|부가가치세|세무서/.test(text) ? [['국세상담센터', '126']] : [['정부민원안내콜센터(지방세 문의 안내)', '110']];
    } else if (key === 'tax') {
      const national = /국세|국세청|홈택스|종합소득세|부가가치세|양도소득세|상속세|증여세|세무서/.test(text);
      r.contacts = national ? [['국세상담센터', '126']] : [['정부민원안내콜센터(지방세 문의 안내)', '110']];
      if (subtype === 'arrears') {
        r.label = '세금 체납 독촉(압류 예고)';
        r.ifIgnore = '계속 안 내면 통장·차·집 같은 재산이 압류될 수 있어요. 한 번에 내기 어려우면 나눠 내거나 미룰 수 있는지 먼저 물어보세요.';
        r.ifIgnoreDetail = '밀린 기간만큼 납부지연가산세(늦게 낸 만큼 붙는 세금)가 더 붙어요.';
        r.basis = national ? '국세징수법(독촉과 체납처분), 국세기본법(납부지연가산세)' : '지방세징수법(독촉과 체납처분), 지방세기본법(납부지연가산세)';
      } else if (subtype === 'report') {
        r.label = '세금 신고 안내';
        r.ifIgnore = '기한 안에 신고하지 않으면 세금이 더 붙을 수 있어요(가산세). 신고할 게 있는지 먼저 확인하세요.';
        r.basis = '';
      }
    } else if (key === 'health_ins' && c.direction === 'receive') {
      r.label = '건강보험료 환급 안내';
      r.ifIgnore = '신청하지 않으면 돌려받을 돈을 못 받을 수 있어요.';
    } else if (key === 'lease') {
      r.ifIgnoreDetail = '';
      if (subtype === 'termination') {
        r.label = '집 계약 해지 통보';
        r.ifIgnore = '계약 기간이 남았으면, 집주인 혼자 계약을 끝낼 수 없는 게 원칙이에요. 서두르다 보증금을 못 받는 일이 없게 먼저 상담하세요.';
        r.basis = '주택임대차보호법 제6조(계약의 갱신), 제6조의3(계약갱신 요구와 거절)';
      } else if (subtype === 'arrears') {
        r.label = '월세 연체 통지';
        r.ifIgnore = '월세가 많이 밀리면 집주인이 계약을 끝낼 수 있어요. 마감일 안에 내거나, 집주인과 날짜를 다시 정하세요.';
        r.basis = '민법 제640조(차임연체와 해지), 주택임대차보호법 제6조의3';
      } else if (subtype === 'refusal') {
        r.label = '집 계약 갱신 거절 통지';
        r.ifIgnore = '집주인이나 그 가족이 직접 살려는 경우에는 갱신을 거절할 수 있어요. 거절한 뒤 2년 안에 정당한 이유 없이 남에게 세를 주면 손해배상을 청구할 수 있어요.';
        r.ifIgnoreDetail = '집주인은 계약 끝나기 6개월~2개월 전 사이에 알려야 해요. 그 기간에 아무 말이 없었다면 계약이 저절로 이어졌을 수 있어요.';
        r.basis = '주택임대차보호법 제6조(계약의 갱신), 제6조의3 제1항 제8호(실거주 거절), 제5항(손해배상)';
      } else if (subtype === 'tenant_request') {
        r.label = '계약갱신 요구서(세입자가 쓰는 글)';
        r.ifIgnore = '계약 끝나기 2개월 전이 지나면 갱신요구권을 쓸 수 없어요. 기한 안에 기록이 남는 방법으로 보내세요.';
        r.ifIgnoreDetail = '갱신요구권은 한 번만 쓸 수 있고, 계약이 2년 더 이어져요. 집주인은 보증금·월세를 5%까지만 올릴 수 있어요.';
        r.basis = '주택임대차보호법 제6조의3(계약갱신 요구), 제7조(차임 등의 증감청구권)';
      } else if (subtype === 'deposit') {
        r.label = '보증금 돌려받기 안내';
        r.ifIgnore = '보증금을 받기 전에 이사하거나 주소를 옮기면, 보증금을 먼저 받을 힘이 약해질 수 있어요. 임차권등기가 끝난 뒤에 옮기면 그 힘이 남아요.';
        r.ifIgnoreDetail = '이 힘을 대항력·우선변제권이라고 해요. 임차권등기명령은 계약이 끝났는데 보증금을 못 받았을 때 법원에 신청해요.';
        r.basis = '주택임대차보호법 제3조(대항력), 제3조의2(우선변제), 제3조의3(임차권등기명령)';
      } else {
        r.label = '집 계약 갱신 안내';
        r.ifIgnoreDetail = base.ifIgnoreDetail || '';
      }
    } else if (key === 'court') {
      if (subtype === 'payment_order') {
        r.label = '지급명령(법원)';
        r.ifIgnore = '받은 날부터 2주 안에 이의신청을 안 하면, 더는 다툴 수 없게 돼요. 법원 결정이라 재산을 압류당할 수 있어요.';
        r.ifIgnoreDetail = '이의신청을 안 해서 확정된 지급명령은, 재판에서 진 것처럼 상대가 내 재산을 강제로 가져갈 수 있게 돼요.';
        r.basis = '민사소송법 제470조(이의신청 2주), 제474조(확정된 지급명령의 효력)';
      } else if (subtype === 'complaint') {
        r.label = '소장(법원 소송 서류)';
        r.ifIgnore = '받은 날부터 30일 안에 답변서를 안 내면, 법원이 재판 없이 상대 말대로 판결할 수 있어요.';
        r.basis = '민사소송법 제256조(답변서 제출 30일), 제257조(변론 없이 하는 판결)';
      } else if (subtype === 'provisional') {
        r.label = '가압류·가처분 결정(법원)';
        r.ifIgnore = '재판 전에 재산을 임시로 묶어 두는 결정이에요. 결정이 틀렸다면 법원에 이의신청할 수 있어요.';
        r.ifIgnoreDetail = '상대에게 본 소송을 내라고 법원에 요청할 수도 있어요(제소명령).';
        r.basis = '민사집행법 제283조(가압류 이의신청), 제287조(본안의 제소명령)';
      } else if (subtype === 'inheritance') {
        r.label = '상속 안내';
        r.ifIgnore = '돌아가신 것을 안 날부터 3개월이 지나면 빚까지 모두 물려받은 것으로 봐요. 빚이 더 많으면 그 전에 상속포기나 한정승인을 하세요.';
        r.ifIgnoreDetail = '한정승인은 물려받은 재산 안에서만 빚을 갚는 방법이에요. 상속포기는 재산과 빚을 모두 받지 않는 방법이에요. 빚이 더 많은 걸 나중에 알았다면, 안 날부터 3개월 안에 한정승인을 할 수 있는 경우도 있어요.';
        r.basis = '민법 제1019조(승인, 포기의 기간), 제1026조(법정단순승인)';
      }
    } else if (key === 'utility') {
      if (subtype === 'apartment') {
        r.label = '관리비 고지서';
        r.ifIgnore = '늦게 내면 단지 관리규약에 따라 연체료가 붙어요. 금액이 이상하면 관리사무소에 내역을 물어보세요.';
        r.basis = '공동주택관리법 제23조(관리비 등의 납부), 단지 관리규약';
        r.contacts = [['정부민원안내콜센터(관리비 민원 안내)', '110']];
      } else if (subtype === 'cutoff') {
        const elec = /전기|한국전력|한전/.test(text);
        r.label = elec ? '전기 끊김(단전) 예고' : /가스/.test(text) ? '가스 끊김 예고' : /수도|단수/.test(text) ? '수도 끊김(단수) 예고' : '공급 중지 예고';
        r.ifIgnore = '적힌 날까지 안 내면 공급이 끊길 수 있어요. 한 번에 내기 어려우면 끊기기 전에 나눠 낼 수 있는지 물어보세요.';
        if (elec) r.contacts = [['한국전력', '123']];
      } else if (subtype === 'electric') {
        r.label = '전기요금 청구서';
        r.contacts = [['한국전력', '123']];
        if (c.direction === 'receive') {
          r.label = '전기요금 할인·돌려받는 돈 안내';
          r.ifIgnore = '돌려받는 돈 안내라 지금 낼 돈은 없어요. 신청이 필요한지, 언제까지인지 문서에서 확인하세요. 기간이 지나면 못 받을 수 있어요.';
        } else r.ifIgnore = '늦게 내면 연체료가 붙어요. 오래 밀리면 전기 공급이 제한될 수 있어요.';
      } else if (subtype === 'gas') {
        r.ifIgnore = '늦게 내면 연체료가 붙어요. 오래 밀리면 가스 공급이 끊길 수 있어요.';
      } else if (subtype === 'water') {
        r.ifIgnore = '늦게 내면 가산금이 붙을 수 있어요. 오래 밀리면 수도 공급이 끊길 수 있어요(단수).';
      } else if (subtype === 'telecom') {
        r.label = '통신요금 청구서';
        r.ifIgnore = '늦게 내면 연체료가 붙을 수 있어요. 오래 밀리면 전화나 인터넷이 정지될 수 있어요.';
      }
      if (c.direction === 'receive' && subtype !== 'electric') r.ifIgnore = '돌려받는 돈 안내라 지금 낼 돈은 없어요. 신청이 필요한지, 언제까지인지 문서에서 확인하세요.';
    } else if (key === 'admin') {
      if (subtype === 'fact_check') {
        r.label = '주민등록 사실조사 안내';
        r.ifIgnore = '조사에 응하지 않으면 주민등록이 직권으로 고쳐지거나 지워질 수 있어요(거주불명 등록 등). 과태료가 나올 수도 있어요.';
        r.basis = '주민등록법 제20조(사실조사와 직권조치), 제40조(과태료)';
      } else if (subtype === 'car_inspection') {
        r.label = '자동차 검사 안내';
        r.ifIgnore = '검사 기간을 넘기면 과태료가 나오고, 늦을수록 늘어나요. 아직 낼 돈은 없어요. 기간 안에 검사를 받으면 돼요.';
        r.basis = '자동차관리법(자동차 정기검사)';
        r.contacts = [['정부민원안내콜센터', '110']];
      } else if (subtype === 'license_renewal') {
        r.label = '운전면허 갱신 안내';
        r.ifIgnore = '기간 안에 갱신하지 않으면 과태료가 나와요. 오래 두면 면허가 취소될 수 있어요.';
        r.basis = '도로교통법(운전면허증 갱신과 정기 적성검사)';
        r.contacts = [['정부민원안내콜센터', '110']];
      } else if (subtype === 'appeal') {
        r.label = '행정심판 안내';
        r.ifIgnore = '처분을 안 날부터 90일이 지나면 행정심판을 청구할 수 없어요. 처분이 있던 날부터 180일이 지나도 마찬가지예요.';
        r.basis = '행정심판법 제27조(심판청구의 기간)';
      } else if (c.direction === 'receive') {
        r.label = '지원금 안내';
        r.ifIgnore = '신청 기간을 넘기면 지원을 못 받을 수 있어요.';
      } else {
        r.basis = '';
      }
    } else if (key === 'pension' && c.direction === 'receive') {
      r.label = '국민연금 안내';
      r.ifIgnore = '신청하지 않으면 받을 돈을 못 받을 수 있어요.';
    } else if (key === 'medical' && subtype === 'bill') {
      r.label = '병원비(진료비) 청구서';
      r.ifIgnore = '안 내면 병원에서 다시 청구하거나 독촉할 수 있어요. 금액이 이상하면 병원 원무과에 내역을 물어보세요.';
      r.contacts = [];
    } else if (key === 'general' && subtype === 'certified_mail') {
      r.label = '내용증명';
      r.ifIgnore = '내용증명만으로 꼭 돈을 내야 하는 것은 아니에요. 하지만 뒤에 소송이 올 수 있으니 내용이 맞는지 확인하세요.';
      r.contacts = [['대한법률구조공단(무료 법률상담)', '132']];
    } else if (key === 'general' && subtype === 'insurance_lapse') {
      r.label = '보험료 미납·실효 안내';
      r.ifIgnore = '보험료를 계속 안 내면 계약이 끝나(실효) 보장을 못 받을 수 있어요. 실효된 뒤에도 되살릴(부활) 수 있는지 보험사에 물어보세요.';
      r.basis = '상법 제650조(보험료 지급과 지체의 효과), 제650조의2(보험계약의 부활)';
      r.contacts = [];
    }
    if (key === 'court' && subtype === 'auction') {
      r.label = '부동산 경매 안내(법원)';
      r.ifIgnore = '세입자나 돈을 받을 사람은 배당요구 마감까지 법원에 권리신고와 배당요구를 해야 보증금 등을 나눠 받을 수 있어요. 마감을 넘기면 못 받을 수 있어요.';
      r.ifIgnoreDetail = '매각기일은 법원이 집을 파는 날이에요. 집주인이 아니라면 그날 따로 낼 돈은 없어요.';
      r.basis = '민사집행법 제84조(배당요구의 종기), 제88조(배당요구)';
      r.contacts = [['대한법률구조공단(무료 법률상담)', '132']];
    } else if (key === 'court' && subtype === 'seizure') {
      r.label = '채권 압류·추심명령(법원)';
      r.ifIgnore = '통장의 돈이나 월급 일부를 상대가 법원 결정으로 받아 갈 수 있어요. 결정이 틀렸다면 받은 날부터 1주 안에 즉시항고할 수 있어요.';
      r.ifIgnoreDetail = '생활에 꼭 필요한 돈은 압류가 안 될 수 있어요. 법원에 압류를 줄여 달라고 신청(압류금지채권 범위변경)할 수 있어요.';
      r.basis = '민사집행법 제227조(금전채권의 압류), 제229조(추심명령), 제15조(즉시항고 1주), 제246조(압류금지채권)';
      r.contacts = [['대한법률구조공단(무료 법률상담)', '132']];
    } else if (key === 'court' && subtype === 'rehabilitation') {
      r.label = '개인회생 결정(법원)';
      r.ifIgnore = '정해진 대로 매달 갚지 않으면 개인회생이 폐지될 수 있어요. 형편이 바뀌면 법원에 변제계획을 바꿔 달라고 신청할 수 있어요.';
      r.ifIgnoreDetail = '';
      r.basis = '채무자 회생 및 파산에 관한 법률 제619조(인가 후의 변제계획 변경), 제624조(개인회생절차 폐지)';
      r.contacts = [['대한법률구조공단(무료 법률상담)', '132']];
    } else if (key === 'tax' && subtype === 'seizure') {
      const national = /국세|국세청|홈택스|세무서|국세징수법/.test(text);
      r.label = '재산 압류 통지(세금)';
      r.ifIgnore = '밀린 세금 때문에 재산이 이미 묶였어요. 계속 안 내면 묶인 재산이 공매로 팔릴 수 있어요. 밀린 돈을 내면 압류를 풀어 달라고 할 수 있어요.';
      r.ifIgnoreDetail = '압류가 잘못됐다고 생각하면, 압류를 안 날부터 90일 안에 이의신청 같은 불복을 할 수 있어요.';
      r.basis = national ? '국세징수법 제57조(압류 해제의 요건), 국세기본법(이의신청·심사청구·심판청구 90일)' : '지방세징수법(압류와 압류 해제), 지방세기본법(이의신청·심판청구 90일)';
      r.contacts = national ? [['국세상담센터', '126']] : [['정부민원안내콜센터(지방세 문의 안내)', '110']];
    } else if (key === 'tax' && subtype === 'guide' && c.direction !== 'receive') {
      r.label = '세금 안내(낼 돈 없음)';
      r.ifIgnore = '이 글에는 지금 낼 돈이 적혀 있지 않아요. 적힌 날짜에 할 일이 있는지만 확인하세요.';
      r.basis = '';
    } else if (key === 'admin' && subtype === 'military') {
      const civil = /민방위/.test(text);
      r.label = civil ? '민방위 교육 통지' : '예비군 훈련 소집 통지';
      r.ifIgnore = civil ? '정당한 이유 없이 교육에 빠지면 과태료가 나올 수 있어요. 못 가면 미리 연기나 다른 날 교육을 신청하세요.' : '정당한 이유 없이 훈련에 빠지면 처벌받을 수 있어요. 못 가면 소집일 전에 연기를 신청하세요.';
      r.ifIgnoreDetail = '';
      r.basis = civil ? '민방위기본법(민방위 교육)' : '예비군법(소집과 훈련)';
      r.contacts = [];
    } else if (key === 'general' && subtype === 'police_summons') {
      r.label = '경찰·검찰 출석요구서';
      r.ifIgnore = '정당한 이유 없이 계속 나가지 않으면 체포영장이 청구될 수 있어요. 날짜가 어려우면 담당 수사관에게 전화해 바꿀 수 있어요.';
      r.ifIgnoreDetail = '조사받을 때 변호인과 함께 갈 수 있어요. 형편이 어려우면 대한법률구조공단(132)에 무료 상담을 받을 수 있어요.';
      r.basis = '형사소송법 제200조(피의자의 출석요구), 제200조의2(체포), 제243조의2(변호인의 참여)';
      r.contacts = [['대한법률구조공단(무료 법률상담)', '132'], ['경찰민원콜센터', '182']];
    } else if (key === 'medical' && subtype === 'appointment') {
      r.label = '병원 예약 안내';
      r.ifIgnore = '못 가게 되면 미리 병원에 알려 예약을 바꾸세요.';
      r.basis = '';
    } else if (key === 'lease' && subtype === 'contract') {
      r.label = '집 계약서';
      r.ifIgnore = '계약서에 도장을 찍으면 적힌 대로 지켜야 해요. 보증금·계약 기간·특약을 꼭 확인하세요.';
      r.ifIgnoreDetail = '이사한 날 바로 전입신고를 하고 확정일자를 받으면 보증금을 지킬 힘이 생겨요.';
      r.basis = '주택임대차보호법 제3조(대항력), 제3조의2(우선변제)';
    } else if (key === 'pension' && c.direction === 'receive' && /반환\s*일시금/.test(text)) {
      r.label = '국민연금 반환일시금 안내';
      r.ifIgnore = '신청하지 않으면 받을 돈을 못 받아요. 받을 권리는 오래 지나면 사라질 수 있으니 미루지 마세요.';
      r.basis = '국민연금법 제77조(반환일시금)';
    }
    // ---- 4차 심사 뒤 더한 세부 종류(문서마다 '안 하면 생기는 일'이 그 문서의 일을 말하게) ----
    if (key === 'checkup' && subtype === 'result') {
      r.label = '건강검진 결과 안내(다시 검사)';
      r.ifIgnore = '다시 검사(확진검사)를 받지 않으면 병이 있는지 확인하지 못해 치료가 늦어질 수 있어요. 적힌 기한 안에 검진기관에 가세요.';
      r.ifIgnoreDetail = '다시 검사 비용이 무료인지, 언제까지 받아야 무료인지는 안내문이나 국민건강보험공단(1577-1000)에 확인하세요.';
      r.basis = '국민건강보험법 제52조(건강검진)';
    } else if (key === 'tax' && subtype === 'plate_seizure') {
      r.label = '자동차 번호판 영치 예고(자동차세 체납)';
      r.ifIgnore = '적힌 날까지 밀린 자동차세를 안 내면 자동차 번호판을 떼어 가요(영치). 번호판이 없으면 차를 몰 수 없어요. 밀린 세금을 내면 번호판을 돌려받을 수 있어요.';
      r.ifIgnoreDetail = '계속 안 내면 차나 다른 재산이 압류될 수도 있어요. 한 번에 내기 어려우면 영치 전에 구청·시청 세금 부서에 나눠 내기를 물어보세요.';
      r.basis = '지방세법 제131조(자동차등록번호판의 영치 등), 같은 법 시행령 제128조';
      r.contacts = [['정부민원안내콜센터(지방세 문의 안내)', '110']];
    } else if (key === 'fine' && c.stage === 'overdue' && /번호판|영치/.test(text)) {
      r.label = '과태료 독촉(번호판 영치 예고)';
      r.ifIgnore = '적힌 날까지 밀린 과태료를 안 내면 자동차 번호판을 떼어 갈 수 있어요(영치). 번호판이 없으면 차를 몰 수 없어요. 밀린 과태료를 내면 바로 돌려받아요.';
      r.ifIgnoreDetail = '자동차 관련 과태료가 60일 넘게, 모두 30만 원 이상 밀렸을 때 영치할 수 있어요. 영치하기 전에 미리 알려야 해요. 생계에 차가 꼭 필요하면 영치를 잠시 풀어 달라고 신청할 수 있어요.';
      r.basis = '질서위반행위규제법 제55조(자동차 관련 과태료 체납자에 대한 자동차 등록번호판의 영치), 같은 법 시행령 제14조';
    } else if (key === 'general' && subtype === 'recovery') {
      const ui = /구직\s*급여|실업\s*급여|고용\s*센터|고용보험/.test(text);
      r.label = ui ? '실업급여 환수(돌려 내기) 통지' : '받은 돈 돌려 내기(환수) 통지';
      r.ifIgnore = '기한까지 안 내면 독촉을 거쳐 통장·재산이 압류될 수 있어요. 한 번에 내기 어려우면 보낸 기관에 나눠 내기를 물어보세요.';
      r.ifIgnoreDetail = ui ? '결정이 억울하면 처분을 안 날부터 90일 안에 고용보험심사관에게 심사를 청구할 수 있어요. 앞으로 받을 실업급여에서 빼 갈 수도 있어요.' : '결정이 억울하면 보낸 기관에 이의신청 방법과 기한을 물어보세요.';
      r.basis = ui ? '고용보험법 제62조(반환명령), 제87조(심사청구 90일), 제106조(징수 규정 준용)' : '';
      r.contacts = ui ? [['고용노동부 고객상담센터', '1350']] : r.contacts;
    } else if (key === 'general' && subtype === 'loan_repay') {
      r.label = /학자금|장학재단/.test(text) ? '학자금대출 상환 안내' : '대출 상환 안내';
      r.ifIgnore = '정해진 날에 상환금이 빠져나가지 않으면 연체 이자가 붙어요. 오래 밀리면 신용에 불이익이 생길 수 있어요. 통장에 돈이 있는지 미리 확인하세요.';
      r.basis = '';
      r.contacts = /장학재단/.test(text) ? [['한국장학재단', '1599-2000']] : [];
    } else if (key === 'general' && subtype === 'insurance_renewal') {
      const car = /자동차\s*보험|책임\s*보험|차\s*보험/.test(text);
      r.label = '보험 만기·갱신 안내';
      r.ifIgnore = '만기일까지 갱신하지 않으면 그다음 날부터 보험 보장을 받지 못해요.' + (car ? ' 자동차 의무보험(책임보험)이 끊기면 과태료가 나와요.' : '');
      r.ifIgnoreDetail = '보험료와 보장 내용이 지난번과 같은지 확인하고, 다른 보험사와 견주어 볼 수도 있어요.';
      r.basis = car ? '자동차손해배상 보장법 제5조(보험 등의 가입 의무), 제48조(과태료)' : '';
      r.contacts = [];
    } else if (key === 'general' && subtype === 'deposit_contract') {
      r.label = '계약금 입금 안내';
      r.ifIgnore = '기한까지 계약금을 안 내면 계약을 포기한 것으로 보거나 당첨이 취소될 수 있어요. 정확한 조건은 모집 공고나 보낸 곳에 확인하세요.';
      r.basis = '';
      r.contacts = [];
    } else if (key === 'general' && subtype === 'club_fee') {
      r.label = '모임·단체 회비 안내';
      r.ifIgnore = '법으로 정해진 돈이 아니라 모임이 정한 회비예요. 안 내면 어떻게 되는지는 보낸 사람(총무)에게 직접 물어보세요.';
      r.basis = '';
      r.contacts = [];
    } else if (key === 'general' && subtype === 'safety_visit') {
      r.label = /가스/.test(text) ? '가스 안전점검 방문 안내' : '방문 점검 안내';
      r.ifIgnore = '그 시간에 집에 아무도 없으면 점검을 못 받아요. 시간이 안 맞으면 미리 연락해 날짜를 바꾸세요.';
      r.basis = '';
      r.contacts = [];
    } else if (key === 'admin' && subtype === 'pickup') {
      r.label = '발급 완료 안내(찾으러 가기)';
      r.ifIgnore = '따로 불이익은 적혀 있지 않아요. 신분증을 챙겨 적힌 곳에 찾으러 가세요.';
      r.basis = '';
    } else if (key === 'school' && c.direction === 'pay') {
      r.label = '학교·어린이집 납부 안내';
      r.ifIgnore = '기한까지 안 내면 밀린 돈으로 남아요. 형편이 어려우면 담임 선생님이나 학교 행정실에 지원 제도(급식비·교육비 지원)를 물어보세요.';
    } else if (key === 'general' && (subtype === 'toll' || !subtype) && /통행료|하이패스/.test(text) && c.direction === 'pay') {
      r.label = '통행료 미납 안내';
      // 5차 심사4-5: 우편 고지에는 '문자 속 링크' 말을 하지 않고, 문서에 적힌 10배 부가통행료를 그대로 말해요
      const tenx = /10\s*배/.test(text);
      r.ifIgnore = `적힌 날까지 미납 통행료를 안 내면 ${tenx ? '통행료의 최대 10배까지 ' : ''}부가통행료가 더 붙을 수 있어요. ${text.length < 200 && !/우편|고지서|납부\s*안내\s*\n/.test(text) ? '문자 속 링크 말고 ' : ''}한국도로공사 누리집이나 고속도로 콜센터(1588-2504)에서 미납 내역을 확인하고 내세요.`;
      r.basis = '유료도로법 제20조(부가통행료)';
      r.contacts = [['한국도로공사 콜센터', '1588-2504']];
    } else if (key === 'general' && !subtype && c.direction === 'info' && /단수|정전|단전|가스\s*공급\s*중단/.test(text) && !/미납|체납|연체|요금/.test(text)) {
      r.label = /단수/.test(text) ? '단수(물 끊김) 예정 안내' : '정전·공급 중단 예정 안내';
      r.ifIgnore = '낼 돈은 없어요. 적힌 시간에는 ' + (/단수/.test(text) ? '물이 안 나와요. 미리 물을 받아 두세요.' : '공급이 잠시 끊겨요. 미리 준비해 두세요.');
      r.basis = '';
    } else if (key === 'general' && !subtype && c.direction === 'info' && /예약|상담/.test(text) && /방문|지참/.test(text)) {
      r.label = '방문 예약 안내';
      r.ifIgnore = '낼 돈은 없어요. 예약한 날에 못 가면 미리 연락해 날짜를 바꾸세요. 연락 없이 안 가면 예약이 취소될 수 있어요.';
      r.basis = '';
    } else if (key === 'general' && !subtype && (c.direction === 'receive' || (c.direction === 'info' && /무료|지원금|지원\s*(?:안내|대상|사업)/.test(text) && !/미납|체납|연체/.test(text)))) {
      r.label = '지원·혜택 안내';
      r.ifIgnore = '낼 돈은 없어요. 신청이나 방문 기간이 지나면 지원(무료 혜택)을 못 받을 수 있어요.';
    }
    // ---- 6차(5차 심사4) 새 세부 종류 ----
    if (key === 'general' && subtype === 'fraud_summons') {
      r.label = '실업급여 부정수급 사실확인 출석 요구';
      r.ifIgnore = '정당한 이유 없이 출석하지 않으면 구직급여 지급이 중지될 수 있어요. 아직 돈을 돌려 내라는 결정은 아니에요. 날짜가 어려우면 미리 고용센터에 연락해 바꾸세요.';
      r.ifIgnoreDetail = '조사 뒤 부정수급으로 결정되면 받은 돈을 돌려 내야 하고(반환명령) 더 내야 할 돈이 생길 수 있어요. 억울한 점은 출석할 때 통장 내역·근무 기록 같은 자료로 설명하세요.';
      r.basis = '고용보험법 제61조(부정행위에 따른 급여의 지급 제한), 제62조(반환명령)';
      r.contacts = [['고용노동부 고객상담센터', '1350']];
    } else if (key === 'general' && subtype === 'jobseeker_pay') {
      r.label = '실업급여(구직급여) 지급·실업인정 안내';
      r.ifIgnore = '실업인정일에 실업인정을 받지 않으면 그 기간의 구직급여가 나오지 않아요. 못 가면 미리 고용센터에 연락해 날짜를 바꾸세요.';
      r.ifIgnoreDetail = '실업인정을 받을 때 그동안 한 구직활동을 사실대로 알려야 해요. 일한 날이나 번 돈을 알리지 않으면 부정수급이 될 수 있어요.';
      r.basis = '고용보험법 제44조(실업의 인정)';
      r.contacts = [['고용노동부 고객상담센터', '1350']];
    } else if (key === 'general' && subtype === 'labor_summons') {
      const complainant = /제기한|진정인|신고한/.test(text);
      r.label = '고용노동청 출석 요구(진정 사건)';
      r.ifIgnore = complainant
        ? '진정한 사람이 정당한 이유 없이 출석하지 않으면 진정 사건이 끝날(종결) 수 있어요. 날짜가 어려우면 미리 담당 근로감독관에게 연락해 바꾸세요.'
        : '정당한 이유 없이 출석하지 않으면 내 말을 듣지 않고 사건이 처리될 수 있어요. 날짜가 어려우면 미리 담당 근로감독관에게 연락해 바꾸세요.';
      r.ifIgnoreDetail = '출석할 때 근로계약서·월급 통장 내역·출퇴근 기록처럼 일한 것을 보여 줄 자료를 가져가세요.';
      r.basis = '근로기준법 제102조(근로감독관의 권한)';
      r.contacts = [['고용노동부 고객상담센터', '1350']];
    } else if (key === 'general' && subtype === 'social_ins_arrears') {
      r.label = /산재/.test(text) ? '산재보험료 체납 독촉' : '고용보험료 체납 독촉';
      r.ifIgnore = '기한까지 안 내면 연체금이 붙고, 계속 밀리면 통장·재산이 압류될 수 있어요(체납처분). 한 번에 내기 어려우면 근로복지공단에 나눠 내기를 물어보세요.';
      r.basis = '고용보험 및 산업재해보상보험의 보험료징수 등에 관한 법률(연체금, 독촉과 체납처분)';
      r.contacts = [['근로복지공단', '1588-0075']];
    } else if (key === 'general' && subtype === 'loan_repay' && /연체/.test(text)) {
      r.label = /학자금|장학재단/.test(text) ? '학자금대출 연체 안내' : '대출 연체 안내';
      const credit = /신용\s*정보|신용\s*불량|채무\s*불이행/.test(text), collect = /채권\s*추심|추심/.test(text);
      const what = credit && collect ? '신용정보에 연체 기록이 올라가거나 채권추심이 시작될 수 있어요.' : credit ? '신용정보에 연체 기록이 올라갈 수 있어요.' : collect ? '채권추심이 시작될 수 있어요.' : '';
      r.ifIgnore = `기한까지 안 갚으면 연체 이자가 계속 붙어요. ${what ? '문서에 적힌 대로 ' + what : '오래 밀리면 신용에 불이익이 생길 수 있어요.'} 한 번에 갚기 어려우면 나눠 갚기(분할상환)를 물어보세요.`;
    } else if (key === 'tax' && subtype === 'plate_seized') {
      r.label = '자동차 번호판 영치 알림(이미 떼어 감)';
      r.ifIgnore = '번호판을 이미 떼어 갔어요(영치). 번호판 없이 차를 몰면 안 돼요. 밀린 세금을 다 내고 세무과에 가면 번호판을 돌려받아요(영치 해제).';
      r.ifIgnoreDetail = '계속 안 내면 차가 압류되고 공매로 팔릴 수 있어요. 차가 생계에 꼭 필요하면 세무과에 사정을 말하고 방법이 있는지 물어보세요.';
      r.basis = '지방세법 제131조(자동차등록번호판의 영치 등), 같은 법 시행령 제128조';
      r.contacts = [['정부민원안내콜센터(지방세 문의 안내)', '110']];
    } else if (key === 'tax' && subtype === 'annual_prepay') {
      r.label = '자동차세 연납 신청 안내(고를 수 있음)';
      r.ifIgnore = '신청하지 않아도 불이익은 없어요. 원래대로 6월과 12월에 나눠 내면 돼요. 다만 미리 내면 깎아 주는 금액(연납 공제)은 받지 못해요.';
      r.ifIgnoreDetail = '연납한 뒤 차를 팔거나 폐차하면 남은 기간의 세금은 돌려받을 수 있어요.';
      r.basis = '지방세법 제128조(자동차세의 납기와 징수방법)';
    } else if (key === 'court' && subtype === 'asset_disclosure') {
      r.label = '재산명시기일 출석 요구(법원)';
      r.ifIgnore = '정당한 이유 없이 재산명시기일에 나가지 않거나 재산목록을 내지 않으면, 법원이 20일 안의 감치(가두어 두는 것)를 명할 수 있어요.';
      r.ifIgnoreDetail = '재산목록을 거짓으로 쓰면 3년 이하의 징역이나 500만 원 이하의 벌금을 받을 수 있어요. 날짜가 어려우면 미리 법원에 기일을 바꿔 달라고 신청하세요.';
      r.basis = '민사집행법 제64조(재산명시기일의 실시), 제68조(채무자의 감치 및 벌칙)';
      r.contacts = [['대한법률구조공단(무료 법률상담)', '132']];
    } else if (key === 'utility' && subtype === 'cutoff' && /수도|급수|단수/.test(text) && !/전기|가스/.test(text)) {
      r.label = '수도 끊김(급수 정지) 예고';
      r.ifIgnore = '적힌 날까지 밀린 수도요금을 안 내면 수도가 끊겨요(급수 정지). 한 번에 내기 어려우면 끊기기 전에 수도사업소에 나눠 내기를 물어보세요.';
      r.basis = '지방자치단체 수도 급수 조례(요금 체납 시 급수 정지)';
    }
    if (key === 'fine' && subtype === 'penalty_ticket' && /면허[^.\n]{0,8}정지/.test(text)) r.ifIgnore += ' 문서에는 즉결심판에도 응하지 않으면 운전면허가 정지될 수 있다고 적혀 있어요.';
    // 세금 근거는 세목에 맞춰 써요(5차 심사4-8: 재산세는 지방세법·지방세기본법 조문으로)
    if (key === 'tax' && c.direction === 'pay' && !['plate_seizure', 'plate_seized', 'seizure'].includes(subtype)) {
      const national = /국세|국세청|홈택스|종합소득세|부가가치세|양도소득세|상속세|증여세|세무서/.test(text);
      const item = /재산세/.test(text) ? '지방세법 제115조(재산세 납기)' : /자동차세/.test(text) ? '지방세법 제128조(자동차세 납기)' : /주민세/.test(text) ? '지방세법(주민세)' : '';
      const late = national ? '국세기본법 제47조의4(납부지연가산세)' : '지방세기본법 제55조(납부지연가산세)';
      const collect = subtype === 'arrears' ? (national ? ', 국세징수법 제10조(독촉), 제31조(압류의 요건)' : ', 지방세징수법 제32조(독촉), 제33조(압류의 요건)') : '';
      r.basis = (item ? item + ', ' : '') + late + collect;
    }
    if (key === 'fine' && c.stage === 'notice') r.basis += ', 제20조(이의제기 60일)';
    const laws = citedLaws(text);
    if (laws.length && key !== 'smishing' && key !== 'notice') r.basis = r.basis ? `${r.basis} · 문서에 적힌 근거: ${laws.join(', ')}` : `문서에 적힌 근거: ${laws.join(', ')}`;
    if (r.basis && key !== 'smishing') r.basis += ` (${LAW_AS_OF}, 바뀔 수 있어요)`;
    return r;
  }

  // 돈을 내라는 말(이 말이 있으면 '입금·잔액' 같은 낱말이 있어도 '통장 쓴 내역 알림'으로 보지 않아요. 심사3-2·4-3)
  const PAY_ASK = /체납|독촉|압류|미납|납부\s*(?:기한|하지|하세요|바랍|해|하여|하시|부탁)|고지서|입금\s*계좌|입금\s*(?:기한|바랍|부탁|요청|해\s*주|하여\s*주|하시)|까지[^.\n]{0,16}(?:입금|납부|송금)|송금\s*(?:부탁|바랍)|계약금|잔금|회비|급식비|교재비|참가비|미수금|환수|반환\s*명령|상환액|상환금|(?:계좌|통장)로\s*(?:보내|입금|송금|이체)|납입\s*(?:하실|일|기한|해|하여|하시|바랍)/;
  const OVERDUE_RE = /독촉|\d\s*원\s*체납|체납\s*안내|체납\s*(?:액|된|중|하신|하셨|하였|보험료|금액|처분\s*(?:예고|예정))|미납\s*(?:액|된|하신|하셨|하였|금액|보험료|요금|상태)|연체\s*(?:중|된|액)|밀린/;

  /* ---------- 7차(일반인 평가단 1차·6차 심사3·4): 여러 할 일·금액 내역·계좌·사진 글자 의심·새 세부 종류 ----------
   * 일반인 10명이 붙여 넣은 문서에서 분석기가 한 가지(참가비)만 보거나, 종류를 몰라 "누가 보냈는지 확인하세요"로 끝났어요.
   * 여기서는 문장마다 날짜 + 할 일 말을 찾아 목록(asks)으로 모으고, 합계와 내역, 입금 계좌, 사진에서 잘못 읽은 듯한 번호를 따로 줘요.
   * 숫자·날짜·계좌는 모두 원문에서 뽑은 것만 써요. */
  const ASK_VERB = /제출|회신|신청|출금|납부|입금|방문|접종|참석|참가|출석|지참|준비|가져|보내|내\s*주|확인해\s*주|받아\s*두|처분|등록|예약|상환|이체|마감|모집|접수|빠져/;
  const GENERIC_HEAD = /^(?:일시|일자|날짜|기간|기한|납부\s*기한|마감|시간|발송일|작성일|위반\s*일시|문의|장소|지역|대상)$/;
  function fmtSmart(d, t0) { return d.getFullYear() !== t0.getFullYear() ? `${d.getFullYear()}년 ${fmtShort(d)}` : fmtShort(d); }
  function cleanWhat(s) {
    return plainify(s)
      .replace(/^\s*(?:[-–·•※○●■□▶]+|\d{1,2}[.)])\s*/, '')
      .replace(/\s*[,:：]\s*$/, '').replace(/\s{2,}/g, ' ').replace(/\(\s*\)/g, '').trim()
      // 8차(일반인 A3): '참가 동의서는 내 주세요'·'동의서는 답장을 보내 주세요' → '참가 동의서 내기'
      .replace(/^(.{2,24}?)(?:은|는)\s+(?:답장을\s+)?(?:보내|내)\s*(?:주세요|세요)\.?$/, '$1 내기');
  }
  function extractAsks(text, today) {
    const t0 = dateOnly(today);
    const segs = text.split(/\n+|(?<=[^\d\s][.!?。])\s+|(?<=니다\.)\s*/).map(x => x.trim()).filter(x => x.length >= 4);
    // 문서 제목(첫 줄, 날짜 없는 짧은 줄): '일시: 12월 12일' 같은 줄의 할 일 이름으로 써요
    const firstLine = (text.split('\n')[0] || '').trim();
    const title = firstLine.length <= 40 && !/\d{1,2}\s*월\s*\d|\d{4}[.\-/]/.test(firstLine) ? firstLine.replace(/^\[[^\]]*\]\s*/, '').replace(/\s*(?:안내|알림|안내문|공지)\s*$/, '').trim() : '';
    const out = [];
    const todo = [];
    for (const seg0 of segs) {
      const seg = seg0.replace(/^\s*(?:[-–·•※○●■□▶]+|\d{1,2}[.)](?![\d.]))\s*/, '');
      const prep = seg.match(/^(?:준비물|챙길\s*것|지참물|지참\s*서류|지참|준비\s*서류|구비\s*서류)\s*[:：]\s*(.{2,80})$/);
      if (prep) { out.push({ iso: '', dateText: '', what: prep[1].trim(), text: `챙길 것: ${prep[1].trim()}`, kind: 'bring', until: false }); continue; }
      const ds = extractDates(seg, today);
      if (!ds.length) {
        // 날짜 없이 부탁하는 문장(차를 지상에 대 주세요, 신분증을 가져오세요)도 할 일로 모아 둬요
        if (/(?:주시기\s*바랍니다|해\s*주세요|주십시오|하십시오|하세요|바랍니다)[.\s]*$/.test(seg) && seg.length <= 90 && !/문의|궁금|감사|안녕|반갑|수고|건강하/.test(seg)) todo.push({ iso: '', dateText: '', what: cleanWhat(seg), text: cleanWhat(seg), kind: 'do', until: false });
        continue;
      }
      // 9차(일반인 3차 A5): '14:00'의 쌍점을 머리말 쌍점으로 보고 '14(' 로 자르던 문제 — 숫자 사이 쌍점은 시각이에요
      const head = seg.match(/^([^:：\n]{2,24}?)(?<!\d)\s*[:：](?!\d{2}(?!\d))\s*(.*)$/);
      const generic = head && GENERIC_HEAD.test(head[1].trim());
      if (!ASK_VERB.test(seg) && !(head && !generic) && !(generic && title) && !/합니다|됩니다|예정|실시/.test(seg)) continue;
      const a = ds[0], b = ds.find(d => d.isRangeEnd && d !== a) || (ds[1] && /^\s*(?:[(（][^)）]{1,3}[)）])?\s*부터/.test(seg.slice(a.idx + a.len)) && /^\s*(?:[(（][^)）]{1,3}[)）])?\s*까지/.test(seg.slice(ds[1].idx + ds[1].len)) ? ds[1] : null);
      // 8차(일반인 A3): '12월 8일부터 12일까지 단축수업' 같은 기간은 마감이 아니라 일정이에요(내기·신청 말이 있을 때만 마감)
      const until = /까지|기한|마감|이내/.test(seg.slice(a.idx + a.len, a.idx + a.len + 8)) || (!!b && /제출|신청|접수|납부|입금|회신|마감|기한|모집|내\s*주|접종|검진/.test(seg));
      const tr0 = !b && a.time ? timeRange(seg.slice(a.idx + a.len, a.idx + a.len + 30)) : '';
      let dateText = b ? `${fmtSmart(a.date, t0)}~${fmtSmart(b.date, t0)}` : fmtSmart(a.date, t0) + (tr0 ? ' ' + tr0 : a.time ? ' ' + a.time : '');
      // 날짜 글자(요일·시각·까지 포함)를 문장에서 빼고 남은 말을 할 일로 써요
      let rest = seg;
      for (const d of ds.slice().sort((x, y) => y.idx - x.idx)) {
        const tail = rest.slice(d.idx + d.len).match(/^\s*(?:[(（][월화수목금토일](?:요일)?[)）])?\s*(?:(?:오전|오후)\s*)?(?:\d{1,2}\s*(?::\s*\d{2}|시(?:\s*\d{1,2}\s*분)?))?\s*(?:[~∼\-–]\s*(?:(?:오전|오후)\s*)?(?:\d{1,2}\s*(?::\s*\d{2}|시(?:\s*\d{1,2}\s*분)?)(?!\s*[월일.\/]))?)?\s*(?:까지|부터|에)?/);
        rest = rest.slice(0, d.idx) + ' ' + rest.slice(d.idx + d.len + (tail ? tail[0].length : 0));
      }
      rest = rest.replace(/[~∼–]\s*(?=[\s,.]|$)/g, ' ').replace(/\s{2,}/g, ' ').trim();
      let what;
      if (generic && title) {
        const r2 = rest.replace(/^[^:：]*[:：]\s*/, '').replace(/^[,\s]+/, '').trim();
        what = r2 && r2.length <= 40 ? `${title}(${r2.replace(/[.\s]+$/, '')})` : title;
      } else if (head && !generic) {
        const h = head[1].replace(/^\s*(?:\d{1,2}[.)]|[-·•])\s*/, '').trim();
        const r2 = rest.replace(/^[^:：]*[:：]\s*/, '').trim();
        what = r2 && r2.length <= 40 && !ASK_VERB.test(r2) ? `${h}(${r2.replace(/[.\s]+$/, '')})` : r2 && ASK_VERB.test(r2) ? `${h}: ${cleanWhat(r2)}` : h;
      } else what = cleanWhat(rest);
      what = what.replace(/^(?:은|는|이|가|을|를|에|에는)\s+/, '').replace(/\s*[.,]\s*$/, '');
      if (what.length < 2) continue;
      if (until && !b) dateText += '까지';
      const item = { iso: isoDate(a.date), dateText, what, text: `${dateText}: ${what}`, kind: until ? 'deadline' : 'event', until, dday: daysBetween(a.date, t0) };
      // 10차(일반화): 다른 방법(못 오면 대체·부재 시 연락·이의 낼 수 있음)은 할 일 목록에는 두되 주된 할 일·가장 먼저 챙길 것으로 세지 않아요
      if (ALT_CLAUSE.test(seg) || OPTIONAL_CLAUSE.test(seg)) item.alt = true;
      if (!out.some(o => o.iso === item.iso && o.what === item.what)) out.push(item);
    }
    const dated = out.filter(o => o.iso).sort((x, y) => x.iso.localeCompare(y.iso));
    return dated.concat(out.filter(o => !o.iso), todo.filter(t => t.what.length >= 6).slice(0, 2)).slice(0, 8);
  }
  // 합계 금액이 다른 금액들의 합과 같으면 그 금액들을 내역으로 보여 줘요(세액 + 가산세, 원비 = 특활비 + 현장학습비 + 간식비)
  function itemName(text, idx) {
    // 9차(일반인 3차 A2): '가산세: 160,000원'처럼 이름 뒤에 쌍점이 오면 쌍점 앞 낱말이 이름이에요(쌍점에서 잘라 이름이 사라지던 문제)
    const pre = text.slice(Math.max(0, idx - 24), idx).replace(/\s*[:：]\s*$/, ' ');
    let part = pre.split(/[\d\n(),，·:：/=+]/).pop().trim().replace(/^(?:[-–•·*※○●■□▶]+|\d{1,2}[.)])\s*/, '');
    for (let i = 0; i < 3; i++) part = part.replace(/^(?:원|월|일|및|와|과|그리고|또는|또|중|이번|각각|합|총)\s+/, '');
    if (part.length > 14 || /에\s*대하여|에\s*대한|으로|에서/.test(part)) part = part.split(/\s+/).pop();
    part = part.replace(/\s*(?:은|는|이|가|을|를|으로|로)$/, '').replace(/^금$/, '').trim();
    return part.length >= 2 && part.length <= 14 && /[가-힣A-Za-z]/.test(part) ? part : '';
  }
  function amountBreakdown(amounts, amount, text) {
    if (!amount || amounts.length < 3) return [];
    const others = amounts.filter(a => a !== amount && a.value < amount.value);
    for (let len = Math.min(others.length, 12); len >= 2; len--) {
      for (let i = 0; i + len <= others.length; i++) {
        const w = others.slice(i, i + len);
        if (w.reduce((s, a) => s + a.value, 0) !== amount.value) continue;
        const items = w.map(a => ({ label: itemName(text, a.idx) || a.label, value: a.value, text: a.text }));
        if (items.some(x => !x.label)) continue;
        return items;
      }
    }
    return [];
  }
  const BANK_RE = '(?:[가-힣A-Z]{1,6}은행|농협|신협|수협|새마을금고|우체국|카카오\\s*뱅크|토스\\s*뱅크|케이\\s*뱅크|KB|NH|IBK|SC제일|국민|신한|우리|하나|기업|부산|대구|경남|광주|전북|제주)';
  function extractAccounts(text) {
    const out = [];
    const re = new RegExp(`(${BANK_RE})\\s*(?:은행)?\\s*(?:계좌(?:번호)?\\s*)?[:：]?\\s*(\\d{2,6}(?:-\\d{2,8}){1,4}|\\d{10,14})(?![\\d-])\\s*(?:[(（]\\s*(?:예금주\\s*[:：]?\\s*)?([^)）\\n]{1,20})\\s*[)）]|,?\\s*예금주(?:명)?\\s*[:：]?\\s*([가-힣A-Za-z0-9()㈜ ]{2,20}?)(?=$|[\\s,.]|\\n))?`, 'g');
    let m;
    while ((m = re.exec(text))) {
      const number = m[2];
      if (/^0\d{1,2}-\d{3,4}-\d{4}$/.test(number) || /^01[016789]-/.test(number)) continue; // 전화번호
      if (out.some(o => o.number === number)) continue;
      const holder = (m[3] || m[4] || '').trim();
      out.push({ bank: m[1].replace(/\s+/g, ''), number, holder, text: `${m[1].replace(/\s+/g, '')} ${number}${holder ? ` (예금주 ${holder})` : ''}` });
    }
    return out.slice(0, 3);
  }
  // 사진 글자 읽기(OCR)에서 흔한 오류: 지역번호가 빠진 전화번호(061 → 01), 숫자 속 영문자(O·l), 없는 날짜
  const VALID_PREFIX = /^(?:02|03[1-3]|04[1-4]|05[1-5]|06[1-4]|070|080|050\d?|060|01[016789])$/;
  // 숫자 덩어리 안에 O·o·l·I·|가 낀 것(52,3OO원, 2026.12.2O, 1577-1OOO). 앞뒤가 영문자면 낱말이라 빼요.
  const OCR_TOKEN = /(?<![A-Za-z\d])(?=[\dOoIl|,.\-]*\d[\dOoIl|,.\-]*\d)\d[\d,.\-]*[OoIl|][\dOoIl|,.\-]*(?![A-Za-z])/;
  function fixOcrDigits(text) {
    return String(text).replace(new RegExp(OCR_TOKEN.source, 'g'), t => t.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1'));
  }
  function ocrDoubtsOf(text, ocr) {
    const out = [];
    // 8차(일반인 A1): 글로 넣은 문서에는 '사진에서 잘못 읽었을 수 있어요'를 말하지 않아요(고객번호 08-1234-5678 을 전화번호로 오해)
    if (!ocr) return out;
    const add = (kind, t, why) => { if (!out.some(o => o.text === t)) out.push({ kind, text: t, why }); };
    let m;
    const ph = /(?<![\d-])(\d{1,4})[-.\s](\d{3,4})[-.\s](\d{4})(?![\d-])/g;
    while ((m = ph.exec(text))) {
      if (VALID_PREFIX.test(m[1]) || /^1[5-9]\d{2}$/.test(m[1])) continue;
      const before = text.slice(Math.max(0, m.index - 24), m.index);
      if (!ocr && !/문의|전화|연락|☎|tel|번호|상담|콜센터|센터|사무소|과\s*$/i.test(before)) continue;
      if (/계좌|은행|농협|예금주|입금/.test(before)) continue;
      add('phone', m[0], `전화번호 앞자리(${m[1]})가 없는 번호 모양이에요. 사진 글자를 잘못 읽었을 수 있어요(예: 061이 01로). 종이에서 번호를 다시 확인하세요.`);
    }
    let letterNum = new RegExp(OCR_TOKEN.source, 'g');
    while ((m = letterNum.exec(text))) add('number', m[0], `숫자 사이에 영문자(O·l)가 섞여 있어요. 사진 글자를 잘못 읽었을 수 있어요${ocr ? `(${josaRo(fixOcrDigits(m[0]))} 읽었어요)` : ''}. 종이에서 숫자를 다시 확인하세요.`);
    const badAmt = /(?<![\d,])\d{1,3}(?:,\d{3})*,(?:\d{1,2}|\d{4,})(?![\d,])\s*원/g;
    while ((m = badAmt.exec(text))) add('amount', m[0], '금액의 쉼표 자리가 이상해요. 사진 글자를 잘못 읽었을 수 있어요. 종이에서 금액을 다시 확인하세요.');
    const badDate = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/g;
    while ((m = badDate.exec(text))) if (+m[1] > 12 || +m[2] > 31 || +m[1] === 0 || +m[2] === 0) add('date', m[0], '없는 날짜예요. 사진 글자를 잘못 읽었을 수 있어요. 종이에서 날짜를 다시 확인하세요.');
    return out;
  }
  function vaccineName(text) {
    const m = text.match(/(일본뇌염|홍역|MMR|DTaP|Tdap|폴리오|수두|B형\s*간염|A형\s*간염|인플루엔자|독감|폐렴구균|HPV|자궁경부암|BCG|결핵|Hib|로타|코로나\s*19|대상포진)(?:\s*(?:예방\s*접종|백신))?\s*(\d\s*차)?/);
    return m ? (m[1] + (m[2] ? ' ' + m[2].replace(/\s+/g, '') : '')).replace(/\s+/g, ' ') : '';
  }
  function timeRange(text) {
    const m = text.match(/(?:(오전|오후)\s*)?(\d{1,2})\s*(?::\s*(\d{2})|시)\s*(?:부터)?\s*[~∼\-–]\s*(?:(오전|오후)\s*)?(\d{1,2})\s*(?::\s*(\d{2})|시)/);
    if (!m) return '';
    const h = (ap, hh) => { let x = +hh; if (ap === '오후' && x < 12) x += 12; return String(x).padStart(2, '0'); };
    return `${h(m[1], m[2])}:${m[3] || '00'}~${h(m[4] || (m[1] === '오후' ? '오후' : ''), m[5])}:${m[6] || '00'}`;
  }

  /* 7차 세부 종류의 이름·안 하면·근거·연락처 */
  function refine7(key, subtype, text, r, c) {
    if (key === 'medical' && subtype === 'vaccination') {
      r.label = '예방접종 안내';
      const kid = /아동|아이|자녀|어린이|영유아|소아|원아/.test(text);
      r.ifIgnore = (/무료|지원/.test(text) && /까지|기간/.test(text) ? '적힌 기간이 지나면 무료 접종을 못 받을 수 있어요. ' : '')
        + `정해진 때를 놓치면 병을 막는 힘(면역)이 덜 생길 수 있어요. 늦었으면 의료기관에서 이어서 ${kid ? '맞힐' : '맞을'} 수 있는지 물어보세요.`;
      r.ifIgnoreDetail = kid ? '국가 필수예방접종은 지정의료기관·보건소에서 무료예요.' : '';
      r.basis = '감염병의 예방 및 관리에 관한 법률 제24조(필수예방접종)';
      r.contacts = [['질병관리청 콜센터', '1339']];
    } else if (key === 'school' && subtype === 'daycare_fee') {
      r.label = /유치원/.test(text) ? '유치원 비용 안내' : '어린이집 비용(원비·회비) 안내';
      r.ifIgnore = '기한까지 안 내면 밀린 돈으로 남아요. 형편이 어려우면 어린이집에 미리 말하고 나눠 내거나 미룰 수 있는지 물어보세요.';
      r.basis = '';
    } else if (key === 'utility' && subtype === 'outage_work') {
      const water = /단수|급수|수도|수돗물|수둘|물/.test(text) && !/정전|단전/.test(text);
      r.label = water ? '단수(물 끊김) 공사 안내' : '정전·공급 중단 공사 안내';
      r.ifIgnore = water ? '낼 돈은 없어요. 요금이 밀려서가 아니라 공사 때문이에요. 적힌 시간에는 물이 안 나오니 미리 물을 받아 두세요.' : '낼 돈은 없어요. 요금이 밀려서가 아니라 공사 때문이에요. 적힌 시간에는 공급이 잠시 끊기니 미리 준비해 두세요.';
      r.ifIgnoreDetail = water ? '공사가 끝난 뒤 흐린 물(탁수)이 나오면 맑아질 때까지 잠시 틀어 두세요. 공사 시간이 바뀔 수 있으니 궁금하면 적힌 곳에 물어보세요.' : '';
      r.basis = '';
      r.contacts = [];
    } else if (key === 'admin' && subtype === 'farmland') {
      r.label = '농지 처분의무 통지';
      r.ifIgnore = '바로 땅을 빼앗는 통지는 아니에요. 다만 정해진 기간(보통 1년) 안에 농지를 팔거나 넘기지(처분) 않으면 군청이 처분명령을 내릴 수 있고, 그래도 따르지 않으면 이행강제금(땅값에 따라 매기는 돈)이 해마다 붙을 수 있어요.';
      r.ifIgnoreDetail = '기간 안에 그 농지에 직접 농사를 짓기 시작하면 처분명령을 미뤄(유예) 받을 수 있어요. 처분명령을 받으면 한국농어촌공사에 그 땅을 사 달라고 청구할 수 있어요. 억울하면 군청 담당 부서에 이유를 적어 내거나 대한법률구조공단(132)에 상담하세요.';
      r.basis = '농지법 제10조(농업경영에 이용하지 아니하는 농지 등의 처분), 제11조(처분명령과 매수 청구), 제12조(처분명령의 유예), 제63조(이행강제금)';
      r.contacts = [['대한법률구조공단(무료 법률상담)', '132']];
    } else if (key === 'general' && subtype === 'recovery_notice') {
      const ui = /구직\s*급여|실업\s*급여|고용\s*센터|고용보험/.test(text);
      r.label = ui ? '실업급여 반환명령·추가징수 사전통지(의견 내기)' : '돌려 내기(환수) 사전통지(의견 내기)';
      r.ifIgnore = '아직 확정된 게 아니에요. 다만 기한까지 의견을 내지 않으면 할 말이 없는 것으로 보고 그대로 결정(반환명령·추가징수)할 수 있어요. 결정되면 돈을 돌려 내야 하고, 안 내면 독촉을 거쳐 재산이 압류될 수 있어요.';
      r.ifIgnoreDetail = ui ? '결정이 나온 뒤에도 억울하면 처분을 안 날부터 90일 안에 고용보험심사관에게 심사를 청구할 수 있어요.' : '결정이 나온 뒤에 억울하면 보낸 기관에 이의신청 방법과 기한을 물어보세요.';
      r.basis = (ui ? '고용보험법 제62조(반환명령 등), 제87조(심사청구), ' : '') + '행정절차법 제21조(처분의 사전 통지), 제27조(의견제출)';
      r.contacts = ui ? [['고용노동부 고객상담센터', '1350']] : r.contacts;
    } else if (key === 'fine' && subtype === 'plate_seized') {
      r.label = '자동차 번호판 영치 알림(과태료 체납)';
      r.ifIgnore = '번호판을 이미 떼어 갔어요(영치). 번호판 없이 차를 몰면(운행하면) 안 돼요. 밀린 과태료를 다 내고 적힌 곳에 가면 번호판을 돌려받아요.';
      r.ifIgnoreDetail = '계속 안 내면 가산금이 붙고 차나 통장이 압류될 수 있어요. 차가 생계에 꼭 필요하면 영치를 잠시 풀어 달라고 신청할 수 있는지 물어보세요.';
      r.basis = '질서위반행위규제법 제55조(자동차 관련 과태료 체납자에 대한 자동차 등록번호판의 영치)';
    } else if (key === 'tax' && subtype === 'plate_seized' && PLATE_RELEASED_RE.test(text)) {
      r.label = '번호판 영치 해제 안내(돌려받기)';
      r.ifIgnore = '낼 돈은 없어요. 번호판을 돌려받기 전에는 차를 몰면 안 돼요. 적힌 날까지 찾으러 가세요.';
      r.ifIgnoreDetail = '';
    } else if (key === 'general' && subtype === 'labor_summons' && /사업주|대표자|귀\s*사업장|사업장\s*대표|귀사/.test(text)) {
      r.label = '고용노동청 출석 요구(사업주)';
      const said = (text.match(/(?:정당한\s*사유\s*없이\s*)?불응\s*시[^.\n]{0,40}/) || [])[0];
      r.ifIgnore = `정당한 이유 없이 나가지 않으면 ${said ? `문서에 적힌 대로 '${cleanWhat(said).replace(/[.]$/, '')}'일 수 있어요` : '사업주 말을 듣지 않고 사건이 처리될 수 있어요'}. 날짜가 어려우면 미리 담당 근로감독관에게 연락해 바꾸세요.`;
      r.ifIgnoreDetail = '출석할 때 문서에 적힌 서류(근로계약서·임금대장·출퇴근 기록 등)를 가져가세요. 근로감독관은 장부·서류를 내라고 하거나 물어볼 수 있어요.';
    }
    if (key === 'general' && subtype === 'labor_summons') r.basis = '근로기준법 제102조(근로감독관의 권한: 사업장 조사, 장부·서류 제출 요구, 심문) 등';
    if (key === 'general' && subtype === 'loan_repay' && /학자금|장학재단/.test(text)) {
      r.basis = /취업\s*후|ICL|의무\s*상환/.test(text) ? '취업 후 학자금 상환 특별법' : '한국장학재단 설립 등에 관한 법률(학자금 대출)';
      if (/연체/.test(text)) r.basis += ', 신용정보의 이용 및 보호에 관한 법률(연체 정보 등록)';
      if (!/연체/.test(text) && /자동\s*이체/.test(text)) r.ifIgnore = '빠져나가는 날 통장에 돈이 모자라면 상환금이 빠져나가지 않아 연체 이자가 붙어요. 오래 밀리면 신용에 불이익이 생길 수 있어요. 그 전에 통장 잔액을 확인하세요.';
    }
    if (key === 'general' && subtype === 'social_ins_arrears') r.basis = '고용보험 및 산업재해보상보험의 보험료징수 등에 관한 법률 제25조(연체금의 징수), 제27조(징수금의 통지 및 독촉), 제28조(징수금의 체납처분 등)';
    // 6차 심사4-7: 범칙금 통고서에 납부기한이 적혀 있으면 '안 하면'도 그 날로 말해요('받은 날부터 10일'은 덧붙임)
    if (key === 'fine' && subtype === 'penalty_ticket' && c.deadline && c.deadline.dday >= 0 && /문서에 적힌 납부기한/.test(c.deadline.note || '')) {
      const rest = r.ifIgnore.replace(/^받은 날부터 10일 안에 안 내면 20%가 더 붙어요\.\s*/, '');
      r.ifIgnore = `${fmtShort(c.deadline.date)}까지 안 내면 20%가 더 붙어요. ${rest}`;
      r.ifIgnoreDetail = ((r.ifIgnoreDetail || '') + ' 법은 통고서를 받은 날부터 10일 안에 내라고 정해요. 문서에 적힌 날짜가 더 늦으면 문서 날짜를 따르면 돼요.').trim();
    }
    return r;
  }

  /* 7차 세부 종류의 요약·할 일 */
  function special7(c) {
    const { key, subtype, deadline, amount, amounts, text, dates } = c;
    const t0 = c.t0 || dateOnly(new Date());
    const day = deadline && deadline.dday >= 0 ? fmtSmart(deadline.date, t0) : '';
    const amt = amount ? amount.text : '';
    const obj = w => josa(w, '을', '를');
    const phone = (c.phones || []).find(p => !p.mobile && !(c.ocrDoubts || []).some(o => o.text.replace(/\D/g, '') === p.number.replace(/\D/g, '')));
    const ask = phone ? `${phone.name || '보낸 곳'}(${phone.number})` : '';
    if (key === 'medical' && subtype === 'vaccination') {
      const vac = vaccineName(text) || '예방';
      const kid = /아동|아이|자녀|어린이|영유아|소아|원아/.test(text);
      const free = /무료/.test(text);
      return {
        summary: `${kid ? '아이의 ' : ''}${vac} 접종을 ${kid ? '맞힐' : '맞을'} 때가 됐다는 예방접종 안내예요.${day ? ` ${day}까지` : ''} 가까운 지정의료기관(소아청소년과 등)이나 보건소에서 ${kid ? '맞히세요' : '맞으세요'}.${free ? ' 무료예요.' : ''}`,
        actions: [`${day ? day + '까지 ' : ''}가까운 지정의료기관이나 보건소에서 ${vac} 접종을 ${kid ? '하세요' : '받으세요'}. 가기 전에 전화해 백신이 있는지 물어보세요.`,
          kid ? '아기수첩(예방접종 기록)이나 예방접종도우미 앱을 챙겨 가세요.' : '예방접종 기록을 챙겨 가세요.',
          `${kid ? '아이가' : '몸이'} 아프거나 열이 있으면 접종을 미루고 의사와 상의하세요.`,
          '궁금하면 질병관리청 콜센터(1339)에 물어보세요.']
      };
    }
    if (key === 'school' && subtype === 'daycare_fee') {
      const items = c.breakdown || [];
      const acc = (c.accounts || [])[0];
      const who = /유치원/.test(text) ? '유치원' : '어린이집';
      return {
        summary: `${who} 비용${amt ? ' ' + amt : ''}${items.length ? `(${items.map(i => i.label).join('·')} 합계)` : ''}${amt ? hasBatchim(amt) ? '을' : '를' : '을'} 내라는 안내예요.${day ? ' ' + day + '까지 내세요.' : ''}`,
        actions: [`${day ? day + '까지 ' : ''}${amt ? obj(amt) + ' ' : ''}${acc ? '아래 계좌로 ' : ''}입금하세요.`,
          acc ? `입금 계좌: ${acc.text}. 예금주가 ${who}이 맞는지 확인하세요.` : `${who}이 알려 준 계좌가 맞는지 확인하세요.`,
          /입금자\s*명/.test(text) ? '입금자 이름은 문자에 적힌 대로(아이 이름 등) 쓰세요.' : `헷갈리면 ${who}에 원래 알던 번호로 전화해 확인하세요.`,
          `형편이 어려우면 ${who}에 미리 말하고 나눠 낼 수 있는지 물어보세요.`]
      };
    }
    if (key === 'utility' && subtype === 'outage_work') {
      const water = /단수|급수|수도|수돗물|수둘|물/.test(text) && !/정전|단전/.test(text);
      const d = deadline ? deadline.date : (dates.find(x => x.dday >= 0) || {}).date;
      const when = d ? fmtSmart(d, t0) : '';
      const tr = timeRange(text);
      const area = (text.match(/(?:지역|대상\s*지역|구역|범위)\s*[:：]\s*([^\n]{2,40})/) || [])[1];
      return {
        summary: `공사 때문에 ${when ? when + ' ' : ''}${tr ? tr + '에 ' : '적힌 시간에 '}${water ? '물이 안 나온다는(단수)' : '전기·가스가 잠시 끊긴다는'} 안내예요. 요금이 밀려서가 아니에요. 낼 돈은 없어요.`,
        actions: [water ? `${when ? when + ' ' : ''}${tr ? tr.split('~')[0] + ' 전에 ' : '공사 전에 '}마실 물과 쓸 물을 미리 받아 두세요.` : `${when ? when + ' ' : ''}공사 시간에 맞춰 미리 준비해 두세요.`,
          area ? `공사 지역(${area.trim()})에 우리 집이 들어가는지 확인하세요.` : '우리 집이 공사 지역에 들어가는지 확인하세요.',
          water ? '공사가 끝난 뒤 흐린 물(탁수)이 나오면 맑아질 때까지 잠시 틀어 두세요.' : '공사가 끝난 뒤에도 안 되면 적힌 곳에 알리세요.',
          ask ? `궁금하면 ${ask}에 물어보세요.` : '궁금하면 시청·군청 상하수도 부서에 물어보세요.']
      };
    }
    if (key === 'admin' && subtype === 'farmland') {
      const end = deadline ? fmtSmart(deadline.date, t0) : '';
      const year = /1\s*년/.test(text);
      return {
        summary: `가진 농지를 ${year ? '1년 안에' : '정해진 기간 안에'}${end ? `(${end}까지)` : ''} 팔거나 넘기라는(처분) 농지 처분의무 통지예요. 바로 땅을 빼앗는 건 아니지만, 기간 안에 처분하지 않으면 처분명령이 나오고 따르지 않으면 이행강제금이 붙을 수 있어요.`,
        actions: [`${end ? end + '까지 ' : '기간 안에 '}이 농지를 어떻게 할지 정하세요. 팔거나 넘기려면(처분) 그 안에 하세요.`,
          '지금 직접 농사를 짓고 있거나 지을 거라면, 그걸 보여 줄 자료(농업경영체 등록, 농자재 영수증, 사진)를 챙겨 군청에 알리세요. 처분명령을 미뤄(유예) 받을 수 있어요.',
          `통지 내용이 사실과 다르면 ${ask || '군청 담당 부서'}에 바로 이유를 말하세요.`,
          '어려우면 대한법률구조공단(132)에 무료로 상담하세요.']
      };
    }
    if (key === 'general' && subtype === 'recovery_notice') {
      const items = (amounts || []).filter(a => /반환|추가\s*징수|환수|징수/.test(itemName(text, a.idx) + a.label));
      const total = items.reduce((s, a) => s + a.value, 0);
      const parts = items.map(a => `${itemName(text, a.idx) || a.label} ${a.text}`);
      return {
        summary: `${/구직\s*급여|실업\s*급여|고용\s*센터/.test(text) ? '실업급여 부정수급으로 ' : ''}${parts.length ? parts.join('과 ') + (parts.length > 1 ? `(합계 ${wonText(total)})` : '') + '을 ' : '돈을 '}매기기 전에 의견을 들으려는 사전통지예요. 아직 확정된 게 아니에요.${day ? ` ${day}까지 의견서를 낼 수 있어요.` : ''}`,
        actions: [`${day ? day + '까지 ' : ''}억울한 점이나 사정을 의견서로 보낸 곳에 내세요. 통장 내역·근무 기록 같은 자료를 함께 내세요.`,
          '의견을 내지 않으면 할 말이 없는 것으로 보고 그대로 결정할 수 있어요.',
          '결정(처분)이 나온 뒤에도 억울하면 처분을 안 날부터 90일 안에 심사를 청구할 수 있어요.',
          /고용|구직|실업/.test(text) ? '궁금하면 고용노동부 고객상담센터(1350)에 물어보세요.' : '어려우면 대한법률구조공단(132)에 무료로 상담하세요.']
      };
    }
    if (key === 'fine' && subtype === 'plate_seized') {
      const where = (text.match(/([가-힣]+(?:시청|구청|군청)\s*[가-힣]*과)/) || text.match(/([가-힣]+과)에\s*(?:방문|오)/) || [])[1];
      return {
        summary: `과태료가 밀려서 자동차 번호판을 이미 떼어 갔다(영치)는 알림이에요. 밀린 과태료${amt ? ' ' + obj(amt) : '를'} 내고 ${where || '적힌 곳'}에 가면 번호판을 돌려받아요.`,
        actions: [`밀린 과태료${amt ? ' ' + obj(amt) : '를'} 내세요.`, `낸 뒤 영수증과 신분증을 가지고 ${where || '적힌 곳'}에 가서 번호판을 돌려받으세요(영치 해제).`, '번호판을 돌려받기 전에는 차를 몰지 마세요(운행할 수 없어요).', '한 번에 내기 어려우면 보낸 곳에 나눠 내기를 물어보세요.']
      };
    }
    if (key === 'tax' && subtype === 'plate_seized' && PLATE_RELEASED_RE.test(text)) {
      const where = (text.match(/([가-힣]*(?:세무과|세무\s*\d과|교통과))/) || [])[1];
      return {
        summary: `밀린 세금을 다 내서 떼어 갔던 자동차 번호판을 돌려받을 수 있다는 안내예요.${day ? ' ' + day + '까지' : ''} 신분증을 가지고 ${where || '세무과'}에 가세요.`,
        actions: [`${day ? day + '까지 ' : ''}신분증을 챙겨 ${where || '세무과'}에 가서 번호판을 돌려받으세요.`, '번호판을 달기 전에는 차를 몰지 마세요.', '대신 찾으러 가려면 위임장이 필요한지 미리 물어보세요.']
      };
    }
    if (key === 'general' && subtype === 'labor_summons' && /사업주|대표자|귀\s*사업장|사업장\s*대표|귀사/.test(text)) {
      const at = deadline && deadline.dday >= 0 ? fmtSmart(deadline.date, t0) + (deadline.time ? ' ' + deadline.time : '') : '';
      const bring = (text.match(/(?:지참|준비|제출)\s*(?:서류|물)?\s*[:：]\s*([^\n]{2,60})/) || [])[1];
      const where = (text.match(/\d{1,2}:\d{2}\s*([가-힣0-9 ]{2,16}(?:실|과|팀|센터))(?:로|으로|에)/) || [])[1];
      return {
        summary: `고용노동청이 진정 사건 때문에 사업주에게 나오라는 출석 요구예요. ${at ? at + '에 ' : ''}${where ? where + '에 ' : ''}가야 해요.`,
        actions: [`${at ? at + '에 ' : '적힌 날짜에 '}${where || '고용노동청'}에 가세요. 대표가 못 가면 위임장을 가진 사람이 가도 되는지 미리 물어보세요.`,
          bring ? `문서에 적힌 서류를 챙기세요: ${bring.trim()}.` : '근로계약서·임금대장·출퇴근 기록처럼 문서에 적힌 서류를 챙기세요.',
          '그날 못 가면 미리 담당 근로감독관에게 전화해 날짜를 바꾸세요.',
          '궁금하면 고용노동부 고객상담센터(1350)나 노무사에게 물어보세요.']
      };
    }
    return null;
  }

  /* 결과를 다 만든 뒤에 덧붙이는 7차 정리: 내역·계좌·여러 할 일·사진 글자 의심·종류를 모를 때의 요약 */
  function post7(result, c) {
    const { key, subtype, text, amount, amounts, opts } = c;
    const t0 = c.t0;
    // 금액 내역(합계 = 항목들의 합)
    result.amountBreakdown = c.breakdown || [];
    if (result.amountBreakdown.length && result.amount && !/합계/.test(result.amount.label)) {
      result.amount.label = (result.direction === 'pay' && result.amount.label === '금액' ? '내야 할 돈' : result.amount.label) + '(합계)';
      // 합계 옆에 내역을 한 줄로(일반인 A2: 128만 원 안에 가산세 16만 원)
      const line = result.amountBreakdown.map(b => `${b.label} ${b.text}`).join(' + ');
      result.amountNote = `${result.amount.text} = ${line}`;
      if (result.summary.includes(result.amount.text) && !result.summary.includes(line) && key !== 'school' && result.amountBreakdown.length <= 3) result.summary = result.summary.replace(result.amount.text, `${result.amount.text}(${line})`);
    }
    // 지급명령: 원금 + 지연손해금(이율) + 독촉절차비용, 이의신청서 낼 곳
    if (key === 'court' && (subtype === 'payment_order' || subtype === 'recommendation')) {
      const near = (a, re) => re.test(text.slice(Math.max(0, a.idx - 20), a.idx + 60));
      const costA = a => a.label === '절차 비용' || /(?:소송|독촉|신청|절차)\s*비용\s*$/.test(text.slice(Math.max(0, a.idx - 14), a.idx).trim());
      const principal = amounts.find(a => a.label === '청구하는 돈') || amounts.find(a => !costA(a) && near(a, /지급하라|갚으라|청구/));
      const cost = amounts.find(costA);
      const rate = text.match(/연\s*(\d+(?:\.\d+)?)\s*%[^.\n]{0,30}(?:지연\s*손해금|이자|계산한\s*(?:돈|금원|금액))|(?:지연\s*손해금|이자)[^.\n]{0,20}연\s*(\d+(?:\.\d+)?)\s*%/);
      // 8차(일반인 B1): '신청비용'·'독촉비용'도 같은 절차 비용이에요(문서에 적힌 이름 그대로 보여 줘요)
      const costName = (text.match(/(독촉\s*절차\s*비용|신청\s*비용|독촉\s*비용|소송\s*비용|절차\s*비용)/) || ['독촉절차비용'])[0].replace(/\s+/g, '');
      const court = (text.match(/([가-힣]+(?:지방법원|가정법원)(?:\s*[가-힣]+지원)?)/) || [])[1];
      const bd = [];
      if (principal) bd.push({ label: '원금', value: principal.value, text: principal.text });
      if (rate) bd.push({ label: '지연손해금', value: null, text: `연 ${rate[1] || rate[2]}%(다 갚는 날까지 날마다 붙어요)` });
      if (cost) bd.push({ label: costName, value: cost.value, text: cost.text });
      if (bd.length >= 2) {
        result.amountBreakdown = bd;
        result.amountNote = `${principal ? `원금 ${principal.text}에 ` : ''}${jo([rate ? `연 ${rate[1] || rate[2]}% 지연손해금` : '', cost ? `${costName} ${cost.text}` : ''].filter(Boolean).join('과 '), '이')} 더해져요. 실제로 내라는 돈은 원금보다 많아요.`;
        result.summary = result.summary.replace(/\s+$/, '') + ' ' + result.amountNote;
      }
      const doc = subtype === 'recommendation' ? '결정서' : '명령';
      const where = court ? `이의신청서는 이 ${doc}를 보낸 ${court}에 내세요. 직접 가거나 우편으로 내고, 전자소송(ecfs.scourt.go.kr)으로도 낼 수 있어요.` : `이의신청서는 이 ${doc}를 보낸 법원에 내세요. 전자소송(ecfs.scourt.go.kr)으로도 낼 수 있어요.`;
      if (!result.actions.some(a => /이의신청서는 이/.test(a))) result.actions.splice(Math.min(2, result.actions.length), 0, where);
      result.filingPlace = court || '';
    }
    // 반환명령·추가징수 사전통지: 금액은 '매기려는 돈(아직 확정 아님)'의 합계와 내역
    if (key === 'general' && subtype === 'recovery_notice') {
      const items = amounts.filter(a => /반환|추가\s*징수|환수|징수/.test(itemName(text, a.idx) + a.label)).map(a => ({ label: itemName(text, a.idx) || a.label, value: a.value, text: a.text }));
      if (items.length) {
        const total = items.reduce((x, a) => x + a.value, 0);
        result.amount = { value: total, text: wonText(total), label: '매기려는 돈(아직 확정 아님)' + (items.length > 1 ? '(합계)' : '') };
        if (items.length > 1) result.amountBreakdown = items;
      }
      if (result.deadline && !/의견/.test(result.deadline.label)) result.deadline.label = '의견 내기 마감';
    }
    // 입금 계좌(사기 신호가 없을 때만 보여 줘요. 사기 의심 문서의 계좌는 '보내지 마세요' 대상이에요)
    result.accounts = result.scam.level === 'low' ? (c.accounts || []) : [];
    if (result.accounts.length && result.direction === 'pay' && !result.actions.some(a => /입금 계좌:/.test(a))) {
      const acc = result.accounts[0];
      result.actions.splice(1, 0, `입금 계좌: ${acc.text}. ${acc.holder ? '예금주가 보낸 곳과 같은지 확인하세요.' : '예금주가 누구인지 확인한 뒤 보내세요.'}`);
    }
    // 집 계약: 금액 칸은 '올리자는 월세'(관리비 같은 다른 금액이 아니라), 관리비 변동은 따로
    if (key === 'lease' && result.increase) {
      const inc = result.increase;
      result.amount = { value: inc.to, text: inc.toText, label: `올리자는 ${inc.what}(지금 ${inc.fromText})` };
      const other = [];
      const re = /(관리비|주차비|공과금)[^.\n\d]{0,10}((?:\d[\d,]*\s*(?:만|천)?\s*)+)\s*원?\s*(?:에서|→|->)\s*((?:\d[\d,]*\s*(?:만|천)?\s*)+)\s*원/g;
      let m;
      while ((m = re.exec(text))) {
        const from = parseKoreanNumber(m[2]), to = parseKoreanNumber(m[3]);
        if (from && to && to !== from) other.push({ what: m[1], from, to, fromText: wonText(from), toText: wonText(to) });
      }
      if (other.length) {
        result.otherChanges = other;
        result.actions.push(`${other.map(o => `${o.what}도 ${o.fromText}에서 ${jo(o.toText, '으로')} 바뀐대요`).join(', ')}. ${other[0].what}는 월세와 따로 적혀 있어요. 무엇이 늘었는지 내역을 물어보세요.`);
      }
      if (inc.overCap && /5%를 넘어요/.test(result.summary) && !/새로 계약/.test(result.summary)) result.summary = result.summary.replace('5%를 넘어요.', '5%를 넘어요. 5% 상한은 지금 계약을 이어 갈 때(갱신·갱신요구권) 적용돼요. 새로 계약을 맺으면 적용되지 않아요.');
    }
    // 국세(부가가치세·종합소득세)에는 위택스(지방세)를 말하지 않아요(일반인 A2)
    if (key === 'tax' && /국세|국세청|홈택스|종합소득세|부가가치세|양도소득세|상속세|증여세|세무서/.test(text) && !/지방세|위택스|자동차세|재산세|주민세|지방소득세|구청|시청|군청/.test(text)) {
      const fix = v => typeof v === 'string' ? v.replace(/위택스·홈택스|홈택스·위택스/g, '홈택스·손택스').replace(/위택스(?:나|이나)\s*/g, '홈택스나 ').replace(/위택스/g, '홈택스') : v;
      result.summary = fix(result.summary); result.actions = result.actions.map(fix); result.ifIgnore = fix(result.ifIgnore); result.caution = fix(result.caution);
      if (result.scam.advice) result.scam.advice = fix(result.scam.advice);
    }
    // 어린이집·유치원 문서에는 '학교'라고 하지 않아요(일반인 B2)
    if (key === 'school' && /어린이집|유치원/.test(text) && !/학교/.test(text)) {
      const who = /유치원/.test(text) ? '유치원' : '어린이집';
      const fix = v => typeof v === 'string' ? v.replace(/학교·어린이집|학교나 어린이집/g, who).replace(/스쿨뱅킹이나 학교가 알려 준 계좌/g, `${who}이 알려 준 계좌`).replace(/담임 선생님이나 (?:학교 )?행정실/g, `${who} 선생님`).replace(/학교/g, who) : v;
      result.summary = fix(result.summary); result.actions = result.actions.map(fix); result.ifIgnore = fix(result.ifIgnore); result.caution = fix(result.caution);
      if (result.scam.advice) result.scam.advice = fix(result.scam.advice);
    }
    // 여러 할 일(날짜별)
    result.asks = c.asks || [];
    const many = result.asks.filter(a => a.iso).length >= 2;
    const generic = (key === 'general' && !subtype) || (key === 'admin' && !subtype) || (key === 'school' && subtype !== 'daycare_fee');
    if (generic && result.asks.length && result.scam.level === 'low' && (many || key !== 'school')) {
      const dated = result.asks.filter(a => a.iso), bring = result.asks.filter(a => a.kind === 'bring'), todo = result.asks.filter(a => a.kind === 'do');
      const list = dated.slice(0, 5).concat(bring.slice(0, 1), todo.slice(0, 2)).map(a => a.text.replace(/[.\s]+$/, '') + '.');
      // 사진에서 잘못 읽은 듯한 번호(ocrDoubts)는 '물어보세요' 줄에 쓰지 않아요
      const badNum = new Set((c.ocrDoubts || []).map(o => o.text.replace(/\D/g, '')));
      const helpPhone = (c.phones || []).find(p => !p.mobile && !badNum.has(String(p.number).replace(/\D/g, '')));
      const helpTail = helpPhone ? `모르는 건 ${helpPhone.name || '보낸 곳'}(${helpPhone.number})에 물어보세요.` : '모르는 건 보낸 곳에 물어보세요.';
      result.actions = list.concat([helpTail]).slice(0, 7);
      const first = result.asks.find(a => a.iso && a.dday >= 0) || result.asks[0];
      result.summary = result.summary.replace(/\s*\S+\s*\S+까지 할 일이 있는지 확인하세요\./, '');
      if (many) result.summary = result.summary.replace(/\s*$/, '') + ` 날짜가 다른 할 일이 ${dated.length}가지 있어요. 가장 먼저 챙길 것: ${first.dateText}, ${first.what.replace(/[.\s]+$/, '')}.`;
      else {
        const one = ` 할 일: ${first.text.replace(/[.\s]+$/, '')}.`;
        result.summary = /\S+까지 할 일이 있는지 확인하세요\./.test(result.summary) ? result.summary.replace(/\s*\S+\s*\S+까지 할 일이 있는지 확인하세요\./, one) : /할 일:/.test(result.summary) ? result.summary : result.summary.replace(/\s*$/, '') + one;
      }
    }
    // 종류를 몰라도 할 일·날짜·금액은 말해요("누가 보냈는지 확인하세요"로만 끝내지 않아요)
    if (key === 'general' && !subtype && !result.asks.length && result.actions[0] === TYPES.general.defaultActions[0]) {
      const d = result.deadline, a = result.amount;
      const acts = [];
      if (d) acts.push(`${d.text}${d.label && /마감/.test(d.label) ? '까지' : ''} 해야 할 일이 있는지 확인하세요(문서에 적힌 날짜예요).`);
      if (a) acts.push(`문서에 ${a.text}이 적혀 있어요. 내야 하는 돈인지 받는 돈인지 보낸 곳에 확인하세요.`);
      for (const p of (result.plainSentences || []).slice(0, 2)) acts.push(p.to);
      if (acts.length) result.actions = acts.concat(['모르는 건 보낸 곳 대표번호로 물어보세요.']).slice(0, 5);
    }
    // 사진 글자 읽기에서 잘못 읽은 듯한 번호·금액·날짜(일반인 B5: 061-860-0000 이 01-860-0000 으로)
    result.ocr = !!(opts && opts.ocr);
    result.ocrDoubts = c.ocrDoubts || [];
    if (result.ocrDoubts.length) {
      const bad = new Set(result.ocrDoubts.map(o => o.text.replace(/\D/g, '')));
      result.contacts = result.contacts.map(ct => bad.has(String(ct.number).replace(/\D/g, '')) ? Object.assign({}, ct, { doubt: true, name: `${ct.name || '문서에 적힌 번호'}(사진에서 읽은 번호가 이상해요. 종이에서 다시 확인하세요)` }) : ct);
      const w = `사진에서 읽은 글자 중 ${result.ocrDoubts.map(o => o.text).slice(0, 3).join(', ')}${result.ocrDoubts.length > 3 ? ' 등' : ''}이 잘못 읽혔을 수 있어요. 종이와 견주어 고친 뒤 다시 풀어 보세요.`;
      result.warnings.unshift(w);
      result.caution = result.caution ? `${w} ${result.caution}` : w;
    }
    // 사진에서 읽은 글이면 꼭 맞춰 볼 숫자(전화·금액·날짜)를 따로 줘요
    if (result.ocr) {
      result.ocrCheck = [].concat(
        result.deadline ? [{ kind: 'date', text: result.deadline.text }] : [],
        result.amount ? [{ kind: 'amount', text: result.amount.text }] : [],
        (c.phones || []).slice(0, 3).map(p => ({ kind: 'phone', text: p.number }))
      );
    }
    return result;
  }

  /* ---------- 8차(일반인 평가단 2차 A조·B조 10명) ----------
   * 평가단이 새로 넣은 문서에서 '첫 금액·첫 날짜'를 잡는 규칙이 틀렸어요(취소분 38만 원, 급식비 하루치 3,500원, 단축수업 시작일 12/8).
   * 낱말 하나로 종류를 정하던 규칙(보증금 → 지원 신청, 구직급여 → 실업인정, 바우처 → 돌려받는 돈)도 고쳤어요.
   * 여기서는 새 세부 종류의 마감·금액(pre8), 이름·안 하면·근거(refine8), 요약·할 일(special8), 마지막 정리(post8)를 해요.
   * 숫자·날짜는 모두 원문에서 뽑은 것만 써요. */
  const VIOLATION_RE = /위반\s*(?:내용|사항|사실)\s*[:：]\s*([^\n]{2,80})/;
  function violationOf(text) {
    const m = text.match(VIOLATION_RE);
    if (!m) return '';
    return m[1].replace(/\s*\((?:[^()]*(?:법|조|\d{4}\s*[.\-]))[^()]*\)/g, '').replace(/\s*[.,]\s*$/, '').trim();
  }
  function violationPlain(v, text) {
    if (/정기\s*검사|종합\s*검사/.test(v + text) && /미이행|미수검|안\s*받|경과/.test(v + text)) return '자동차 정기검사를 기간 안에 받지 않아서';
    if (/건강\s*진단/.test(v) && /미실시|미이행|안\s*받|미필/.test(v)) return '종사자 건강진단을 받지 않아서';
    return v ? `'${v}' 때문에` : '';
  }
  // 날짜 글자(12/5, 12월 7일) 바로 뒤의 날짜를 찾아요
  function dateAfter(text, re, dates) {
    const m = text.match(re);
    if (!m) return null;
    const at = m.index + m[0].length;
    return dates.find(d => d.idx >= at && d.idx - at <= 6) || null;
  }
  function pre8(c) {
    const { key, subtype, text, dates, amounts, t0 } = c;
    const out = {};
    const ev = (d, label, extra) => d ? Object.assign({ date: d.date, dday: d.dday, label, time: d.time || '' }, extra || {}) : null;
    if (key === 'notice' && subtype === 'settlement') {
      const sales = amounts.find(a => a.label === '매출') || amounts.find(a => /매출/.test(itemName(text, a.idx)));
      const fee = amounts.find(a => a.label === '수수료') || amounts.find(a => /수수료/.test(itemName(text, a.idx)));
      const cancel = amounts.find(a => a.label === '빠지는 돈(취소·상계)');
      const pay = dateAfter(text, /입금\s*(?:예정\s*)?(?:일|날)?\s*[:：]?\s*/, dates) || dates.find(d => d.dday >= 0 && /입금|지급/.test(text.slice(d.idx + d.len, d.idx + d.len + 10)));
      const cancelDay = cancel ? dates.find(d => d.idx > cancel.idx && d.idx - cancel.idx < 30) : null;
      const saleDay = sales ? dates.filter(d => d.idx < sales.idx && sales.idx - d.idx < 20).pop() : null;
      const net = sales && fee && fee.value < sales.value ? sales.value - fee.value : 0;
      out.settle = { sales, fee, cancel, pay, cancelDay, saleDay, net };
      if (sales) out.amount = net ? { value: net, text: wonText(net), label: '들어올 돈(매출 - 수수료)', raw: '' } : { value: sales.value, text: sales.text, label: '매출(수수료 빼기 전)', raw: '' };
      else out.amount = null;
      if (pay) out.deadline = ev(pay, '돈 들어오는 날');
    }
    if (key === 'lease' && subtype === 'deposit_return') {
      const dep = amounts.find(a => a.label === '보증금') || amounts.find(a => /보증금/.test(text.slice(Math.max(0, a.idx - 12), a.idx)));
      const ded = amounts.filter(a => a !== dep && /원상\s*복구|공제|청소|수리|도배|장판|관리비/.test(text.slice(Math.max(0, a.idx - 16), a.idx + a.raw.length + 20)));
      const dedSum = ded.reduce((x, a) => x + a.value, 0);
      const moveOut = dates.find(d => /퇴실|퇴거|이사|집을\s*비우/.test(text.slice(Math.max(0, d.idx - 12), d.idx + d.len + 14)) && d.dday >= 0);
      const delay = (text.match(/(\d+\s*~\s*\d+\s*(?:주|일|개월)|\d+\s*(?:주|일|개월))\s*(?:정도\s*)?(?:늦어|지연)/) || [])[1];
      out.deposit = { dep, ded, dedSum, moveOut, delay: delay ? delay.replace(/\s+/g, '') : (/늦어|지연/.test(text) ? '조금' : '') };
      if (dep) out.amount = dedSum && dedSum < dep.value ? { value: dep.value - dedSum, text: wonText(dep.value - dedSum), label: `돌려받을 보증금(${dep.text} - 공제 ${wonText(dedSum)})`, raw: '' } : { value: dep.value, text: dep.text, label: '돌려받을 보증금', raw: '' };
      out.deadline = moveOut ? ev(moveOut, '퇴실하는 날') : null;
    }
    if (key === 'general' && subtype === 'rejob_report' && c.deadline) out.deadline = Object.assign({}, c.deadline, { label: '입력 마감' });
    if (key === 'admin' && subtype === 'benefit_apply' && c.deadline) out.deadline = Object.assign({}, c.deadline, { label: /갱신/.test(text) ? '갱신 신청 마감' : '신청 마감' });
    if (key === 'checkup' && subtype === 'infant' && c.deadline) out.deadline = Object.assign({}, c.deadline, { label: '검진 마감' });
    // 농지 처분의무: '통지를 받은 날부터 1년 이내'(날짜가 없으면 받은 날부터 세요)
    if (key === 'admin' && subtype === 'farmland' && !c.deadline) {
      const y = text.match(/(?:받은|통지\s*받은|통지를\s*받은)\s*날(?:로)?부터\s*(\d+)\s*년\s*(?:이내|안에|내)/) || text.match(/(\d+)\s*년\s*(?:이내|안에|내)/);
      if (y) out.relativeDeadline = { days: null, months: +y[1] * 12, from: '통지를 받은 날', text: `통지를 받은 날부터 ${y[1]}년 안` };
    }
    // 집주인이 지금 월세 없이 '60만 원으로 올리겠다'고만 한 글
    if (key === 'lease') {
      const m = text.match(/(월세|차임|보증금|전세금|관리비)(?:를|을)?\s*((?:\d[\d,]*\s*(?:억|천만|백만|만|천)?\s*)+)\s*원\s*(?:으로|로)\s*(?:인상|증액|올리|올려|올립|올릴|조정)/);
      if (m && !findIncrease(text)) {
        const to = parseKoreanNumber(m[2]);
        const from = (text.match(/(?:\d{1,2}|다음|내년)\s*월\s*(?:부터|분부터)|다음\s*(?:달|계약)부터|내년부터/) || [])[0];
        if (to >= 10000) out.raiseTo = { what: /차임/.test(m[1]) ? '월세' : m[1], to, toText: wonText(to), from: from ? from.replace(/\s+/g, ' ').replace(/분부터$/, '부터') : '' };
      }
      out.replyBy = (text.match(/(이번\s*주\s*(?:안에|안으로|까지|중에?|내)|금주\s*(?:내|중)|\d+\s*일\s*(?:안에|이내|내))/) || [])[1] || '';
      if (out.replyBy) out.replyBy = out.replyBy.replace(/\s+/g, ' ').replace(/이내|내$/, '안에').replace(/안으로$/, '안에').replace(/중에?$/, '안에');
    }
    if (key === 'fine') out.violation = violationOf(text);
    return out;
  }
  function refine8(key, subtype, text, r, c) {
    const lay2 = c.lay2 || {};
    if (key === 'notice' && subtype === 'settlement') {
      r.label = '카드 매출 정산 안내(가게로 들어올 돈)';
      r.ifIgnore = '따로 할 일은 없어요. 들어온 금액이 정산 내역과 맞는지 확인하세요. 취소분은 다음 정산 금액에서 빠져요.';
      r.basis = '';
    } else if (key === 'lease' && subtype === 'deposit_return') {
      r.label = '퇴실·보증금 반환 안내';
      r.ifIgnore = '공제(빼는 돈)의 근거를 확인하지 않으면 적힌 금액이 그대로 빠져요. 약속한 날에 보증금을 못 받으면 대한법률구조공단(132)에 상담하고, 이사 전에 임차권등기명령을 신청할 수 있어요.';
      r.ifIgnoreDetail = '집이 오래 써서 자연스럽게 낡은 것(도배 색 바램 등)은 세입자가 고쳐 줄 의무가 없어요. 세입자가 망가뜨린 것만 원래대로 해 놓으면 돼요.';
      r.basis = '민법 제615조·제654조(임차인의 원상회복 의무), 주택임대차보호법 제3조의3(임차권등기명령)';
      r.contacts = [['대한법률구조공단(무료 법률상담)', '132']];
    } else if (key === 'general' && subtype === 'rejob_report') {
      r.label = '재취업활동(구직활동) 내역 입력 안내';
      const said = (text.match(/(?:미입력|입력하지\s*않|미제출|제출하지\s*않|보고하지\s*않)[^.\n]{0,40}/) || [])[0];
      r.ifIgnore = said ? `${cleanWhat(said).replace(/[.]$/, '')}. 그러면 그동안의 구직급여가 늦게 나오거나 못 받을 수 있어요.` : '내역을 입력하지 않으면 구직급여(실업급여)가 늦게 나오거나 못 받을 수 있어요.';
      r.ifIgnoreDetail = '';
      r.basis = '고용보험법 제44조(실업의 인정), 같은 법 시행규칙(재취업활동 인정)';
      r.contacts = [['고용노동부 고객상담센터', '1350']];
    } else if (key === 'checkup' && subtype === 'infant') {
      r.label = '영유아 건강검진 안내';
      r.ifIgnore = '검진 기간이 지나면 이번 차수 무료 검진을 받을 수 없어요. 영유아 검진은 아이 월령마다 받을 때가 정해져 있어서, 놓치면 다음 차수를 기다려야 해요.';
      r.ifIgnoreDetail = '';
      r.basis = '국민건강보험법 제52조(건강검진), 영유아 건강검진 실시기준';
    } else if (key === 'admin' && subtype === 'benefit_apply') {
      const what = benefitName(text);
      const renew = /갱신/.test(text);
      r.label = renew ? `${what} 자격 갱신 안내` : `${what} 신청 안내`;
      const said = (text.match(/(?:기한\s*내\s*)?(?:미신청\s*시|신청하지\s*(?:않으면|아니하면|않을\s*경우)|갱신하지\s*(?:않으면|않을\s*경우))[^.\n]{0,80}/) || [])[0];
      r.ifIgnore = said ? cleanWhat(said).replace(/[.\s]*$/, '.') : renew ? '기한까지 갱신하지 않으면 지원이 끊길 수 있어요.' : '기한까지 신청하지 않으면 받을 수 없어요.';
      r.ifIgnoreDetail = '';
      r.basis = /직불금|직접\s*지불금/.test(text) ? '농업·농촌 공익기능 증진 직접지불제도 운영에 관한 법률' : /보육료|아이\s*행복\s*카드/.test(text) ? '영유아보육법 제34조(무상보육)' : r.basis;
    } else if (key === 'fine' && c.stage === 'notice' && !/20\s*%|자진\s*납부|자진납부/.test(text)) {
      // 문서에 20% 감경이 적혀 있지 않으면 '20%'를 말하지 않아요(일반인 A2: 위생점검 통보)
      const dl = c.deadline && c.deadline.dday >= 0 ? fmtShort(c.deadline.date) + '까지' : '의견 마감일까지';
      const fix = /시정|증빙/.test(text) && /감경|줄/.test(text);
      r.ifIgnore = `${dl} 의견을 내지 않으면 과태료가 그대로 정해져요.${fix ? ' 문서에는 위반을 고치고 증빙을 내면 과태료가 줄어들 수 있다고 적혀 있어요.' : ''} 정해진 뒤에도 안 내면 돈이 더 붙어요.`;
      r.ifIgnoreDetail = '과태료가 정해진 뒤에도 억울하면 통지를 받은 날부터 60일 안에 이의를 낼 수 있어요. 정해진 뒤 안 내면 3%가 더 붙고, 한 달마다 1.2%씩 최대 60개월 동안 더 붙어요.';
    }
    if (key === 'fine' && /정기\s*검사/.test(text) && /미이행|미수검|안\s*받/.test(text)) {
      r.ifIgnore = '검사를 계속 받지 않으면 과태료가 늘어나고, 문서에 적힌 대로 번호판이 영치될 수 있어요. ' + r.ifIgnore;
      r.basis = '자동차관리법 제43조(자동차 검사), 제84조(과태료)';
    }
    return r;
  }
  function benefitName(text) {
    const m = text.match(/보육료\s*바우처|아이\s*행복\s*카드|공익\s*직불금|공익직불금|직불금|직접\s*지불금|아동\s*수당|부모\s*급여|에너지\s*바우처|보육료|바우처/);
    return m ? m[0].replace(/\s+/g, ' ') : '지원';
  }
  function infantInfo(text) {
    const nm = text.match(/([가-힣]{2,4})\s*\(\s*(만\s*\d+\s*세|\d+\s*개월)\s*\)/) || text.match(/([가-힣]{2,4})\s*(?:아동|어린이|영유아)(?:의|은|는)?\s/);
    let name = nm ? nm[1] : '';
    if (/영유아|아동|어린이|검진|대상/.test(name)) name = '';
    if (name.length === 3) name = name.slice(1);   // 성은 빼고 이름만(서준)
    const age = nm && nm[2] ? nm[2].replace(/\s+/g, ' ') : ((text.match(/만\s*\d+\s*세/) || [])[0] || '').replace(/\s+/g, ' ');
    const months = ((text.match(/(\d+\s*[~∼\-]\s*\d+\s*개월)/) || [])[1] || '').replace(/\s+/g, '').replace(/[∼\-]/, '~');
    const round = ((text.match(/(\d+\s*차)\s*\)?/) || [])[1] || '').replace(/\s+/g, '');
    return { name, age, months, round };
  }
  function special8(c) {
    const { key, subtype, deadline, amount, text, dates } = c;
    const lay2 = c.lay2 || {};
    const t0 = c.t0 || dateOnly(new Date());
    const day = deadline && deadline.dday >= 0 ? fmtSmart(deadline.date, t0) : '';
    const amt = amount ? amount.text : '';
    const phone = (c.phones || []).find(p => !p.mobile);
    const ask = phone ? `${phone.name || '보낸 곳'}(${phone.number})` : '';
    if (key === 'notice' && subtype === 'settlement' && lay2.settle) {
      const s = lay2.settle;
      const d = x => x ? fmtSmart(x.date, t0) : '';
      const head = s.sales
        ? `${s.saleDay ? d(s.saleDay) + ' ' : ''}매출 ${s.sales.text}${s.fee ? `에서 수수료 ${jo(s.fee.text, '을')} 뺀 ${jo(wonText(s.net || s.sales.value), '이')}` : jo('', '이')}${s.pay ? ` ${d(s.pay)}에` : ''} 들어올 예정이에요.`
        : '정산 금액은 문서에서 찾지 못했어요.';
      return {
        summary: `카드 매출 정산 안내예요(가게로 들어올 돈). ${head}${s.cancel ? ` 취소분 ${jo(s.cancel.text, '은')} ${s.cancelDay ? d(s.cancelDay) + ' ' : '다음 '}정산 때 빠져요(상계).` : ''}`,
        actions: [`${s.pay ? d(s.pay) + '에 ' : ''}${s.sales ? jo(wonText(s.net || s.sales.value), '이') + ' ' : '정산 금액이 '}통장에 들어왔는지 확인하세요.`,
          s.cancel ? `취소분 ${jo(s.cancel.text, '은')} ${s.cancelDay ? d(s.cancelDay) + ' ' : '다음 '}정산 금액에서 빠져요. 그날 들어오는 돈이 그만큼 적을 수 있어요.` : '',
          `금액이 이상하면 카드사 가맹점 고객센터${phone ? `(${phone.number})` : ''}에 물어보세요.`,
          '문자 속 링크로 로그인하지 말고, 카드사 가맹점 앱이나 누리집에서 확인하세요.'].filter(Boolean)
      };
    }
    if (key === 'lease' && subtype === 'deposit_return' && lay2.deposit) {
      const p = lay2.deposit;
      const ded = p.ded.map(a => `${itemName(text, a.idx) || '공제'} ${a.text}`).join(', ');
      return {
        summary: `퇴실과 보증금 반환 안내예요. ${p.dep ? `보증금 ${p.dep.text}` : '보증금'}${p.dedSum ? `에서 ${ded}(공제)를 빼고 ${p.dep && p.dedSum < p.dep.value ? jo(wonText(p.dep.value - p.dedSum), '을') + ' ' : ''}` : '을 '}돌려준다고 해요.${p.moveOut ? ` 퇴실하는 날은 ${fmtSmart(p.moveOut.date, t0)}이에요.` : ''}${p.delay ? ` 다만 돌려받는 날이 ${p.delay === '조금' ? '' : p.delay + ' '}늦어질 수 있대요.` : ''}`.replace(/\s{2,}/g, ' '),
        actions: ['보증금을 언제, 어느 계좌로 돌려주는지 날짜를 문자로 받아 두세요. 기록이 남아요.',
          p.dedSum ? `빼는 돈(${ded})의 근거(수리 내역·견적서·사진)를 달라고 하세요. 오래 써서 자연스럽게 낡은 것은 세입자가 물어 주지 않아도 돼요.` : '빼는 돈(공제)이 있는지, 있으면 근거(내역·사진)를 달라고 하세요.',
          /영수증|정산/.test(text) ? '퇴실 날 관리비·공과금 정산 영수증을 챙기고, 집 상태를 사진으로 남겨 두세요.' : '퇴실 날 집 상태를 사진으로 남겨 두세요.',
          '약속한 날에 못 받으면 대한법률구조공단(132)에 상담하세요. 보증금을 받기 전에 주소를 옮겨야 하면 먼저 임차권등기명령을 신청하세요.']
      };
    }
    if (key === 'lease' && !c.increase && lay2.raiseTo) {
      const r = lay2.raiseTo, by = lay2.replyBy || (day ? day + '까지' : '');
      return {
        summary: `집주인이 ${r.from ? r.from + ' ' : ''}${jo(r.what, '를')} ${jo(r.toText, '으로')} 올리겠다는 안내예요. 지금 ${r.what}가 적혀 있지 않아 얼마나 오르는지는 이 글만으로 알 수 없어요.${by ? ` ${by} 답하라고 해요.` : ''}`,
        actions: [`지금 ${r.what}가 얼마인지 계약서에서 확인하고, 얼마(몇 %) 오르는지 계산해 보세요. 계약을 이어 가면서(갱신) 올리는 거라면 5%까지만 올릴 수 있어요.`,
          `${by ? by + ' ' : ''}집주인에게 답하세요. 이의가 있으면 문자로 보내면 기록이 남아요.`,
          '계약이 언제 끝나는지 확인하세요. 계약 기간 중에는 집주인 마음대로 올릴 수 없어요.',
          '헷갈리면 대한법률구조공단(132)에 무료로 물어보세요.']
      };
    }
    if (key === 'general' && subtype === 'rejob_report') {
      const online = /고용\s*24|온라인|워크넷|인터넷|모바일/.test(text);
      const where = online ? '고용24(온라인)에서' : '적힌 방법으로';
      const limit = /지급[^.\n]{0,10}(?:제한|중지|어렵|안\s*됩)/.test(text);
      return {
        summary: `구직급여(실업급여)를 계속 받으려면 재취업활동 내역을 입력(보고)하라는 안내예요.${day ? ` ${day}까지 ${where} 입력하세요.` : ` ${where} 입력하세요.`}${limit ? ' 입력하지 않으면 구직급여 지급이 제한될 수 있어요.' : ''}`,
        actions: [`${day ? day + '까지 ' : ''}${where} 재취업활동 내역을 입력하세요.`,
          '입력할 활동(입사 지원·면접·교육 등)의 날짜와 회사·기관 이름을 미리 적어 두세요.',
          '입력 방법을 모르면 고용센터에 물어보세요. 고용노동부 고객상담센터(1350)에서도 알려 줘요.']
      };
    }
    if (key === 'checkup' && subtype === 'infant') {
      const k = infantInfo(text);
      const who = k.name ? `${k.name}${k.age ? `(${k.age})` : ''}의` : k.age ? `아이(${k.age})의` : '아이의';
      return {
        summary: `${who} 영유아 건강검진${k.round ? `(${k.round})` : ''} 안내예요.${k.months ? ` 이번 검진은 ${k.months} 아이가 받아요.` : ''}${day ? ` ${day}까지 영유아검진기관에 예약하고 다녀오세요.` : ''}${/무료/.test(text) ? ' 검진비는 무료예요.' : ''}`,
        actions: [`${day ? day + '까지 ' : ''}가까운 영유아검진기관에 전화로 예약하세요.`,
          /문진표/.test(text) ? '문진표를 미리 써 가면 빨라요(문서에 적힌 곳에서 쓸 수 있어요).' : '아이 발달에 대해 궁금한 점을 미리 적어 가세요.',
          '아기수첩(육아수첩)을 챙겨 아이와 함께 가세요.',
          '궁금하면 국민건강보험공단(1577-1000)에 물어보세요.']
      };
    }
    if (key === 'admin' && subtype === 'benefit_apply') {
      const what = benefitName(text), renew = /갱신/.test(text);
      const where0 = (text.match(/(복지로(?:\s*누리집)?(?:\s*(?:또는|이나|나|및)\s*(?:읍·면·동\s*)?(?:주민센터|행정복지센터))?|(?:주소지\s*)?읍·?면\s*(?:사무소|주민센터)|(?:읍·면·동\s*)?(?:주민센터|행정복지센터)|정부24)/) || [])[0];
      const where = where0 ? where0.replace(/\s*(?:또는|및)\s*/, '이나 ') : '';
      const bring = (text.match(/([^\n.]{2,40}?)(?:을|를)\s*(?:지참|챙기|가져)/) || [])[1];
      return {
        summary: `${renew ? `${what} 지원을 계속 받으려면 ${day ? day + '까지 ' : ''}${where ? where + '에서 ' : ''}자격 갱신 신청을 하라는 안내예요.` : `${jo(what, '을')} 받으려면 ${day ? day + '까지 ' : ''}${where ? where + '에서 ' : ''}신청하라는 안내예요.`} 돌려받는 돈이 아니라, 신청해야 받는 지원이에요.`,
        actions: [`${day ? day + '까지 ' : ''}${where || '문서에 적힌 곳'}에서 ${renew ? '자격 갱신 ' : ''}신청하세요.`,
          bring ? `챙길 것: ${bring.replace(/^\s*(?:신청\s*시\s*)?/, '').trim()}.` : '',
          '신청은 문서에 적힌 창구나 공식 누리집(복지로·정부24)에서만 하세요. 문자 속 링크에 계좌번호를 넣지 마세요.',
          ask ? `궁금하면 ${ask}에 물어보세요.` : '궁금하면 주민센터나 정부민원안내콜센터(110)에 물어보세요.'].filter(Boolean)
      };
    }
    if (key === 'fine' && lay2.violation && (c.stage === 'notice' || c.stage === 'bill')) {
      const v = lay2.violation, vp = violationPlain(v, text);
      const find = l => (c.amounts || []).find(a => a.label === l);
      const full = find('과태료') || amount;
      const cut = find('미리 내면 깎인 금액');
      const insp = /정기\s*검사|종합\s*검사/.test(v + text) && /미이행|미수검|안\s*받|경과/.test(v + text);
      const health = /건강\s*진단/.test(v);
      const fix = /시정|증빙/.test(text) && /감경|줄/.test(text);
      const when = day ? day + '까지' : '';
      const head = `${vp ? vp + ' ' : ''}과태료${full ? ' ' + jo(full.text, '이') : '가'} ${c.stage === 'notice' ? '매겨질 예정이라는 안내예요.' : '나왔다는 고지서예요.'}${v && !/^'/.test(vp) ? ` (위반 내용: ${v})` : ''}`;
      const tail = health && fix ? ` ${when ? when + ' ' : ''}건강진단을 받고 증빙(건강진단결과서)을 내면 과태료가 줄어들 수 있어요.` : insp ? ' 지금이라도 정기검사를 받으세요.' : '';
      const payLine = c.stage === 'notice'
        ? `${when ? when + ' ' : ''}${cut ? jo(cut.text, '을') + ' 미리 내거나' : full ? `과태료 ${jo(full.text, '을')} 내거나` : '과태료를 내거나'}, 억울하면 의견서를 내세요.`
        : `${when ? when + ' ' : ''}${full ? `과태료 ${jo(full.text, '을')}` : '과태료를'} 내세요.`;
      return {
        summary: `${head}${c.stage === 'notice' && when ? ` ${when} 의견을 낼 수 있어요.` : when ? ` ${when} 내세요.` : ''}${tail}`.replace(/\s{2,}/g, ' '),
        actions: [health ? `${when ? when + ' ' : ''}종사자 건강진단(보건소·병원)을 받고, 건강진단결과서를 의견서와 함께 내세요.${fix ? ' 과태료가 줄어들 수 있어요(문서에 적힌 대로).' : ''}`
          : insp ? '지금 바로 가까운 자동차검사소(한국교통안전공단 검사소나 지정 정비업체)에서 정기검사를 받으세요. 늦을수록 과태료가 늘어나요.' : payLine,
          (health || insp) ? payLine : `위반 내용(${v})이 맞는지 확인하세요.`,
          (health || insp) ? `위반 내용(${v})과 날짜가 맞는지 확인하세요.` : '억울하면 사진·영수증 같은 증거를 의견서와 함께 내세요.',
          ask ? `궁금하면 ${ask}에 물어보세요.` : '궁금하면 과태료를 보낸 기관에 물어보세요.']
      };
    }
    return null;
  }

  /* 빠른 질문(화면의 질문 단추): 문서 종류에 맞는 것만 줘요. 모두 PureoAI.localAsk 가 답할 수 있는 말이에요. */
  function quickQuestionsFor(r) {
    const k = r.type.key, st = r.subtype || '';
    const scamish = (r.scam.level === 'mid' || r.scam.level === 'high') && !r.scam.maybeReal;
    if (scamish || k === 'smishing') return (r.urls || []).length ? ['이미 눌렀어요', '앱을 깔았어요', '돈을 보냈어요', '가족에게 뭐라고 말해요?'] : ['돈을 보냈어요', '진짜인지 어떻게 확인해요?', '어디에 신고해요?', '가족에게 뭐라고 말해요?'];
    if (k === 'utility' && st === 'outage_work') return ['언제 끊겨요?', '요금 안 내서 끊는 거예요?', '어디에 물어봐요?'];
    if (k === 'admin' && st === 'farmland') return ['땅 뺏겨요?', '언제까지 해야 해요?', '농사짓고 있으면요?', '어디에 물어봐요?'];
    if (k === 'lease' && st === 'deposit_return') return ['언제 돌려받아요?', '공제가 맞아요?', '안 돌려주면 어떻게 해요?', '어디에 물어봐요?'];
    if (k === 'notice' && st === 'settlement') return ['언제 들어와요?', '얼마 들어와요?', '어디에 물어봐요?'];
    if (k === 'court' && st === 'payment_order') return ['안 하면 어떻게 돼요?', '이의신청서는 어디에 내요?', '이자는 얼마나 붙어요?', '진짜 보낸 거 맞아요?'];
    if (k === 'court') return ['안 하면 어떻게 돼요?', '언제까지예요?', '어디에 물어봐요?', '진짜 보낸 거 맞아요?'];
    if (r.direction === 'pay') return ['못 내면 어떻게 돼요?', '어디에 내요?', '나눠서 낼 수 있어요?', '진짜 보낸 거 맞아요?'];
    if (r.direction === 'receive') return ['언제까지 신청해요?', '어디서 신청해요?', '안 하면 어떻게 돼요?', '진짜 보낸 거 맞아요?'];
    if (k === 'medical' && st === 'vaccination') return ['어디서 맞아요?', '언제까지예요?', '돈 내요?', '안 맞으면 어떻게 돼요?'];
    if (k === 'checkup') return ['어디서 받아요?', '언제까지예요?', '돈 내요?', '안 받으면 어떻게 돼요?'];
    return ['안 하면 어떻게 돼요?', '언제까지예요?', '어디에 물어보면 돼요?', '진짜 보낸 거 맞아요?'];
  }
  /* 가족에게 보낼 글(손녀·아들에게 같이 봐 달라고). 한 번만 묻고, 금액 내역도 함께 써요(일반인 A1·B1). */
  function shareTextFor(r) {
    const scamish = (r.scam.level === 'mid' || r.scam.level === 'high') && !r.scam.maybeReal;
    if (scamish || r.type.key === 'smishing') return `이런 문자를 받았어요. 풀어줌에서는 사기일 수 있다고 해요(${(r.scam.reasons || [])[0] || '수상한 신호가 있어요'}). 링크는 누르지 않았고 돈도 보내지 않았어요. 진짜인지 같이 확인해 줄래?`;
    const first = String(r.summary || '').split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
    const qs = [];
    const dueKind = r.direction === 'pay' || r.direction === 'reply' || (r.direction === 'receive' && /신청/.test(r.summary || ''));
    if (r.deadline && r.deadline.dday >= 0 && dueKind && r.deadline.isDeadline !== false) qs.push(`${fmtShortIso(r.deadline.iso)}까지 ${r.direction === 'pay' ? '내야' : '해야'} 하는 게 맞는지`);
    else if (r.deadline && r.deadline.dday >= 0 && r.direction === 'receive') qs.push(`${fmtShortIso(r.deadline.iso)}에 들어오는 게 맞는지`);
    if (r.amount) qs.push(r.amountNote ? `금액(${r.amountNote.replace(/\s*실제로 내라는 돈은 원금보다 많아요\.?/, '').replace(/[.]\s*$/, '')})이 맞는지` : `${jo(r.amount.text, '이')} 맞는 금액인지`);
    if (!qs.length) qs.push('내가 따로 해야 할 일이 있는지');
    return `이런 안내문을 받았어요. ${first}\n궁금한 것: ${qs.join(', ')}. 같이 봐 줄래?`;
  }
  function fmtShortIso(iso) { const [y, m, d] = iso.split('-').map(Number); return fmtShort(new Date(y, m - 1, d)); }

  function post8(result, c) {
    const { key, subtype, text, amounts } = c;
    const t0 = c.t0;
    const lay2 = c.lay2 || {};
    // 지급명령: 이자(지연손해금) 어림 계산(원금 × 연이율). 시작일이 적혀 있으면 오늘까지 붙은 돈도 어림해요(일반인 B1)
    if (key === 'court' && (subtype === 'payment_order' || subtype === 'recommendation')) {
      const principal = amounts.find(a => a.label === '청구하는 돈') || amounts.find(a => /지급하라|갚으라|청구/.test(text.slice(a.idx, a.idx + 80)) && !/비용\s*$/.test(text.slice(Math.max(0, a.idx - 8), a.idx)));
      const rate = text.match(/연\s*(\d+(?:\.\d+)?)\s*%/);
      if (principal && rate) {
        const pct = +rate[1], perYear = Math.round(principal.value * pct / 100), perDay = Math.round(perYear / 365);
        const startM = text.match(/(20\d{2})\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})\s*\.?\s*(?:부터|이후)/);
        let sofar = 0, since = '';
        if (startM) { const sd = new Date(+startM[1], +startM[2] - 1, +startM[3]); const days = daysBetween(t0, sd); if (days > 0) { sofar = Math.round(perYear * days / 365); since = fmtSmart(sd, t0); } }
        result.interest = { rate: pct, perYear, perDay, perYearText: wonText(perYear), perDayText: wonText(perDay), sofar, sofarText: sofar ? wonText(sofar) : '', since,
          text: `원금 ${principal.text}에 연 ${pct}%면 1년에 ${perYear.toLocaleString('ko-KR') && wonText(perYear)}, 하루에 약 ${wonText(perDay)}씩 늘어나요.${sofar ? ` ${since}부터 오늘까지 어림하면 약 ${wonText(sofar)}이에요.` : ''} 정확한 돈은 법원이나 채권자에게 확인하세요.` };
      }
    }
    // 여러 할 일이 섞인 학교·모르는 문서: 맨 위 요약과 마감을 날짜별 목록(asks)의 가장 이른 마감에 맞춰요(일반인 A3)
    const generic = (key === 'school' && !subtype) || (key === 'general' && !subtype) || (key === 'admin' && !subtype);
    const dated = (result.asks || []).filter(a => a.iso && !a.alt);
    if (generic && dated.length >= 2 && result.scam.level === 'low') {
      const future = dated.filter(a => a.dday >= 0);
      const first = future.find(a => a.kind === 'deadline') || future[0] || dated[0];
      if (first && first.kind === 'deadline' && first.dday >= 0) {
        const [y, m, d] = first.iso.split('-').map(Number);
        const dd = new Date(y, m - 1, d);
        const label = /동의서|신청서|회신|답장|서류|제출|내기/.test(first.what) ? '서류 내기 마감' : /출금|빠져|입금|납부|잔액/.test(first.what) ? '돈 내기 마감' : /신청|접수/.test(first.what) ? '신청 마감' : '가장 먼저 챙길 날';
        result.deadline = { iso: first.iso, text: fmtDate(dd), dday: first.dday, ddayText: ddayText(first.dday), ddayWords: ddayWords(first.dday), urgency: urgency(first.dday), label, note: '날짜별 할 일 가운데 가장 먼저예요', time: '' };
      }
      if (key === 'school') {
        const lines = text.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 3);
        const titleLine = lines.find(l => /안내|알림|통신/.test(l) && !/^[^\n]{0,20}(?:가정\s*통신문|알림장)\s*(?:\([^)]*\))?$/.test(l.replace(/^[○◯OＯ]+\s*/, '')) && !/^\[?[^\]]*(?:학교|어린이집|유치원)\]?\s*$/.test(l));
        const title = titleLine ? cleanWhat(titleLine.replace(/^\[[^\]]*\]\s*/, '').replace(/^[○◯OＯ]+\S*\s*/, m => /학교|초등|중학|고등|어린이집|유치원/.test(m) ? '' : m).replace(/\s*\(\s*\d{4}\s*-\s*\d+\s*호\s*\)\s*/, ' ')).replace(/\s*(?:안내|알림|안내문)\s*$/, '') : '';
        const money = result.amount ? (result.asks || []).find(a => /출금|빠져|스쿨\s*뱅킹|납부|입금|잔액/.test(a.what)) : null;
        const amtName = (text.match(/급식비|참가비|체험학습비|교재비|수련회비|현장\s*학습비|원비|회비/) || ['돈'])[0];
        const moneyLine = money ? ` ${amtName} ${result.amount.text}: ${money.dateText.replace(/까지$/, '')}${/빠져|출금/.test(money.what) ? '에 통장에서 빠져나가요' : '까지 통장(스쿨뱅킹) 잔액을 확인하세요'}.` : result.amount ? ` ${amtName}: ${result.amount.text}.` : '';
        result.summary = `${title ? jo(title, '이에요').replace(/이에요$|예요$/, m => m) + ' 안내문이에요.' : '학교에서 보낸 안내문이에요.'}`.replace(/(이에요|예요) 안내문이에요\.$/, ' 안내문이에요.')
          + ` 날짜가 다른 할 일이 ${dated.length}가지 있어요. 가장 먼저 챙길 것: ${first.dateText}, ${first.what.replace(/[.\s]+$/, '')}.${moneyLine}`;
        result.summary = result.summary.replace(/^\s+/, '');
      } else if (first) {
        result.summary = result.summary.replace(/가장 먼저 챙길 것: [^.]*\./, `가장 먼저 챙길 것: ${first.dateText}, ${first.what.replace(/[.\s]+$/, '')}.`);
      }
    }
    // 글머리 기호(- 특별활동비)가 요약·내역에 남지 않게(일반인 B2)
    const unbullet = v => typeof v === 'string' ? v.replace(/(^|[(\s·,])[-–•*]\s+(?=[가-힣])/g, '$1') : v;
    result.summary = unbullet(result.summary);
    result.amountBreakdown = (result.amountBreakdown || []).map(b => Object.assign({}, b, { label: unbullet(b.label) }));
    if (result.amountNote) result.amountNote = unbullet(result.amountNote);
    // 맞지 않는 주의 문구 걷어 내기(일반인 A5·B2·B5)
    const hasLink = (c.urls || []).length > 0;
    if (key === 'general' && (subtype === 'jobseeker_pay' || subtype === 'rejob_report') && !hasLink && /문자 링크로 계좌/.test(result.caution || '')) result.caution = null;
    if ((key === 'admin' && subtype === 'benefit_apply') || (key === 'notice' && subtype === 'settlement')) {
      if (/돌려받는 돈/.test(result.caution || '')) result.caution = null;
      if (result.scam.advice && /돌려받는 돈/.test(result.scam.advice)) result.scam.advice = key === 'notice' ? '사기 신호는 찾지 못했어요. 문자 속 링크 말고 카드사 가맹점 앱이나 대표번호로 확인하세요.' : '사기 신호는 찾지 못했어요. 신청은 문서에 적힌 창구나 공식 누리집(복지로·정부24)에서만 하세요.';
      if (hasLink) result.caution = '신청은 문서에 적힌 창구나 공식 누리집에서만 하세요. 문자 속 링크에 계좌번호를 넣지 마세요.';
    }
    if (key === 'lease' && subtype === 'deposit_return') result.caution = '빼는 돈(공제)은 근거를 받아 본 뒤에 동의하세요. 보증금을 다 받기 전에는 주소(전입신고)를 옮기지 않는 게 안전해요.';
    if (key === 'utility' && subtype === 'outage_work' && /내세요|금액/.test(result.caution || '')) result.caution = null;
    if (result.scam.advice && /돌려받는 돈/.test(result.scam.advice) && key === 'lease') result.scam.advice = LOW_ADVICE.lease;
    // 과태료: '가장 먼저 할 일'은 얼마·언제까지(일반인 A2). 위반 날짜 확인은 둘째 줄로.
    if (key === 'fine' && !lay2.violation && result.deadline && result.amount && ['fine'].includes(subtype) && /위반한 날짜|위반 내용이 맞는지/.test(result.actions[0] || '')) {
      const i = result.actions.findIndex(a => /\d+월 \d+일/.test(a) && /원/.test(a) && /내세요/.test(a));
      if (i > 0) { const [a] = result.actions.splice(i, 1); result.actions.unshift(a.replace(/^맞다면\s*/, '')); result.actions[1] = result.actions[1].replace(/먼저 확인하세요/, '확인한 뒤 내세요'); }
    }
    // 정산·퇴실 안내의 낱말 풀이에서 무관한 말(묵시적 갱신 등)을 빼요
    if (key === 'lease' && subtype === 'deposit_return') result.terms = result.terms.filter(t => !/묵시적|갱신/.test(t.word));
    // 달력: 사기 의심 문서에는 달력 넣기를 권하지 않아요(일반인 B3)
    const scamish = (result.scam.level === 'mid' || result.scam.level === 'high') && !result.scam.maybeReal;
    result.calendarOk = !!result.deadline && !scamish && key !== 'smishing';
    result.quickQuestions = quickQuestionsFor(result);
    // 모든 문장의 조사 바로잡기(안전망)
    const fx = fixJosaText;
    result.summary = fx(result.summary); result.ifIgnore = fx(result.ifIgnore); result.ifIgnoreDetail = fx(result.ifIgnoreDetail); result.caution = fx(result.caution);
    result.actions = (result.actions || []).map(fx);
    result.warnings = (result.warnings || []).map(fx);
    result.asks = (result.asks || []).map(a => Object.assign({}, a, { what: fx(a.what), text: fx(a.text) }));
    if (result.scam.advice) result.scam.advice = fx(result.scam.advice);
    result.shareText = shareTextFor(result);
    return result;
  }

  /* ---------- 9차(일반인 평가단 3차 A조·B조 10명): 확신 문턱 + 문서 문장 그대로 정리하기 ----------
   * 평가단이 넣는 문서는 매번 새 종류예요(기초연금 소득·재산 신고, 체류기간 연장, 구직급여 입금, 취업특강).
   * 분석기가 가장 가까운 틀(지원금·과태료·실업인정)에 끼워 넣으면 '받을 수 있어요', '고용센터에 가서', '110' 같은 틀 문장이
   * 문서와 반대로 나가요. 그래서
   *  ① 틀을 쓸 확신(confidence)을 재요. 그 틀에 꼭 있어야 할 말(cue)이 문서에 없으면 'low'.
   *  ② 'low'면 틀 대신 문서 문장으로 정리해요(genericBuild): 제목·날짜가 붙은 할 일(그 날짜가 붙은 동사가 마감)·내기/받기 말 가까운 금액·
   *     '~하지 않으면' 문장(안 하면)·'~하면 줄어요' 문장·문서에 적힌 연락처. 틀에만 있는 사실(20% 감경, 고용센터에 가서, 110)은 넣지 않아요.
   *  ③ 'high'여도 틀 문장 가운데 문서에 근거(cue)가 있어야 하는 것은 근거가 없으면 걷어 내요(auditTemplate). */
  const V9 = {
    pay: /입금\s*계좌|납부\s*(?:하|해|바랍|기한|기간|부탁)|납입\s*(?:하|해|바랍|기한|부탁)|입금\s*(?:해|하여|하시|부탁|바랍)|(?<![가-힣])내\s*(?:주|세요|셔야)|송금\s*(?:해|부탁)|가상\s*계좌[^.\n]{0,8}입금|출금(?:됩|될|예정)|\d\s*원[^\n]{0,50}결제\s*(?:하|해)|(?:계좌|통장)로\s*(?:보내|이체)/,
    receive: /(?:입금|지급)\s*(?:될|됩|예정)|지급(?:합니다|해\s*드|됩니다)|받으실\s*수|찾아\s*가(?:실|세요|십시오)|돌려\s*드|보상\s*(?:받|해)|교체해\s*드/,
    submit: /제출|신고|신청|회신|보내\s*주|입력|등록|반납|가입|의견을?\s*(?:제출|내)|작성/,
    attend: /참석|출석|방문하|참여|투표|받으러|내원|접종|검사를?\s*받|오시기|오셔서|오십시오|와\s*주(?:십시오|세요)|(?<![가-힣])오세요|가지고\s*오/
  };
  const IMPER9 = /바랍니다|주세요|십시오|하세요|하셔야|해야\s*(?:합|해|돼)|하시기|하여야|수\s*있습니다|가능합니다|요청/;
  const COND9 = /않으면|않을\s*경우|않는\s*경우|아니하면|미[가-힣]{1,3}\s*시|불참\s*시|없으면|넘기면|지나면|넘겨|연체\s*(?:일수|시|하면)|경과\s*(?:시|하면)/;
  const OUTCOME9 = /정지|중지|중단|제한|제외|불이익|처벌|과태료|범칙금|부과|늦어|포기|취소|소멸|압류|가산|더\s*붙|출국|못\s*받|받을\s*수\s*없|끊|확정|효력|탈락|무효|상실|영치/;
  const REMEDY9 = /(?:하시면|하면|받으면|내시면|제출하시면)[^.\n]{0,30}(?:감경|줄어|경감|감면|면제|유예)/;
  const amountWords = s => String(s).replace(AMOUNT_RE, (m, num) => { const n = parseKoreanNumber(num); return n ? wonText(n) : m; });
  function sentences9(text) {
    return String(text).split(/\n+|(?<=[^\d\s][.!?。])\s+|(?<=니다\.)\s*/).map(x => x.replace(/^\s*(?:[-–·•※○●■□▶]+|\d{1,2}[.)](?![\d.]))\s*/, '').trim()).filter(x => x.length >= 4);
  }
  // 10차(일반화): '동의서를 내 주세요'의 '내다'는 서류를 내는 말이에요(돈 말이 없으면 '내기'가 아니라 '제출')
  const DOC_NOUN = /(?:동의|신청|확인|증명|진단|계약|신고|회신|의견|질문|답변)서|서류|사본|증빙|진료\s*기록|통장\s*사본|등본|초본|사진|자료/;
  const MONEY_NOUN = /\d\s*원|돈|요금|금액|[가-힣]비(?![가-힣])|[가-힣]료(?![가-힣])|세금|보험료|회비|대금|이자|원금/;
  function verbClass(s) {
    const payM = s.match(V9.pay);
    if (payM && /^(?:내|내\s*주|내세요|내\s*셔야)/.test(payM[0].replace(/\s+/g, ' ')) && DOC_NOUN.test(s) && !MONEY_NOUN.test(s)) return 'submit';
    if (payM && !/(?:입금|지급)\s*(?:될|됩|예정)/.test(s)) return 'pay';
    if (V9.receive.test(s)) return 'receive';
    if (V9.submit.test(s)) return 'submit';
    if (V9.attend.test(s)) return 'attend';
    return '';
  }
  // 문서 제목(첫 줄): [보낸 곳]은 떼고, '안내·통지서'로 끝나면 그대로 이름으로 써요
  function docTitle(text) {
    const first = (String(text).split('\n')[0] || '').trim();
    const sender = (first.match(/^\[([^\]]{2,24})\]/) || [])[1] || '';
    let t = first.replace(/^\[[^\]]*\]\s*/, '').replace(/\s*\(\s*\d{4}\s*-\s*\d+\s*호\s*\)\s*/, ' ').trim();
    if (!t || t.length > 40 || /\d{1,2}\s*월\s*\d|\d{4}[.\-/]\d|\d[\d,]*\s*원|[.!?]$|니다/.test(t)) t = '';
    return { title: t, sender };
  }
  function titleHead(title, sender) {
    if (!title) return sender ? `${jo(sender, '이')} 보낸 안내예요.` : '안내문이에요.';
    let t = title.replace(/\s+/g, ' ');
    if (/(?:가|오|하|내|보|주)세요$/.test(t)) t = t.replace(/세요$/, '라는') + ' 안내';
    const named = /(?:안내|안내문|통지|통지서|고지서|알림|요청|공고|결정서|명령|통보|예고|요청서|확인서|결과)$/.test(t) ? t : t + ' 안내';
    return `${named}${hasBatchim(named) ? '이에요' : '예요'}.`;
  }
  const PURPOSE9 = /^[^,.]{0,50}?(?:하기\s*위하여|하기\s*위해|을\s*위하여|를\s*위하여|을\s*위해|를\s*위해)\s*,?\s*/;
  function cleanLine(s) {
    return amountWords(cleanWhat(String(s).replace(/^\s*[^:：\n]{1,14}[:：](?!\d{2})\s*/, m => /일시|일자|날짜|기간|기한|장소|대상/.test(m) ? '' : m)))
      .replace(PURPOSE9, '').replace(/^(?:고객님께서는|귀하께서는|귀하는|고객님은|여러분께서는)\s*/, '').replace(/^[^,.]{2,24}?(?:께서는|분께서는)\s+/, '').replace(/가시어/g, '가서').replace(/하시어/g, '해서').replace(/^[^\s,]{1,10}님\s*,\s*/, '').replace(/(?:입금|지급)될\s*예정이에요/, '들어올 예정이에요').replace(/\s{2,}/g, ' ').replace(/[.\s]+$/, '').trim();
  }
  // 문서에서 가장 중요한 할 일: 앞으로 올 날짜가 붙은 '해 주세요' 문장 > 날짜가 붙은 내기·받기·내기·가기 문장 > 날짜 없는 부탁 문장
  function mainAsk9(text, t0) {
    let best = null, bestDated = null, bestImp = null, bestCls = null;
    sentences9(text).forEach((s, i) => {
      if (/문의|☎|전화\s*[:：]|감사합니다|안녕하세요/.test(s) && !/까지|바랍니다|주세요/.test(s)) return;
      const ds = extractDates(s, t0).filter(d => d.dday >= 0 && d.label !== '보낸 날' && !(d.label === '위반한 날' && /위반|단속|적발/.test(s)));
      const cls = verbClass(s), imp = IMPER9.test(s), cond = COND9.test(s) && OUTCOME9.test(s);
      if (cond && !/(?:까지|기한)[^.\n]{0,30}(?:바랍니다|주세요|하세요)/.test(s)) return;
      // 10차(일반화): '못 오는 분은 ~까지 온라인으로 대체'·'부재 시 ~까지 연락'·'~까지 이의를 낼 수 있습니다'는 다른 방법이에요(주된 할 일이 아니에요)
      const alt = ALT_CLAUSE.test(s) || OPTIONAL_CLAUSE.test(s);
      const score = (ds.length ? 4 : 0) + (imp ? 3 : 0) + (cls ? 2 : 0) + (cls === 'pay' ? 1 : 0) - (alt ? 8 : 0) - i * 0.01;
      if (!ds.length && !imp && !cls) return;
      const row = { s, i, ds, cls, imp, score };
      if (!best || score > best.score) best = row;
      if (ds.length && (!bestDated || score > bestDated.score)) bestDated = row;
      const iffy = /다면|경우|으면|이면/.test(s);
      if (!ds.length && imp && !iffy && (!bestImp || score > bestImp.score)) bestImp = row;
      if (!ds.length && cls && !cond && !iffy && (!bestCls || score > bestCls.score)) bestCls = row;
    });
    const labelOnly = !!bestDated && /^\s*[^:：\n]{1,14}[:：]/.test(bestDated.s);
    // 이름표만 있는 날짜 줄('시정 기간: 6월 30일까지')은 할 일 문장('방문하시면 교체해 드립니다')과 이어요
    if (bestDated && !bestDated.imp && !bestDated.cls && !(bestImp && bestImp.cls) && bestCls && labelOnly) return Object.assign({}, bestDated, { extra: bestCls.s, cls: bestCls.cls, imp: bestCls.imp, labelOnly: true });
    // 날짜 문장('12월 17일 14:00 교육장에서 특강이 있습니다')과 부탁 문장('반드시 참석하시기 바랍니다')이 따로면 둘을 이어요
    if (bestDated && !bestDated.imp && !bestDated.cls && bestImp && bestImp.cls) return Object.assign({}, bestDated, { extra: bestImp.s, cls: bestImp.cls, imp: true, labelOnly });
    return best;
  }
  function renderAsk(a, t0, opts9 = {}) {
    if (!a) return '';
    const d = a.ds[0];
    let rest = a.s;
    let tr = '';
    if (d) {
      tr = d.time ? (timeRange(a.s.slice(d.idx + d.len, d.idx + d.len + 30)) || d.time) : '';
      const b = a.ds.find(x => x !== d && x.isRangeEnd);
      const tail = new RegExp('^\\s*(?:[(（][월화수목금토일](?:요일)?[)）])?\\s*(?:(?:오전|오후)\\s*)?(?:\\d{1,2}\\s*(?::\\s*\\d{2}|시(?:\\s*\\d{1,2}\\s*분)?))?(?:\\s*[~∼\\-–]\\s*(?:(?:오전|오후)\\s*)?\\d{1,2}\\s*(?::\\s*\\d{2}|시))?\\s*(?:까지|부터|에|중|사이에)?');
      for (const x of a.ds.slice().sort((p, q) => q.idx - p.idx)) {
        const m = rest.slice(x.idx + x.len).match(tail);
        rest = rest.slice(0, x.idx) + ' ' + rest.slice(x.idx + x.len + (m ? m[0].length : 0));
      }
      rest = rest.replace(/[~∼–]\s*(?=[\s,.]|$)/g, ' ').replace(/\s+(?:이며|이고)\s*,?\s*/g, ' ');
      const until = /까지|기한|마감|이내/.test(a.s.slice(d.idx + d.len, d.idx + d.len + 12)) || (b && /까지/.test(a.s.slice(b.idx + b.len, b.idx + b.len + 6)))
        // 10차(일반화): '신고 기한: 2026년 12월 22일'처럼 이름표가 기한·마감이면 그날까지예요
        || /(?:기한|마감|만료일?)\s*[:：]\s*$/.test(a.s.slice(0, d.idx));
      const when = b ? `${fmtSmart(d.date, t0)}~${fmtSmart(b.date, t0)}${until ? '까지' : a.cls === 'pay' || a.cls === 'submit' ? ' 사이에' : ''}` : `${fmtSmart(d.date, t0)}${tr ? ' ' + tr : ''}${until ? '까지' : a.cls === 'receive' || a.cls === 'attend' || !a.imp ? '에' : '까지'}`;
      let line = cleanLine(rest).replace(/^(?:은|는|이|가|을|를|에|에는|에서|,)\s+/, '');
      // '납부 기간: 날짜'처럼 이름표만 있는 줄: 동사로 바꿔 말해요
      if (!/[가-힣]{2}/.test(line) && a.labelOnly && a.extra) { line = cleanLine(a.extra); a = Object.assign({}, a, { extra: '' }); }
      if (!/[가-힣]{2}/.test(line)) {
        const lab = (a.s.match(/^\s*([^:：\n]{1,14})[:：]/) || [])[1] || '';
        line = a.cls === 'pay' ? '내세요' : a.cls === 'submit' ? (/신청|접수/.test(lab) ? '신청하세요' : /신고/.test(lab + a.s) ? '신고하세요' : '내세요') : (opts9.title ? (a.cls === 'attend' ? `${jo(opts9.title.replace(/\s*(?:통지서|안내문|안내|알림|통지)$/, ''), '에')} 가세요` : `${jo(opts9.title.replace(/\s*(?:통지서|안내문|안내|알림|통지)$/, ''), '이')} 있어요`) : lab);
      }
      const end = b && a.cls !== 'attend' ? b : d;
      const extra = a.extra ? ' ' + cleanLine(a.extra) + '.' : '';
      return { when, line, text: `${when} ${line}`.replace(/\s{2,}/g, ' ').replace(/\s+([.,])/g, '$1') + '.' + extra, until: until || (!!b && a.cls === 'pay'), date: end, start: d, cls: a.cls };
    }
    const line = cleanLine(rest);
    return { when: '', line, text: line + '.', until: false, date: null, cls: a.cls };
  }
  function consequence9(text) {
    const s = sentences9(text).find(x => COND9.test(x) && OUTCOME9.test(x)) || sentences9(text).find(x => /(?:되면|하면|경우)[^.\n]{0,30}(?:정지|제한|제외|처벌|부과|압류|효력|출국|포기|소멸)/.test(x) && !REMEDY9.test(x));
    return s ? amountWords(plainify(s)).replace(/미납\s*시/g, '안 내면').replace(/미(참석|제출|신고|신청|설치|등록|접종)\s*시/g, '$1하지 않으면').replace(/[.\s]*$/, '.').replace(/^(?:만약|단,?)\s*/, '') : '';
  }
  function remedy9(text) {
    const s = sentences9(text).find(x => REMEDY9.test(x));
    return s ? amountWords(plainify(s)).replace(/[.\s]*$/, '.') : '';
  }
  function bring9(text) {
    const s = sentences9(text).find(x => /지참|챙기|가지고\s*(?:가|오)|준비물|구비\s*서류/.test(x));
    if (!s) return '';
    const m = s.match(/^(?:준비물|지참물|지참\s*서류|지참|구비\s*서류|챙길\s*것)\s*[:：]\s*(.+)$/);
    return m ? `챙길 것: ${m[1].trim().replace(/[.\s]+$/, '')}.` : amountWords(plainify(s)).replace(/[.\s]*$/, '.');
  }

  // 틀을 쓸 확신: 그 틀(세부 종류)이 말하는 사실의 근거 말이 문서에 있어야 해요
  const SUBTYPE_CUES = {
    'general:jobseeker_pay': /실업\s*인정/,
    'medical:vaccination': t => !/반려|강아지|고양이|동물\s*병원|반려견|반려묘|보호자님|말티즈|푸들|진돗개/.test(t),
    'health_ins:': t => /보험료/.test(t) && (/\d\s*원/.test(t) || /납부|체납|미납|고지/.test(t)) && !/자격\s*(?:이\s*)?(?:상실|취득)\s*(?:예정|안내|되)/.test(t),
    'admin:benefit_apply': /바우처|직불금|직접\s*지불금|보육료|아동\s*수당|부모\s*급여|아이\s*행복\s*카드/,
    // 10차(일반화): '집주인이 계약을 이어 갈지 묻는' 틀은 갱신·만료 말이 있을 때만(임대차 신고·서류 목록의 임대차계약서는 아니에요)
    // 10차(일반화): '관리비 고지서' 틀은 고지·청구 말이 있을 때만(관리사무소의 신청·안내문은 아니에요)
    'utility:apartment': /관리비\s*(?:고지|청구|납부|내역|합계|총액|명세)|\d{1,2}\s*월\s*(?:분\s*)?관리비|관리비[^.\n]{0,24}(?:입금|납부|내\s*주|자동\s*이체)|부과\s*(?:내역|금액)|\d{1,2}\s*월분|납기|납부\s*(?:기한|마감|금액)|청구\s*금액|당월\s*부과|연체료|미납/,
    'lease:renewal': t => !!findIncrease(t) || RAISE_TO_RE.test(t) || /갱신|재계약|인상|올리|올려|올립|증액|계약\s*(?:기간\s*)?(?:이\s*)?(?:만료|연장|종료|끝)|이어\s*(?:갈|가실)|계속\s*(?:거주|사실)/.test(t),
    // 국민연금 틀은 보험료·연금 받기 말이 있을 때만(장애 재판정 심사 기관으로 나온 국민연금공단은 아니에요)
    'pension:': TYPE_GATE.pension
  };
  function confidenceOf(c) {
    const { key, subtype, text, scam } = c;
    if (key === 'smishing' || key === 'notice' || scam.level === 'high') return { level: 'high', why: '' };
    if ((key === 'general' || key === 'admin' || key === 'court') && !subtype) return { level: 'low', why: '문서 종류를 정할 낱말이 모자라요' };
    const cue = SUBTYPE_CUES[key + ':' + (subtype || '')];
    if (cue && !(typeof cue === 'function' ? cue(text) : cue.test(text))) return { level: 'low', why: `'${subtype || key}' 틀의 근거 말이 문서에 없어요` };
    return { level: 'high', why: '' };
  }

  function pre9(c) {
    const { key, subtype, text, dates } = c;
    const out = {};
    if (key === 'admin' && subtype === 'stay_extension') {
      for (const d of dates) if (d.label === '계약 끝나는 날' || d.label === '끝나는 날(만기일)') d.label = '체류기간 끝나는 날';
      const end = dates.find(d => d.label === '체류기간 끝나는 날' && d.dday >= 0) || dates.find(d => /만료/.test(text.slice(d.idx + d.len, d.idx + d.len + 16)) && d.dday >= 0);
      if (end) out.deadline = { date: end.date, dday: end.dday, label: '체류기간 끝나는 날(연장 신청 마감)', time: '' };
      const win = text.match(/만료\s*(\d+)\s*(개월|일)\s*전부터/);
      if (end && win) {
        const start = win[2] === '개월' ? addMonths(end.date, -win[1]) : addDays(end.date, -win[1]);
        out.stayWindow = { start, open: start <= c.t0, text: `만료 ${win[1]}${win[2]} 전부터` };
      }
    }
    // 방향이 '내기'인데 날짜가 여럿이면 '내는 말'에 붙은 날짜가 마감이에요(방과후 납부기한 12/18 vs 수강 포기 연락 12/15)
    if (c.direction === 'pay' && c.deadline && !/돈 내기|납부|내기 마감/.test(c.deadline.label)) {
      const pay = dates.filter(d => d.dday >= 0 && d.label === '돈 내기 마감' && !d.isRangeStart).sort((a, b) => a.dday - b.dday)[0];
      if (pay) out.deadline = { date: pay.date, dday: pay.dday, label: '돈 내기 마감', time: pay.time || '' };
    }
    return out;
  }
  function refine9(key, subtype, text, r, c) {
    if (key === 'admin' && subtype === 'stay_extension') {
      r.label = '체류기간 연장 안내(출입국)';
      r.ifIgnore = consequence9(text) || '체류기간이 끝나기 전에 연장 신청을 해야 해요. 늦으면 보낸 곳(출입국·외국인청)에 바로 물어보세요.';
      r.ifIgnoreDetail = '';
      r.basis = '출입국관리법 제25조(체류기간 연장허가)';
      r.contacts = [];
    } else if (key === 'court' && subtype === 'recommendation') {
      r.label = '이행권고결정서(소액사건)';
      r.ifIgnore = /확정\s*판결과\s*같은\s*효력/.test(text)
        ? '받은 날부터 2주 안에 이의신청을 안 하면, 이 결정이 확정판결과 같은 효력을 가져요. 그러면 더는 다투기 어렵고 재산을 압류당할 수 있어요.'
        : '받은 날부터 2주 안에 이의신청을 안 하면 이 결정이 확정돼요. 그러면 재산을 압류당할 수 있어요.';
      r.ifIgnoreDetail = '이의신청을 하면 보통 재판(변론)으로 이어져서 법원이 다시 판단해요. 이의신청서는 이 결정서를 보낸 법원에 글로 내요.';
      r.basis = '소액사건심판법 제5조의3(이행권고결정), 제5조의4(이의신청), 제5조의7(이행권고결정의 효력)';
    }
    return r;
  }
  function special9(c) {
    const { key, subtype, text } = c;
    const t0 = c.t0 || dateOnly(new Date());
    const lay = c.lay9 || {};
    if (key === 'admin' && subtype === 'stay_extension') {
      const dl = c.deadline && c.deadline.dday >= 0 ? fmtSmart(c.deadline.date, t0) : '';
      const hk = /하이\s*코리아|hikorea/i.test(text), visit = /방문/.test(text);
      const site = (text.match(/(?:www\.)?hikorea\.go\.kr/i) || [])[0];
      const visa = (text.match(/\(([A-Z]-\d{1,2}(?:-\d)?)\)/) || [])[1];
      const win = lay.stayWindow;
      const winLine = win ? (win.open ? ` 지금은 신청할 수 있는 기간이에요(${win.text}).` : ` 신청은 ${fmtSmart(win.start, t0)}부터 할 수 있어요.`) : '';
      return {
        summary: `체류기간${visa ? `(${visa})` : ''} 연장 안내예요.${dl ? ` 체류기간이 ${dl}에 끝나요.` : ''} 그 전에 ${hk ? `하이코리아${site ? `(${site})` : ''}에서 ${visit ? '방문 예약을 하고 ' : ''}` : ''}${visit ? '출입국·외국인청에 가서 ' : ''}체류기간 연장허가를 신청하세요.${winLine}`,
        actions: [hk ? `${dl ? dl + ' 전에 ' : ''}하이코리아${site ? `(${site})` : ''}에서 ${visit ? '출입국·외국인청 방문 예약을 하세요' : '연장 신청을 하세요'}.` : `${dl ? dl + ' 전에 ' : ''}체류기간 연장허가를 신청하세요.`,
          visit ? '예약한 날 출입국·외국인청에 가서 체류기간 연장허가를 신청하세요.' : '',
          '필요한 서류는 예약할 때 안내를 보거나 문의 번호에 물어보세요.',
          (c.phones || []).some(p => p.number === '1345') ? '궁금하면 외국인종합안내센터(1345)에 물어보세요. 여러 나라 말로 상담해요.' : '궁금하면 문서에 적힌 곳에 물어보세요.'].filter(Boolean)
      };
    }
    if (key === 'court' && subtype === 'recommendation') {
      const court = (text.match(/([가-힣]+(?:지방법원|가정법원)(?:\s*[가-힣]+지원)?)/) || [])[1];
      return {
        summary: `법원이 "돈을 갚으라"고 권고한 이행권고결정서예요(소액사건). 받은 날부터 2주 안에 글(서면)로 이의신청할 수 있어요. 안 하면 확정판결과 같은 효력이 생겨요.`,
        actions: ['서류를 받은 날짜를 적어 두세요. 2주는 받은 다음 날부터 세요.', '빌린 돈·금액이 맞는지 확인하세요. 다툴 게 있으면 2주 안에 이의신청서를 내세요.',
          court ? `이의신청서는 이 결정서를 보낸 ${court}에 내세요. 직접 가거나 우편으로 내고, 전자소송(ecfs.scourt.go.kr)으로도 낼 수 있어요.` : '이의신청서는 이 결정서를 보낸 법원에 내세요. 전자소송(ecfs.scourt.go.kr)으로도 낼 수 있어요.',
          '헷갈리면 대한법률구조공단(132)에 무료로 물어보세요.']
      };
    }
    return null;
  }

  /* 낮은 확신일 때: 틀 대신 문서 문장으로 다시 정리해요 */
  function genericBuild(result, c, opts = {}) {
    const { text } = c;
    const t0 = c.t0;
    const { title, sender } = docTitle(text);
    const a = mainAsk9(text, t0);
    const cls = a ? (a.cls || (/검사|교육|특강|훈련|설명회|행사|투표|조사/.test(title + a.s) ? 'attend' : '')) : '';
    if (a && !a.cls && cls) a.cls = cls;
    const main = renderAsk(a, t0, { title });
    const cons = consequence9(text), rem = remedy9(text), bring = bring9(text);
    // 방향: 가장 중요한 문장의 동사로 정해요
    // 신청하면 지원해 준다는 글(난방비 지원)은 '받는' 문서예요. 받던 돈을 지키려고 내는 신고(기초연금 소득·재산 신고)는 '답하는' 문서예요.
    const applyRecv = cls === 'submit' && a && /신청/.test(a.s) && !/신고|제출/.test(a.s) && /지원(?:합니다|해\s*드|금)|지급(?:합니다|해\s*드)|받으실\s*수|드립니다/.test(text);
    if (!opts.keepDirection && cls && result.scam.level === 'low') result.direction = applyRecv ? 'receive' : cls === 'pay' ? 'pay' : cls === 'receive' ? 'receive' : cls === 'submit' || cls === 'attend' ? (cls === 'attend' && a && !a.imp && !/(?:받지|하지|않으면)/.test(text) ? 'info' : 'reply') : 'info';
    // 마감: 그 문장에 붙은 날짜
    // 10차(일반화): 부탁도 할 일 말도 없는 일정 문장('1월 1일부터 배출 요일이 바뀝니다')의 날짜는 마감이 아니에요(알림 문서는 마감 칸을 비워요)
    const scheduleOnly = main && main.date && a && !a.imp && !cls && !main.until;
    // 단, 예약·상담·교육·설명회처럼 '가는 날'인 일정은 달력에 넣을 수 있게 그날을 가는 날로 줘요(마감이라고 하지는 않아요)
    if (scheduleOnly && /예약|상담|진료|면접|교육|설명회|행사|모임/.test(a.s + ' ' + title)) {
      const d = main.date;
      result.deadline = { iso: isoDate(d.date), text: fmtDate(d.date), dday: d.dday, ddayText: ddayText(d.dday), ddayWords: ddayWords(d.dday), urgency: urgency(d.dday), label: /예약|진료|상담/.test(a.s) ? '예약 날짜' : '가야 하는 날', note: '문서에 적힌 일정이에요(마감은 아니에요)', time: d.time || '' };
    } else if (scheduleOnly) result.deadline = null;
    else if (main && main.date) {
      const d = main.date;
      const label = cls === 'pay' ? '돈 내기 마감' : applyRecv ? '신청 마감' : cls === 'receive' ? '돈 들어오는 날' : !main.until ? (cls === 'attend' || cls === 'submit' && /참석|출석|방문|검사|교육|특강/.test(a.s + title) ? '가야 하는 날' : '날짜') : /신고/.test(a.s) ? '신고 마감' : /신청|접수|예약/.test(a.s) ? '신청 마감' : /회신|답|의견/.test(a.s) ? '답장 마감' : /제출|보내|입력|작성|반납/.test(a.s) ? '서류 내기 마감' : cls === 'attend' ? '다녀올 마감' : '마감';
      result.deadline = { iso: isoDate(d.date), text: fmtDate(d.date), dday: d.dday, ddayText: ddayText(d.dday), ddayWords: ddayWords(d.dday), urgency: urgency(d.dday), label, note: '문서에서 할 일과 함께 적힌 날짜예요', time: d.time || '' };
    } else if (result.deadline && result.deadline.dday < 0) result.deadline = null;
    // 금액: 내기·받기 말 가까운 금액만(그 밖의 금액은 '문서에 적힌 금액'으로만)
    if (result.amount && result.amount.label === '금액') result.amount.label = result.direction === 'pay' ? '내야 할 돈' : result.direction === 'receive' ? '받을 돈' : '문서에 적힌 금액';
    if (result.amount && result.direction !== 'pay' && /과태료/.test(result.amount.label) && !/나올 수 있는/.test(result.amount.label)) result.amount.label = '안 하면 나올 수 있는 과태료';
    const head = opts.head || titleHead(title, sender);
    const lead = opts.prefix ? opts.prefix + ' ' : '';
    // 날짜가 다른 할 일이 여럿이면 몇 가지인지와 가장 먼저 챙길 것을 함께 말해요
    const dated = (result.asks || []).filter(x => x.iso && x.dday >= 0 && !x.alt);
    const firstDue = dated.find(x => x.kind === 'deadline') || dated[0];
    const isMain = firstDue && main && main.date && firstDue.iso === isoDate(main.date.date);
    const many = dated.length >= 2 ? (isMain ? ` 날짜가 다른 할 일이 ${dated.length}가지 있어요. 가장 먼저 챙길 것: ${main.text}` : ` ${main ? main.text + ' ' : ''}날짜가 다른 할 일이 ${dated.length}가지 있어요. 가장 먼저 챙길 것: ${firstDue.text.replace(/[.\s]+$/, '')}.`) : '';
    result.summary = `${lead}${head}${many || (main ? ' ' + main.text : '')}${cons && !opts.noCons ? ' ' + cons : ''}`.replace(/\s{2,}/g, ' ').trim();
    // 할 일: 가장 중요한 일 → 날짜 있는 다른 할 일 → 챙길 것·줄이는 방법 → 문서의 연락처
    const acts = [];
    if (main) acts.push(main.text);
    for (const k of (result.asks || []).filter(x => x.iso && x.dday >= 0)) if (acts.length < 4 && (!main || !main.date || (k.iso !== isoDate(main.date.date) && k.iso !== isoDate(main.start.date)))) acts.push(k.text.replace(/[.\s]+$/, '') + '.');
    if (rem) acts.push(rem.replace(/[.]$/, '') + '(문서에 적힌 대로).');
    if (bring && !acts.some(x => x.includes(bring.slice(0, 8)))) acts.push(bring);
    for (const k of (result.asks || []).filter(x => x.kind === 'do')) if (acts.length < 5 && !acts.some(x => x.includes(k.what.slice(0, 10)))) acts.push(k.text.replace(/[.\s]+$/, '') + '.');
    const own = (c.phones || []).find(p => !p.mobile);
    acts.push(own ? `모르는 건 ${own.name || '보낸 곳'}(${own.number})에 물어보세요.` : '모르는 건 보낸 곳에 물어보세요.');
    result.actions = acts.filter(Boolean).slice(0, 6);
    result.ifIgnore = cons || '이 문서에는 안 하면 생기는 일이 적혀 있지 않아요. 궁금하면 보낸 곳에 물어보세요.';
    // 틀에서 온 연락처(1339·1350 등)는 문서에 연락처가 있으면 빼요
    if (!opts.keepBasis && (result.contacts || []).some(x => x.fromDoc)) result.contacts = result.contacts.filter(x => x.fromDoc);
    result.ifIgnoreDetail = '';
    if (!opts.keepBasis) { result.basis = ''; result.basisTitle = ''; }
    if (result.scam.level === 'low' && !result.scam.maybeReal) result.caution = null;
    if (!opts.keepLabel) result.type = Object.assign({}, result.type, { label: title ? title.replace(/\s*(?:안내문|안내)$/, '') + ' 안내' : '안내문' });
    result.confidence = 'low';
    result.confidenceNote = '이 문서는 처음 보는 종류라 문서 문장 그대로 정리했어요.';
    if (result.scam.level === 'low') result.scam.advice = /돌려받는 돈|지원금은 정부24/.test(result.scam.advice || '') ? LOW_ADVICE.general : result.scam.advice;
    return result;
  }

  // 낱말·짝 표: 외국어 번역에서 한글이 그대로 남지 않게(기관·장소 이름은 소리대로 옮기고, 흔한 말은 뜻으로)
  const KO_WORDS = [['외국인종합안내센터', 'Immigration Contact Center', 'Trung tâm hỗ trợ người nước ngoài', '外国人综合咨询中心'], ['출입국·외국인청', 'Immigration Office', 'Cục Xuất nhập cảnh', '出入境外国人厅'], ['하이코리아', 'HiKorea', 'HiKorea', 'HiKorea'], ['고용센터', 'Job Center', 'Trung tâm việc làm', '就业中心'], ['관리사무소', 'management office', 'văn phòng quản lý', '管理处'], ['주민센터', 'community service center', 'trung tâm hành chính phường', '居民中心'], ['행정복지센터', 'community service center', 'trung tâm hành chính phường', '居民中心'], ['어린이대공원', "Children's Grand Park", "Công viên Thiếu nhi", '儿童大公园'], ['과학관', 'Science Museum', 'Bảo tàng Khoa học', '科学馆'], ['대공원', 'Grand Park', 'Công viên lớn', '大公园'], ['공원', 'Park', 'Công viên', '公园'], ['교무실', 'teachers\' office', 'phòng giáo vụ', '教务室'], ['행정실', 'school office', 'phòng hành chính', '行政室'], ['국립', 'National', 'Quốc gia', '国立'], ['초등학교', 'Elementary School', 'Trường Tiểu học', '小学'], ['어린이집', 'daycare', 'nhà trẻ', '托儿所'], ['교육장', 'lecture room', 'phòng học', '教室'], ['개인', 'personal', 'cá nhân', '个人'], ['층', 'F', 'tầng', '层'], ['구청', 'District Office', 'Văn phòng quận', '区厅'], ['시청', 'City Hall', 'Tòa thị chính', '市厅'], ['군청', 'County Office', 'Văn phòng huyện', '郡厅']];
  const RR_INIT = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
  const RR_VOW = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
  const RR_FIN = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];
  // 국어의 로마자 표기법(간단판): 받침 뒤 ㅇ은 이어 읽기만 해요. 이름·장소를 소리대로 옮길 때만 써요.
  function romanize(w) {
    let out = '';
    const chars = [...String(w)];
    for (let i = 0; i < chars.length; i++) {
      const code = chars[i].charCodeAt(0) - 0xac00;
      if (code < 0 || code > 11171) { out += chars[i]; continue; }
      const ini = Math.floor(code / 588), vow = Math.floor((code % 588) / 28), fin = code % 28;
      const nextCode = i + 1 < chars.length ? chars[i + 1].charCodeAt(0) - 0xac00 : -1;
      const nextIni = nextCode >= 0 && nextCode <= 11171 ? Math.floor(nextCode / 588) : -1;
      let f = RR_FIN[fin];
      if (fin && nextIni === 11) f = { k: 'g', t: 'd', p: 'b', l: 'r', n: 'n', m: 'm', ng: 'ng' }[f] || f;
      out += RR_INIT[ini] + RR_VOW[vow] + f;
    }
    return out.charAt(0).toUpperCase() + out.slice(1);
  }
  function deHangul(s, li) {
    let v = String(s || '');
    if (!/[가-힣]/.test(v)) return v;
    for (const w of KO_WORDS) if (v.includes(w[0])) {
      const rep = w[li + 1];
      v = v.split(w[0]).join(li === 2 ? rep : (/^[A-Z]/.test(rep) ? ' ' + rep : ' ' + rep));
    }
    v = v.replace(/[가-힣]+(?:\s*[가-힣]+)*/g, m => romanize(m.replace(/\s+/g, ' ')).replace(/ (\S)/g, (x, c) => ' ' + c.toUpperCase()));
    return v.replace(/\s{2,}/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\.{2,}/g, '.').replace(/\s+([.,])/g, '$1');
  }
  function oneLineOf(r) {
    const k = r.type && r.type.key;
    if (k === 'smishing' || r.scam.level === 'high') return '사기 문자일 가능성이 높아요. 누르지도, 보내지도 마세요.';
    const dl = r.deadline && r.deadline.dday >= 0 ? fmtShortIso(r.deadline.iso).replace(/\([^)]*\)/, '') : '';
    const amt = r.amount && !/나올 수 있는|청구하는|문서에 적힌/.test(r.amount.label) ? r.amount.text : '';
    const ev = r.deadline && /날$/.test(r.deadline.label) && !/마감/.test(r.deadline.label);
    let line;
    const opinion = r.deadline && /의견/.test(r.deadline.label);
    if (r.direction === 'pay' && opinion && r.amount && k === 'fine') line = `과태료 ${jo(r.amount.text, '이')} 매겨질 예정이에요. ${dl ? dl + '까지 ' : ''}의견을 낼 수 있어요.`;
    else if (r.direction === 'pay') line = `${dl ? dl + '까지 ' : ''}${amt ? jo(amt, '을') + ' ' : ''}내세요.`;
    else if (r.direction === 'receive') {
      const apply = /신청/.test(r.summary || '') && !/들어/.test(r.summary || '');
      const first = String((r.actions || [])[0] || '').replace(/\([^)]*\)/g, '').split(/(?<=[.!?])\s/)[0];
      const money = /돈|급여|지원금|환급|수당|연금|보험금|입금|지급|들어/.test((r.summary || '') + (r.type && r.type.label || ''));
      const need = String(r.summary || '').split(/(?<=[.!?])\s/).slice(1).find(x => /받아야|해야\s*(?:해요|돼요|다음)|하셔야/.test(x) && x.length <= 70);
      if (need && !apply) line = need.replace(/\((?:[월화수목금토일])\)/g, '');
      else if (apply) line = `${dl ? dl + '까지 ' : ''}신청하면 ${amt ? jo(amt, '을') + ' ' : ''}받을 수 있어요.`;
      else if (amt || money) line = `${amt ? jo(amt, '이') : '돈이'} ${dl ? dl + '에 ' : ''}들어와요. 갈 일은 없어요.`;
      else line = first && first.length <= 64 ? first : String(r.summary || '').split(/(?<=[.!?])\s/)[0];
    }
    else if (r.direction === 'reply') {
      let first = String((r.actions || [])[0] || '').replace(/\([^)]*\)/g, '').split(/(?<=[.!?])\s/)[0].replace(/하셔야\s*해요\.?$/, '하세요.');
      // 너무 길면 '~한 경우·~하면' 같은 조건 앞부분을 덜어 내요
      if (first.length > 60) first = first.replace(/^((?:\d{4}년\s*)?\d{1,2}월\s*\d{1,2}일\s*까지\s+)?[^.]*?(?:경우|으면|하면)\s+/, '$1');
      const rel = r.relativeDeadline && !dl && /이의/.test(r.summary || '') ? `${r.relativeDeadline.text}에 이의신청할 수 있어요. 할지 말지 정하세요.` : '';
      line = rel || (first && first.length <= 64 ? first : `${dl ? dl + (ev ? '에' : '까지') + ' ' : ''}할 일이 있어요.`);
    } else line = String(r.summary || '').split(/(?<=[.!?])\s/)[0];
    if (r.scam.level === 'mid' || r.scam.maybeReal) line += ' 보내기 전에 대표번호로 확인하세요.';
    return line.replace(/\s{2,}/g, ' ').trim();
  }
  function violationPlain9(v) {
    const m = String(v).replace(/\s*(?:기간|일시)?\s*\d{4}[.\-][\d.\-~∼\s]*$/, '').match(/^(.{2,40}?)\s*미(가입|이행|실시|신고|등록|제출|수검|검사|설치|착용)\b/);
    if (!m) return '';
    const obj = m[1].trim(), verb = { 수검: '검사를 받', 검사: '검사를 받' }[m[2]] || m[2];
    if (m[2] === '가입') return `${obj}에 가입하지 않아서`;
    if (/받$/.test(verb)) return `${obj} ${verb}지 않아서`;
    return `${jo(obj, '을')} ${verb}하지 않아서`;
  }

  /* 10차(일반화): 요약과 금액·마감 칸이 같은 선택을 말하게 해요.
   * 칸(금액·마감)은 문장 단위로 고른 값(내는 말에 붙은 금액, 주된 할 일의 날짜)이고, 요약이 틀 문장이라 그 값을 빠뜨리면 덧붙여요. */
  function post10(result, c) {
    if (c.key === 'smishing' || result.direction === 'warn') return;
    const s = String(result.summary || '');
    const add = [];
    if (result.amount && ['pay', 'receive'].includes(result.direction) && !s.includes(result.amount.text)) add.push(`${result.direction === 'pay' ? '낼 돈' : '받을 돈'}: ${result.amount.text}.`);
    if (result.deadline && result.deadline.dday >= 0) {
      const [, mm, dd] = result.deadline.iso.split('-').map(Number);
      if (!s.includes(`${mm}월 ${dd}일`)) add.push(`${/날짜|마감/.test(result.deadline.label) || !result.deadline.label ? '날짜' : result.deadline.label}: ${fmtShortIso(result.deadline.iso)}.`);
    }
    if (add.length) result.summary = `${s} ${add.join(' ')}`.replace(/\s{2,}/g, ' ').trim();
  }
  function post9(result, c) {
    const { key, subtype, text } = c;
    const t0 = c.t0;
    const conf = confidenceOf(Object.assign({}, c, { subtype: result.subtype }));
    result.confidence = 'high';
    result.confidenceNote = '';
    const ownPhone = (c.phones || []).some(p => !p.mobile && p.number !== '110');
    const ownChannel = ownPhone || (c.urls || []).some(u => u.official) || /방문|누리집|홈페이지/.test(text);
    if (conf.level === 'low') genericBuild(result, c, { keepDirection: key === 'court' });
    // 조건부 과태료(아직 매겨지지 않음): '안내문에 적힌 일(검사·신고·갱신 등)' 대신 문서의 할 일 문장
    else if (key === 'fine' && c.stage === 'conditional') {
      genericBuild(result, c, { keepLabel: true, keepBasis: true, prefix: '아직 과태료를 내라는 게 아니에요.' });
      result.confidence = 'high'; result.confidenceNote = '';
    }
    // 내는 문서인데 마감이 '내는 말'이 아닌 문장의 날짜면(방과후 수강 포기 연락 12/15) '납부' 문장의 날짜로 바꾸고, 다른 날짜의 할 일은 따로 적어요
    if (result.direction === 'pay' && result.deadline && result.scam.level === 'low') {
      const rows = sentences9(text).filter(x => !COND9.test(x) || /까지/.test(x)).map(x => ({ s: x, ds: extractDates(x, t0).filter(d => d.dday >= 0 && !d.isRangeStart) })).filter(x => x.ds.length);
      const isPay = x => (verbClass(x.s) === 'pay' || /납부|수납|입금\s*기한|내실\s*날/.test(x.s)) && !/포기|취소|환불|연락|문의/.test(x.s);
      const payRows = rows.filter(isPay);
      const inPay = payRows.some(x => x.ds.some(d => isoDate(d.date) === result.deadline.iso));
      if (payRows.length && !inPay) {
        const nd = payRows[0].ds[payRows[0].ds.length - 1];
        const oldF = (([y, m, dd]) => fmtSmart(new Date(y, m - 1, dd), t0))(result.deadline.iso.split("-").map(Number)), newF = fmtSmart(nd.date, t0);
        const other = rows.find(x => x.ds.some(d => isoDate(d.date) === result.deadline.iso));
        result.deadline = Object.assign({}, result.deadline, { iso: isoDate(nd.date), text: fmtDate(nd.date), dday: nd.dday, ddayText: ddayText(nd.dday), ddayWords: ddayWords(nd.dday), urgency: urgency(nd.dday), label: '돈 내기 마감', time: nd.time || '' });
        const sw = x => String(x || '').split(oldF + '까지').join(newF + '까지');
        result.summary = sw(result.summary); result.actions = (result.actions || []).map(sw);
        if (other) {
          const line = amountWords(plainify(other.s)).replace(/하실\s*경우/g, '하려면').replace(/[.\s]*$/, '.');
          result.actions.splice(1, 0, line);
          result.summary = `${result.summary.replace(/\s+$/, '')} 따로, ${line}`;
        }
      }
    }
    // 틀 문장 점검: 문서에 근거가 없는 사실은 걷어 내요
    const has = re => re.test(text);
    const scrub = (arr, re, ok) => (ok ? arr : arr.filter(x => !re.test(x)));
    result.actions = scrub(result.actions || [], /고용센터에 가서|고용센터에 연락해 날짜를 바꾸세요|날짜를 바꾸세요/, has(/고용\s*센터/) && has(/방문|출석|실업\s*인정/));
    result.actions = scrub(result.actions, /링크에 계좌번호를 넣지/, (c.urls || []).length > 0);
    result.actions = scrub(result.actions, /20%/, has(/20\s*%/));
    if (!has(/20\s*%/) && /20%/.test(result.summary)) result.summary = result.summary.split(/(?<=[.!?])\s+/).filter(x => !/20%/.test(x)).join(' ');
    if (!has(/고용\s*센터/) && /고용센터에 가서 /.test(result.summary)) result.summary = result.summary.replace(/고용센터에 가서 /g, '');
    if (!(c.urls || []).length && /링크에 계좌번호/.test(result.caution || '') && !/환급|돌려/.test(text)) result.caution = null;
    // 문서에 자기 연락처가 있으면 틀의 110(정부민원안내콜센터)은 넣지 않아요
    if (ownChannel && !has(/(?:^|\D)110(?:\D|$)/) && (['general', 'admin', 'fine', 'utility', 'lease', 'school'].includes(key) || conf.level === 'low')) result.contacts = (result.contacts || []).filter(x => x.number !== '110');
    // 연락처 이름: 문서의 이름을 써요
    // 마감 이름: 돈을 내지 않는 문서에 '돈 내기 마감'을 쓰지 않아요
    if (result.deadline && /돈 내기 마감/.test(result.deadline.label) && result.direction !== 'pay') {
      const near = text;
      result.deadline.label = /답|회신|연락/.test(near) ? '답할 마감' : /제출|신청/.test(near) ? '서류 내기 마감' : '마감';
    }
    for (const d of result.dates || []) if (d.label === '돈 내기 마감' && result.direction !== 'pay' && key === 'lease') d.label = '답할 마감';
    // 금액 칸 이름: '금액'만으로 두지 않아요
    if (result.amount && result.amount.label === '금액') result.amount.label = result.direction === 'pay' ? (OVERDUE_RE.test(text) || /체납/.test(text) ? '밀린 돈(내야 할 돈)' : '내야 할 돈') : result.direction === 'receive' ? '받을 돈' : '문서에 적힌 금액';
    let relabeled = false;
    for (const b of result.amountBreakdown || []) if (b.label === '금액' || b.label === '내야 할 돈') { const nm = itemName(text, (c.amounts.find(a => a.value === b.value) || {}).idx || 0); if (nm) { b.label = nm; relabeled = true; } }
    if (relabeled && result.amountNote) result.amountNote = `${result.amount.text} = ${result.amountBreakdown.map(b => `${b.label} ${b.text}`).join(' + ')}`;
    // 내야 하는 문서: 문서에 적힌 '안 내면' 결과(압류·정지 등)를 요약 첫 줄에 붙여요(재산세 체납 예고)
    if (result.confidence === 'high' && result.direction === 'pay' && ['tax', 'health_ins', 'pension', 'utility', 'fine', 'general'].includes(key) && !/압류|영치|정지|중단|끊/.test(result.summary)) {
      const cons = consequence9(text);
      if (cons && /압류|영치|정지|중단|끊|공급|포기/.test(cons) && cons.length <= 90) result.summary = `${result.summary.replace(/\s+$/, '')} ${cons}`.replace(/\s{2,}/g, ' ');
    }
    // 과태료: 무슨 위반인지 요약 첫 줄에(정기검사 안 받음·보험 미가입), '고치면 줄어요' 문장은 할 일 맨 앞에
    if (key === 'fine' && c.lay2 && c.lay2.violation) {
      const vp = violationPlain9(c.lay2.violation);
      if (vp && !/않아서/.test(result.summary)) result.summary = result.summary.replace(/^'[^']*' 때문에 /, '').replace(/^/, vp + ' ');
      const rem = remedy9(text);
      if (rem && !/건강\s*진단/.test(c.lay2.violation) && !result.actions.some(a => a.includes(rem.slice(0, 10)))) {
        const rm = rem.match(/^(.*?)\s*(제출하시면|제출하면|내시면|내면|받으시면|받으면|가입하시면|가입하면|하시면|하면)\s+(.*)$/);
        const verb = rm && { 제출하시면: '내세요', 제출하면: '내세요', 내시면: '내세요', 내면: '내세요', 받으시면: '받으세요', 받으면: '받으세요', 가입하시면: '가입하세요', 가입하면: '가입하세요', 하시면: '하세요', 하면: '하세요' }[rm[2]];
        const remLine = rm ? `${rm[1]} ${verb}. 그러면 ${rm[3].replace(/[.]$/, '').replace(/감경될/, '줄어들')}(문서에 적힌 대로).` : `${rem.replace(/[.]$/, '')}(문서에 적힌 대로).`;
        result.actions.unshift(`${result.deadline && result.deadline.dday >= 0 ? fmtShortIso(result.deadline.iso) + '까지 ' : ''}${remLine} 의견서와 함께 내세요.`.replace(/\s{2,}/g, ' '));
        if (!/줄어|감경/.test(result.summary)) result.summary = result.summary.replace(/\s*$/, ' ' + rem);
      }
    }
    // 집 문자: '확인금·가계약금'처럼 계약서에 없는 돈을 먼저 보내라는 말은 한마디 주의해요
    if (key === 'lease' && /(확인금|가계약금|예약금|선입금)[^.]{0,80}?(?:보내|입금|송금|계좌)/.test(text)) {
      const w = (text.match(/확인금|가계약금|예약금|선입금/) || [])[0];
      const line = `'${w}'처럼 계약서에 없는 돈을 먼저 보내라는 말은 조심하세요. 보내기 전에 계약서의 집주인·계좌가 맞는지 확인하고, 왜 내는 돈인지 문자로 받아 두세요.`;
      result.caution = result.caution ? `${line} ${result.caution}` : line;
    }
    // 짧은 월세 인상 문자: 물어볼 곳은 집주인
    if (key === 'lease' && !(c.phones || []).length && !result.actions.some(a => /집주인/.test(a))) result.actions.push('궁금한 건 집주인에게 직접 물어보세요.');
    // 사람에게 맞히는 예방접종 문구는 동물 문서에 쓰지 않아요(확신 문턱에서 걸러요)
    result.calendarOk = !!result.deadline && result.deadline.dday >= 0 && result.scam.level === 'low' && key !== 'smishing';
    result.quickQuestions = quickQuestionsFor(result);
    const fx = fixJosaText;
    result.summary = fx(result.summary); result.ifIgnore = fx(result.ifIgnore); result.caution = fx(result.caution);
    result.actions = (result.actions || []).map(fx);
    result.oneLine = fx(oneLineOf(result));
    result.shareText = shareTextFor(result);
    if (conf.level === 'low') result.confidenceWhy = conf.why;
    return result;
  }

  /* ---------- 종합 ---------- */
  function analyze(raw, opts = {}) {
    const today = opts.today ? new Date(opts.today) : new Date();
    const t0 = dateOnly(today);
    const rawText = normalize(raw);
    // 7차: 사진 글자(OCR)에서 온 글이면 숫자 사이에 낀 O·o·l·I를 0·1로 고쳐 읽어요. 고친 자리는 ocrDoubts에 남겨요.
    const text = opts.ocr ? fixOcrDigits(rawText) : rawText;
    if (!text) return null;
    const dates = extractDates(text, today);
    const amounts = extractAmounts(text);
    const phones = extractPhones(text);
    const urls = extractUrls(text);
    const scam = scamCheck(text, urls, phones);
    const type = detectType(text, scam, urls);
    const key = reclassify(type.key, text);
    const subtype = detectSubtype(key, text);
    const stage = key === 'fine' && subtype === 'fine'
      ? (OVERDUE_RE.test(text) && !/사전\s*통지/.test(text) ? 'overdue'
        : /사전\s*통지|의견\s*(?:제출|진술)|부과\s*예정/.test(text) ? 'notice'
          : CONDITIONAL_FINE.test(text) && !IMPOSED_FINE.test(text) ? 'conditional' : 'bill')
      : '';
    // 법원 서류의 '청구금액'은 아직 확정된 돈이 아니에요
    if (key === 'court') for (const a of amounts) if (a.label === '내야 할 돈' || a.label === '금액' || a.label === '받을 수 있는 돈') a.label = '청구하는 돈';
    // 아직 매겨지지 않은 과태료(조건문)는 '낼 돈'이 아니라고 이름표를 바꿔요
    // 10차(일반화): 조건문 과태료 문서라도 '내는 말'에 붙은 진짜 낼 돈(보증료·교육비)은 그대로 둬요. 과태료라는 이름표만 바꿔요
    if (stage === 'conditional') for (const a of amounts) if (a.label === '과태료') a.label = '안 하면 나올 수 있는 과태료';
    if (key === 'admin' && ['car_inspection', 'license_renewal'].includes(subtype)) for (const a of amounts) if (['과태료', '내야 할 돈', '금액'].includes(a.label)) a.label = '안 하면 나올 수 있는 과태료';
    const direction = detectDirection(key, text, amounts, subtype, stage);
    const sender = extractSender(text);
    const warnings = [];
    let deadline = pickDeadline(dates);
    const docDeadline = deadline;
    let relativeDeadline = null;

    // 받은 날부터 세는 기한(지급명령 2주, 소장 30일, 범칙금 10일 등)
    const rel = text.match(/(?:송달\s*받은|송달된|받은|수령한|통지를\s*받은|통고(?:처분)?(?:서)?를?\s*받은)\s*날(?:로)?부터\s*(\d+)\s*(주일|주|일)\s*(?:이내|안에|내)/);
    let relDays = rel ? +rel[1] * (rel[2].startsWith('주') ? 7 : 1) : 0;
    if (!relDays && key === 'court' && subtype === 'payment_order') relDays = 14;
    if (!relDays && key === 'court' && subtype === 'complaint') relDays = 30;
    if (!relDays && key === 'fine' && subtype === 'penalty_ticket') relDays = 10;
    if (key === 'court' && subtype === 'inheritance') relDays = 0;
    const span = n => (n % 7 === 0 && n <= 28 ? n / 7 + '주' : n + '일');
    if (relDays && (key === 'court' || subtype === 'penalty_ticket' || subtype === 'objection' || !deadline)) {
      const what = key === 'court' ? (subtype === 'complaint' ? '답변서 마감' : '이의신청 마감') : subtype === 'objection' ? '이의제기 마감' : subtype === 'penalty_ticket' ? '돈 내기 마감' : '마감';
      relativeDeadline = { days: relDays, from: '서류를 받은 날', text: `서류를 받은 날부터 ${span(relDays)} 안` };
      const got = dates.find(d => d.label === '받은 날');
      if (got) {
        const dd = addDays(got.date, relDays);
        deadline = { date: dd, dday: daysBetween(dd, t0), label: what, note: `서류를 받은 날부터 ${span(relDays)}` };
      } else {
        // 발송일만 있으면 마감을 단정하지 않아요(실제 받은 날은 더 늦어요)
        // 단, 범칙금 통고서에 납부기한이 적혀 있으면 그 날을 마감으로 써요(5차 심사4-7). '받은 날부터 10일'은 보조 설명이에요.
        const printed = subtype === 'penalty_ticket' && docDeadline && docDeadline.dday >= 0 && /마감/.test(docDeadline.label) ? docDeadline : null;
        if (printed) deadline = Object.assign({}, printed, { label: '돈 내기 마감', note: '문서에 적힌 납부기한이에요(법은 받은 날부터 10일)' });
        else if (key === 'court' || subtype === 'penalty_ticket' || subtype === 'objection') deadline = null;
        if (dates.some(d => d.label === '보낸 날')) warnings.push(`기한은 보낸 날이 아니라 서류를 받은 날부터 세요. 받은 날짜를 적어 두세요.`);
      }
    }

    // 받은 날이 아니라 '안 날'부터 세는 기한(상속 3개월, 행정심판 90일)
    if (key === 'court' && subtype === 'inheritance') {
      relativeDeadline = { days: null, months: 3, from: '돌아가신 것을 안 날', text: '돌아가신 것을 안 날부터 3개월 안' };
    }
    if (key === 'admin' && subtype === 'appeal') {
      relativeDeadline = { days: 90, from: '처분을 안 날', text: '처분을 안 날부터 90일 안' };
    }

    // 집 계약: 만료일로 법이 정한 기한 계산
    let leaseInfo = null;
    const increase = key === 'lease' ? findIncrease(text) : null;
    if (key === 'lease') {
      for (const d of dates) if (d.label === '답장 마감') d.label = '집주인이 정한 답장 마감';
      if (deadline && deadline.label === '답장 마감') deadline.label = '집주인이 정한 답장 마감';
      const end = dates.find(d => d.label === '계약 끝나는 날' && d.dday > 0);
      if (end) {
        const twoBefore = addMonths(end.date, -2), sixBefore = addMonths(end.date, -6);
        leaseInfo = { end: end.date, twoBefore, sixBefore };
        if (subtype === 'tenant_request') {
          if (t0 <= twoBefore) deadline = { date: twoBefore, dday: daysBetween(twoBefore, t0), label: '갱신 요구 마감', note: '법이 정한 마감: 계약 끝나기 2개월 전' };
          else warnings.push('계약 끝나기까지 2개월이 안 남았어요. 갱신요구권은 끝나기 2개월 전까지만 쓸 수 있어요. 대한법률구조공단(132)에 상담하세요.');
          if (t0 < sixBefore) leaseInfo.early = true;
        }
        if (subtype === 'refusal' && t0 > twoBefore) {
          leaseInfo.late = true;
          warnings.push('계약 끝나기 2개월 전이 지나서 온 거절 통지예요. 그 전에 집주인이 아무 말이 없었다면 계약이 저절로 이어졌을 수 있어요. 대한법률구조공단(132)에 상담하세요.');
        }
        if (subtype === 'renewal') {
          if (t0 <= twoBefore) {
            const asked = deadline && deadline.label !== '계약 끝나는 날' ? deadline : null;
            if (!asked || dateOnly(asked.date) > twoBefore) {
              leaseInfo.askedBy = asked ? asked.date : null;
              deadline = { date: twoBefore, dday: daysBetween(twoBefore, t0), label: '세입자 답장 마감', note: '법이 정한 마감: 계약 끝나기 2개월 전' };
            }
          } else {
            warnings.push('계약 끝나기까지 2개월이 안 남았어요. 집주인이 6개월~2개월 전 사이에 아무 말도 안 했다면 계약이 저절로 이어졌을 수 있어요.');
            if (deadline && deadline.label === '계약 끝나는 날') deadline = null;
          }
          if (t0 < sixBefore) leaseInfo.early = true;
        }
      }
      if (end && subtype === 'termination' && t0 < end.date) {
        leaseInfo.beforeEnd = true;
        warnings.push(`계약은 ${fmtShort(end.date)}까지예요. 계약 기간이 남았으면 집주인 혼자 계약을 끝낼 수 없는 게 원칙이에요. 대한법률구조공단(132)에 상담하세요.`);
      }
      if (end) leaseInfo.daysLeft = daysBetween(end.date, t0);
      if (deadline && deadline.label === '계약 끝나는 날') deadline = null;
      // 해지 통보의 '집 비우라는 날'은 마감으로 내세우지 않아요(일방 해지는 원칙적으로 안 돼요)
      if (subtype === 'termination') deadline = null;
    }

    // 문서의 요일이 달력과 다를 때(사칭이나 오타일 수 있어요)
    let weekdayWarning = '';
    for (const d of dates) if (d.weekdayMismatch) {
      weekdayWarning = `문서에는 ${d.date.getMonth() + 1}월 ${d.date.getDate()}일이 ${d.weekdayMismatch.written}요일로 적혀 있지만, 달력으로는 ${d.weekdayMismatch.actual}요일이에요. 날짜가 맞는지 보낸 곳에 확인하세요.`;
      warnings.unshift(weekdayWarning);
      break;
    }

    if (deadline && deadline.label === '날짜') deadline.label = direction === 'receive' ? '신청 마감' : '마감';
    // 7차: 마감 이름을 문서의 일에 맞춰요(접종 마감·처분 마감·돈 내기 마감)
    if (deadline && deadline.label === '마감') deadline.label = subtype === 'vaccination' ? '접종 마감' : subtype === 'farmland' ? '처분 마감' : (key === 'school' || subtype === 'daycare_fee') && direction === 'pay' ? '돈 내기 마감' : '마감';
    // 7차(일반인 B5): 공사 단수는 '물 끊기는 날'(달력에 넣을 수 있게)
    if (!deadline && key === 'utility' && subtype === 'outage_work') {
      const ev = dates.find(d => d.dday >= 0);
      if (ev) deadline = { date: ev.date, dday: ev.dday, label: /정전|단전/.test(text) ? '전기 끊기는 날' : '물 끊기는 날', time: ev.time || '' };
    }
    if (deadline && key === 'tax' && subtype === 'annual_prepay') { deadline.label = '연납 신청 마감'; deadline.note = '신청은 고를 수 있어요(안 해도 불이익 없음)'; }
    if (deadline && key === 'general' && subtype === 'loan_repay' && deadline.label === '마감') deadline.label = '갚기 마감';
    if (deadline && key === 'general' && subtype === 'certified_mail') { deadline.label = '상대가 정한 기한'; deadline.note = '법이 정한 기한은 아니에요'; }
    // 마감이 아니라 '가는 날'이 핵심인 문서(병원 예약·예비군·출석요구·경매 매각기일)는 그날을 달력에 넣을 수 있게 줘요
    if (!deadline) {
      const EVENT = { 'medical:appointment': '예약 날짜', 'admin:military': '가야 하는 날', 'general:police_summons': '출석하는 날', 'general:fraud_summons': '출석하는 날', 'general:labor_summons': '출석하는 날', 'court:asset_disclosure': '출석하는 날', 'general:jobseeker_pay': '가야 하는 날', 'general:club_fee': '모이는 날', 'general:safety_visit': '방문 오는 날', 'admin:pickup': '받으러 갈 수 있는 날' }[key + ':' + subtype];
      const ev = EVENT && (dates.find(d => d.dday >= 0 && d.label === EVENT) || dates.find(d => d.dday >= 0 && !['보낸 날', '받은 날', '위반한 날', '바뀌는 날', '돈 들어오는 날', '번호판을 떼어 간 날'].includes(d.label)));
      if (ev) deadline = { date: ev.date, dday: ev.dday, label: EVENT, time: ev.time || '' };
    }
    let amount = pickAmount(amounts, direction);
    // 8차(일반인 2차): 새 세부 종류의 마감·금액(정산 입금일·보증금 반환·재취업활동 입력·농지 1년 등)
    const lay2 = pre8({ key, subtype, direction, stage, text, dates, amounts, amount, deadline, t0 });
    if (lay2.deadline !== undefined) deadline = lay2.deadline;
    if (lay2.amount !== undefined) amount = lay2.amount;
    if (lay2.relativeDeadline) relativeDeadline = lay2.relativeDeadline;
    // 9차: 체류기간 만료일·'내는 말'에 붙은 마감
    const lay9 = pre9({ key, subtype, direction, text, dates, deadline: deadline && ['school', 'general', 'utility', 'admin'].includes(key) ? deadline : null, t0 });
    if (lay9.deadline) deadline = lay9.deadline;
    const terms = findTerms(text);
    const diff = difficulty(text, terms);
    const plainSentences = key === 'smishing' ? [] : extractActions(text);
    const T = TYPES[key];
    const R = refine9(key, subtype, text, refine8(key, subtype, text, refine7(key, subtype, text, refine(key, subtype, text, T, { direction, stage, deadline }), { direction, stage, deadline, amounts }), { direction, stage, deadline, amounts, lay2, t0 }), { direction, stage, deadline, lay2, t0 });
    const leaseWarning = key === 'lease' ? (warnings.find(w => /2개월|계약 기간이 남았으면/.test(w)) || '') : '';
    const accounts = extractAccounts(text);
    const breakdown = amountBreakdown(amounts, amount, text);
    const asks = key === 'smishing' || key === 'notice' ? [] : extractAsks(text, today);
    const ocrDoubts = ocrDoubtsOf(rawText, !!opts.ocr);
    const ctx = { key, subtype, direction, stage, deadline, amount, amounts, dates, scam, text, leaseInfo, relativeDeadline, T, R, increase, leaseWarning, urls, phones, t0, accounts, breakdown, asks, ocrDoubts, opts, lay2, lay9 };
    const actions = personalActions(ctx);
    let summary = makeSummary(ctx, sender);
    if (deadline && deadline.dday < 0 && key !== 'smishing' && key !== 'notice') summary += ` 마감일(${deadline.date.getMonth() + 1}월 ${deadline.date.getDate()}일)이 이미 지났어요. 보낸 곳에 바로 확인하세요.`;
    let ifIgnore = R.ifIgnore;
    let ifIgnoreDetail = R.ifIgnoreDetail || '';
    // 집 계약(심사5-1): 이 통지의 마감(집주인이 정한 답장 기한)을 먼저 말하고, 법의 기본값(묵시적 갱신)은 그다음에 말해요
    if (key === 'lease' && subtype === 'renewal' && leaseInfo) {
      const asked = dates.find(d => d.label === '집주인이 정한 답장 마감' && d.dday >= 0);
      const endOnSilence = /(?:회신|답|연락)(?:이)?\s*없(?:을|으면|는)[^.\n]{0,40}(?:만료|종료|끝|원하지\s*않|거절|간주)/.test(text);
      if (asked || endOnSilence) {
        const head = asked
          ? `집주인은 ${fmtShort(asked.date)}까지 ${endOnSilence ? '답이 없으면 계약이 끝난 것으로 보겠다고 했어요.' : '답을 달라고 했어요.'}`
          : '집주인은 답이 없으면 계약이 끝난 것으로 보겠다고 했어요.';
        const inWindow = t0 >= dateOnly(leaseInfo.sixBefore) && t0 <= dateOnly(leaseInfo.twoBefore);
        // 숫자는 집주인이 정한 날짜 하나만(심사5-3: 안 하면 생기는 일은 숫자 2개 이하). 법이 정한 마감은 위 마감 칸에 있어요.
        const mid = inWindow
          // 5차 심사5-1: '이어지지 않을 수 있어요' 대신 결과를 바로 말해요
          ? ' 집주인 말만으로 계약이 끝나지는 않지만, 법이 정한 마감(계약 끝나기 두 달 전)까지 계약을 이어 가겠다고 알리지 않으면 계약을 이어 가자고 요구할 권리(갱신요구권)를 잃어요. 계속 살고 싶다면 그 전에 집주인에게 문자로 알리세요.'
          : t0 < dateOnly(leaseInfo.sixBefore)
            ? ' 이 통지는 계약 끝나기 여섯 달 전보다 일찍 왔어요. 집주인이 여섯 달~두 달 전 사이에 다시 알리지 않으면 계약이 같은 조건으로 2년 더 이어질 수 있어요.'
            : ' 계약 끝나기 두 달 전이 지나서 온 통지라, 계약이 저절로 이어졌을 수 있어요. 대한법률구조공단에 상담하세요.';
        ifIgnore = head + mid;
        ifIgnoreDetail = '갱신요구권을 쓰면 2년 더 살 수 있고, 보증금·월세는 5%까지만 올릴 수 있어요. 집주인이 계약 끝나기 6개월~2개월 전 사이에 아무 통지도 하지 않았다면, 계약은 같은 조건으로 2년 더 이어져요(묵시적 갱신).';
      }
    }
    // 문서 속 대표번호가 그 기관의 공식 대표번호와 다르면 견주어 알려 줘요(심사4-9). 확실한 대표번호만 견줘요.
    const contactChecks = key === 'smishing' ? [] : checkContacts(text, phones);
    for (const cc of contactChecks) warnings.push(`문서에 적힌 번호(${cc.found})는 ${cc.org} 대표번호(${cc.official})와 달라요. 전화하기 전에 대표번호로 진짜인지 확인하세요.`);
    // 링크 없이 돈·전화를 노리는 사기는 '누르면'이 아니라 '보내면' 생기는 일을 알려요
    if (key === 'smishing' && !urls.length) ifIgnore = '돈이나 상품권을 보내거나 문자 속 번호로 전화하면 돈을 잃을 수 있어요. 한번 보낸 돈은 되찾기 어려워요. 보내지 않으면 괜찮아요.';

    scam.advice = scamAdvice(scam, key, direction, subtype);
    let caution = makeCaution(ctx);
    // 요일이 다르면 다른 확인 문구보다 먼저 보여 줘요
    if (weekdayWarning && key !== 'smishing') caution = caution ? `${weekdayWarning} ${caution}` : weekdayWarning;
    else if (warnings.length && !caution) caution = warnings[0];

    // 가족에게 물어볼 질문
    const ask = [];
    if (deadline) ask.push(`${fmtShort(deadline.date)}까지 꼭 해야 하는 게 맞는지`);
    if (amount) ask.push(`${josa(amount.text, '이', '가')} 맞는 금액인지`);
    if (scam.level !== 'low') ask.push('이 문자가 진짜인지');
    if (!ask.length) ask.push('내가 따로 해야 할 일이 있는지');

    // 풀이 문장(할 일·안 하면 생기는 일)에 나온 법 낱말도 풀어 줘요(원문에 없어도: 갱신요구권·묵시적 갱신 등)
    const said = [...actions, ifIgnore, ifIgnoreDetail, scam.advice || '', caution || ''].join(' ');
    for (const w of ['갱신요구권', '묵시적 갱신', '임차권등기명령', '즉결심판', '즉시항고', '배당요구', '반환일시금', '공매', '징수유예', '한정승인', '상속포기', '확정일자', '전입신고', '압류', '지급정지', '운송장 번호', '영치', '환수', '확진검사'])
      if (said.includes(w) && G.GLOSSARY[w] && !terms.some(t => t.word === w || t.meaning === G.GLOSSARY[w])) {
        const rank = TERM_RANK(w);
        terms.push({ word: w, meaning: G.GLOSSARY[w], idx: 1e9, rank, important: rank === 0, minor: rank === 2, fromResult: true });
      }
    terms.sort((a, b) => a.rank - b.rank || a.idx - b.idx);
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
      deadline: deadline ? { iso: isoDate(deadline.date), text: fmtDate(deadline.date), dday: deadline.dday, ddayText: ddayText(deadline.dday), ddayWords: ddayWords(deadline.dday), urgency: urgency(deadline.dday), label: deadline.label, note: deadline.note || '', time: deadline.time || '' } : null,
      relativeDeadline,
      dates: dates.map(d => ({ iso: isoDate(d.date), text: fmtDate(d.date), label: d.label, dday: d.dday, isDeadline: d.isDeadline, time: d.time || '' })),
      amount: amount ? { value: amount.value, text: amount.text, label: amount.label } : null,
      amounts: amounts.map(a => ({ value: a.value, text: a.text, label: a.label })),
      actions,
      plainSentences,
      ifIgnore,
      ifIgnoreDetail,
      basis: R.basis,
      basisTitle: basisTitle(R.basis, key),
      increase,
      contacts: markMismatch(mergeContacts(phones, R.contacts, scam.level), contactChecks),
      contactChecks,
      urls,
      terms: terms.slice(0, 16),
      scam,
      difficulty: diff,
      ask
    };
    // '누리집'은 처음 나올 때 한 번만 '누리집(홈페이지)'로 함께 써요(심사5-6)
    let shown = false;
    const firstHome = v => { if (shown || typeof v !== 'string' || !/누리집(?!\()/.test(v)) return v; shown = true; return v.replace(/누리집(?!\()/, '누리집(홈페이지)'); };
    result.summary = firstHome(result.summary);
    result.caution = firstHome(result.caution);
    result.warnings = result.warnings.map(firstHome);
    scam.advice = firstHome(scam.advice);
    result.actions = result.actions.map(firstHome);
    result.ifIgnore = firstHome(result.ifIgnore);
    result.ifIgnoreDetail = firstHome(result.ifIgnoreDetail);
    post7(result, ctx);
    post8(result, ctx);
    post9(result, ctx);
    post10(result, ctx);
    result.faq = localFaq(result);
    result.localTranslations = localTranslations(result);
    return result;
  }

  /* ---------- 문서 속 번호 vs 기관 공식 대표번호(확실한 것만, 2026년 12월 확인) ---------- */
  const OFFICIAL_PHONES = [
    [/국민건강보험|건강보험공단/, '국민건강보험공단', ['1577-1000']],
    [/국민연금/, '국민연금공단', ['1355']],
    [/한국전력|한전(?![가-힣])/, '한국전력', ['123']],
    [/금융감독원|금감원/, '금융감독원', ['1332']],
    [/한국장학재단/, '한국장학재단', ['1599-2000']],
    [/한국도로공사/, '한국도로공사 고속도로 콜센터', ['1588-2504']],
    // 7차(일반인 A2): 홈택스 상담센터(1544-9944)도 국세청 공식 번호예요
    [/국세청/, '국세상담센터', ['126', '1544-9944']],
    // 6차(5차 심사4-10): 근로복지공단·고용노동부(지역 번호는 지사일 수 있어 견주지 않아요)
    [/근로복지공단/, '근로복지공단', ['1588-0075']],
    [/고용노동부|고용\s*센터|노동청/, '고용노동부 고객상담센터', ['1350']]
  ];
  function checkContacts(text, phones) {
    const out = [];
    for (const [re, org, nums] of OFFICIAL_PHONES) {
      if (!re.test(text)) continue;
      // 대표번호 꼴(1577-0000, 3~4자리)과 개인 휴대폰만 견줘요. 지역 번호(02-, 051-)는 지사·담당 부서일 수 있어서 빼요.
      for (const p of phones) {
        const rep = /^1[5-9]\d{2}-\d{4}$/.test(p.number) || /^\d{3,4}$/.test(p.number) || p.mobile;
        if (!rep || nums.includes(p.number)) continue;
        if (/^\d{3,4}$/.test(p.number) && KNOWN_NUMBERS.has(p.number)) continue; // 110·112·132 같은 다른 공공 번호
        if (!out.some(x => x.found === p.number)) out.push({ org, official: nums.join('·'), found: p.number, mobile: !!p.mobile });
      }
    }
    return out;
  }
  function markMismatch(list, checks) {
    if (!checks.length) return list;
    const out = list.map(c => {
      const hit = checks.find(x => x.found === c.number);
      return hit && c.fromDoc ? Object.assign({}, c, { mismatch: true, name: `${c.name}(${hit.org} 대표번호와 달라요)` }) : c;
    });
    for (const cc of checks) if (!out.some(c => c.number === cc.official.split('·')[0])) out.unshift({ name: cc.org + '(공식 대표번호)', number: cc.official.split('·')[0], fromDoc: false });
    return out.slice(0, 5);
  }
  // 근거 줄 이름(화면의 '자세히 보기' 제목). 법 조문이면 법, 사기 예방 수칙이면 경찰·인터넷진흥원, 약관이면 약관(심사5-5)
  function basisTitle(basis, key) {
    const b = String(basis || '');
    if (!b) return '';
    if (key === 'smishing' || /경찰청|인터넷진흥원/.test(b)) return '경찰·한국인터넷진흥원 안내예요. 자세히 보기';
    if (/법|령|규칙|제\s*\d+\s*조/.test(b)) return '법에 정해진 내용이에요. 자세히 보기';
    if (/약관|규약/.test(b)) return '회사 약관·단지 규약에 따른 내용이에요. 자세히 보기';
    return '근거 자세히 보기';
  }

  function makeCaution(c) {
    const { key, subtype, direction, scam } = c;
    if (key === 'smishing') return null;
    if (scam.maybeReal) return scam.advice;
    if (subtype === 'inheritance') return '기한을 넘기면 빚까지 물려받을 수 있어요. 정하기 전에 가정법원이나 대한법률구조공단(132)에 꼭 물어보세요.';
    if (key === 'court') return '법원 서류는 기한을 놓치면 되돌리기 어려워요. 결정하기 전에 법원이나 대한법률구조공단(132)에 꼭 확인하세요.';
    // 기관 고지서에 개인 휴대폰 번호가 적혀 있으면 대표번호와 견주어 보게 해요(심사4-9)
    const OFFICIAL_NO = { health_ins: '국민건강보험공단 1577-1000', pension: '국민연금공단 1355', tax: '국세 126·지방세 110', fine: '정부민원안내콜센터 110' };
    if (['tax', 'health_ins', 'pension', 'utility', 'fine'].includes(key) && (c.phones || []).some(p => p.mobile) && subtype !== 'apartment') {
      const off = key === 'utility' ? (/전기|한전|한국전력/.test(c.text) ? '한국전력 123' : '고지서 뒷면의 회사 대표번호') : OFFICIAL_NO[key];
      return `기관 고지서에 개인 휴대폰 번호가 적혀 있어요. 그 번호로 돈을 보내거나 전화하지 말고, ${josaRo(off)} 먼저 확인하세요.`;
    }
    if (key === 'lease' && c.leaseWarning) return c.leaseWarning;
    if (key === 'lease' && subtype === 'termination') return '집을 비우라는 말에 바로 따르지 마세요. 대한법률구조공단(132)에 먼저 상담하세요.';
    if (key === 'lease' && subtype === 'deposit') return '보증금을 받기 전에는 이사하거나 주소를 옮기지 마세요. 먼저 대한법률구조공단(132)에 상담하세요.';
    if (key === 'utility' && subtype === 'cutoff') return /전기|한전|한국전력/.test(c.text) ? '끊기기 전에 한국전력(123)에 전화해 사정을 말하고, 나눠 낼 수 있는지 물어보세요.' : '끊기기 전에 고지서에 적힌 곳에 전화해 나눠 낼 수 있는지 물어보세요.';
    if (key === 'tax' && subtype === 'arrears') return '한 번에 내기 어려우면 압류 전에 세무서나 구청 세금 부서에 나눠 내기를 물어보세요.';
    if (key === 'general' && subtype === 'certified_mail') return '내용증명을 받았다고 바로 돈을 보내지 마세요. 내용이 맞는지 대한법률구조공단(132)에 먼저 상담하세요.';
    if (key === 'fine' && (subtype === 'objection' || c.stage === 'conditional')) return null;
    if (key === 'medical' && subtype === 'bill') return '돈을 내기 전에 병원 이름과 금액이 맞는지 확인하세요.';
    if (key === 'lease') return '집 계약은 큰돈이 걸려 있어요. 답하기 전에 계약서를 다시 보고, 헷갈리면 대한법률구조공단(132)에 물어보세요.';
    if (key === 'fine') return '돈을 내기 전에 위반 날짜·장소가 맞는지, 보낸 기관이 맞는지 확인하세요.';
    // 7차(6차 심사4-9): 구직급여 지급 안내에는 '돌려받는 돈' 문구 대신 받는 돈에 맞는 말을 해요
    if (key === 'general' && subtype === 'jobseeker_pay') return '구직급여는 고용센터나 고용24(work24.go.kr)에서만 처리돼요. 문자 링크로 계좌를 바꾸라고 하면 사기예요.';
    if (direction === 'receive') return '돌려받는 돈은 공식 누리집이나 기관 창구에서만 신청하세요. 문자 링크에 계좌번호를 넣지 마세요.';
    if (direction === 'pay' && ['tax', 'health_ins', 'pension', 'utility'].includes(key)) return '돈을 내기 전에 금액과 보낸 곳이 맞는지 확인하세요.';
    return null;
  }

  const EVENT_LABELS = ['예약 날짜', '가야 하는 날', '출석하는 날', '모이는 날', '방문 오는 날', '받으러 갈 수 있는 날', '돈 빠져나가는 날'];
  /* 6차(5차 심사4): 새 세부 종류의 요약·할 일. 날짜·시각·금액은 분석기가 뽑은 값만 넣어요. */
  function special6(c) {
    const { key, subtype, deadline, amount, text, dates } = c;
    const day = deadline && deadline.dday >= 0 ? fmtShort(deadline.date) : '';
    const at = day ? day + (deadline.time ? ' ' + deadline.time : '') : '';
    const amt = amount ? amount.text : '';
    const obj = w => josa(w, '을', '를');
    const place = (text.match(/(?:장소|출석\s*장소)\s*[:：]\s*([^\n.]{2,30})/) || text.match(/((?:제\s*)?\d{2,4}\s*호\s*법정)/) || text.match(/\d{1,2}:\d{2}\s*([가-힣0-9 ]{2,16}(?:과|팀|실|센터))(?:로|으로|에)/) || [])[1];
    const where = place ? place.trim() : '';
    if (key === 'general' && subtype === 'fraud_summons') return {
      summary: `실업급여 부정수급이 의심된다며 사실을 확인하러 나오라는 출석 요구예요. ${at ? at + '에 ' : ''}${where ? where + josa(where, '으로', '로').slice(where.length) + ' ' : ''}가야 해요. 아직 돈을 돌려 내라는 결정은 아니에요.`,
      actions: [`${at ? at + '에 ' : '적힌 날짜에 '}${where || '고용센터'}에 가세요. 신분증을 챙기세요.`, '일한 날·번 돈·구직활동을 보여 줄 자료(통장 내역, 근무 기록)를 가져가세요.', '그날 못 가면 미리 고용센터에 전화해 날짜를 바꾸세요. 그냥 안 가면 구직급여가 멈출 수 있어요.', '궁금하면 고용노동부 고객상담센터(1350)에 물어보세요.']
    };
    if (key === 'general' && subtype === 'labor_summons') return {
      summary: `고용노동청이 진정 사건 때문에 나오라는 출석 요구예요. ${at ? at + '에 ' : ''}${where ? where + '에 ' : ''}가야 해요.`,
      actions: [`${at ? at + '에 ' : '적힌 날짜에 '}${where || '고용노동청'}에 가세요. 신분증을 챙기세요.`, '근로계약서·월급 통장 내역·출퇴근 기록처럼 일한 것을 보여 줄 자료를 가져가세요.', '그날 못 가면 미리 담당 근로감독관에게 전화해 날짜를 바꾸세요. 안 가면 사건이 끝날 수 있어요.', '궁금하면 고용노동부 고객상담센터(1350)에 물어보세요.']
    };
    if (key === 'court' && subtype === 'asset_disclosure') return {
      summary: `법원이 재산 목록을 가지고 나오라는 재산명시기일 통지예요. ${at ? at + '에 ' : ''}${where ? where + '에 ' : '법원에 '}가야 해요. 안 가면 감치(가두어 두는 것)될 수 있어요.`,
      actions: [`${at ? at + '에 ' : '적힌 기일에 '}재산목록을 가지고 ${where || '법원'}에 가세요.`, '재산목록은 빠짐없이 사실대로 쓰세요. 거짓으로 쓰면 처벌받을 수 있어요.', '날짜가 어려우면 미리 법원에 기일을 바꿔 달라고 신청하세요.', '어려우면 대한법률구조공단(132)에 무료로 상담하세요.']
    };
    if (key === 'general' && subtype === 'jobseeker_pay') {
      const pay = dates.find(d => d.label === '돈 들어오는 날');
      // 7차(일반인 A5): 온라인(고용24) 신청 문자에 '고용센터에 가서'라고 하지 않아요
      const online = /온라인|고용\s*24|워크넷|인터넷|모바일|누리집/.test(text), visit = /방문|출석|고용\s*센터에\s*(?:가|오|나와)/.test(text);
      const how = online && visit ? '고용센터에 가거나 고용24(온라인)에서' : online ? '고용24(온라인)에서' : visit ? '고용센터에 가서' : '';
      const until = deadline && deadline.isDeadline && !EVENT_LABELS.includes(deadline.label);
      const act = (text.match(/(재취업\s*활동|구직\s*활동)\s*(\d+)\s*회/) || []);
      return {
        summary: `구직급여(실업급여)${amt ? ' ' + amt : ''}${pay ? (pay.dday >= 0 ? '이 ' + fmtShort(pay.date) + '에 들어온다는' : '이 들어왔다는') : '를 받는'} 안내예요. ${day ? day + (until ? '까지' : '에') : '정해진 실업인정일에'} ${how ? how + ' ' : ''}실업인정을 받아야 다음 급여가 나와요.`,
        actions: [act[0] ? `${day ? day + (until ? '까지' : ' 전까지') : '실업인정일 전까지'} ${act[1].replace(/\s+/g, '')}을 ${act[2]}번 이상 하세요.` : '', `${day ? day + (until ? '까지' : '에') : '실업인정일에'} ${how ? how + ' ' : ''}실업인정을 신청하세요.`, '그동안 한 구직활동과 일한 날·번 돈을 사실대로 알리세요.', '그날 못 하면 미리 고용센터에 연락해 날짜를 바꾸세요.', '궁금하면 고용노동부 고객상담센터(1350)에 물어보세요.'].filter(Boolean).slice(0, 4)
      };
    }
    if (key === 'tax' && subtype === 'plate_seized') return {
      summary: `자동차세가 밀려서 자동차 번호판을 이미 떼어 갔다(영치)는 알림이에요. 밀린 세금${amt ? ' ' + obj(amt) : '을'} 내고 세무과에 가면 번호판을 돌려받아요.`,
      actions: [`밀린 자동차세${amt ? ' ' + obj(amt) : '를'} 내세요. 위택스나 은행에서 낼 수 있어요.`, '낸 뒤 영수증과 신분증을 가지고 세무과에 가서 번호판을 돌려받으세요(영치 해제).', '번호판을 돌려받기 전에는 차를 몰지 마세요.', '한 번에 내기 어려우면 세무과에 나눠 내기를 물어보세요.']
    };
    if (key === 'tax' && subtype === 'annual_prepay') return {
      summary: `자동차세 1년 치를 미리 내면(연납) 깎아 준다는 안내예요. 꼭 해야 하는 건 아니에요.${day ? ' 할인을 받으려면 ' + day + '까지 신청하세요.' : ''}`,
      actions: [`할인을 받고 싶으면 ${day ? day + '까지 ' : ''}위택스나 시청·구청 세금 부서에서 연납을 신청하고 내세요.`, '신청하지 않아도 괜찮아요. 그러면 6월과 12월에 원래대로 내요.']
    };
    if (key === 'general' && subtype === 'social_ins_arrears') {
      const what = /산재/.test(text) ? '산재보험료' : '고용보험료';
      return {
        summary: `밀린 ${what}${amt ? ' ' + obj(amt) : '를'} 내라는 독촉이에요.${day ? ' ' + day + '까지 내세요.' : ''}`,
        actions: [`${day ? day + '까지 ' : ''}밀린 ${what}${amt ? ' ' + obj(amt) : '를'} 내세요. 고지서의 가상계좌나 은행 앱으로 낼 수 있어요.`, '한 번에 내기 어려우면 근로복지공단(1588-0075)에 나눠 내기를 물어보세요.', '이미 냈다면 영수증을 챙겨 근로복지공단에 알리세요.']
      };
    }
    if (key === 'general' && subtype === 'toll') return {
      summary: `밀린 고속도로 통행료${amt ? ' ' + obj(amt) : '를'} 내라는 안내예요.${day ? ' ' + day + '까지 내세요.' : ''}`,
      actions: [`${day ? day + '까지 ' : ''}미납 통행료${amt ? ' ' + obj(amt) : '를'} 내세요. 한국도로공사 누리집이나 고속도로 콜센터(1588-2504)에서 낼 수 있어요.`, '내가 지나간 날짜·요금소가 맞는지 확인하세요.', '기한을 넘기면 부가통행료가 더 붙어요.']
    };
    return null;
  }
  function makeSummary(c, sender) {
    const sp = special9(c) || special8(c) || special7(c) || special6(c);
    if (sp) return sp.summary;
    const { key, subtype, direction, stage, deadline, amount, amounts, scam, relativeDeadline, text } = c;
    const when = deadline && deadline.dday >= 0 && !EVENT_LABELS.includes(deadline.label) ? fmtShort(deadline.date) + '까지' : '';
    const amt = amount ? amount.text : '';
    const find = label => amounts.find(a => a.label === label);
    const obj = w => josa(w, '을', '를');
    if (key === 'smishing') {
      const what = { prize: '당첨됐다며 돈을 먼저 내게 하는 사기', toll: '고속도로 통행료 안내인 척하는 사기', acquaintance: '아는 사람인 척하는 사기', loan_messenger: '대출을 미끼로 한 사기', family: '가족인 척하는 사기', loan: '대출을 미끼로 한 사기', money_offer: '돈을 벌게 해 준다는 사기', payment: '결제 알림인 척하는 전화 사기', fss: '금융감독원인 척하는 사기', prosecutor: '검찰인 척하는 사기', court: '법원인 척하는 사기', gift: '상품권을 사게 하는 사기', delivery: '택배 회사인 척하는 사기', bank: '은행·카드사인 척하는 사기', customs: '관세청인 척하는 사기', police: '경찰인 척하는 사기', qr: 'QR코드로 계좌를 빼내려는 사기', extortion: '협박해서 돈을 뜯으려는 사기', romance: '로맨스·투자 사기', utility: '전기·가스 회사인 척하는 사기', public: '공공기관인 척하는 사기', injection: 'AI를 속이려는 사기' }[scam.impersonates];
      return scam.level === 'high'
        ? `${what ? what + ' 문자일' : '사기 문자일'} 가능성이 높아요. 링크를 누르거나 돈을 보내지 마세요.`
        : scam.impersonates === 'payment'
          ? '결제 알림 문자예요. 내가 한 결제가 아니면 문자 속 번호 말고, 카드사 앱이나 카드 뒷면의 번호로 확인하세요.'
        : scam.solicit && !scam.strong
          ? '대출·투자·알바를 권하는 문자예요. 돈을 먼저 내라고 하면 사기예요. 링크와 메신저로 연락하지 마세요.'
          : '사기일 수도 있는 문자예요. 링크를 누르지 말고 보낸 곳에 직접 확인하세요.';
    }
    if (key === 'notice') {
      const what = subtype === 'delivery' ? '택배가 도착했다는' : subtype === 'bank' ? '통장·카드를 쓴 내역을 알려 주는' : subtype === 'auth' ? '인증번호를 알려 주는' : '';
      const sig = scam.signals || {};
      return `${what ? what + ' ' : ''}알림 문자예요. ${sig.link || sig.money || sig.messenger ? '링크나 돈 이야기가 있으니, 누르거나 보내기 전에 그 회사 대표번호로 확인하세요.' : subtype === 'auth' ? '인증번호는 누구에게도 알려 주지 마세요.' : '사기 신호는 찾지 못했어요.'}`;
    }
    if (direction === 'receive') {
      const got = find('돌려받을 돈') || find('받을 수 있는 돈');
      const head = got ? `${obj(got.text)} 받을 수 있다는 안내예요.` : /반환\s*일시금/.test(text) ? '그동안 낸 국민연금 보험료를 한꺼번에 돌려받는(반환일시금) 안내예요.' : /장려금/.test(text) ? '장려금을 받을 수 있다는 안내예요.' : /기초\s*연금/.test(text) ? '기초연금을 받을 수 있다는 안내예요.' : (key === 'tax' ? '낸 세금 일부를 돌려받을 수 있다는 안내예요.' : '돈이나 지원을 받을 수 있다는 안내예요.');
      return `${head} ${when ? when + ' 신청해야 받아요.' : '받으려면 신청이 필요한지 확인하세요.'}`;
    }
    // ---- 4차 심사 뒤 더한 세부 종류 ----
    const dayOf = label => c.dates.find(d => d.label === label && d.dday >= 0);
    const at = d => d ? fmtShort(d.date) + (d.time ? ' ' + d.time : '') : '';
    if (key === 'checkup' && subtype === 'result') return `건강검진 결과, 다시 검사(확진검사)를 받으라는 안내예요.${when ? ' ' + when + ' 검진기관에 가세요.' : ' 적힌 기한 안에 검진기관에 가세요.'}`;
    if (key === 'tax' && subtype === 'plate_seizure') return `자동차세가 밀려 번호판을 떼어 가겠다는(영치) 예고예요.${when ? ` ${when}${amt ? ' ' + obj(amt) : ' 밀린 세금을'} 내면 막을 수 있어요.` : amt ? ` 밀린 ${obj(amt)} 내면 막을 수 있어요.` : ''}`;
    if (key === 'general' && subtype === 'recovery') return `${/구직\s*급여|실업\s*급여/.test(text) ? '실업급여' : '받은 돈'}${amt ? ' ' + amt : ''}${amt && hasBatchim(amt) ? '을' : '를'} 돌려 내라는(환수) 통지예요.${when ? ' ' + when + ' 내야 해요.' : ''}`;
    if (key === 'general' && subtype === 'loan_repay') {
      const out = dayOf('돈 빠져나가는 날');
      return `${/학자금|장학재단/.test(text) ? '학자금대출' : '대출'} 상환금${amt ? ' ' + amt : ''}${out ? `이 ${fmtShort(out.date)}에 통장에서 빠져나간다는` : '을 갚으라는'} 안내예요.${out ? ' 그 전에 통장에 돈이 있는지 확인하세요.' : when ? ' ' + when + ' 내세요.' : ''}`;
    }
    if (key === 'general' && subtype === 'insurance_renewal') {
      // 10차(일반화): 만기일과 보험료 내는 마감이 다르면 둘을 따로 말해요('납입 기한'을 만기일이라고 하지 않아요)
      const end = c.dates.find(d => d.label === '보험 끝나는 날(만기일)' && d.dday >= 0) || (deadline && deadline.dday >= 0 && !/돈 내기/.test(deadline.label) ? deadline : null);
      const payBy = deadline && deadline.dday >= 0 && /돈 내기/.test(deadline.label) && (!end || +end.date !== +deadline.date) ? deadline : null;
      return `보험 만기(끝나는 날)와 갱신을 알려 주는 안내예요.${end ? ` 만기일은 ${fmtShort(end.date)}이에요.` : ''}${amt ? ` 갱신하면 보험료는 ${amt}이에요.` : ''}${payBy ? ` 계속 보장을 받으려면 ${fmtShort(payBy.date)}까지 보험료를 내세요.` : ' 계속 보장을 받으려면 만기일 전에 갱신하세요.'}`;
    }
    if (key === 'general' && subtype === 'deposit_contract') return `${/청약|분양|당첨/.test(text) ? '청약·분양 ' : ''}계약금${amt ? ' ' + amt : ''}${amt && hasBatchim(amt) ? '을' : '를'} 내라는 안내예요.${when ? ' ' + when + ' 내야 해요.' : ''} 큰돈이니 입금 계좌가 모집 공고의 계좌와 같은지 꼭 확인하세요.`;
    if (key === 'general' && subtype === 'club_fee') {
      const meet = dayOf('모이는 날');
      return `모임 회비${amt ? ' ' + amt : ''}${amt && hasBatchim(amt) ? '을' : '를'} 내 달라는 안내예요.${when ? ' ' + when + ' 내 달라고 해요.' : ''}${meet ? ` 모임은 ${at(meet)}이에요.` : ''}`;
    }
    if (key === 'general' && subtype === 'safety_visit') {
      const v = dayOf('방문 오는 날') || (deadline && deadline.dday >= 0 ? deadline : null);
      return `${/가스/.test(text) ? '가스 안전점검' : '점검'}을 하러 집에 온다는 안내예요. 낼 돈은 없어요.${v ? ` ${at(v)}에 와요.` : ''} 시간이 안 맞으면 미리 연락해 바꾸세요.`;
    }
    if (key === 'admin' && subtype === 'pickup') {
      const v = dayOf('받으러 갈 수 있는 날');
      return `신청한 것이 다 만들어졌으니 찾으러 오라는 안내예요.${v ? ` ${fmtShort(v.date)}부터 찾을 수 있어요.` : ''} 신분증을 챙겨 가세요.`;
    }
    if (key === 'school' && direction === 'pay') {
      const what = (text.match(/급식비|교재비|참가비|체험학습비|방과후[^\s]*\s*(?:수강료|교육비)|수업료|원비|특성화\s*비|간식비/) || ['돈'])[0];
      return `${sender ? josa(sender, '이', '가') + ' ' : '학교·어린이집이 '}${what}${amt ? ' ' + amt : ''}${(amt ? hasBatchim(amt) : hasBatchim(what)) ? '을' : '를'} 내라는 안내예요.${when ? ' ' + when + ' 내세요.' : ''}`;
    }
    if (key === 'court' && subtype === 'auction') {
      const sale = c.dates.find(d => d.label === '경매하는 날(매각기일)');
      const due = c.dates.find(d => d.label === '배당요구 마감' && d.dday >= 0);
      return `법원이 집(부동산)을 경매로 판다는 안내예요. 소송을 당했다는 서류가 아니에요.${due ? ` 세입자라면 ${fmtShort(due.date)}까지 배당요구를 하세요.` : ' 세입자라면 배당요구 마감을 꼭 확인하세요.'}${sale ? ` 매각기일(파는 날)은 ${fmtShort(sale.date)}이에요.` : ''}`;
    }
    if (key === 'court' && subtype === 'seizure') return `법원이 내 통장·월급 같은 돈을 묶고, 상대가 그 돈을 받아 갈 수 있게 한 결정이에요.${amt ? ` 청구한 돈은 ${amt}이에요.` : ''} 틀렸다면 받은 날부터 1주 안에 다툴 수 있어요.`;
    if (key === 'court' && subtype === 'rehabilitation') return '개인회생에 관한 법원 결정이에요. 법원이 정한 대로 매달 갚아야 해요.';
    if (key === 'tax' && subtype === 'seizure') return `밀린 세금 때문에 재산이 이미 압류됐다는 통지예요.${amt ? ` 밀린 돈 ${obj(amt)} 내면` : ' 밀린 돈을 내면'} 압류를 풀어 달라고 할 수 있어요.`;
    if (key === 'tax' && subtype === 'guide' && direction !== 'receive') return `${sender ? josa(sender, '이', '가') + ' 보낸 ' : ''}세금 안내예요. 이 글에는 지금 낼 돈이 적혀 있지 않아요.`;
    if (key === 'admin' && subtype === 'military') {
      const day = c.dates.find(d => d.dday >= 0);
      const civil = /민방위/.test(text);
      return `${civil ? '민방위 교육' : '예비군 훈련'}에 나오라는 통지예요. 낼 돈은 없어요.${day ? ` ${fmtShort(day.date)}${day.time ? ' ' + day.time : ''}에 적힌 곳으로 가세요.` : ' 적힌 날짜와 장소를 확인하세요.'}`;
    }
    if (key === 'general' && subtype === 'police_summons') {
      const day = c.dates.find(d => d.dday >= 0);
      return `수사기관이 조사를 받으러 나오라고 보낸 출석요구서예요.${day ? ` ${fmtShort(day.date)}${day.time ? ' ' + day.time : ''}에 나오라고 해요.` : ''} 가기 전에 진짜인지 경찰서 대표번호로 확인하고, 대한법률구조공단(132)에 상담하세요.`;
    }
    if (key === 'medical' && subtype === 'appointment') {
      const day = c.dates.find(d => d.dday >= 0);
      return `병원 예약 안내예요.${day ? ` ${fmtShort(day.date)}${day.time ? ' ' + day.time : ''}에 병원에 가세요.` : ' 예약 날짜를 확인하세요.'}`;
    }
    if (key === 'lease' && subtype === 'contract') return '집 계약서예요. 보증금·계약 기간·특약(따로 정한 조건)을 꼭 확인하세요.';
    if (key === 'fine' && subtype === 'objection') return '과태료에 이의를 낼 수 있다는 안내예요. 통지를 받은 날부터 60일 안에 글로 내세요.';
    if (key === 'fine' && stage === 'conditional') return `아직 과태료를 내라는 게 아니에요. 적힌 일을 ${when || '기한 안에'} 하지 않으면 과태료가 나올 수 있다는 안내예요.`;
    if (key === 'admin' && subtype === 'car_inspection') return `자동차 검사를 받으라는 안내예요. 아직 낼 돈은 없어요. ${deadline && deadline.label === '유효기간 끝나는 날' && deadline.dday >= 0 ? `검사 유효기간이 ${fmtShort(deadline.date)}에 끝나니, 그 전후 검사 기간 안에 받으세요.` : when ? when + ' 검사를 받으세요.' : '검사 기간 안에 검사를 받으세요.'}`;
    if (key === 'admin' && subtype === 'license_renewal') return `운전면허를 갱신하라는 안내예요. 아직 낼 돈은 없어요. ${when ? when + ' 갱신하세요.' : '기간 안에 갱신하세요.'}`;
    if (key === 'admin' && subtype === 'appeal') return '행정심판(나라 기관의 처분이 억울할 때 다시 판단해 달라고 하는 것)을 안내하는 글이에요. 처분을 안 날부터 90일 안에 청구할 수 있어요.';
    if (key === 'court' && subtype === 'inheritance') return '상속(돌아가신 분의 재산과 빚을 물려받는 일) 안내예요. 빚이 더 많으면 3개월 안에 상속포기나 한정승인을 하세요.';
    if (key === 'general' && subtype === 'certified_mail') return `상대가 우체국을 통해 보낸 내용증명이에요. 무엇을 요구하는지${when ? `, ${when}라는 기한이 맞는지` : ''} 확인하세요.`;
    if (key === 'general' && subtype === 'insurance_lapse') return `보험료가 밀려 보험 계약이 끝날 수 있다는 안내예요.${when ? ' ' + when + (amt ? ' ' + obj(amt) : '') + ' 내면 계약을 지킬 수 있어요.' : ''}`;
    if (key === 'medical' && subtype === 'bill') return `병원비(진료비)${amt ? ' ' + obj(amt) : '를'} 내라는 청구서예요.${when ? ' ' + when + ' 내세요.' : ''}`;
    if (key === 'utility' && subtype === 'cutoff') { const what = /전기|한전|한국전력/.test(text) ? '전기' : /가스/.test(text) ? '가스' : /수도|단수/.test(text) ? '수도' : '공급'; return `요금이 밀려 ${jo(what, '를')} 끊겠다는 예고예요.${when ? ' ' + when + ' 내거나 나눠 낼 수 있는지 물어보세요.' : ' 끊기기 전에 내거나 나눠 낼 수 있는지 물어보세요.'}`; }
    if (key === 'tax' && subtype === 'report' && direction !== 'receive') {
      const what = (text.match(/양도소득세|종합소득세|부가가치세|상속세|증여세|지방소득세|취득세/) || ['세금'])[0];
      return `${what} 신고 안내예요. 신고할 게 있으면 ${when || '기한 안에'} 신고하고 내세요.`;
    }
    if (key === 'fine') {
      if (subtype === 'penalty_ticket') return `교통 범칙금${amt ? ' ' + obj(amt) : '을'} 내라는 통고서예요. ${when ? when + ' 내세요(문서에 적힌 납부기한).' : '받은 날부터 10일 안에 내세요.'}`;
      if (stage === 'notice') {
        const full = find('과태료') || amount;
        const cut = find('미리 내면 깎인 금액');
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
      if (subtype === 'refusal') return c.leaseInfo && c.leaseInfo.late
        ? '집주인이 계약을 이어 가지 않겠다고 알린 통지예요. 계약 끝나기 2개월 전보다 늦게 와서, 계약이 저절로 이어졌을 수 있어요. 대한법률구조공단(132)에 상담하세요.'
        : '집주인이 계약을 이어 가지 않겠다고 알린 통지예요. 거절 이유와 받은 날짜를 확인하세요.';
      if (subtype === 'tenant_request') return `세입자가 집주인에게 계약을 이어 가자고 요구하는 글이에요.${when ? ' ' + when + ' 집주인에게 보내야 해요.' : ' 계약 끝나기 2개월 전까지 보내야 해요.'}`;
      if (subtype === 'deposit') return '보증금을 돌려받는 일에 관한 안내예요. 보증금을 받기 전에는 주소를 옮기지 마세요.';
      if (c.increase) {
        const inc = c.increase;
        return `집주인이 ${obj(inc.what)} ${inc.fromText}에서 ${josaRo(inc.toText)} 올리자는 안내예요. 올리는 폭은 ${inc.pct}%로 ${inc.pct <= 5 ? '5% 안이에요' : '5%를 넘어요'}.${when ? ' ' + when + ' 답하세요.' : ''}`;
      }
      if (subtype === 'arrears') return `밀린 월세를 내지 않으면 계약을 끝내겠다는 통지예요.${when ? ' ' + when + ' 내야 해요.' : ''}`;
      return `집주인이 계약을 이어 갈지 묻는 안내예요.${when ? ' ' + when + ' 답해야 해요.' : ''}`;
    }
    if (direction === 'pay') {
      let what = '';
      if (key === 'tax') what = (text.match(/자동차세|재산세|주민세|종합소득세|지방소득세|부가가치세|취득세/) || ['세금'])[0];
      else if (key === 'health_ins') what = '건강보험료';
      else if (key === 'pension') what = '국민연금 보험료';
      else if (key === 'utility') what = subtype === 'apartment' ? '관리비' : subtype === 'electric' ? '전기요금' : subtype === 'gas' ? '가스요금' : subtype === 'water' ? '수도요금' : subtype === 'telecom' ? '통신요금' : '요금';
      else if (PAY_ASK.test(text) && /입금|송금/.test(text) && !amt) return `계좌로 돈을 보내 달라는 글이에요.${when ? ' ' + when + '까지라고 해요.' : ''} 보내기 전에 누가 보냈는지 꼭 확인하세요.`.replace('까지까지', '까지');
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
    const sp = c.key !== 'smishing' && (special9(c) || special8(c) || special7(c) || special6(c));
    if (sp) return sp.actions;
    const { key, subtype, direction, stage, deadline, amount, amounts, dates, text, leaseInfo, relativeDeadline, T, scam } = c;
    const when = deadline && deadline.dday >= 0 && !EVENT_LABELS.includes(deadline.label) ? fmtShort(deadline.date) + '까지' : '';
    const find = label => amounts.find(a => a.label === label);
    const obj = w => josa(w, '을', '를');
    const out = [];
    if (key === 'smishing') {
      if (/가족인 척/.test(scam.reasons.join(' '))) return [
        '돈을 보내거나 상품권을 사기 전에, 가족의 원래 번호로 직접 전화해 확인하세요.',
        '인증번호·비밀번호·신분증 사진은 가족이라도 문자로 알려 주지 마세요.',
        '이미 돈을 보냈다면 바로 경찰(112)과 금융회사에 지급정지를 요청하세요.'
      ];
      const im = scam.impersonates;
      const last = '이미 돈을 보냈다면 바로 경찰(112)과 금융회사에 지급정지를 요청하세요.';
      if (im === 'fss') return ['문자 속 번호로 전화하지 마세요. 금융감독원은 돈을 옮기라고 하지 않아요.', '걱정되면 금융감독원 대표번호(1332)에 직접 전화해 물어보세요.', last];
      if (im === 'police') return ['링크를 누르지 마세요. 경찰은 문자 링크로 범칙금·과태료를 받지 않아요.', '정말 낼 돈이 있는지 경찰청 교통민원24(efine.go.kr)나 경찰 민원콜센터(182)에서 직접 확인하세요.', '이미 링크를 눌렀다면 한국인터넷진흥원 상담센터(118)에 전화해 도움을 받으세요.', last];
      if (im === 'qr') return ['QR코드를 찍지 마세요. 기관은 문자 속 QR코드로 계좌를 받지 않아요.', '돌려받을 돈이 있는지는 그 기관 대표번호나 공식 앱으로 직접 확인하세요.', '이미 찍고 계좌를 넣었다면 바로 은행에 지급정지를 요청하고 경찰(112)에 신고하세요.'];
      if (im === 'extortion') return ['돈을 보내지 마세요. 보내도 협박은 멈추지 않아요.', '대화·계좌·아이디를 지우지 말고 화면을 저장해 경찰(112)에 신고하세요.', '사진·영상이 퍼질까 걱정되면 한국여성인권진흥원 디지털성범죄피해자지원센터에 도움을 요청하세요.'];
      if (im === 'romance') return ['답장하거나 친구 추가를 하지 마세요.', '투자·코인을 알려 준다며 돈을 보내라고 하면 사기예요.', last];
      if (im === 'court') return ['링크를 누르지 마세요. 법원 서류는 우편이나 전자소송 누리집(scourt.go.kr)으로 와요.', '걱정되면 경찰(112)에 전화해 진짜인지 물어보세요.', last];
      if (scam.prosecutor || im === 'prosecutor') return [
        '문자 속 링크와 번호는 쓰지 마세요. 검찰·경찰은 문자로 돈이나 앱 설치를 요구하지 않아요.',
        '걱정되면 경찰(112)에 전화해 진짜인지 물어보세요.',
        last
      ];
      if (im === 'payment' && scam.level !== 'high') return ['내가 한 결제인지 먼저 확인하세요.', '모르는 결제면 문자 속 번호 말고, 카드사 앱이나 카드 뒷면의 번호로 확인하세요.', '원격 조종 앱을 깔라고 하면 바로 끊으세요.'];
      if (im === 'payment') return ['문자 속 번호로 전화하지 마세요. 가짜 상담원이 돈을 빼 가요.', '결제가 걱정되면 카드사·쇼핑몰 앱이나 카드 뒷면의 번호로 직접 확인하세요.', last];
      if (im === 'prize') return ['돈을 먼저 보내지 마세요. 당첨금을 받으려고 세금·수수료를 먼저 내라는 건 사기예요.', '링크를 누르지 마세요.', last];
      if (im === 'toll') return ['링크를 누르지 마세요.', '통행료가 정말 밀렸는지 한국도로공사 고속도로 콜센터(1588-2504)에 직접 물어보세요.', '이미 링크를 눌렀다면 한국인터넷진흥원 상담센터(118)에 전화해 도움을 받으세요.', last];
      if (im === 'acquaintance') return ['돈을 보내기 전에, 그 사람의 원래 번호로 직접 전화해 목소리로 확인하세요.', '전화를 피하고 문자로만 돈을 부탁하면 보내지 마세요.', last];
      if (im === 'loan_messenger') return ['카톡·텔레그램으로 대출 상담을 하지 마세요.', '대출이 필요하면 은행 창구나 은행 앱에서 직접 알아보세요.', '수수료·보증금을 먼저 내라고 하면 사기예요.', last];
      if (im === 'loan') return ['돈을 먼저 보내지 마세요. 수수료를 먼저 내라는 대출은 사기예요.', '대출이 필요하면 은행 창구나 은행 앱에서 직접 알아보세요.', '카톡·텔레그램으로 연락하지 마세요.', last];
      if (im === 'money_offer') return ['돈을 먼저 보내지 마세요. 가입비·선입금을 내라는 알바·투자·당첨은 사기예요.', '카톡·텔레그램 방에 들어가지 마세요.', last];
      if (im === 'gift') return ['상품권을 사지 말고, 코드나 사진도 보내지 마세요.', '아는 사람이 부탁했다면 그 사람의 원래 번호로 직접 전화해 확인하세요.', last];
      if (im === 'utility') return ['문자 속 휴대폰 번호로 전화하거나 돈을 보내지 마세요.', '요금이 정말 밀렸는지 고지서에 적힌 대표번호(한국전력은 123)로 직접 확인하세요.', last];
      if (im === 'customs') return ['링크를 누르지 마세요.', '통관은 관세청 유니패스 누리집이나 택배사 앱에서 운송장 번호로 직접 확인하세요.', '이미 링크를 눌렀다면 한국인터넷진흥원 상담센터(118)에 전화해 도움을 받으세요.', last];
      if (im === 'public') return ['링크를 누르지 마세요.', '그 기관의 대표번호나 공식 앱·누리집(주소가 go.kr·or.kr로 끝나는 곳)으로 직접 확인하세요.', '이미 링크를 눌렀다면 한국인터넷진흥원 상담센터(118)에 전화해 도움을 받으세요.', last];
      if (im === 'delivery') return ['링크를 누르지 마세요.', '택배는 택배사 앱이나 공식 누리집에서 운송장 번호로 확인하세요.', '이미 링크를 눌렀다면 한국인터넷진흥원 상담센터(118)에 전화해 도움을 받으세요.'];
      if (scam.level !== 'high' && scam.solicit) return ['돈을 먼저 보내지 마세요. 돈을 먼저 내라고 하면 사기예요.', '링크를 누르거나 메신저로 연락하지 마세요.', '대출이 필요하면 은행 창구나 은행 앱에서 직접 알아보세요.'];
      return T.defaultActions.slice();
    }
    if (key === 'notice') return T.defaultActions.slice();
    if (key === 'court' && subtype === 'auction') {
      const due = dates.find(d => d.label === '배당요구 마감' && d.dday >= 0);
      return [
        `세입자라면 ${due ? fmtShort(due.date) + '까지' : '배당요구 마감 전에'} 법원에 권리신고와 배당요구를 하세요. 그래야 보증금을 나눠 받을 수 있어요.`,
        '전입신고·확정일자를 받은 날짜와 계약서를 챙겨 두세요.',
        '어려우면 대한법률구조공단(132)에 무료로 상담하세요.'
      ];
    }
    if (key === 'court' && subtype === 'seizure') return [
      '어느 통장·돈이 묶였는지, 모르는 빚인지 확인하세요.',
      '결정이 틀렸다면 받은 날부터 1주 안에 법원에 즉시항고할 수 있어요.',
      '생활비까지 묶였다면 법원에 압류를 줄여 달라고 신청할 수 있어요. 대한법률구조공단(132)에 무료로 상담하세요.'
    ];
    if (key === 'court' && subtype === 'rehabilitation') return [
      '법원이 정한 날짜와 금액대로 매달 갚으세요.',
      '갚기 어려워지면 밀리기 전에 법원이나 도와준 곳에 변제계획을 바꿀 수 있는지 물어보세요.',
      '모르는 부분은 대한법률구조공단(132)에 무료로 상담하세요.'
    ];
    if (key === 'tax' && subtype === 'seizure') {
      const national = /국세|국세청|홈택스|세무서|국세징수법/.test(text);
      return [
        `${amount ? '밀린 ' + obj(amount.text) + ' 내면' : '밀린 세금을 내면'} 압류를 풀어 달라고 할 수 있어요. 낸 뒤 영수증을 챙겨 압류 해제를 요청하세요.`,
        national ? '한 번에 내기 어려우면 세무서에 나눠 내기를 물어보세요.' : '한 번에 내기 어려우면 구청·시청 세금 부서에 나눠 내기를 물어보세요.',
        '압류가 잘못됐다고 생각하면, 압류를 안 날부터 90일 안에 이의신청할 수 있어요. 세무서나 구청에 먼저 물어보세요.'
      ];
    }
    if (key === 'tax' && subtype === 'guide' && direction !== 'receive') return [
      '이 글에는 지금 낼 돈이 없어요. 적힌 날짜에 할 일이 있는지만 확인하세요.',
      '세금 일은 홈택스·위택스처럼 주소가 go.kr로 끝나는 곳에서만 하세요.',
      '모르면 국세상담센터(126)에 물어보세요.'
    ];
    if (key === 'admin' && subtype === 'military') {
      const day = dates.find(d => d.dday >= 0);
      const civil = /민방위/.test(text);
      return [
        `${day ? fmtShort(day.date) + (day.time ? ' ' + day.time : '') + '에 ' : ''}적힌 장소로 가세요. 신분증을 챙기세요.`.replace(/^적힌/, '적힌 날짜에 적힌'),
        `못 가면 그날 전에 ${civil ? '주민센터' : '소속 예비군 부대(동대)'}에 연기를 신청하세요.`,
        `정당한 이유 없이 빠지면 ${civil ? '과태료가 나올' : '처벌받을'} 수 있어요.`
      ];
    }
    if (key === 'general' && subtype === 'police_summons') return [
      '출석요구서에 적힌 경찰서 대표번호로 전화해, 담당 수사관과 사건이 맞는지 먼저 확인하세요. 문서 속 휴대폰 번호는 쓰지 마세요.',
      '날짜가 어려우면 담당 수사관에게 연락해 날짜를 바꾸세요.',
      '조사받을 때 변호인과 함께 갈 수 있어요. 대한법률구조공단(132)에 무료로 상담하세요.',
      '돈을 보내거나 앱을 깔라고 하면 사기예요. 경찰(112)에 신고하세요.'
    ];
    if (key === 'medical' && subtype === 'appointment') {
      const day = dates.find(d => d.dday >= 0);
      const out2 = [`${day ? fmtShort(day.date) + (day.time ? ' ' + day.time : '') + '에 ' : '예약한 날에 '}병원에 가세요.`];
      if (/금식/.test(text)) out2.push('검사 전에 굶어야 하는 시간(금식)을 병원 안내대로 지키세요.');
      out2.push('못 가게 되면 미리 병원에 전화해 예약을 바꾸세요.');
      return out2;
    }
    // ---- 4차 심사 뒤 더한 세부 종류 ----
    if (key === 'checkup' && subtype === 'result') return [
      `${when ? when + ' ' : ''}검진받은 기관이나 가까운 병원에 가서 다시 검사(확진검사)를 받으세요.`.trim(),
      '검진 결과지를 챙겨 가세요.',
      '비용이 무료인지는 안내문이나 국민건강보험공단(1577-1000)에 확인하세요.'
    ];
    if (key === 'tax' && subtype === 'plate_seizure') return [
      `${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : '밀린 자동차세를 '}내세요. 위택스나 은행 앱으로 낼 수 있어요. 내면 번호판을 떼어 가지 않아요.`.trim(),
      '한 번에 내기 어려우면 영치 전에 구청·시청 세금 부서에 나눠 내기를 물어보세요.',
      '이미 냈다면 영수증을 챙겨 보낸 곳에 알리세요.'
    ];
    if (key === 'general' && subtype === 'recovery') {
      const ui = /구직\s*급여|실업\s*급여|고용\s*센터|고용보험/.test(text);
      return [
        `${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : '적힌 금액을 '}내세요. 문서에 적힌 계좌나 납부 방법으로 내요.`.trim(),
        ui ? '한 번에 내기 어려우면 고용센터에 나눠 내기를 물어보세요.' : '한 번에 내기 어려우면 보낸 기관에 나눠 내기를 물어보세요.',
        ui ? '결정이 억울하면 처분을 안 날부터 90일 안에 고용보험심사관에게 심사를 청구할 수 있어요. 고용노동부(1350)에 물어보세요.' : '결정이 억울하면 보낸 기관에 이의신청 방법과 기한을 물어보세요.'
      ];
    }
    if (key === 'general' && subtype === 'loan_repay') {
      const out2 = dates.find(d => d.label === '돈 빠져나가는 날' && d.dday >= 0);
      return [
        out2 ? `${fmtShort(out2.date)} 전에 통장에 ${amount ? amount.text + ' 이상이' : '상환금만큼 돈이'} 있는지 확인하세요.` : `${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : '상환금을 '}내세요.`.trim(),
        '갚기 어려우면 밀리기 전에 상환을 미루거나 나눌 수 있는지 보낸 곳에 물어보세요.',
        /장학재단/.test(text) ? '궁금하면 한국장학재단(1599-2000)에 물어보세요.' : '궁금하면 대출받은 곳의 대표번호로 물어보세요.'
      ];
    }
    if (key === 'general' && subtype === 'insurance_renewal') return [
      '갱신할지 정하세요. 갱신하려면 만기일 전에 보험사 앱이나 대표번호로 하세요.',
      '보험료와 보장 내용이 지난번과 같은지 확인하세요.',
      '문자 속 링크 말고, 내가 든 보험사 앱이나 대표번호로 확인하세요.'
    ];
    if (key === 'general' && subtype === 'deposit_contract') return [
      `${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : '계약금을 '}내세요.`.trim(),
      '입금 계좌의 예금주가 모집 공고에 적힌 시행사·기관 이름과 같은지 꼭 확인하세요.',
      '헷갈리면 모집 공고에 적힌 대표번호로 먼저 물어보세요.'
    ];
    if (key === 'general' && subtype === 'club_fee') return [
      `${when ? when + ' ' : ''}낼지 정하세요. 보내기 전에 총무에게 원래 알던 번호로 확인하세요.`.trim(),
      '받는 사람 이름(예금주)이 모임 총무와 같은지 확인하세요.',
      '이상하면 보내지 말고 모임의 다른 사람에게 물어보세요.'
    ];
    if (key === 'general' && subtype === 'safety_visit') return [
      '적힌 날짜와 시간에 집에 있을 수 있는지 확인하세요.',
      '시간이 안 맞으면 고지서·안내문에 적힌 대표번호로 날짜를 바꾸세요.',
      '점검원이 오면 신분증(직원증)을 보여 달라고 하세요. 점검하면서 돈을 받지 않아요.'
    ];
    if (key === 'admin' && subtype === 'pickup') return [
      '신분증을 챙겨 적힌 곳(주민센터 등)에 찾으러 가세요.',
      '대신 찾으러 가려면 위임장이 필요한지 미리 물어보세요.'
    ];
    if (key === 'school' && direction === 'pay') return [
      `${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : ''}내세요. 스쿨뱅킹이나 학교가 알려 준 계좌로 내요.`.trim(),
      '계좌 주인(예금주)이 학교·어린이집이 맞는지 확인하세요. 헷갈리면 학교에 원래 알던 번호로 전화하세요.',
      '형편이 어려우면 담임 선생님이나 행정실에 지원 제도를 물어보세요.'
    ];
    if (key === 'lease' && subtype === 'contract') return [
      '보증금·월세, 계약 기간, 집주인 이름이 등기부등본과 맞는지 확인하세요.',
      '특약(따로 정한 조건)에 나에게 불리한 말이 없는지 보세요.',
      '이사한 날 전입신고를 하고 확정일자를 받으세요.',
      '헷갈리면 대한법률구조공단(132)에 무료로 상담하세요.'
    ];
    if (key === 'general' && direction === 'pay' && /입금\s*(?:부탁|바랍|해\s*주)|송금\s*(?:부탁|바랍)/.test(text) && !/고지|청구|관리비|요금|세금|보험료/.test(text)) return [
      '보내기 전에 보낸 사람에게 원래 알던 번호로 직접 전화해서 확인하세요.',
      '받는 사람 이름(예금주)이 아는 사람과 같은지 확인하세요.',
      '이미 보냈는데 이상하면 바로 경찰(112)과 은행에 지급정지를 요청하세요.'
    ];
    if (key === 'fine' && subtype === 'objection') return [
      '과태료 통지를 받은 날짜를 확인하세요. 그날부터 60일 안에 낼 수 있어요.',
      '억울한 이유와 증거(사진·영수증)를 적어 과태료를 매긴 기관에 글로 내세요.',
      '미리 내서 20% 깎아 받았다면 이의를 낼 수 없어요.'
    ];
    if (key === 'fine' && stage === 'conditional') return [
      `${when ? when + ' ' : ''}안내문에 적힌 일(검사·신고·갱신 등)을 하세요. 그러면 과태료를 안 내도 돼요.`.trim(),
      '지금 돈을 보내라는 말이 있으면 보낸 기관 대표번호로 먼저 확인하세요.'
    ];
    if (key === 'admin' && subtype === 'car_inspection') {
      const end = dates.find(d => d.label === '유효기간 끝나는 날');
      return [
        `${end ? `검사 유효기간은 ${fmtShort(end.date)}에 끝나요. ` : ''}그 전후 정해진 기간 안에 검사를 받으세요.`,
        '가까운 자동차 검사소에 전화나 인터넷으로 먼저 예약하세요.',
        '검사 기간을 넘기면 과태료가 나오니, 정확한 기간은 안내문을 다시 보세요.'
      ];
    }
    if (key === 'admin' && subtype === 'license_renewal') return [
      `${when ? when + ' ' : ''}운전면허를 갱신하세요. 운전면허시험장이나 경찰서에서 할 수 있어요.`.trim(),
      '나이에 따라 적성검사(건강검진 결과)가 필요할 수 있어요. 안내문을 확인하세요.',
      '갱신하지 않고 오래 두면 면허가 취소될 수 있어요.'
    ];
    if (key === 'admin' && subtype === 'appeal') return [
      '처분(과태료·허가 취소 등)을 받은 날짜를 확인하세요. 그날부터 90일 안에 청구할 수 있어요.',
      '온라인행정심판 누리집(simpan.go.kr)이나 처분한 기관에 청구서를 내세요.',
      '어려우면 대한법률구조공단(132)에 무료로 상담하세요.'
    ];
    if (key === 'court' && subtype === 'inheritance') return [
      '돌아가신 분의 재산과 빚을 먼저 확인하세요. 주민센터나 정부24의 안심상속 원스톱 서비스로 한 번에 조회할 수 있어요.',
      '빚이 더 많으면, 돌아가신 것을 안 날부터 3개월 안에 가정법원에 상속포기나 한정승인을 신청하세요.',
      '어려우면 대한법률구조공단(132)에 무료로 상담하세요.'
    ];
    if (key === 'general' && subtype === 'certified_mail') return [
      '상대가 무엇을 해 달라고 하는지, 기한이 언제인지 확인하세요.',
      '내용이 틀리면 나도 내용증명으로 답할 수 있어요. 보낸 글은 꼭 사본을 남기세요.',
      '대한법률구조공단(132)에 무료로 상담하세요.'
    ];
    if (key === 'general' && subtype === 'insurance_lapse') return [
      `${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : '밀린 보험료를 '}내세요. 그러면 계약을 지킬 수 있어요.`.trim(),
      '보낸 곳이 내가 든 보험사가 맞는지, 보험사 앱이나 대표번호로 확인하세요.',
      '형편이 어려우면 보험료를 줄이거나 잠시 멈추는 방법이 있는지 보험사에 물어보세요.'
    ];
    if (key === 'medical' && subtype === 'bill') return [
      `${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : ''}병원에 내세요.`.replace(/^병원/, '청구서에 적힌 금액을 병원'),
      '금액이 이상하면 병원 원무과에 진료 내역을 물어보세요.',
      '건강보험이 맞게 적용됐는지 궁금하면 건강보험심사평가원의 진료비 확인 서비스로 물어볼 수 있어요.'
    ];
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
        out.push(`맞다면 ${when || '통고서를 받은 날부터 10일 안에'}${amount ? ' ' + obj(amount.text) : ''} 내세요. 범칙금은 미리 낸다고 깎아 주지 않아요.`);
        out.push('억울하면 범칙금을 내지 말고 즉결심판에서 다툴 수 있어요. 통고서를 보낸 경찰서에 먼저 물어보세요.');
      } else if (stage === 'notice') {
        const cut = find('미리 내면 깎인 금액');
        const full = find('과태료') || find('내야 할 돈');
        if (cut && when) out.push(`맞다면 ${when} ${obj(cut.text)} 내세요.${full ? ` 원래 ${full.text}에서 20% 깎인 금액이에요.` : ''}`);
        else if (when) out.push(`맞다면 ${when} 미리 내세요. 20%까지 깎아 줘요.`);
        else out.push('맞다면 의견을 낼 수 있는 마감일 안에 미리 내세요. 20%까지 깎아 줘요.');
        out.push(`억울하면 ${when || '마감일 안에'} 의견을 내세요. 사진·영수증 같은 증거가 있으면 함께 내세요.`);
      } else {
        const past = deadline && deadline.dday < 0;
        if (past) out.push('기한이 이미 지나 돈이 더 붙었을 수 있어요. 지금 내야 할 총액을 보낸 기관에 확인하고 내세요.');
        else out.push(amount ? `${when ? when + ' ' : ''}${obj(amount.text)} 내세요.` : `${when ? when + ' ' : ''}고지서에 적힌 금액을 확인하고 내세요.`);
        if (scam.maybeReal) out.push('문서 속 계좌로 바로 보내지 말고, 보낸 기관 대표번호로 진짜인지 먼저 확인하세요.');
        out.push('억울하면 과태료 통지를 받은 날부터 60일 안에, 과태료를 매긴 기관에 글로 이의를 낼 수 있어요.');
        out.push('형편이 어려우면 나눠 내거나 미룰 수 있는지 보낸 기관에 물어보세요.');
      }
      return out.slice(0, 4);
    }
    if (key === 'tax' && subtype === 'report' && direction !== 'receive') return [
      `${when ? when + ' ' : ''}신고할 게 있는지 확인하고, 있으면 홈택스·위택스나 세무서에서 신고하세요.`.trim(),
      '혼자 하기 어려우면 국세상담센터(126)에 물어보세요.',
      '신고만 하고 세금을 안 내면 가산세가 붙어요. 낼 세금이 있으면 함께 내세요.'
    ];
    if (key === 'tax' && subtype === 'arrears') {
      const national = /국세|국세청|홈택스|세무서|종합소득세|부가가치세|양도소득세/.test(text);
      return [
        `${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : '밀린 세금을 '}내세요. 내면 압류를 막을 수 있어요.`.trim(),
        national ? '한 번에 내기 어려우면 세무서에 나눠 내기나 미루기(납부유예)를 물어보세요.' : '한 번에 내기 어려우면 구청·시청 세금 부서나 위택스에서 나눠 내기를 물어보세요.',
        '이미 냈다면 영수증을 챙겨 보낸 곳에 알리세요.'
      ];
    }
    if (key === 'utility' && subtype === 'cutoff') {
      const elec = /전기|한전|한국전력/.test(text);
      return [
        `${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : '밀린 요금을 '}내세요.`.trim(),
        elec ? '한 번에 내기 어려우면 끊기기 전에 한국전력(123)에 나눠 내기를 물어보세요.' : '한 번에 내기 어려우면 끊기기 전에 고지서에 적힌 곳에 나눠 내기를 물어보세요.',
        '형편이 어려우면 주민센터에 요금 지원을 받을 수 있는지 물어보세요.'
      ];
    }
    if (['tax', 'health_ins', 'pension', 'utility'].includes(key) || (key === 'general' && direction === 'pay')) {
      const via = key === 'tax' ? '위택스·홈택스·은행 앱' : key === 'utility' && subtype === 'apartment' ? '은행 앱이나 자동이체' : '은행 앱, 가상계좌, 자동이체';
      out.push(`${when ? when + ' ' : ''}${amount ? obj(amount.text) + ' ' : ''}내세요. ${josaRo(via)} 낼 수 있어요.`.replace(/^\s+/, ''));
      if (scam.maybeReal) out.push('문서 속 계좌로 바로 보내지 말고, 기관 대표번호로 진짜인지 먼저 확인하세요.');
      const late = find('마감 지나면');
      if (late && amount && late.value > amount.value) out.push(`마감을 넘기면 ${josaRo(late.text)} ${wonText(late.value - amount.value)} 더 내야 해요.`);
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
      if (subtype === 'refusal') {
        out.push('거절 이유가 "집주인이나 가족이 직접 산다"는 것인지 확인하세요.');
        out.push('통지를 받은 날짜를 적어 두세요. 계약 끝나기 2개월 전보다 늦게 왔다면 대한법률구조공단(132)에 상담하세요.');
        out.push('보증금 돌려받을 날짜를 집주인과 정하고, 문자로 남기세요.');
        out.push('보증금을 받기 전에는 주소를 옮기지 마세요.');
        return out;
      }
      if (subtype === 'tenant_request') {
        out.push(leaseInfo ? `계약 끝나기 6개월 전(${leaseInfo.sixBefore.getMonth() + 1}월 ${leaseInfo.sixBefore.getDate()}일)부터 2개월 전(${leaseInfo.twoBefore.getMonth() + 1}월 ${leaseInfo.twoBefore.getDate()}일)까지 집주인에게 보내세요.` : '계약 끝나기 6개월 전부터 2개월 전까지 집주인에게 보내세요.');
        out.push('문자나 내용증명처럼 기록이 남는 방법으로 보내세요.');
        out.push('갱신요구권은 한 번만 쓸 수 있고, 계약이 2년 더 이어져요.');
        out.push('집주인은 보증금·월세를 5%까지만 올릴 수 있어요.');
        return out;
      }
      if (subtype === 'deposit') {
        out.push('계약이 끝났는데 보증금을 못 받았다면, 법원에 임차권등기명령을 신청할 수 있어요.');
        out.push('등기가 끝난 것을 확인한 뒤에 이사하거나 주소를 옮기세요.');
        out.push('대한법률구조공단(132)에 무료로 상담하세요.');
        return out;
      }
      if (leaseInfo && leaseInfo.askedBy) out.push(`${when ? when + ' ' : ''}계약을 이어 갈지 집주인에게 알리세요. 집주인은 ${fmtShort(leaseInfo.askedBy)}까지 달라고 했지만, 법이 정한 마감(계약 끝나기 2개월 전)이 더 빨라요.`);
      else out.push(`${when ? when + ' ' : ''}계약을 이어 갈지 정해서 집주인에게 알리세요. 문자로 보내면 기록이 남아요.`);
      if (leaseInfo && leaseInfo.early) out.push(`갱신 요구는 계약 끝나기 6개월 전(${fmtShort(leaseInfo.sixBefore)})부터 할 수 있어요.`);
      const dep = find('보증금');
      const up = find('올려 달라는 금액');
      const inc = c.increase;
      if (inc) {
        out.push(inc.pct <= 5
          ? `${obj(inc.what)} ${inc.fromText}에서 ${josaRo(inc.toText)} 올리자고 해요. ${inc.diffText} 올리는 거라 ${inc.pct}%예요. 법이 정한 한도(5%) 안이에요.`
          : `${obj(inc.what)} ${inc.fromText}에서 ${josaRo(inc.toText)} 올리자고 해요. ${inc.diffText} 올리는 거라 ${inc.pct}%예요. 계약을 이어 가겠다고 요구할 권리(갱신요구권)를 쓰면 5%를 넘게 올릴 수 없어요.`);
      } else if (dep && up) {
        const inc = up.value > dep.value ? up.value - dep.value : up.value;
        const pct = Math.round(inc / dep.value * 1000) / 10;
        const incText = wonText(inc);
        out.push(pct <= 5
          ? `올려 달라는 금액은 ${josaRo(incText)} 보증금의 ${pct}%예요. 계약을 이어 가겠다고 요구할 권리(갱신요구권)를 쓸 때 법이 정한 한도(5%) 안이에요.`
          : `올려 달라는 금액은 ${josaRo(incText)} 보증금의 ${pct}%예요. 계약을 이어 가겠다고 요구할 권리(갱신요구권)를 쓰면 5%를 넘게 올릴 수 없어요.`);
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
          : r.scam.advice || '사기 신호는 찾지 못했어요. 그래도 문서 속 번호 말고, 보낸 기관 대표번호로 확인하는 게 가장 좋아요.'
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

  /* ---------- 기기 안 짧은 번역(외부 AI가 없을 때도 외국인 주민이 볼 수 있게) ----------
   * 분석기가 찾은 종류·방향·마감일·금액만 틀에 넣어요. 문장을 새로 지어내지 않아요. */
  const TYPE_NAMES = {
    smishing: ['suspicious text message', 'tin nhắn đáng ngờ', '可疑短信'],
    notice: ['notification message', 'tin nhắn thông báo', '通知短信'],
    fine: ['fine (gwataeryo) notice', 'thông báo tiền phạt hành chính', '罚款通知'],
    tax: ['tax bill', 'giấy báo thuế', '税款通知单'],
    health_ins: ['national health insurance premium notice', 'thông báo phí bảo hiểm y tế', '国民健康保险费通知'],
    pension: ['national pension contribution notice', 'thông báo phí lương hưu quốc dân', '国民年金保险费通知'],
    checkup: ['health check-up notice', 'thông báo khám sức khỏe', '体检通知'],
    lease: ['housing lease notice', 'thông báo về hợp đồng thuê nhà', '房屋租赁通知'],
    court: ['court document', 'giấy tờ của tòa án', '法院文件'],
    utility: ['utility bill', 'hóa đơn tiện ích (điện, nước, phí quản lý)', '公用事业费账单'],
    admin: ['notice from a public office', 'thông báo của cơ quan hành chính', '行政机关通知'],
    school: ['notice from school or daycare', 'thông báo của trường học/nhà trẻ', '学校/托儿所通知'],
    medical: ['medicine or hospital notice', 'hướng dẫn về thuốc/bệnh viện', '用药/医院通知'],
    general: ['notice', 'thông báo', '通知']
  };
  const WARN_TEXT = {
    high: {
      en: 'Warning: this message is very likely a scam. Do not click the link, call the number in it, or send money. If you already sent money, call the police (112) right away.',
      vi: 'Cảnh báo: tin nhắn này rất có thể là lừa đảo. Đừng bấm vào đường link, đừng gọi số trong tin nhắn và đừng chuyển tiền. Nếu đã chuyển tiền, hãy gọi ngay cảnh sát (112).',
      zh: '警告：这条短信很可能是诈骗。不要点击链接，不要拨打短信里的电话，也不要转账。如果已经转账，请立即拨打报警电话112。'
    },
    mid: {
      en: 'Caution: this message may be a scam. Do not click the link. Call the organization yourself, using its main phone number.',
      vi: 'Cẩn thận: tin nhắn này có thể là lừa đảo. Đừng bấm vào đường link. Hãy tự gọi số tổng đài của cơ quan đó để hỏi.',
      zh: '注意：这条短信可能是诈骗。不要点击链接。请自己拨打该机构的总机号码确认。'
    },
    maybeReal: {
      en: 'This may be a real bill, but check first. Do not send money to the account in the message right away. Call the agency\'s main phone number.',
      vi: 'Đây có thể là giấy báo thật, nhưng hãy kiểm tra trước. Đừng chuyển tiền ngay vào tài khoản trong tin nhắn. Hãy gọi số tổng đài của cơ quan.',
      zh: '这可能是真的缴费通知，但请先确认。不要马上向短信里的账户转账。请拨打该机构的总机号码。'
    }
  };
  // 외국어 요약에 쓰는 기관 이름(대표번호별). 중국어는 한국식 한자어(民愿) 대신 중국에서 쓰는 말로 써요.
  const CONTACT_NAMES = {
    '110': ['the Government Call Center', 'Tổng đài tư vấn của Chính phủ', '韩国政府综合咨询热线'],
    '132': ['the free legal advice line of Korea Legal Aid Corporation', 'đường dây tư vấn pháp luật miễn phí của Tập đoàn Trợ giúp Pháp lý Hàn Quốc', '大韩法律救助公团免费法律咨询'],
    '182': ['the Police civil service center', 'Tổng đài dân sự của cảnh sát', '韩国警察综合咨询热线'],
    '1588-0075': ['Korea Workers\' Compensation and Welfare Service', 'Cơ quan Phúc lợi và Bồi thường Người lao động Hàn Quốc', '韩国劳动福利公团'],
    '1577-1000': ['National Health Insurance Service', 'Cơ quan Bảo hiểm Y tế Quốc gia', '国民健康保险公团'],
    '1355': ['National Pension Service', 'Cơ quan Lương hưu Quốc gia', '国民年金公团'],
    '126': ['National Tax Service help center', 'Trung tâm tư vấn thuế quốc gia', '国税咨询中心'],
    '123': ['Korea Electric Power Corporation (KEPCO)', 'Tổng công ty Điện lực Hàn Quốc (KEPCO)', '韩国电力公社'],
    '1332': ['Financial Supervisory Service', 'Cơ quan Giám sát Tài chính', '金融监督院'],
    '1350': ['Ministry of Employment and Labor help center', 'Trung tâm tư vấn Bộ Việc làm và Lao động', '雇佣劳动部咨询中心'],
    '1599-2000': ['Korea Student Aid Foundation', 'Quỹ Hỗ trợ Sinh viên Hàn Quốc', '韩国奖学财团'],
    '1588-2504': ['Korea Expressway Corporation call center', 'Tổng đài Tổng công ty Đường cao tốc Hàn Quốc', '韩国道路公社客服中心'],
    '1345': ['the Immigration Contact Center (many languages)', 'Trung tâm thông tin người nước ngoài (có tiếng Việt)', '外国人综合咨询中心（多语种）'],
    '132': ['the free legal advice line of Korea Legal Aid Corporation', 'đường dây tư vấn pháp luật miễn phí của Tập đoàn Trợ giúp Pháp lý Hàn Quốc', '大韩法律救助公团免费法律咨询']
  };
  function pickContact(r) {
    const list = (r.contacts || []).filter(c => c && c.number && !c.warn && !c.mobile && !c.mismatch);
    for (const c of list) if (CONTACT_NAMES[c.number]) { const [en, vi, zh] = CONTACT_NAMES[c.number]; return { number: c.number, en, vi, zh }; }
    const doc = list.find(c => c.fromDoc);
    if (doc) return { number: doc.number, en: 'the number in the document', vi: 'số điện thoại trong giấy', zh: '文件上的电话' };
    return null;
  }
  function localTranslations(r) {
    try {
      const scam = r.scam || {};
      // 경고문은 사기 단계에 맞춰요('중간'인 결제 알림에 '사기일 가능성이 매우 높다'고 하지 않게)
      if (scam.level === 'high') return Object.assign({}, WARN_TEXT.high);
      if (scam.maybeReal) return Object.assign({}, WARN_TEXT.maybeReal);
      if (scam.level === 'mid' || (r.type && r.type.key === 'smishing')) return Object.assign({}, WARN_TEXT.mid);
      const names = TYPE_NAMES[r.type && r.type.key] || TYPE_NAMES.general;
      const dl = r.deadline && r.deadline.dday >= 0 ? r.deadline.iso.split('-').map(Number) : null;
      const amt = r.amount ? r.amount.value : 0;
      const en = [], vi = [], zh = [];
      const enDate = dl ? `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][dl[1] - 1]} ${dl[2]}, ${dl[0]}` : '';
      const viDate = dl ? `ngày ${dl[2]}/${dl[1]}/${dl[0]}` : '';
      const zhDate = dl ? `${dl[0]}年${dl[1]}月${dl[2]}日` : '';
      const enAmt = amt ? `KRW ${amt.toLocaleString('en-US')}` : '';
      const viAmt = amt ? `${amt.toLocaleString('de-DE')} won` : '';
      const zhAmt = amt ? `${amt.toLocaleString('en-US')}韩元` : '';
      const special = (r.direction === 'receive' || r.direction === 'info') && trAction(r, { enDate, viDate, zhDate, enAmt, viAmt, zhAmt });
      if (special) { en.push(special[0]); vi.push(special[1]); zh.push(special[2]); }
      else if (r.direction === 'receive') { en.push('This is a notice about money or support you can receive.'); vi.push('Đây là thông báo về khoản tiền hoặc hỗ trợ bạn có thể nhận.'); zh.push('这是关于您可以领取的款项或补助的通知。'); }
      else { en.push(`This is a ${names[0]}.`); vi.push(`Đây là ${names[1]}.`); zh.push(`这是${names[2]}。`); }
      const multi = trAsks(r);
      if (multi) {
        en.push(`There are ${multi[0].filter(x => /^By /.test(x)).length > 1 ? 'several things to do by different dates' : 'several dates in this notice'}.`);
        vi.push('Giấy này có nhiều việc với các ngày khác nhau.');
        zh.push('这份通知里有几件不同日期的事。');
        en.push(...multi[0]); vi.push(...multi[1]); zh.push(...multi[2]);
      } else if (r.stage === 'notice' && r.type.key === 'fine') {
        en.push(`If you pay early${enDate ? ' by ' + enDate : ''}, you pay a reduced amount${enAmt ? ' (' + enAmt + ')' : ''}. You can also send your opinion if you disagree.`);
        vi.push(`Nếu nộp sớm${viDate ? ' trước hạn ' + viDate : ''}, bạn được giảm tiền${viAmt ? ' (' + viAmt + ')' : ''}. Nếu không đồng ý, bạn có thể gửi ý kiến.`);
        zh.push(`如果${zhDate ? '在' + zhDate + '之前' : ''}提前缴纳，可以减免${zhAmt ? '（' + zhAmt + '）' : ''}。如有异议，也可以提交意见。`);
      } else if (r.direction === 'pay') {
        en.push(`Please pay${enAmt ? ' ' + enAmt : ''}${enDate ? ' by ' + enDate : ''}.`);
        vi.push(`Hãy nộp${viAmt ? ' ' + viAmt : ''}${viDate ? ' trước hạn ' + viDate : ''}.`);
        zh.push(`请${zhDate ? '在' + zhDate + '之前' : ''}缴纳${zhAmt ? zhAmt : '款项'}。`);
      } else if (r.direction === 'receive' && !special && !/돌려받|환급|돌려준/.test(String(r.summary || ''))) {
        // 8차(일반인 B5): 직불금·바우처는 '돌려받는 돈'이 아니에요. 신청해야 받는 지원이에요
        en.push(`You receive this support only if you apply${enDate ? '. Apply by ' + enDate : ''}${enAmt ? ' (' + enAmt + ')' : ''}.`);
        vi.push(`Bạn chỉ nhận được hỗ trợ này nếu đăng ký${viDate ? '. Hãy đăng ký trước hạn ' + viDate : ''}${viAmt ? ' (' + viAmt + ')' : ''}.`);
        zh.push(`只有申请才能领取这项补助${zhDate ? '。请在' + zhDate + '之前申请' : ''}${zhAmt ? '（' + zhAmt + '）' : ''}。`);
      } else if (r.direction === 'receive' && !special) {
        en.push(`You may get money back${enAmt ? ' (' + enAmt + ')' : ''}. Apply${enDate ? ' by ' + enDate : ''} through the official website or office.`);
        vi.push(`Bạn có thể nhận lại tiền${viAmt ? ' (' + viAmt + ')' : ''}. Hãy đăng ký${viDate ? ' trước hạn ' + viDate : ''} qua trang web chính thức hoặc tại cơ quan.`);
        zh.push(`您可能可以领回${zhAmt ? zhAmt : '款项'}。请${zhDate ? '在' + zhDate + '之前' : ''}通过官方网站或窗口申请。`);
      } else if (r.direction === 'reply') {
        // 5차 심사5-5: '답하거나 처리하세요' 대신 이 문서의 '가장 먼저 할 일'을 구체적으로 옮겨요
        const act = trAction(r, { enDate, viDate, zhDate, enAmt, viAmt, zhAmt });
        if (act) { en.push(act[0]); vi.push(act[1]); zh.push(act[2]); }
        else {
          en.push(`Read what you are asked to do and do it${enDate ? ' by ' + enDate : ''}.`);
          vi.push(`Hãy đọc việc cần làm và làm${viDate ? ' trước hạn ' + viDate : ''}.`);
          zh.push(`请看清需要做的事${zhDate ? '，并在' + zhDate + '之前办理' : '并办理'}。`);
        }
      }
      const ign = r.direction !== 'receive' || /신청/.test(r.summary || '') ? trIfIgnore(r) : null;
      const saidAlready = /(?:, or |If you do not|If you disagree)[^.]*\./.test(en.join(' ')) || ['checkup', 'medical', 'school'].includes(r.type && r.type.key);
      if (ign && !multi && !saidAlready) { en.push(ign[0]); vi.push(ign[1]); zh.push(ign[2]); }
      if (r.relativeDeadline && !dl && r.relativeDeadline.days) {
        const n = r.relativeDeadline.days;
        en.push(`The deadline is ${n} days from the day you received this document.`);
        vi.push(`Thời hạn là ${n} ngày kể từ ngày bạn nhận giấy này.`);
        zh.push(`期限是收到本文件之日起${n}天内。`);
      }
      // 물어볼 곳은 한국어 화면의 '물어볼 곳' 첫 번호와 같게 써요(심사5-4: 한국어는 132, 번역은 110으로 달랐던 문제)
      const ct = pickContact(r);
      if (ct) {
        // 5차 심사5-7: 번호 앞에 기관 이름을 먼저 써요
        en.push(`If anything is unclear, ask the sender or call ${ct.en} (${ct.number}).`);
        vi.push(`Nếu chưa rõ, hãy hỏi nơi gửi hoặc gọi ${ct.vi} (${ct.number}).`);
        zh.push(`如有不明白的地方，请询问发件机构或拨打${ct.zh}（${ct.number}）。`);
      } else {
        en.push('If anything is unclear, ask the sender directly.');
        vi.push('Nếu chưa rõ, hãy hỏi trực tiếp nơi gửi.');
        zh.push('如有不明白的地方，请直接询问发件机构。');
      }
      // 중국어는 문장 사이에 빈칸을 넣지 않아요(5차 심사5-5)
      // 9차(일반인 A3): 기관·장소·물건 이름이 한글 그대로 남지 않게(뜻으로 옮기거나 소리대로 적어요)
      return { en: deHangul(en.join(' '), 0), vi: deHangul(vi.join(' '), 1), zh: deHangul(zh.join(''), 2) };
    } catch (_) { return {}; }
  }
  /* 8차(일반인 A3): 날짜가 다른 할 일이 여럿이면 번역에도 하나씩 옮겨요. 낱말 사전에 있는 것만 옮기고, 모르는 할 일은 '한국어 안내문의 항목'이라고만 써요. */
  const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const BRING_WORDS = { '도시락': ['packed lunch', 'cơm hộp', '便当'], '물': ['water', 'nước uống', '水'], '편한 운동화': ['comfortable sneakers', 'giày thể thao thoải mái', '舒适的运动鞋'], '운동화': ['sneakers', 'giày thể thao', '运动鞋'], '돗자리': ['picnic mat', 'tấm trải', '野餐垫'], '모자': ['hat', 'mũ', '帽子'], '우산': ['umbrella', 'ô', '雨伞'], '간식': ['snacks', 'đồ ăn nhẹ', '零食'], '필기도구': ['pencils and pens', 'bút viết', '文具'], '실내화': ['indoor shoes', 'dép đi trong nhà', '室内鞋'], '마스크': ['face mask', 'khẩu trang', '口罩'], '신분증': ['ID card', 'giấy tờ tùy thân', '身份证'] };
  function trAskWhat(what, r) {
    const w = String(what || '');
    const am = w.match(/(\d{1,3}(?:,\d{3})+|\d+)\s*원/);
    const v = am ? +am[1].replace(/,/g, '') : 0;
    const A = v ? [` (KRW ${v.toLocaleString('en-US')})`, ` (${v.toLocaleString('de-DE')} won)`, `（${v.toLocaleString('en-US')}韩元）`] : ['', '', ''];
    const place = (w.match(/\(([^)]{2,20})\)/) || [])[1];
    const P = place ? [` (${place})`, ` (${place})`, `（${place}）`] : ['', '', ''];
    if (/동의서/.test(w)) return ['return the signed consent form', 'nộp lại giấy đồng ý đã ký', '交回签好的同意书'];
    if (/상담\s*신청서/.test(w)) return ['if you want a parent-teacher meeting, give the meeting request form to the homeroom teacher', 'nếu muốn gặp giáo viên, hãy nộp đơn đăng ký tư vấn cho giáo viên chủ nhiệm', '如需家长咨询，请把咨询申请表交给班主任'];
    if (/(?:참가비|체험\s*학습비|급식비|수업료|교육비|회비)/.test(w) && /스쿨\s*뱅킹|빠져|출금|자동/.test(w)) return [`the fee${A[0]} will be taken automatically from your School Banking account, so keep enough money in it`, `phí${A[1]} sẽ được tự động trừ từ tài khoản School Banking, hãy để đủ tiền trong tài khoản`, `费用${A[2]}将从学校银行（School Banking）账户自动扣款，请确保余额充足`];
    if (/잔액/.test(w)) return ['check that your School Banking account has enough money', 'kiểm tra tài khoản School Banking có đủ tiền', '确认学校银行（School Banking）账户余额充足'];
    if (/상담\s*주간/.test(w)) return ['parent-teacher meeting week', 'tuần tư vấn phụ huynh', '家长咨询周'];
    if (/현장\s*체험\s*학습|체험\s*학습|소풍|견학/.test(w)) return [`field trip${P[0]}`, `chuyến tham quan học tập${P[1]}`, `校外体验学习${P[2]}`];
    if (/단축\s*수업/.test(w)) return ['shorter school days (students go home early)', 'học rút ngắn (học sinh về sớm)', '缩短上课时间（学生提前放学）'];
    if (/방학/.test(w)) return ['school vacation', 'kỳ nghỉ', '放假'];
    if (/입금|송금|이체|내기|내세요|납부/.test(w)) return [`pay${A[0]}`, `nộp tiền${A[1]}`, `缴纳${A[2] || '费用'}`];
    if (/신청서|신청/.test(w)) return ['submit the application', 'nộp đơn đăng ký', '提交申请'];
    return null;
  }
  function trAsks(r) {
    // 지난 날짜는 옮기지 않아요(9차)
    const asks = (r.asks || []).filter(a => a && a.iso && (a.kind === 'deadline' || a.kind === 'event') && !(a.dday < 0));
    if (asks.length < 2) return null;
    const en = [], vi = [], zh = [];
    for (const a of asks.slice(0, 5)) {
      const t = trAskWhat(a.what, r);
      const [, m, d] = a.iso.split('-').map(Number);
      const range = String(a.dateText).match(/~\s*(\d{1,2})월\s*(\d{1,2})일/);
      const rEn = range ? `${MONTH_EN[m - 1]} ${d}–${+range[2] !== m ? MONTH_EN[+range[1] - 1] + ' ' : ''}${+range[2]}` : `${MONTH_EN[m - 1]} ${d}`;
      const rVi = range ? `${d}/${m} đến ${+range[2]}/${+range[1]}` : `${d}/${m}`;
      const rZh = range ? `${m}月${d}日至${+range[1]}月${+range[2]}日` : `${m}月${d}日`;
      const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
      if (a.kind === 'deadline') {
        if (t) { en.push(`By ${rEn}: ${t[0]}.`); vi.push(`Trước ngày ${rVi}: ${t[1]}.`); zh.push(`${rZh}前：${t[2]}。`); }
        else { en.push(`By ${rEn}: there is something to do (see this item in the Korean notice).`); vi.push(`Trước ngày ${rVi}: có việc cần làm (xem mục này trong giấy tiếng Hàn).`); zh.push(`${rZh}前：有需要办理的事（请看韩文通知中的这一项）。`); }
      } else if (t) { en.push(`${range ? '' : 'On '}${rEn}: ${t[0]}.`.replace(/^(\w)/, c => c.toUpperCase())); vi.push(`Ngày ${rVi}: ${t[1]}.`); zh.push(`${rZh}：${t[2]}。`); }
      else { en.push(`${cap(range ? rEn : 'On ' + rEn)}: an event (see this item in the Korean notice).`); vi.push(`Ngày ${rVi}: có sự kiện (xem mục này trong giấy tiếng Hàn).`); zh.push(`${rZh}：有安排（请看韩文通知中的这一项）。`); }
    }
    const bring = (r.asks || []).find(a => a && a.kind === 'bring');
    if (bring) {
      const items = String(bring.what).split(/\s*[,·、]\s*/).map(x => x.trim()).filter(Boolean);
      const tr3 = items.map(x => BRING_WORDS[x] || (BRING_WORDS[x.replace(/^개인\s*/, '')] ? BRING_WORDS[x.replace(/^개인\s*/, '')].map((w, i) => ['your own ', '', '自己的'][i] + w + ['', ' riêng', ''][i]) : [x, x, x]));
      en.push(`Bring: ${tr3.map(t => t[0]).join(', ')}.`); vi.push(`Mang theo: ${tr3.map(t => t[1]).join(', ')}.`); zh.push(`需要带：${tr3.map(t => t[2]).join('、')}。`);
    }
    return [en, vi, zh];
  }
  /* 안 하면 생기는 일: 분석기의 '안 하면' 글에 있는 것만 옮겨요(없는 결과를 지어내지 않아요). */
  function trIfIgnore(r) {
    const t = String(r.ifIgnore || '') + ' ' + String(r.ifIgnoreDetail || '');
    if (!t.trim()) return null;
    const parts = [];
    const add = (re, e, v, z) => { if (re.test(t)) parts.push([e, v, z]); };
    add(/가산금|가산세|연체료|더\s*붙|늘어|지연\s*손해금/, 'extra charges may be added', 'có thể bị tính thêm tiền', '可能会加收费用');
    add(/압류|공매|경매|강제\s*집행/, 'your property or money may be seized', 'tài sản hoặc tiền của bạn có thể bị tịch thu', '您的财产或存款可能会被扣押');
    add(/영치|번호판/, 'your license plate may be taken', 'biển số xe có thể bị thu giữ', '车牌可能会被摘走');
    add(/끊|단전|단수|정지|중단/, 'the service may be stopped', 'dịch vụ có thể bị ngừng', '服务可能会被停止');
    add(/과태료/, 'you may get a fine', 'bạn có thể bị phạt tiền', '可能会被罚款');
    add(/못\s*받|받을\s*수\s*없|지급[^.]*(?:제한|중지)|안\s*나와|끊겨/, 'you may not receive the money or support', 'bạn có thể không nhận được tiền hoặc hỗ trợ', '您可能领不到款项或补助');
    add(/판결과\s*같은|확정|그대로\s*굳/, 'the court decision becomes final and can be enforced', 'quyết định của tòa án sẽ có hiệu lực và có thể bị cưỡng chế', '法院决定将确定并可被强制执行');
    add(/이행\s*강제금|처분\s*명령/, 'you may be ordered to sell and charged a penalty', 'bạn có thể bị ra lệnh bán và bị phạt', '可能会被命令处分并被征收履行强制金');
    if (!parts.length) return null;
    const p = parts.slice(0, 3);
    return [`If you do nothing, ${p.map(x => x[0]).join(', and ')}.`, `Nếu không làm gì, ${p.map(x => x[1]).join(', và ')}.`, `如果不处理，${p.map(x => x[2]).join('，')}。`];
  }
  /* 번역 틀의 '가장 먼저 할 일'(문서 종류·세부 종류별). 날짜·금액은 분석기 값만 넣어요. */
  function trAction(r, f) {
    const k = r.type && r.type.key, st = r.subtype || '';
    const { enDate, viDate, zhDate, enAmt, viAmt, zhAmt } = f;
    const dl = r.deadline;
    const tm = dl && dl.time ? dl.time : '';
    const by = (e, v, z) => [e ? ` by ${e}` : '', v ? ` trước hạn ${v}` : '', z ? `在${z}之前` : ''];
    const [eBy, vBy, zBy] = by(enDate, viDate, zhDate);
    // 8차(일반인 평가단 2차): 새 세부 종류도 구조(무엇·언제·얼마)대로 옮겨요
    const sm = String(r.summary || '');
    if (k === 'admin' && st === 'stay_extension') {
      const visit = /방문/.test(sm);
      return [`Your permitted period of stay ends${enDate ? ' on ' + enDate : ' soon'}. Before that day, apply to extend your stay${visit ? ': book a visit on HiKorea (www.hikorea.go.kr), then go to the Immigration Office' : ' on HiKorea (www.hikorea.go.kr)'}. If you stay past the date, you may be fined or ordered to leave Korea.`,
        `Thời hạn lưu trú của bạn sẽ hết${viDate ? ' vào ' + viDate : ''}. Trước ngày đó, hãy xin gia hạn lưu trú${visit ? ': đặt lịch hẹn trên HiKorea (www.hikorea.go.kr), rồi đến Cục Xuất nhập cảnh' : ' trên HiKorea (www.hikorea.go.kr)'}. Nếu ở quá hạn, bạn có thể bị phạt tiền hoặc bị buộc xuất cảnh.`,
        `您的滞留期限${zhDate ? '将于' + zhDate : '即将'}到期。请在此之前申请延长滞留${visit ? '：先在HiKorea（www.hikorea.go.kr）预约，再去出入境外国人厅办理' : '（HiKorea：www.hikorea.go.kr）'}。如果超期滞留，可能会被罚款或被要求出境。`];
    }
    if (k === 'notice' && st === 'settlement') return [`This is a card sales settlement notice for your shop: ${enAmt || 'the settled amount'} (sales minus card fees) will be paid into your account${enDate ? ' on ' + enDate : ''}. Cancelled sales are taken out of a later payment, so that day's deposit may be smaller.`, `Đây là thông báo quyết toán doanh thu thẻ của cửa hàng: ${viAmt || 'số tiền quyết toán'} (doanh thu trừ phí thẻ) sẽ được chuyển vào tài khoản${viDate ? ' vào ' + viDate : ''}. Các giao dịch bị hủy sẽ bị trừ vào lần thanh toán sau, nên số tiền hôm đó có thể ít hơn.`, `这是店铺的刷卡销售结算通知：${zhAmt || '结算金额'}（销售额减去手续费）将${zhDate ? '于' + zhDate : ''}存入您的账户。取消的交易会从之后的结算中扣除，所以那天到账的钱可能会少一些。`];
    if (k === 'lease' && st === 'deposit_return') return [`Your landlord says they will return your deposit: ${enAmt || 'the amount in the notice'} after deductions${enDate ? ', on ' + enDate : ''}. Ask for proof (repair bills, photos) for any money taken out, and get the return date in writing.`, `Chủ nhà nói sẽ trả lại tiền đặt cọc: ${viAmt || 'số tiền trong giấy'} sau khi trừ các khoản${viDate ? ', vào ' + viDate : ''}. Hãy yêu cầu bằng chứng (hóa đơn sửa chữa, ảnh) cho khoản bị trừ và xin ngày trả tiền bằng văn bản.`, `房东说会退还押金：扣除费用后${zhAmt || '通知上的金额'}${zhDate ? '，于' + zhDate : ''}。对扣除的部分，请要求提供依据（维修单据、照片），并让房东用文字写明退还日期。`];
    if (k === 'general' && st === 'rejob_report') {
      const on = /고용24/.test(sm) ? [' on Work24', ' trên Work24', '在Work24上'] : ['', '', ''];
      return [`Your job-search activity report was not received. Enter your job-search activities${on[0]}${eBy}, or your unemployment benefit may be limited.`, `Báo cáo hoạt động tìm việc của bạn chưa được tiếp nhận. Hãy nhập hoạt động tìm việc${on[1]}${vBy}, nếu không trợ cấp thất nghiệp có thể bị hạn chế.`, `您的求职活动报告没有被受理。请${zBy}${on[2]}输入求职活动记录，否则失业补助可能会受到限制。`];
    }
    if (k === 'utility' && st === 'outage_work') {
      const water = /물|단수/.test(sm);
      const tr = (sm.match(/(\d{1,2}:\d{2})\s*~\s*(\d{1,2}:\d{2})/) || []);
      const tEn = tr[0] ? ` from ${tr[1]} to ${tr[2]}` : '', tZh = tr[0] ? `${tr[1]}至${tr[2]}` : '';
      return water
        ? [`Because of construction work, there will be no tap water${enDate ? ' on ' + enDate : ''}${tEn}. This is not because of unpaid bills, and you do not need to pay anything. Store drinking and washing water in advance.`, `Do thi công, nước máy sẽ bị cắt${viDate ? ' vào ' + viDate : ''}${tEn ? ' từ ' + tr[1] + ' đến ' + tr[2] : ''}. Không phải do chưa trả tiền, và bạn không phải trả gì. Hãy trữ sẵn nước uống và nước sinh hoạt.`, `因施工，${zhDate ? zhDate : ''}${tZh}将停水。这不是因为欠费，也不需要缴纳任何费用。请提前储存饮用水和生活用水。`]
        : [`Because of construction work, the power or gas will be cut for a while${enDate ? ' on ' + enDate : ''}${tEn}. This is not because of unpaid bills.`, `Do thi công, điện hoặc gas sẽ bị cắt một thời gian${viDate ? ' vào ' + viDate : ''}${tEn ? ' từ ' + tr[1] + ' đến ' + tr[2] : ''}. Không phải do chưa trả tiền.`, `因施工，${zhDate ? zhDate : ''}${tZh}将暂时停电或停气。这不是因为欠费。`];
    }
    if (k === 'admin' && st === 'benefit_apply' && /갱신/.test(sm)) return [`Renew your support (voucher)${eBy}. If you do not renew, the support stops.`, `Hãy gia hạn hỗ trợ (phiếu voucher)${vBy}. Nếu không gia hạn, hỗ trợ sẽ bị dừng.`, `请${zBy}办理补助（代金券）续期。如果不续期，补助会停止。`];
    if (k === 'checkup' && st === 'infant') return [`Your child's infant health check-up is due. Book a designated clinic and get it done${eBy}. It is free.`.replace(/ It is free\./, /무료/.test(sm) ? ' It is free.' : ''), `Đã đến kỳ khám sức khỏe cho trẻ nhỏ. Hãy đặt lịch tại cơ sở khám được chỉ định và cho bé đi khám${vBy}.${/무료/.test(sm) ? ' Miễn phí.' : ''}`, `孩子的婴幼儿健康检查到期了。请${zBy}到指定机构预约并完成检查。${/무료/.test(sm) ? '免费。' : ''}`];
    if (k === 'checkup' && st === 'result') return [`Please go back to the check-up clinic for a follow-up test${eBy}.`, `Hãy quay lại cơ sở khám để làm xét nghiệm lại${vBy}.`, `请${zBy}回到体检机构做复查。`];
    if (k === 'checkup') return [`Please book and get your health check-up at a designated clinic${eBy}.`, `Hãy đặt lịch và đi khám sức khỏe tại cơ sở khám được chỉ định${vBy}.`, `请${zBy}到指定体检机构预约并完成体检。`];
    if (k === 'lease') {
      const up = (r.amounts || []).find(a => a.label === '올려 달라는 금액');
      const base = (r.amounts || []).find(a => a.label === '보증금' || a.label === '월세');
      const incAmt = up ? up.value : 0;
      const pct = up && base && base.value ? Math.round(up.value / base.value * 1000) / 10 : null;
      const extraEn = incAmt ? ` The landlord asks for KRW ${incAmt.toLocaleString('en-US')} more${pct != null ? ` (${pct}%)` : ''}.` : '';
      const extraVi = incAmt ? ` Chủ nhà yêu cầu tăng ${incAmt.toLocaleString('de-DE')} won${pct != null ? ` (${pct}%)` : ''}.` : '';
      const extraZh = incAmt ? `房东要求增加${incAmt.toLocaleString('en-US')}韩元${pct != null ? `（${pct}%）` : ''}。` : '';
      if (st === 'renewal' || st === 'tenant_request') return [`Tell your landlord${eBy} whether you want to renew the lease, by text message or another way that leaves a record.${extraEn}`, `Hãy báo cho chủ nhà${vBy} bạn có muốn gia hạn hợp đồng thuê nhà hay không, bằng tin nhắn hoặc cách có lưu lại bằng chứng.${extraVi}`, `请${zBy}用短信等能留下记录的方式告诉房东您是否续租。${extraZh}`];
      if (st === 'refusal' || st === 'termination') return ['Check your lease end date and get free legal advice before you move out.', 'Hãy kiểm tra ngày hết hạn hợp đồng và nhận tư vấn pháp lý miễn phí trước khi chuyển đi.', '搬家之前，请确认合同到期日并接受免费法律咨询。'];
      if (st === 'deposit') return ['Do not move your address registration before you get your deposit back or register your lease right at court.', 'Đừng chuyển đăng ký địa chỉ trước khi nhận lại tiền đặt cọc hoặc đăng ký quyền thuê nhà tại tòa án.', '在拿回押金或在法院办理租赁权登记之前，不要迁出住址登记。'];
    }
    if (k === 'court') {
      const claim = r.amount ? [` The amount claimed is ${enAmt}.`, ` Số tiền bị yêu cầu là ${viAmt}.`, `对方请求的金额是${zhAmt}。`] : ['', '', ''];
      if (st === 'payment_order') return [`If you disagree, file an objection with the court ${enDate ? 'by ' + enDate + ' (2 weeks from the day you received it)' : 'within 2 weeks of the day you received it'}.${claim[0]}`, `Nếu không đồng ý, hãy nộp đơn phản đối lên tòa án ${viDate ? 'trước hạn ' + viDate + ' (2 tuần kể từ ngày nhận)' : 'trong vòng 2 tuần kể từ ngày nhận'}.${claim[1]}`, `如有异议，请${zhDate ? '在' + zhDate + '之前（收到之日起2周内）' : '在收到之日起2周内'}向法院提出异议。${claim[2]}`];
      if (st === 'complaint') return [`Submit a written answer to the court within 30 days of the day you received it.${claim[0]}`, `Hãy nộp bản trả lời cho tòa án trong vòng 30 ngày kể từ ngày nhận.${claim[1]}`, `请在收到之日起30天内向法院提交答辩状。${claim[2]}`];
      if (st === 'asset_disclosure') return [`Go to the court${enDate ? ' on ' + enDate : ''}${tm ? ' at ' + tm : ''} with a list of your assets. If you do not appear, you can be detained for up to 20 days.`, `Hãy đến tòa án${viDate ? ' vào ' + viDate : ''}${tm ? ' lúc ' + tm : ''} và mang theo danh sách tài sản. Nếu không đến, bạn có thể bị tạm giữ tới 20 ngày.`, `请${zhDate ? '于' + zhDate : ''}${tm ? tm : ''}带着财产目录到法院。如果不到场，可能被拘留最多20天。`];
      if (st === 'seizure') return ['Some of your money or salary may be taken by court order. If the order is wrong, appeal within 1 week of receiving it.', 'Một phần tiền hoặc lương của bạn có thể bị lấy theo lệnh tòa. Nếu lệnh sai, hãy kháng cáo trong vòng 1 tuần kể từ ngày nhận.', '您的部分存款或工资可能会根据法院命令被扣。如果命令有误，请在收到之日起1周内提出即时抗告。'];
      return [`Check the deadline written on this court document and act before it${eBy}.${claim[0]}`, `Hãy xem thời hạn ghi trên giấy tờ của tòa án và làm thủ tục trước hạn${vBy}.${claim[1]}`, `请确认法院文件上写的期限，并${zBy || '在期限前'}办理。${claim[2]}`];
    }
    if (k === 'general' && (st === 'fraud_summons' || st === 'labor_summons' || st === 'police_summons')) {
      const who = st === 'fraud_summons' ? ['the job center (unemployment benefit fact check)', 'trung tâm việc làm (xác minh trợ cấp thất nghiệp)', '就业中心（失业补助事实确认）'] : st === 'labor_summons' ? ['the regional labor office', 'văn phòng lao động khu vực', '地方雇佣劳动厅'] : ['the police station', 'đồn cảnh sát', '警察局'];
      return [`You are asked to come to ${who[0]}${enDate ? ' on ' + enDate : ''}${tm ? ' at ' + tm : ''}. If you cannot go, call them before that day to change the date.`, `Bạn được yêu cầu đến ${who[1]}${viDate ? ' vào ' + viDate : ''}${tm ? ' lúc ' + tm : ''}. Nếu không thể đến, hãy gọi trước để đổi ngày.`, `请${zhDate ? '于' + zhDate : ''}${tm ? tm : ''}到${who[2]}。如果不能去，请提前打电话更改日期。`];
    }
    if (k === 'general' && st === 'jobseeker_pay') {
      const amtEn = enAmt ? ` (${enAmt})` : '', amtVi = viAmt ? ` (${viAmt})` : '', amtZh = zhAmt ? `（${zhAmt}）` : '';
      const sm = String(r.summary || '');
      const how = /고용센터에 가/.test(sm) ? ['at the job center', 'tại trung tâm việc làm', '到就业中心'] : /고용24/.test(sm) ? ['online (Work24)', 'trực tuyến (Work24)', '在网上（Work24）'] : ['', '', ''];
      return [`Your unemployment benefit${amtEn} is scheduled to be paid. Complete unemployment recognition${how[0] ? ' ' + how[0] : ''}${enDate ? ' on ' + enDate : ''}, or the next payment will not be made.`, `Trợ cấp thất nghiệp${amtVi} sẽ được trả. Hãy làm thủ tục công nhận thất nghiệp${how[1] ? ' ' + how[1] : ''}${viDate ? ' vào ' + viDate : ''}, nếu không lần trả tiếp theo sẽ không có.`, `您的失业补助${amtZh}即将发放。请${zhDate ? '于' + zhDate : ''}${how[2]}办理失业认定，否则下次补助不会发放。`];
    }
    if (k === 'tax' && st === 'annual_prepay') return [`This is optional. If you apply and pay the whole year's car tax${eBy}, you get a discount. There is no penalty if you do not.`, `Việc này là tùy chọn. Nếu đăng ký và nộp thuế ô tô cả năm${vBy}, bạn được giảm tiền. Không đăng ký cũng không bị phạt.`, `这是自愿的。如果${zBy}申请并一次缴纳全年汽车税，可以享受减免。不申请也不会受罚。`];
    if (k === 'fine' && st === 'objection') return [`If you disagree, send your objection in writing within 60 days of receiving the notice${eBy}.`, `Nếu không đồng ý, hãy gửi ý kiến phản đối bằng văn bản trong vòng 60 ngày kể từ ngày nhận thông báo${vBy}.`, `如有异议，请在收到通知之日起60天内${zBy}以书面形式提出。`];
    if (k === 'admin' && (st === 'military')) return [`You must attend${enDate ? ' on ' + enDate : ''}${tm ? ' at ' + tm : ''}. If you cannot, ask to postpone before that day.`, `Bạn phải tham dự${viDate ? ' vào ' + viDate : ''}${tm ? ' lúc ' + tm : ''}. Nếu không thể, hãy xin hoãn trước ngày đó.`, `您必须${zhDate ? '于' + zhDate : ''}${tm ? tm : ''}参加。如果不能参加，请提前申请延期。`];
    if (k === 'admin' && (st === 'car_inspection' || st === 'license_renewal')) return [`Please get it done${eBy}. You do not have to pay a fine now, but you may get one if you miss the period.`, `Hãy làm thủ tục${vBy}. Bây giờ chưa phải nộp phạt, nhưng nếu quá hạn có thể bị phạt.`, `请${zBy}办理。现在不用交罚款，但如果超过期限可能会被罚款。`];
    return null;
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
  function makeICS(title, isoDay, note, opts) {
    const pre = opts && opts.event ? '내일: ' : '내일 마감: ';
    const d = isoDay.replace(/-/g, '');
    const next = new Date(isoDay + 'T00:00:00'); next.setDate(next.getDate() + 1);
    const d2 = isoDate(next).replace(/-/g, '');
    const esc = s => String(s).replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//pureojum//KO', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      `UID:${d}-${Math.random().toString(36).slice(2)}@pureojum`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${d2}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(note || '')}`,
      'BEGIN:VALARM', 'TRIGGER:-P1DT-9H', 'ACTION:DISPLAY', `DESCRIPTION:${esc(pre + title)}`, 'END:VALARM',
      'BEGIN:VALARM', 'TRIGGER:-P3DT-9H', 'ACTION:DISPLAY', `DESCRIPTION:${esc('3일 남음: ' + title)}`, 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
  }

  const api = { josaRo, jo, fixJosaText, analyze, localTranslations, ddayWords, urgency, findIncrease, WARN_TEXT, normalize, extractDates, extractAmounts, extractPhones, extractUrls, extractSender, scamCheck, findTerms, plainify, splitSentences, maskPersonal, unsupported, impossibleDates, makeICS, TYPES, fmtDate, fmtShort, ddayText, isoDate, josa, hasBatchim, wonText, parseKoreanNumber, LAW_AS_OF };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PureoEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
