import { useEffect, useRef } from 'react';

// 팝업 위에 팝업이 겹쳐 있을 때는 맨 위 것만 닫히도록 열린 순서를 기억해 둔다
const stack: symbol[] = [];

/** 팝업이 열려 있는 동안 Esc 키로 닫는다 */
export function useEscape(onClose: (() => void) | undefined) {
  const ref = useRef(onClose);
  ref.current = onClose;
  const active = !!onClose;
  useEffect(() => {
    if (!active) return;
    const id = Symbol('dialog');
    stack.push(id);
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === id) ref.current?.();
    };
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('keydown', esc);
      stack.splice(stack.indexOf(id), 1);
    };
  }, [active]);
}
