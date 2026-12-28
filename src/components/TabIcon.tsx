// 아래 메뉴·위쪽 아이콘. 24px 칸, 선 두께 1.7, 둥근 끝. 선택한 메뉴는 같은 모양에 옅은 채움을 더한다
const PATHS: Record<string, string> = {
  add: 'M12 5.5v13M5.5 12h13',
  today: 'M12 7C10.2 5.6 7.4 5 3.5 5.4V18c3.9-.4 6.7.2 8.5 1.6 1.8-1.4 4.6-2 8.5-1.6V5.4C16.6 5 13.8 5.6 12 7zM12 7v12.6',
  dm: 'M21 3L10 14M21 3l-6.5 18-4.5-7-7-4.500z',
  shelf: 'M4 4.5h4v15H4zM10 4.5h4v15h-4zM15.6 6.2l3.6-.9 3.2 13.3-3.6.9z',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4',
  feed: 'M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5',
  explore: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.2 16.2L20.5 20.5',
  wrapped: 'M5 20V12M10 20V5M15 20v-6M20 20V9',
  next: 'M6.5 5.5A1.5 1.5 0 0 1 8 4h8a1.5 1.5 0 0 1 1.5 1.5V20L12 16.2 6.5 20z',
  noti: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2.2 2.2 0 0 0 4 0',
};

export default function TabIcon({ name }: { name: string }) {
  return (
    <svg className="tabicon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
