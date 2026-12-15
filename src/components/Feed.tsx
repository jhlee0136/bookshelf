import { useState } from 'react';
import type { FeedItem } from '../db';
import { isDone, spineStyle } from '../lib';
import { Avatar, ago } from './people';
import Comments from './Comments';
import SafetyButton from './SafetyButton';
import Skeleton from './Skeleton';

interface Props {
  items: FeedItem[];
  followingCount: number;
  loading: boolean;
  error: string;
  myId: string;
  onLike: (readingId: string) => void;
  onComment: (readingId: string, body: string) => Promise<void> | void;
  onDeleteComment: (readingId: string, commentId: string) => void;
  onOpenBook: (readingId: string, mine: boolean) => void;
  onExplore: () => void;
}

function Stars({ v }: { v: number }) {
  const full = Math.floor(v);
  return (
    <span className="fstars" aria-label={`별점 ${v}점`}>
      {'★'.repeat(full)}
      {v - full >= 0.5 ? '½' : ''}
    </span>
  );
}

function Card({ it, myId, onLike, onComment, onDeleteComment, onOpenBook }: { it: FeedItem } & Omit<Props, 'items' | 'followingCount' | 'loading' | 'error' | 'onExplore'>) {
  const [show, setShow] = useState(false);
  const r = it.reading;
  const done = isDone(r);
  const quote = r.quotes[0];
  const s = spineStyle(r);

  return (
    <article className="fcard">
      <header className="fhead">
        <Avatar o={it.owner} />
        <div className="fwho">
          <strong>{it.mine ? '나' : it.owner.name}</strong>
          {!it.mine && <span className="muted small">@{it.owner.handle}</span>}
        </div>
        <span className="muted small">{ago(it.at)}</span>
      </header>

      <button className="fbook" onClick={() => onOpenBook(r.id, it.mine)} aria-label={`${r.title} 열어 보기`}>
        {r.cover ? (
          <img className="fcover" src={r.cover} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <span className="fcover blank" style={{ background: s.color, color: s.ink }}>{r.title.slice(0, 8)}</span>
        )}
        <span className="finfo">
          <span className="fstate">{done ? '다 읽었어요' : '읽는 중'}</span>
          <strong className="ftitle">{r.title}</strong>
          <span className="muted small">{r.author}</span>
          {r.rating ? <Stars v={r.rating} /> : null}
        </span>
      </button>

      {r.review && <p className="freview">{r.review}</p>}
      {quote && (
        <blockquote className="fquote">
          {quote.text}
          {quote.page ? <cite> {quote.page}쪽</cite> : null}
        </blockquote>
      )}
      {quote?.note && <p className="mynote">{quote.note}</p>}

      <div className="qacts">
        <button className={`heart ${it.liked ? 'on' : ''}`} onClick={() => onLike(r.id)} aria-pressed={it.liked} aria-label="좋아요">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 20.5C6.5 16.8 3 13.5 3 9.4 3 6.7 5.1 4.6 7.7 4.6c1.7 0 3.3.9 4.3 2.4 1-1.5 2.6-2.4 4.3-2.4 2.600 0 4.7 2.1 4.7 4.8 0 4.1-3.500 7.4-9 11.1z" />
          </svg>
          {it.likes > 0 && <span>{it.likes}</span>}
        </button>
        <button onClick={() => setShow((v) => !v)} aria-expanded={show}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5h16v11H11l-5 4v-4H4z" />
          </svg>
          <span>댓글{it.comments.length > 0 ? ` ${it.comments.length}` : ''}</span>
        </button>
        <SafetyButton who={it.owner} myId={myId} type="reading" target={r.id} className="link safety-link" />
      </div>

      {show && (
        <Comments
          comments={it.comments}
          myId={myId}
          ownerIsMe={it.mine}
          onSend={async (body) => {
            await onComment(r.id, body);
          }}
          onDelete={(cid) => onDeleteComment(r.id, cid)}
        />
      )}
    </article>
  );
}

export default function Feed({ items, followingCount, loading, error, myId, onLike, onComment, onDeleteComment, onOpenBook, onExplore }: Props) {
  return (
    <div className="feed">
      <h2 className="exh">팔로우한 사람들의 최근 독서</h2>
      {error && <p className="warn">{error}</p>}
      {loading && items.length === 0 && <Skeleton rows={3} thumb />}
      {!loading && items.length === 0 && !error && (
        <div className="empty slim">
          <p>{followingCount === 0 ? '아직 팔로우한 사람이 없어요.' : '아직 올라온 소식이 없어요.'}</p>
          <p className="muted small">‘문장 수집’에서 마음에 드는 사람을 찾아 팔로우하면, 그 사람의 최근 독서가 여기에 모여요.</p>
          <button className="primary" onClick={onExplore}>사람 찾으러 가기</button>
        </div>
      )}
      <div className="flist">
        {items.map((it) => (
          <Card
            key={it.reading.id}
            it={it}
            myId={myId}
            onLike={onLike}
            onComment={onComment}
            onDeleteComment={onDeleteComment}
            onOpenBook={onOpenBook}
          />
        ))}
      </div>
    </div>
  );
}
