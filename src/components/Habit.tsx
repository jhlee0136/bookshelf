// 오늘의 목표 카드와, 목표를 채운 날이 쌓이면 열리는 서재 소품
import { useRef } from 'react';
import { useBack } from '../back';
import { addDays } from '../lib';
import { useSwipeDown } from '../swipe';
import { useEscape } from '../useEscape';
import { GOAL_MIN, GOAL_PAGES, REST_EVERY, type Habit } from '../habit';

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

// w: 책장에 놓았을 때의 너비(px)
export const TRINKETS = [
  { days: 1, name: '화분', w: 72, art: <><path d="M40 60C36 46 30 42 22 40M40 60C44 42 52 36 60 32M40 60V30" stroke="#5f7350" strokeWidth="2" fill="none" /><g fill="#71855c"><ellipse cx="22" cy="38" rx="9" ry="5" transform="rotate(20 22 38)" /><ellipse cx="60" cy="31" rx="9" ry="5" transform="rotate(-30 60 31)" /><ellipse cx="40" cy="26" rx="5" ry="9" /></g><g fill="#8a9c74"><ellipse cx="30" cy="48" rx="8" ry="4.5" transform="rotate(30 30 48)" /><ellipse cx="51" cy="44" rx="8" ry="4.5" transform="rotate(-35 51 44)" /></g><path d="M25 60h30l-3 24c0 2-2 3-4 3H32c-2 0-4-1-4-3z" fill="#ece7df" stroke="#cfc8bb" /></> },
  { days: 3, name: '찻잔', w: 58, art: <><path d="M20 62h34v12c0 8-7 13-17 13s-17-5-17-13z" fill="#ece7df" stroke="#bdb5a6" strokeWidth="1.5" /><path d="M54 66c11-2 11 14-2 13" fill="none" stroke="#bdb5a6" strokeWidth="3" /><path d="M30 54c-5-7 5-9 0-17M43 54c-5-7 5-9 0-17" fill="none" stroke="#b9b6ac" strokeWidth="2" strokeLinecap="round" /></> },
  { days: 5, name: '화병', w: 74, art: <><path d="M40 44C38 30 30 20 24 12M40 44c2-14 10-22 18-30M40 44V8" stroke="#9a8468" strokeWidth="1.5" fill="none" /><g fill="#d8cbb0"><circle cx="24" cy="12" r="3.5" /><circle cx="58" cy="14" r="3.5" /><circle cx="40" cy="8" r="3.5" /></g><path d="M33 42h14v8c14 4 19 14 18 22-1 9-10 15-25 15s-24-6-25-15c-1-8 4-18 18-22z" fill="#e6e1d8" stroke="#c6bfb1" /><path d="M24 62c3-5 7-7 11-8" stroke="#ffffff" strokeWidth="3" fill="none" strokeLinecap="round" /></> },
  { days: 7, name: '고양이', w: 88, art: <g stroke="#4a4440" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 66c0-14 12-22 30-22s31 8 31 22c0 11-10 17-31 17S10 77 10 66z" fill="#fffdf8" /><path d="M17 42c-3-9-3-18 0-22 5 1 10 4 13 8 4-1 9-1 13 0 3-4 8-7 13-8 3 4 3 13 0 22 1 14-8 21-19.500 21S16 56 17 42z" fill="#fffdf8" /><path d="M55.500 21c2.500 4 2.500 11 .5 17-5-1-11-5-13-10 3-4 8-6.500 12.500-7z" fill="#d99a63" stroke="none" /><path d="M29 43q3-3.500 6 0M44 43q3-3.500 6 0M37 50q2.500 2.500 5 0" fill="none" /><g fill="#f0b4ab" stroke="none"><ellipse cx="25.500" cy="50" rx="4" ry="2.500" /><ellipse cx="53.500" cy="50" rx="4" ry="2.500" /></g><path d="M70 68c3 10-9 15-24 13-6-1-6-7 0-7 10 1 17-1 17-7" fill="#d99a63" /></g> },
  { days: 10, name: '조명', w: 108, art: <><ellipse cx="40" cy="40" rx="34" ry="30" fill="#f3dfae" opacity=".32" /><path d="M14 34c0-17 12-26 26-26s26 9 26 26z" fill="#c7c6c1" stroke="#98968f" strokeWidth="1.5" /><path d="M22 26c3-9 9-13 15-14" stroke="#ffffff" strokeWidth="3" fill="none" strokeLinecap="round" /><path d="M16 34h48c-6 6-42 6-48 0z" fill="#f6e3a8" /><path d="M38 38h4v44h-4z" fill="#a9a7a1" /><ellipse cx="40" cy="83" rx="19" ry="4.5" fill="#b5b3ad" stroke="#98968f" /></> },
  { days: 14, name: '덩굴 화분', w: 104, art: <><path d="M30 38c-12 4-16 16-14 30s-4 14-4 18M50 38c14 2 18 12 16 24M44 40c4 12-2 20 2 32" stroke="#5f7350" strokeWidth="1.5" fill="none" /><g fill="#5f7350"><path d="M16 52c-8-2-10 6-4 9 5 1 7-4 4-9zM16 68c8-1 9 7 3 9-5 0-6-4-3-9zM12 80c-7 0-7 7-2 8 5 0 5-5 2-8zM66 50c8-3 11 5 5 8-5 2-8-3-5-8zM65 62c-7 1-7 8-2 9 5 0 5-5 2-9zM45 58c7 0 8 7 2 9-4 0-5-4-2-9z" /></g><g fill="#7a8c64"><ellipse cx="28" cy="26" rx="11" ry="7" transform="rotate(-20 28 26)" /><ellipse cx="50" cy="22" rx="12" ry="7" transform="rotate(25 50 22)" /><ellipse cx="39" cy="17" rx="7" ry="10" /><ellipse cx="58" cy="34" rx="9" ry="6" transform="rotate(15 58 34)" /><ellipse cx="22" cy="37" rx="9" ry="6" transform="rotate(10 22 37)" /></g><path d="M24 36h32c0 14-6 24-16 24S24 50 24 36z" fill="#ece7df" stroke="#cfc8bb" /><path d="M32 60h16l4 26H28z" fill="#b89a76" /></> },
  { days: 21, name: '액자', w: 106, art: <><rect x="10" y="14" width="60" height="72" rx="1.5" fill="#f4f1ea" stroke="#8b6f4e" strokeWidth="3" /><rect x="19" y="24" width="42" height="50" fill="#d3d2cc" /><path d="M19 54c6-20 12-24 18-20s4 14 8 22H19z" fill="#4e4d49" /><path d="M19 56h42v18H19z" fill="#9d9c96" /><path d="M38 64c3-6 10-6 13 0z" fill="#3c3b38" /><path d="M22 70h20M46 60h12" stroke="#e8e7e2" strokeWidth="1.5" /></> },
  { days: 30, name: '지구본', w: 96, art: <><circle cx="40" cy="40" r="25" fill="#c9c3b2" /><path d="M24 30c10-8 17 0 13 9s1 12-7 14c-7-4-11-14-6-23zM50 21c9 4 15 14 11 23-7 3-13-6-8-10s-5-6-3-13z" fill="#8d8a72" /><path d="M15 22a31 31 0 0 0 43 43" fill="none" stroke="#a98d60" strokeWidth="3" strokeLinecap="round" /><path d="M39 70v10" stroke="#a98d60" strokeWidth="5" /><ellipse cx="39" cy="83" rx="20" ry="4.5" fill="#b89a76" /></> },
  { days: 45, name: '모래시계', w: 64, art: <><path d="M24 26h32M24 84h32" stroke="#b89a76" strokeWidth="6" strokeLinecap="round" /><path d="M29 30c0 18 9 20 9 25s-9 7-9 25h22c0-18-9-20-9-25s9-7 9-25z" fill="#eceee9" stroke="#bdb5a6" strokeWidth="1.5" /><path d="M34 44h12l-6 9zM32 78c2-11 14-11 16 0z" fill="#c9ab78" /></> },
  { days: 60, name: 'LP 플레이어', w: 134, art: <><path d="M6 46l8-30h52l8 30z" fill="#e9efee" opacity=".45" stroke="#aeb4b2" /><rect x="4" y="56" width="72" height="28" rx="4" fill="#b89a76" /><path d="M4 66h72" stroke="#a48764" /><ellipse cx="34" cy="56" rx="26" ry="10" fill="#2f2e2c" /><ellipse cx="34" cy="56" rx="17" ry="6.5" fill="none" stroke="#56544f" /><ellipse cx="34" cy="56" rx="8" ry="3" fill="#c9795a" /><circle cx="34" cy="56" r="1.2" fill="#f4f1ea" /><path d="M68 50L60 52 46 60" fill="none" stroke="#8f8e8a" strokeWidth="2.5" strokeLinecap="round" /><circle cx="68" cy="50" r="4" fill="#c7c6c1" /><circle cx="14" cy="76" r="3" fill="#ece7df" /><circle cx="24" cy="76" r="3" fill="#ece7df" /><path d="M10 84v3M70 84v3" stroke="#6d5a43" strokeWidth="4" /></> },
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
      <ol className="habitweek" aria-label="최근 7일">
        {week.map((d) => {
          const state = habit.done.has(d) ? 'done' : habit.rested.has(d) ? 'rest' : '';
          return (
            <li key={d} className={`${state} ${d === habit.today ? 'now' : ''}`}>
              <span>{DOW[new Date(`${d}T00:00`).getDay()]}</span>
              {state && <span className="sr-only">{state === 'done' ? '읽음' : '쉬어간 날'}</span>}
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

export const trinketWidth = (day: number) => TRINKETS.find((t) => t.days === day)?.w ?? 44;

export function TrinketArt({ day }: { day: number }) {
  return <svg viewBox="0 0 80 88" aria-hidden="true">{TRINKETS.find((t) => t.days === day)?.art}</svg>;
}

/** 소품 서랍: 아래에서 올라온다. 고르면 놓는다 */
export function TrinketDrawer({ total, placed, here, onPick, onClose }: {
  total: number;
  placed: Record<string, unknown>;
  here: boolean; // 책장의 자리를 먼저 고르고 열었는지
  onPick: (day: number) => void;
  onClose: () => void;
}) {
  useBack(true, onClose);
  useEscape(onClose);
  const sheet = useSwipeDown(onClose);
  // 길게 눌러 연 손가락을 뗄 때 생기는 누름은 무시한다. 서랍에서 새로 누른 것만 받는다
  const pressed = useRef<EventTarget | null>(null);
  const fresh = (e: React.MouseEvent) => e.detail === 0 || pressed.current !== null; // detail 0: 키보드
  return (
    <div className="overlay" onPointerDownCapture={(e) => (pressed.current = e.target)} onClick={(e) => pressed.current === e.currentTarget && e.target === e.currentTarget && onClose()}>
      <div ref={sheet} role="dialog" aria-modal="true" aria-labelledby="trk-h" className="dialog trinkets swipeable">
        <h2 id="trk-h">내 소품</h2>
        <p className="muted small">
          목표를 채운 날이 {total}일이에요. {total === 0 ? '하루 목표를 채우면 첫 소품이 열려요.' : here ? '고르면 방금 누른 자리에 놓여요.' : '고른 뒤 놓을 자리의 책을 눌러 주세요. 책장을 길게 눌러도 이 서랍이 열려요.'}
        </p>
        <ul>
          {TRINKETS.map((t) => {
            const open = total >= t.days;
            return (
              <li key={t.days} className={open ? '' : 'locked'}>
                {open ? (
                  <button type="button" data-pick={t.days} className={placed[t.days] ? 'placed' : ''} onClick={(e) => fresh(e) && onPick(t.days)}>
                    <TrinketArt day={t.days} />
                    <span>{t.name}</span>
                    {placed[t.days] ? <span className="sr-only">, 책장에 놓음</span> : null}
                  </button>
                ) : (
                  <>
                    <TrinketArt day={t.days} />
                    <span>{t.days}일</span>
                    <span className="sr-only">에 열려요</span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        <div className="actions"><button type="button" className="link" onClick={(e) => fresh(e) && onClose()}>닫기</button></div>
      </div>
    </div>
  );
}
