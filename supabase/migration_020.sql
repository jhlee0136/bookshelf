-- 20: 날짜별로 읽은 쪽 (오늘의 목표 '10쪽'과 연속 기록에 씀)
-- Supabase SQL Editor에 통째로 붙여넣어 실행하세요. 여러 번 실행해도 안전합니다.
-- 하루에 책 한 권당 한 줄: 그날 처음 쪽(from_page)과 마지막 쪽(to_page). 본인만 볼 수 있고, 탈퇴하면 함께 지워진다.
create table if not exists public.reading_pages (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  reading_id uuid not null, -- 책 기록을 지워도 읽은 날은 남긴다
  day date not null,
  from_page int not null check (from_page between 0 and 100000),
  to_page int not null check (to_page between 0 and 100000),
  primary key (user_id, reading_id, day)
);

alter table public.reading_pages enable row level security;
revoke all on public.reading_pages from anon, authenticated;
grant select, insert, update on public.reading_pages to authenticated;

drop policy if exists "pages read own" on public.reading_pages;
create policy "pages read own" on public.reading_pages for select to authenticated using (user_id = auth.uid());
drop policy if exists "pages insert own" on public.reading_pages;
create policy "pages insert own" on public.reading_pages for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "pages update own" on public.reading_pages;
create policy "pages update own" on public.reading_pages for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

notify pgrst, 'reload schema';
