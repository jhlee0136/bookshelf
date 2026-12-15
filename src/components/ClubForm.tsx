import { useBack } from '../back';
import { useEscape } from '../useEscape';
import { useState } from 'react';
import type { Club, NewClub } from '../clubs';
import { Toggle } from './Toggles';
import { lookupIsbn, type BookHit, type SearchBy } from '../lib';
import { BookHits, SearchByPick, useBookSearch } from './BookSearch';

interface Props {
  club?: Club; // 있으면 이 모임의 정보 수정
  onCancel: () => void;
  onSubmit: (v: NewClub) => Promise<void>;
}

type Picked = Pick<BookHit, 'isbn' | 'title' | 'author' | 'cover'>;

/** 새 모임: 책 고르기 → 이름·소개·기간. 수정할 때는 책을 바꾸지 않는다 */
export default function ClubForm({ club, onCancel, onSubmit }: Props) {
  useBack(true, onCancel);
  useEscape(onCancel);
  const [query, setQuery] = useState('');
  const search = useBookSearch();
  const [book, setBook] = useState<Picked | null>(club ?? null);
  const [name, setName] = useState(club?.name ?? '');
  const [intro, setIntro] = useState(club?.intro ?? '');
  const [start, setStart] = useState(club?.start ?? '');
  const [end, setEnd] = useState(club?.end ?? '');
  const [isPrivate, setPrivate] = useState(club?.isPrivate ?? false);
  const [needsApproval, setApproval] = useState(club?.needsApproval ?? true);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const choose = (b: Picked) => {
    setBook(b);
    search.clear();
    setMsg('');
    setName((n) => n || `${b.title} 함께 읽기`.slice(0, 40));
  };

  const find = async (by?: SearchBy) => {
    const q = query.trim();
    if (!q) return;
    setBusy(true);
    setMsg('');
    search.clear();
    const digits = /^[\d\s-]+x?$/i.test(q) ? q.replace(/[^0-9X]/gi, '') : '';
    if (digits.length === 10 || digits.length === 13) {
      const r = await lookupIsbn(digits);
      if (r.ok) choose({ isbn: digits, title: r.book.title, author: r.book.author, cover: r.book.cover });
      else setMsg('책 정보를 찾지 못했어요. 제목이나 작가로 찾아 보세요.');
    } else {
      const r = await search.search(q, by);
      if (!r) return; // 더 새 검색이 진행 중
      if (!r.ok) setMsg('검색 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.');
      else if (r.items.length === 0 && !r.more) setMsg('검색 결과가 없어요. 검색어를 줄이거나 검색 범위를 바꿔 보세요.');
    }
    setBusy(false);
  };

  const changeBy = (by: SearchBy) => {
    search.setBy(by);
    if (search.hits) find(by);
  };

  const keepPassword = !!club?.isPrivate && !password.trim(); // 이미 비공개면 비워 둘 수 있다
  const passwordOk = !isPrivate || keepPassword || password.trim().length >= 4;
  const canSave = !!book && !!name.trim() && (!start || !end || end >= start) && passwordOk && !busy;

  return (
    <div className="overlay" onClick={onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={club ? '모임 정보 고치기' : '모임 만들기'}
        className="dialog"
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!canSave) return;
          setBusy(true);
          try {
            const { isbn, title, author, cover } = book;
            await onSubmit({ isbn, title, author, cover, name: name.trim(), intro: intro.trim(), start, end, isPrivate, password: password.trim(), needsApproval });
          } catch (err) {
            console.error(err);
            setMsg(club ? '저장하지 못했어요. 잠시 후 다시 시도해 주세요.' : '모임을 만들지 못했어요. 잠시 후 다시 시도해 주세요.');
            setBusy(false);
          }
        }}
      >
        <h2>{club ? '모임 정보 수정' : '함께 읽기 모임 만들기'}</h2>

        {!club && (
        <>
        <SearchByPick value={search.by} onChange={changeBy} />
        <label>
          함께 읽을 책 (제목, 작가, 출판사 또는 ISBN)
          <div className="inline">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                e.preventDefault();
                (e.target as HTMLInputElement).blur();
                find();
              }}
              placeholder="예: 소년이 온다"
              enterKeyHint="search"
            />
            <button type="button" className="ghost" disabled={!query.trim() || busy} onClick={() => find()}>찾기</button>
          </div>
        </label>

        {msg && <p className="warn" role="alert">{msg}</p>}
        <BookHits search={search} onChoose={choose} />
        </>
        )}
        {club && msg && <p className="warn" role="alert">{msg}</p>}
        {book && !search.hits && (
          <div className="clubbook">
            <span className="hcover">{book.cover ? <img src={book.cover} alt="" referrerPolicy="no-referrer" /> : <span className="nthumb-t">{book.title}</span>}</span>
            <span className="htext">
              <strong>{book.title}</strong>
              <span>{book.author}</span>
            </span>
          </div>
        )}

        <label>
          모임 이름
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </label>
        <label>
          소개 (선택)
          <textarea value={intro} onChange={(e) => setIntro(e.target.value)} maxLength={500} rows={3} placeholder="어떻게 함께 읽을지 적어 주세요" />
        </label>
        <div className="inline two">
          <label>
            시작하는 날 (선택)
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>
            마치는 날 (선택)
            <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>

        <div className="visfield">
          <span>참여 방식</span>
          <div className="vispick" role="group" aria-label="참여 방식">
            <button type="button" aria-pressed={!isPrivate} onClick={() => setPrivate(false)}>오픈 모임</button>
            <button type="button" aria-pressed={isPrivate} onClick={() => setPrivate(true)}>비공개 모임</button>
          </div>
        </div>
        {isPrivate ? (
          <label>
            {club?.isPrivate ? '새 비밀번호 (바꿀 때만 입력)' : '참가 비밀번호 (4자 이상)'}
            <input value={password} onChange={(e) => setPassword(e.target.value)} maxLength={30} autoComplete="off" autoCapitalize="none" spellCheck={false} />
          </label>
        ) : (
          <p className="muted small">{needsApproval ? '누구나 신청할 수 있어요.' : '누구나 참여하고 글을 볼 수 있어요.'}</p>
        )}
        <div className="visfield">
          <Toggle label="모임장 승인 후 참여" on={needsApproval} onChange={setApproval} />
        </div>
        {needsApproval && <p className="muted small">내가 승인한 사람만 들어와 글을 보고 쓸 수 있어요.</p>}

        <div className="actions">
          <button type="button" className="link" onClick={onCancel}>취소</button>
          <button type="submit" className="primary" disabled={!canSave}>{club ? '저장' : '모임 만들기'}</button>
        </div>
      </form>
    </div>
  );
}
