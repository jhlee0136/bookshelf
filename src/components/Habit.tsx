// 오늘의 목표 카드와, 목표를 채운 날이 쌓이면 열리는 서재 소품
import { addDays } from '../lib';
import { GOAL_MIN, GOAL_PAGES, REST_EVERY, type Habit } from '../habit';

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

export const TRINKETS = [
  { days: 1, name: '새싹', art: <><path d="M28 62h24l-4 22H32z" fill="#c68c6d" /><path d="M40 62V44" stroke="#6a8072" strokeWidth="3" /><path d="M40 50C28 50 22 42 22 34c12 0 18 6 18 16zM40 46c0-10 6-18 20-18 0 12-8 18-20 18z" fill="#7d9183" /></> },
  { days: 3, name: '찻잔', art: <><path d="M20 52h34v14c0 10-8 16-17 16s-17-6-17-16z" fill="#efe9dd" stroke="#b9ae98" strokeWidth="1.5" /><path d="M54 57c12-2 12 15-2 15" fill="none" stroke="#b9ae98" strokeWidth="3" /><path d="M30 44c-5-7 5-9 0-17M43 44c-5-7 5-9 0-17" fill="none" stroke="#a9bccb" strokeWidth="2" strokeLinecap="round" /></> },
  { days: 7, name: '고양이', art: <><ellipse cx="38" cy="68" rx="19" ry="16" fill="#d99a63" /><circle cx="38" cy="42" r="15" fill="#d99a63" /><path d="M25 36l2-17 12 11zM51 36l-2-17-12 11z" fill="#c4824c" /><path d="M56 76c14 2 18-12 10-20" fill="none" stroke="#c4824c" strokeWidth="6" strokeLinecap="round" /><path d="M31 41h4M41 41h4M36 49q2 2 4 0" stroke="#3b2a1c" strokeWidth="2" fill="none" strokeLinecap="round" /></> },
  { days: 14, name: '지구본', art: <><circle cx="40" cy="42" r="24" fill="#8fb0c4" /><path d="M24 34c10-6 16 2 12 8s2 12-6 14c-6-4-10-14-6-22zM50 24c8 4 14 14 10 22-6 2-12-6-8-10s-4-6-2-12z" fill="#7d9183" /><path d="M16 24a30 30 0 0 0 42 42" fill="none" stroke="#a99572" strokeWidth="3" /><path d="M38 70v10M24 82h30" stroke="#8b7a62" strokeWidth="5" strokeLinecap="round" /></> },
  { days: 30, name: '모래시계', art: <><path d="M26 22h28M26 82h28" stroke="#8b7a62" strokeWidth="6" strokeLinecap="round" /><path d="M30 26c0 18 8 20 8 26s-8 8-8 26h20c0-18-8-20-8-26s8-8 8-26z" fill="#eef1ee" stroke="#b9ae98" strokeWidth="1.5" /><path d="M35 40h10l-5 8zM33 77c2-10 12-10 14 0z" fill="#d8b56a" /></> },
  { days: 60, name: '액자', art: <><rect x="14" y="30" width="52" height="50" rx="3" fill="#8b6f4e" /><rect x="20" y="36" width="40" height="38" fill="#cfe0e6" /><circle cx="49" cy="47" r="6" fill="#e8c874" /><path d="M20 74l15-22 10 14 6-8 9 16z" fill="#6a8072" /></> },
  { days: 100, name: '부엉이', art: <><ellipse cx="40" cy="56" rx="22" ry="27" fill="#8b6f5a" /><path d="M20 38l2-18 14 10zM60 38l-2-18-14 10z" fill="#8b6f5a" /><ellipse cx="40" cy="68" rx="13" ry="14" fill="#e0cfb4" /><circle cx="31" cy="46" r="9" fill="#f6eee0" /><circle cx="49" cy="46" r="9" fill="#f6eee0" /><circle cx="31" cy="46" r="3.5" fill="#2b2119" /><circle cx="49" cy="46" r="3.5" fill="#2b2119" /><path d="M37 53h6l-3 6z" fill="#d8a24a" /></> },
];

/** 오늘 화면: 오늘의 목표와 최근 7일 */
export function HabitCard({ habit, running, onTimer }: { habit: Habit; running: boolean; onTimer: () => void }) {
  const met = habit.done.has(habit.today);
  const got = met ? TRINKETS.find((t) => t.days === habit.total) : undefined; // 오늘 새로 열린 소품
  const next = TRINKETS.find((t) => t.days > habit.total);
  const week = [6, 5, 4, 3, 2, 1, 0].map((n) => addDays(habit.today, -n));

  return (
    <section className="habitcard" aria-labelledby="habit-h">
      <div className="habithead">
        <h3 id="habit-h">{met ? '오늘 목표를 채웠어요' : '오늘의 목표'}</h3>
        <p className="habitstreak"><strong>{habit.streak}</strong>일 연속</p>
      </div>
      <p className="muted small">
        {GOAL_MIN}분 읽거나 {GOAL_PAGES}쪽 읽으면 돼요. 오늘은 {habit.minutes}분, {habit.pages}쪽이에요.
      </p>
      <ol className="week" aria-label="최근 7일">
        {week.map((d) => {
          const state = habit.done.has(d) ? 'done' : habit.rested.has(d) ? 'rest' : '';
          return (
            <li key={d} className={`${state} ${d === habit.today ? 'now' : ''}`}>
              <span>{DOW[new Date(`${d}T00:00`).getDay()]}</span>
              <b>{state === 'done' ? '읽음' : state === 'rest' ? '쉼' : ''}</b>
            </li>
          );
        })}
      </ol>
      <p className="muted small">
        {habit.rest > 0 ? `쉬어가는 날 ${habit.rest}번 남았어요. 하루 빠져도 연속이 이어져요.` : `${REST_EVERY}일 이어 읽으면 쉬어가는 날이 생겨요.`}
        {got ? ` 서재에 새 소품이 생겼어요: ${got.name}.` : next ? ` 다음 소품까지 ${next.days - habit.total}일 남았어요.` : ''}
      </p>
      <button type="button" className={met ? 'ghost' : 'primary'} onClick={onTimer}>{running ? '타이머 보기' : '타이머로 읽기'}</button>
    </section>
  );
}

/** 내 서재: 지금까지 모은 소품 */
export function Trinkets({ total }: { total: number }) {
  return (
    <section className="trinkets" aria-labelledby="trk-h">
      <h3 id="trk-h">내 소품</h3>
      <p className="muted small">목표를 채운 날이 {total}일이에요. 연속이 끊겨도 소품은 남아요.</p>
      <ul>
        {TRINKETS.map((t) => {
          const open = total >= t.days;
          return (
            <li key={t.days} className={open ? '' : 'locked'}>
              <svg viewBox="0 0 80 88" aria-hidden="true">{t.art}</svg>
              <span>{open ? t.name : `${t.days}일`}</span>
              {!open && <span className="sr-only">에 열려요</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
