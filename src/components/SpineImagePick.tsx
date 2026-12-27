import { useRef, useState } from 'react';
import type { Reading } from '../types';
import { removeSpineImage, saveSpineImage, useSpineImages, yes24SideUrl } from '../spineImg';

/** 책 정보 쪽의 '책등 이미지' 줄 */
export default function SpineImagePick({ reading: r }: { reading: Reading }) {
  const image = useSpineImages().get(r.id);
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const side = yes24SideUrl(link);
  const isbn = r.isbn.startsWith('manual-') ? '' : r.isbn;

  return (
    <div className="spinefact">
      <dt>책등 이미지</dt>
      <dd className="spinepick">
        <span className="spinepick-row">
          {image && <img src={image.url} alt="넣은 책등 이미지" />}
          <button type="button" className="link" onClick={() => file.current?.click()}>{image ? '바꾸기' : '넣기'}</button>
          {image && <button type="button" className="link danger" onClick={() => removeSpineImage(r.id)}>빼기</button>}
        </span>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setError('');
            saveSpineImage(r.id, f).catch((err: Error) => setError(err.message));
          }}
        />
        {error && <p className="pubhint" role="alert">{error}</p>}
        <details>
          <summary>예스24에서 저장하는 방법</summary>
          <p className="muted">
            <a href={`https://m.yes24.com/search?query=${encodeURIComponent(isbn || r.title)}`} target="_blank" rel="noreferrer">예스24에서 이 책</a>의
            페이지 주소를 아래에 붙여 넣고, 열린 책등 그림을 길게 눌러 저장한 뒤 '넣기'로 고르세요. 책등 그림이 없는 책도 있어요.
          </p>
          <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="예스24 도서 페이지 주소" aria-label="예스24 도서 페이지 주소" />
          {side && <a href={side} target="_blank" rel="noreferrer">책등 그림 열기</a>}
          {link.trim() && !side && <p className="muted">예스24 도서 페이지 주소가 아니에요.</p>}
        </details>
        <p className="muted">이 기기에만 저장되고 내 책장에만 보여요.</p>
      </dd>
    </div>
  );
}
