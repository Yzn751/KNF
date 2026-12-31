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
-- المالك المسجل دخوله فقط يصل للجداول مباشرة.
-- الزبون (anon) لا يصل لأي جدول؛ يصل فقط لدالتي العقد بالرمز السري.
alter table public.bookings enable row level security;
alter table public.blocks enable row level security;
alter table public.settings enable row level security;

drop policy if exists owner_all_bookings on public.bookings;
create policy owner_all_bookings on public.bookings
  for all to authenticated using (true) with check (true);

drop policy if exists owner_all_blocks on public.blocks;
create policy owner_all_blocks on public.blocks
  for all to authenticated using (true) with check (true);

drop policy if exists owner_all_settings on public.settings;
create policy owner_all_settings on public.settings
  for all to authenticated using (true) with check (true);

-- تأكيد: لا صلاحيات مباشرة للزوار على الجداول
revoke all on public.bookings from anon;
revoke all on public.blocks from anon;
revoke all on public.settings from anon;

-- ---------- دوال عقد الزبون (الرمز يُخزَّن مجزّأ SHA-256 فقط) ----------
create or replace function public.contract_json(b public.bookings)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', b.id, 'unit', b.unit, 'guest_name', b.guest_name, 'phone', b.phone,
    'nationality', b.nationality, 'national_id', b.national_id, 'source', b.source,
    'checkin', b.checkin, 'checkout', b.checkout, 'total', b.total,
    'deposit', b.deposit, 'deposit_rule', b.deposit_rule, 'paid', b.paid,
    'security_deposit', b.security_deposit, 'status', b.status,
    'signature', b.signature, 'signed_at', b.signed_at, 'sign_method', b.sign_method,
    'created_at', b.created_at,
    'terms_ar', s.terms_ar, 'terms_en', s.terms_en,
    'checkin_time', to_char(s.checkin_time, 'HH24:MI'),
    'checkout_time', to_char(s.checkout_time, 'HH24:MI')
  )
  from public.settings s where s.id = 1;
$$;

create or replace function public.get_contract(p_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  select * into b from public.bookings
   where token_hash = encode(digest(p_token, 'sha256'), 'hex')
     and status <> 'cancelled'
   limit 1;
  if not found then return null; end if;
  return public.contract_json(b);
end $$;

create or replace function public.sign_contract(p_token text, p_signature text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  if p_signature is null or length(p_signature) < 20 or length(p_signature) > 2000000 then
    raise exception 'توقيع غير صالح';
  end if;
  update public.bookings
     set signature = p_signature,
         signed_at = now(),
         sign_method = 'link',
         status = 'confirmed'
   where token_hash = encode(digest(p_token, 'sha256'), 'hex')
     and status <> 'cancelled'
  returning * into b;
  if not found then return null; end if;
  return public.contract_json(b);
end $$;

revoke all on function public.get_contract(text) from public;
revoke all on function public.sign_contract(text, text) from public;
grant execute on function public.get_contract(text) to anon, authenticated;
grant execute on function public.sign_contract(text, text) to anon, authenticated;
-- contract_json داخلية فقط
revoke all on function public.contract_json(public.bookings) from public, anon, authenticated;
