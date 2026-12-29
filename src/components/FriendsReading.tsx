import { useEffect, useState } from 'react';
import type { Owner } from '../db';
import { fetchFriendBooks, setCheer, type CheerKind, type FriendBook } from '../friends';
import { Avatar } from './people';

// 작은 응원 그림 (24px 칸). 누르면 책 주인에게 알림이 간다
const REACTIONS: Record<CheerKind, { label: string; art: JSX.Element }> = {
  support: {
    label: '응원해요',
    art: <path fill="#f4514e" d="M12 21C6.500 17.200 2.500 13.600 2.500 9.200 2.500 6.300 4.700 4 7.500 4c1.900 0 3.500 1 4.500 2.600C13 5 14.600 4 16.500 4c2.800 0 5 2.300 5 5.200 0 4.400-4 8-9.500 11.800z" />,
  },
  curious: {
    label: '나도 궁금해',
    art: (
      <>
        <circle cx="12" cy="12" r="10" fill="#2f8ef4" />
        <path d="M9 9.500a3 3 0 1 1 4.400 2.650c-.9.480-1.400 1.050-1.400 2.050v.300" fill="none" stroke="#fff" strokeWidth="2.400" strokeLinecap="round" />
        <circle cx="12" cy="17.600" r="1.500" fill="#fff" />
      </>
    ),
  },
  congrats: {
    label: '완독 축하해요',
    art: (
      <>
        <circle cx="12" cy="12" r="10" fill="#f8c63d" />
        <path d="M6.500 10.500l2.500-2 2.500 2M12.500 10.500l2.500-2 2.500 2" fill="none" stroke="#4a3412" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6.500 13h11a5.500 5.500 0 0 1-11 0z" fill="#8c2f22" />
        <path d="M9 17.200c1.600-1.600 4.400-1.600 6 0a5.500 5.500 0 0 1-6 0z" fill="#f4706a" />
      </>
    ),
  },
};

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
                  <button key={k} type="button" aria-label={REACTIONS[k].label} title={REACTIONS[k].label} aria-pressed={b.sent.includes(k)} onClick={() => toggle(b, k)}>
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">{REACTIONS[k].art}</svg>
                  </button>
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
