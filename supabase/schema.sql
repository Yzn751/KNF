-- ============================================================
-- منتجع كنف — مخطط قاعدة البيانات (Supabase / PostgreSQL)
-- الصق هذا الملف كاملًا في: Supabase ← SQL Editor ← Run
-- بعدها: Authentication ← Users ← Add user (بريد المالك وكلمة سره)
-- ثم: Authentication ← Providers ← Email ← أوقف "Allow new users to sign up"
-- ============================================================

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- ---------- الجداول ----------
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  unit int not null check (unit in (1, 2)),
  guest_name text not null,
  phone text not null,
  nationality text default '',
  national_id text default '',
  source text default 'أخرى',
  checkin date not null,
  checkout date not null,
  total numeric not null default 0,
  deposit numeric not null default 0,
  deposit_rule text not null default 'half' check (deposit_rule in ('half','fixed1000','eid')),
  is_eid boolean not null default false,
  paid numeric not null default 0,
  security_deposit numeric not null default 500,
  status text not null default 'pending' check (status in ('pending','confirmed','cancelled')),
  signature text,
  signed_at timestamptz,
  sign_method text check (sign_method in ('link','owner','whatsapp')),
  token_hash text,
  notes text default '',
  created_at timestamptz not null default now(),
  constraint bookings_dates_ok check (checkout > checkin)
);

create table if not exists public.blocks (
  id uuid primary key default gen_random_uuid(),
  unit int not null check (unit in (1, 2)),
  from_date date not null,
  to_date date not null,
  reason text default '',
  created_at timestamptz not null default now(),
  constraint blocks_dates_ok check (to_date > from_date)
);

create table if not exists public.settings (
  id int primary key check (id = 1),
  terms_ar text not null default '',
  terms_en text not null default '',
  checkin_time time not null default '15:00',
  checkout_time time not null default '03:00',
  default_security numeric not null default 500
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

-- ---------- منع التعارض داخل قاعدة البيانات نفسها ----------
-- حجزان غير ملغيين لنفس الوحدة لا يتداخلان أبدًا، حتى لو حاول أي عميل.
alter table public.bookings drop constraint if exists bookings_no_overlap;
alter table public.bookings add constraint bookings_no_overlap
  exclude using gist (
    unit with =,
    daterange(checkin, checkout, '[)') with &&
  ) where (status <> 'cancelled');

alter table public.blocks drop constraint if exists blocks_no_overlap;
alter table public.blocks add constraint blocks_no_overlap
  exclude using gist (
    unit with =,
    daterange(from_date, to_date, '[)') with &&
  );

-- حجز فوق إغلاق، أو إغلاق فوق حجز: يُرفض بمشغّل (trigger)
create or replace function public.check_booking_vs_blocks()
returns trigger language plpgsql as $$
begin
  if new.status <> 'cancelled' and exists (
    select 1 from public.blocks b
    where b.unit = new.unit
      and daterange(b.from_date, b.to_date, '[)') && daterange(new.checkin, new.checkout, '[)')
  ) then
    raise exception 'تعارض: الوحدة مغلقة في هذه التواريخ';
  end if;
  return new;
end $$;

drop trigger if exists trg_booking_vs_blocks on public.bookings;
create trigger trg_booking_vs_blocks
  before insert or update on public.bookings
  for each row execute function public.check_booking_vs_blocks();

create or replace function public.check_block_vs_bookings()
returns trigger language plpgsql as $$
begin
  if exists (
    select 1 from public.bookings b
    where b.unit = new.unit and b.status <> 'cancelled'
      and daterange(b.checkin, b.checkout, '[)') && daterange(new.from_date, new.to_date, '[)')
  ) then
    raise exception 'تعارض: يوجد حجز في هذه التواريخ';
  end if;
  return new;
end $$;

drop trigger if exists trg_block_vs_bookings on public.blocks;
create trigger trg_block_vs_bookings
  before insert or update on public.blocks
  for each row execute function public.check_block_vs_bookings();

create index if not exists bookings_token_hash_idx on public.bookings (token_hash);
create index if not exists bookings_checkin_idx on public.bookings (checkin);

-- ---------- الحماية RLS ----------
-- المالك المسجل في جدول owners فقط يصل للجداول مباشرة (security.sql).
-- الزبون (anon) لا يصل لأي جدول؛ يصل فقط لدالتي العقد بالرمز السري.
alter table public.bookings enable row level security;
alter table public.blocks enable row level security;
alter table public.settings enable row level security;

-- تأكيد: لا صلاحيات مباشرة للزوار على الجداول
revoke all on public.bookings from anon;
revoke all on public.blocks from anon;
revoke all on public.settings from anon;

-- بعد إنشاء مستخدم المالك شغّل security.sql: فيه صلاحيات المالك ودوال عقد الزبون.
-- قبل تشغيله تبقى الجداول مغلقة على الجميع.
