import { useBack } from '../back';
import { useEscape } from '../useEscape';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Quote, Reading } from '../types';
import { KDC_CLASSES, isDone, todayStr, uid } from '../lib';
import { Toggle, VisibilityPick } from './Toggles';
import QuoteScanner from './QuoteScanner';
import QuotePager from './QuotePager';
import PeriodEdit from './PeriodEdit';
import Progress from './Progress';
import { PUBLIC_NOTICE, THOUGHT_MAX_LEN, publicBlock } from '../quoteRules';
import CharCount from './CharCount';
import SpineImagePick from './SpineImagePick';
import { removeSpineImage } from '../spineImg';
import { askConfirm } from '../confirm';
import { fmtMin } from '../timer';

interface Props {
  reading: Reading;
  onClose: () => void;
  onUpdate: (patch: Partial<Reading>) => void;
  onDelete: () => void;
  readOnly?: boolean; // 다른 사람의 기록을 볼 때
  ownerName?: string;
  showVisibility?: boolean; // 로그인 모드에서만 공개 범위 선택
  onSameBook?: () => void; // 같은 책을 읽은 다른 사람 보기
  onRecommend?: () => void; // 이 책과 함께 읽힌 책
  onAuthor?: () => void; // 이 작가의 다른 책
  onLibrary?: () => void; // 도서관에서 빌릴 수 있는지
  onTimer?: () => void; // 타이머를 켜고 읽기
  minutes?: number; // 타이머로 이 책을 읽은 시간(분)
  readCount?: number; // 같은 책을 책장에 꽂은 횟수(다시 읽은 책이면 2 이상)
}

// 책장에서 꺼내짐(pull) → 표지가 정면으로(cover) → 표지와 속지가 차례로 넘어가며 펼쳐짐(open)
type Stage = 'pull' | 'cover' | 'open';

const COVER_HOLD = 500; // 표지를 보여 주는 시간(ms)
const LEAVES = [0, 1, 2, 3, 4]; // 넘어가는 속지 수 (마지막 장 뒷면이 정보 페이지)

