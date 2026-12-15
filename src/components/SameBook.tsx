import { useEffect, useState } from 'react';
import type { Reading } from '../types';
import { fetchSameBook, type Owner } from '../db';
import { useBack } from '../back';
import { useEscape } from '../useEscape';
import { Avatar } from './people';
import SafetyButton from './SafetyButton';

interface Props {
  isbn: string;
  title: string;
  myId: string;
  onClose: () => void;
  onPerson: (o: Owner) => void;
}

const stars = (n: number) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));

/** 같은 책을 읽은 다른 사람들의 별점·감상·문장. 내가 볼 수 있게 공개된 것만 나온다 */
export default function SameBook({ isbn, title, myId, onClose, onPerson }: Props) {
  useBack(true, onClose);
  useEscape(onClose);
  const [rows, setRows] = useState<{ owner: Owner; reading: Reading }[] | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let live = true;
    fetchSameBook(isbn, myId)
      .then((r) => live && setRows(r))
      .catch((e) => {
        console.error(e);
        if (live) setErr(true);
      });
    return () => {
      live = false;
    };
  }, [isbn, myId]);

  return (
    <div className="overlay" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`${title}을 읽은 사람들`} className="dialog samebook" onClick={(e) => e.stopPropagation()}>
        <h2>이 책을 읽은 사람들</h2>
        <p className="muted small">{title}</p>

        {err && <p className="warn" role="alert">불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>}
        {!err && !rows && <p className="muted small" aria-busy="true">불러오는 중…</p>}
        {rows && rows.length === 0 && <p className="muted">아직 이 책을 공개한 사람이 없어요. 내 책이 첫 번째가 될 수 있어요.</p>}

        <ul className="sbl">
          {rows?.map(({ owner, reading: r }) => (
            <li key={r.id}>
              <button type="button" className="qwho" onClick={() => onPerson(owner)} aria-label={`${owner.name}의 책장 보기`}>
                <Avatar o={owner} />
                <span className="rname">
                  <strong>{owner.name}</strong>
                  <span className="muted small">@{owner.handle}</span>
                </span>
              </button>
              {r.rating ? <p className="sbstars" aria-label={`별점 ${r.rating}점`}>{stars(r.rating)}</p> : null}
              {r.review && <p className="sbreview">{r.review}</p>}
              {r.quotes[0] && <blockquote className="fquote">{r.quotes[0].text}</blockquote>}
              {!r.review && !r.quotes[0] && !r.rating && <p className="muted small">{r.endDate ? '읽었어요.' : '읽고 있어요.'}</p>}
              <SafetyButton who={owner} myId={myId} type="reading" target={r.id} />
            </li>
          ))}
        </ul>

        <div className="actions"><button type="button" className="link" onClick={onClose}>닫기</button></div>
      </div>
    </div>
  );
}
