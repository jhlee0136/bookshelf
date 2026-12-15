/** 불러오는 동안 들어올 목록의 자리를 미리 보여 준다. 글자만 있는 '불러오는 중…'보다 덜 답답하다 */
export default function Skeleton({ rows = 3, thumb = false, label = '불러오는 중' }: { rows?: number; thumb?: boolean; label?: string }) {
  return (
    <div className="skel" role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skelrow">
          {thumb && <span className="skelthumb" />}
          <span className="skellines">
            <span className="skelline" />
            <span className="skelline short" />
          </span>
        </div>
      ))}
    </div>
  );
}
