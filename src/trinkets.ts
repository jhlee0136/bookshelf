// 책장에 놓은 소품의 자리. '어느 책의 앞/뒤'로 저장해서 화면 너비가 달라도 같은 책 옆에 있다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

export interface Place {
  anchor: string; // 책 기록의 id
  before: boolean;
}
export type Places = Record<number, Place>; // 키: 소품이 열리는 날 수

const keyOf = (who: string) => `readlog.trinkets.${who}`;
const syncedKey = (who: string) => `readlog.trinkets.synced.${who}`;

function load(who: string): Places {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(who)) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export function usePlaces(who: string | null) {
  const key = who ?? 'local';
  const [places, setPlaces] = useState<Places>(() => load(key));
  const ref = useRef(places);

  const keep = useCallback((next: Places) => {
    ref.current = next;
    setPlaces(next);
    localStorage.setItem(keyOf(key), JSON.stringify(next));
  }, [key]);

  const upload = useCallback((day: number, p: Place) => {
    if (!supabase || !who) return;
    void supabase
      .from('trinket_places')
      .upsert({ user_id: who, trinket: day, reading_id: p.anchor, before: p.before }, { onConflict: 'user_id,trinket' })
      .then(({ error }) => error && console.error(error)); // 실패해도 이 기기에는 남아 있다
  }, [who]);

  useEffect(() => {
    keep(load(key));
    if (!supabase || !who) return;
    let live = true;
    void supabase.from('trinket_places').select('trinket, reading_id, before').eq('user_id', who).then(({ data, error }) => {
      if (error || !live) {
        if (error) console.error(error);
        return;
      }
      const remote: Places = {};
      for (const r of data ?? []) remote[r.trinket as number] = { anchor: r.reading_id as string, before: !!r.before };
      // 처음 한 번만 이 기기의 자리를 올린다. 그 뒤로는 계정의 것이 기준(다른 기기에서 치운 것이 되살아나지 않게)
      if (!localStorage.getItem(syncedKey(who))) {
        for (const [day, p] of Object.entries(ref.current)) {
          if (!remote[Number(day)]) {
            remote[Number(day)] = p;
            upload(Number(day), p);
          }
        }
        localStorage.setItem(syncedKey(who), '1');
      }
      keep(remote);
    });
    return () => {
      live = false;
    };
  }, [who, key, keep, upload]);

  /** 자리를 정한다. null 이면 치운다 */
  const place = useCallback((day: number, p: Place | null) => {
    const next = { ...ref.current };
    if (p) next[day] = p;
    else delete next[day];
    keep(next);
    if (p) upload(day, p);
    else if (supabase && who) void supabase.from('trinket_places').delete().eq('user_id', who).eq('trinket', day).then(({ error }) => error && console.error(error));
  }, [keep, upload, who]);

  return { places, place };
}
