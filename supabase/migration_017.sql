-- 17: 계정 삭제(탈퇴), 차단·신고, 알림 종류별 끄기
-- Supabase SQL Editor에 통째로 붙여넣어 실행하세요. 여러 번 실행해도 안전합니다.

-- ---------- 1) 탈퇴 ----------
-- 로그인한 본인 계정을 지운다. 프로필·책·문장·댓글·메시지·모임 글은 모두 on delete cascade 로 함께 사라진다.
-- 프로필 사진 파일은 앱이 먼저 지운다(스토리지는 SQL로 직접 지울 수 없다).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = uid;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- 2) 차단 ----------
create table if not exists public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles on delete cascade,
  blocked_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;
grant select, delete on public.blocks to authenticated;
drop policy if exists "blocks read own" on public.blocks;
create policy "blocks read own" on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));
drop policy if exists "blocks remove own" on public.blocks;
create policy "blocks remove own" on public.blocks for delete to authenticated using (blocker_id = (select auth.uid()));

-- 차단하면 서로의 팔로우도 끊는다
create or replace function public.block_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null or p_user is null or p_user = me then
    raise exception 'invalid';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, p_user) on conflict do nothing;
  delete from public.follows
    where (follower_id = me and followee_id = p_user) or (follower_id = p_user and followee_id = me);
end $$;
revoke execute on function public.block_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;

-- 차단한 사람과 나를 차단한 사람에게는 메시지를 보낼 수 없다
drop policy if exists "messages send" on public.messages;
create policy "messages send" on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = recipient_id and b.blocked_id = sender_id)
         or (b.blocker_id = sender_id and b.blocked_id = recipient_id)
    )
  );

-- ---------- 3) 신고 ----------
-- 신고 내용은 앱에서 읽을 수 없다. 운영자가 Supabase 의 Table Editor 에서 reports 표를 본다.
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles on delete cascade,
  target_user_id uuid not null references public.profiles on delete cascade,
  target_type text not null check (target_type in ('user', 'reading', 'quote', 'comment', 'quote_comment', 'message', 'club_post', 'club_reply')),
  target_id text,
  reason text not null check (reason in ('spam', 'abuse', 'sexual', 'privacy', 'other')),
  detail text check (char_length(detail) <= 500),
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant insert (target_user_id, target_type, target_id, reason, detail) on public.reports to authenticated;
drop policy if exists "reports create" on public.reports;
create policy "reports create" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and target_user_id <> (select auth.uid()));

-- ---------- 4) 알림 종류별 끄기 ----------
create table if not exists public.notify_prefs (
  user_id uuid primary key default auth.uid() references public.profiles on delete cascade,
  social boolean not null default true,   -- 팔로우·좋아요·댓글
  club boolean not null default true,     -- 모임 소식
  message boolean not null default true   -- 메시지
);
alter table public.notify_prefs enable row level security;
revoke all on public.notify_prefs from anon, authenticated;
grant select, insert, update on public.notify_prefs to authenticated;
drop policy if exists "prefs read own" on public.notify_prefs;
create policy "prefs read own" on public.notify_prefs for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "prefs insert own" on public.notify_prefs;
create policy "prefs insert own" on public.notify_prefs for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "prefs update own" on public.notify_prefs;
create policy "prefs update own" on public.notify_prefs for update to authenticated using (user_id = (select auth.uid()));

-- 휴대폰 푸시: 차단한 사람과 꺼 둔 종류는 보내지 않는다
create or replace function public.push_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  who text;
  club text;
  grp text;
begin
  grp := case when new.type in ('follow', 'reading_like', 'reading_comment', 'quote_like', 'quote_comment') then 'social' else 'club' end;
  if exists (select 1 from public.blocks where blocker_id = new.user_id and blocked_id = new.actor_id) then
    return new;
  end if;
  if exists (
    select 1 from public.notify_prefs p
    where p.user_id = new.user_id and ((grp = 'social' and not p.social) or (grp = 'club' and not p.club))
  ) then
    return new;
  end if;
  select coalesce(nullif(display_name, ''), '독서가') || '님' into who from public.profiles where id = new.actor_id;
  select '''' || name || '''' into club from public.clubs where id = new.club_id;
  who := coalesce(who, '누군가');
  club := coalesce(club, '모임');
  perform public.send_push(new.user_id, '읽은 책장', case new.type
    when 'join_request' then who || '이 ' || club || ' 모임에 참여를 신청했어요.'
    when 'join_approved' then club || ' 모임 참여가 승인됐어요.'
    when 'club_post' then who || '이 ' || club || ' 모임에 새 글을 올렸어요.'
    when 'club_reply' then who || '이 ' || club || ' 모임에서 내 글에 댓글을 달았어요.'
    when 'meeting_new' then club || ' 모임에 약속 투표가 열렸어요.'
    when 'meeting_confirmed' then club || ' 모임 날짜가 확정됐어요.'
    when 'follow' then who || '이 나를 팔로우해요.'
    when 'reading_like' then who || '이 내 책을 좋아해요.'
    when 'reading_comment' then who || '이 내 책에 댓글을 달았어요.'
    when 'quote_like' then who || '이 내 문장을 좋아해요.'
    when 'quote_comment' then who || '이 내 문장에 댓글을 달았어요.'
    else '새 소식이 있어요.'
  end);
  return new;
end $$;
revoke execute on function public.push_notification() from public, anon, authenticated;

create or replace function public.push_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  who text;
begin
  if exists (select 1 from public.blocks where blocker_id = new.recipient_id and blocked_id = new.sender_id) then
    return new;
  end if;
  if exists (select 1 from public.notify_prefs p where p.user_id = new.recipient_id and not p.message) then
    return new;
  end if;
  select coalesce(nullif(display_name, ''), '독서가') || '님' into who from public.profiles where id = new.sender_id;
  perform public.send_push(new.recipient_id, '읽은 책장', coalesce(who, '누군가') || '이 메시지를 보냈어요.');
  return new;
end $$;
revoke execute on function public.push_message() from public, anon, authenticated;

notify pgrst, 'reload schema';
