// 아래 메뉴 아이콘 (선 두께를 맞춘 24px 그림)
const PATHS: Record<string, string> = {
  add: 'M7 3.5h10A3.5 3.5 0 0 1 20.5 7v10a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5zM12 8v8M8 12h8',
  today: 'M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.500 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.500 14 5 12 6.500zM12 6.5V20',
  dm: 'M21 3L10 14M21 3l-6.5 18-4.5-7-7-4.500z',
  shelf: 'M4 4h4v15H4zM10 7h4v12h-4zM16.2 6.4l3.6-.9 3 13.2-3.6.9zM2 21h20',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4',
  feed: 'M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5',
  explore: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.2 16.2L21 21',
  wrapped: 'M5 20V12M10 20V5M15 20v-6M20 20V9',
  next: 'M6.500 3.500h11v17l-5.500-4-5.500 4z',
  noti: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2.2 2.2 0 0 0 4 0',
};

export default function TabIcon({ name }: { name: string }) {
  return (
    <svg className="tabicon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
