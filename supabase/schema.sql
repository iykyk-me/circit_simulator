-- Supabase SQL Editor에 그대로 복사해서 실행하세요.
-- 아두이노 스마트팜 회로 시뮬레이터: 학생 실습 및 생기부 기록용 테이블

create table if not exists public.student_submissions (
  id uuid default gen_random_uuid() primary key,
  room_code text not null,
  student_id text not null,
  student_name text not null,
  lesson_id text not null,
  lesson_title text not null,
  score integer not null default 0,
  passed_rules integer not null default 0,
  total_rules integer not null default 0,
  has_short_circuit boolean not null default false,
  sim_runs integer not null default 0,
  quiz_score integer not null default 0,
  quiz_correct integer not null default 0,
  quiz_total integer not null default 0,
  rubric_level text not null default '중',
  rubric_summary text default '',
  reflection text default '',
  code text not null,
  parts_json jsonb not null,
  wires_json jsonb not null,
  created_at timestamptz default now() not null
);

create index if not exists idx_submissions_room_code
  on public.student_submissions (room_code, created_at desc);

-- 로그인 없는 학생 제출 허용 (anon 키로 insert만 허용, 조회는 인증된 강사만 허용)
alter table public.student_submissions enable row level security;

create policy "Allow public insert for classroom submissions"
  on public.student_submissions
  for insert
  to anon
  with check (true);

drop policy if exists "Allow public read by room_code" on public.student_submissions;

create policy "Allow authenticated teachers to read submissions"
  on public.student_submissions
  for select
  to authenticated
  using (true);

-- =========================================================================
-- 강사용 학습 컨텐츠 & 학교·날짜별 수업 편성 클라우드 동기화 테이블
-- (집 PC에서 편성 -> 교실 PC에서 강사 로그인 시 자동 동기화)
-- =========================================================================
create table if not exists public.teacher_workspace (
  owner_email text primary key,
  lessons_json jsonb not null default '[]'::jsonb,
  schedules_json jsonb not null default '[]'::jsonb,
  updated_at timestamptz default now() not null
);

alter table public.teacher_workspace enable row level security;

create policy "Teachers can read own workspace"
  on public.teacher_workspace
  for select
  to authenticated
  using ((auth.jwt() ->> 'email') = owner_email);

create policy "Teachers can insert own workspace"
  on public.teacher_workspace
  for insert
  to authenticated
  with check ((auth.jwt() ->> 'email') = owner_email);

create policy "Teachers can update own workspace"
  on public.teacher_workspace
  for update
  to authenticated
  using ((auth.jwt() ->> 'email') = owner_email)
  with check ((auth.jwt() ->> 'email') = owner_email);
