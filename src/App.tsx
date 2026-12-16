import { useBack } from './back';
import { useBadge } from './badge';
import { useEffect, useState } from 'react';
import { useReadings } from './store';
import { useExplore } from './community';
import { useFeed } from './feed';
import { useLikedQuotes, useMessages, usePublicQuotes } from './social';
import { useProfile } from './profile';
import { fetchFollowCounts, type Owner } from './db';
import { signOut, useAuth, type Me } from './auth';
import { loadBlocks, useBlockVersion } from './blocks';
import { pendingInvite } from './invite';
import Landing from './components/Landing';
import TabIcon from './components/TabIcon';
import Today from './components/Today';
import ThemeToggle from './components/ThemeToggle';
import Notifications from './components/Notifications';
import NextMeetingCard from './components/NextMeetingCard';
import InstallHint from './components/InstallHint';
import { useNotifications, type Noti } from './notifications';
import Shelf from './components/Shelf';
import Summary from './components/Summary';
import ShelfSearch from './components/ShelfSearch';
import WishList from './components/WishList';
import { useWishes, type Wish } from './wishes';
import { lookupIsbn, todayStr, uid } from './lib';
import Calendar from './components/Calendar';
import Explore from './components/Explore';
import Feed from './components/Feed';
import Messages from './components/Messages';
import ProfileDialog from './components/ProfileDialog';
import FollowList, { type FollowKind } from './components/FollowList';
import Wrapped, { type SocialStats } from './components/Wrapped';
import BookViewer from './components/BookViewer';
import SameBook from './components/SameBook';
import LibraryFinder from './components/LibraryFinder';
import Recommend from './components/Recommend';
import AuthorBooks from './components/AuthorBooks';
import TimerDialog, { TimerChip } from './components/TimerDialog';
import { HabitCard } from './components/Habit';
import TrinketShelf from './components/TrinketShelf';
import { habitOf, usePages } from './habit';
import { minutesFor, useTimer } from './timer';
import RecommendTab from './components/RecommendTab';
import Clubs from './components/Clubs';
import { libraryAvailable, type LibBook } from './library';
import AddBookDialog from './components/AddBookDialog';
import { ConfirmHost } from './confirm';
import Skeleton from './components/Skeleton';

type Tab = 'noti' | 'dm' | 'today' | 'shelf' | 'calendar' | 'explore' | 'wrapped' | 'recommend' | 'clubs';

export default function App() {
  const { me, ready, enabled } = useAuth();
  const blockVer = useBlockVersion();
  // 차단 목록을 먼저 읽어 둬야 각 목록이 처음부터 걸러져서 나온다
  const [blocksFor, setBlocksFor] = useState<string | null>(null);
  const uidNow = me?.id ?? null;
  useEffect(() => {
    let live = true;
    loadBlocks(uidNow).finally(() => live && setBlocksFor(uidNow ?? 'local'));
    return () => {
      live = false;
    };
  }, [uidNow]);
  if (!ready || blocksFor !== (uidNow ?? 'local')) return <div className="boot" aria-busy="true" />;
  if (enabled && !me) return <Landing />;
  // key: 계정이 바뀌거나 차단을 바꾸면 화면 상태를 새로 시작
  return <Main key={`${me?.id ?? 'local'}:${blockVer}`} me={me} />;
}

