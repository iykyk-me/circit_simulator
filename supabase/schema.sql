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

-- v2에서는 학생 익명 제출을 사용하지 않으므로 anon 무제한 insert 정책을 비활성화합니다.
-- (v1 기록 수집이 다시 필요한 경우에만 아래 정책을 복구하세요.)
drop policy if exists "Allow public insert for classroom submissions" on public.student_submissions;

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

-- =========================================================================
-- 피코 클래스 v2: 모듈별 독립 DB 저장 (공용 보관함 템플릿 + 수업별 독립 사본)
-- 학생(anon)은 공개된 수업과 그 모듈 읽기(SELECT)만 허용 (WebSocket 불필요)
-- =========================================================================
create table if not exists public.circuit_courses (
  id text primary key,
  title text not null,
  description text not null default '',
  module_ids jsonb not null default '[]'::jsonb,
  is_published boolean not null default true,
  owner_email text not null default '',
  updated_at timestamptz default now() not null
);

create table if not exists public.circuit_modules (
  id text primary key,
  course_id text,
  is_template boolean not null default false,
  title text not null,
  subtitle text not null default '',
  parts_json jsonb not null default '[]'::jsonb,
  wires_json jsonb not null default '[]'::jsonb,
  pin_guides_json jsonb not null default '[]'::jsonb,
  test_code text not null default '',
  guide_pdf_url text not null default '',
  hex_filename text not null default '',
  hex_content text not null default '',
  custom_parts_json jsonb not null default '[]'::jsonb,
  owner_email text not null default '',
  updated_at timestamptz default now() not null
);

create index if not exists idx_circuit_modules_course
  on public.circuit_modules (course_id);

create index if not exists idx_circuit_modules_template
  on public.circuit_modules (is_template);

alter table public.circuit_courses enable row level security;
alter table public.circuit_modules enable row level security;

drop policy if exists "Public can read published courses" on public.circuit_courses;
create policy "Public can read published courses"
  on public.circuit_courses
  for select
  to anon
  using (is_published = true);

drop policy if exists "Teachers can read courses" on public.circuit_courses;
create policy "Teachers can read courses"
  on public.circuit_courses
  for select
  to authenticated
  using ((auth.jwt() ->> 'email') = owner_email);

drop policy if exists "Teachers can insert own courses" on public.circuit_courses;
create policy "Teachers can insert own courses"
  on public.circuit_courses
  for insert
  to authenticated
  with check ((auth.jwt() ->> 'email') = owner_email);

drop policy if exists "Teachers can update own courses" on public.circuit_courses;
create policy "Teachers can update own courses"
  on public.circuit_courses
  for update
  to authenticated
  using ((auth.jwt() ->> 'email') = owner_email)
  with check ((auth.jwt() ->> 'email') = owner_email);

drop policy if exists "Teachers can delete own courses" on public.circuit_courses;
create policy "Teachers can delete own courses"
  on public.circuit_courses
  for delete
  to authenticated
  using ((auth.jwt() ->> 'email') = owner_email);

drop policy if exists "Public can read modules of published courses" on public.circuit_modules;
create policy "Public can read modules of published courses"
  on public.circuit_modules
  for select
  to anon
  using (
    course_id is not null
    and course_id in (select id from public.circuit_courses where is_published = true)
  );

drop policy if exists "Teachers can read modules" on public.circuit_modules;
create policy "Teachers can read modules"
  on public.circuit_modules
  for select
  to authenticated
  using ((auth.jwt() ->> 'email') = owner_email);

drop policy if exists "Teachers can insert own modules" on public.circuit_modules;
create policy "Teachers can insert own modules"
  on public.circuit_modules
  for insert
  to authenticated
  with check ((auth.jwt() ->> 'email') = owner_email);

drop policy if exists "Teachers can update own modules" on public.circuit_modules;
create policy "Teachers can update own modules"
  on public.circuit_modules
  for update
  to authenticated
  using ((auth.jwt() ->> 'email') = owner_email)
  with check ((auth.jwt() ->> 'email') = owner_email);

drop policy if exists "Teachers can delete own modules" on public.circuit_modules;
create policy "Teachers can delete own modules"
  on public.circuit_modules
  for delete
  to authenticated
  using ((auth.jwt() ->> 'email') = owner_email);

-- anon 역할에서 owner_email 컬럼 노출 차단 (컬럼 단위 권한)
revoke select on public.circuit_courses from anon;
grant select (id, title, description, module_ids, is_published, updated_at)
  on public.circuit_courses to anon;

revoke select on public.circuit_modules from anon;
grant select (
  id, course_id, is_template, title, subtitle,
  parts_json, wires_json, pin_guides_json, test_code,
  guide_pdf_url, hex_filename, hex_content, custom_parts_json, updated_at
) on public.circuit_modules to anon;
