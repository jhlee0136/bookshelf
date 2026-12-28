import { useBack } from '../back';
import { useEscape } from '../useEscape';
import InstallHint from './InstallHint';
import Privacy from './Privacy';
import PushSetting from './PushSetting';
import QuoteReminder from './QuoteReminder';
import AccountSettings, { NotifyKinds } from './AccountSettings';
import type { Reading } from '../types';
import { supabase } from '../supabase';
import { useEffect, useState } from 'react';
import type { Profile, ProfileInput } from '../db';
import { squarePhoto } from '../photo';
import { Avatar } from './people';
import { fetchFollowCounts, isHandleTaken } from '../db';
import type { FollowKind } from './FollowList';
import { validateHandle } from '../lib';

interface Props {
  profile: Profile;
  first: boolean; // 처음 ID를 정하는 경우
  onSave: (v: ProfileInput) => Promise<void>;
  onClose: () => void;
  onSignOut: () => void;
  onFollowList: (kind: FollowKind) => void;
  readings: Reading[];
}

type Check = 'idle' | 'checking' | 'ok' | 'taken' | 'error';

export default function ProfileDialog({ profile, first, onSave, onClose, onSignOut, onFollowList, readings }: Props) {
  useBack(!first, onClose); // 처음 ID 를 정할 때는 닫히지 않는다
  useEscape(first ? undefined : onClose);
  // 자동으로 붙은 임시 ID(user_…)는 비워서 시작
  const [handle, setHandle] = useState(profile.handleSet ? profile.handle : '');
  const [name, setName] = useState(profile.name);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [check, setCheck] = useState<Check>('idle');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [photo, setPhoto] = useState<Blob | null | undefined>(undefined); // 저장을 눌러야 반영된다
  const [preview, setPreview] = useState('');
  const [privacy, setPrivacy] = useState(false);
  const [counts, setCounts] = useState<Record<FollowKind, number> | null>(null);

  useEffect(() => {
    if (!first) fetchFollowCounts(profile.id).then(setCounts).catch(console.error);
  }, [first, profile.id]);

  useEffect(() => {
    if (!photo) return setPreview('');
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const shownPhoto = photo === undefined ? profile.avatar : preview || undefined;

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // 같은 사진을 다시 고를 수 있게
    if (!file) return;
    try {
      setPhoto(await squarePhoto(file));
      setErr('');
    } catch {
      setErr('이 사진은 열 수 없어요. 다른 사진을 골라 주세요.');
    }
  };

  const h = handle.trim().toLowerCase();
  const formatError = h ? validateHandle(h) : '';
  const unchanged = profile.handleSet && h === profile.handle;

  useEffect(() => {
    setErr('');
    if (!h || formatError || unchanged) {
      setCheck('idle');
      return;
    }
    setCheck('checking');
    let live = true;
    const t = setTimeout(async () => {
      try {
        const taken = await isHandleTaken(h, profile.id);
        if (live) setCheck(taken ? 'taken' : 'ok');
      } catch {
        if (live) setCheck('error');
      }
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [h, formatError, unchanged, profile.id]);

  const canSave = !!h && !formatError && (unchanged || check === 'ok') && name.trim().length > 0 && !busy;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setBusy(true);
    try {
      await onSave({ handle: h, name: name.trim(), bio: bio.trim(), photo });
      onClose();
    } catch (ex) {
      const m = (ex as Error).message;
      if (m === 'taken') setCheck('taken');
      else setErr(m === 'invalid' ? '사용할 수 없는 ID예요.' : m === 'photo' ? '사진을 올리지 못했어요. 잠시 후 다시 시도해 주세요.' : '저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      setBusy(false);
    }
  };

  const hint =
    formatError ? <span className="bad">{formatError}</span>
    : check === 'checking' ? <span>확인 중…</span>
    : check === 'ok' ? <span className="good">사용할 수 있는 ID예요.</span>
    : check === 'taken' ? <span className="bad">이미 사용 중인 ID예요.</span>
    : check === 'error' ? <span className="bad">확인하지 못했어요. 다시 시도해 주세요.</span>
    : <span>영문 소문자, 숫자, _ 와 . · 3~20자</span>;

  return (
    <div className="overlay" onClick={first ? undefined : onClose}>
      <form role="dialog" aria-modal="true" data-nosheet={first || undefined} aria-label={first ? '프로필 만들기' : '프로필과 설정'} className={`dialog ${first ? '' : 'swipeable'}`} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{first ? '사용할 ID를 정해 주세요' : '프로필과 설정'}</h2>
        {first && <p className="muted small">다른 사람이 나를 찾고 팔로우할 때 쓰는 ID예요. 나중에 바꿀 수 있어요.</p>}

        {!first && (
          <div className="followrow">
            <button type="button" className="ghost" onClick={() => onFollowList('followers')}>팔로워 <b>{counts?.followers ?? ''}</b></button>
            <button type="button" className="ghost" onClick={() => onFollowList('following')}>팔로잉 <b>{counts?.following ?? ''}</b></button>
          </div>
        )}

        <div className="photofield">
          <Avatar o={{ name: name || profile.name, avatar: shownPhoto }} big />
          <label className="ghost sm photopick">
            사진 바꾸기
            <input type="file" accept="image/*" onChange={pick} />
          </label>
          {shownPhoto && <button type="button" className="link" onClick={() => setPhoto(null)}>사진 지우기</button>}
        </div>

        <label>
          ID
          <div className="idfield">
            <span>@</span>
            <input autoFocus={first} value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="my_bookshelf" maxLength={20} autoCapitalize="off" spellCheck={false} />
          </div>
          <small className="hint">{hint}</small>
        </label>

        <label>
          이름
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} />
        </label>

        <label>
          소개 (선택)
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={200} placeholder="어떤 책을 좋아하나요?" />
        </label>

        {err && <p className="warn">{err}</p>}
        {!first && <PushSetting />}
        {!first && <QuoteReminder />}
        {!first && supabase && <NotifyKinds uid={profile.id} />}
        {!first && <InstallHint always />}
        {!first && supabase && <AccountSettings uid={profile.id} readings={readings} />}

        <div className="actions">
          {!first && <button type="button" className="link signout" onClick={onSignOut}>로그아웃</button>}
          <button type="button" className="link" onClick={onClose}>{first ? '나중에' : '취소'}</button>
          <button type="submit" className="primary" disabled={!canSave}>{busy ? '저장 중…' : '저장'}</button>
        </div>
        {!first && (
          <p className="credit">
            정보 출처<br />
            책 정보·표지: 카카오 도서 검색, 국립중앙도서관<br />
            도서관·추천: 도서관 정보나루<br />
            책등 그림: 예스24
          </p>
        )}
        <button type="button" className="link privacylink" onClick={() => setPrivacy(true)}>개인정보 처리방침</button>
        {privacy && <Privacy onClose={() => setPrivacy(false)} />}
      </form>
    </div>
  );
}
