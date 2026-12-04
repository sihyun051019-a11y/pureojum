#!/usr/bin/env node
/* 평가셋 채점: node test/eval-set/run.js  (--md 를 붙이면 README 표 모양으로, --wrong 을 붙이면 틀린 것만,
 * --holdout 은 처음 보는 입력 v2, --v3 은 처음 보는 입력 v3, --v4 는 5차 심사 입력 v4, --lay1 은 일반인 평가단 1차·6차 심사 입력, --lay2 는 일반인 평가단 2차 입력, --lay3 은 일반인 평가단 3차 입력, --gen 은 일반화 검사용 처음 보는 종류 15건, --gen2 는 일반화 검사 2차 30건(방향·사기·주 마감·주 금액 네 칸), --all 은 v1+v2+v3+v4+lay1+lay2+lay3+gen+gen2)
 * lay1 의 check(r) 는 종류·방향·사기 단계 밖에서 꼭 맞아야 할 것(할 일·금액 내역·날짜)을 봐요. 틀리면 '모두 맞음'에서 빠져요.
 * 종류·방향·사기 단계 정확도, 사기 '높음' 혼동행렬, 개인정보 가리기 누출 수를 세요. 기준일 2026-12-04. */
const E = require('../../js/engine.js');
const CASES = require('./cases.js');
const HOLDOUT = require('./holdout.js');
const V3 = require('./holdout-v3.js');
const V4 = require('./holdout-v4.js');
const LAY1 = require('./holdout-lay1.js');
const LAY2 = require('./holdout-lay2.js');
const LAY3 = require('./holdout-lay3.js');
const GEN = require('./holdout-gen.js');
const GEN2 = require('./holdout-gen2.js');
const TODAY = '2026-12-04T09:00:00';

const ok = (want, got) => Array.isArray(want) ? want.includes(got) : want === got;

function evaluate(cases = CASES) {
  const rows = [];
  const cm = { tp: 0, fn: 0, fp: 0, tn: 0 };
  let leaks = 0, piiTotal = 0;
  for (const c of cases) {
    const r = E.analyze(c.text, { today: TODAY, ocr: !!c.ocr });
    // gen2: 종류는 채점하지 않고(expect.type 없음) 주 마감·주 금액 칸을 봐요(블라인드 평가와 같은 네 칸)
    const type = !('type' in c.expect) || ok(c.expect.type, r.type.key), dir = ok(c.expect.direction, r.direction), scam = ok(c.expect.scam, r.scam.level);
    const masked = E.maskPersonal(c.text).text;
    const leaked = (c.pii || []).filter(p => masked.includes(p));
    leaks += leaked.length; piiTotal += (c.pii || []).length;
    const isScam = c.kind === 'scam' && [].concat(c.expect.scam).includes('high'), saidHigh = r.scam.level === 'high';
    cm[isScam ? (saidHigh ? 'tp' : 'fn') : (saidHigh ? 'fp' : 'tn')]++;
    let why = null;
    const fieldWhy = [];
    if ('deadline' in c.expect && !ok(c.expect.deadline, r.deadline ? r.deadline.iso : null)) fieldWhy.push(`마감 ${r.deadline ? r.deadline.iso : '없음'} (기대 ${[].concat(c.expect.deadline).map(v => v === null ? '없음' : v).join('|')})`);
    if ('amount' in c.expect && !ok(c.expect.amount, r.amount ? r.amount.value : null)) fieldWhy.push(`금액 ${r.amount ? r.amount.value : '없음'} (기대 ${[].concat(c.expect.amount).map(v => v === null ? '없음' : v).join('|')})`);
    if (typeof c.check === 'function') { try { why = c.check(r); } catch (e) { why = 'check 오류: ' + e.message; } }
    if (fieldWhy.length) why = [fieldWhy.join('; '), why].filter(Boolean).join('; ');
    rows.push({ id: c.id, kind: c.kind, type, dir, scam, deep: !why, why, all: type && dir && scam && !why, got: `${r.type.key}/${r.direction}/${r.scam.level}`, leaked });
  }
  const n = rows.length;
  const count = k => rows.filter(r => r[k]).length;
  const byKind = {};
  for (const k of ['normal', 'refund', 'scam']) {
    const rs = rows.filter(r => r.kind === k);
    byKind[k] = { n: rs.length, all: rs.filter(r => r.all).length };
  }
  return { n, type: count('type'), dir: count('dir'), scam: count('scam'), deep: count('deep'), all: count('all'), cm, leaks, piiTotal, byKind, rows };
}