function Main({ me }: { me: Me | null }) {
  const { items, add, update, remove, loading, error, clearError } = useReadings(me);
  // 모임 참여 링크로 들어오면 바로 그 모임으로
  const [invite, setInvite] = useState(() => (me ? pendingInvite() : null));
  const [tab, setTab] = useState<Tab>(invite ? 'clubs' : 'today');
  const explore = useExplore(me, tab === 'explore');
  const [open, setOpen] = useState<{ id: string; mine: boolean } | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [same, setSame] = useState<{ isbn: string; title: string } | null>(null);
  const [libFind, setLibFind] = useState<{ isbn: string; title: string } | null>(null);
  const [rec, setRec] = useState<{ isbn: string; title: string } | null>(null);
  const [authorOf, setAuthorOf] = useState<{ author: string; isbn: string } | null>(null);
  const timer = useTimer(me?.id ?? null);
  const pageLog = usePages(me?.id ?? null);
  const habit = habitOf(timer.log, pageLog.pages);
  // 읽은 쪽이 바뀌면 오늘 늘어난 만큼을 따로 적어 둔다 (오늘의 목표에 씀)
  const saveReading: typeof update = (id, patch) => {
    if ('currentPage' in patch) pageLog.record(id, items.find((r) => r.id === id)?.currentPage, patch.currentPage);
    return update(id, patch);
  };
  const [timerOpen, setTimerOpen] = useState(false);
  const [viewingPerson, setViewingPerson] = useState<Owner | null>(null);
  const [adding, setAdding] = useState<{ start?: string; end?: string; wish?: boolean } | null>(null);
  const wishes = useWishes(me?.id ?? null);
  const [shelfView, setShelfView] = useState<'books' | 'wish'>('books');
  const social = !!me;
  const [follow, setFollow] = useState<{ followers: number; following: number } | null>(null);
  useEffect(() => {
    if (tab === 'wrapped' && me) fetchFollowCounts(me.id).then(setFollow).catch(console.error);
  }, [tab, me]);
  const socialStats: SocialStats | null = me && follow ? { ...follow, shared: items.filter((r) => r.visibility && r.visibility !== 'private').length } : null;
  const { profile, loaded, save } = useProfile(me);
  const myName: Owner = {
    id: me?.id ?? '',
    handle: profile?.handle ?? '',
    name: profile?.name || me?.name || '독서가',
    avatar: profile?.avatar ?? me?.avatar,
  };
  const feed = useFeed(me, tab === 'explore', myName);
  const quotes = usePublicQuotes(me, tab === 'explore', myName);
  const dm = useMessages(me);
  const noti = useNotifications(me?.id ?? null);
  useBadge(me && noti.ready ? noti.unread + dm.unread : null, () => {
    noti.load();
    dm.load();
  });
  const liked = useLikedQuotes(me, tab === 'today');
  const [chatWith, setChatWith] = useState<Owner | null>(null);
  const [editing, setEditing] = useState(false);
  const [followList, setFollowList] = useState<FollowKind | null>(null);
  const [skipped, setSkipped] = useState(false);
  // 처음 로그인하면 ID 정하기 (나중에 가능)
  const needId = loaded && !!profile && !profile.handleSet && !skipped;

  const feedHit = open && !open.mine ? feed.items.find((f) => f.reading.id === open.id) : undefined;
  const owner = open && !open.mine ? explore.readers.find((r) => r.items.some((i) => i.id === open.id)) : undefined;
  const opened = open
    ? open.mine
      ? items.find((r) => r.id === open.id)
      : owner?.items.find((i) => i.id === open.id) ?? feedHit?.reading
    : undefined;

  const openMine = (id: string) => setOpen({ id, mine: true });

  // 정보나루에서 고른 책은 표지·쪽수를 우리 쪽 책 검색으로 채워 담는다(정보나루 표지는 저장하지 않는다)
  const wishFromHit = async (b: LibBook) => {
    let w: Wish = { isbn: b.isbn, title: b.title, author: b.author, cover: '', pages: null };
    try {
      const r = await lookupIsbn(b.isbn);
      if (r.ok) w = { isbn: b.isbn, title: r.book.title || b.title, author: r.book.author || b.author, cover: r.book.cover, pages: r.book.pages, kdc: r.book.kdc || undefined };
    } catch {
      // 못 찾아도 제목과 저자는 담는다
    }
    wishes.add(w);
  };

  // 읽고 싶은 책을 읽기 시작하면 책장으로 옮긴다
  const startWish = (w: Wish) => {
    const id = uid();
    add({ ...w, id, visibility: social ? 'private' : undefined, startDate: todayStr(), quotes: [] });
    wishes.remove(w.isbn);
    setShelfView('books');
    openMine(id);
  };

  const go = (t: Tab) => {
    setTab(t);
    if (t === 'explore') setViewing(null);
    if (t === 'dm') setChatWith(null);
    window.scrollTo(0, 0);
  };
  // 직접 바꾼 사진이 있으면 그것, 프로필을 읽기 전에는 구글 사진
  const myPhoto = profile ? profile.avatar : me?.avatar;

  // 알림·오늘 화면에서 모임으로 바로 가기
  const openClub = (id: string) => {
    setInvite(id);
    go('clubs');
  };
  const openNoti = (n: Noti) => {
    if (n.clubId) return openClub(n.clubId);
    const mine = n.readingId ?? items.find((r) => r.quotes.some((q) => q.id === n.quoteId))?.id;
    if (mine && items.some((r) => r.id === mine)) return openMine(mine);
    if (n.type === 'follow') {
      go('explore');
      setViewing(n.actor.id);
      setViewingPerson(n.actor);
    }
  };

  // 다른 탭에서 뒤로가기를 누르면 첫 화면(오늘)으로
  useBack(tab !== 'today', () => go('today'), true);
  // 내 것(책장·달력·결산·읽고 싶은 책)은 '내 서재', 사람들과 함께 쓰는 것(함께 읽기·추천)은 '공용 서재'에 둔다
  const inShelf = tab === 'shelf' || tab === 'calendar' || tab === 'wrapped';
  const inNext = tab === 'recommend' || tab === 'clubs';
  const subButton = (label: string, on: boolean, open: () => void) => (
    <button aria-pressed={on} onClick={open}>{label}</button>
  );
  const openShelf = (view: 'books' | 'wish') => {
    setShelfView(view);
    go('shelf');
  };
  const tabButton = (id: Tab | 'next', label: string, on = tab === id, open: () => void = () => go(id as Tab)) => (
    <button className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={open}>
      <TabIcon name={id} />
      <span>{label}</span>
    </button>
  );

  return (
    <div className="app">
      <a className="skip" href="#main">본문으로 건너뛰기</a>
      {/* 상단에는 나(ID), 알림, 메시지만. 화면 이동은 메뉴에서 한다 */}
      <header className="top">
        {me ? (
          <button className="mebtn" onClick={() => setEditing(true)} title="프로필과 설정">
            <span className="avatar">
              {myPhoto ? <img src={myPhoto} alt="" referrerPolicy="no-referrer" /> : (profile?.name ?? me.name)[0]}
            </span>
            <span className="mename">{profile?.handleSet ? `@${profile.handle}` : myName.name}</span>
          </button>
        ) : (
          <h1>읽은 책장</h1>
        )}
        {me && <h1 className="sr-only">읽은 책장</h1>}
        {/* 휴대폰에서는 화면 아래 고정 메뉴바가 된다. 가운데가 책 등록 */}
        <nav className="tabs" aria-label="메뉴">
          {tabButton('today', '오늘')}
          {tabButton('shelf', '내 서재', inShelf, () => openShelf('books'))}
          <button className="navadd" onClick={() => setAdding({})}>
            <TabIcon name="add" />
            <span>책 등록</span>
          </button>
          {social && tabButton('explore', '둘러보기')}
          {social && tabButton('next', '공용 서재', inNext, () => go('clubs'))}
        </nav>
        <button className="primary addbtn" onClick={() => setAdding({})}>+ 책 등록</button>
        {me && (
          <>
            <button className={`headwrap headdm ${tab === 'noti' ? 'on' : ''}`} onClick={() => go('noti')}>
              <TabIcon name="noti" />
              <span>알림{noti.unread > 0 ? `, 안 읽음 ${noti.unread}개` : ''}</span>
              {noti.unread > 0 && <b aria-hidden="true">{noti.unread > 99 ? '99+' : noti.unread}</b>}
            </button>
            <button className={`headwrap headdm ${tab === 'dm' ? 'on' : ''}`} onClick={() => go('dm')}>
              <TabIcon name="dm" />
              <span>메시지{dm.unread > 0 ? `, 안 읽음 ${dm.unread}개` : ''}</span>
              {dm.unread > 0 && <b aria-hidden="true">{dm.unread > 99 ? '99+' : dm.unread}</b>}
            </button>
            {/* 프로필을 못 읽으면 설정 창이 열리지 않으므로 여기서 로그아웃할 수 있게 */}
            {loaded && !profile && <button className="link" onClick={signOut}>로그아웃</button>}
          </>
        )}
        {/* 낮/밤 전환은 메시지 바로 옆에 둔다 */}
        <ThemeToggle />
      </header>
      {!me && <p className="localnote">로그인이 설정되지 않아 이 브라우저에만 저장되는 로컬 모드예요.</p>}
      {error && (
        <div className="errbar" role="alert">
          {error} <button className="link" onClick={clearError}>닫기</button>
        </div>
      )}

      <main id="main" tabIndex={-1}>
        {inShelf && (
          <nav className="sections subnav" aria-label="내 서재">
            {subButton('책장', tab === 'shelf' && shelfView === 'books', () => openShelf('books'))}
            {subButton('달력', tab === 'calendar', () => go('calendar'))}
            {subButton('결산', tab === 'wrapped', () => go('wrapped'))}
            {subButton(`읽고 싶은 책${wishes.items.length > 0 ? ` ${wishes.items.length}` : ''}`, tab === 'shelf' && shelfView === 'wish', () => openShelf('wish'))}
          </nav>
        )}
        {inNext && (
          <nav className="sections subnav" aria-label="공용 서재">
            {subButton('함께 읽기', tab === 'clubs', () => go('clubs'))}
            {subButton('추천', tab === 'recommend', () => go('recommend'))}
          </nav>
        )}
        {inNext && <p className="tabnote">{tab === 'clubs' ? '같은 책을 함께 읽는 모임을 만들거나 참여해요.' : '도서관 대출 기록으로 다음에 읽을 책을 찾아요.'}</p>}
        {tab !== 'explore' && tab !== 'clubs' && tab !== 'recommend' && loading && <Skeleton rows={4} thumb label="책장을 불러오는 중" />}
        {tab === 'today' && !loading && me && <NextMeetingCard onOpen={openClub} />}
        {tab === 'noti' && me && <Notifications noti={noti} onOpen={openNoti} />}
        {tab === 'today' && !loading && (
          <Today
            items={items}
            liked={liked.items}
            likedReady={liked.ready}
            onOpen={openMine}
            onAdd={() => setAdding({})}
            onShelf={() => openShelf('books')}
            onPerson={(o) => {
              go('explore');
              setViewing(o.id);
              setViewingPerson(o);
            }}
          />
        )}
        {/* 설치 안내는 오늘의 문장보다 아래에 */}
        {tab === 'today' && !loading && items.length > 0 && <HabitCard habit={habit} running={timer.st.running} onTimer={() => setTimerOpen(true)} />}
        {tab === 'today' && !loading && <InstallHint />}
        {tab === 'shelf' && !loading && (
          <>
            {shelfView === 'wish' ? (
              <WishList items={wishes.items} error={wishes.error} onFind={() => setAdding({ wish: true })} onStart={startWish} onRemove={wishes.remove} onLibrary={(w) => setLibFind({ isbn: w.isbn, title: w.title })} />
            ) : items.length === 0 ? (
              <Shelf items={items} onOpen={openMine} onAdd={() => setAdding({})} />
            ) : (
              <ShelfSearch items={items} onOpen={openMine}>
                {(searchButton) => (
                  <>
                    <Summary items={items} onOpen={openMine} uid={me?.id ?? null} searchButton={searchButton} />
                    <TrinketShelf items={items} total={habit.total} who={me?.id ?? null} onOpen={openMine} onAdd={() => setAdding({})} />
                  </>
                )}
              </ShelfSearch>
            )}
          </>
        )}
        {tab === 'calendar' && !loading && (
          <Calendar items={items} sessions={timer.log} onOpen={openMine} onRegister={(start, end) => setAdding({ start, end })} />
        )}
        {tab === 'wrapped' && !loading && <Wrapped items={items} sessions={timer.log} social={socialStats} />}
        {tab === 'recommend' && !loading && me && <RecommendTab items={items} wished={wishes.items.map((w) => w.isbn)} onWish={wishFromHit} onLibrary={(isbn, title) => setLibFind({ isbn, title })} />}
        {tab === 'clubs' && me && (
          <Clubs myId={me.id} shelf={{ items, loading, add, update, open: openMine }} invite={invite} onInviteUsed={() => setInvite(null)} />
        )}
        {tab === 'explore' && (
          <Explore
            readers={explore.readers}
            following={explore.following}
            loading={explore.loading}
            error={explore.error}
            onToggleFollow={explore.toggleFollow}
            search={explore.search}
            viewing={viewing}
            person={viewingPerson}
            onView={setViewing}
            onOpenBook={(id) => setOpen({ id, mine: false })}
            quotes={quotes}
            myId={me?.id ?? ''}
            onMyShelf={() => openShelf('books')}
            onOpenMine={openMine}
            onFollowList={setFollowList}
            renderFeed={(goQuotes) => (
              <Feed
                items={feed.items}
                followingCount={feed.followingCount}
                loading={feed.loading}
                error={feed.error}
                myId={me?.id ?? ''}
                onLike={feed.toggleLike}
                onComment={feed.comment}
                onDeleteComment={feed.removeComment}
                onOpenBook={(id, mine) => setOpen({ id, mine })}
                onExplore={goQuotes}
              />
            )}
            onMessage={(to) => {
              go('dm');
              setChatWith(to);
            }}
          />
        )}
        {tab === 'dm' && me && (
          <Messages
            myId={me?.id ?? ''}
            dm={dm}
            partner={chatWith}
            onOpen={setChatWith}
            onPerson={(o) => {
              go('explore');
              setViewing(o.id);
              setViewingPerson(o);
            }}
            onExplore={() => go('explore')}
          />
        )}
      </main>

      {opened && open && (
        <BookViewer
          key={opened.id}
          reading={opened}
          readOnly={!open.mine}
          ownerName={owner?.name ?? feedHit?.owner.name}
          showVisibility={social}
          onSameBook={social ? () => setSame({ isbn: opened.isbn, title: opened.title }) : undefined}
          onRecommend={social ? () => setRec({ isbn: opened.isbn, title: opened.title }) : undefined}
          onAuthor={() => setAuthorOf({ author: opened.author, isbn: opened.isbn })}
          onLibrary={libraryAvailable ? () => setLibFind({ isbn: opened.isbn, title: opened.title }) : undefined}
          onTimer={open.mine ? () => { timer.setBook(opened.id); setTimerOpen(true); } : undefined}
          minutes={open.mine ? minutesFor(timer.log, opened.id) : undefined}
          readCount={open.mine ? items.filter((x) => x.isbn === opened.isbn && !opened.isbn.startsWith('manual-')).length : undefined}
          onClose={() => setOpen(null)}
          onUpdate={(patch) => open.mine && saveReading(opened.id, patch)}
          onDelete={() => {
            if (!open.mine) return;
            remove(opened.id);
            setOpen(null);
          }}
        />
      )}

      {authorOf && (
        <AuthorBooks
          author={authorOf.author}
          isbn={authorOf.isbn}
          items={items}
          wished={wishes.items.map((w) => w.isbn)}
          onWish={wishFromHit}
          onLibrary={(isbn, title) => setLibFind({ isbn, title })}
          onOpenMine={(id) => {
            setAuthorOf(null);
            openMine(id);
          }}
          onClose={() => setAuthorOf(null)}
        />
      )}
      {libFind && <LibraryFinder isbn={libFind.isbn} title={libFind.title} onClose={() => setLibFind(null)} />}
      {rec && (
        <Recommend isbn={rec.isbn} title={rec.title} items={items} wished={wishes.items.map((w) => w.isbn)} onWish={wishFromHit} onLibrary={(isbn, title) => setLibFind({ isbn, title })} onClose={() => setRec(null)} />
      )}

      {same && me && (
        <SameBook
          isbn={same.isbn}
          title={same.title}
          myId={me.id}
          onClose={() => setSame(null)}
          onPerson={(o) => {
            setSame(null);
            setOpen(null);
            go('explore');
            setViewing(o.id);
            setViewingPerson(o);
          }}
        />
      )}

      {profile && (needId || editing) && (
        <ProfileDialog
          profile={profile}
          readings={items}
          first={needId}
          onSave={save}
          onSignOut={signOut}
          onFollowList={(kind) => {
            setEditing(false);
            setSkipped(true);
            setFollowList(kind);
          }}
          onClose={() => {
            setEditing(false);
            setSkipped(true);
          }}
        />
      )}

      {me && followList && (
        <FollowList
          myId={me.id}
          kind={followList}
          onClose={() => setFollowList(null)}
          onChanged={explore.reload}
          onPerson={(o) => {
            setFollowList(null);
            go('explore');
            setViewing(o.id);
            setViewingPerson(o);
          }}
        />
      )}

      {adding && (
        <AddBookDialog
          initialStart={adding.start}
          initialEnd={adding.end}
          showVisibility={social}
          wishing={adding.wish}
          existing={items}
          onWish={(w) => {
            wishes.add(w);
            setAdding(null);
            setShelfView('wish');
            go('shelf');
          }}
          onCancel={() => setAdding(null)}
          onSave={(r) => {
            add(r);
            setAdding(null);
            openMine(r.id);
          }}
        />
      )}
      {timerOpen && <TimerDialog timer={timer} items={items} streak={habit.streak} onPage={(id, page) => saveReading(id, { currentPage: page })} onClose={() => setTimerOpen(false)} />}
      {!timerOpen && <TimerChip timer={timer} onOpen={() => setTimerOpen(true)} />}
      <ConfirmHost />
    </div>
  );
}
