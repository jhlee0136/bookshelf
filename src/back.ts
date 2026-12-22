// 휴대폰의 뒤로가기로 열어 둔 화면(책, 창, 모임 방 등)을 하나씩 닫는다.
// 화면이 하나 열릴 때마다 방문 기록을 한 칸 쌓고, 뒤로가기가 눌리면 가장 위의 화면을 닫는다.
import { useEffect, useRef } from 'react';

type Layer = { close: () => void };
const stack: Layer[] = [];
let depth = 0; // 우리가 쌓은 방문 기록 수
let waiting = false; // 우리가 부른 history.go 의 결과를 기다리는 중
let timer = 0;

// 화면을 닫으면서 바로 다른 화면을 여는 경우가 있어, 한 번에 모아서 맞춘다
function sync() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (waiting) return;
    if (stack.length > depth) {
      while (depth < stack.length) window.history.pushState({ layer: ++depth }, '');
    } else if (stack.length < depth) {
      // 화면의 닫기 버튼으로 닫았으면 쌓아 둔 기록도 걷어낸다
      const n = stack.length - depth;
      depth = stack.length;
      waiting = true;
      window.history.go(n);
    }
  });
}

window.addEventListener('popstate', (e) => {
  if (waiting) {
    waiting = false;
    sync();
    return;
  }
  const to = Number(e.state?.layer ?? 0);
  if (to > depth) {
    // 앞으로 가기: 닫은 화면을 되살리지는 않는다
    waiting = true;
    window.history.go(depth - to);
    return;
  }
  while (depth > to) {
    depth--;
    stack.pop()?.close();
  }
  sync();
});

/** 화면을 끌어내려 닫을 때: 뒤로가기를 누른 것과 같게 맨 위 화면을 닫는다. 닫을 화면이 없으면 false */
export function dismissTop() {
  if (!stack.length || stack[stack.length - 1] === undefined) return false;
  window.history.back();
  return true;
}

/**
 * active 인 동안 뒤로가기를 누르면 close 를 부른다.
 * bottom: 탭 이동처럼 다른 화면보다 아래에 깔리는 것
 */
export function useBack(active: boolean, close: () => void, bottom = false) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!active) return;
    const layer = { close: () => latest.current() };
    if (bottom) stack.unshift(layer);
    else stack.push(layer);
    sync();
    return () => {
      const i = stack.indexOf(layer);
      if (i === -1) return; // 뒤로가기로 이미 닫힘
      stack.splice(i, 1);
      sync();
    };
  }, [active, bottom]);
}
