-- حفظ العقود الموقّعة في جوجل درايف. شغّله بعد hardening.sql، وتكراره آمن.

-- 1) نص الشروط يُحفظ في الإعدادات حتى يُجمَّد مع كل توقيع (كان فارغًا والتطبيق يعرض النص الافتراضي)
update public.settings set terms_ar = $t$لن يسمح بدخول واستلام الاستراحة قبل دفع كامل قيمة الإيجار ودفع تأمين مسترد بقيمة (٥٠٠ ريال).
يبدأ وقت الإيجار من الساعة الثالثة ظهراً من نفس اليوم إلى الساعة الثالثة فجراً من اليوم التالي ولا يوجد مبيت.
يلتزم المستأجر وضيوفه بالتقيد بالتعاليم الإسلامية والآداب والأنظمة المعمول بها في المملكة والالتزام بعدم إزعاج الجيران ورفع الأصوات.
يقر المستأجر بمسؤوليته المدنية والجنائية والصحية عن الأشخاص المتواجدين داخل الاستراحة وسلامتهم.
المستأجر مسؤولية كاملة عن حالات الإصابات والغرق لا قدر الله التي تحصل داخل الاستراحة دون أدنى مسؤولية على الطرف الأول.
الاستراحة غير مسؤولة عن الأغراض التي يتركها المستأجر ولا يحق له العودة للمطالبة بها ويجب ان ياخذ معه جميع الاغراض والتنسيقات التي قام بإحضارها عند خروجه مباشره حيث يتم تنظيف الاستراحة بعد خروجه مباشرة واخراج جميع الاغراض الموجوده بعده لتجهيز المنتجع للعميل التالي.
يقر المستأجر بأنه استلم الاستراحة وهي في أفضل حال دون تلفيات أو أضرار، ويلتزم بتسليمها نظيفة بدون تلفيات وإذا وجد تلفيات أو أضرار عند استلامه يجب عليه توثيقها واشعارنا بها في حينه لاخلاء مسؤوليته.
لا يحق للمستأجر المطالبة بأجر الاستراحة أو جزء منه في حال إلغائه للحجز لأي سبب، ولا يوجد تاجيل او تغيير لموعد الحجز بعد 24 ساعه من تحويل العربون.
في حال انقطاع الكهرباء من شركة الكهرباء أو أي خلل خارج عن إرادة المنتجع لا تتحمل الإدارة أي تعويضات عن هذا الخلل.
يلتزم المستأجر بالخروج من الاستراحة قبل الساعة الثالثة فجراً، وفي حال تجاوز الوقت المحدد فإنه ملزم بدفع مبلغ إضافي 200 ريال لكل ساعة تأخير.
يحق للمالك إخراج المستأجر بأي وقت أثناء سريان العقد في حال مخالفة أي بند.
يجب الحرص على نظافة الاستراحة وعند وجود سوء نظافة متعمد وغير حضاري أو تلفيات سوف يتم خصمها من التأمين وإذا تجاوزت قيمتها مبلغ التأمين يعتبر هذا العقد سندًا لأمر للمطالبة بقيمة التلفيات والأضرار أمام الجهات القضائية.
يمنع إشعال النار والشيشه والمعسلات بجميع انواعها.
يجب على المستأجر الإلتزام بالطاقه الإستيعابيه للمنتجع وعدم السماح بزيادة العدد.
يعتبر هذا العقد سارياً حتى في حال عدم توقيع الطرف الثاني عليه، ويكتفى بالحوالة البنكية بالموافقة والقبول على شروط العقد.
يقر الطرفين بأنه في حال وجود نزاع لا سمح الله يتم عمل اجتماع ممثلين عن الطرفين لحل الخلاف بطريقة ودية خلال أسبوعين وإذا لم يتم التوصل لحل، فإن الجهات القضائية والشبه قضائية هي المختصة ولها بالنظر.$t$ where id = 1 and coalesce(terms_ar, '') = '';
update public.settings set terms_en = $t$Entry and handover of the property will not be permitted prior to paying the full rental amount and a refundable security deposit of (500 SAR).
The rental period begins at 3:00 PM on the same day and ends at 3:00 AM on the following day.
The tenant and their guests are obligated to adhere to Islamic teachings, public morals, and the applicable laws in the Kingdom, and commit to not disturbing the neighbors or raising their voices.
The tenant acknowledges full civil, criminal, and health responsibility for the safety of all individuals present inside the property.
The tenant assumes full responsibility for any injuries or drowning incidents (God forbid) that may occur within the property, without any liability on the First Party (the management/owner).
The property management is not responsible for any belongings left behind by the tenant, and the tenant has no right to return to claim them. The tenant must take all their belongings and event decorations with them immediately upon departure, as the property is cleaned and all remaining items are discarded right after their exit to prepare the resort for the next customer.
The tenant acknowledges receiving the property in optimal condition without any damages, and commits to returning it clean and damage-free. If any damages or defects are found upon receiving the property, the tenant must document and report them immediately to be absolved of responsibility.
The tenant is not entitled to claim a refund of the rental fee, or any part thereof, in the event of canceling the reservation for any reason.
In the event of a power outage from the electricity company or any malfunction beyond the resort's control, the management shall not be liable for any compensation.
The tenant must vacate the property before 3:00 AM. If the specified time is exceeded, the tenant is obligated to pay an additional fee of 200 SAR for each hour of delay.
The owner reserves the right to evict the tenant at any time during the contract period in the event of a violation of any clause.
Care must be taken to maintain the cleanliness of the property. In the event of intentional and uncivilized poor hygiene or property damage, the cost will be deducted from the security deposit. If the repair costs exceed the deposit amount, this contract serves as a promissory note to claim the value of the damages before judicial authorities.
Lighting fires and using shisha (hookah) of all types are strictly prohibited.
The tenant must adhere to the resort's maximum capacity and is not permitted to exceed the allowed number of guests.
This contract is considered valid and binding even if not signed by the Second Party (the tenant). The bank transfer alone serves as conclusive consent and acceptance of the contract's terms.$t$ where id = 1 and coalesce(terms_en, '') = '';

