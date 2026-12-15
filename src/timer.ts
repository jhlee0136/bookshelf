// 독서 타이머(뽀모도로): 집중 → 짧은 휴식을 되풀이하고, 4번 집중하면 긴 휴식.
// 시계는 '끝나는 시각'으로 계산해서, 화면을 꺼 두거나 창을 닫아 두어도 시간이 어긋나지 않는다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { addDays, todayStr, uid } from './lib';
import { supabase } from './supabase';

export type Phase = 'focus' | 'short' | 'long';

export const PRESETS = [
  { id: '25', focus: 25, short: 5, long: 15 },
  { id: '50', focus: 50, short: 10, long: 20 },
  { id: '15', focus: 15, short: 3, long: 10 },
] as const;

export const ROUNDS = 4; // 이만큼 집중하면 긴 휴식

export const PHASE_LABEL: Record<Phase, string> = { focus: '집중', short: '쉬는 시간', long: '긴 휴식' };

export interface TimerState {
  preset: string;
  phase: Phase;
  running: boolean;
  endsAt: number; // 돌아가는 중이면 끝나는 시각(ms)
  left: number; // 멈춰 있으면 남은 시간(ms)
  round: number; // 이번 묶음에서 끝낸 집중 횟수
  readingId?: string; // 지금 읽는 책
}

export interface Session {
  id: string;
  date: string; // YYYY-MM-DD
  min: number;
  readingId?: string;
}

export const presetOf = (id: string) => PRESETS.find((p) => p.id === id) ?? PRESETS[0];
export const phaseMs = (preset: string, phase: Phase) => presetOf(preset)[phase] * 60000;

const stateKey = (k: string) => `readlog.timer.${k}`;
const logKey = (k: string) => `readlog.sessions.${k}`;

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

const fresh = (preset = '25'): TimerState => ({ preset, phase: 'focus', running: false, endsAt: 0, left: phaseMs(preset, 'focus'), round: 0 });

/** 저장해 둔 상태가 이상하면 처음 상태로 */
function loadState(key: string): TimerState {
  const s = read<Partial<TimerState> | null>(stateKey(key), null);
  if (!s || !PRESETS.some((p) => p.id === s.preset) || !['focus', 'short', 'long'].includes(s.phase as string)) return fresh();
  return { ...fresh(s.preset), ...s } as TimerState;
}

const toRow = (user: string, s: Session) => ({ id: s.id, user_id: user, reading_id: s.readingId ?? null, day: s.date, minutes: Math.min(600, s.min) });

// ---------- 기록과 통계 ----------
export const minutesOn = (log: Session[], date: string) => log.filter((s) => s.date === date).reduce((a, s) => a + s.min, 0);

export function minutesSince(log: Session[], from: string) {
  return log.filter((s) => s.date >= from).reduce((a, s) => a + s.min, 0);
}

