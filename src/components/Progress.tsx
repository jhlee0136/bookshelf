/** 읽은 쪽 / 전체 쪽. 둘 중 하나라도 모르면 보이지 않는다 */
export default function Progress({ current, total }: { current?: number; total: number | null }) {
  if (!current || !total) return null;
  const pct = Math.min(100, Math.round((current / total) * 100));
  return (
    <span className="progress">
      <span className="goalbar" role="progressbar" aria-label="읽은 정도" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <i style={{ transform: `scaleX(${pct / 100})` }} />
      </span>
      <small>{current}/{total}쪽 ({pct}%)</small>
    </span>
  );
}
