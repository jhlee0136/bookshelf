import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Reading } from '../types';
import { KDC_CLASSES, isDone, spineStyle, yearLabel, yearOf } from '../lib';
import Decor from './Decor';
import ShareShelf from './ShareShelf';
import { useCoverTints } from '../tint';
import { useShelfSpines, type SpineImage } from '../spineImg';

interface Props {
  items: Reading[];
  onOpen: (id: string) => void;
  onAdd: () => void;
  readOnly?: boolean;
}

type Mode = 'time' | 'kdc';
const MODE_KEY = 'readlog.shelfMode';

interface Group {
  key: string;
  code: string; // 큰 제목
  name?: string; // 보조 제목
  books: Reading[];
}

function group(items: Reading[], mode: Mode): Group[] {
  if (mode === 'time') {
    // 읽은 순서: 연도별 선반, 안에서는 읽기 시작한 순서대로
    const years = [...new Set(items.map(yearOf))].sort((a, b) => b - a);
    return years.map((y) => ({
      key: String(y),
      code: yearLabel(y),
      books: items.filter((r) => yearOf(r) === y).sort((a, b) => a.startDate.localeCompare(b.startDate)),
    }));
  }
  // 분류별: 도서관처럼 KDC 주류 순서. 같은 분류 안에서는 읽은 순서
  const groups: Group[] = KDC_CLASSES.map((c) => ({
    key: c.code,
    code: c.code,
    name: c.name,
    books: items.filter((r) => r.kdc === c.code),
  }));
  groups.push({ key: 'none', code: '—', name: '미분류', books: items.filter((r) => !KDC_CLASSES.some((c) => c.code === r.kdc)) });
  return groups
    .filter((g) => g.books.length)
    .map((g) => ({ ...g, books: g.books.sort((a, b) => a.startDate.localeCompare(b.startDate)) }));
}

// 책이 많으면 한 줄에 들어가는 만큼씩 끊어, 줄마다 선반을 하나씩 깐다
// 책등 이미지는 글씨가 눌리지 않게 그림 비율을 지키고, 얇은 책도 읽히게 조금 크게 꽂는다
const photoHeight = (r: Reading) => Math.round(spineStyle(r).height * 1.35);
function spineWidth(r: Reading, images: ReadonlyMap<string, SpineImage>) {
  const img = images.get(r.id);
  // 아주 얇은 책만 손가락으로 누를 수 있게 최소 폭을 둔다
  return img ? Math.max(14, Math.round(photoHeight(r) * img.ratio)) : spineStyle(r).width;
}

function splitRows(books: Reading[], unit: HTMLElement, images: ReadonlyMap<string, SpineImage>): Reading[][] {
  const css = getComputedStyle(unit);
  const num = (name: string) => parseFloat(css.getPropertyValue(name)) || 0;
  const gap = 2; // .row 의 책 사이 간격
  const room = (last: boolean) => unit.clientWidth - num('--pad-l') - num(last ? '--pad-r-last' : '--pad-r');
  const rows: Reading[][] = [[]];
  let used = 0;
  for (const r of books) {
    const w = spineWidth(r, images);
    const cur = rows[rows.length - 1];
    if (cur.length && used + gap + w > room(false)) {
      rows.push([r]);
      used = w;
    } else {
      cur.push(r);
      used += (cur.length > 1 ? gap : 0) + w;
    }
  }
  // 마지막 줄은 옆에 놓는 소품(램프, 화분)이 있어 더 좁다
  const width = (list: Reading[]) => list.reduce((s, r) => s + spineWidth(r, images), 0) + gap * Math.max(0, list.length - 1);
  while (rows[rows.length - 1].length > 1 && width(rows[rows.length - 1]) > room(true)) {
    const last = rows[rows.length - 1];
    rows.push([last.pop()!]);
  }
  return rows;
}

