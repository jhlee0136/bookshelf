import type { ReactNode } from 'react';
import { useBack } from '../back';
import { useEffect, useMemo, useState } from 'react';
import type { Reader } from '../community';
import type { Owner } from '../db';
import { spineStyle, isDone } from '../lib';
import Shelf from './Shelf';
import QuoteCard from './QuoteCard';
import { Avatar } from './people';
import SafetyButton from './SafetyButton';
import type { usePublicQuotes } from '../social';
import type { FollowKind } from './FollowList';
import Skeleton from './Skeleton';

interface Props {
  renderFeed: (goQuotes: () => void) => ReactNode; // 팔로우한 사람들의 최근 독서
  readers: Reader[];
  following: string[];
  loading: boolean;
  error: string;
  onToggleFollow: (id: string) => void;
  search: (q: string) => Promise<Owner[]>;
  viewing: string | null;
  person: Owner | null; // 메시지 화면에서 넘어온 사람
  onView: (id: string | null) => void;
  onOpenBook: (id: string) => void;
  quotes: ReturnType<typeof usePublicQuotes>;
  myId: string;
  onMyShelf: () => void;
  onOpenMine: (id: string) => void;
  onMessage: (to: Owner) => void;
  onFollowList: (kind: FollowKind) => void;
}

const thisYear = String(new Date().getFullYear());

