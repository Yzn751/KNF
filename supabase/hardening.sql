-- تقوية إضافية لا تغيّر طريقة الاستخدام. شغّله بعد roles.sql، وتكراره آمن.

-- 1) دوال منع التعارض: مسار بحث ثابت
alter function public.check_booking_vs_blocks() set search_path = '';
alter function public.check_block_vs_bookings() set search_path = '';

-- 2) صلاحيات لا يحتاجها التطبيق (TRUNCATE لا تخضع لقواعد RLS)
revoke truncate, trigger, references on public.bookings, public.blocks, public.settings, public.staff, public.owners from anon, authenticated;

-- 3) أي جدول أو دالة تُضاف لاحقًا تكون مقفلة حتى تُفتح عمدًا
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;

-- 4) رابط العقد يرجّع ما يظهر في العقد فقط، بدون مصدر الحجز وتاريخ إنشائه
create or replace function public.contract_json(b public.bookings) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', b.id, 'unit', b.unit, 'guest_name', b.guest_name, 'phone', b.phone,
    'nationality', b.nationality, 'national_id', b.national_id,
    'checkin', b.checkin, 'checkout', b.checkout, 'total', b.total,
    'deposit', b.deposit, 'paid', b.paid,
    'security_deposit', b.security_deposit, 'status', b.status,
    'signature', b.signature, 'signed_at', b.signed_at, 'sign_method', b.sign_method
  ) || coalesce(b.signed_terms, public.current_terms());
$$;
