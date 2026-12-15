import { useBack } from '../back';
import { useCallback, useEffect, useState } from 'react';
import { KINDS, addPost, addReply, deletePost, deleteReply, fetchPosts, type Club, type NewClub, type Post, type PostKind } from '../clubs';
import { copyText, inviteUrl } from '../invite';
import { Avatar, ago } from './people';
import SafetyButton from './SafetyButton';
import ClubThread from './ClubThread';
import ClubShelf, { saveToShelf, type MyShelf } from './ClubShelf';
import ClubForm from './ClubForm';
import QuoteScanner from './QuoteScanner';
import ClubMeetings from './ClubMeetings';
import { nextMeeting, useMeetings, when } from '../meetings';
import { Toggle } from './Toggles';
import { askConfirm } from '../confirm';
import Skeleton from './Skeleton';

interface Props {
  club: Club;
  myId: string;
  shelf: MyShelf;
  onBack: () => void;
  onMember: (on: boolean) => Promise<void>;
  onJoinPrivate: (password: string) => Promise<boolean>; // 비밀번호가 틀리면 false
  onRequest: (on: boolean) => Promise<void>; // 참여 신청 / 취소
  onDecide: (userId: string, accept: boolean) => Promise<void>; // 모임장의 승인·거절
  onEdit: (v: NewClub) => Promise<void>;
  onDelete: () => Promise<void>;
}

// 모임장이 골라 쓰는 질문 카드. 눌러서 발제 칸에 넣고, 책에 맞게 고쳐 올린다
const PROMPTS = [
  '가장 인상 깊었던 장면은 어디였나요?',
  '마음에 들었던 인물과, 그 이유는 무엇인가요?',
  '읽으면서 생각이 바뀐 부분이 있었나요?',
  '작가에게 한 가지를 물어볼 수 있다면 무엇을 묻고 싶나요?',
  '이 책을 한 문장으로 말한다면?',
  '내 경험과 이어지는 부분은 어디였나요?',
];

export const periodOf = (c: Club) =>
  c.start && c.end ? `${c.start} ~ ${c.end}` : c.start ? `${c.start}부터` : c.end ? `${c.end}까지` : '';