export default function BookViewer({ reading: r, onClose, onUpdate, onDelete, readOnly, ownerName, showVisibility, onSameBook, onRecommend, onAuthor, onLibrary, onTimer, readCount, minutes }: Props) {
  const [stage, setStage] = useState<Stage>('pull');
  const [quote, setQuote] = useState('');
  const [page, setPage] = useState('');
  const [note, setNote] = useState(''); // 내 생각 (선택)
  const [noteOpen, setNoteOpen] = useState(false);
  const [isPublic, setPublic] = useState(false);
  const [onNewPage, setOnNewPage] = useState(true); // 문장 쪽에서 맨 끝의 빈 쪽을 보고 있나
  const [notePublic, setNotePublic] = useState(false);
  const [imgOk, setImgOk] = useState(true);
  const [editPeriod, setEditPeriod] = useState(false);
  const [arrived, setArrived] = useState(false); // 책이 정면까지 다 나왔는지
  const [coverReady, setCoverReady] = useState(!r.cover); // 표지 그림을 다 불러왔는지
  const [scan, setScan] = useState(false);
  const [scanFile, setScanFile] = useState<File | undefined>();
  // 좁은 화면(휴대폰)에서는 두 쪽을 나란히 펼칠 수 없어서 한 쪽씩 보여 준다: 책 정보 ↔ 글귀
  const [side, setSide] = useState<'info' | 'quotes'>('info');
  const swipe = useRef<number | null>(null);
  // 글을 쓰려고 키보드가 올라오면 화면 높이가 줄어, 높이에 맞춘 책이 작아진다.
  // 책 크기는 열 때의 높이로 고정하고, 화면을 돌려 폭이 바뀔 때만 다시 잰다.
  const stageEl = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let w = window.innerWidth;
    const fix = () => stageEl.current?.style.setProperty('--vh0', `${window.innerHeight}px`);
    fix();
    const onResize = () => {
      if (window.innerWidth === w) return; // 높이만 바뀌면 키보드
      w = window.innerWidth;
      fix();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [review, setReview] = useState(r.review ?? '');
  const dirty = review !== (r.review ?? '');
  const saveReview = () => {
    const v = review.trim();
    setReview(v);
    onUpdate({ review: v || undefined });
  };
  // 부모가 다시 그려질 때마다(별점·글귀 저장 등) 새 onClose 가 내려오므로, 펼침 애니메이션은 처음 한 번만 돌도록 ref 로 받는다.
  const close = () => {
    if (!readOnly && dirty) saveReview(); // 저장 버튼을 안 눌러도 닫을 때 쓰던 감상은 저장
    onClose();
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useBack(true, close);
  useEscape(() => closeRef.current()); // 위에 다른 창(도서관 찾기 등)이 있으면 그 창이 먼저 닫힌다

  // 바꾼 내용은 바로바로 저장되지만, 저장했다는 것이 보이도록 '저장' 버튼을 둔다: 누르면 알려 주고 책을 덮는다
  const [saved, setSaved] = useState(false);
  const save = () => {
    (document.activeElement as HTMLElement | null)?.blur();
    if (dirty) saveReview();
    setSaved(true);
  };
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => closeRef.current(), 800);
    return () => clearTimeout(t);
  }, [saved]);

  useEffect(() => {
    const t1 = setTimeout(() => setStage('cover'), 40);
    const t2 = setTimeout(() => setArrived(true), 1040); // .book 이 움직이는 시간(1초)이 끝난 때
    const t3 = setTimeout(() => setCoverReady(true), 4000); // 그림이 너무 늦으면 더 기다리지 않는다
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  // 표지가 정면에 보이고 그림까지 뜬 뒤 0.5초 보여 주고 책장을 넘긴다
  useEffect(() => {
    if (!arrived || !coverReady) return;
    const t = setTimeout(() => setStage('open'), COVER_HOLD);
    return () => clearTimeout(t);
  }, [arrived, coverReady]);

  // 고치는 중인 문장. 새로 쓰는 화면을 그대로 쓰고, 쓰다 만 새 문장은 잠시 치워 둔다
  const [editing, setEditing] = useState<Quote | null>(null);
  const stash = useRef({ quote: '', page: '', note: '', noteOpen: false, isPublic: false, notePublic: false });
  const fill = (v: typeof stash.current) => {
    setQuote(v.quote);
    setPage(v.page);
    setNote(v.note);
    setNoteOpen(v.noteOpen);
    setPublic(v.isPublic);
    setNotePublic(v.notePublic);
  };
  const startEdit = (q: Quote) => {
    stash.current = { quote, page, note, noteOpen, isPublic, notePublic };
    fill({ quote: q.text, page: q.page ? String(q.page) : '', note: q.note ?? '', noteOpen: !!q.note, isPublic: !!q.isPublic, notePublic: !!q.notePublic });
    setEditing(q);
  };
  const endEdit = () => {
    fill(stash.current);
    setEditing(null);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  // 이 문장을 공개할 수 없는 이유 (이미 공개한 문장은 계속 공개할 수 있다)
  const blocked = editing?.isPublic ? '' : publicBlock(r.quotes.filter((x) => x.id !== editing?.id));
  const willPublic = isPublic && !blocked;

  const addQuote = () => {
    const text = quote.trim();
    if (!text) return;
    const thought = note.trim();
    if (editing) {
      const next: Quote = {
        ...editing,
        text,
        page: Number(page) > 0 ? Math.floor(Number(page)) : undefined,
        note: thought || undefined,
        isPublic: willPublic,
        notePublic: !!thought && willPublic && notePublic,
      };
      onUpdate({ quotes: r.quotes.map((x) => (x.id === next.id ? next : x)) });
      endEdit();
      return;
    }
    onUpdate({
      quotes: [
        ...r.quotes,
        {
          id: uid(),
          text,
          page: page ? Number(page) : undefined,
          createdAt: todayStr(),
          isPublic: willPublic,
          note: thought || undefined,
          notePublic: !!thought && willPublic && notePublic,
        },
      ],
    });
    setQuote('');
    setPage('');
    setNote('');
    setNoteOpen(false);
    setPublic(false);
    setNotePublic(false);
    (document.activeElement as HTMLElement | null)?.blur(); // 키보드를 내려 방금 저장한 글귀가 보이게
  };

  const kdcLabel = KDC_CLASSES.find((c) => c.code === r.kdc);

  const done = isDone(r);
  const period = r.endDate
    ? r.startDate ? `${r.startDate} ~ ${r.endDate}` : `${r.endDate}에 다 읽음`
    : r.startDate ? `${r.startDate}부터 읽는 중` : '날짜 없음';

  const info = (
    <>
      <header className="cardhead">
        <h3>{r.title}</h3>
        <p className="by">{r.author}</p>
        {(onSameBook || onRecommend || onAuthor || onLibrary) && !r.isbn.startsWith('manual-') && (
          <p className="samelinks">
            {onSameBook && <button type="button" className="link samelink" onClick={onSameBook} aria-label="이 책을 읽은 사람들">읽은 사람</button>}
            {onRecommend && <button type="button" className="link samelink" onClick={onRecommend}>함께 읽힌 책</button>}
            {onAuthor && r.author && <button type="button" className="link samelink" onClick={onAuthor} aria-label="작가의 다른 책">작가의 책</button>}
            {onLibrary && !done && <button type="button" className="link samelink" onClick={onLibrary} aria-label="도서관에서 찾기">도서관 찾기</button>}
          </p>
        )}
      </header>

      <dl className="facts">
        {ownerName && (
          <div>
            <dt>기록한 사람</dt>
            <dd>{ownerName}</dd>
          </div>
        )}
        <div>
          <dt>읽은 기간</dt>
          <dd>
            {period}
            {!readOnly && !editPeriod && <button className="link periodbtn" onClick={() => setEditPeriod(true)}>날짜 수정</button>}
          </dd>
        </div>
        {editPeriod && (
          <PeriodEdit
            start={r.startDate}
            end={r.endDate ?? ''}
            onCancel={() => setEditPeriod(false)}
            onSave={(startDate, end) => {
              onUpdate({ startDate, endDate: end || undefined });
              setEditPeriod(false);
            }}
          />
        )}
        {minutes ? (
          <div>
            <dt>읽은 시간</dt>
            <dd>{fmtMin(minutes)}</dd>
          </div>
        ) : null}
        {readCount && readCount > 1 ? (
          <div>
            <dt>읽은 횟수</dt>
            <dd>{readCount}번 읽은 책</dd>
          </div>
        ) : null}
        {readOnly ? (
          r.pages ? (
            <div>
              <dt>쪽수</dt>
              <dd>{r.pages}쪽</dd>
            </div>
          ) : null
        ) : (
          <div>
            <dt>쪽수</dt>
            <dd>
              <label className="pagenow">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100000}
                  value={r.pages ?? ''}
                  placeholder="모름"
                  aria-label="전체 쪽수"
                  onChange={(e) => {
                    const n = Math.floor(Number(e.target.value));
                    onUpdate({ pages: n >= 1 ? Math.min(n, 100000) : null });
                  }}
                />
                쪽
              </label>
            </dd>
          </div>
        )}
        {!done && (!readOnly || r.currentPage) && (
          <div>
            <dt>읽은 쪽</dt>
            <dd>
              {readOnly ? (
                `${r.currentPage}쪽`
              ) : (
                <label className="pagenow">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={r.pages ?? undefined}
                    value={r.currentPage ?? ''}
                    placeholder="0"
                    aria-label="지금까지 읽은 쪽"
                    onChange={(e) => {
                      const n = Math.floor(Number(e.target.value));
                      onUpdate({ currentPage: n >= 1 ? Math.min(n, r.pages || 100000) : undefined });
                    }}
                  />
                  쪽까지
                </label>
              )}
            </dd>
          </div>
        )}
        {!done && <Progress current={r.currentPage} total={r.pages} />}
        <div>
          <dt>분류</dt>
          <dd>
            {readOnly ? (
              kdcLabel ? `${kdcLabel.code} ${kdcLabel.name}` : '미분류'
            ) : (
              <select
                className="plainsel"
                value={kdcLabel ? r.kdc : ''}
                onChange={(e) => onUpdate({ kdc: e.target.value || undefined })}
                aria-label="분류"
              >
                <option value="">미분류</option>
                {KDC_CLASSES.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} {c.name}</option>
                ))}
              </select>
            )}
          </dd>
        </div>
        {!readOnly && <SpineImagePick reading={r} />}
        {!readOnly && showVisibility && (
          <div>
            <dt>책 공개</dt>
            <dd>
              <VisibilityPick value={r.visibility ?? 'private'} onChange={(v) => onUpdate({ visibility: v })} />
            </dd>
          </div>
        )}
        {done && (
          <div>
            <dt>별점</dt>
            <dd>
              <div className="stars" role="group" aria-label="별점">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    className={(r.rating ?? 0) >= n ? 'on' : ''}
                    disabled={readOnly}
                    onClick={() => onUpdate({ rating: n })}
                    aria-label={`${n}점`}
                  >
                    {(r.rating ?? 0) >= n ? '★' : '☆'}
                  </button>
                ))}
              </div>
            </dd>
          </div>
        )}
      </dl>

      {done ? (
        readOnly ? (
          <p className="review">{r.review || '남긴 감상이 없습니다.'}</p>
        ) : (
          <div className="memo">
            <textarea
              className="ruled"
              value={review}
              onChange={(e) => setReview(e.target.value)}
              placeholder="감상을 적어 보세요"
              rows={3}
              maxLength={THOUGHT_MAX_LEN}
              aria-label="감상"
            />
            <CharCount text={review} />
          </div>
        )
      ) : readOnly ? (
        <p className="muted">아직 읽는 중입니다.</p>
      ) : (
        <div className="readacts">
          {onTimer && <button type="button" className="ghost" onClick={onTimer}>타이머로 읽기</button>}
          <button className="stamp wide" onClick={() => onUpdate({ endDate: todayStr() })}>
            다 읽었어요
          </button>
        </div>
      )}

      {!readOnly && (
        <div className="bookacts">
          <button className="link danger" onClick={async () => {
            if (!(await askConfirm('이 기록을 삭제할까요?', { ok: '삭제', danger: true }))) return;
            removeSpineImage(r.id);
            onDelete();
          }}>
            기록 삭제
          </button>
          {!editPeriod && (
            <button className="primary savebtn" onClick={save} disabled={saved} aria-live="polite">
              {saved ? '저장했어요 ✓' : '저장'}
            </button>
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="overlay" onClick={close}>
      <div
        ref={stageEl}
        className="stage"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => (swipe.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (swipe.current == null) return;
          const dx = e.changedTouches[0].clientX - swipe.current;
          swipe.current = null;
          if (dx < -60) setSide('quotes');
          else if (dx > 60) setSide('info');
        }}
      >
        <div className={`book ${stage} side-${side}`}>
          {/* 맨 아래: 오른쪽 페이지(글귀) */}
          <div className={`page right ${quote || note ? 'writing' : ''} ${editing ? 'editing' : ''} ${!readOnly ? (onNewPage || editing ? 'noquotes' : 'viewing') : ''}`}>
            <h3>{readOnly ? '수집한 문장' : editing ? '문장 고치기' : '문장 수집'}</h3>
            <QuotePager
              book={r}
              quotes={r.quotes}
              readOnly={readOnly}
              onDelete={(id) => onUpdate({ quotes: r.quotes.filter((x) => x.id !== id) })}
              onChange={(q) => onUpdate({ quotes: r.quotes.map((x) => (x.id === q.id ? q : x)) })}
              shareable={showVisibility}
              bookPrivate={(r.visibility ?? 'private') === 'private'}
              onSwipeBack={() => setSide('info')}
              onNewPage={setOnNewPage}
              onEdit={startEdit}
            />
            {!readOnly && (
              <div className="qadd">
                <textarea
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  placeholder="마음에 든 문장을 적어 보세요"
                  rows={2}
                  className="ruled"
                />
                {/* 글귀를 쓰기 시작하면 나오는 선택 항목들 */}
                <div className="qextra">
                  {noteOpen ? (
                    <>
                      <textarea
                        className="notein"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="이 문장을 읽고 든 생각 (선택)"
                        rows={3}
                        maxLength={THOUGHT_MAX_LEN}
                        aria-label="내 생각"
                        autoFocus
                      />
                      <CharCount text={note} />
                    </>
                  ) : (
                    <button type="button" className="addnote" onClick={() => setNoteOpen(true)}>+ 내 생각 덧붙이기</button>
                  )}
                  {showVisibility && (
                    <div className="toggles">
                      <Toggle label="문장 공개" on={willPublic} onChange={setPublic} disabled={!!blocked} />
                      {note.trim() && <Toggle label="생각 공개" on={willPublic && notePublic} onChange={setNotePublic} disabled={!willPublic} />}
                    </div>
                  )}
                  {showVisibility && quote.trim() && (blocked || willPublic) && <p className="pubhint">{blocked || PUBLIC_NOTICE}</p>}
                  {showVisibility && willPublic && (r.visibility ?? 'private') === 'private' && (
                    <p className="pubhint">책이 비공개라 아직 나만 볼 수 있어요. 책 정보 쪽에서 책 공개를 바꿔 주세요.</p>
                  )}
                </div>
                <div className="qrow">
                  <input type="number" min={1} value={page} onChange={(e) => setPage(e.target.value)} placeholder="쪽" />
                  <button className="iconbtn" onClick={() => fileRef.current?.click()} title="사진에서 문장 가져오기" aria-label="사진에서 문장 가져오기">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.2-2h5.6L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
                      <circle cx="12" cy="13" r="3.5" />
                    </svg>
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      // 휴대폰: 사진첩에서 선택, PC: 파일 탐색기가 열린다
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) {
                        setScanFile(f);
                        setScan(true);
                      }
                    }}
                  />
                  {editing && <button type="button" className="link" onClick={endEdit}>취소</button>}
                  <button className="stamp" onClick={addQuote}>저장</button>
                </div>
              </div>
            )}
          </div>

          {/* 넘어가는 속지들: 먼저 넘어가는 장이 아래, 마지막 장 뒷면이 정보 페이지 */}
          {LEAVES.map((i) => (
            <div key={i} className="leaf" style={{ ['--i' as string]: i } as CSSProperties}>
              <div className="face lf" />
              {i === LEAVES.length - 1 ? (
                <div className="face back page left">{info}</div>
              ) : (
                <div className="face back lb" />
              )}
            </div>
          ))}

          {/* 표지 */}
          <div className="cover">
            <div className="face front">
              {imgOk && r.cover ? (
                <img
                  src={r.cover}
                  alt={r.title}
                  onLoad={() => setCoverReady(true)}
                  onError={() => {
                    setImgOk(false);
                    setCoverReady(true);
                  }}
                />
              ) : (
                <div className="nocover">
                  <strong>{r.title}</strong>
                  <span>{r.author}</span>
                </div>
              )}
            </div>
            <div className="face back endpaper" />
          </div>
        </div>
        {scan && (
          <QuoteScanner
            initialFile={scanFile}
            onClose={() => setScan(false)}
            onUse={(t) => {
              setQuote((q) => (q ? `${q} ${t}` : t));
              setScan(false);
            }}
          />
        )}
      </div>
      <button className="close" onClick={close} aria-label="닫기">×</button>
      <div className="sides" role="group" aria-label="보는 쪽" onClick={(e) => e.stopPropagation()}>
        <button className={side === 'info' ? 'on' : ''} onClick={() => setSide('info')}>책 정보</button>
        <button className={side === 'quotes' ? 'on' : ''} onClick={() => setSide('quotes')}>
          문장 수집{r.quotes.length > 0 ? ` ${r.quotes.length}` : ''}
        </button>
      </div>
    </div>
  );
}
