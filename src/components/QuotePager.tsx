import { useEffect, useRef, useState } from 'react';
import type { Quote } from '../types';
import { Toggle } from './Toggles';
import ShareCard from './ShareCard';
import { PUBLIC_MAX_LEN, PUBLIC_NOTICE, THOUGHT_MAX_LEN, publicBlock } from '../quoteRules';
import CharCount from './CharCount';
import { askConfirm } from '../confirm';

interface Props {
  quotes: Quote[];
  book: { title: string; author: string }; // 문장 카드에 적는다
  readOnly?: boolean;
  onDelete: (id: string) => void;
  onChange: (q: Quote) => void;
  shareable?: boolean; // 로그인 모드에서만 공개 토글
  bookPrivate?: boolean;
  onSwipeBack: () => void; // 첫 글귀에서 더 뒤로 넘기면 (휴대폰) 책 정보 쪽으로
  onNewPage?: (isNew: boolean) => void; // 맨 끝의 빈 쪽(새 문장 쓰는 쪽)에 있는지 알린다
}

// 글귀를 한 쪽에 하나씩 보여 주고, 책장을 넘기듯 앞뒤로 넘겨 읽는다.
export default function QuotePager({ book, quotes, readOnly, onDelete, onChange, shareable, bookPrivate, onSwipeBack, onNewPage }: Props) {
  const [editing, setEditing] = useState<string | null>(null); // 고치는 중인 문장
  const [draft, setDraft] = useState({ text: '', page: '', note: '' });
  const [index, setIndex] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [dir, setDir] = useState<'next' | 'prev'>('next');
  const count = useRef(quotes.length);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // 새 글귀를 저장하면 그 쪽으로 넘어간다
  useEffect(() => {
    if (quotes.length > count.current) {
      setDir('next');
      setIndex(quotes.length - 1);
    }
    count.current = quotes.length;
  }, [quotes.length]);

  // 문장을 더할 때는 맨 끝의 빈 쪽으로 넘겨서 쓴다 (읽기만 할 때는 빈 쪽이 없다)
  const total = readOnly ? quotes.length : quotes.length + 1;
  const i = Math.max(0, Math.min(index, total - 1));
  const q = quotes[i];
  const onNew = !readOnly && i >= quotes.length;
  useEffect(() => onNewPage?.(onNew), [onNew]); // eslint-disable-line react-hooks/exhaustive-deps
  const blocked = q && !q.isPublic ? publicBlock(q.text, quotes.filter((x) => x.id !== q.id)) : '';
  // 공개한 문장을 길게 고치면 비공개로 바뀐다
  const tooLong = !!q?.isPublic && draft.text.trim().length > PUBLIC_MAX_LEN && draft.text.trim() !== q.text;

  const go = (n: number) => {
    if (n < 0 || n >= total) return;
    setDir(n > i ? 'next' : 'prev');
    setIndex(n);
  };

  return (
    <>
      <div
        className="pager"
        onTouchStart={(e) => {
          e.stopPropagation();
          touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          e.stopPropagation();
          if (!touch.current) return;
          const dx = e.changedTouches[0].clientX - touch.current.x;
          const dy = e.changedTouches[0].clientY - touch.current.y;
          touch.current = null;
          if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx)) return;
          if (dx < 0) go(i + 1);
          else if (i > 0) go(i - 1);
          else onSwipeBack();
        }}
      >
        {!q ? (
          readOnly ? <p className="muted">아직 수집한 문장이 없습니다.</p> : null
        ) : (
          <article key={q.id} className={`qleaf ${dir}`}>
            {editing === q.id ? (
              <div className="noteedit">
                <textarea
                  className="notein"
                  value={draft.text}
                  onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
                  rows={4}
                  aria-label="문장"
                  autoFocus
                />
                <textarea
                  className="notein"
                  value={draft.note}
                  onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
                  placeholder="이 문장을 읽고 든 생각 (선택)"
                  rows={3}
                  maxLength={THOUGHT_MAX_LEN}
                  aria-label="내 생각"
                />
                {draft.note && <CharCount text={draft.note} />}
                {tooLong && <p className="pubhint">{PUBLIC_MAX_LEN}자를 넘어서, 저장하면 나만 보기로 바뀌어요.</p>}
                <div>
                  <input
                    type="number"
                    min={1}
                    value={draft.page}
                    onChange={(e) => setDraft((d) => ({ ...d, page: e.target.value }))}
                    placeholder="쪽"
                    aria-label="쪽"
                  />
                  <button className="link" onClick={() => setEditing(null)}>취소</button>
                  <button
                    className="link"
                    disabled={!draft.text.trim()}
                    onClick={() => {
                      const note = draft.note.trim();
                      onChange({
                        ...q,
                        text: draft.text.trim(),
                        page: Number(draft.page) > 0 ? Math.floor(Number(draft.page)) : undefined,
                        note: note || undefined,
                        isPublic: q.isPublic && !tooLong,
                        notePublic: note && !tooLong ? q.notePublic : false,
                      });
                      setEditing(null);
                    }}
                  >
                    저장
                  </button>
                </div>
              </div>
            ) : (
              <>
                <blockquote>{q.text}</blockquote>
                {q.note && <p className="mynote">{q.note}</p>}
              </>
            )}
            <div className="qmeta">
              <span>{q.page ? `${q.page}쪽` : ''}</span>
              {!readOnly && editing !== q.id && (
                <span className="qtools">
                  <button className="link" onClick={() => setSharing(true)}>카드로 공유</button>
                  <button
                    className="link"
                    onClick={() => {
                      setDraft({ text: q.text, page: q.page ? String(q.page) : '', note: q.note ?? '' });
                      setEditing(q.id);
                    }}
                  >
                    고치기
                  </button>
                  <button className="link" onClick={async () => (await askConfirm('이 문장을 삭제할까요?', { ok: '삭제', danger: true })) && onDelete(q.id)}>
                    삭제
                  </button>
                </span>
              )}
            </div>
            {!readOnly && shareable && editing !== q.id && (
              <div className="toggles">
                <Toggle label="문장 공개" on={!!q.isPublic} disabled={!!blocked} onChange={(v) => onChange({ ...q, isPublic: v, notePublic: v && q.notePublic })} />
                {q.note && (
                  <Toggle label="생각 공개" on={!!q.isPublic && !!q.notePublic} onChange={(v) => onChange({ ...q, notePublic: v })} disabled={!q.isPublic} />
                )}
              </div>
            )}
            {!readOnly && shareable && editing !== q.id && (blocked || q.isPublic) && <p className="pubhint">{blocked || PUBLIC_NOTICE}</p>}
            {!readOnly && shareable && q.isPublic && bookPrivate && <p className="pubhint">책이 비공개라 아직 나만 볼 수 있어요.</p>}
          </article>
        )}
      </div>
      {sharing && q && <ShareCard line={{ text: q.text, page: q.page, title: book.title, author: book.author }} onClose={() => setSharing(false)} />}
      {total > 1 && (
        <div className="turner">
          <button onClick={() => go(i - 1)} disabled={i === 0} aria-label="이전 문장">‹</button>
          <span aria-live="polite">{onNew ? '' : `${i + 1} / ${quotes.length}`}</span>
          <button onClick={() => go(i + 1)} disabled={i === total - 1} aria-label={i === quotes.length - 1 ? '새 문장 쓰는 쪽' : '다음 문장'}>›</button>
        </div>
      )}
    </>
  );
}
