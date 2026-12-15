import { useEffect, useState } from 'react';
import { useBack } from '../back';
import { useEscape } from '../useEscape';
import type { Reading } from '../types';
import type { LibBook } from '../library';
import { useBookSearch } from './BookSearch';
import Skeleton from './Skeleton';

interface Props {
  author: string;
  isbn: string; // 지금 보는 책
  items: Reading[]; // 내 책장
  wished: string[];
  onWish: (b: LibBook) => void;
  onLibrary: (isbn: string, title: string) => void;
  onOpenMine: (id: string) => void;
  onClose: () => void;
}

/** '한강 지음, 홍길동 옮김' 에서 첫 번째 사람의 이름만 */
export const firstAuthor = (s: string) =>
  s
    .split(/[,;&]|\s외\s|\(/)[0]
    .replace(/\s*(지음|글|그림|저|저자|역|옮김|엮음|편저|편)\s*$/g, '')
    .trim();

/** 책 정보에서 연 '이 작가의 다른 책': 내 책장에 있는 책과, 검색에서 찾은 책 */
export default function AuthorBooks({ author, isbn, items, wished, onWish, onLibrary, onOpenMine, onClose }: Props) {
  useBack(true, onClose);
  useEscape(onClose);
  const name = firstAuthor(author);
  const search = useBookSearch();
  const mineIsbn = new Set(items.map((r) => r.isbn));
  const onShelf = items.filter((r) => r.isbn !== isbn && name && r.author.includes(name));
  const [failed, setFailed] = useState(false);
  const find = () => {
    setFailed(false);
    void search.search(name, 'person').then((r) => r && !r.ok && setFailed(true));
  };

  useEffect(() => {
    if (name) find();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  const hits = search.hits?.filter((h) => h.isbn !== isbn && !mineIsbn.has(h.isbn));

  return (
    <div className="overlay" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`${name}의 다른 책`} className="dialog recbook" onClick={(e) => e.stopPropagation()}>
        <h2>{name}의 다른 책</h2>

        {onShelf.length > 0 && (
          <>
            <h3 className="subhead">내 책장에 있는 책</h3>
            <ul className="booklist">
              {onShelf.map((r) => (
                <li key={r.id} className="bookrow">
                  <span className="nthumb">
                    {r.cover ? <img src={r.cover} alt="" referrerPolicy="no-referrer" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} /> : <span className="nthumb-t">{r.title}</span>}
                  </span>
                  <span className="ninfo">
                    <strong>{r.title}</strong>
                    <span>{r.endDate ? `${r.endDate}에 읽음` : r.startDate ? '읽는 중' : '읽은 책'}</span>
                    <span className="wishbtns">
                      <button type="button" className="ghost sm" onClick={() => onOpenMine(r.id)}>펼쳐 보기</button>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3 className="subhead">더 찾아본 책</h3>
        {failed && (
          <div className="retry">
            <p className="warn" role="alert">책을 찾지 못했어요. 잠시 후 다시 시도해 주세요.</p>
            <button type="button" className="ghost sm" onClick={find}>다시 시도</button>
          </div>
        )}
        {!failed && !search.hits && <Skeleton rows={3} thumb />}
        {hits && hits.length === 0 && !search.more && <p className="muted">내 책장에 없는 다른 책을 찾지 못했어요.</p>}
        <ul className="booklist">
          {hits?.map((b) => {
            const has = wished.includes(b.isbn);
            return (
              <li key={b.isbn} className="bookrow">
                <span className="nthumb">
                  {b.cover ? <img src={b.cover} alt="" referrerPolicy="no-referrer" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} /> : <span className="nthumb-t">{b.title}</span>}
                </span>
                <span className="ninfo">
                  <strong>{b.title}</strong>
                  <span>{[b.author, b.year].filter(Boolean).join(', ')}</span>
                  <span className="wishbtns">
                    <button type="button" className={has ? 'ghost sm' : 'primary sm'} disabled={has} onClick={() => onWish(b)}>
                      {has ? '담았어요' : '읽고 싶은 책에 담기'}
                    </button>
                    <button type="button" className="ghost sm" onClick={() => onLibrary(b.isbn, b.title)}>도서관에서 찾기</button>
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        {search.more && (
          <button type="button" className="ghost" disabled={search.loadingMore} onClick={search.loadMore}>
            {search.loadingMore ? '불러오는 중…' : search.moreFailed ? '불러오지 못했어요. 다시 시도' : '더 보기'}
          </button>
        )}
        <div className="actions"><button type="button" className="link" onClick={onClose}>닫기</button></div>
      </div>
    </div>
  );
}
