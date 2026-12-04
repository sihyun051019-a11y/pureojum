// node --test test/
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const { SAMPLES } = require('../js/samples.js');
const get = id => SAMPLES.find(s => s.id === id).text();

test('과태료: 종류·감경 금액·의견제출 마감', () => {
  const r = E.analyze(get('fine'));
  assert.equal(r.type.key, 'fine');
  assert.equal(r.amount.value, 32000);
  assert.equal(r.deadline.dday, 9);
  assert.equal(r.scam.level, 'low');
});
test('자동차세: 납기 내 금액과 가산 차이', () => {
  const r = E.analyze(get('tax'));
  assert.equal(r.type.key, 'tax');
  assert.equal(r.amount.value, 259740);
  assert.ok(r.actions.some(a => a.includes('7,790원')));
});
test('전세 갱신: 증액 비율 5% 계산', () => {
  const r = E.analyze(get('lease'));
  assert.equal(r.type.key, 'lease');
  assert.ok(r.actions.some(a => a.includes('5%예요')));
});
test('택배 스미싱·가족 사칭은 높음', () => {
  assert.equal(E.analyze(get('smish')).scam.level, 'high');
  assert.equal(E.analyze(get('family')).scam.level, 'high');
});
test('지급명령: 송달일 + 14일을 마감으로 계산', () => {
  const r = E.analyze(get('court'));
  assert.equal(r.type.key, 'court');
  assert.equal(r.deadline.dday, 12);
});
test('공식 주소(go.kr) 문자는 높음이 아님', () => {
  const r = E.analyze('[국민건강보험] 건강검진 대상자입니다. 자세한 내용은 www.nhis.or.kr 에서 확인하세요.');
  assert.notEqual(r.scam.level, 'high');
});
test('개인정보 가리기', () => {
  const m = E.maskPersonal('성명: 홍길동 주민번호 900101-1234567 연락처 010-1234-5678 계좌번호: 110-123-456789');
  assert.ok(!m.text.includes('1234567'));
  assert.ok(!m.text.includes('1234-5678'));
  assert.ok(!m.text.includes('홍길동'));
  assert.ok(!m.text.includes('456789'));
});
test('조사 처리', () => {
  assert.equal(E.josaRo('1,000만 원'), '1,000만 원으로');
  assert.equal(E.josa('해운대구청', '이', '가'), '해운대구청이');
});
