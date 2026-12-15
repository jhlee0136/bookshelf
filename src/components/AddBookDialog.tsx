import { useBack } from '../back';
import { useEscape } from '../useEscape';
import { useRef, useState } from 'react';
import type { Reading, Visibility } from '../types';
import { VisibilityPick } from './Toggles';
import { KDC_CLASSES, lookupIsbn, todayStr, uid, type BookHit } from '../lib';
import { BookHits, useBookSearch } from './BookSearch';
import type { Wish } from '../wishes';
import BarcodeScanner from './BarcodeScanner';

interface Props {
  initialStart?: string;
  initialEnd?: string;
  onCancel: () => void;
  onSave: (r: Reading) => void;
  showVisibility?: boolean;
  onWish?: (w: Wish) => void; // 있으면 '읽고 싶은 책에 담기'를 고를 수 있다
  wishing?: boolean; // 읽고 싶은 책 목록에서 열었을 때
  existing?: Reading[]; // 내 책장. 같은 책을 또 꽂으려는지 알아보는 데 쓴다
}

export default function AddBookDialog({ initialStart, initialEnd, onCancel, onSave, showVisibility, onWish, wishing, existing = [] }: Props) {
  useBack(true, onCancel);
  useEscape(onCancel);
  const [query, setQuery] = useState(''); // 제목·작가·출판사 또는 ISBN
  const [picked, setPicked] = useState(''); // 검색 결과에서 고른 책의 ISBN
  const search = useBookSearch();
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [pages, setPages] = useState('');
  const [start, setStart] = useState(initialStart ?? '');
  const [end, setEnd] = useState(initialEnd ?? '');
  const [status, setStatus] = useState<'idle' | 'loading' | 'not_found' | 'no_key' | 'error'>('idle');
  const [cover, setCover] = useState('');
  const [kdc, setKdc] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [coverOk, setCoverOk] = useState(true);
  const [scanning, setScanning] = useState(false);

  // 숫자(와 -)로만 된 10·13자리는 ISBN, 나머지는 검색어로 본다
  const digits = /^[\d\s-]+x?$/i.test(query.trim()) ? query.replace(/[^0-9X]/gi, '') : '';
  const typedIsbn = digits.length === 13 || digits.length === 10 ? digits : '';
  // 검색되지 않는 책(동인지, 옛 책, 외서)은 제목만 적어도 꽂을 수 있게, 임시 번호를 붙인다
  const manualId = useRef(`manual-${uid()}`);
  const isbn = typedIsbn || picked || (title.trim() ? manualId.current : '');
  const manual = isbn === manualId.current;

  const fill = async (code: string, hit?: BookHit) => {
    setStatus('loading');
    setCoverOk(true);
    const r = await lookupIsbn(code);
    if (r.ok) {
      setTitle(r.book.title);
      setAuthor(r.book.author);
      setPages(r.book.pages ? String(r.book.pages) : '');
      setCover(r.book.cover);
      setKdc(r.book.kdc);
      setStatus('idle');
    } else if (hit) {
      setStatus('idle'); // 목록에서 이미 채운 정보를 그대로 쓴다
    } else {
      setCover('');
      setStatus(r.reason);
    }
  };

  const find = async () => {
    if (!query.trim()) return;
    search.clear();
    if (typedIsbn) return fill(typedIsbn);
    setStatus('loading');
    const r = await search.search(query.trim());
    if (r) setStatus(r.ok ? 'idle' : r.reason);
  };

  const choose = (h: BookHit) => {
    search.clear();
    setPicked(h.isbn);
    setTitle(h.title);
    setAuthor(h.author);
    setPages('');
    setKdc('');
    setCover(h.cover);
    fill(h.isbn, h);
  };

  // 같은 책(ISBN)이 이미 책장에 있으면 알려 준다. 다시 읽는 책이면 그대로 꽂을 수 있다
  const dups = manual || !isbn ? [] : existing.filter((r) => r.isbn === isbn);
  const dupNote = (() => {
    if (dups.length === 0) return '';
    const last = [...dups].sort((a, z) => (z.endDate || z.startDate).localeCompare(a.endDate || a.startDate))[0];
    const times = dups.length > 1 ? `${dups.length}번 꽂혀 있고, ` : '';
    const when = !last.startDate && !last.endDate ? '날짜 없이 꽂혀 있어요' : last.endDate ? `마지막으로 ${last.endDate}에 다 읽었어요` : `${last.startDate}부터 읽는 중이에요`;
    return wishing ? `이미 책장에 있는 책이에요. ${times}${when}.` : `이미 책장에 있는 책이에요. ${times}${when}. 다시 읽는 거라면 그대로 꽂아 주세요.`;
  })();

  const canSave = isbn && title.trim() && (!start || !end || end >= start);
  const canWish = !!(isbn && title.trim());
  const wish = () =>
    onWish?.({ isbn, title: title.trim(), author: author.trim(), cover, pages: pages ? Number(pages) : null, kdc: kdc || undefined });

  return (
    <div className="overlay" onClick={onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={wishing ? '읽고 싶은 책 담기' : '책 등록'}
        className="dialog addbook"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (wishing) {
            if (canWish) wish();
            return;
          }
          if (!canSave) return;
          onSave({
            id: uid(),
            isbn,
            title: title.trim(),
            author: author.trim(),
            pages: pages ? Number(pages) : null,
            cover,
            kdc: kdc || undefined,
            visibility: showVisibility ? visibility : undefined,
            startDate: start,
            endDate: end || undefined,
            quotes: [],
          });
        }}
      >
        <h2>{wishing ? '읽고 싶은 책 담기' : '책 등록'}</h2>

        <div className="findbook">
          <button type="button" className="ghost scanbtn" onClick={() => setScanning(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V4h4M17 4h4v3M21 17v3h-4M7 20H3v-3M7 8v8M10.5 8v8M13.5 8v8M17 8v8" /></svg>
            바코드로 찾기
          </button>
          <div className="inline">
            <input
              autoFocus
              aria-label="제목, 작가, 출판사 또는 ISBN"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setStatus('idle'); }}
              onKeyDown={(e) => {
                // Enter 는 저장이 아니라 검색. 한글 조합 중의 Enter 는 넘긴다
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                e.preventDefault();
                (e.target as HTMLInputElement).blur();
                find();
              }}
              placeholder="제목, 작가, 출판사, ISBN"
              enterKeyHint="search"
            />
            <button type="button" className="ghost" disabled={!query.trim() || status === 'loading'} onClick={() => find()}>
              {status === 'loading' ? '찾는 중…' : '찾기'}
            </button>
          </div>
        </div>

        {scanning && (
          <BarcodeScanner
            onClose={() => setScanning(false)}
            onFound={(code) => {
              setScanning(false);
              search.clear();
              setPicked('');
              setQuery(code);
              fill(code);
            }}
          />
        )}

        {search.hits?.length === 0 && !search.more && <p className="warn">검색 결과가 없어요. 검색어를 줄여서 다시 찾아 보세요.</p>}
        <BookHits search={search} onChoose={choose} />

        {dupNote && <p className="dupnote" role="status">{dupNote}</p>}
        {status === 'not_found' && <p className="warn">책 정보를 찾지 못했어요. 직접 입력해 주세요.</p>}
        {status === 'no_key' && <p className="warn">도서 API 키가 설정되지 않았어요. 직접 입력해 주세요.</p>}
        {status === 'error' && <p className="warn">조회 중 문제가 생겼어요. 잠시 후 다시 시도하거나 직접 입력해 주세요.</p>}

        <div className="preview">
          <div className="thumb">
            {cover && coverOk ? <img src={cover} alt="" onError={() => setCoverOk(false)} /> : <span>표지</span>}
          </div>
          <div className="fields">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="제목" aria-label="제목" />
            <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="저자" aria-label="저자" />
            <div className="meta">
              <input value={pages} onChange={(e) => setPages(e.target.value)} placeholder="쪽수" aria-label="쪽수" type="number" min={1} />
              <select value={kdc} onChange={(e) => setKdc(e.target.value)} aria-label="분류">
                <option value="">분류</option>
                {KDC_CLASSES.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} {c.name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {!wishing && (<>
        <div className="dates">
          <label>
            읽기 시작한 날
            <input type="date" value={start} max={end || undefined} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>
            다 읽은 날
            <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
        <div className="datehelp">
          <p>
            {!start && !end
              ? '날짜를 비워 두면 예전에 읽은 책으로 꽂혀요. 달력에는 보이지 않아요.'
              : start && !end
                ? '다 읽은 날을 비워 두면 읽는 중으로 꽂혀요.'
                : !start
                  ? '다 읽은 날 하루만 달력에 보여요.'
                  : '이 기간이 달력에 보여요.'}
          </p>
          {!start && !end ? (
            <button type="button" onClick={() => setStart(todayStr())}>오늘부터 읽기</button>
          ) : (
            // 아이폰은 날짜 칸을 누르기만 해도 오늘이 들어가서, 한 번에 비우는 버튼이 필요하다
            <button type="button" onClick={() => { setStart(''); setEnd(''); }}>날짜 지우기</button>
          )}
        </div>

        {showVisibility && (
          <div className="visfield">
            <span>책 공개</span>
            <VisibilityPick value={visibility} onChange={setVisibility} />
          </div>
        )}
        </>)}

        {(() => {
          const bad = !!(start && end && end < start);
          const hint = bad
            ? '다 읽은 날이 읽기 시작한 날보다 빨라요. 날짜를 확인해 주세요.'
            : !isbn
              ? '위 검색창에서 책을 찾아 고르거나, 아래에 제목을 직접 입력해 주세요.'
              : manual
                ? '검색되지 않는 책이라 입력한 정보 그대로 꽂혀요. 표지는 비어 있어요.'
                : '';
          return <p className="formhint" role="status">{hint}</p>;
        })()}
        <div className="actions">
          <button type="button" className="link" onClick={onCancel}>취소</button>
          {!wishing && onWish && (
            <button type="button" className="ghost wishadd" disabled={!canWish} onClick={wish}>
              읽고 싶은 책에 담기
            </button>
          )}
          <button type="submit" className="primary" disabled={wishing ? !canWish : !canSave}>{wishing ? '담기' : dups.length > 0 ? '다시 읽기로 꽂기' : '책장에 꽂기'}</button>
        </div>
      </form>
    </div>
  );
}
