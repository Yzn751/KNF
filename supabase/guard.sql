-- تقوية ثانية: سجل التغييرات، انتهاء روابط العقود، حدود للبيانات. شغّله بعد push.sql، وتكراره آمن.

-- 1) سجل: من أضاف أو عدّل أو حذف، والقيم قبل التغيير. مقفل، ولا يقرأه إلا المالك عبر activity_log
create table if not exists public.booking_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid, actor_name text not null, action text not null,
  booking_id uuid not null, label text not null,
  fields text[] not null default '{}', before jsonb
);
create index if not exists booking_log_at on public.booking_log (at desc);
alter table public.booking_log enable row level security;
revoke all on public.booking_log from anon, authenticated;

create or replace function public.log_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.bookings; f text[] := '{}'; o jsonb; who text;
begin
  begin
    if tg_op = 'DELETE' then r := old; else r := new; end if;
    if tg_op = 'UPDATE' then
      select coalesce(array_agg(e.key order by e.key), '{}'), jsonb_object_agg(e.key, e.value) into f, o
        from jsonb_each(to_jsonb(old)) e
       where e.value is distinct from to_jsonb(new) -> e.key
         and e.key not in ('sign_token', 'token_hash', 'contract_sent_at', 'signed_terms');
      if cardinality(f) = 0 then return null; end if;
    elsif tg_op = 'DELETE' then o := to_jsonb(old) - 'sign_token' - 'token_hash';
    end if;
    who := case when auth.uid() is null then case when 'signature' = any (f) then 'العميل' else 'النظام' end
      when public.is_owner() then 'المالك'
      else coalesce((select s.name from public.staff s where s.user_id = auth.uid()), 'غير معروف') end;
    delete from public.booking_log where at < now() - interval '1 year';
    insert into public.booking_log (actor, actor_name, action, booking_id, label, fields, before)
    values (auth.uid(), who, lower(tg_op), r.id, left(r.guest_name, 60) || ' — كنف ' || r.unit || '، ' || to_char(r.checkin, 'FMDD/FMMM/YYYY'), f, o);
  exception when others then
    raise warning 'log: %', sqlerrm; -- السجل لا يعطّل الحجز أو التوقيع
  end;
  return null;
end $$;
revoke execute on function public.log_booking() from public, anon, authenticated;
drop trigger if exists trg_log_booking on public.bookings;
create trigger trg_log_booking after insert or update or delete on public.bookings
  for each row execute function public.log_booking();

create or replace function public.activity_log(p_limit integer default 40) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'هذا الإجراء للمالك فقط'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'who', l.actor_name, 'action', l.action, 'label', l.label, 'fields', l.fields) order by l.id desc), '[]'::jsonb)
            from (select * from public.booking_log order by id desc limit least(greatest(p_limit, 1), 200)) l);
end $$;
revoke execute on function public.activity_log(integer) from public, anon;
grant execute on function public.activity_log(integer) to authenticated;

-- 2) توقيع «من رابط العقد» لا يُسجَّل إلا من الرابط نفسه، ووقت التوقيع من الخادم
create or replace function public.protect_signed_contract() returns trigger
language plpgsql set search_path = '' as $$
declare direct boolean := current_user = 'authenticated';
begin
  if direct and tg_op = 'UPDATE' then new.created_at := old.created_at; end if;
  if new.signature is null then
    new.signed_terms := null;
  elsif tg_op = 'INSERT' or old.signature is distinct from new.signature then
    if direct then
      if new.sign_method is distinct from 'owner' and new.sign_method is distinct from 'whatsapp' then
        raise exception 'توقيع غير صالح';
      end if;
      new.signed_at := now();
    end if;
    new.signed_terms := public.current_terms();
  else
    if (new.unit, new.guest_name, new.phone, new.nationality, new.national_id,
        new.checkin, new.checkout, new.total, new.deposit, new.security_deposit)
       is distinct from
       (old.unit, old.guest_name, old.phone, old.nationality, old.national_id,
        old.checkin, old.checkout, old.total, old.deposit, old.security_deposit) then
      raise exception 'العقد موقّع: تعديل بياناته يتطلب مسح التوقيع وإعادة التوقيع';
    end if;
    if direct then new.signed_at := old.signed_at; new.sign_method := old.sign_method; end if;
    new.signed_terms := coalesce(old.signed_terms, new.signed_terms);
  end if;
  return new;
end $$;
revoke execute on function public.protect_signed_contract(), public.check_booking_vs_blocks(), public.check_block_vs_bookings() from public, anon, authenticated;

-- 3) رابط العقد ينتهي بعد الخروج بثلاثين يومًا، حتى لا تبقى بيانات الهوية مفتوحة للأبد
create or replace function public.get_contract(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 200 then return null; end if;
  select * into b from public.bookings
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
     and status <> 'cancelled' and checkout >= current_date - 30
   limit 1;
  if not found then return null; end if;
  return public.contract_json(b);
end $$;
create or replace function public.sign_contract(p_token text, p_signature text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; h text;
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 200 then return null; end if;
  if p_signature is null or length(p_signature) < 100 or length(p_signature) > 2000000
     or p_signature !~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'توقيع غير صالح';
  end if;
  h := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  update public.bookings
     set signature = p_signature, signed_at = now(), sign_method = 'link', status = 'confirmed'
   where token_hash = h and status <> 'cancelled' and signature is null and checkout >= current_date - 30
  returning * into b;
  if not found then
    if exists (select 1 from public.bookings where token_hash = h and status <> 'cancelled' and signature is not null) then
      raise exception 'العقد موقّع من قبل';
    end if;
    return null;
  end if;
  return public.contract_json(b);
end $$;

-- 4) حدود معقولة للبيانات حتى لو أُرسلت من خارج التطبيق
alter table public.bookings drop constraint if exists bookings_sane;
alter table public.bookings add constraint bookings_sane check (
  total between 0 and 10000000 and paid between 0 and 10000000 and deposit between 0 and 10000000 and security_deposit between 0 and 10000000
  and length(guest_name) between 1 and 200 and length(phone) <= 40 and checkout - checkin <= 366
  and length(coalesce(nationality, '')) <= 100 and length(coalesce(national_id, '')) <= 40
  and length(coalesce(source, '')) <= 100 and length(coalesce(notes, '')) <= 5000
  and length(coalesce(signature, '')) <= 2000000);

-- 5) تغيير كلمة سر موظف يطلّعه من كل أجهزته (تستدعيها دالة manage-staff فقط)
create or replace function public.revoke_sessions(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  delete from auth.sessions where user_id = p_user;
$$;
revoke execute on function public.revoke_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_sessions(uuid) to service_role;
