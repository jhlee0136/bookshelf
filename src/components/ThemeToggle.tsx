import { useState } from 'react';
import { isNight, setNight } from '../theme';

const SUN = 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8';
const MOON = 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z';

/** 낮/밤 전환. 낮에는 달(밤으로), 밤에는 해(낮으로) 그림을 보여 준다 */
export default function ThemeToggle() {
  const [night, set] = useState(isNight);
  const label = night ? '낮 화면으로 바꾸기' : '밤 화면으로 바꾸기';
  return (
    <button
      type="button"
      className="themebtn"
      aria-label={label}
      title={label}
      onClick={() => {
        setNight(!night);
        set(!night);
      }}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        <path d={night ? SUN : MOON} />
      </svg>
    </button>
  );
}
