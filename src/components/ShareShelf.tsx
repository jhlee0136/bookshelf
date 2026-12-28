import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBack } from '../back';
import { CARD_STYLES, type CardStyle } from '../card';
import { isDone } from '../lib';
import { SHELF_RATIOS, drawShelfCard, type ShelfGroup, type ShelfRatio } from '../shelfCard';
import type { SpineImage } from '../spineImg';
import { useEscape } from '../useEscape';

/** 지금 보고 있는 책장을 그림으로 만들어 공유한다 */
export default function ShareShelf({ title, groups, images, onClose }: { title: string; groups: ShelfGroup[]; images: ReadonlyMap<string, SpineImage>; onClose: () => void }) {
  useBack(true, onClose);
  useEscape(onClose);
  const [style, setStyle] = useState<CardStyle>(CARD_STYLES[0]);
  const [ratio, setRatio] = useState<ShelfRatio>(SHELF_RATIOS[0]);
  // 밖으로 나가는 그림이라 비공개 책은 고른 경우에만 넣는다
  const [all, setAll] = useState(false);
  const [card, setCard] = useState<{ file: File; url: string } | null>(null);
  const [err, setErr] = useState('');

  const hidden = groups.reduce((s, g) => s + g.books.filter((b) => b.visibility === 'private').length, 0);
  const picked = groups.map((g) => ({ ...g, books: all ? g.books : g.books.filter((b) => b.visibility !== 'private') })).filter((g) => g.books.length);
  const books = picked.flatMap((g) => g.books);
  const pages = books.reduce((s, r) => s + (isDone(r) ? r.pages ?? 0 : 0), 0);
  const stats = `${books.length}권${pages ? `, ${pages.toLocaleString()}쪽` : ''}`;
  const key = books.map((b) => b.id).join();
  const spines = books.map((b) => images.get(b.id)?.url ?? '').join(); // images 는 그릴 때마다 새로 만들어지므로 주소로 비교한다

  useEffect(() => {
    let live = true;
    let url = '';
    setCard(null);
    setErr('');
    if (books.length) {
      drawShelfCard(title, stats, picked, style, ratio, images)
        .then((blob) => {
          if (!live) return;
          url = URL.createObjectURL(blob);
          setCard({ file: new File([blob], 'bookshelf.png', { type: 'image/png' }), url });
        })
        .catch(() => live && setErr('책장 그림을 만들지 못했어요. 다시 시도해 주세요.'));
    }
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [title, stats, key, spines, style, ratio]);

  const canShare = !!card && !!navigator.canShare?.({ files: [card.file] });
  const share = async () => {
    try {
      await navigator.share({ files: [card!.file] });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr('공유하지 못했어요. 이미지를 저장해서 올려 주세요.');
    }
  };

  return createPortal(
    <div className="overlay" onClick={onClose}>
      <div className="dialog sharecard" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="책장 공유">
        <h2>책장 공유</h2>
        <div className="cardview">
          {card ? (
            <img src={card.url} alt={`${title}, ${stats}`} />
          ) : (
            <p className="muted">{books.length ? '만드는 중…' : '공개한 책이 없어요. 아래에서 비공개 책 포함을 켜면 그림을 만들 수 있어요.'}</p>
          )}
        </div>
        <div className="seg" role="group" aria-label="그림 비율">
          {SHELF_RATIOS.map((r) => (
            <button key={r.id} type="button" className={ratio.id === r.id ? 'on' : ''} aria-pressed={ratio.id === r.id} onClick={() => setRatio(r)}>{r.label}</button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="배경">
          {CARD_STYLES.map((s) => (
            <button key={s.id} type="button" className={style.id === s.id ? 'on' : ''} aria-pressed={style.id === s.id} onClick={() => setStyle(s)}>{s.label}</button>
          ))}
        </div>
        {hidden > 0 && (
          <label className="incl">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            비공개 책 {hidden}권 포함
          </label>
        )}
        {err && <p className="warn" role="alert">{err}</p>}
        <div className="actions">
          <button type="button" className="link" onClick={onClose}>닫기</button>
          {card && <a className={canShare ? 'link' : 'primary'} href={card.url} download="bookshelf.png">이미지 저장</a>}
          {canShare && <button type="button" className="primary" onClick={share}>공유하기</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
