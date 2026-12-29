-- 친구의 독서에 한 번에 보내는 응원  (SQL Editor 에서 migration_022 다음에 실행. 여러 번 실행해도 안전)

create table if not exists public.cheers (
  reading_id uuid not null references public.readings on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null check (kind in ('curious', 'support', 'congrats')),
  created_at timestamptz not null default now(),
  primary key (reading_id, user_id, kind)
);
alter table public.cheers enable row level security;
revoke all on public.cheers from anon, authenticated;
grant select, insert, delete on public.cheers to authenticated;

-- 보낸 사람과 책 주인만 본다
drop policy if exists "cheers read" on public.cheers;
create policy "cheers read" on public.cheers for select to authenticated using (
  user_id = (select auth.uid())
  or exists (select 1 from public.readings r where r.id = cheers.reading_id and r.user_id = (select auth.uid()))
);
-- 나에게 보이는 남의 책에만 보낸다 (readings 의 공개 범위 규칙이 그대로 적용된다)
drop policy if exists "cheers create" on public.cheers;
create policy "cheers create" on public.cheers for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.readings r where r.id = cheers.reading_id and r.user_id <> (select auth.uid()))
);
drop policy if exists "cheers remove" on public.cheers;
create policy "cheers remove" on public.cheers for delete to authenticated using (user_id = (select auth.uid()));

-- 알림. 껐다 켜기를 되풀이해도 하루에 한 번만 알린다
create or replace function public.on_cheer() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  owner uuid;
begin
  select user_id into owner from public.readings where id = new.reading_id;
  if not exists (
    select 1 from public.notifications n
    where n.user_id = owner and n.actor_id = new.user_id and n.type = 'cheer_' || new.kind
      and n.reading_id = new.reading_id and n.created_at > now() - interval '1 day'
  ) then
    perform public.notify_user(owner, new.user_id, 'cheer_' || new.kind, null, new.reading_id);
  end if;
  return new;
end $$;
revoke execute on function public.on_cheer() from public, anon, authenticated;
drop trigger if exists cheers_notify on public.cheers;
create trigger cheers_notify after insert on public.cheers for each row execute function public.on_cheer();

-- 휴대폰 알림 문구에 응원을 더한다 ('팔로우·좋아요·댓글' 을 끄면 함께 꺼진다)
create or replace function public.push_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  who text;
  club text;
  grp text;
begin
  grp := case when new.type in ('follow', 'reading_like', 'reading_comment', 'quote_like', 'quote_comment', 'cheer_curious', 'cheer_support', 'cheer_congrats') then 'social' else 'club' end;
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
    when 'cheer_curious' then who || '이 내 책이 궁금하대요.'
    when 'cheer_support' then who || '이 내 독서를 응원해요.'
    when 'cheer_congrats' then who || '이 완독을 축하해요.'
    else '새 소식이 있어요.'
  end);
  return new;
end $$;
revoke execute on function public.push_notification() from public, anon, authenticated;

notify pgrst, 'reload schema';