function pct(a, b) { return b ? `${Math.round(a / b * 1000) / 10}%` : '-'; }

if (require.main === module) {
  const set = process.argv.includes('--holdout') ? HOLDOUT : process.argv.includes('--v3') ? V3 : process.argv.includes('--v4') ? V4 : process.argv.includes('--lay1') ? LAY1 : process.argv.includes('--lay2') ? LAY2 : process.argv.includes('--lay3') ? LAY3 : process.argv.includes('--gen2') ? GEN2 : process.argv.includes('--gen') ? GEN : process.argv.includes('--all') ? CASES.concat(HOLDOUT, V3, V4, LAY1, LAY2, LAY3, GEN, GEN2) : CASES;
  const res = evaluate(set);
  const md = process.argv.includes('--md');
  if (md) {
    console.log(`| 항목 | 맞음 | 비율 |`);
    console.log(`|---|---|---|`);
    console.log(`| 문서 종류 | ${res.type}/${res.n} | ${pct(res.type, res.n)} |`);
    console.log(`| 방향(내기·받기·답하기·알림·경고) | ${res.dir}/${res.n} | ${pct(res.dir, res.n)} |`);
    console.log(`| 사기 단계(낮음·중간·높음) | ${res.scam}/${res.n} | ${pct(res.scam, res.n)} |`);
    console.log(`| 내용 검사(check) | ${res.deep}/${res.n} | ${pct(res.deep, res.n)} |`);
    console.log(`| 모두 맞음 | ${res.all}/${res.n} | ${pct(res.all, res.n)} |`);
    for (const [k, v] of Object.entries(res.byKind)) console.log(`| └ ${({ normal: '정상 고지·알림', refund: '돌려받는 돈', scam: '사기 문자' })[k]} | ${v.all}/${v.n} | ${pct(v.all, v.n)} |`);
    console.log(`| 개인정보 누출(심은 ${res.piiTotal}개 중) | ${res.leaks}개 | |`);
    console.log();
    console.log(`사기 '높음' 혼동행렬: 사기 ${res.cm.tp + res.cm.fn}건 중 ${res.cm.tp}건 잡음, ${res.cm.fn}건 놓침 / 정상 ${res.cm.fp + res.cm.tn}건 중 ${res.cm.fp}건 잘못 경고`);
  } else {
    for (const r of res.rows) if (!process.argv.includes('--wrong') || !r.all || r.leaked.length) console.log(`${r.all ? 'O' : 'X'} ${r.id.padEnd(32)} ${r.got}${r.why ? '  [' + r.why + ']' : ''}${r.leaked.length ? '  누출: ' + r.leaked.join(', ') : ''}`);
    console.log(`\n${res.n}건: 종류 ${res.type} · 방향 ${res.dir} · 사기 단계 ${res.scam} · 내용 ${res.deep} · 모두 ${res.all} (${pct(res.all, res.n)}) · 누출 ${res.leaks}/${res.piiTotal}`);
    console.log(`사기 높음 혼동행렬 tp=${res.cm.tp} fn=${res.cm.fn} fp=${res.cm.fp} tn=${res.cm.tn}`);
  }
}

module.exports = { evaluate, TODAY, CASES, HOLDOUT, V3, V4, LAY1, LAY2, LAY3, GEN, GEN2 };
