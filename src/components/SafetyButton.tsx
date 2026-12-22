import { useState } from 'react';
import type { Owner } from '../db';
import { blockUser, REASONS, sendReport, type ReportReason, type ReportType } from '../blocks';
import { useEscape } from '../useEscape';

interface Props {
  who: Owner;
  myId: string;
  type: ReportType; // 무엇을 신고하는지
  target?: string; // 그 글의 id
  className?: string;
}

type Step = 'menu' | 'report' | 'block' | 'done';

/** 남의 글·댓글·사람 옆에 두는 '신고·차단' 단추. 내 것에는 나오지 않는다 */
export default function SafetyButton({ who, myId, type, target, className = 'link' }: Props) {
  const [step, setStep] = useState<Step | null>(null);
  const [reason, setReason] = useState<ReportReason>('abuse');
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEscape(step ? () => setStep(null) : undefined);

  if (!myId || !who.id || who.id === myId) return null;

  const close = () => {
    setStep(null);
    setErr('');
    setDetail('');
  };

  const report = async () => {
    setBusy(true);
    setErr('');
    try {
      await sendReport({ user: who.id, type, target, reason, detail });
      setStep('done');
    } catch (e) {
      console.error(e);
      setErr('신고를 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const block = async () => {
    setBusy(true);
    setErr('');
    try {
      await blockUser(who); // 성공하면 앱이 화면을 새로 시작한다
    } catch (e) {
      console.error(e);
      setErr('차단하지 못했어요. 잠시 후 다시 시도해 주세요.');
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className={className} onClick={() => setStep('menu')} aria-haspopup="dialog">신고·차단</button>
      {step && (
        <div className="overlay" onClick={close}>
          <div role="dialog" aria-modal="true" data-nosheet aria-label={`${who.name}님 신고·차단`} className="dialog safety" onClick={(e) => e.stopPropagation()}>
            {step === 'menu' && (
              <>
                <h2>{who.name}님</h2>
                <button type="button" className="ghost" onClick={() => setStep('report')}>신고하기</button>
                <button type="button" className="ghost" onClick={() => setStep('block')}>이 사람 차단하기</button>
                <div className="actions"><button type="button" className="link" onClick={close}>닫기</button></div>
              </>
            )}

            {step === 'report' && (
              <form onSubmit={(e) => { e.preventDefault(); report(); }}>
                <h2>신고하기</h2>
                <fieldset className="reasons">
                  <legend className="muted small">어떤 문제인가요?</legend>
                  {REASONS.map((r) => (
                    <label key={r.value} className="reason">
                      <input type="radio" name="reason" checked={reason === r.value} onChange={() => setReason(r.value)} />
                      {r.label}
                    </label>
                  ))}
                </fieldset>
                <label>
                  자세한 내용 (선택)
                  <textarea value={detail} onChange={(e) => setDetail(e.target.value)} rows={3} maxLength={500} />
                </label>
                {err && <p className="warn" role="alert">{err}</p>}
                <div className="actions">
                  <button type="button" className="link" onClick={() => setStep('menu')}>뒤로</button>
                  <button type="submit" className="primary" disabled={busy}>{busy ? '보내는 중…' : '신고 보내기'}</button>
                </div>
              </form>
            )}

            {step === 'block' && (
              <>
                <h2>{who.name}님을 차단할까요?</h2>
                <p className="muted small">
                  이 사람의 책, 문장, 댓글, 메시지가 내 화면에서 보이지 않고, 서로의 팔로우도 끊어져요. 이 사람은 나에게 메시지를 보낼 수 없어요. 설정의 '계정 관리'에서 언제든 풀 수 있어요.
                </p>
                {err && <p className="warn" role="alert">{err}</p>}
                <div className="actions">
                  <button type="button" className="link" onClick={() => setStep('menu')}>뒤로</button>
                  <button type="button" className="primary" disabled={busy} onClick={block}>{busy ? '차단하는 중…' : '차단하기'}</button>
                </div>
              </>
            )}

            {step === 'done' && (
              <>
                <h2>신고를 받았어요</h2>
                <p className="muted small">내용을 확인한 뒤 필요한 조치를 할게요. 이 사람의 글이 더 보기 싫다면 차단할 수도 있어요.</p>
                <div className="actions">
                  <button type="button" className="link" onClick={close}>닫기</button>
                  <button type="button" className="ghost" onClick={() => setStep('block')}>차단하기</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
