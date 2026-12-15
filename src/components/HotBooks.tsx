import { useEffect, useState } from 'react';
import { hotBooks, libraryAvailable, type LibBook } from '../library';

interface Props {
  wished: string[];
  onWish: (b: LibBook) => void;
}

/** 오늘 화면 아래: 요즘 도서관에서 대출이 빠르게 늘어난 책. 불러오지 못하면 조용히 숨는다 */
export default function HotBooks({ wished, onWish }: Props) {
  const [items, setItems] = useState<LibBook[] | null>(null);

  useEffect(() => {
    if (!libraryAvailable) return;
    let live = true;
    hotBooks()
      .then((r) => live && setItems(r.items.slice(0, 5)))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
  }, []);

  if (!items || items.length === 0) return null;

  return (
    <section className="hotbooks" aria-labelledby="hot-h">
      <h2 id="hot-h">요즘 도서관에서 뜨는 책</h2>
      <p className="muted small">최근 대출이 가장 빠르게 늘어난 책이에요.</p>
      <ul>
        {items.map((b) => {
          const has = wished.includes(b.isbn);
          return (
            <li key={b.isbn}>
              <span className="nthumb">
                {b.cover ? <img src={b.cover} alt="" referrerPolicy="no-referrer" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} /> : <span className="nthumb-t">{b.title}</span>}
              </span>
              <span className="ninfo">
                <strong>{b.title}</strong>
                <span className="muted small">{b.author}</span>
              </span>
              <button type="button" className={has ? 'ghost sm' : 'primary sm'} disabled={has} onClick={() => onWish(b)}>{has ? '담았어요' : '담기'}</button>
            </li>
          );
        })}
      </ul>
      <p className="credit">도서관 정보나루</p>
    </section>
  );
}
