/* 첫 화면 제목 옆 선 그림(장식)과, 결과 머리의 작은 같은 그림.
 * Hairline(@lucasmarkes/hairline 0.5.1, MIT, vendor/hairline/)의 `format`: 종이 한 장 위 삐뚤어진 글줄 열 개가
 * 위에서부터 차례로 반듯해져요. '어려운 글을 반듯하게 풀어 준다'는 뜻이에요.
 * - 장식이라 aria-hidden, 포인터도 받지 않아요(CSS pointer-events: none).
 * - 첫 화면: 처음 한 번만 반듯해지고 멈춰요. 움직임 줄이기 설정이면 처음 모습 그대로 멈춰 있어요.
 * - 결과 머리(data-figure="still"): 바로 반듯해진 모습으로 그려요(풀린 서류). js/app.js 가 window.PureoFigure 로 불러요.
 * - 색은 css/app.css 의 --hairline-* 토큰을 따라요. 결과 머리는 문서 종류 색(--t)을 써요. */
import { format } from '../vendor/hairline/index.js';

// 그림 좌표(400x320)에서 맨 아래 줄을 가리키면 위에서부터 모든 줄이 반듯해져요
function straighten(el) {
  const r = el.getBoundingClientRect();
  if (!r.width) return;
  el.dispatchEvent(new PointerEvent('pointermove', {
    bubbles: true, pointerType: 'mouse',
    clientX: r.left + r.width * (200 / 400), clientY: r.top + r.height * (235 / 320),
  }));
}

function drawStill(el) {
  if (!el || el.dataset.drawn) return;
  el.dataset.drawn = '1';
  try {
    format(el, { intensity: 0.5, label: '' });
    el.classList.add('is-drawn');
    // 화면에 붙은 뒤에 반듯하게 해요
    requestAnimationFrame(() => straighten(el));
  } catch (_) {
    el.hidden = true; // 그림을 못 그리면 CSS 가 노란 매듭 선(.draw)을 대신 보여 줘요
  }
}
window.PureoFigure = drawStill;
// 이 모듈보다 먼저 결과가 그려졌으면(?sample= 로 연 경우) 지금 그려요
document.querySelectorAll('[data-figure="still"]').forEach(drawStill);

const el = document.getElementById('hero-figure');
if (el) {
  try {
    format(el, { intensity: 0.5, label: '' });
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still) {
      setTimeout(() => {
        if (document.body.classList.contains('has-result')) return;
        straighten(el);
      }, 700);
    }
  } catch (_) {
    el.hidden = true; // 그림을 못 그려도 첫 화면은 그대로 써요
  }
}
