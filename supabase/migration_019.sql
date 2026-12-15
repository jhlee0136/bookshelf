-- 19: 독서 타이머로 읽은 시간을 계정에 저장 (기기를 바꿔도 남고, 달력·결산·책 정보에서 본다)
-- Supabase SQL Editor에 통째로 붙여넣어 실행하세요. 여러 번 실행해도 안전합니다.
-- 읽은 시간은 본인만 볼 수 있다. 탈퇴하면 프로필과 함께 지워진다.
create table if not exists public.reading_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  reading_id uuid, -- 어느 책을 읽었는지(책 기록을 지워도 시간은 남긴다)
  day date not null,
  minutes int not null check (minutes between 1 and 600),
  created_at timestamptz not null default now()
);
create index if not exists reading_sessions_user_idx on public.reading_sessions (user_id, day desc);

alter table public.reading_sessions enable row level security;
revoke all on public.reading_sessions from anon, authenticated;
grant select, insert, delete on public.reading_sessions to authenticated;

drop policy if exists "sessions read own" on public.reading_sessions;
create policy "sessions read own" on public.reading_sessions for select to authenticated using (user_id = auth.uid());
drop policy if exists "sessions insert own" on public.reading_sessions;
create policy "sessions insert own" on public.reading_sessions for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "sessions delete own" on public.reading_sessions;
create policy "sessions delete own" on public.reading_sessions for delete to authenticated using (user_id = auth.uid());

notify pgrst, 'reload schema';
