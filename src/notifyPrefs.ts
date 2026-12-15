// 휴대폰 알림으로 받을 소식의 종류. 꺼 둔 종류는 서버(DB)가 푸시를 보내지 않는다
import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export interface Prefs {
  social: boolean; // 팔로우·좋아요·댓글
  club: boolean; // 모임 소식
  message: boolean; // 메시지
}
const DEFAULT: Prefs = { social: true, club: true, message: true };

export function useNotifyPrefs(uid: string) {
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) return;
    let live = true;
    supabase
      .from('notify_prefs')
      .select('social, club, message')
      .eq('user_id', uid)
      .maybeSingle()
      .then(({ data, error: e }) => {
        if (!live) return;
        if (e) {
          console.error(e.message);
          setError('알림 설정을 불러오지 못했어요.');
        }
        setPrefs((data as Prefs | null) ?? DEFAULT);
      });
    return () => {
      live = false;
    };
  }, [uid]);

  const set = useCallback(
    async (key: keyof Prefs, on: boolean) => {
      if (!supabase || !prefs) return;
      const next = { ...prefs, [key]: on };
      setPrefs(next); // 먼저 보여 주고
      const { error: e } = await supabase.from('notify_prefs').upsert({ user_id: uid, ...next });
      if (e) {
        console.error(e.message);
        setPrefs(prefs);
        setError('설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      } else setError('');
    },
    [prefs, uid],
  );

  return { prefs, error, set };
}
