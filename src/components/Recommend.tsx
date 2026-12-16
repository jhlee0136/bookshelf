import { useEffect, useState } from 'react';
import { useBack } from '../back';
import { useEscape } from '../useEscape';
import { recommend, uniqueWorks, type LibBook, type Work } from '../library';
import type { Reading } from '../types';
import Skeleton from './Skeleton';

interface Props {
  isbn: string;
  title: string;
  items?: Reading[]; // 내 책장
  wished: string[]; // 이미 담은 책의 isbn
  onWish: (b: LibBook) => void;
  onLibrary?: (isbn: string, title: string) => void;
  onClose: () => void;
}

const TYPES = [
  { value: 'mania' as const, label: '깊이 읽는 사람들이 고른 책' },
  { value: 'reader' as const, label: '두루 읽힌 책' },
];

/** 이 책과 함께 읽힌 책. 마음에 들면 읽고 싶은 책에 담는다 */
export default function Recommend({ isbn, title, items: mine = [], wished, onWish, onLibrary, onClose }: Props) {
  useBack(true, onClose);
  useEscape(onClose);
  const [type, setType] = useState<'mania' | 'reader'>('mania');
  const [found, setItems] = useState<LibBook[] | null>(null);
  const [err, setErr] = useState('');
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let live = true;
    setItems(null);
    setErr('');
    recommend(isbn, type)
      .then((r) => live && setItems(r.items))
      .catch((e) => live && setErr((e as Error).message === 'no_key' || (e as Error).message === 'unavailable' ? '추천 정보를 아직 연결하지 못했어요.' : '추천 책을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'));
    return () => {
      live = false;
    };
  }, [isbn, type, tries]);

  // 지금 보는 책과 내 책장의 책은 다른 판본이어도 빼고, 같은 작품은 한 번만
  const taken: Work[] = [{ title }, ...mine.map((r) => ({ title: r.title, author: r.author }))];
  const items = found && uniqueWorks(found.filter((b) => b.isbn !== isbn && !mine.some((r) => r.isbn === b.isbn)), taken);

  return (
    <div className="overlay" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`${title}과 함께 읽힌 책`} className="dialog recbook" onClick={(e) => e.stopPropagation()}>
        <h2>이 책과 함께 읽힌 책</h2>
        <p className="muted small">{title}</p>
        <div className="vispick" role="group" aria-label="추천 종류">
          {TYPES.map((t) => (
            <button key={t.value} type="button" aria-pressed={type === t.value} onClick={() => setType(t.value)}>{t.label}</button>
          ))}
        </div>

        {err && (
          <div className="retry">
            <p className="warn" role="alert">{err}</p>
            <button type="button" className="ghost sm" onClick={() => setTries((n) => n + 1)}>다시 시도</button>
          </div>
        )}
        {!err && !items && <Skeleton rows={3} thumb />}
        {items && items.length === 0 && <p className="muted">아직 이 책과 함께 읽힌 기록이 없어요.</p>}
        <ul className="booklist">
          {items?.map((b) => {
            const has = wished.includes(b.isbn);
            return (
              <li key={b.isbn} className="bookrow">
                <span className="nthumb">
                  {b.cover ? <img src={b.cover} alt="" referrerPolicy="no-referrer" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} /> : <span className="nthumb-t">{b.title}</span>}
                </span>
                <span className="ninfo">
                  <strong>{b.title}</strong>
                  <span>{b.author}{b.year ? `, ${b.year}` : ''}</span>
                  <span className="wishbtns">
                    <button type="button" className={has ? 'ghost sm' : 'primary sm'} disabled={has} onClick={() => onWish(b)}>
                      {has ? '담았어요' : '읽고 싶은 책에 담기'}
                    </button>
                    {onLibrary && <button type="button" className="ghost sm" onClick={() => onLibrary(b.isbn, b.title)}>도서관에서 찾기</button>}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="credit">추천 정보: 도서관 정보나루 (최근 36개월 대출 기록 기준)</p>
        <div className="actions"><button type="button" className="link" onClick={onClose}>닫기</button></div>
      </div>
    </div>
  );
}
