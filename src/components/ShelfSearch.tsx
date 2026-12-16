import { useState, type ReactNode } from 'react';
import type { Reading } from '../types';
import { spineStyle } from '../lib';

interface Props {
  items: Reading[];
  onOpen: (id: string) => void;
  children: (searchButton: ReactNode) => ReactNode; // 검색하지 않을 때 보여 줄 책장. 찾기 버튼을 원하는 곳에 둔다
}

// 띄어쓰기와 대소문자는 무시하고 찾는다
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');

/** 찾을 때처럼 띄어쓰기와 대소문자를 무시하는 식. 괄호로 묶어 split 하면 찾은 곳이 홀수 자리에 온다 */
const matcher = (q: string) =>
  new RegExp(`(${[...q.replace(/\s+/g, '')].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*')})`, 'i');

/** 찾은 말을 표시한다 */
const mark = (text: string, q: string) => text.split(matcher(q)).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));

/** 찾는 말이 들어 있는 곳을 앞뒤 글자와 함께 잘라 준다 */
function snippet(text: string, q: string) {
  const at = text.search(matcher(q));
  const from = Math.max(0, at - 20);
  return (from > 0 ? '…' : '') + text.slice(from, from + 70) + (text.length > from + 70 ? '…' : '');
}

function find(items: Reading[], q: string) {
  const n = norm(q);
  const has = (s?: string) => !!s && norm(s).includes(n);
  return items.flatMap((r) => {
    const inBook = has(r.title) || has(r.author);
    const quote = r.quotes.find((x) => has(x.text) || has(x.note));
    const found = quote ? (has(quote.text) ? quote.text : quote.note!) : has(r.review) ? r.review! : '';
    if (!inBook && !found) return [];
    return [{ r, where: quote ? '문장' : found ? '감상' : '', text: found && snippet(found, q) }];
  });
}

export default function ShelfSearch({ items, onOpen, children }: Props) {
  const [open, setOpen] = useState(false); // 평소에는 검색 칸을 접어 두어 책장이 위로 오게 한다
  const [q, setQ] = useState('');
  const results = open && q.trim() ? find(items, q) : null;
  const close = () => {
    setOpen(false);
    setQ('');
  };

  if (!open) {
    return (
      <>
        {children(
          <button type="button" className="ghost searchopen" onClick={() => setOpen(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
            책·문장 찾기
          </button>,
        )}
      </>
    );
  }

  return (
    <>
      <div className="shelfsearch">
        <input
          autoFocus
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="내 책장에서 찾기 (제목, 작가, 문장)"
          aria-label="내 책장에서 찾기"
          enterKeyHint="search"
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <button type="button" className="link" onClick={close}>닫기</button>
      </div>

      {!results ? (
        <p className="muted center small">제목, 작가, 적어 둔 문장으로 찾을 수 있어요.</p>
      ) : results.length === 0 ? (
        <p className="muted center">‘{q.trim()}’이(가) 들어 있는 책이나 문장이 없어요.</p>
      ) : (
        <ul className="booklist" aria-label="찾은 책">
          {results.map(({ r, where, text }) => (
            <li key={r.id}>
              <button className="bookrow" onClick={() => onOpen(r.id)}>
                <span className="nthumb" style={{ background: spineStyle(r).color, color: spineStyle(r).ink }}>
                  {r.cover ? <img src={r.cover} alt="" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = 'none')} /> : <span className="nthumb-t">{r.title}</span>}
                </span>
                <span className="ninfo">
                  <strong>{mark(r.title, q)}</strong>
                  <span>{mark(r.author, q)}</span>
                  {text && <em>{where}: {mark(text, q)}</em>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
