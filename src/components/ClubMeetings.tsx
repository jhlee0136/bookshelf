import { useState } from 'react';
import { todayStr } from '../lib';
import { confirmMeeting, createMeeting, deleteMeeting, nextMeeting, sameDay, setVote, when, type Meeting, type useMeetings } from '../meetings';
import { askConfirm } from '../confirm';

interface Props {
  clubId: string;
  myId: string;
  isHost: boolean;
  meetings: ReturnType<typeof useMeetings>;
}

/** 확정된 모임일을 표시하는 한 달 달력 */
function MonthView({ items }: { items: Meeting[] }) {
  const confirmed = items.filter((m) => m.confirmed);
  const start = nextMeeting(items)?.confirmed?.at ?? new Date();
  const [month, setMonth] = useState(() => new Date(start.getFullYear(), start.getMonth(), 1));
  const [picked, setPicked] = useState<Date | null>(null);
  const y = month.getFullYear();
  const m = month.getMonth();
  const blanks = month.getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const on = (d: Date) => confirmed.filter((x) => sameDay(x.confirmed!.at, d));
  const move = (n: number) => {
    setMonth(new Date(y, m + n, 1));
    setPicked(null);
  };

  return (
    <section className="mcal" aria-label="모임 달력">
      <header>
        <button onClick={() => move(-1)} aria-label="이전 달">‹</button>
        <strong>{y}년 {m + 1}월</strong>
        <button onClick={() => move(1)} aria-label="다음 달">›</button>
      </header>
      <div className="mgrid">
        {[...'일월화수목금토'].map((w) => <span key={w} className="mweek">{w}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = new Date(y, m, i + 1);
          const has = on(d).length > 0;
          const cls = `${has ? 'meet' : ''} ${sameDay(d, new Date()) ? 'today' : ''}`;
          return has ? (
            <button key={i} className={cls} aria-label={`${m + 1}월 ${i + 1}일 모임`} onClick={() => setPicked(d)}>{i + 1}</button>
          ) : (
            <span key={i} className={cls}>{i + 1}</span>
          );
        })}
      </div>
      {picked && on(picked).map((x) => (
        <p key={x.id} className="mday">
          <strong>{when(x.confirmed!.at)}</strong> {[x.title, x.place].filter(Boolean).join(', ')}
        </p>
      ))}
    </section>
  );
}

function NewMeeting({ onCreate, onCancel }: { onCreate: (v: { title: string; place: string; times: Date[] }) => Promise<boolean>; onCancel: () => void }) {
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [rows, setRows] = useState([{ date: '', time: '19:00' }, { date: '', time: '19:00' }]);
  const [busy, setBusy] = useState(false);
  const times = rows.filter((r) => r.date && r.time).map((r) => new Date(`${r.date}T${r.time}`));
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((p) => p.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <form
      className="newmeet"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!times.length || busy) return;
        setBusy(true);
        const unique = [...new Map(times.map((t) => [t.getTime(), t])).values()];
        if (await onCreate({ title: title.trim(), place: place.trim(), times: unique })) onCancel();
        else setBusy(false);
      }}
    >
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="약속 이름 (선택) 예: 1장 이야기 모임" aria-label="약속 이름" />
      <input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={100} placeholder="장소 (선택)" aria-label="장소" />
      <p className="muted small">가능한 날짜와 시간을 넣어 주세요. 참여자가 투표해요.</p>
      {rows.map((r, i) => (
        <div key={i} className="mrow">
          <input type="date" value={r.date} min={todayStr()} onChange={(e) => set(i, { date: e.target.value })} aria-label={`후보 ${i + 1} 날짜`} />
          <input type="time" value={r.time} onChange={(e) => set(i, { time: e.target.value })} aria-label={`후보 ${i + 1} 시간`} />
          {rows.length > 1 && (
            <button type="button" onClick={() => setRows((p) => p.filter((_, j) => j !== i))} aria-label={`후보 ${i + 1} 빼기`}>×</button>
          )}
        </div>
      ))}
      {rows.length < 6 && (
        <button type="button" className="link" onClick={() => setRows((p) => [...p, { date: '', time: '19:00' }])}>+ 날짜 더하기</button>
      )}
      <div className="actions">
        <button type="button" className="link" onClick={onCancel}>취소</button>
        <button type="submit" className="primary" disabled={!times.length || busy}>투표 만들기</button>
      </div>
    </form>
  );
}

