import { useEffect, useState } from 'react';
import type { Owner } from '../db';
import { fetchFriendBooks, setCheer, type CheerKind, type FriendBook } from '../friends';
import { Avatar } from './people';

const LABEL: Record<CheerKind, string> = { curious: '나도 궁금해', support: '응원해요', congrats: '완독 축하해요' };

/** 오늘 화면의 '친구들이 읽는 책'. 팔로우한 사람이 없거나 보여 줄 책이 없으면 자리를 차지하지 않는다 */
export default function FriendsReading({ myId, onPerson }: { myId: string; onPerson: (o: Owner) => void }) {
  const [books, setBooks] = useState<FriendBook[]>([]);
  const [cheers, setCheers] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    fetchFriendBooks(myId)
      .then((r) => {
        if (!live) return;
        setBooks(r.books);
        setCheers(r.cheers);
      })
      .catch((e) => console.error(e));
    return () => {
      live = false;
    };
  }, [myId]);

  if (!books.length) return null;

  const toggle = async (b: FriendBook, kind: CheerKind) => {
    const on = !b.sent.includes(kind);
    const put = (value: boolean) =>
      setBooks((list) => list.map((x) => (x.id === b.id ? { ...x, sent: value ? [...x.sent.filter((k) => k !== kind), kind] : x.sent.filter((k) => k !== kind) } : x)));
    put(on); // 먼저 눌린 모양을 보여 주고, 실패하면 되돌린다
    setError('');
    try {
      await setCheer(myId, b.id, kind, on);
    } catch (e) {
      console.error(e);
      put(!on);
      setError('보내지 못했어요. 다시 눌러 주세요.');
    }
  };

  return (
    <section className="friends" aria-label="친구들이 읽는 책">
      <h3>친구들이 읽는 책</h3>
      <ul>
        {books.map((b) => (
          <li key={b.id}>
            <button type="button" className="friendbook" onClick={() => onPerson(b.owner)}>
              <Avatar o={b.owner} />
              <span className="friendtext">
                <strong>{b.title}</strong>
                <span>
                  {b.owner.name}님, {b.done ? '다 읽었어요' : b.current && b.pages ? `${Math.min(100, Math.round((b.current / b.pages) * 100))}% 읽는 중` : '읽는 중'}
                </span>
              </span>
              {b.cover && <img src={b.cover} alt="" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = 'none')} />}
            </button>
            {cheers && (
              <div className="cheers" role="group" aria-label={`${b.owner.name}님에게 보내기`}>
                {(b.done ? (['congrats', 'curious'] as const) : (['support', 'curious'] as const)).map((k) => (
                  <button key={k} type="button" aria-pressed={b.sent.includes(k)} onClick={() => toggle(b, k)}>{LABEL[k]}</button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="warn" role="alert">{error}</p>}
    </section>
  );
}
