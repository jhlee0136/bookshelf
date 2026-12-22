import { useMemo, useState } from 'react';
import type { Reading } from '../types';
import { addDays, diffDays, spineStyle, toStr, todayStr } from '../lib';
import { useCoverTints } from '../tint';
import { fmtMin, fmtShort, type Session } from '../timer';

interface Props {
  items: Reading[];
  sessions: Session[]; // 타이머로 읽은 시간
  onOpen: (id: string) => void;
  onRegister: (start: string, end?: string) => void;
}

interface Bar {
  r: Reading;
  from: number; // 0~6
  to: number;
  lane: number;
  contFrom: boolean; // 이전 주에서 이어짐
  contTo: boolean; // 다음 주로 이어짐
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

export default function Calendar({ items, sessions, onOpen, onRegister }: Props) {
  useCoverTints(items.map((r) => r.cover));
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1, 12);
  });
  const [pick, setPick] = useState<{ a?: string; b?: string }>({});
  const today = todayStr();

  // 날짜별 읽은 분
  const minutes = useMemo(() => {
    const m = new Map<string, number>();
    sessions.forEach((s) => m.set(s.date, (m.get(s.date) ?? 0) + s.min));
    return m;
  }, [sessions]);
  const monthKey = toStr(cursor).slice(0, 7);
  const monthTotal = [...minutes].filter(([d]) => d.startsWith(monthKey)).reduce((a, [, n]) => a + n, 0);

  const weeks = useMemo(() => {
    const first = toStr(cursor);
    const startOffset = cursor.getDay();
    const gridStart = addDays(first, -startOffset);
    const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const rows = Math.ceil((startOffset + daysInMonth) / 7);

    return Array.from({ length: rows }, (_, w) => {
      const ws = addDays(gridStart, w * 7);
      const we = addDays(ws, 6);
      const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));

      const bars: Bar[] = [];
      const laneEnd: number[] = [];
      const inWeek = items
        .filter((r) => r.startDate || r.endDate) // 날짜를 모르는 책은 달력에 그리지 않는다
        .map((r) => {
          const s = r.startDate || r.endDate!; // 다 읽은 날만 알면 그날 하루
          return { r, s, e: r.endDate ?? (today < s ? s : today) };
        })
        .filter((x) => x.s <= we && x.e >= ws)
        .sort((a, b) => a.s.localeCompare(b.s));

      for (const { r, s, e } of inWeek) {
        const from = Math.max(0, diffDays(ws, s));
        const to = Math.min(6, diffDays(ws, e));
        let lane = laneEnd.findIndex((end) => end < from);
        if (lane === -1) lane = laneEnd.length;
        laneEnd[lane] = to;
        bars.push({ r, from, to, lane, contFrom: s < ws, contTo: e > we });
      }
      return { days, bars, lanes: Math.max(1, laneEnd.length) };
    });
  }, [cursor, items, today]);

  const move = (n: number) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1, 12));

  const clickDay = (d: string) => {
    if (!pick.a || pick.b) setPick({ a: d });
    else setPick(d < pick.a ? { a: d, b: pick.a } : { a: pick.a, b: d });
  };
  const inPick = (d: string) => pick.a && (pick.b ? d >= pick.a && d <= pick.b : d === pick.a);

  return (
    <div className="calendar">
      <div className="calhead">
        <button className="ghost" onClick={() => move(-1)} aria-label="이전 달">‹</button>
        <h2>{cursor.getFullYear()}년 {cursor.getMonth() + 1}월</h2>
        <button className="ghost" onClick={() => move(1)} aria-label="다음 달">›</button>
      </div>

      <div className="dow">{DOW.map((d) => <span key={d}>{d}</span>)}</div>

      {weeks.map((w, wi) => (
        <div className="week" key={wi} style={{ ['--lanes' as string]: w.lanes }}>
          <div className="cells">
            {w.days.map((d) => (
              <button
                key={d}
                className={`cell ${d.slice(0, 7) !== toStr(cursor).slice(0, 7) ? 'other' : ''} ${d === today ? 'today' : ''} ${inPick(d) ? 'picked' : ''}`}
                onClick={() => clickDay(d)}
                aria-label={`${Number(d.slice(0, 4))}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일${minutes.get(d) ? `, 타이머로 ${fmtMin(minutes.get(d)!)} 읽음` : ''}`}
                aria-current={d === today ? 'date' : undefined}
                aria-pressed={!!inPick(d)}
              >
                {Number(d.slice(8))}
                {minutes.get(d) ? <small className="cellmin">{fmtShort(minutes.get(d)!)}</small> : null}
              </button>
            ))}
          </div>
          <div className="bars">
            {w.bars.map((b) => (
              <button
                key={b.r.id + b.from}
                className={`bar ${b.contFrom ? 'cf' : ''} ${b.contTo ? 'ct' : ''} ${b.r.endDate ? '' : 'ongoing'}`}
                style={{
                  left: `calc(${(b.from / 7) * 100}% + 2px)`,
                  width: `calc(${((b.to - b.from + 1) / 7) * 100}% - 4px)`,
                  top: b.lane * 34,
                  background: spineStyle(b.r).color,
                  color: spineStyle(b.r).ink,
                }}
                onClick={() => onOpen(b.r.id)}
                title={b.r.title}
              >
                {(!b.contFrom || b.from === 0) && (
                  <>
                    {b.r.cover && (
                      <img
                        src={b.r.cover}
                        alt=""
                        loading="lazy"
                        onError={(e) => (e.currentTarget.style.display = 'none')}
                      />
                    )}
                    <span>{b.r.title}</span>
                  </>
                )}
              </button>
            ))}
          </div>
        </div>
      ))}

      {monthTotal > 0 && <p className="monthtime">이번 달 타이머로 {fmtMin(monthTotal)} 읽었어요.</p>}
      <div className="pickbar">
        {pick.a ? (
          <>
            <span>
              {pick.a}{pick.b && pick.b !== pick.a ? ` ~ ${pick.b}` : ''}
              {!pick.b && ' (끝나는 날을 눌러주세요)'}
            </span>
            <button className="primary" onClick={() => { onRegister(pick.a!, pick.b); setPick({}); }}>
              이 기간으로 책 등록
            </button>
            <button className="link" onClick={() => setPick({})}>취소</button>
          </>
        ) : (
          <span className="muted">시작일과 종료일을 차례로 누르면 그 기간으로 책을 등록할 수 있어요.</span>
        )}
      </div>
    </div>
  );
}
