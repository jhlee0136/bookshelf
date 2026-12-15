import { useRef, useState } from 'react';
import { searchBooks, type BookHit, type SearchBy } from '../lib';

const BY: { value: SearchBy; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'title', label: '제목' },
  { value: 'person', label: '작가' },
  { value: 'publisher', label: '출판사' },
];

/** 책 검색: 범위(전체·제목·작가·출판사)와 '더 보기' */
export function useBookSearch() {
  const [by, setBy] = useState<SearchBy>('all');
  const [hits, setHits] = useState<BookHit[] | null>(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const last = useRef({ query: '', by: 'all' as SearchBy, page: 1 });
  const turn = useRef(0); // 늦게 도착한 이전 검색의 결과는 버린다

  const clear = () => {
    turn.current++;
    setHits(null);
    setMore(false);
    setLoadingMore(false);
    setMoreFailed(false);
  };

  /** 첫 쪽 검색. 그 사이 다른 검색이 시작됐으면 null */
  const search = async (query: string, using: SearchBy = by) => {
    clear();
    const mine = turn.current;
    last.current = { query, by: using, page: 1 };
    const r = await searchBooks(query, using);
    if (mine !== turn.current) return null;
    if (r.ok) {
      setHits(r.items);
      setMore(r.more);
    }
    return r;
  };

  const loadMore = async () => {
    if (loadingMore) return;
    const mine = turn.current;
    const page = last.current.page + 1;
    setLoadingMore(true);
    setMoreFailed(false);
    const r = await searchBooks(last.current.query, last.current.by, page);
    if (mine !== turn.current) return;
    if (r.ok) {
      last.current.page = page;
      // 같은 책이 다음 쪽에 또 오는 경우가 있어 번호로 거른다
      setHits((p) => [...new Map([...(p ?? []), ...r.items].map((h) => [h.isbn, h])).values()]);
      setMore(r.more);
    } else {
      setMoreFailed(true);
    }
    setLoadingMore(false);
  };

  return { by, setBy, hits, more, loadingMore, moreFailed, search, loadMore, clear };
}

export function SearchByPick({ value, onChange }: { value: SearchBy; onChange: (v: SearchBy) => void }) {
  return (
    <div className="vispick searchby" role="group" aria-label="검색 범위">
      {BY.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function BookHits({ search, onChoose }: { search: ReturnType<typeof useBookSearch>; onChoose: (h: BookHit) => void }) {
  const { hits, more, loadingMore, moreFailed, loadMore } = search;
  if (!hits || (hits.length === 0 && !more)) return null;
  return (
    <ul className="hits" aria-label="검색 결과. 책을 골라 주세요">
      {hits.map((h) => (
        <li key={h.isbn}>
          <button type="button" onClick={() => onChoose(h)}>
            <span className="hcover">{h.cover ? <img src={h.cover} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="nthumb-t">{h.title}</span>}</span>
            <span className="htext">
              <strong>{h.title}</strong>
              <span>{[h.author, h.publisher, h.year].filter(Boolean).join(', ')}</span>
            </span>
          </button>
        </li>
      ))}
      {more && (
        <li className="hitmore">
          <button type="button" disabled={loadingMore} onClick={loadMore}>
            {loadingMore ? '불러오는 중…' : moreFailed ? '불러오지 못했어요. 다시 시도' : '더 보기'}
          </button>
        </li>
      )}
    </ul>
  );
}
