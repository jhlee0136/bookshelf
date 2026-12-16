// 읽는 습관: 하루 목표(타이머 10분 또는 10쪽), 연속 기록, 쉬어가는 날, 소품.
// 따로 점수를 저장하지 않고, 읽은 시간과 읽은 쪽 기록에서 매번 계산한다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { addDays, todayStr } from './lib';
import { supabase } from './supabase';
import { minutesOn, type Session } from './timer';

export const GOAL_MIN = 10;
export const GOAL_PAGES = 10;
export const REST_EVERY = 7; // 이만큼 이어 읽을 때마다 쉬어가는 날 하나
export const REST_MAX = 2;

/** 하루에 책 한 권당 한 줄. 그날 처음 쪽과 마지막 쪽 */
export interface PageDay {
  readingId: string;
  date: string;
  from: number;
  to: number;
}

export const pagesOn = (pages: PageDay[], date: string) => pages.filter((p) => p.date === date).reduce((a, p) => a + Math.max(0, p.to - p.from), 0);

export function habitOf(log: Session[], pages: PageDay[], today = todayStr()) {
  const done = new Set<string>();
  for (const date of new Set([...log.map((s) => s.date), ...pages.map((p) => p.date)])) {
    if (date <= today && (minutesOn(log, date) >= GOAL_MIN || pagesOn(pages, date) >= GOAL_PAGES)) done.add(date);
  }
  const rested = new Set<string>();
  let streak = 0;
  let rest = 0;
  const first = [...done].sort()[0];
  for (let d = first ?? today; first && d <= today; d = addDays(d, 1)) {
    if (done.has(d)) {
      streak++;
      if (streak % REST_EVERY === 0) rest = Math.min(REST_MAX, rest + 1);
    } else if (d < today && streak > 0) {
      // 오늘은 아직 끝나지 않았으니 세지 않는다
      if (rest > 0) {
        rest--;
        rested.add(d);
      } else streak = 0;
    }
  }
  return {
    today,
    done,
    rested,
    streak,
    rest,
    total: done.size, // 목표를 채운 날 (소품은 이 수로 열리고, 연속이 끊겨도 남는다)
    minutes: minutesOn(log, today),
    pages: pagesOn(pages, today),
  };
}

export type Habit = ReturnType<typeof habitOf>;

const keyOf = (who: string) => `readlog.pages.${who}`;
const idOf = (p: PageDay) => `${p.readingId} ${p.date}`;

function load(who: string): PageDay[] {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(who)) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** 읽은 쪽을 고칠 때마다 그날 늘어난 만큼을 적어 둔다. 로그인했으면 계정에도 저장 */
export function usePages(who: string | null) {
  const key = who ?? 'local';
  const [pages, setPages] = useState<PageDay[]>(() => load(key));
  const ref = useRef(pages);
  const waiting = useRef(new Map<string, number>());

  const put = useCallback((next: PageDay[]) => {
    ref.current = next;
    setPages(next);
    localStorage.setItem(keyOf(key), JSON.stringify(next.slice(-1500)));
  }, [key]);

  const upload = useCallback((rows: PageDay[]) => {
    if (!supabase || !who || !rows.length) return;
    void supabase
      .from('reading_pages')
      .upsert(rows.map((p) => ({ user_id: who, reading_id: p.readingId, day: p.date, from_page: p.from, to_page: p.to })), { onConflict: 'user_id,reading_id,day' })
      .then(({ error }) => error && console.error(error)); // 실패해도 이 기기에는 남아 있다
  }, [who]);

  useEffect(() => {
    put(load(key));
    if (!supabase || !who) return;
    let live = true;
    void supabase.from('reading_pages').select('reading_id, day, from_page, to_page').eq('user_id', who).order('day').limit(5000).then(({ data, error }) => {
      if (error || !live) {
        if (error) console.error(error);
        return;
      }
      const all = new Map((data ?? []).map((r) => {
        const p = { readingId: r.reading_id as string, date: r.day as string, from: r.from_page as number, to: r.to_page as number };
        return [idOf(p), p] as const;
      }));
      // 이 기기에만 있는 기록은 남기고 올린다
      const only = ref.current.filter((p) => !all.has(idOf(p)));
      upload(only);
      put([...all.values(), ...only].sort((a, z) => a.date.localeCompare(z.date)));
    });
    return () => {
      live = false;
    };
  }, [who, key, put, upload]);

  /** 읽은 쪽이 prev 에서 next 로 바뀌었다. 지웠으면 next 는 undefined */
  const record = useCallback((readingId: string, prev: number | undefined, next: number | undefined) => {
    const date = todayStr();
    const old = ref.current.find((p) => p.readingId === readingId && p.date === date);
    if (!old && next === undefined) return;
    // 입력 중의 중간 값('5', '')이 있어도, 그날 처음 쪽을 기준으로 다시 계산한다
    const row: PageDay = { readingId, date, from: old ? old.from : prev ?? 0, to: next ?? 0 };
    put([...ref.current.filter((p) => p !== old), row]);
    window.clearTimeout(waiting.current.get(readingId));
    waiting.current.set(readingId, window.setTimeout(() => upload([row]), 800));
  }, [put, upload]);

  return { pages, record };
}
