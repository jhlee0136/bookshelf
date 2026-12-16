-- 21: 책장에 놓은 소품의 자리 (어느 책의 앞/뒤). 기기를 바꿔도 같은 자리에 보인다
-- Supabase SQL Editor에 통째로 붙여넣어 실행하세요. 여러 번 실행해도 안전합니다.
-- 본인만 볼 수 있고, 탈퇴하면 함께 지워진다.
create table if not exists public.trinket_places (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  trinket int not null check (trinket between 1 and 1000), -- 소품이 열리는 날 수(1, 3, 7 …)
  reading_id uuid not null,
  before boolean not null default false, -- 그 책의 앞에 놓았으면 true
  primary key (user_id, trinket)
);

alter table public.trinket_places enable row level security;
revoke all on public.trinket_places from anon, authenticated;
grant select, insert, update, delete on public.trinket_places to authenticated;

drop policy if exists "trinkets read own" on public.trinket_places;
create policy "trinkets read own" on public.trinket_places for select to authenticated using (user_id = auth.uid());
drop policy if exists "trinkets insert own" on public.trinket_places;
create policy "trinkets insert own" on public.trinket_places for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "trinkets update own" on public.trinket_places;
create policy "trinkets update own" on public.trinket_places for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "trinkets delete own" on public.trinket_places;
create policy "trinkets delete own" on public.trinket_places for delete to authenticated using (user_id = auth.uid());

notify pgrst, 'reload schema';
