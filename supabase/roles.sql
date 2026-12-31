-- ============================================================
-- منتجع كنف — صلاحيات الموظفين (آمن للتشغيل أكثر من مرة). شغّله بعد security.sql
--   owner  المالك: كل شيء
--   editor موظف حجوزات: يشوف ويضيف ويعدّل ويلغي، بدون حذف نهائي أو إعدادات
--   viewer مشاهدة فقط: يشوف المتاح والمحجوز بدون أي بيانات عملاء
-- ============================================================
begin;

create table if not exists public.staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('editor', 'viewer')),
  name text not null,
  email text not null,
  created_at timestamptz not null default now()
);
alter table public.staff enable row level security;
revoke all on public.staff from anon, authenticated;
grant select on public.staff to authenticated;
grant select, insert, update, delete on public.staff to service_role;
grant select on public.owners to service_role;
drop policy if exists owner_reads_staff on public.staff;
create policy owner_reads_staff on public.staff for select to authenticated
  using ((select public.is_owner()));

create or replace function public.my_role()
returns text language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.owners o where o.user_id = auth.uid()) then 'owner'
              else (select s.role from public.staff s where s.user_id = auth.uid()) end;
$$;
revoke all on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

drop policy if exists editor_select_bookings on public.bookings;
create policy editor_select_bookings on public.bookings for select to authenticated
  using ((select public.my_role()) = 'editor');
drop policy if exists editor_insert_bookings on public.bookings;
create policy editor_insert_bookings on public.bookings for insert to authenticated
  with check ((select public.my_role()) = 'editor');
drop policy if exists editor_update_bookings on public.bookings;
create policy editor_update_bookings on public.bookings for update to authenticated
  using ((select public.my_role()) = 'editor') with check ((select public.my_role()) = 'editor');
drop policy if exists editor_select_blocks on public.blocks;
create policy editor_select_blocks on public.blocks for select to authenticated
  using ((select public.my_role()) = 'editor');
drop policy if exists editor_select_settings on public.settings;
create policy editor_select_settings on public.settings for select to authenticated
  using ((select public.my_role()) = 'editor');

-- المشاهد: تواريخ فقط، بلا أسماء ولا أرقام ولا مبالغ
create or replace function public.get_availability()
returns table (unit int, from_date date, to_date date, kind text)
language sql stable security definer set search_path = '' as $$
  select b.unit, b.checkin, b.checkout, case when b.status = 'confirmed' then 'confirmed' else 'pending' end
    from public.bookings b
   where public.my_role() is not null and b.status <> 'cancelled' and b.checkout >= current_date - 62
  union all
  select k.unit, k.from_date, k.to_date, 'closed'
    from public.blocks k
   where public.my_role() is not null and k.to_date >= current_date - 62;
$$;
revoke all on function public.get_availability() from public, anon;
grant execute on function public.get_availability() to authenticated;

-- رابط العقد يُحفظ مع الحجز ليعمل من جهاز المالك وأجهزة الموظفين (لا يصل له الزبون ولا المشاهد)
alter table public.bookings add column if not exists sign_token text;

commit;