/** 약속 페이지: 달력 + 날짜 투표 */
export default function ClubMeetings({ clubId, myId, isHost, meetings }: Props) {
  const [creating, setCreating] = useState(false);
  const { items, error, run } = meetings;

  if (items === null) return <p className="muted">불러오는 중…</p>;

  const card = (m: Meeting) => {
    const manage = m.creatorId === myId || isHost;
    const top = Math.max(0, ...m.options.map((o) => o.voters.length));
    const shown = m.confirmed ? [m.confirmed] : m.options;
    return (
      <article key={m.id} className="meetcard">
        <header>
          <strong>{m.title || '독서 모임'}</strong>
          <span className={`pkind ${m.confirmed ? '' : 'question'}`}>{m.confirmed ? '확정' : '투표 중'}</span>
        </header>
        <p className="muted small">
          {m.place && `${m.place}, `}{m.creatorId === myId ? '내가' : `${m.creatorName}님이`} 만든 약속
        </p>
        <ul>
          {shown.map((o) => {
            const mine = o.voters.includes(myId);
            return (
              <li key={o.id}>
                <button
                  className="vote"
                  aria-pressed={mine}
                  onClick={() => run(() => setVote(myId, o.id, !mine), '투표를 저장하지 못했어요.')}
                >
                  <span>{when(o.at)}</span>
                  <span>
                    {o.voters.length}명{!m.confirmed && top > 0 && o.voters.length === top && <b> 최다</b>}
                    {mine ? (m.confirmed ? ', 참석' : ', 내 선택') : ''}
                  </span>
                </button>
                {manage && !m.confirmed && (
                  <button
                    className={o.voters.length === top && top > 0 ? 'primary sm' : 'ghost sm'}
                    onClick={async () => (await askConfirm(`${when(o.at)}로 모임일을 확정할까요?`, { ok: '확정' })) && run(() => confirmMeeting(m.id, o.id), '확정하지 못했어요.')}
                  >
                    확정
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="muted small">
          {m.confirmed ? '날짜를 누르면 참석 여부를 바꿀 수 있어요.' : '되는 날짜를 모두 눌러 주세요.'}
        </p>
        {manage && (
          <div className="meetacts">
            {m.confirmed && <button className="link" onClick={() => run(() => confirmMeeting(m.id, null), '바꾸지 못했어요.')}>다시 투표하기</button>}
            <button className="link" onClick={async () => (await askConfirm('이 약속을 삭제할까요?', { ok: '삭제', danger: true })) && run(() => deleteMeeting(m.id), '삭제하지 못했어요.')}>삭제</button>
          </div>
        )}
      </article>
    );
  };

  // 투표 중 → 다가오는 모임 → 지난 모임
  const now = Date.now();
  const rank = (m: Meeting) => (!m.confirmed ? 0 : m.confirmed.at.getTime() >= now ? 1 : 2);
  const sorted = [...items].sort((a, z) => rank(a) - rank(z));

  return (
    <div className="meetings">
      {error && <p className="warn" role="alert">{error}</p>}
      <MonthView items={items} />
      {creating ? (
        <NewMeeting
          onCancel={() => setCreating(false)}
          onCreate={(v) => run(() => createMeeting(myId, clubId, v), '약속을 만들지 못했어요.')}
        />
      ) : (
        <button className="primary newclub" onClick={() => setCreating(true)}>+ 약속 만들기</button>
      )}
      {sorted.length === 0 && !creating && <p className="muted small center">아직 약속이 없어요. 날짜 투표를 만들어 보세요.</p>}
      {sorted.map(card)}
    </div>
  );
}
