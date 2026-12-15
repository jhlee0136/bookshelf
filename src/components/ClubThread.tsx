import { useState } from 'react';
import type { Reply } from '../clubs';
import { Avatar, ago } from './people';
import SafetyButton from './SafetyButton';
import { askConfirm } from '../confirm';

interface Props {
  replies: Reply[];
  myId: string;
  isHost: boolean; // 모임을 만든 사람은 남의 댓글도 지울 수 있다
  canWrite: boolean;
  onSend: (body: string, parentId?: string) => Promise<void>; // 실패하면 throw
  onDelete: (id: string) => void;
}

function Box({ placeholder, onSend, onCancel }: { placeholder: string; onSend: (body: string) => Promise<void>; onCancel?: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="fform"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = text.trim();
        if (!body || busy) return;
        setBusy(true);
        try {
          await onSend(body);
          setText('');
        } catch {
          // 오류 안내는 위에 뜬다. 입력한 글은 남겨 둔다
        }
        setBusy(false);
      }}
    >
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={placeholder} aria-label={placeholder} autoFocus={!!onCancel} />
      {onCancel && <button type="button" className="link" onClick={onCancel}>취소</button>}
      <button className="primary sm" disabled={!text.trim() || busy}>올리기</button>
    </form>
  );
}

/** 유튜브처럼: 댓글 아래에 답글이 접혀 있고, '답글'을 눌러 이어 쓴다 */
export default function ClubThread({ replies, myId, isHost, canWrite, onSend, onDelete }: Props) {
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [opened, setOpened] = useState<string[]>([]);
  const top = replies.filter((r) => !r.parentId);
  const childrenOf = (id: string) => replies.filter((r) => r.parentId === id);
  const nameOf = (r: Reply) => (r.author.id === myId ? '나' : r.author.name);

  const row = (r: Reply, parentId: string) => (
    <div className="fc">
      <Avatar o={r.author} />
      <div className="fcbody">
        <span className="tmeta"><strong>{nameOf(r)}</strong> <span className="muted small">{ago(r.createdAt)}</span></span>
        <p>{r.body}</p>
        <span className="tacts">
          {canWrite && <button onClick={() => setReplyTo(replyTo === r.id ? null : r.id)}>답글</button>}
          {(r.author.id === myId || isHost) && (
            <button
              className="muted"
              onClick={async () => (await askConfirm(childrenOf(r.id).length ? '이 댓글을 삭제할까요? 답글도 함께 지워져요.' : '이 댓글을 삭제할까요?', { ok: '삭제', danger: true })) && onDelete(r.id)}
            >
              삭제
            </button>
          )}
          <SafetyButton who={r.author} myId={myId} type="club_reply" target={r.id} className="muted" />
        </span>
        {replyTo === r.id && (
          <Box
            placeholder={`${nameOf(r)}님에게 답글 달기`}
            onCancel={() => setReplyTo(null)}
            onSend={async (body) => {
              // 답글의 답글도 같은 댓글 아래에, 누구에게 쓴 건지 앞에 붙여서
              await onSend(r.id === parentId ? body : `@${r.author.name} ${body}`, parentId);
              setReplyTo(null);
              setOpened((o) => [...o, parentId]);
            }}
          />
        )}
      </div>
    </div>
  );

  return (
    <div className="thread">
      {canWrite && <Box placeholder="댓글 추가" onSend={(body) => onSend(body)} />}
      {top.length === 0 && <p className="muted small">{canWrite ? '첫 의견을 남겨 보세요.' : '아직 댓글이 없어요.'}</p>}
      {top.map((c) => {
        const children = childrenOf(c.id);
        const open = opened.includes(c.id);
        return (
          <div key={c.id}>
            {row(c, c.id)}
            {children.length > 0 && (
              <div className="tchildren">
                <button className="tmore" aria-expanded={open} onClick={() => setOpened((o) => (open ? o.filter((x) => x !== c.id) : [...o, c.id]))}>
                  {open ? '답글 숨기기' : `답글 ${children.length}개`}
                </button>
                {open && children.map((r) => <div key={r.id}>{row(r, c.id)}</div>)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
