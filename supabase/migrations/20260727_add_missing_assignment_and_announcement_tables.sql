-- Create missing tables expected by the Vindi-Edu submission and announcement flows
-- This migration is idempotent and safe to re-run.

create extension if not exists "uuid-ossp";

create table if not exists public.assignments (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.submissions (
  id uuid primary key default uuid_generate_v4(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null,
  submitted_at timestamptz default now()
);

create table if not exists public.grades (
  id uuid primary key default uuid_generate_v4(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null,
  graded_at timestamptz default now()
);

create table if not exists public.announcements_extended (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.assignments add column if not exists school_id uuid;
alter table public.assignments add column if not exists class_id uuid;
alter table public.assignments add column if not exists description text;
alter table public.assignments add column if not exists instructions text;
alter table public.assignments add column if not exists assignment_type text default 'assignment';
alter table public.assignments add column if not exists subject text;
alter table public.assignments add column if not exists due_date timestamptz;
alter table public.assignments add column if not exists total_marks integer default 100;
alter table public.assignments add column if not exists file_url text;

alter table public.submissions add column if not exists submission_text text;
alter table public.submissions add column if not exists file_url text;
alter table public.submissions add column if not exists file_name text;
alter table public.submissions add column if not exists status text default 'submitted';
alter table public.submissions add column if not exists is_late boolean default false;

alter table public.grades add column if not exists marks_obtained numeric default 0;
alter table public.grades add column if not exists total_marks numeric default 100;
alter table public.grades add column if not exists percentage numeric default 0;
alter table public.grades add column if not exists feedback text;
alter table public.grades add column if not exists status text default 'graded';

alter table public.announcements_extended add column if not exists school_id uuid;
alter table public.announcements_extended add column if not exists posted_by uuid;
alter table public.announcements_extended add column if not exists description text;
alter table public.announcements_extended add column if not exists image_url text;
alter table public.announcements_extended add column if not exists target_roles text[] default ARRAY['student','teacher','parent'];
alter table public.announcements_extended add column if not exists is_urgent boolean default false;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'assignments'
      and column_name = 'school_id'
  ) and exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'assignments'
      and column_name = 'class_id'
  ) then
    execute 'create index if not exists idx_assignments_school_class on public.assignments(school_id, class_id)';
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'submissions'
      and column_name = 'assignment_id'
  ) and exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'submissions'
      and column_name = 'student_id'
  ) then
    execute 'create index if not exists idx_submissions_assignment_student on public.submissions(assignment_id, student_id)';
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'grades'
      and column_name = 'submission_id'
  ) and exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'grades'
      and column_name = 'student_id'
  ) then
    execute 'create index if not exists idx_grades_submission_student on public.grades(submission_id, student_id)';
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'announcements_extended'
      and column_name = 'school_id'
  ) then
    execute 'create index if not exists idx_announcements_extended_school on public.announcements_extended(school_id, created_at desc)';
  end if;
end
$$;

alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.grades enable row level security;
alter table public.announcements_extended enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'assignments'
      and policyname = 'assignments_select_all'
  ) then
    create policy assignments_select_all on public.assignments for select using (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'assignments'
      and policyname = 'assignments_insert_all'
  ) then
    create policy assignments_insert_all on public.assignments for insert with check (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'assignments'
      and policyname = 'assignments_update_all'
  ) then
    create policy assignments_update_all on public.assignments for update using (true) with check (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'submissions'
      and policyname = 'submissions_select_all'
  ) then
    create policy submissions_select_all on public.submissions for select using (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'submissions'
      and policyname = 'submissions_insert_all'
  ) then
    create policy submissions_insert_all on public.submissions for insert with check (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'submissions'
      and policyname = 'submissions_update_all'
  ) then
    create policy submissions_update_all on public.submissions for update using (true) with check (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'grades'
      and policyname = 'grades_select_all'
  ) then
    create policy grades_select_all on public.grades for select using (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'grades'
      and policyname = 'grades_insert_all'
  ) then
    create policy grades_insert_all on public.grades for insert with check (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'grades'
      and policyname = 'grades_update_all'
  ) then
    create policy grades_update_all on public.grades for update using (true) with check (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'announcements_extended'
      and policyname = 'announcements_extended_select_all'
  ) then
    create policy announcements_extended_select_all on public.announcements_extended for select using (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'announcements_extended'
      and policyname = 'announcements_extended_insert_all'
  ) then
    create policy announcements_extended_insert_all on public.announcements_extended for insert with check (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'announcements_extended'
      and policyname = 'announcements_extended_update_all'
  ) then
    create policy announcements_extended_update_all on public.announcements_extended for update using (true) with check (true);
  end if;
end
$$;