function ShelfUnit({ books, index, onOpen }: { books: Reading[]; index: number; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<Reading[][]>([books]);
  const images = useShelfSpines(books);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const next = splitRows(books, el, images);
      setRows((old) => (old.length === next.length && old.every((row, i) => row.length === next[i].length && row.every((r, j) => r === next[i][j])) ? old : next));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [books, images]);
  return (
    <>
    <div className="unit" ref={ref}>
      <Decor n={index} />
      {rows.map((row, i) => (
        <div key={i} className={`shelfrow ${i === rows.length - 1 ? 'last' : ''}`}>
          <div className={`row ${i === rows.length - 1 ? 'last' : ''}`}>
            {row.map((r) => {
              const s = spineStyle(r);
              const img = images.get(r.id);
              if (img)
                return (
                  <span key={r.id} className="slot" style={{ height: photoHeight(r) }}>
                    <button
                      className={`spine photo ${isDone(r) ? '' : 'reading'}`}
                      style={{ backgroundImage: `url(${img.url})`, width: spineWidth(r, images), height: photoHeight(r) }}
                      onClick={() => onOpen(r.id)}
                      title={`${r.title} — ${r.author}`}
                      aria-label={`${r.title} — ${r.author}`}
                    >
                      {!isDone(r) && <i className="ribbon" />}
                    </button>
                  </span>
                );
              return (
                <span key={r.id} className="slot">
                  <button
                    className={`spine ${isDone(r) ? '' : 'reading'}`}
                    data-v={s.variant}
                    style={{ backgroundColor: s.color, color: s.ink, width: s.width, height: s.height, '--accent': s.accent, '--ao': s.accented ? 1 : 0.35, '--ag': s.accented ? 62 : 0 } as CSSProperties}
                    onClick={() => onOpen(r.id)}
                    title={`${r.title} — ${r.author}`}
                  >
                    <span className="t">{r.title}</span>
                    <span className="a">{r.author.split(',')[0]}</span>
                    {r.kdc && <span className="sticker">{r.kdc}</span>}
                    {!isDone(r) && <i className="ribbon" />}
                  </button>
                </span>
              );
            })}
          </div>
          <div className="board" />
        </div>
      ))}
    </div>
    {books.some((r) => images.get(r.id)?.url.startsWith('https:')) && <p className="spinecredit muted small">책등 그림: 예스24</p>}
    </>
  );
}

export default function Shelf({ items, onOpen, onAdd, readOnly }: Props) {
  useCoverTints(items.map((r) => r.cover)); // 표지 색으로 책등을 칠한다
  const [mode, setModeState] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) === 'kdc' ? 'kdc' : 'time'));
  const setMode = (m: Mode) => {
    setModeState(m);
    localStorage.setItem(MODE_KEY, m);
  };
  // 한 번에 한 해의 책장만 보여 준다. '전체'는 분류별에서만 고를 수 있다
  const [picked, setPicked] = useState<number | 'all' | null>(null);
  const [sharing, setSharing] = useState(false);
  const years = [...new Set(items.map(yearOf))].sort((a, b) => b - a);
  const year =
    picked === 'all' && mode === 'kdc' ? 'all'
    : typeof picked === 'number' && years.includes(picked) ? picked
    : years[0];
  const shown = year === 'all' ? items : items.filter((r) => yearOf(r) === year);
  const images = useShelfSpines(shown); // 공유 그림에도 같은 책등을 쓴다

  if (items.length === 0 && readOnly) {
    return <div className="empty"><p>볼 수 있는 책이 아직 없어요.</p></div>;
  }

  if (items.length === 0) {
    return (
      <div className="empty">
        <p>아직 꽂힌 책이 없어요.</p>
        <p className="muted">제목이나 ISBN으로 찾으면 표지와 함께 책장에 꽂아드려요.</p>
        <button className="primary" onClick={onAdd}>첫 책 등록하기</button>
      </div>
    );
  }

  return (
    <>
      {/* 정리 방식 탭과 연도 선택을 한 줄에 */}
      <div className="sections shelfseg" role="group" aria-label="책장 정리 방식">
        <button aria-pressed={mode === 'time'} onClick={() => setMode('time')}>읽은 순서</button>
        <button aria-pressed={mode === 'kdc'} onClick={() => setMode('kdc')}>분류별</button>
        <select
          className="yearsel"
          value={String(year)}
          onChange={(e) => setPicked(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          aria-label="연도 선택"
        >
          {mode === 'kdc' && <option value="all">전체 ({items.length}권)</option>}
          {years.map((y) => (
            <option key={y} value={y}>
              {yearLabel(y)} ({items.filter((r) => yearOf(r) === y).length}권)
            </option>
          ))}
        </select>
      </div>

      {!readOnly && (
        <div className="shelftool">
          <button type="button" className="ghost" onClick={() => setSharing(true)}>책장 공유</button>
        </div>
      )}
      {sharing && (
        <ShareShelf
          images={images}
          title={year === 'all' ? '지금까지 읽은 책장' : year ? `${year}년에 읽은 책장` : '읽은 책장'}
          groups={group(shown, mode).map((g) => ({ label: g.name && `${g.code === '—' ? '' : `${g.code} `}${g.name}`, books: g.books }))}
          onClose={() => setSharing(false)}
        />
      )}

      <div className="shelves">
        {group(shown, mode).map((g, gi) => {
          const pages = g.books.reduce((s, r) => s + (isDone(r) ? r.pages ?? 0 : 0), 0);
          return (
            <section key={g.key} className="year">
              <h2>
                <span className="yr">{g.code}</span>
                {g.name && <span className="gname">{g.name}</span>}
                <small>
                  {g.books.length}권{pages > 0 && `, ${pages.toLocaleString()}쪽`}
                </small>
              </h2>
              <ShelfUnit books={g.books} index={gi} onOpen={onOpen} />
            </section>
          );
        })}
      </div>
    </>
  );
}
