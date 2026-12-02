-- Run after 20261202_student_progress.sql. Safe to run again.
begin;
alter table public.student_subjects add column if not exists hidden boolean not null default false;
commit;
