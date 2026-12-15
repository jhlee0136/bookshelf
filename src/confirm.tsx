import { useEffect, useRef, useState } from 'react';
import { useBack } from './back';
import { useEscape } from './useEscape';

// 브라우저 기본 확인창 대신 앱 모양의 확인 대화상자를 쓴다.
//   if (await askConfirm('이 기록을 삭제할까요?', { ok: '삭제', danger: true })) ...
interface Options {
  ok?: string; // 확인 버튼 글자 (기본 '확인')
  danger?: boolean; // 되돌릴 수 없는 동작이면 붉게
}
interface Ask extends Options {
  message: string;
  done: (yes: boolean) => void;
}

let show: ((a: Ask | null) => void) | null = null;

export function askConfirm(message: string, opts: Options = {}): Promise<boolean> {
  return new Promise((resolve) => {
    // 대화상자를 그릴 곳이 아직 없으면 기본 확인창으로
    if (!show) return resolve(window.confirm(message));
    show({ message, ...opts, done: resolve });
  });
}

/** 앱 맨 아래에 한 번만 둔다 */
export function ConfirmHost() {
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => {
    show = setAsk;
    return () => {
      show = null;
    };
  }, []);
  if (!ask) return null;
  return <ConfirmDialog ask={ask} close={(yes) => { ask.done(yes); setAsk(null); }} />;
}

function ConfirmDialog({ ask, close }: { ask: Ask; close: (yes: boolean) => void }) {
  useBack(true, () => close(false));
  useEscape(() => close(false));
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []); // 실수로 엔터를 눌러도 지워지지 않도록 '취소'에 둔다
  return (
    <div className="overlay confirm-ov" onClick={() => close(false)}>
      <div role="alertdialog" aria-modal="true" aria-label={ask.message} className="dialog confirmbox" onClick={(e) => e.stopPropagation()}>
        <p>{ask.message}</p>
        <div className="actions">
          <button ref={cancel} type="button" className="ghost" onClick={() => close(false)}>취소</button>
          <button type="button" className={ask.danger ? 'primary danger' : 'primary'} onClick={() => close(true)}>{ask.ok ?? '확인'}</button>
        </div>
      </div>
    </div>
  );
}
