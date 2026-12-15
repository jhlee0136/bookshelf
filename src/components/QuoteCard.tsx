import { useState } from 'react';
import type { PublicQuote } from '../social';
import { Avatar, ago } from './people';
import Comments from './Comments';
import SafetyButton from './SafetyButton';

interface Props {
  q: PublicQuote;
  myId: string;
  onLike: () => void;
  onComment: (body: string) => Promise<void>;
  onDeleteComment: (commentId: string) => void;
  onPerson: () => void;
  onBook: () => void;
}

export default function QuoteCard({ q, myId, onLike, onComment, onDeleteComment, onPerson, onBook }: Props) {
  const [show, setShow] = useState(false);
  const mine = q.owner.id === myId;

  return (
    <article className="qcard">
      <header>
        <button className="qwho" onClick={onPerson} aria-label={`${q.owner.name}의 책장 보기`}>
          <Avatar o={q.owner} />
          <span className="rname">
            <strong>{mine ? '나' : q.owner.name}</strong>
            <span className="muted small">@{q.owner.handle}</span>
          </span>
        </button>
        <span className="muted small">{ago(q.at)}</span>
      </header>

      <blockquote onDoubleClick={() => !q.liked && onLike()}>{q.text}</blockquote>
      {q.note && <p className="mynote">{q.note}</p>}

      <button className="qbook" onClick={onBook}>
        {q.cover && <img src={q.cover} alt="" loading="lazy" referrerPolicy="no-referrer" />}
        <span>
          {q.title}
          <small>
            {q.author}
            {q.page ? `, ${q.page}쪽` : ''}
          </small>
        </span>
      </button>

      <div className="qacts">
        <button className={`heart ${q.liked ? 'on' : ''}`} onClick={onLike} aria-pressed={q.liked} aria-label="좋아요">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 20.5C6.5 16.8 3 13.5 3 9.4 3 6.7 5.1 4.6 7.7 4.6c1.7 0 3.3.9 4.3 2.4 1-1.5 2.6-2.4 4.3-2.4 2.600 0 4.7 2.1 4.7 4.8 0 4.1-3.500 7.4-9 11.1z" />
          </svg>
          {q.likes > 0 && <span>{q.likes}</span>}
        </button>
        <button onClick={() => setShow((v) => !v)} aria-expanded={show}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5h16v11H11l-5 4v-4H4z" />
          </svg>
          <span>댓글{q.comments.length > 0 ? ` ${q.comments.length}` : ''}</span>
        </button>
        <SafetyButton who={q.owner} myId={myId} type="quote" target={q.id} className="link safety-link" />
      </div>

      {show && <Comments comments={q.comments} myId={myId} ownerIsMe={mine} reportType="quote_comment" onSend={onComment} onDelete={onDeleteComment} />}
    </article>
  );
}
