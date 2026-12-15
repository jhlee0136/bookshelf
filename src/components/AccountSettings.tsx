import { useState } from 'react';
import type { Reading } from '../types';
import { supabase } from '../supabase';
import { signOut } from '../auth';
import { blockedPeople, unblockUser } from '../blocks';
import { download, toJson, toText } from '../exporter';
import { useNotifyPrefs } from '../notifyPrefs';
import { Toggle } from './Toggles';
import { Avatar } from './people';

interface Props {
  uid: string;
  readings: Reading[];
}

/** 휴대폰 알림으로 받을 소식을 종류별로 켜고 끈다. 프로필 설정에서 바로 보이도록 접히는 '계정 관리' 밖에 둔다 */
export function NotifyKinds({ uid }: { uid: string }) {
  const { prefs, error: prefError, set } = useNotifyPrefs(uid);
  return (
    <section className="account notikinds" aria-labelledby="acc-noti">
      <h3 id="acc-noti">휴대폰 알림으로 받을 소식</h3>
      {prefs ? (
        <div className="toggles">
          <Toggle label="팔로우·좋아요·댓글" on={prefs.social} onChange={(v) => set('social', v)} />
          <Toggle label="모임 소식" on={prefs.club} onChange={(v) => set('club', v)} />
          <Toggle label="메시지" on={prefs.message} onChange={(v) => set('message', v)} />
        </div>
      ) : (
        <p className="muted small">불러오는 중…</p>
      )}
      {prefError && <p className="warn" role="alert">{prefError}</p>}
      <p className="muted small">끈 소식도 앱 안의 알림 목록에는 남아요.</p>
    </section>
  );
}

/** 프로필 설정 안의 '계정 관리': 내 기록 내려받기, 차단한 사람, 계정 삭제 */
export default function AccountSettings({ uid, readings }: Props) {
  const blocked = blockedPeople();
  const [err, setErr] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);

  const stamp = new Date().toISOString().slice(0, 10);

  const unblock = async (id: string) => {
    setErr('');
    try {
      await unblockUser(id); // 성공하면 앱이 화면을 새로 시작한다
    } catch (e) {
      console.error(e);
      setErr('차단을 풀지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
  };

  const deleteAccount = async () => {
    if (!supabase || word.trim() !== '삭제') return;
    setBusy(true);
    setErr('');
    try {
      // 프로필 사진 파일은 SQL 로 지울 수 없어서 먼저 앱이 지운다
      const files = await supabase.storage.from('avatars').list(uid);
      if (files.data?.length) await supabase.storage.from('avatars').remove(files.data.map((f) => `${uid}/${f.name}`));
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw new Error(error.message);
      await signOut().catch(console.error);
      location.reload();
    } catch (e) {
      console.error(e);
      setErr('계정을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요. 계속 안 되면 알려 주세요.');
      setBusy(false);
    }
  };

  return (
    <details className="account">
      <summary>계정 관리</summary>

      <section aria-labelledby="acc-export">
        <h3 id="acc-export">내 기록 내려받기</h3>
        <p className="muted small">책 {readings.length}권의 감상과 문장을 이 기기에 파일로 저장해요.</p>
        <div className="exportrow">
          <button type="button" className="ghost sm" disabled={!readings.length} onClick={() => download(`읽은책장-${stamp}.txt`, toText(readings), 'text/plain')}>
            읽기 쉬운 글(.txt)
          </button>
          <button type="button" className="ghost sm" disabled={!readings.length} onClick={() => download(`읽은책장-${stamp}.json`, toJson(readings), 'application/json')}>
            전체 데이터(.json)
          </button>
        </div>
      </section>

      <section aria-labelledby="acc-block">
        <h3 id="acc-block">차단한 사람</h3>
        {blocked.length === 0 ? (
          <p className="muted small">차단한 사람이 없어요.</p>
        ) : (
          <ul className="blocklist">
            {blocked.map((p) => (
              <li key={p.id}>
                <Avatar o={p} />
                <span className="rname">
                  <strong>{p.name}</strong>
                  {p.handle && <span className="muted small">@{p.handle}</span>}
                </span>
                <button type="button" className="ghost sm" onClick={() => unblock(p.id)}>차단 풀기</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="acc-del">
        <h3 id="acc-del">계정 삭제</h3>
        {!confirming ? (
          <>
            <p className="muted small">내 책, 문장, 감상, 댓글, 메시지, 팔로우가 모두 지워지고 되돌릴 수 없어요. 내가 만든 모임도 함께 사라져요.</p>
            <button type="button" className="link danger" onClick={() => setConfirming(true)}>계정 삭제하기</button>
          </>
        ) : (
          <div className="delbox">
            <p className="small">정말 삭제하려면 아래에 <b>삭제</b>라고 입력하세요. 먼저 위에서 기록을 내려받아 두는 것을 권해요.</p>
            <input value={word} onChange={(e) => setWord(e.target.value)} aria-label="확인을 위해 삭제라고 입력" placeholder="삭제" autoComplete="off" />
            <div className="actions">
              <button type="button" className="link" onClick={() => { setConfirming(false); setWord(''); }}>취소</button>
              <button type="button" className="primary danger" disabled={word.trim() !== '삭제' || busy} onClick={deleteAccount}>
                {busy ? '삭제하는 중…' : '영구 삭제'}
              </button>
            </div>
          </div>
        )}
      </section>

      {err && <p className="warn" role="alert">{err}</p>}
    </details>
  );
}
