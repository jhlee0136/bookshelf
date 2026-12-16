import { useEffect, useMemo, useState } from 'react';
import type { Reading } from '../types';
import { hotBooks, libraryAvailable, popularBooks, recommend, uniqueWorks, usePlace, type LibBook, type Work } from '../library';
import { REGIONS } from '../regions';
import { isDone } from '../lib';
import Skeleton from './Skeleton';

interface Props {
  items: Reading[]; // 내 책장
  wished: string[]; // 읽고 싶은 책의 isbn
  onWish: (b: LibBook) => void;
  onLibrary: (isbn: string, title: string) => void;
}

type Load<T> = { status: 'loading' } | { status: 'error' } | { status: 'ok'; data: T };

function useLoad<T>(run: (() => Promise<T>) | null, deps: unknown[]): [Load<T>, () => void] {
  const [state, setState] = useState<Load<T>>({ status: 'loading' });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!run) return;
    let live = true;
    setState({ status: 'loading' });
    run()
      .then((data) => live && setState({ status: 'ok', data }))
      .catch(() => live && setState({ status: 'error' }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tries]);
  return [state, () => setTries((n) => n + 1)];
}

function BookLine({ b, has, onWish, onLibrary, note }: { b: LibBook; has: boolean; onWish: (b: LibBook) => void; onLibrary: (isbn: string, title: string) => void; note?: string }) {
  return (
    <li>
      <span className="nthumb">
        {b.cover && <img src={b.cover} alt="" referrerPolicy="no-referrer" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} />}
      </span>
      <span className="ninfo">
        <strong>{b.title}</strong>
        <span className="muted small">{b.author}{note ? `, ${note}` : ''}</span>
        <button type="button" className="link libfindlink" onClick={() => onLibrary(b.isbn, b.title)}>도서관에서 찾기</button>
      </span>
      <button type="button" className={has ? 'ghost sm' : 'primary sm'} disabled={has} onClick={() => onWish(b)}>{has ? '담았어요' : '담기'}</button>
    </li>
  );
}

function Retry({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="retry">
      <p className="muted small">지금은 불러오지 못했어요.</p>
      <button type="button" className="ghost sm" onClick={onRetry}>다시 시도</button>
    </div>
  );
}

function Status({ s, empty, onRetry }: { s: Load<unknown[]>; empty: string; onRetry: () => void }) {
  if (s.status === 'loading') return <Skeleton rows={2} thumb />;
  if (s.status === 'error') return <Retry onRetry={onRetry} />;
  if (s.data.length === 0) return <p className="muted small">{empty}</p>;
  return null;
}

