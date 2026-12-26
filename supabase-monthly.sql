-- =========================================================
-- 월별 수강이력 (2027년 1월부터) - supabase.sql 다음에 한 번 실행
--  * 매월 수강생 명단이 att_enrollments 에 "학생 1명 × 1달 = 1줄"로 누적됩니다.
--  * 사이트에서 학생을 등록/수정/삭제하면 이번 달 명단만 바뀌고 지난달 줄은 그대로 남습니다.
--  * 여러 번 실행해도 안전합니다.
-- =========================================================

-- 수강 시작 월 / 마지막 수강 월 (매월 1일 날짜로 저장, 비어 있으면 제한 없음)
alter table public.att_students add column if not exists start_month date;
alter table public.att_students add column if not exists end_month date;

create table if not exists public.att_enrollments (
  student_id uuid not null references public.att_students(id) on delete cascade,
  month      date not null check (extract(day from month) = 1),
  class_name text default '',   -- 그 달의 반
  created_at timestamptz not null default now(),
  primary key (student_id, month)
);
create index if not exists att_enrollments_month_idx on public.att_enrollments(month);

-- 명단을 이미 만든 달 (같은 달을 두 번 만들지 않기 위한 표시)
create table if not exists public.att_months (
  month     date primary key,
  opened_at timestamptz not null default now()
);

-- 읽기는 관리자만, 쓰기는 아래 함수/트리거로만
alter table public.att_enrollments enable row level security;
alter table public.att_months      enable row level security;
revoke all on public.att_enrollments, public.att_months from anon, authenticated;
grant select on public.att_enrollments to authenticated;
drop policy if exists att_enrollments_admin on public.att_enrollments;
create policy att_enrollments_admin on public.att_enrollments
  for select to authenticated using ((select public.att_is_admin()));

create or replace function public.att_this_month()
returns date language sql stable set search_path = public
as $$ select date_trunc('month', now() at time zone 'Asia/Seoul')::date $$;

-- 아직 명단이 없는 달을 이번 달까지 순서대로 만든다 (지난달 수강생이 그대로 이어짐)
create or replace function public.att_open_months()
returns void language plpgsql security definer set search_path = public
as $$
declare m date := date '2027-01-01';
begin
  while m <= att_this_month() loop
    insert into att_months(month) values (m) on conflict do nothing;
    if found then
      insert into att_enrollments(student_id, month, class_name)
      select id, m, class_name from att_students
       where active and coalesce(start_month, m) <= m and coalesce(end_month, m) >= m
      on conflict do nothing;
    end if;
    m := (m + interval '1 month')::date;
  end loop;
end $$;
revoke all on function public.att_open_months() from public, anon;
grant execute on function public.att_open_months() to authenticated;

-- 학생을 바꾸기 "전에" 지난달까지의 명단을 먼저 확정
create or replace function public.att_students_before()
returns trigger language plpgsql security definer set search_path = public
as $$ begin perform att_open_months(); return null; end $$;

-- 학생을 바꾼 "후에" 이번 달 명단에 반영
create or replace function public.att_students_after()
returns trigger language plpgsql security definer set search_path = public
as $$
declare m date := att_this_month();
begin
  if m < date '2027-01-01' then return null; end if;
  if new.active and coalesce(new.start_month, m) <= m and coalesce(new.end_month, m) >= m then
    insert into att_enrollments(student_id, month, class_name) values (new.id, m, new.class_name)
    on conflict (student_id, month) do update set class_name = excluded.class_name;
  else
    delete from att_enrollments where student_id = new.id and month = m;
  end if;
  return null;
end $$;
revoke all on function public.att_students_before() from public, anon, authenticated;
revoke all on function public.att_students_after()  from public, anon, authenticated;

drop trigger if exists att_students_before on public.att_students;
create trigger att_students_before before insert or update or delete on public.att_students
  for each statement execute function public.att_students_before();
drop trigger if exists att_students_after on public.att_students;
create trigger att_students_after after insert or update on public.att_students
  for each row execute function public.att_students_after();

-- 학부모 페이지: 수강이 끝난 학생은 보이지 않게 (예전에는 삭제하면 링크가 끊겼던 것과 동일)
create or replace function public.att_family_view(p_code text)
returns json language sql security definer set search_path = public
as $$
  select case when count(s.id) = 0 then null else json_agg(json_build_object(
    'name', s.name,
    'class_name', s.class_name,
    'logs', coalesce((
      select json_agg(json_build_object(
               'log_date', l.log_date,
               'check_in', l.check_in,
               'check_out', l.check_out)
             order by l.log_date desc, l.check_in desc)
      from att_logs l
      where l.student_id = s.id
        and l.log_date >= ((now() at time zone 'Asia/Seoul')::date - 60)
    ), '[]'::json)
  ) order by s.name) end
  from att_students s
  where s.parent_code = p_code and s.active and length(p_code) >= 12
    and coalesce(s.end_month, att_this_month()) >= att_this_month();
$$;

create or replace function public.att_parent_view(p_code text)
returns json language sql security definer set search_path = public
as $$
  select case when s.id is null then null else json_build_object(
    'name', s.name,
    'class_name', s.class_name,
    'logs', coalesce((
      select json_agg(json_build_object(
               'log_date', l.log_date,
               'check_in', l.check_in,
               'check_out', l.check_out)
             order by l.log_date desc, l.check_in desc)
      from att_logs l
      where l.student_id = s.id
        and l.log_date >= ((now() at time zone 'Asia/Seoul')::date - 60)
    ), '[]'::json)
  ) end
  from (select 1) d
  left join att_students s on s.parent_code = p_code and length(p_code) >= 12
    and s.active and coalesce(s.end_month, att_this_month()) >= att_this_month()
  limit 1;
$$;
