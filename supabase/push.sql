-- إشعارات التطبيق. شغّله بعد drive_archive.sql وبعد نشر دالة send-push، وتكراره آمن.
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- وقت إرسال العقد للعميل: منه تُحسب الـ12 ساعة (وإذا ما أُرسل من التطبيق فمن وقت إنشاء الحجز)
alter table public.bookings add column if not exists contract_sent_at timestamptz;

create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  url text not null,
  call_key text not null,
  vapid jsonb,
  last_arrivals date
);
create table if not exists public.push_subs (
  endpoint text primary key check (length(endpoint) between 20 and 1000),
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{20,30}$'),
  kinds text[] not null,
  created_at timestamptz not null default now()
);
create table if not exists public.push_outbox (
  id bigint generated always as identity primary key,
  kind text not null,
  title text not null,
  body text not null,
  booking_id uuid references public.bookings(id) on delete cascade,
  skip_user uuid,
  endpoint text,
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create table if not exists public.push_unsigned (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  since timestamptz not null
);
alter table public.push_config enable row level security;
alter table public.push_subs enable row level security;
alter table public.push_outbox enable row level security;
alter table public.push_unsigned enable row level security;
revoke all on public.push_config, public.push_subs, public.push_outbox, public.push_unsigned from public, anon, authenticated;

-- ---------- داخلية ----------
-- المستلمون: المالك وموظف الحجوزات فقط (المشاهد لا يرى أسماء العملاء)
create or replace function public.push_allowed(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.owners o where o.user_id = p_user)
      or exists (select 1 from public.staff s where s.user_id = p_user and s.role = 'editor');
$$;
create or replace function public.push_kick() returns void
language plpgsql security definer set search_path = '' as $$
declare c public.push_config;
begin
  select * into c from public.push_config where id = 1;
  if found then
    perform net.http_post(url := c.url, body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', c.call_key), timeout_milliseconds := 30000);
  end if;
end $$;
create or replace function public.push_add(p_kind text, p_title text, p_body text, p_booking uuid, p_skip uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.push_subs s where p_kind = any (s.kinds) and s.user_id is distinct from p_skip and public.push_allowed(s.user_id)) then
    insert into public.push_outbox (kind, title, body, booking_id, skip_user) values (p_kind, p_title, left(p_body, 400), p_booking, p_skip);
    perform public.push_kick();
  end if;
end $$;
create or replace function public.push_line(b public.bookings) returns text
language sql stable set search_path = '' as $$
  select left(b.guest_name, 40) || ' — كنف ' || b.unit || '، دخول ' || to_char(b.checkin, 'FMDD/FMMM');
$$;

create or replace function public.push_on_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    if tg_op = 'INSERT' then
      if auth.uid() is not null and public.my_role() = 'editor' then
        perform public.push_add('new', '➕ حجز جديد', public.push_line(new) ||
          coalesce('. أضافه ' || (select s.name from public.staff s where s.user_id = auth.uid()), ''), new.id, auth.uid());
      end if;
    elsif new.signature is not null and old.signature is null and new.sign_method = 'link' then
      perform public.push_add('signed', '✍️ تم توقيع العقد', public.push_line(new), new.id);
    end if;
  exception when others then
    raise warning 'push: %', sqlerrm; -- الإشعار لا يعطّل الحجز أو التوقيع أبدًا
  end;
  return null;
end $$;
drop trigger if exists trg_push_booking on public.bookings;
create trigger trg_push_booking after insert or update of signature on public.bookings
  for each row execute function public.push_on_booking();

-- مسح التوقيع (بعد تعديل الحجز) يبدأ حساب الـ12 ساعة من جديد
create or replace function public.restart_sign_clock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.signature is not null and new.signature is null then new.contract_sent_at := now(); end if;
  return new;
end $$;
drop trigger if exists trg_restart_sign_clock on public.bookings;
create trigger trg_restart_sign_clock before update of signature on public.bookings
  for each row execute function public.restart_sign_clock();

-- تعمل كل 5 دقائق. p_now للاختبار فقط
create or replace function public.push_tick(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_local timestamp := p_now at time zone 'Asia/Riyadh';
  v_today date := (p_now at time zone 'Asia/Riyadh')::date;
  v_ids uuid[]; v_text text; v_n int;
begin
  delete from public.push_outbox where created_at < now() - interval '7 days';

  -- ما وقّع خلال 12 ساعة: تنبيه واحد لكل إرسال، وبين 9 صباحًا و11 ليلًا
  if extract(hour from v_local) between 9 and 22
     and exists (select 1 from public.push_subs s where 'unsigned' = any (s.kinds) and public.push_allowed(s.user_id)) then
    with due as (
      select b.id, coalesce(b.contract_sent_at, b.created_at) as since, public.push_line(b) as line, b.checkin
        from public.bookings b left join public.push_unsigned u on u.booking_id = b.id
       where b.status = 'pending' and b.signature is null and b.checkin >= v_today
         and coalesce(b.contract_sent_at, b.created_at) <= p_now - interval '12 hours'
         and u.since is distinct from coalesce(b.contract_sent_at, b.created_at)
    ), mark as (
      insert into public.push_unsigned (booking_id, since) select id, since from due
      on conflict (booking_id) do update set since = excluded.since
    )
    select array_agg(id order by checkin), string_agg(line, E'\n' order by checkin), count(*) into v_ids, v_text, v_n from due;
    if v_n = 1 then
      perform public.push_add('unsigned', '⏰ ما وقّع العقد', v_text || '. مرّت 12 ساعة، اضغط لتذكيره.', v_ids[1]);
    elsif v_n > 1 then
      perform public.push_add('unsigned', '⏰ عقود ما توقّعت: ' || v_n, v_text, null);
    end if;
  end if;

  -- دخول بكرة: مرة واحدة من الساعة 6 مساءً
  if extract(hour from v_local) >= 18 and exists (select 1 from public.push_config c where c.id = 1 and c.last_arrivals is distinct from v_today) then
    update public.push_config set last_arrivals = v_today where id = 1;
    select string_agg('كنف ' || b.unit || ': ' || left(b.guest_name, 40) ||
        case when b.total > b.paid then '، باقي ' || to_char(b.total - b.paid, 'FM999,999,990') || ' ريال' else '، مدفوع كامل' end ||
        case when b.status = 'pending' then '، ما وقّع' else '' end, E'\n' order by b.unit)
      into v_text from public.bookings b where b.checkin = v_today + 1 and b.status <> 'cancelled';
    if v_text is not null then perform public.push_add('arrivals', '🔑 دخول بكرة', v_text, null); end if;
  end if;

  -- لم يُستلم لأن الاستدعاء تعطّل: أعد المحاولة
  if exists (select 1 from public.push_outbox where claimed_at is null and created_at between now() - interval '12 hours' and now() - interval '1 minute') then
    perform public.push_kick();
  end if;
end $$;

-- ---------- من التطبيق ----------
create or replace function public.push_state(p_endpoint text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.push_allowed(auth.uid()) then return null; end if;
  return jsonb_build_object('key', (select vapid->>'public' from public.push_config where id = 1),
    'kinds', (select to_jsonb(s.kinds) from public.push_subs s where s.endpoint = p_endpoint and s.user_id = auth.uid()));
end $$;
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_kinds text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.push_allowed(auth.uid()) then raise exception 'الإشعارات للمالك وموظف الحجوزات فقط'; end if;
  if p_endpoint !~ '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/' then
    raise exception 'هذا المتصفح غير مدعوم للإشعارات';
  end if;
  if p_kinds is null or not p_kinds <@ array['signed', 'unsigned', 'arrivals', 'new'] then raise exception 'نوع إشعار غير معروف'; end if;
  if (select count(*) from public.push_subs where user_id = auth.uid() and endpoint <> p_endpoint) >= 10 then
    delete from public.push_subs where endpoint = (select endpoint from public.push_subs where user_id = auth.uid() order by created_at limit 1);
  end if;
  insert into public.push_subs (endpoint, user_id, p256dh, auth, kinds) values (p_endpoint, auth.uid(), p_p256dh, p_auth, p_kinds)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, kinds = excluded.kinds;
end $$;
create or replace function public.push_unsubscribe(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subs where endpoint = p_endpoint and user_id = auth.uid();
$$;
create or replace function public.push_test(p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.push_allowed(auth.uid()) or not exists (select 1 from public.push_subs where endpoint = p_endpoint and user_id = auth.uid()) then
    raise exception 'فعّل الإشعارات أولًا';
  end if;
  if exists (select 1 from public.push_outbox where endpoint = p_endpoint and created_at > now() - interval '10 seconds') then return; end if;
  insert into public.push_outbox (kind, title, body, endpoint) values ('test', '🔔 إشعارات كنف شغّالة', 'بتوصلك التنبيهات على هذا الجهاز.', p_endpoint);
  perform public.push_kick();
end $$;

-- ---------- لدالة send-push فقط ----------
create or replace function public.push_claim(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_vapid jsonb; v_jobs jsonb;
begin
  select vapid into v_vapid from public.push_config where id = 1 and call_key = p_key;
  if not found then return null; end if;
  if v_vapid is null then return jsonb_build_object('vapid', null, 'jobs', '[]'::jsonb, 'subs', '[]'::jsonb); end if;
  with take as (
    select id from public.push_outbox where claimed_at is null and created_at > now() - interval '12 hours' order by id limit 20 for update skip locked
  ), got as (
    update public.push_outbox o set claimed_at = now() from take where o.id = take.id returning o.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'body', body, 'booking_id', booking_id, 'skip_user', skip_user, 'endpoint', endpoint)), '[]'::jsonb)
    into v_jobs from got;
  return jsonb_build_object('vapid', v_vapid, 'jobs', v_jobs, 'subs', case when v_jobs = '[]'::jsonb then '[]'::jsonb else
    (select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'user_id', s.user_id, 'p256dh', s.p256dh, 'auth', s.auth, 'kinds', s.kinds)), '[]'::jsonb)
       from public.push_subs s where public.push_allowed(s.user_id)) end);
end $$;
create or replace function public.push_set_vapid(p_key text, p_vapid jsonb) returns void
language sql security definer set search_path = '' as $$
  update public.push_config set vapid = p_vapid where id = 1 and call_key = p_key and vapid is null;
$$;
create or replace function public.push_drop(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subs where endpoint = p_endpoint;
$$;

revoke all on function public.push_allowed(uuid), public.push_kick(), public.push_add(text, text, text, uuid, uuid), public.push_line(public.bookings),
  public.push_on_booking(), public.restart_sign_clock(), public.push_tick(timestamptz), public.push_state(text), public.push_subscribe(text, text, text, text[]),
  public.push_unsubscribe(text), public.push_test(text), public.push_claim(text), public.push_set_vapid(text, jsonb), public.push_drop(text)
  from public, anon, authenticated;
grant execute on function public.push_state(text), public.push_subscribe(text, text, text, text[]), public.push_unsubscribe(text), public.push_test(text) to authenticated;
grant execute on function public.push_claim(text), public.push_set_vapid(text, jsonb), public.push_drop(text) to service_role;

-- المفتاح يولَّد هنا ولا يخرج من قاعدة البيانات
insert into public.push_config (id, url, call_key)
  values (1, 'https://dvdyulaijyvfhrdixpjz.supabase.co/functions/v1/send-push', encode(extensions.gen_random_bytes(32), 'hex'))
  on conflict (id) do nothing;
select cron.schedule('knf-push', '*/5 * * * *', 'select public.push_tick()');
select cron.schedule('knf-cron-clean', '17 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
select public.push_kick();
