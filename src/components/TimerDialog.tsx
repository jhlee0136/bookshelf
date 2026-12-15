import { useEffect, useState } from 'react';
import { useBack } from '../back';
import { useEscape } from '../useEscape';
import { useSwipeDown } from '../swipe';
import { addDays, isDone, todayStr } from '../lib';
import type { Reading } from '../types';
import { PHASE_LABEL, PRESETS, ROUNDS, fmtClock, fmtMin, minutesOn, minutesSince, streakOf, type Timer } from '../timer';

interface Props {
  timer: Timer;
  items: Reading[];
  onPage: (id: string, page: number) => void; // 읽은 쪽 기록
  onClose: () => void;
}

const R = 52;
const C = 2 * Math.PI * R;

/** 지금 진행 중인 타이머의 남은 시간. 눌러서 타이머를 다시 연다 */
export function TimerChip({ timer, onOpen }: { timer: Timer; onOpen: () => void }) {
  if (!timer.st.running) return null;
  return (
    <button type="button" className="timerchip" onClick={onOpen} aria-label={`${PHASE_LABEL[timer.st.phase]} ${fmtClock(timer.remaining)} 남음. 타이머 열기`}>
      <span>{PHASE_LABEL[timer.st.phase]}</span>
      <strong>{fmtClock(timer.remaining)}</strong>
    </button>
  );
}

/** 오늘 화면의 타이머 카드 */
export function TimerCard({ timer, onOpen }: { timer: Timer; onOpen: () => void }) {
  const today = minutesOn(timer.log, todayStr());
  const streak = streakOf(timer.log);
  return (
    <section className="timercard" aria-label="독서 타이머">
      <div>
        <h3>독서 타이머</h3>
        <p className="muted small">
          {today > 0 ? `오늘 ${fmtMin(today)} 읽었어요.` : '25분 집중하고 5분 쉬는 방식으로 읽어 보세요.'}
          {streak > 1 ? ` ${streak}일째 이어 읽는 중이에요.` : ''}
        </p>
      </div>
      <button type="button" className="ghost" onClick={onOpen}>{timer.st.running ? '타이머 보기' : '타이머 열기'}</button>
    </section>
  );
}

export default function TimerDialog({ timer, items, onPage, onClose }: Props) {
  useBack(true, onClose);
  useEscape(onClose);
  const sheet = useSwipeDown(onClose); // 휴대폰에서는 아래로 끌어내려 닫는다
  const { st, remaining, total, finished } = timer;
  const reading = items.filter((r) => !isDone(r));
  const book = reading.find((r) => r.id === st.readingId);
  const idle = !st.running;
  const fresh = idle && remaining === total; // 아직 시작 전이거나 막 끝난 상태
  const focus = st.phase === 'focus';
  const [page, setPage] = useState('');

  // 읽는 책이 하나뿐이면 따로 고르지 않아도 그 책으로
  useEffect(() => {
    if (!st.readingId && reading.length === 1) timer.setBook(reading[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reading.length]);

  useEffect(() => {
    setPage(book?.currentPage ? String(book.currentPage) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, st.readingId]);

  const today = minutesOn(timer.log, todayStr());
  const week = minutesSince(timer.log, addDays(todayStr(), -6));
  const streak = streakOf(timer.log);
  const done = Math.min(st.round, ROUNDS);
  const shown = Math.max(0, Math.min(1, remaining / total));
  const fin = finished && finished.kind === 'focus' ? finished : null;
  const finBook = fin ? items.find((r) => r.id === fin.readingId) : undefined;

  const savePage = () => {
    const n = Math.floor(Number(page));
    if (finBook && n >= 1) onPage(finBook.id, Math.min(n, finBook.pages || 100000));
    timer.clearFinished();
  };

  return (
    <div className="overlay timerov" onClick={onClose}>
      <div ref={sheet} role="dialog" aria-modal="true" aria-label="독서 타이머" className="dialog timerbox swipeable" onClick={(e) => e.stopPropagation()}>
        <h2>독서 타이머</h2>

        <label className="timerbook">
          읽는 책
          <select value={st.readingId ?? ''} onChange={(e) => timer.setBook(e.target.value || undefined)} disabled={st.running && focus}>
            <option value="">{reading.length ? '책을 고르지 않음' : '읽는 중인 책이 없어요'}</option>
            {reading.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </select>
        </label>

        <div className="vispick timerpick" role="group" aria-label="집중하는 시간">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" aria-pressed={st.preset === p.id} disabled={!fresh || !focus} onClick={() => timer.setPreset(p.id)}>
              {p.focus}분 집중
            </button>
          ))}
        </div>

        <div className={`ring ${focus ? 'focus' : 'rest'}`} role="timer" aria-label={`${PHASE_LABEL[st.phase]} ${fmtClock(remaining)} 남음`}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle className="ringtrack" cx="60" cy="60" r={R} />
            <circle className="ringbar" cx="60" cy="60" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - shown)} />
          </svg>
          <div className="ringtext">
            <span className="ringphase">{PHASE_LABEL[st.phase]}</span>
            <strong className="ringtime">{fmtClock(remaining)}</strong>
            <span className="ringround">{st.phase === 'long' ? '4번 집중했어요' : `집중 ${Math.min(done + (focus ? 1 : 0), ROUNDS)} / ${ROUNDS}`}</span>
          </div>
        </div>

        {fin && (
          <div className="timerdone" role="status">
            <p><strong>{fmtMin(fin.min)}</strong> 집중했어요. 잠깐 쉬어 가요.</p>
            {finBook && (
              <form className="inline" onSubmit={(e) => { e.preventDefault(); savePage(); }}>
                <input type="number" inputMode="numeric" min={1} max={finBook.pages ?? undefined} value={page} onChange={(e) => setPage(e.target.value)} placeholder="읽은 쪽" aria-label={`${finBook.title}, 어디까지 읽었나요`} />
                <button type="submit" className="ghost">쪽 기록</button>
              </form>
            )}
          </div>
        )}
        {finished?.kind === 'rest' && <p className="timerdone" role="status">쉬는 시간이 끝났어요. 다시 읽어 볼까요?</p>}

        <div className="actions">
          {focus ? (
            <button type="button" className="ghost" disabled={fresh} onClick={timer.stop}>끝내기</button>
          ) : (
            <button type="button" className="ghost" onClick={timer.skipRest}>휴식 건너뛰기</button>
          )}
          {idle ? (
            <button type="button" className="primary" onClick={timer.start}>{fresh ? (focus ? '집중 시작' : '휴식 시작') : '이어서'}</button>
          ) : (
            <button type="button" className="primary" onClick={timer.pause}>일시정지</button>
          )}
        </div>

        <dl className="timerstats">
          <div><dt>오늘</dt><dd>{fmtMin(today)}</dd></div>
          <div><dt>7일</dt><dd>{fmtMin(week)}</dd></div>
          <div><dt>연속</dt><dd>{streak}일</dd></div>
        </dl>
        <p className="muted small">타이머를 닫아도 계속 돌아가요. {timer.cloud ? '읽은 시간은 내 계정에 저장돼요.' : '기록은 이 기기에만 저장돼요.'}</p>
        <div className="actions"><button type="button" className="link" onClick={onClose}>닫기</button></div>
      </div>
    </div>
  );
}
