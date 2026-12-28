import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBack } from '../back';
import { CARD_SIZES, CARD_STYLES, drawCard, joinPicked, sentences, type CardLine, type CardSize, type CardStyle } from '../card';

export default function ShareCard({ line, onClose }: { line: CardLine; onClose: () => void }) {
  useBack(true, onClose);
  // 긴 글은 글씨가 작아지므로, 카드에 넣을 문장만 고를 수 있게 한다
  const parts = sentences(line.text);
  const long = line.text.length > 120 && parts.length > 1;
  const [picked, setPicked] = useState<number[]>([]); // 비어 있으면 전체
  const [picking, setPicking] = useState(false);
  const text = picked.length ? joinPicked(parts, picked) : line.text;
  const toggle = (n: number) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));
  const [style, setStyle] = useState<CardStyle>(CARD_STYLES[0]);
  const [size, setSize] = useState<CardSize>(CARD_SIZES[0]);
  // 공유 창은 누른 즉시 열어야 해서(아이폰) 그림을 미리 만들어 둔다
  const [card, setCard] = useState<{ file: File; url: string } | null>(null);
  const [err, setErr] = useState('');
  const [photo, setPhoto] = useState<HTMLImageElement | undefined>(); // 배경으로 고른 사진 (이 기기 밖으로 보내지 않는다)

  const pickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // 같은 사진을 다시 고를 수 있게
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
      setPhoto(img);
      setErr('');
    } catch {
      setErr('이 사진은 열 수 없어요. 다른 사진을 골라 주세요.');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  useEffect(() => {
    let live = true;
    let url = '';
    setCard(null);
    drawCard({ ...line, text }, style, photo, size)
      .then((blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setCard({ file: new File([blob], 'sentence.png', { type: 'image/png' }), url });
      })
      .catch(() => live && setErr('카드를 만들지 못했어요. 다시 시도해 주세요.'));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [text, line.title, line.author, line.page, style, photo, size]);

  const canShare = !!card && !!navigator.canShare?.({ files: [card.file] });
  const share = async () => {
    try {
      await navigator.share({ files: [card!.file] });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr('공유하지 못했어요. 이미지를 저장해서 올려 주세요.');
    }
  };

  // 책 화면 안에서 열려도 책의 입체 효과를 받지 않게 body 에 그린다
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return createPortal(
    <div className="overlay" onClick={(e) => { stop(e); onClose(); }} onTouchStart={stop} onTouchEnd={stop}>
      <div className="dialog sharecard" onClick={stop} role="dialog" aria-label="문장 카드">
        <h2>{picking ? '넣을 문장 고르기' : '문장 카드'}</h2>
        {picking ? (
          <>
            <div className="picklist">
              {parts.map((s, n) => (
                <button key={n} type="button" aria-pressed={picked.includes(n)} onClick={() => toggle(n)}>{s}</button>
              ))}
            </div>
            <p className="muted small">
              {picked.length ? `${picked.length}문장, ${text.length}자` : '고르지 않으면 전체를 넣어요.'}
            </p>
            <div className="actions">
              <button type="button" className="link" onClick={() => setPicked([])}>모두 해제</button>
              <button type="button" className="primary" onClick={() => setPicking(false)}>카드에 넣기</button>
            </div>
          </>
        ) : (
          <>
        <div className="cardview">
          {card ? <img src={card.url} alt={`${line.title}의 문장 카드`} /> : <p className="muted">만드는 중…</p>}
        </div>
        {long && (
          <button type="button" className="ghost pickbtn" onClick={() => setPicking(true)}>
            {picked.length ? `${picked.length}문장을 넣었어요. 다시 고르기` : '글이 길어요. 넣을 문장 고르기'}
          </button>
        )}
        <div className="seg" role="group" aria-label="카드 크기">
          {CARD_SIZES.map((s) => (
            <button key={s.id} type="button" className={size.id === s.id ? 'on' : ''} onClick={() => setSize(s)}>{s.label}</button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="카드 배경">
          {CARD_STYLES.map((s) => (
            <button key={s.id} type="button" className={!photo && style.id === s.id ? 'on' : ''} onClick={() => { setStyle(s); setPhoto(undefined); }}>{s.label}</button>
          ))}
          <label className={`cardphoto ${photo ? 'on' : ''}`}>
            내 사진
            <input type="file" accept="image/*" onChange={pickPhoto} />
          </label>
        </div>
        {err && <p className="warn" role="alert">{err}</p>}
        <div className="actions">
          <button type="button" className="link" onClick={onClose}>닫기</button>
          {card && <a className={canShare ? 'link' : 'primary'} href={card.url} download="sentence.png">이미지 저장</a>}
          {canShare && <button type="button" className="primary" onClick={share}>공유하기</button>}
        </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
