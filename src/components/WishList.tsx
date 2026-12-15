import type { Wish } from '../wishes';
import { askConfirm } from '../confirm';

interface Props {
  items: Wish[];
  error: string;
  onFind: () => void;
  onStart: (w: Wish) => void;
  onRemove: (isbn: string) => void;
  onLibrary: (w: Wish) => void;
}

export default function WishList({ items, error, onFind, onStart, onRemove, onLibrary }: Props) {
  return (
    <section className="wishes">
      {error && <p className="warn" role="alert">{error}</p>}
      {items.length === 0 ? (
        <div className="empty">
          <p>읽고 싶은 책을 모아 두세요.</p>
          <p className="muted">책을 찾은 다음 ‘읽고 싶은 책에 담기’를 누르면 여기에 모여요.</p>
          <button className="primary" onClick={onFind}>책 찾기</button>
        </div>
      ) : (
        <>
          <button className="ghost wishfind" onClick={onFind}>+ 책 찾아 담기</button>
          <ul className="booklist">
            {items.map((w) => (
              <li key={w.isbn} className="bookrow">
                <span className="nthumb">
                  {w.cover && <img src={w.cover} alt="" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = 'none')} />}
                </span>
                <span className="ninfo">
                  <strong>{w.title}</strong>
                  <span>{w.author}</span>
                  <span className="wishbtns">
                    <button className="primary sm" onClick={() => onStart(w)}>읽기 시작</button>
                    <button className="ghost sm" onClick={() => onLibrary(w)}>도서관에서 찾기</button>
                    <button className="link" onClick={async () => (await askConfirm(`‘${w.title}’을(를) 목록에서 뺄까요?`, { ok: '빼기' })) && onRemove(w.isbn)}>빼기</button>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
