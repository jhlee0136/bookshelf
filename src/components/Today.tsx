import { useMemo, useState } from 'react';
import type { Reading } from '../types';
import type { Owner } from '../db';
import type { LikedQuote } from '../social';
import { spineStyle, todayStr } from '../lib';
import ShareCard from './ShareCard';

interface Props {
  items: Reading[];
  liked: LikedQuote[]; // 내가 좋아요한 다른 사람의 글귀
  likedReady: boolean;
  onOpen: (id: string) => void;
  onAdd: () => void;
  onShelf: () => void;
  onPerson: (o: Owner) => void;
}

// 내 글귀든 좋아요한 글귀든 화면에 필요한 모양은 같다
interface Line {
  id: string;
  text: string;
  page?: number;
  note?: string;
  isbn: string;
  pages: number | null;
  title: string;
  author: string;
  cover: string;
  mine?: string; // 내 글귀면 그 책 기록의 id
  by?: Owner; // 남의 글귀면 글쓴이
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

// 날짜 글자를 숫자로 바꿔서, 같은 날에는 몇 번을 열어도 같은 문장이 나오게 한다
function seed(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

export default function Today({ items, liked, likedReady, onOpen, onAdd, onShelf, onPerson }: Props) {
  const all = useMemo<Line[]>(
    () =>
      [
        ...items.flatMap((r) =>
          r.quotes.map((q) => ({
            id: q.id, text: q.text, page: q.page, note: q.note,
            isbn: r.isbn, pages: r.pages, title: r.title, author: r.author, cover: r.cover, mine: r.id,
          })),
        ),
        ...liked.map(({ owner, ...q }) => ({ ...q, pages: null, by: owner })),
      ].sort((a, b) => a.id.localeCompare(b.id)),
    [items, liked],
  );
  const [skip, setSkip] = useState(0); // '다른 문장'을 누른 만큼 건너뛴다
  const [sharing, setSharing] = useState(false);

  const now = new Date();
  const date = `${now.getMonth() + 1}월 ${now.getDate()}일 ${DOW[now.getDay()]}요일`;

  // 좋아요한 글귀까지 받은 뒤에 고른다 (먼저 보여 주면 문장이 한 번 바뀐다)
  if (!likedReady) return <p className="muted center">오늘의 문장을 고르는 중…</p>;

  if (all.length === 0) {
    const noBooks = items.length === 0;
    return (
      <div className="empty">
        <p>아직 기록한 문장이 없어요.</p>
        <p className="muted">
          {noBooks ? '책을 등록하고 마음에 든 문장을 수집하면, 여기에 하루 한 문장씩 보여 드려요.' : '책장에서 책을 펼쳐 마음에 든 문장을 수집해 보세요.'}
        </p>
        <button className="primary" onClick={noBooks ? onAdd : onShelf}>
          {noBooks ? '첫 책 등록하기' : '책장으로 가기'}
        </button>
        {noBooks && (
          <ol className="firststeps" aria-label="시작하는 순서">
            <li><b>책 등록</b>제목이나 바코드로 찾아 책장에 꽂아요.</li>
            <li><b>문장 수집</b>마음에 든 문장을 적거나 사진으로 가져와요.</li>
            <li><b>함께 보기</b>처음에는 나만 볼 수 있어요. 공개로 바꾸면 둘러보기에서 나눠요.</li>
          </ol>
        )}
      </div>
    );
  }

  const q = all[(seed(todayStr()) + skip) % all.length];
  const long = q.text.length > 120;
  const openSource = () => (q.mine ? onOpen(q.mine) : onPerson(q.by!));

  return (
    <section className="today">
      <h2>오늘의 한 문장</h2>
      <p className="tdate">{date}</p>

      <figure className="tcard" key={q.id}>
        {q.by && <p className="tby">내가 좋아한 {q.by.name}님의 문장</p>}
        <blockquote className={long ? 'long' : ''}>
          <mark>{q.text}</mark>
        </blockquote>
        {q.note && <p className="mynote">{q.note}</p>}
        <figcaption>
          <button className="tbook" onClick={openSource}>
            <span className="nthumb" style={{ background: spineStyle(q as unknown as Reading).color, color: spineStyle(q as unknown as Reading).ink }}>
              {q.cover ? <img src={q.cover} alt="" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = 'none')} /> : <span className="nthumb-t">{q.title}</span>}
            </span>
            <span className="ninfo">
              <strong>{q.title}</strong>
              <span>
                {q.author}
                {q.page ? `, ${q.page}쪽` : ''}
              </span>
            </span>
          </button>
        </figcaption>
      </figure>

      <div className="tactions">
        {all.length > 1 && (
          <button className="ghost" onClick={() => setSkip((n) => n + 1)}>다른 문장</button>
        )}
        {q.mine && <button className="ghost tshare" onClick={() => setSharing(true)}>카드로 공유</button>}
        <button className="primary" onClick={openSource}>{q.mine ? '이 책 펼치기' : '이 사람의 책장 보기'}</button>
      </div>
      {sharing && <ShareCard line={q} onClose={() => setSharing(false)} />}
    </section>
  );
}
