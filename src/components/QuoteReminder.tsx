import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { isPushOn, pushSupported } from '../push';
import { Toggle } from './Toggles';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
// 서버가 15분마다 확인하므로 15분 단위로 고른다
const TIMES = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);

interface Setting {
  enabled: boolean;
  at_time: string; // HH:MM
  days: number[];
}
const DEFAULT: Setting = { enabled: false, at_time: '21:00', days: [0, 1, 2, 3, 4, 5, 6] };

/** 정한 시각에 저장한 문장을 알림으로 받는 설정 */
export default function QuoteReminder() {
  const [uid, setUid] = useState('');
  const [setting, setSetting] = useState<Setting | null>(null);
  const [pushOn, setPushOn] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) return;
    let live = true;
    (async () => {
      const id = (await supabase.auth.getSession()).data.session?.user.id;
      if (!id) return;
      const { data, error: e } = await supabase.from('quote_reminders').select('enabled, at_time, days').eq('user_id', id).maybeSingle();
      // 서버에 아직 이 기능이 없으면 (SQL 실행 전) 아무것도 보여 주지 않는다
      if (!live || e) return;
      setUid(id);
      setSetting(data ? { ...(data as Setting), at_time: String((data as Setting).at_time).slice(0, 5) } : DEFAULT);
      setPushOn(await isPushOn().catch(() => false));
    })();
    return () => {
      live = false;
    };
  }, []);

  if (!setting || !supabase) return null;

  const save = async (patch: Partial<Setting>) => {
    const next = { ...setting, ...patch };
    setSetting(next);
    setError('');
    const { error: e } = await supabase!.from('quote_reminders').upsert({ user_id: uid, ...next });
    if (e) {
      console.error(e.message);
      setSetting(setting);
      setError('저장하지 못했어요. 다시 시도해 주세요.');
    }
    if (patch.enabled) setPushOn(await isPushOn().catch(() => false));
  };

  return (
    <div className="quoteremind">
      <Toggle label="문장 알림" on={setting.enabled} onChange={(enabled) => save({ enabled })} />
      {setting.enabled && (
        <>
          <label className="quoteremind-time">
            받을 시각
            <select value={setting.at_time} onChange={(e) => save({ at_time: e.target.value })}>
              {TIMES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <div className="quoteremind-days" role="group" aria-label="받을 요일">
            {DAYS.map((name, d) => {
              const on = setting.days.includes(d);
              return (
                <button key={name} type="button" className={`ghost sm ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => save({ days: on ? setting.days.filter((x) => x !== d) : [...setting.days, d] })}>
                  {name}
                </button>
              );
            })}
          </div>
          <p className="muted small">
            {!pushOn
              ? pushSupported ? '이 기기의 휴대폰 알림이 꺼져 있어요. 위에서 알림을 켜 주세요.' : '알림은 홈 화면에 추가한 앱이나 알림을 켠 다른 기기로 가요.'
              : '저장한 문장 하나를 하루 한 번 보내요. 잠금 화면에도 보여요.'}
          </p>
        </>
      )}
      {error && <p className="warn" role="alert">{error}</p>}
    </div>
  );
}
