import { useEffect, useState } from 'react';
import { useBack } from '../back';
import { useEscape } from '../useEscape';
import { useSwipeDown } from '../swipe';
import { REGIONS } from '../regions';
import { findLibraries, usePlace, type Lib } from '../library';

interface Props {
  isbn: string;
  title: string;
  onClose: () => void;
}

const status = (l: Lib) =>
  l.hasBook === null ? { text: '확인하지 못했어요', cls: 'unknown' }
  : !l.hasBook ? { text: '소장하지 않아요', cls: 'none' }
  : l.loanAvailable ? { text: '대출 가능', cls: 'yes' }
  : { text: '대출 중', cls: 'out' };

/** 읽고 싶은 책을 내 동네 도서관에서 빌릴 수 있는지 */
export default function LibraryFinder({ isbn, title, onClose }: Props) {
  useBack(true, onClose);
  useEscape(onClose);
  const sheet = useSwipeDown(onClose); // 휴대폰에서는 아래로 끌어내려 닫는다
  const [place, setPlace] = usePlace();
  const [libs, setLibs] = useState<Lib[] | null>(null);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const region = REGIONS.find((r) => r.code === place.region);
  const manual = isbn.startsWith('manual-') || isbn.replace(/\D/g, '').length !== 13;

  const search = async (p = place) => {
    if (!p.region) return;
    setBusy(true);
    setErr('');
    setLibs(null);
    try {
      const r = await findLibraries(isbn, p.region, p.dtl);
      setLibs(r.libs);
      setTotal(r.total);
    } catch (e) {
      const m = (e as Error).message;
      setErr(m === 'no_key' || m === 'unavailable' ? '도서관 정보를 아직 연결하지 못했어요.' : '도서관 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  // 동네를 이미 정해 둔 적이 있으면 열자마자 찾는다
  useEffect(() => {
    if (place.region && !manual) search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="overlay libov" onClick={onClose}>
      <div ref={sheet} role="dialog" aria-modal="true" aria-label={`${title} 도서관에서 찾기`} className="dialog libfind swipeable" onClick={(e) => e.stopPropagation()}>
        <h2>도서관에서 찾기</h2>
        <p className="muted small">{title}</p>

        {manual ? (
          <p className="muted">직접 입력한 책은 도서관에서 찾을 수 없어요.</p>
        ) : (
          <>
            <form className="placepick" onSubmit={(e) => { e.preventDefault(); search(); }}>
              <label>
                지역
                <select value={place.region} onChange={(e) => setPlace({ region: e.target.value, dtl: '' })}>
                  <option value="">고르세요</option>
                  {REGIONS.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
                </select>
              </label>
              <label>
                시·군·구
                <select value={place.dtl} disabled={!region} onChange={(e) => setPlace({ ...place, dtl: e.target.value })}>
                  <option value="">전체</option>
                  {region?.sub.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                </select>
              </label>
              <button type="submit" className="primary" disabled={!place.region || busy}>{busy ? '찾는 중…' : '찾기'}</button>
            </form>

            {err && <p className="warn" role="alert">{err}</p>}
            {libs && libs.length === 0 && <p className="muted">이 지역에서 이 책을 소장한 도서관을 찾지 못했어요. 다른 시·군·구로 넓혀 보세요.</p>}
            {libs && libs.length > 0 && (
              <>
                <p className="muted small">소장 도서관 {total}곳 중 {libs.length}곳을 보여요. 대출 가능 여부는 어제 기준이에요.</p>
                <ul className="liblist">
                  {libs.map((l) => {
                    const s = status(l);
                    return (
                      <li key={l.code}>
                        <div className="libhead">
                          <strong>{l.name}</strong>
                          <span className={`libstat ${s.cls}`}>{s.text}</span>
                        </div>
                        {l.address && <p className="muted small">{l.address}</p>}
                        <p className="small">
                          {l.tel && <a href={`tel:${l.tel.replace(/[^0-9+]/g, '')}`}>{l.tel}</a>}
                          {l.homepage && /^https?:\/\//.test(l.homepage) && (
                            <a href={l.homepage} target="_blank" rel="noopener noreferrer">홈페이지</a>
                          )}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </>
        )}

        <p className="credit">도서관 정보: 도서관 정보나루</p>
        <div className="actions"><button type="button" className="link" onClick={onClose}>닫기</button></div>
      </div>
    </div>
  );
}
