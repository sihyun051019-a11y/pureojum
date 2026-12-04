/* 접근성 자동 점검(axe-core + Playwright)
 * 모든 화면(첫 화면·사용설명서·예시 8종) × 글씨 4단계 × (보통·진하게 보기) 를 열고,
 * 접힌 칸·글씨 크기 판을 모두 펼친 상태로 axe-core 를 돌려 위반이 0개인지 봐요.
 * 실행: python3 -m http.server 8765 를 켠 뒤
 *   AXE_PATH=/path/to/node_modules/axe-core/axe.min.js node test/a11y-check.js
 * (axe-core 는 저장소에 넣지 않았어요. npm i axe-core 로 받은 경로를 AXE_PATH 로 알려 주세요.) */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8765/';
const AXE = process.env.AXE_PATH || (() => { try { return require.resolve('axe-core/axe.min.js'); } catch (_) { return ''; } })();
if (!AXE || !fs.existsSync(AXE)) { console.error('axe-core 를 찾지 못했어요. AXE_PATH 를 알려 주세요.'); process.exit(2); }
const axeSrc = fs.readFileSync(AXE, 'utf8');

// 예시 id 는 js/samples.js 에서 읽어요(예시가 늘어도 따라가요)
const sampleSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'samples.js'), 'utf8');
const SAMPLES = [...sampleSrc.matchAll(/\bid:\s*'([a-z_]+)'/g)].map(m => m[1]);
const PAGES = ['home', 'guide', ...SAMPLES];
const FONTS = (process.env.FONTS || '0,1,2,3').split(',');
const MODES = (process.env.MODES || 'normal,contrast,dark').split(',');

(async () => {
  const browser = await chromium.launch();
  let total = 0, runs = 0;
  const errors = [];
  for (const mode of MODES) {
    for (const f of FONTS) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: mode === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce' });
      await ctx.addInitScript(([f, c]) => { localStorage.setItem('pureojum:font', f); localStorage.setItem('pureojum:contrast', c); }, [f, mode === 'contrast' ? 'true' : 'false']);
      // 바깥 AI 는 부르지 않아요(점검은 기본 풀이 화면)
      await ctx.route(/pollinations/, r => r.abort());
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(`${mode} f${f} ${page.url()}: ${e.message}`));
      page.on('console', m => { if (m.type() === 'error') errors.push(`${mode} f${f} ${page.url()}: ${m.text()}`); });
      for (const id of PAGES) {
        const url = BASE + (id === 'home' ? '' : id === 'guide' ? 'guide.html' : `?sample=${id}&ai=0`);
        await page.goto(url);
        await page.waitForTimeout(250);
        // 접힌 칸·글씨 판을 모두 펼쳐서 안쪽도 검사해요
        await page.evaluate(() => {
          document.querySelectorAll('details').forEach(d => { d.open = true; });
          const v = document.getElementById('view-panel'); if (v) v.hidden = false;
        });
        // 결과 화면은 가운데까지 내려서 아래 고정 버튼(#dock)이 보이는 상태로 검사해요
        if (id !== 'home' && id !== 'guide') { await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2)); await page.waitForTimeout(150); }
        await page.addScriptTag({ content: axeSrc });
        const res = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } })).violations
          .map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map(n => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(1, 2).join(' ')) })));
        runs++;
        if (res.length) {
          total += res.length;
          console.log(`\n[${mode} 글씨${f}] ${id}: 위반 ${res.length}`);
          for (const v of res) { console.log(`  - ${v.id} (${v.impact}) ${v.help}`); v.nodes.forEach(n => console.log('      ' + n)); }
        }
      }
      await ctx.close();
    }
  }
  await browser.close();
  if (errors.length) console.log('\n콘솔 오류:\n' + errors.join('\n'));
  console.log(`\n검사 ${runs}번, 위반 ${total}개, 콘솔 오류 ${errors.length}개`);
  process.exit(total || errors.length ? 1 : 0);
})();
