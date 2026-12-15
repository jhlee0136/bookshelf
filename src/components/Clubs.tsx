import { useCallback, useEffect, useState } from 'react';
import { approveMember, createClub, deleteClub, fetchClubs, joinWithPassword, setMember, setRequest, updateClub, type Club } from '../clubs';
import { clearInvite } from '../invite';
import ClubForm from './ClubForm';
import ClubRoom, { periodOf } from './ClubRoom';
import type { MyShelf } from './ClubShelf';
import Skeleton from './Skeleton';

/** 함께 읽기: 모임 목록 ↔ 모임 방 */
interface Props {
  myId: string;
  shelf: MyShelf;
  invite: string | null; // 참여 링크로 들어온 모임
  onInviteUsed: () => void;
}

export default function Clubs({ myId, shelf, invite, onInviteUsed }: Props) {
  const [clubs, setClubs] = useState<Club[] | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(invite);
  useEffect(() => {
    if (!invite) return;
    clearInvite();
    onInviteUsed();
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      setClubs(await fetchClubs());
      setError('');
    } catch (e) {
      console.error(e);
      setError('모임을 불러오지 못했어요.');
      setClubs((c) => c ?? []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const open = (id: string | null) => {
    setOpenId(id);
    window.scrollTo(0, 0);
  };
  const current = clubs?.find((c) => c.id === openId);

  const run = async (job: () => Promise<void>, fail: string) => {
    try {
      await job();
      await load();
    } catch (e) {
      console.error(e);
      setError(fail);
    }
  };

  if (current) {
    return (
      <>
        {error && <p className="warn" role="alert">{error}</p>}
        <ClubRoom
          key={current.id}
          club={current}
          myId={myId}
          shelf={shelf}
          onBack={() => open(null)}
          onMember={(on) => run(() => setMember(myId, current.id, on), on ? '참여하지 못했어요.' : '나가지 못했어요.')}
          onJoinPrivate={async (password) => {
            const ok = await joinWithPassword(current.id, password);
            if (ok) await load();
            return ok;
          }}
          onRequest={(on) => run(() => setRequest(myId, current.id, on), on ? '신청하지 못했어요.' : '취소하지 못했어요.')}
          onDecide={(userId, accept) =>
            run(() => (accept ? approveMember(current.id, userId) : setRequest(userId, current.id, false)), '처리하지 못했어요.')
          }
          onEdit={async (v) => {
            await updateClub(current.id, v); // 실패하면 수정 창에 알려 준다
            await load();
          }}
          onDelete={() =>
            run(async () => {
              await deleteClub(current.id);
              open(null);
            }, '모임을 삭제하지 못했어요.')
          }
        />
      </>
    );
  }

  const joined = clubs?.filter((c) => c.members.includes(myId)) ?? [];
  const others = clubs?.filter((c) => !c.members.includes(myId)) ?? [];
  const card = (c: Club) => (
    <button key={c.id} className="clubcard" onClick={() => open(c.id)}>
      <span className="hcover">{c.cover ? <img src={c.cover} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="nthumb-t">{c.title}</span>}</span>
      <span className="htext">
        <strong>{c.name}</strong>
        <span>{c.title}</span>
        {c.host.id === myId && c.requests.length > 0 && <span className="reqnote">참여 신청 {c.requests.length}명</span>}
        {c.host.id !== myId && c.requests.some((r) => r.id === myId) && <span className="reqnote">승인 기다리는 중</span>}
        <span>
          {c.isPrivate && '비공개, '}{c.needsApproval && '승인제, '}{c.members.length}명 참여
          {((!c.isPrivate && !c.needsApproval) || c.members.includes(myId)) && `, 글 ${c.posts}개`}
          {periodOf(c) && `, ${periodOf(c)}`}
        </span>
      </span>
    </button>
  );

  return (
    <div className="clubs">
      <button className="primary newclub" onClick={() => setCreating(true)}>+ 모임 만들기</button>
      {error && <p className="warn" role="alert">{error}</p>}
      {openId && clubs !== null && !error && <p className="warn" role="alert">찾는 모임이 없어요. 삭제되었을 수 있어요.</p>}
      {clubs === null && <Skeleton rows={3} thumb />}
      {clubs?.length === 0 && !error && (
        <div className="empty slim">
          <p>아직 열린 모임이 없어요.</p>
          <p className="muted small">읽고 싶은 책으로 첫 모임을 만들어 보세요.</p>
        </div>
      )}
      {joined.length > 0 && (
        <>
          <h3>참여 중인 모임</h3>
          {joined.map(card)}
        </>
      )}
      {others.length > 0 && (
        <>
          <h3>둘러볼 모임</h3>
          {others.map(card)}
        </>
      )}
      {creating && (
        <ClubForm
          onCancel={() => setCreating(false)}
          onSubmit={async (v) => {
            const id = await createClub(myId, v);
            await load();
            setCreating(false);
            open(id);
          }}
        />
      )}
    </div>
  );
}
