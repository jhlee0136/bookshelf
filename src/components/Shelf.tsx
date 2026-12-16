import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Reading } from '../types';
import { KDC_CLASSES, isDone, spineStyle, yearLabel, yearOf } from '../lib';
import Decor from './Decor';
import { TrinketArt, trinketWidth } from './Habit';
import type { Places } from '../trinkets';

interface Props {
  items: Reading[];
  onOpen: (id: string) => void;
  onAdd: () => void;
  readOnly?: boolean;
  places?: Places; // 책장에 놓은 소품
  held?: number | null; // 지금 옮기는 소품
  tool?: ReactNode; // 책장 위에 두는 버튼
}

type Mode = 'time' | 'kdc';
/** 책 하나의 앞뒤에 놓인 소품 */
type Beside = Map<string, { before: number[]; after: number[] }>;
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
function splitRows(books: Reading[], unit: HTMLElement, beside: Beside): Reading[][] {
  const wide = (r: Reading) => {
    const t = beside.get(r.id);
    return spineStyle(r).width + (t ? [...t.before, ...t.after].reduce((a, day) => a + trinketWidth(day) + 2, 0) : 0);
  };
  const css = getComputedStyle(unit);
  const num = (name: string) => parseFloat(css.getPropertyValue(name)) || 0;
  const gap = 2; // .row 의 책 사이 간격
  const room = (last: boolean) => unit.clientWidth - num('--pad-l') - num(last ? '--pad-r-last' : '--pad-r');
  const rows: Reading[][] = [[]];
  let used = 0;
  for (const r of books) {
    const w = wide(r);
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
  const width = (list: Reading[]) => list.reduce((s, r) => s + wide(r), 0) + gap * Math.max(0, list.length - 1);
  while (rows[rows.length - 1].length > 1 && width(rows[rows.length - 1]) > room(true)) {
    const last = rows[rows.length - 1];
    rows.push([last.pop()!]);
  }
  return rows;
}

function ShelfUnit({ books, index, onOpen, beside, held }: { books: Reading[]; index: number; onOpen: (id: string) => void; beside: Beside; held?: number | null }) {
  const decorated = books.some((r) => beside.has(r.id)); // 직접 놓은 소품이 있으면 기본 소품은 치운다
  const ref = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<Reading[][]>([books]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const next = splitRows(books, el, beside);
      setRows((old) => (old.length === next.length && old.every((row, i) => row.length === next[i].length && row.every((r, j) => r === next[i][j])) ? old : next));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [books, beside, decorated]);
  const trinket = (day: number) => (
    <button key={day} type="button" className={`onshelf ${held === day ? 'held' : ''}`} data-trinket={day} style={{ width: trinketWidth(day) }} aria-label="책장에 놓은 소품 옮기기">
      <TrinketArt day={day} />
    </button>
  );
  return (
    <div className={`unit ${decorated ? 'decorated' : ''}`} ref={ref}>
      {!decorated && <Decor n={index} />}
      {rows.map((row, i) => (
        <div key={i} className={`shelfrow ${i === rows.length - 1 ? 'last' : ''}`}>
          <div className={`row ${i === rows.length - 1 ? 'last' : ''}`}>
            {row.map((r) => {
              const s = spineStyle(r);
              return (
                <span key={r.id} className="slot" data-book={r.id}>
                  {beside.get(r.id)?.before.map(trinket)}
                  <button
                    className={`spine ${isDone(r) ? '' : 'reading'}`}
                    data-v={s.variant}
                    style={{ backgroundColor: s.color, color: s.ink, width: s.width, height: s.height }}
                    onClick={() => onOpen(r.id)}
                    title={`${r.title} — ${r.author}`}
                  >
                    <span className="t">{r.title}</span>
                    <span className="a">{r.author.split(',')[0]}</span>
                    {r.kdc && <span className="sticker">{r.kdc}</span>}
                    {!isDone(r) && <i className="ribbon" />}
                  </button>
                  {beside.get(r.id)?.after.map(trinket)}
                </span>
              );
            })}
          </div>
          <div className="board" />
        </div>
      ))}
    </div>
  );
}

export default function Shelf({ items, onOpen, onAdd, readOnly, places, held, tool }: Props) {
  const [mode, setModeState] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) === 'kdc' ? 'kdc' : 'time'));
  const setMode = (m: Mode) => {
    setModeState(m);
    localStorage.setItem(MODE_KEY, m);
  };
  // 한 번에 한 해의 책장만 보여 준다. '전체'는 분류별에서만 고를 수 있다
  const [picked, setPicked] = useState<number | 'all' | null>(null);
  const years = [...new Set(items.map(yearOf))].sort((a, b) => b - a);
  const year =
    picked === 'all' && mode === 'kdc' ? 'all'
    : typeof picked === 'number' && years.includes(picked) ? picked
    : years[0];
  const shown = year === 'all' ? items : items.filter((r) => yearOf(r) === year);
  // 소품의 자리는 '어느 책 옆'이라 읽은 순서와 분류별 어디서든 그 책을 따라간다. 자리가 바뀔 때만 새로 만든다
  const spots = places ? JSON.stringify(places) : '';
  const beside = useMemo<Beside>(() => {
    const map: Beside = new Map();
    for (const [day, p] of Object.entries(spots ? (JSON.parse(spots) as Places) : {})) {
      const t = map.get(p.anchor) ?? { before: [], after: [] };
      (p.before ? t.before : t.after).push(Number(day));
      map.set(p.anchor, t);
    }
    return map;
  }, [spots]);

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

      {tool}

      <div className={`shelves ${places ? 'decoable' : ''}`}>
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
              <ShelfUnit books={g.books} index={gi} onOpen={onOpen} beside={beside} held={held} />
            </section>
          );
        })}
      </div>
    </>
  );
}
