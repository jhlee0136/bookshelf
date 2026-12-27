import { useRef, useState } from 'react';
import type { Reading } from '../types';
import { removeSpineImage, saveSpineImage, useSpineImages } from '../spineImg';

/** 책 정보 쪽의 '책등 이미지' 줄 */
export default function SpineImagePick({ reading: r }: { reading: Reading }) {
  const image = useSpineImages().get(r.id);
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');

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
        <p className="muted">책장에는 예스24의 책등이 자동으로 꽂혀요. 없거나 다르면 직접 넣을 수 있고, 넣은 그림은 이 기기에만 저장돼요.</p>
      </dd>
    </div>
  );
}