/** 오늘까지 이어서 읽은 날 수. 오늘 아직 안 읽었으면 어제까지 센다 */
export function streakOf(log: Session[]) {
  const days = new Set(log.filter((s) => s.min > 0).map((s) => s.date));
  let day = todayStr();
  if (!days.has(day)) day = addDays(day, -1);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export const fmtClock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/** 달력 칸처럼 좁은 곳에 쓰는 짧은 표기 */
export const fmtShort = (m: number) => (m >= 60 ? `${(m / 60).toFixed(1).replace(/\.0$/, '')}h` : `${m}분`);

export const minutesFor = (log: Session[], readingId: string) => log.filter((s) => s.readingId === readingId).reduce((a, s) => a + s.min, 0);

export const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`);

// ---------- 알림음 ----------
let audio: AudioContext | null = null;
/** 시작 버튼을 누를 때 한 번 깨워 둔다. 브라우저는 누르기 전에는 소리를 못 내게 한다 */
function wake() {
  try {
    audio ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    void audio.resume();
  } catch {
    audio = null;
  }
}
function chime() {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;
  try {
    [0, 0.28].forEach((t, i) => {
      const o = audio!.createOscillator();
      const g = audio!.createGain();
      o.frequency.value = i ? 880 : 660;
      g.gain.setValueAtTime(0.0001, audio!.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, audio!.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audio!.currentTime + t + 0.4);
      o.connect(g).connect(audio!.destination);
      o.start(audio!.currentTime + t);
      o.stop(audio!.currentTime + t + 0.45);
    });
  } catch {
    // 소리가 안 나도 시간은 그대로 간다
  }
}

export interface Finished {
  kind: 'focus' | 'rest';
  min: number; // 집중이 끝났을 때 읽은 시간
  readingId?: string;
}

export function useTimer(who: string | null) {
  const key = who ?? 'local';
  const [st, setSt] = useState<TimerState>(() => loadState(key));
  const [log, setLog] = useState<Session[]>(() => read<Session[]>(logKey(key), []));
  const [now, setNow] = useState(() => Date.now());
  const [finished, setFinished] = useState<Finished | null>(null);
  const ref = useRef(st);
  ref.current = st;

  useEffect(() => localStorage.setItem(stateKey(key), JSON.stringify(st)), [key, st]);
  useEffect(() => localStorage.setItem(logKey(key), JSON.stringify(log.slice(-1500))), [key, log]);

  const cloud = !!(supabase && who);

  const credit = useCallback((min: number, readingId?: string) => {
    if (min < 1) return;
    const s: Session = { id: uid(), date: todayStr(), min, readingId };
    setLog((p) => [...p, s]);
    // 계정에도 저장. 실패해도 이 기기에는 남아 있고, 다음에 열 때 다시 올린다
    if (supabase && who) void supabase.from('reading_sessions').insert(toRow(who, s)).then(({ error }) => error && console.error(error));
  }, [who]);

  // 계정에 저장된 기록을 불러오고, 이 기기에만 있는 기록은 올린다
  useEffect(() => {
    if (!cloud || !supabase || !who) return;
    let live = true;
    (async () => {
      const { data, error } = await supabase!.from('reading_sessions').select('id, day, minutes, reading_id').eq('user_id', who).order('day').limit(5000);
      if (error || !live) {
        if (error) console.error(error);
        return; // 불러오지 못하면 이 기기의 기록을 그대로 쓴다
      }
      const remote = (data ?? []).map((r) => ({ id: r.id as string, date: r.day as string, min: r.minutes as number, readingId: (r.reading_id as string | null) ?? undefined }));
      const have = new Set(remote.map((s) => s.id));
      const mine = read<Session[]>(logKey(key), []).filter((s) => !have.has(s.id));
      if (mine.length) {
        const up = await supabase!.from('reading_sessions').insert(mine.map((s) => toRow(who, s)));
        if (up.error) console.error(up.error);
      }
      if (live) setLog((cur) => {
        const ids = new Set(remote.map((s) => s.id));
        return [...remote, ...cur.filter((s) => !ids.has(s.id))].sort((a, z) => a.date.localeCompare(z.date));
      });
    })();
    return () => {
      live = false;
    };
  }, [cloud, who, key]);

  // 한 단계가 끝났을 때: 집중이면 읽은 시간을 기록하고 휴식을 바로 시작, 휴식이면 다음 집중을 기다린다
  const complete = useCallback(() => {
    const s = ref.current;
    if (!s.running) return; // 같은 순간에 두 번 불려도 한 번만
    const at = Date.now();
    const late = at - s.endsAt; // 창을 닫아 둔 사이에 끝났으면 휴식을 자동으로 시작하지 않는다
    const put = (n: TimerState) => {
      ref.current = n;
      setSt(n);
    };
    if (s.phase === 'focus') {
      const min = presetOf(s.preset).focus;
      credit(min, s.readingId);
      const round = s.round + 1;
      const phase: Phase = round >= ROUNDS ? 'long' : 'short';
      const ms = phaseMs(s.preset, phase);
      const auto = late < ms;
      put({ ...s, phase, round: round >= ROUNDS ? 0 : round, running: auto, endsAt: auto ? s.endsAt + ms : 0, left: ms });
      setFinished({ kind: 'focus', min, readingId: s.readingId });
    } else {
      put({ ...s, phase: 'focus', running: false, endsAt: 0, left: phaseMs(s.preset, 'focus') });
      setFinished({ kind: 'rest', min: 0 });
    }
    if (late < 60000) chime();
  }, [credit]);

  useEffect(() => {
    if (!st.running) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= ref.current.endsAt) complete();
    };
    tick();
    const id = window.setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [st.running, st.endsAt, complete]);

  const remaining = st.running ? Math.max(0, st.endsAt - now) : st.left;
  const total = phaseMs(st.preset, st.phase);

  return {
    st,
    log,
    cloud,
    remaining,
    total,
    finished,
    clearFinished: () => setFinished(null),

    start: () => {
      wake();
      setFinished(null);
      setSt((s) => ({ ...s, running: true, endsAt: Date.now() + s.left }));
      setNow(Date.now());
    },
    pause: () => setSt((s) => ({ ...s, running: false, left: Math.max(0, s.endsAt - Date.now()) })),
    /** 집중을 일찍 마친다. 1분 이상 읽었으면 그만큼 기록 */
    stop: () => {
      const s = ref.current;
      if (s.phase === 'focus') {
        const left = s.running ? Math.max(0, s.endsAt - Date.now()) : s.left;
        const read = Math.floor((phaseMs(s.preset, 'focus') - left) / 60000);
        credit(read, s.readingId);
        if (read >= 1) setFinished({ kind: 'focus', min: read, readingId: s.readingId });
      }
      setSt({ ...fresh(s.preset), round: s.round, readingId: s.readingId });
    },
    /** 휴식을 건너뛰고 다음 집중으로 */
    skipRest: () => setSt((s) => ({ ...s, phase: 'focus', running: false, endsAt: 0, left: phaseMs(s.preset, 'focus') })),
    setPreset: (id: string) => setSt((s) => ({ ...fresh(id), readingId: s.readingId, round: s.round })),
    setBook: (readingId?: string) => setSt((s) => ({ ...s, readingId })),
  };
}

export type Timer = ReturnType<typeof useTimer>;
