// 휴대폰에서 아래에서 올라온 창(시트)을 손가락으로 끌어내려 닫는다. 모든 창이 같은 방식으로 움직인다.
//  - 손가락을 따라 1:1 로 움직이고, 놓는 순간의 속도를 이어받아 스프링으로 멈춘다
//  - 놓은 자리가 아니라 '속도를 더해 멈출 곳'을 보고 닫을지 되돌릴지 정한다 (살짝 튕겨도 닫힌다)
//  - 움직이는 중에 다시 잡으면 지금 보이는 자리에서 이어서 끌린다
//  - 닫기는 뒤로가기와 같은 길(dismissTop)로 처리해 각 창의 닫기 동작을 그대로 쓴다
import { dismissTop } from './back';

const RESPONSE = 0.32; // 스프링이 목표에 닿는 데 걸리는 시간(초). 작을수록 빠르다
const DECELERATION = 0.998; // 스크롤과 같은 감속 (속도로 멈출 곳을 어림할 때)
const sheetOf = (t: EventTarget | null) =>
  (t as HTMLElement | null)?.closest?.<HTMLElement>('.overlay > .dialog:not([data-nosheet]):not([role="alertdialog"])') ?? null;

/** 지금 속도(px/s)로 미끄러지다 멈출 때까지 더 가는 거리 */
const project = (v: number) => ((v / 1000) * DECELERATION) / (1 - DECELERATION);

/** 임계 감쇠 스프링: 목표(0)까지 남은 거리 x0, 속도 v0 에서 t 초 뒤의 거리와 속도 */
function spring(x0: number, v0: number, t: number) {
  const w = (2 * Math.PI) / RESPONSE;
  const e = Math.exp(-w * t);
  const c = v0 + w * x0;
  return { x: (x0 + c * t) * e, v: (c - w * (x0 + c * t)) * e };
}

/** 화면에 지금 보이는 세로 이동량 (움직이는 중에 잡았을 때의 시작점) */
const shownOffset = (el: HTMLElement) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;

let installed = false;

export function installSheets() {
  if (installed) return;
  installed = true;
  const phone = window.matchMedia('(max-width: 700px)');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let el: HTMLElement | null = null;
  let raf = 0;
  let closing = false; // 닫히는 중 (다시 잡으면 취소)
  let from: { x: number; y: number } | null = null;
  let base = 0; // 잡을 때 이미 내려와 있던 거리
  let dragging = false;
  let samples: { y: number; t: number }[] = [];

  const move = (y: number) => {
    if (el) el.style.transform = y ? `translateY(${y}px)` : '';
  };
  const settle = (target: number, velocity: number, done: () => void) => {
    if (!el || calm.matches) {
      move(target);
      done();
      return;
    }
    const node = el;
    const start = shownOffset(node);
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      const s = spring(start - target, velocity, t);
      move(target + s.x);
      if (t > 1.2 || (Math.abs(s.x) < 0.5 && Math.abs(s.v) < 8)) {
        move(target);
        done();
      } else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  const velocity = () => {
    const last = samples[samples.length - 1];
    const first = samples.find((s) => last.t - s.t <= 100) ?? last;
    return last.t === first.t ? 0 : ((last.y - first.y) / (last.t - first.t)) * 1000;
  };

  document.addEventListener(
    'touchstart',
    (e) => {
      from = null;
      if (e.touches.length !== 1 || !phone.matches) return;
      const sheet = sheetOf(e.target);
      if (!sheet) return;
      // 창 안에서 아래로 내려 둔 스크롤이 있으면 끌기가 아니라 스크롤
      for (let n = e.target as HTMLElement | null; n; n = n === sheet ? null : n.parentElement) if (n.scrollTop > 0) return;
      if (el && el !== sheet) return;
      el = sheet;
      cancelAnimationFrame(raf);
      closing = false;
      base = shownOffset(sheet); // 움직이는 중에 잡았으면 지금 자리에서 이어서
      from = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      samples = [{ y: from.y, t: e.timeStamp }];
      dragging = base > 1; // 이미 움직이던 것을 잡았으면 바로 끌린다
    },
    { passive: true, capture: true },
  );

  document.addEventListener(
    'touchmove',
    (e) => {
      if (!from || !el) return;
      const dy = e.touches[0].clientY - from.y;
      if (!dragging) {
        const dx = Math.abs(e.touches[0].clientX - from.x);
        if (Math.abs(dy) < 8 && dx < 8) return;
        if (dy <= 0 || dx > dy) {
          from = null; // 위로 올리거나 옆으로 미는 것은 그대로 둔다
          return;
        }
        dragging = true;
      }
      e.preventDefault();
      samples.push({ y: e.touches[0].clientY, t: e.timeStamp });
      // 위로 되돌려 올릴 때는 가장자리에서 점점 무거워진다 (고무줄)
      const raw = base + dy;
      move(raw >= 0 ? raw : -((-raw * 60) / (60 + -raw)));
    },
    { passive: false, capture: true },
  );

  const end = (e: TouchEvent) => {
    if (!from || !el) {
      from = null;
      return;
    }
    const sheet = el;
    from = null;
    if (!dragging) {
      el = null;
      return;
    }
    dragging = false;
    const here = shownOffset(sheet);
    const v = e.type === 'touchend' ? velocity() : 0;
    const height = sheet.getBoundingClientRect().height;
    // 속도를 더해 멈출 곳이 이만큼 내려가면 닫는다 (화면만 한 창에서도 손이 닿는 거리)
    const reach = Math.min(height * 0.4, 160);
    if (e.type === 'touchend' && here + project(Math.max(0, v)) > reach && (v > -200 || here > reach)) {
      closing = true;
      settle(height + 8, v, () => {
        if (!closing) return;
        closing = false;
        const node = sheet;
        el = null;
        if (!dismissTop()) settle(0, 0, () => (node.style.transform = ''));
      });
    } else {
      settle(0, v, () => {
        sheet.style.transform = '';
        el = null;
      });
    }
  };
  document.addEventListener('touchend', end, { capture: true });
  document.addEventListener('touchcancel', end, { capture: true });
}
