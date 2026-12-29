// 선반 위에 올려두는 소품들 (인라인 SVG, 책장 톤에 맞춘 낮은 채도)
// viewBox 아래끝은 그림의 바닥에 맞춘다. 여백이 있으면 선반에서 떠 보인다
const props = [
  // 화분
  <svg key="plant" viewBox="0 0 100 128">
    <path d="M50 94C48 70 30 62 20 44c20 2 30 14 30 50z" fill="#7d9183" />
    <path d="M50 94C52 66 72 56 82 36c-22 4-32 22-32 58z" fill="#6a8072" />
    <path d="M50 94C46 72 48 50 52 24c12 20 8 46-2 70z" fill="#93a99a" />
    <path d="M30 98h40l-5 30H35z" fill="#c68c6d" />
    <rect x="28" y="92" width="44" height="9" rx="2" fill="#b57a5b" />
  </svg>,
  // 도자기 꽃병과 마른 가지
  <svg key="vase" viewBox="0 0 100 128">
    <path d="M50 84C48 54 40 34 32 14M50 84C52 58 62 40 70 24M50 84C50 54 54 30 50 6" stroke="#9a8468" strokeWidth="2" fill="none" strokeLinecap="round" />
    <circle cx="32" cy="14" r="4" fill="#d9b99b" /><circle cx="70" cy="24" r="4" fill="#d9b99b" /><circle cx="50" cy="6" r="4" fill="#e8dbb2" />
    <path d="M42 82h16c10 14 12 34 4 46H38c-8-12-6-32 4-46z" fill="#efe9dd" stroke="#d6cdbb" />
    <path d="M40 104h20" stroke="#c9bfa8" strokeWidth="1.5" />
  </svg>,
  // 스탠드 (은은한 빛)
  <svg key="lamp" viewBox="0 0 100 126">
    <circle cx="50" cy="52" r="46" fill="#f3dfae" opacity=".28" />
    <path d="M36 28h28l9 36H27z" fill="#e8dbb2" stroke="#d3c391" />
    <rect x="48" y="64" width="4" height="48" fill="#8b7a62" />
    <ellipse cx="50" cy="118" rx="22" ry="8" fill="#a99572" />
    <rect x="28" y="112" width="44" height="12" rx="6" fill="#bba784" />
  </svg>,
  // 눕혀 쌓은 책과 작은 오브제
  <svg key="stack" viewBox="0 0 100 126">
    <circle cx="48" cy="70" r="11" fill="#b9674c" />
    <rect x="12" y="96" width="76" height="14" rx="1.5" fill="#44505c" />
    <rect x="16" y="82" width="68" height="14" rx="1.5" fill="#dcc3a4" />
    <rect x="10" y="110" width="80" height="16" rx="1.5" fill="#7d9183" />
    <path d="M14 118h72M20 90h56M18 103h60" stroke="#ffffff" strokeOpacity=".4" strokeWidth="1" />
  </svg>,
];

export default function Decor({ n }: { n: number }) {
  return <div className="decor" aria-hidden="true">{props[n % props.length]}</div>;
}
