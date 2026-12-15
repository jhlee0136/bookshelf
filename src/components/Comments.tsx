import { useState } from 'react';
import type { Comment } from '../db';
import { Avatar, ago } from './people';
import SafetyButton from './SafetyButton';
import type { ReportType } from '../blocks';

interface Props {
  comments: Comment[];
  myId: string;
  ownerIsMe: boolean; // 내 글이면 남의 댓글도 지울 수 있다
  onSend: (body: string) => Promise<void> | void;
  onDelete: (commentId: string) => void;
  canWrite?: boolean; // 모임에 참여하지 않으면 읽기만
  reportType?: ReportType;
}

export default function Comments({ comments, myId, ownerIsMe, onSend, onDelete, canWrite = true, reportType = 'comment' }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      await onSend(body);
      setText('');
    } catch {
      // 오류 안내는 목록 위에 뜬다. 입력한 글은 남겨 둔다.
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fcomments">
      {comments.length === 0 && <p className="muted small">{canWrite ? '첫 댓글을 남겨 보세요.' : '아직 댓글이 없어요.'}</p>}
      {comments.map((c) => (
        <div key={c.id} className="fc">
          <Avatar o={c.author} />
          <div className="fcbody">
            <p>
              <strong>{c.author.id === myId ? '나' : c.author.name}</strong> {c.body}
            </p>
            <span className="muted small">
              {ago(c.createdAt)}
              {(c.author.id === myId || ownerIsMe) && (
                <button className="link" onClick={() => onDelete(c.id)}>삭제</button>
              )}
              <SafetyButton who={c.author} myId={myId} type={reportType} target={c.id} />
            </span>
          </div>
        </div>
      ))}
      {canWrite && (
      <form
        className="fform"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="댓글 남기기" aria-label="댓글 입력" />
        <button className="primary sm" disabled={!text.trim() || busy}>올리기</button>
      </form>
      )}
    </div>
  );
}