export default function Explore({ readers, following, loading, error, onToggleFollow, search, viewing, person, onView, onOpenBook, quotes, myId, onMyShelf, onOpenMine, onMessage, renderFeed, onFollowList }: Props) {
  useBack(!!viewing, () => onView(null));
  const [only, setOnly] = useState(false);
  const [section, setSection] = useState<'quotes' | 'feed'>('quotes');
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Owner[]>([]);
  const [searching, setSearching] = useState(false);
  const [known, setKnown] = useState<Record<string, Owner>>({}); // 검색으로 찾은 사람(책이 없어도 볼 수 있게 보관)

  const term = q.trim();
  useEffect(() => {
    if (!term) {
      setResults([]);
      return;
    }
    setSearching(true);
    let live = true;
    const t = setTimeout(async () => {
      try {
        const r = await search(term);
        if (!live) return;
        setResults(r);
        setKnown((k) => ({ ...k, ...Object.fromEntries(r.map((o) => [o.id, o])) }));
      } catch (e) {
        console.error(e);
      } finally {
        if (live) setSearching(false);
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [term, search]);

  const byId = useMemo(() => new Map(readers.map((r) => [r.id, r])), [readers]);
  const toReader = (o: Owner): Reader => byId.get(o.id) ?? { ...o, items: [] };

  const other = viewing ? (person?.id === viewing ? person : undefined) ?? known[viewing] ?? quotes.items.find((x) => x.owner.id === viewing)?.owner : undefined;
  const reader = viewing ? byId.get(viewing) ?? (other ? { ...other, items: [] } : undefined) : undefined;

  if (reader) {
    const done = reader.items.filter(isDone).length;
    const quotes = reader.items.reduce((s, r) => s + r.quotes.length, 0);
    const isF = following.includes(reader.id);
    return (
      <div>
        <button className="link back" onClick={() => onView(null)}>← 둘러보기</button>
        <header className="rhead">
          <Avatar o={reader} big />
          <div className="rtext">
            <h2>{reader.name}의 책장 <small>@{reader.handle}</small></h2>
            {reader.bio && <p>{reader.bio}</p>}
            <p className="muted small">공개한 책 {reader.items.length}권, 다 읽은 책 {done}권, 수집한 문장 {quotes}개</p>
          </div>
          <div className="rbtns">
            <button className={isF ? 'ghost' : 'primary'} onClick={() => onToggleFollow(reader.id)}>
              {isF ? '팔로우 중' : '팔로우'}
            </button>
            <button className="ghost" onClick={() => onMessage(reader)}>메시지</button>
          </div>
        </header>
        {reader.items.length === 0 && !isF && (
          <p className="muted small">공개된 책이 아직 없어요. 팔로우하면 "팔로워에게 공개"한 책도 볼 수 있어요.</p>
        )}
        <Shelf items={reader.items} onOpen={onOpenBook} onAdd={() => {}} readOnly />
      </div>
    );
  }

  const searchMode = term.length > 0;
  const list = searchMode ? results.map(toReader) : [];
  const feed = only ? quotes.items.filter((x) => following.includes(x.owner.id)) : quotes.items;
  const openPerson = (o: Owner) => {
    if (o.id === myId) return onMyShelf();
    setKnown((k) => ({ ...k, [o.id]: o }));
    onView(o.id);
    window.scrollTo(0, 0);
  };

  const sections = (
    <>
      <div className="sections" role="group" aria-label="둘러보기 종류">
        <button aria-pressed={section === 'quotes'} onClick={() => setSection('quotes')}>문장 수집</button>
        <button aria-pressed={section === 'feed'} onClick={() => setSection('feed')}>피드</button>
      </div>
      <p className="tabnote">
        {section === 'feed' ? '팔로우한 사람들이 최근에 읽은 책을 모아 봐요.' : '다른 사람들이 공개한 문장을 읽고, 마음에 드는 사람을 팔로우해 보세요.'}
      </p>
    </>
  );

  if (section === 'feed') {
    return (
      <div>
        {sections}
        {renderFeed(() => setSection('quotes'))}
      </div>
    );
  }

  return (
    <div>
      {sections}
      <h2 className="sr-only">사람들이 밑줄 그은 문장</h2>

      <div className="exbar">
        <div className="search">
          <span aria-hidden="true">@</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ID로 사람 찾기"
            aria-label="사람 검색"
            autoCapitalize="off"
            spellCheck={false}
          />
          {q && <button className="link" onClick={() => setQ('')} aria-label="검색어 지우기">지우기</button>}
        </div>
        {!searchMode && (
          <div className="seg nomargin" role="group" aria-label="보기 범위">
            <button className={!only ? 'on' : ''} onClick={() => setOnly(false)}>전체</button>
            <button className={only ? 'on' : ''} onClick={() => setOnly(true)}>팔로잉</button>
          </div>
        )}
        <button className="link exfollow" onClick={() => onFollowList('followers')}>팔로워·팔로잉</button>
      </div>

      {error && <p className="warn">{error}</p>}
      {searchMode && <p className="muted small">{searching ? '찾는 중…' : `"${term}" 검색 결과 ${list.length}명`}</p>}
      {searchMode && !searching && list.length === 0 && (
        <div className="empty slim"><p>일치하는 사람이 없어요.</p></div>
      )}

      {!searchMode && (
        <div className="qfeed">
          {quotes.error && <p className="warn" role="alert">{quotes.error}</p>}
          {quotes.loading && quotes.items.length === 0 && <Skeleton rows={3} />}
          {!quotes.loading && !quotes.error && feed.length === 0 && (
            <div className="empty slim">
              <p>{only ? '팔로우한 사람이 공개한 문장이 아직 없어요.' : '아직 공개된 문장이 없어요.'}</p>
              <p className="muted small">책의 공개 범위를 "전체 공개"로 바꾸면 그 책에서 공개한 문장이 여기에 보여요.</p>
            </div>
          )}
          {feed.map((x) => (
            <QuoteCard
              key={x.id}
              q={x}
              myId={myId}
              onLike={() => quotes.toggleLike(x.id)}
              onComment={(body) => quotes.comment(x.id, body)}
              onDeleteComment={(cid) => quotes.removeComment(x.id, cid)}
              onPerson={() => openPerson(x.owner)}
              onBook={() => (x.owner.id === myId ? onOpenMine(x.readingId) : onOpenBook(x.readingId))}
            />
          ))}
        </div>
      )}

      <div className="readers">
        {list.map((r) => {
          const isF = following.includes(r.id);
          const year = r.items.filter((x) => x.endDate?.startsWith(thisYear)).length;
          return (
            <article key={r.id} className="rcard">
              <div className="rtop">
                <Avatar o={r} />
                <div className="rname">
                  <strong>{r.name}</strong>
                  <span className="muted small">@{r.handle}</span>
                </div>
                <button className={isF ? 'ghost sm' : 'primary sm'} onClick={() => onToggleFollow(r.id)}>
                  {isF ? '팔로우 중' : '팔로우'}
                </button>
              </div>
              {r.bio && <p className="rbio">{r.bio}</p>}
              <button className="mini" onClick={() => onView(r.id)} aria-label={`${r.name}의 책장 보기`}>
                <span className="minirow">
                  {r.items.length === 0 && <span className="muted small nobooks">공개된 책이 아직 없어요</span>}
                  {r.items.slice(0, 10).map((b) => {
                    const s = spineStyle(b);
                    return (
                      <i
                        key={b.id}
                        style={{ background: s.color, width: Math.round(s.width / 4) + 4, height: 38 + (s.height - 170) / 2 }}
                      />
                    );
                  })}
                </span>
                <span className="miniboard" />
              </button>
              <div className="rfoot">
                <span>공개 {r.items.length}권, 올해 <b>{year}권</b></span>
                <SafetyButton who={r} myId={myId} type="user" />
                <button className="link" onClick={() => onView(r.id)}>책장 보기 →</button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
