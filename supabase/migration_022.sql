-- 문장 알림: 정한 시각에 내가 저장한 문장 하나를 휴대폰 알림으로 보낸다
-- (SQL Editor 에서 migration_015 다음에 실행. 여러 번 실행해도 안전)
-- 보내는 일은 기존 send_push 와 push 함수를 그대로 쓴다. 시각은 한국 시간.

create extension if not exists pg_cron;

create table if not exists public.quote_reminders (
  user_id uuid primary key references public.profiles on delete cascade,
  enabled boolean not null default false,
  at_time time not null default '21:00',
  days smallint[] not null default '{0,1,2,3,4,5,6}', -- 0=일 … 6=토
  last_sent date,                                     -- 하루에 한 번만
  recent uuid[] not null default '{}'                 -- 최근에 보낸 문장 (바로 되풀이하지 않게)
);
alter table public.quote_reminders enable row level security;
revoke all on public.quote_reminders from anon, authenticated;
grant select on public.quote_reminders to authenticated;
grant insert (user_id, enabled, at_time, days), update (user_id, enabled, at_time, days) on public.quote_reminders to authenticated;
drop policy if exists "reminder own" on public.quote_reminders;
create policy "reminder own" on public.quote_reminders for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.send_quote_reminders() returns void
language plpgsql security definer set search_path = public as $$
declare
  now_kst timestamp := now() at time zone 'Asia/Seoul';
  r public.quote_reminders;
  q record;
begin
  for r in
    select * from public.quote_reminders
    where enabled
      and extract(dow from now_kst)::smallint = any(days)
      and last_sent is distinct from now_kst::date
      -- 정한 시각부터 한 시간 안 (예약 실행이 조금 밀려도 보낸다)
      and extract(epoch from (now_kst::time - at_time)) >= 0
      and extract(epoch from (now_kst::time - at_time)) < 3600
  loop
    -- 안 보낸 문장을 먼저, 다 보냈으면 아무거나
    select qt.id, qt.text, qt.page, b.title into q
    from public.quotes qt
    join public.readings rd on rd.id = qt.reading_id
    join public.books b on b.isbn = rd.isbn
    where qt.user_id = r.user_id
    order by (qt.id = any(r.recent)), random()
    limit 1;
    continue when not found;

    update public.quote_reminders
      set last_sent = now_kst::date, recent = (array[q.id] || recent)[1:30]
      where user_id = r.user_id;

    perform public.send_push(
      r.user_id,
      q.title || coalesce(' ' || q.page || '쪽', ''),
      case when char_length(q.text) > 300 then left(q.text, 299) || '…' else q.text end
    );
  end loop;
end $$;
revoke execute on function public.send_quote_reminders() from public, anon, authenticated;

-- 15분마다 확인한다 (같은 이름으로 다시 실행하면 덮어쓴다)
select cron.schedule('quote-reminders', '*/15 * * * *', 'select public.send_quote_reminders()');

notify pgrst, 'reload schema';