/** 내 서재의 '추천': 읽은 책과 함께 읽힌 책, 요즘 뜨는 책, 많이 빌려 읽는 책 */
export default function RecommendTab({ items, wished, onWish, onLibrary }: Props) {
  const [type, setType] = useState<'mania' | 'reader'>('mania');
  const [place] = usePlace();
  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const mine = items.map((r) => r.isbn);

  // 기준이 되는 책: 지금 읽는 책을 먼저, 그다음 최근에 다 읽은 책. 직접 입력한 책(isbn 이 없는)은 뺀다
  const seeds = useMemo(() => {
    const ok = (r: Reading) => /^\d{13}$/.test(r.isbn);
    const reading = items.filter((r) => ok(r) && !isDone(r) && r.startDate);
    const done = items.filter((r) => ok(r) && isDone(r)).sort((a, z) => (z.endDate ?? '').localeCompare(a.endDate ?? ''));
    return [...reading, ...done].slice(0, 3);
  }, [items]);
  const seedKey = seeds.map((s) => s.isbn).join(',');

  const [rec, retryRec] = useLoad(
    libraryAvailable && seeds.length ? () => Promise.all(seeds.map((s) => recommend(s.isbn, type).then((r) => ({ seed: s, items: r.items })))) : null,
    [seedKey, type],
  );
  const [hot, retryHot] = useLoad(libraryAvailable ? () => hotBooks().then((r) => r.items) : null, []);
  const region = scope === 'mine' ? place.region : '';
  const [pop, retryPop] = useLoad(libraryAvailable ? () => popularBooks(region).then((r) => r.items) : null, [region]);

  // 내 책장의 책은 ISBN 이 다른 판본이어도 추천하지 않는다
  const fresh = (list: LibBook[]) => list.filter((b) => !mine.includes(b.isbn));
  const shelf = (): Work[] => items.map((r) => ({ title: r.title, author: r.author }));
  const recSeen = shelf(); // 기준 책이 달라도 같은 작품은 한 번만
  const placeName = REGIONS.find((r) => r.code === place.region)?.name;

  if (!libraryAvailable) return <div className="empty slim"><p>추천 정보를 아직 연결하지 못했어요.</p></div>;

  return (
    <div className="recotab">
      <section aria-labelledby="rec-h">
        <h2 id="rec-h">읽은 책과 함께 읽힌 책</h2>
        <p className="muted small">내가 읽은 책을 빌린 사람들이 함께 빌린 책이에요.</p>
        <div className="vispick" role="group" aria-label="추천 종류">
          <button type="button" aria-pressed={type === 'mania'} onClick={() => setType('mania')}>깊이 읽는 사람들</button>
          <button type="button" aria-pressed={type === 'reader'} onClick={() => setType('reader')}>두루 읽힌 책</button>
        </div>
        {seeds.length === 0 && <p className="muted small">책을 읽기 시작하거나 다 읽으면, 그 책과 함께 읽힌 책을 여기서 추천해 드려요.</p>}
        {seeds.length > 0 && rec.status === 'loading' && <Skeleton rows={2} thumb />}
        {seeds.length > 0 && rec.status === 'error' && <Retry onRetry={retryRec} />}
        {rec.status === 'ok' &&
          rec.data.map(({ seed, items: list }) => {
            const shown = uniqueWorks(fresh(list), recSeen, 4);
            return (
              <div key={seed.id} className="recgroup">
                <h3>‘{seed.title}’과 함께 읽힌 책</h3>
                {shown.length === 0 ? (
                  <p className="muted small">추천할 책이 아직 없어요.</p>
                ) : (
                  <ul>{shown.map((b) => <BookLine key={b.isbn} b={b} has={wished.includes(b.isbn)} onWish={onWish} onLibrary={onLibrary} />)}</ul>
                )}
              </div>
            );
          })}
      </section>

      <section aria-labelledby="hot-h">
        <h2 id="hot-h">요즘 뜨는 책</h2>
        <p className="muted small">최근 대출이 빠르게 늘어난 책이에요.</p>
        <Status s={hot as Load<unknown[]>} empty="아직 보여 드릴 책이 없어요." onRetry={retryHot} />
        {hot.status === 'ok' && <ul>{uniqueWorks(fresh(hot.data), shelf(), 6).map((b) => <BookLine key={b.isbn} b={b} has={wished.includes(b.isbn)} onWish={onWish} onLibrary={onLibrary} />)}</ul>}
      </section>

      <section aria-labelledby="pop-h">
        <h2 id="pop-h">많이 빌려 읽는 책</h2>
        <p className="muted small">최근 한 달 동안 도서관에서 가장 많이 빌린 책이에요.</p>
        <div className="vispick" role="group" aria-label="범위">
          <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>전국</button>
          <button type="button" aria-pressed={scope === 'mine'} disabled={!place.region} onClick={() => setScope('mine')}>{placeName ? `${placeName} 지역` : '내 지역'}</button>
        </div>
        {!place.region && <p className="muted small">읽고 싶은 책의 ‘도서관에서 찾기’에서 지역을 고르면, 내 지역의 인기 책도 볼 수 있어요.</p>}
        <Status s={pop as Load<unknown[]>} empty="아직 보여 드릴 책이 없어요." onRetry={retryPop} />
        {pop.status === 'ok' && <ul>{uniqueWorks(fresh(pop.data), shelf(), 8).map((b) => <BookLine key={b.isbn} b={b} has={wished.includes(b.isbn)} onWish={onWish} onLibrary={onLibrary} note={b.loans ? `${b.loans.toLocaleString()}회 대출` : undefined} />)}</ul>}
      </section>

      <p className="credit">도서관 정보나루 (최근 36개월 대출 기록 기준)</p>
    </div>
  );
}
