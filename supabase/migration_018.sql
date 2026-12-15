-- 18: 쪽수를 나중에 직접 입력·수정
-- 책 정보(books)는 모두가 함께 쓰는 목록이라 사용자가 고칠 수 없으므로, 내 기록(readings)에 내가 적은 쪽수를 따로 둔다.
-- Supabase SQL Editor에 통째로 붙여넣어 실행하세요. 여러 번 실행해도 안전합니다.
alter table public.readings add column if not exists pages int check (pages between 1 and 100000);

notify pgrst, 'reload schema';
