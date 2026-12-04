/* 첫 화면 제목 옆 선 그림(장식).
 * Hairline(@lucasmarkes/hairline 0.5.1, MIT, vendor/hairline/)의 `format`: 종이 한 장 위 삐뚤어진 글줄 열 개가
 * 위에서부터 차례로 반듯해져요. '어려운 글을 반듯하게 풀어 준다'는 뜻이에요.
 * - 장식이라 aria-hidden, 포인터도 받지 않아요(CSS pointer-events: none).
 * - 처음 한 번만 반듯해지고 멈춰요. 움직임 줄이기 설정이면 처음 모습 그대로 멈춰 있어요.
 * - 결과 화면에서는 CSS 로 숨겨요(body.has-result). 색은 css/app.css 의 --hairline-* 토큰을 따라요. */
import { format } from '../vendor/hairline/index.js';

const el = document.getElementById('hero-figure');
if (el) {
  try {
    format(el, { intensity: 0.5, label: '' });
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still) {
      // 맨 아래 줄을 가리키면 위에서부터 모든 줄이 반듯해져요(그림 좌표 400x320 중 200, 235)
      setTimeout(() => {
        if (document.body.classList.contains('has-result')) return;
        const r = el.getBoundingClientRect();
        if (!r.width) return;
        el.dispatchEvent(new PointerEvent('pointermove', {
          bubbles: true, pointerType: 'mouse',
          clientX: r.left + r.width * (200 / 400), clientY: r.top + r.height * (235 / 320),
        }));
      }, 700);
    }
  } catch (_) {
    el.hidden = true; // 그림을 못 그려도 첫 화면은 그대로 써요
  }
}