function PostCard({ p, myId, isHost, isMember, ask, onReply, onDeleteReply, onDelete }: {
  p: Post;
  myId: string;
  isHost: boolean;
  isMember: boolean;
  ask: boolean; // 모임장이 올린 발제: 멤버들이 답하는 질문
  onReply: (body: string, parentId?: string) => Promise<void>;
  onDeleteReply: (id: string) => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const mine = p.author.id === myId;
  const hidden = p.spoiler && !mine && !revealed;

  return (
    <article className="post">
      <header>
        <Avatar o={p.author} />
        <span className="pwho">
          <strong>{mine ? '나' : p.author.name}</strong>
          {ask && <span className="askbadge">모임장 질문</span>}
          <span className="muted small">{ago(p.at)}</span>
        </span>
        {p.page && <span className="muted small">{p.page}쪽</span>}
      </header>

      {hidden ? (
        <button className="spoiler" onClick={() => setRevealed(true)}>스포일러가 있는 글이에요. 눌러서 보기</button>
      ) : (
        <p className={p.kind === 'quote' ? 'pbody pquote' : 'pbody'}>{p.body}</p>
      )}

      <div className="pacts">
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {ask ? '답하기' : '댓글'}{p.replies.length > 0 ? ` ${p.replies.length}` : ''}
        </button>
        {(mine || isHost) && (
          <button className="link" onClick={async () => (await askConfirm('이 글을 삭제할까요? 댓글도 함께 지워져요.', { ok: '삭제', danger: true })) && onDelete()}>삭제</button>
        )}
        <SafetyButton who={p.author} myId={myId} type="club_post" target={p.id} />
      </div>

      {open && (
        <ClubThread replies={p.replies} myId={myId} isHost={isHost} canWrite={isMember} onSend={onReply} onDelete={onDeleteReply} />
      )}
    </article>
  );
}

/** 모임 방: 소개 + 글(발제·질문·느낌) + 댓글 */
export default function ClubRoom({ club, myId, shelf, onBack, onMember, onJoinPrivate, onRequest, onDecide, onEdit, onDelete }: Props) {
  useBack(true, onBack);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<PostKind | 'meet'>('topic'); // 지금 보는 페이지
  const kind: PostKind = tab === 'meet' ? 'topic' : tab;
  const [page, setPage] = useState('');
  const [scanning, setScanning] = useState(false);
  const [saved, setSaved] = useState('');
  const [body, setBody] = useState('');
  const [spoiler, setSpoiler] = useState(false);
  const [busy, setBusy] = useState(false);
  const isHost = club.host.id === myId;
  const isMember = club.members.includes(myId);
  const period = periodOf(club);
  const locked = (club.isPrivate || club.needsApproval) && !isMember;
  const waiting = !isMember && club.requests.some((r) => r.id === myId);
  const [editing, setEditing] = useState(false);
  const meetings = useMeetings(club.id, isMember);
  const next = nextMeeting(meetings.items ?? []);
  const showMeet = tab === 'meet' && isMember;
  const [password, setPassword] = useState('');
  const [joinMsg, setJoinMsg] = useState('');
  const [joining, setJoining] = useState(false);
  const [shared, setShared] = useState('');

  const join = async () => {
    if (!password.trim() || joining) return;
    setJoining(true);
    setJoinMsg('');
    try {
      if (!(await onJoinPrivate(password.trim()))) setJoinMsg('비밀번호가 맞지 않아요.');
    } catch (e) {
      console.error(e);
      setJoinMsg('참여하지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
    setJoining(false);
  };

  // 참여 링크를 복사한다. 주소는 화면에 보이지 않고, 카카오톡이나 문자에 붙여넣어 보낸다
  const copyLink = async () => {
    setShared('');
    if (await copyText(inviteUrl(club.id))) {
      setShared(club.isPrivate ? '링크를 복사했어요. 붙여넣어 보내고, 비밀번호는 따로 알려 주세요.' : '링크를 복사했어요. 카카오톡이나 문자에 붙여넣어 보내세요.');
    } else {
      setShared('링크를 복사하지 못했어요. Safari나 Chrome에서 다시 눌러 주세요.');
    }
  };

  const load = useCallback(async () => {
    try {
      setPosts(await fetchPosts(club.id));
      setError('');
    } catch (e) {
      console.error(e);
      setError('글을 불러오지 못했어요.');
      setPosts((p) => p ?? []);
    }
  }, [club.id]);

  // 참여하면 비공개 모임의 글이 보이므로 다시 읽는다
  useEffect(() => {
    load();
  }, [load, isMember]);

  // 바꾼 뒤에는 다시 읽어 온다. 실패하면 알려 주고 false
  const run = async (job: () => Promise<void>, fail: string) => {
    try {
      await job();
      await load();
      return true;
    } catch (e) {
      console.error(e);
      setError(fail);
      return false;
    }
  };

  const submit = async () => {
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    setSaved('');
    const isQuote = kind === 'quote';
    const at = isQuote && Number(page) > 0 ? Math.floor(Number(page)) : undefined;
    if (await run(() => addPost(myId, club.id, { kind, body: text, spoiler, page: at }), '글을 올리지 못했어요.')) {
      if (isQuote) {
        await saveToShelf(club, shelf, text, at);
        setSaved('문장을 수집했어요. 내 책장에도 담았어요.');
      }
      setBody('');
      setPage('');
      setSpoiler(false);
    }
    setBusy(false);
  };

  const current = KINDS.find((k) => k.value === kind)!;
  const isAsk = (p: Post) => p.kind === 'topic' && p.author.id === club.host.id;
  // 모임장의 질문을 맨 위에 둔다
  const shown = posts?.filter((p) => p.kind === kind).sort((a, z) => Number(isAsk(z)) - Number(isAsk(a)));
  const unanswered = kind === 'topic' && isMember && !isHost ? (posts ?? []).filter((p) => isAsk(p) && !p.replies.some((r) => r.author.id === myId)).length : 0;

  return (
    <div className="room">
      <button className="link back" onClick={onBack}>← 모임 목록</button>

      <header className="roomhead">
        <span className="hcover">{club.cover ? <img src={club.cover} alt="" referrerPolicy="no-referrer" /> : <span className="nthumb-t">{club.title}</span>}</span>
        <div>
          <h2>{club.name}</h2>
          <p className="muted small">{club.title}{club.author && `, ${club.author}`}</p>
          <p className="muted small">
            {club.isPrivate && '비공개, '}{isHost ? '내가' : `${club.host.name}님이`} 만든 모임, {club.members.length}명 참여{period && `, ${period}`}
          </p>
          {next && (
            <button className="nextmeet" onClick={() => setTab('meet')}>
              다음 모임은 {when(next.confirmed!.at)} 입니다.<span>({next.confirmed!.voters.length}명 참여)</span>
            </button>
          )}
        </div>
      </header>
      {club.intro && <p className="roomintro">{club.intro}</p>}

      <div className="roomacts">
        {isMember && <button className="ghost share" onClick={copyLink}>링크 복사하기</button>}
        {isHost ? (
          <>
            <button className="link" onClick={() => setEditing(true)}>정보 수정</button>
            <button className="link danger" onClick={async () => (await askConfirm('모임을 삭제할까요? 모든 글과 댓글이 함께 지워져요.', { ok: '삭제', danger: true })) && onDelete()}>
              모임 삭제
            </button>
          </>
        ) : isMember ? (
          <button className="ghost" onClick={async () => (await askConfirm('이 모임에서 나갈까요?', { ok: '나가기' })) && onMember(false)}>참여 중</button>
        ) : waiting || club.isPrivate ? null : club.needsApproval ? (
          <button className="primary" onClick={() => onRequest(true)}>참여 신청하기</button>
        ) : (
          <button className="primary" onClick={() => onMember(true)}>모임 참여하기</button>
        )}
      </div>
      {shared && <p className="muted small" role="status">{shared}</p>}

      {isHost && club.requests.length > 0 && (
        <section className="requests" aria-label="참여 신청">
          <h3>참여 신청 {club.requests.length}명</h3>
          {club.requests.map((u) => (
            <div key={u.id} className="request">
              <Avatar o={u} />
              <span className="pwho">
                <strong>{u.name}</strong>
                {u.handle && <span className="muted small">@{u.handle}</span>}
              </span>
              <button className="primary sm" onClick={() => onDecide(u.id, true)}>승인</button>
              <button className="link" onClick={async () => (await askConfirm(`${u.name}님의 신청을 거절할까요?`, { ok: '거절' })) && onDecide(u.id, false)}>거절</button>
            </div>
          ))}
        </section>
      )}

      {waiting && (
        <div className="lockform">
          <p>참여를 신청했어요. 모임장이 승인하면 이야기를 볼 수 있어요.</p>
          <button className="link" onClick={() => onRequest(false)}>신청 취소</button>
        </div>
      )}

      {locked && !waiting && !club.isPrivate && (
        <p className="lockform">모임장이 승인하면 이야기를 볼 수 있는 모임이에요.</p>
      )}

      {locked && !waiting && club.isPrivate && (
        <form
          className="lockform"
          onSubmit={(e) => {
            e.preventDefault();
            join();
          }}
        >
          <p>비공개 모임이에요. 비밀번호를 입력하면 {club.needsApproval ? '참여를 신청할 수 있어요.' : '참여해서 이야기를 볼 수 있어요.'}</p>
          <div className="inline">
            <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="참가 비밀번호" aria-label="참가 비밀번호" maxLength={30} autoComplete="off" autoCapitalize="none" spellCheck={false} />
            <button className="primary" disabled={!password.trim() || joining}>{joining ? '확인 중…' : club.needsApproval ? '신청하기' : '참여하기'}</button>
          </div>
          {joinMsg && <p className="warn" role="alert">{joinMsg}</p>}
        </form>
      )}

      {isMember && <ClubShelf club={club} shelf={shelf} />}

      {error && <p className="warn" role="alert">{error}</p>}

      {!locked && (
        <div className="sections roomtabs" role="group" aria-label="모임 페이지">
          {KINDS.map((k) => {
            const n = posts?.filter((p) => p.kind === k.value).length ?? 0;
            return (
              <button
                key={k.value}
                aria-pressed={tab === k.value}
                onClick={() => {
                  setTab(k.value);
                  setBody('');
                  setPage('');
                  setSpoiler(false);
                  setSaved('');
                }}
              >
                {k.label}{n > 0 && <small> {n}</small>}
              </button>
            );
          })}
          {isMember && <button aria-pressed={showMeet} onClick={() => setTab('meet')}>약속</button>}
        </div>
      )}

      {showMeet && <ClubMeetings clubId={club.id} myId={myId} isHost={isHost} meetings={meetings} />}

      {showMeet ? null : isMember ? (
        <form
          className="compose"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {isHost && kind === 'topic' && (
            <details className="promptcards">
              <summary>질문 카드 고르기</summary>
              <div role="group" aria-label="질문 카드">
                {PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={(e) => {
                      setBody(q);
                      e.currentTarget.closest('details')?.removeAttribute('open');
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </details>
          )}
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={current.hint}
            maxLength={2000}
            rows={3}
            aria-label={`${current.label} 쓰기`}
          />
          {kind === 'quote' && (
            <div className="quoterow">
              <input type="number" min={1} value={page} onChange={(e) => setPage(e.target.value)} placeholder="쪽" aria-label="쪽" />
              <button type="button" className="ghost" onClick={() => setScanning(true)}>사진에서 가져오기</button>
            </div>
          )}
          <div className="composerow">
            <Toggle label="스포일러" on={spoiler} onChange={setSpoiler} />
            <button className="primary sm" disabled={!body.trim() || busy || (kind === 'quote' && shelf.loading)}>
              {kind === 'quote' ? '문장 수집' : '올리기'}
            </button>
          </div>
          {kind === 'quote' && <p className="muted small" role="status">{saved || '수집한 문장은 내 책장에도 담겨요.'}</p>}
        </form>
      ) : (
        !locked && <p className="muted small">모임에 참여하면 글과 댓글을 쓸 수 있어요.</p>
      )}

      {!locked && !showMeet && unanswered > 0 && <p className="asknote" role="status">아직 답하지 않은 모임장의 질문이 {unanswered}개 있어요.</p>}
      {!locked && !showMeet && posts === null && <Skeleton rows={2} />}
      {!locked && !showMeet && shown?.length === 0 && !error && (
        <div className="empty slim">
          <p>{kind === 'quote' ? '아직 수집한 문장이 없어요.' : `아직 올라온 ${current.label} 글이 없어요.`}</p>
          <p className="muted small">{current.hint}.</p>
        </div>
      )}
      {!locked && !showMeet && shown?.map((p) => (
        <PostCard
          key={p.id}
          p={p}
          myId={myId}
          isHost={isHost}
          isMember={isMember}
          ask={isAsk(p)}
          onReply={async (text, parentId) => {
            // 실패하면 입력한 댓글이 남도록 오류를 넘긴다
            if (!(await run(() => addReply(myId, p.id, text, parentId), '댓글을 저장하지 못했어요.'))) throw new Error('reply');
          }}
          onDeleteReply={(id) => run(() => deleteReply(id), '댓글을 지우지 못했어요.')}
          onDelete={() => run(() => deletePost(p.id), '글을 지우지 못했어요.')}
        />
      ))}
      {editing && (
        <ClubForm
          club={club}
          onCancel={() => setEditing(false)}
          onSubmit={async (v) => {
            await onEdit(v);
            setEditing(false);
          }}
        />
      )}
      {scanning && (
        <QuoteScanner
          onClose={() => setScanning(false)}
          onUse={(t) => {
            setBody((b) => (b ? `${b} ${t}` : t));
            setScanning(false);
          }}
        />
      )}
    </div>
  );
}