-- عقود وُقّعت والنص فارغ: نثبّت النص نفسه الذي كان ظاهرًا للزبون
alter table public.bookings disable trigger trg_protect_signed_contract;
update public.bookings b set signed_terms = b.signed_terms || jsonb_build_object('terms_ar', s.terms_ar, 'terms_en', s.terms_en)
  from public.settings s where s.id = 1 and b.signature is not null and coalesce(b.signed_terms->>'terms_ar', '') = '' and b.signed_terms is not null;
alter table public.bookings enable trigger trg_protect_signed_contract;

-- 2) الربط (بصمة المفتاح فقط) وسجل ما حُفظ
create table if not exists public.drive_link (
  id int primary key default 1 check (id = 1),
  key_hash text check (key_hash ~ '^[0-9a-f]{64}$'),
  folder_id text,
  linked_at timestamptz,
  last_seen timestamptz
);
create table if not exists public.contract_archive (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  signed_at timestamptz not null,
  archived_at timestamptz not null default now()
);
alter table public.drive_link enable row level security;
alter table public.contract_archive enable row level security;
revoke all on public.drive_link, public.contract_archive from public, anon, authenticated;

-- 3) للمالك من التطبيق
create or replace function public.link_drive(p_hash text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'هذا الإجراء للمالك فقط'; end if;
  if p_hash is not null and p_hash !~ '^[0-9a-f]{64}$' then raise exception 'مفتاح غير صالح'; end if;
  insert into public.drive_link (id, key_hash, linked_at, last_seen) values (1, p_hash, now(), null)
  on conflict (id) do update set key_hash = excluded.key_hash, linked_at = now(), last_seen = null;
end $$;
create or replace function public.drive_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then return null; end if;
  return jsonb_build_object(
    'linked', exists (select 1 from public.drive_link where key_hash is not null),
    'last_seen', (select last_seen from public.drive_link where id = 1),
    'saved', (select count(*) from public.contract_archive),
    'waiting', (select count(*) from public.bookings b left join public.contract_archive a on a.booking_id = b.id
                 where b.signature is not null and a.signed_at is distinct from b.signed_at));
end $$;

-- 4) للخادم فقط (drive-archive)
create or replace function public.drive_link_folder(p_hash text) returns text
language sql security definer set search_path = '' as $$
  update public.drive_link set last_seen = now() where id = 1 and key_hash = p_hash returning folder_id;
$$;
create or replace function public.contracts_to_archive(p_limit int) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select public.contract_json(b) from public.bookings b left join public.contract_archive a on a.booking_id = b.id
   where b.signature is not null and b.signed_at is not null and a.signed_at is distinct from b.signed_at
   order by b.signed_at limit least(p_limit, 20);
$$;
create or replace function public.mark_contract_archived(p_id uuid, p_signed_at timestamptz) returns boolean
language sql security definer set search_path = '' as $$
  with x as (
    insert into public.contract_archive (booking_id, signed_at)
    select b.id, b.signed_at from public.bookings b where b.id = p_id and b.signed_at = p_signed_at and b.signature is not null
    on conflict (booking_id) do update set signed_at = excluded.signed_at, archived_at = now() returning 1)
  select exists (select 1 from x);
$$;
revoke all on function public.link_drive(text), public.drive_status(), public.drive_link_folder(text),
  public.contracts_to_archive(int), public.mark_contract_archived(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.link_drive(text), public.drive_status() to authenticated;
grant execute on function public.drive_link_folder(text), public.contracts_to_archive(int), public.mark_contract_archived(uuid, timestamptz) to service_role;
