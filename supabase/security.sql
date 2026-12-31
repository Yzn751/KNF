-- ============================================================
-- منتجع كنف — تحديث الأمان (آمن للتشغيل أكثر من مرة، ولا يحذف أي حجز)
-- شغّله بعد schema.sql وبعد إنشاء مستخدم المالك، وقبل نشر app.js الجديد.
-- ============================================================
begin;

-- ---------- 1) المالك فقط، لا كل من سجّل حسابًا ----------
create table if not exists public.owners (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.owners enable row level security;
revoke all on public.owners from anon, authenticated;

do $$
declare n int;
begin
  if not exists (select 1 from public.owners) then
    select count(*) into n from auth.users;
    if n = 1 then
      insert into public.owners select id from auth.users;
    else
      raise exception 'عدد المستخدمين % وليس 1. أضف حساب المالك يدويًا إلى public.owners ثم أعد التشغيل.', n;
    end if;
  end if;
end $$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.owners o where o.user_id = auth.uid());
$$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

drop policy if exists owner_all_bookings on public.bookings;
create policy owner_all_bookings on public.bookings for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
drop policy if exists owner_all_blocks on public.blocks;
create policy owner_all_blocks on public.blocks for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
drop policy if exists owner_all_settings on public.settings;
create policy owner_all_settings on public.settings for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

-- ---------- 2) تثبيت العقد بعد التوقيع ----------
-- نسخة الشروط والأوقات كما كانت لحظة التوقيع
alter table public.bookings add column if not exists signed_terms jsonb;

create or replace function public.current_terms()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'terms_ar', s.terms_ar, 'terms_en', s.terms_en,
    'checkin_time', to_char(s.checkin_time, 'HH24:MI'),
    'checkout_time', to_char(s.checkout_time, 'HH24:MI'))
  from public.settings s where s.id = 1;
$$;

create or replace function public.protect_signed_contract()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.signature is null then
    new.signed_terms := null;
  elsif tg_op = 'INSERT' or old.signature is distinct from new.signature then
    new.signed_terms := public.current_terms();
  else
    if (new.unit, new.guest_name, new.phone, new.nationality, new.national_id,
        new.checkin, new.checkout, new.total, new.deposit, new.security_deposit)
       is distinct from
       (old.unit, old.guest_name, old.phone, old.nationality, old.national_id,
        old.checkin, old.checkout, old.total, old.deposit, old.security_deposit) then
      raise exception 'العقد موقّع: تعديل بياناته يتطلب مسح التوقيع وإعادة التوقيع';
    end if;
    new.signed_terms := coalesce(old.signed_terms, new.signed_terms);
  end if;
  return new;
end $$;

-- العقود الموقعة سابقًا: تُثبَّت على الشروط الحالية (النص الأقدم غير محفوظ)
update public.bookings set signed_terms = public.current_terms()
 where signature is not null and signed_terms is null;

drop trigger if exists trg_protect_signed_contract on public.bookings;
create trigger trg_protect_signed_contract
  before insert or update on public.bookings
  for each row execute function public.protect_signed_contract();

-- ---------- 3) دوال الزبون: صورة PNG فقط، وتوقيع مرة واحدة ----------
create or replace function public.contract_json(b public.bookings)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', b.id, 'unit', b.unit, 'guest_name', b.guest_name, 'phone', b.phone,
    'nationality', b.nationality, 'national_id', b.national_id, 'source', b.source,
    'checkin', b.checkin, 'checkout', b.checkout, 'total', b.total,
    'deposit', b.deposit, 'deposit_rule', b.deposit_rule, 'paid', b.paid,
    'security_deposit', b.security_deposit, 'status', b.status,
    'signature', b.signature, 'signed_at', b.signed_at, 'sign_method', b.sign_method,
    'created_at', b.created_at
  ) || coalesce(b.signed_terms, public.current_terms());
$$;

create or replace function public.get_contract(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  select * into b from public.bookings
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
     and status <> 'cancelled'
   limit 1;
  if not found then return null; end if;
  return public.contract_json(b);
end $$;

create or replace function public.sign_contract(p_token text, p_signature text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.bookings; h text;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  if p_signature is null or length(p_signature) < 100 or length(p_signature) > 2000000
     or p_signature !~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'توقيع غير صالح';
  end if;
  h := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  update public.bookings
     set signature = p_signature, signed_at = now(), sign_method = 'link', status = 'confirmed'
   where token_hash = h and status <> 'cancelled' and signature is null
  returning * into b;
  if not found then
    if exists (select 1 from public.bookings where token_hash = h and status <> 'cancelled') then
      raise exception 'العقد موقّع من قبل';
    end if;
    return null;
  end if;
  return public.contract_json(b);
end $$;

revoke all on function public.get_contract(text) from public;
revoke all on function public.sign_contract(text, text) from public;
grant execute on function public.get_contract(text) to anon, authenticated;
grant execute on function public.sign_contract(text, text) to anon, authenticated;
revoke all on function public.contract_json(public.bookings) from public, anon, authenticated;
revoke all on function public.current_terms() from public, anon;
grant execute on function public.current_terms() to authenticated;

commit;
