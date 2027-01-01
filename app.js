"use strict";
// لا نعمل داخل إطار في موقع آخر، حتى لا يُخدع أحد بالضغط على أزرار التطبيق أو توقيع عقد
if (window.top !== window.self) { document.documentElement.innerHTML = ""; throw new Error("framed"); }
/* ============================================================
   كنف KNF — تطبيق حجوزات PWA
   يعمل بوضعين:
   1) وضع تجريبي محلي (localStorage) إذا لم تُضبط إعدادات Supabase.
   2) وضع فعلي مع Supabase (Auth للمالك + RLS + دوال RPC للزبون).
   ============================================================ */

const SOURCES = ["واتساب","اتصال","إنستقرام","تيك توك","زبون سابق","من طرف زبون","زار الموقع","مباشر","أخرى"];
const UNITS = [1, 2];
const STATUS_AR = { pending: "معلّق — بانتظار التوقيع", confirmed: "مؤكد", cancelled: "ملغي" };

const DEFAULT_TERMS_AR = [
"لن يسمح بدخول واستلام الاستراحة قبل دفع كامل قيمة الإيجار ودفع تأمين مسترد بقيمة (٥٠٠ ريال).",
"يبدأ وقت الإيجار من الساعة الثالثة ظهراً من نفس اليوم إلى الساعة الثالثة فجراً من اليوم التالي ولا يوجد مبيت.",
"يلتزم المستأجر وضيوفه بالتقيد بالتعاليم الإسلامية والآداب والأنظمة المعمول بها في المملكة والالتزام بعدم إزعاج الجيران ورفع الأصوات.",
"يقر المستأجر بمسؤوليته المدنية والجنائية والصحية عن الأشخاص المتواجدين داخل الاستراحة وسلامتهم.",
"المستأجر مسؤولية كاملة عن حالات الإصابات والغرق لا قدر الله التي تحصل داخل الاستراحة دون أدنى مسؤولية على الطرف الأول.",
"الاستراحة غير مسؤولة عن الأغراض التي يتركها المستأجر ولا يحق له العودة للمطالبة بها ويجب ان ياخذ معه جميع الاغراض والتنسيقات التي قام بإحضارها عند خروجه مباشره حيث يتم تنظيف الاستراحة بعد خروجه مباشرة واخراج جميع الاغراض الموجوده بعده لتجهيز المنتجع للعميل التالي.",
"يقر المستأجر بأنه استلم الاستراحة وهي في أفضل حال دون تلفيات أو أضرار، ويلتزم بتسليمها نظيفة بدون تلفيات وإذا وجد تلفيات أو أضرار عند استلامه يجب عليه توثيقها واشعارنا بها في حينه لاخلاء مسؤوليته.",
"لا يحق للمستأجر المطالبة بأجر الاستراحة أو جزء منه في حال إلغائه للحجز لأي سبب، ولا يوجد تاجيل او تغيير لموعد الحجز بعد 24 ساعه من تحويل العربون.",
"في حال انقطاع الكهرباء من شركة الكهرباء أو أي خلل خارج عن إرادة المنتجع لا تتحمل الإدارة أي تعويضات عن هذا الخلل.",
"يلتزم المستأجر بالخروج من الاستراحة قبل الساعة الثالثة فجراً، وفي حال تجاوز الوقت المحدد فإنه ملزم بدفع مبلغ إضافي 200 ريال لكل ساعة تأخير.",
"يحق للمالك إخراج المستأجر بأي وقت أثناء سريان العقد في حال مخالفة أي بند.",
"يجب الحرص على نظافة الاستراحة وعند وجود سوء نظافة متعمد وغير حضاري أو تلفيات سوف يتم خصمها من التأمين وإذا تجاوزت قيمتها مبلغ التأمين يعتبر هذا العقد سندًا لأمر للمطالبة بقيمة التلفيات والأضرار أمام الجهات القضائية.",
"يمنع إشعال النار والشيشه والمعسلات بجميع انواعها.",
"يجب على المستأجر الإلتزام بالطاقه الإستيعابيه للمنتجع وعدم السماح بزيادة العدد.",
"يعتبر هذا العقد سارياً حتى في حال عدم توقيع الطرف الثاني عليه، ويكتفى بالحوالة البنكية بالموافقة والقبول على شروط العقد.",
"يقر الطرفين بأنه في حال وجود نزاع لا سمح الله يتم عمل اجتماع ممثلين عن الطرفين لحل الخلاف بطريقة ودية خلال أسبوعين وإذا لم يتم التوصل لحل، فإن الجهات القضائية والشبه قضائية هي المختصة ولها بالنظر."
].join("\n");

const DEFAULT_TERMS_EN = [
"Entry and handover of the property will not be permitted prior to paying the full rental amount and a refundable security deposit of (500 SAR).",
"The rental period begins at 3:00 PM on the same day and ends at 3:00 AM on the following day.",
"The tenant and their guests are obligated to adhere to Islamic teachings, public morals, and the applicable laws in the Kingdom, and commit to not disturbing the neighbors or raising their voices.",
"The tenant acknowledges full civil, criminal, and health responsibility for the safety of all individuals present inside the property.",
"The tenant assumes full responsibility for any injuries or drowning incidents (God forbid) that may occur within the property, without any liability on the First Party (the management/owner).",
"The property management is not responsible for any belongings left behind by the tenant, and the tenant has no right to return to claim them. The tenant must take all their belongings and event decorations with them immediately upon departure, as the property is cleaned and all remaining items are discarded right after their exit to prepare the resort for the next customer.",
"The tenant acknowledges receiving the property in optimal condition without any damages, and commits to returning it clean and damage-free. If any damages or defects are found upon receiving the property, the tenant must document and report them immediately to be absolved of responsibility.",
"The tenant is not entitled to claim a refund of the rental fee, or any part thereof, in the event of canceling the reservation for any reason.",
"In the event of a power outage from the electricity company or any malfunction beyond the resort's control, the management shall not be liable for any compensation.",
"The tenant must vacate the property before 3:00 AM. If the specified time is exceeded, the tenant is obligated to pay an additional fee of 200 SAR for each hour of delay.",
"The owner reserves the right to evict the tenant at any time during the contract period in the event of a violation of any clause.",
"Care must be taken to maintain the cleanliness of the property. In the event of intentional and uncivilized poor hygiene or property damage, the cost will be deducted from the security deposit. If the repair costs exceed the deposit amount, this contract serves as a promissory note to claim the value of the damages before judicial authorities.",
"Lighting fires and using shisha (hookah) of all types are strictly prohibited.",
"The tenant must adhere to the resort's maximum capacity and is not permitted to exceed the allowed number of guests.",
"This contract is considered valid and binding even if not signed by the Second Party (the tenant). The bank transfer alone serves as conclusive consent and acceptance of the contract's terms."
].join("\n");

const DEFAULT_SETTINGS = {
  terms_ar: DEFAULT_TERMS_AR,
  terms_en: DEFAULT_TERMS_EN,
  checkin_time: "15:00",
  checkout_time: "03:00",
  default_security: 500
};

/* ---------- أدوات ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = (n) => (Number(n) || 0).toLocaleString("ar-SA-u-ca-gregory-nu-latn") + " ريال";
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(16).slice(2));
function newToken() {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("show"), Math.max(3400, String(msg).length * 75)); // الرسالة الطويلة تبقى أطول
}
const pad = (n) => String(n).padStart(2, "0");
function toISODate(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function parseDate(iso) { const [y, m, d] = String(iso).split("-").map(Number); return new Date(y, m - 1, d); }
function addDays(iso, n) { const d = parseDate(iso); d.setDate(d.getDate() + n); return toISODate(d); }
function todayISO() { return toISODate(new Date()); }
// يوم التشغيل: قبل وقت الخروج فجرًا نبقى على ليلة أمس لأن الضيف ما زال موجودًا
function opDay() {
  const s = state.settings, now = new Date(), t = pad(now.getHours()) + ":" + pad(now.getMinutes());
  return s.checkout_time < s.checkin_time && t < s.checkout_time ? addDays(todayISO(), -1) : todayISO();
}
// يمنع الضغط المتكرر ويبين أن العمل جارٍ
async function busy(btn, fn) {
  if (!btn || btn.disabled) return;
  const old = btn.innerHTML;
  btn.disabled = true; btn.textContent = "لحظة…";
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = old; }
}
const GREG = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const MON_FMT = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "long" });
const DAY_FMT = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long" });
const MADE_FMT = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
const MONTH_FMT = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "long", year: "numeric" });
const MONTH_NAME = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "long" });
let HIJRI_FMT = null;
try { HIJRI_FMT = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "long", year: "numeric" }); } catch (e) {}
function fmtGreg(iso) { return iso ? GREG.format(parseDate(iso)) : "—"; }
function fmtHijri(iso) { return iso && HIJRI_FMT ? HIJRI_FMT.format(parseDate(iso)) : "—"; }
function fmtTime(t) {
  const [h, m] = String(t || "15:00").split(":").map(Number);
  const suffix = h < 12 ? "صباحًا" : "مساءً";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ":" + pad(m || 0) + " " + suffix;
}
function nightsOf(b) {
  return Math.max(1, Math.round((parseDate(b.checkout) - parseDate(b.checkin)) / 86400000));
}
function rangesOverlap(a1, a2, b1, b2) { return a1 < b2 && b1 < a2; }
function normalizePhone(p) {
  let d = String(p || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "966" + d.slice(1);
  if (/^5\d{8}$/.test(d)) d = "966" + d;
  return d;
}
const remainingOf = (b) => Math.max(0, (Number(b.total) || 0) - (Number(b.paid) || 0));
const arDigits = (v) => String(v == null ? "" : v).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
// +966 5xxxxxxxx و 5xxxxxxxx تصير 05xxxxxxxx
function localPhone(v) {
  const d = arDigits(v).replace(/\D/g, "").replace(/^00/, "");
  return /^9660?5\d{8}$/.test(d) ? "0" + d.slice(-9) : /^5\d{8}$/.test(d) ? "0" + d : d;
}
// رقم من خارج السعودية: خليجي، أو مكتوب بـ + أو 00
function foreignPhone(raw) {
  const t = arDigits(raw).trim(), d = localPhone(t);
  return /^(?:(?:965|968|973|974)\d{8}|9715\d{8})$/.test(d) || (/^(\+|00)/.test(t) && !d.startsWith("966") && !d.startsWith("05") && d.length >= 10 && d.length <= 15);
}
// للبحث: أحمد = احمد، فاطمة = فاطمه
const plain = (v) => arDigits(v).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
function isSigImage(s) { return /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(String(s || "")); }
// بيانات العقد التي لا تتغير بعد التوقيع إلا بتوقيع جديد
const CONTRACT_FIELDS = ["unit", "guest_name", "phone", "nationality", "national_id", "checkin", "checkout", "total", "deposit", "security_deposit"];
const EDIT_FIELDS = CONTRACT_FIELDS.concat(["source", "paid", "notes"]);
const NUM_FIELDS = ["unit", "total", "deposit", "security_deposit", "paid"];
function sameField(k, x, y) {
  return NUM_FIELDS.includes(k) ? (Number(x) || 0) === (Number(y) || 0) : String(x == null ? "" : x) === String(y == null ? "" : y);
}
function staleError() {
  const e = new Error("تغيّر هذا الحجز أو وقّعه الزبون قبل حفظك. تحدّثت البيانات، راجعها وأعد المحاولة.");
  e.stale = true;
  return e;
}

/* ---------- حالة التطبيق ---------- */
const CFG = window.KNF_CONFIG || {};
const ROLE_AR = { owner: "المالك", editor: "موظف حجوزات", viewer: "مشاهدة المتاح فقط" };
const isOwner = () => state.role === "owner";
const canEdit = () => state.role === "owner" || state.role === "editor";
const SUPA_ON = !!(CFG.supabaseUrl && CFG.supabaseAnonKey);
const state = {
  tab: "home",
  bookings: [],
  blocks: [],
  settings: Object.assign({}, DEFAULT_SETTINGS),
  calMonth: null,       // Date أول الشهر المعروض
  calUnit: 1,
  search: "",
  filter: "all",
  user: null,
  role: null,           // owner | editor | viewer
  shown: 30,            // عدد الحجوزات المعروضة
  loading: true
};

/* ============================================================
   طبقة البيانات
   ============================================================ */
const LS_KEY = "knf-demo-v1";
const LS_TOKENS = "knf-sign-tokens-v1"; // روابط التوقيع المحفوظة على جهاز المالك
function loadTokenMap() { try { return JSON.parse(localStorage.getItem(LS_TOKENS) || "{}"); } catch (e) { return {}; } }
function tokenFor(bookingId) { return loadTokenMap()[bookingId] || null; }

// المشاهد يستلم تواريخ فقط بدون أي بيانات عملاء
function availabilityData(rows) {
  return {
    bookings: rows.filter((r) => r.kind !== "closed").map((r, i) => ({ id: "v" + i, unit: r.unit, checkin: r.from_date, checkout: r.to_date, status: r.kind })),
    blocks: rows.filter((r) => r.kind === "closed").map((r, i) => ({ id: "k" + i, unit: r.unit, from_date: r.from_date, to_date: r.to_date })),
    settings: Object.assign({}, DEFAULT_SETTINGS)
  };
}
const LocalStore = {
  async role() { return localStorage.getItem("knf-demo-role") || "owner"; },
  async signatureOf(b) { return (this.read().bookings.find((x) => x.id === b.id) || {}).signature || null; },
  async listStaff() { return JSON.parse(localStorage.getItem("knf-demo-staff") || "[]"); },
  async staffAction(body) {
    let l = await this.listStaff();
    if (body.action === "create") l.push({ user_id: uid(), name: body.name, email: body.email, role: body.role });
    if (body.action === "role") l.forEach((x) => { if (x.user_id === body.user_id) x.role = body.role; });
    if (body.action === "remove") l = l.filter((x) => x.user_id !== body.user_id);
    localStorage.setItem("knf-demo-staff", JSON.stringify(l));
  },
  read() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_KEY) || "null");
      if (raw) return raw;
    } catch (e) {}
    return { bookings: [], blocks: [], settings: Object.assign({}, DEFAULT_SETTINGS) };
  },
  write(data) { localStorage.setItem(LS_KEY, JSON.stringify(data)); },
  async loadAll() {
    const d = this.read();
    if (state.role === "viewer") {
      return availabilityData((d.bookings || []).filter((b) => b.status !== "cancelled")
        .map((b) => ({ unit: b.unit, from_date: b.checkin, to_date: b.checkout, kind: b.status }))
        .concat((d.blocks || []).map((b) => ({ unit: b.unit, from_date: b.from_date, to_date: b.to_date, kind: "closed" }))));
    }
    return { bookings: d.bookings || [], blocks: d.blocks || [], settings: Object.assign({}, DEFAULT_SETTINGS, d.settings || {}) };
  },
  async saveBooking(b) {
    const d = this.read();
    const i = d.bookings.findIndex((x) => x.id === b.id);
    if (i >= 0) d.bookings[i] = b; else d.bookings.push(b);
    this.write(d); return b;
  },
  async patchBooking(b, patch, guarded) {
    const d = this.read();
    const row = d.bookings.find((x) => x.id === b.id);
    if (!row || (guarded && (row.signed_at || null) !== (b.signed_at || null))) throw staleError();
    if ("signature" in patch) patch = Object.assign({}, patch, { signed_terms: patch.signature ? termsOf(d.settings) : null });
    Object.assign(row, patch);
    this.write(d); return row;
  },
  async deleteBooking(id) {
    const d = this.read();
    d.bookings = d.bookings.filter((x) => x.id !== id);
    this.write(d);
  },
  async saveBlock(bl) {
    const d = this.read();
    const i = d.blocks.findIndex((x) => x.id === bl.id);
    if (i >= 0) d.blocks[i] = bl; else d.blocks.push(bl);
    this.write(d); return bl;
  },
  async deleteBlock(id) {
    const d = this.read();
    d.blocks = d.blocks.filter((x) => x.id !== id);
    this.write(d);
  },
  async saveSettings(s) {
    const d = this.read(); d.settings = s; this.write(d); return s;
  },
  async getContract(token) {
    const d = this.read();
    const b = d.bookings.find((x) => x.sign_token === token && x.status !== "cancelled");
    if (!b) return null;
    return contractView(b, Object.assign({}, DEFAULT_SETTINGS, d.settings || {}));
  },
  async signContract(token, signature) {
    const d = this.read();
    const b = d.bookings.find((x) => x.sign_token === token && x.status !== "cancelled");
    if (!b) throw new Error("رابط العقد غير صالح أو أُلغي.");
    if (b.signature) throw new Error("العقد موقّع من قبل");
    if (!isSigImage(signature)) throw new Error("توقيع غير صالح");
    b.signature = signature;
    b.signed_terms = termsOf(d.settings);
    b.signed_at = new Date().toISOString();
    b.sign_method = "link";
    b.status = "confirmed";
    this.write(d);
    return contractView(b, Object.assign({}, DEFAULT_SETTINGS, d.settings || {}));
  }
};

function termsOf(s) {
  s = Object.assign({}, DEFAULT_SETTINGS, s || {});
  return { terms_ar: s.terms_ar, terms_en: s.terms_en, checkin_time: s.checkin_time, checkout_time: s.checkout_time };
}
function contractView(b, settings) {
  // العقد الموقّع يُعرض بشروطه وقت التوقيع
  settings = Object.assign({}, settings, b.signed_terms || {});
  return {
    id: b.id, unit: b.unit, guest_name: b.guest_name, phone: b.phone,
    nationality: b.nationality, national_id: b.national_id, source: b.source,
    checkin: b.checkin, checkout: b.checkout, total: b.total, deposit: b.deposit,
    deposit_rule: b.deposit_rule, paid: b.paid, security_deposit: b.security_deposit,
    status: b.status, signature: b.signature || null, signed_at: b.signed_at || null,
    sign_method: b.sign_method || null, created_at: b.created_at,
    terms_ar: settings.terms_ar, terms_en: settings.terms_en,
    checkin_time: settings.checkin_time, checkout_time: settings.checkout_time
  };
}

/* ---------- Supabase عبر REST مباشرة (بدون مكتبات) ---------- */
const Supa = {
  session() {
    try { return JSON.parse(localStorage.getItem("knf-supa-session") || "null"); } catch (e) { return null; }
  },
  setSession(s) {
    if (s) localStorage.setItem("knf-supa-session", JSON.stringify(s));
    else localStorage.removeItem("knf-supa-session");
  },
  async req(path, opts) {
    opts = opts || {};
    const headers = Object.assign({
      "apikey": CFG.supabaseAnonKey,
      "Content-Type": "application/json"
    }, opts.headers || {});
    const sess = this.session();
    headers["Authorization"] = "Bearer " + (opts.anon ? CFG.supabaseAnonKey : (sess && sess.access_token) || CFG.supabaseAnonKey);
    if (opts.prefer) headers["Prefer"] = opts.prefer;
    let res;
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    try { res = await fetch(CFG.supabaseUrl.replace(/\/$/, "") + path, {
      method: opts.method || "GET",
      headers, signal: ctl.signal,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }); } catch (e) { throw new Error("تعذّر الاتصال أو الشبكة بطيئة. تأكد من الإنترنت وأعد المحاولة."); }
    finally { clearTimeout(timer); }
    // انتهت الجلسة: جدّدها وأعد الطلب مرة واحدة
    if (res.status === 401 && !opts.anon && !opts._retried && await this.refresh()) {
      return this.req(path, Object.assign({}, opts, { _retried: true }));
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!res.ok) {
      const msg = (data && (data.message || data.msg || data.error_description || data.hint)) || ("خطأ " + res.status);
      const err = new Error(translateDbError(msg));
      err.status = res.status;
      throw err;
    }
    return data;
  },
  async login(email, password) {
    const data = await this.req("/auth/v1/token?grant_type=password", {
      method: "POST", anon: true, body: { email, password }
    });
    this.setSession({ access_token: data.access_token, refresh_token: data.refresh_token, user: data.user });
    return data.user;
  },
  // طلب تجديد واحد فقط حتى لو انتهت الجلسة أثناء عدة طلبات
  refresh() {
    if (!this._refreshing) {
      this._refreshing = this._refresh().finally(() => { this._refreshing = null; });
    }
    return this._refreshing;
  },
  async _refresh() {
    const sess = this.session();
    if (!sess || !sess.refresh_token) return null;
    try {
      const data = await this.req("/auth/v1/token?grant_type=refresh_token", {
        method: "POST", anon: true, body: { refresh_token: sess.refresh_token }
      });
      this.setSession({ access_token: data.access_token, refresh_token: data.refresh_token, user: data.user });
      return data.user;
    } catch (e) {
      // لا نحذف الجلسة بسبب انقطاع الإنترنت
      if (e.status >= 400 && e.status < 500 && e.status !== 429) this.setSession(null);
      return null;
    }
  },
  // يلغي الجلسة من الخادم أيضًا. others = الأجهزة الثانية فقط
  async endSession(scope) { return this.req("/auth/v1/logout?scope=" + scope, { method: "POST" }); },
  logout() { this.setSession(null); }
};

function translateDbError(msg) {
  const m = String(msg || "");
  if (/exclusion|conflict|overlap|تعارض/i.test(m)) return "تعارض: الوحدة محجوزة أو مغلقة في هذه التواريخ.";
  if (/Invalid login credentials/i.test(m)) return "البريد أو كلمة السر غير صحيحة.";
  if (/JWT|token/i.test(m)) return "انتهت جلسة الدخول، سجّل دخولك من جديد.";
  if (/rate limit|too many/i.test(m)) return "محاولات كثيرة، انتظر شوي وأعد المحاولة.";
  if (/row-level security|permission denied/i.test(m)) return "ما عندك صلاحية لهذا الإجراء.";
  if (!/[\u0600-\u06FF]/.test(m)) return "ما تم الحفظ، راجع البيانات وأعد المحاولة. (" + m.slice(0, 90) + ")";
  return m;
}

const BOOKING_COLS = "id,unit,guest_name,phone,nationality,national_id,source,checkin,checkout,total,deposit,deposit_rule,is_eid,paid,security_deposit,status,signed_at,sign_method,signed_terms,notes,created_at,sign_token,token_hash,contract_sent_at";
const SupaStore = {
  async role() { return Supa.req("/rest/v1/rpc/my_role", { method: "POST", body: {} }); },
  async signatureOf(b) {
    const out = await Supa.req("/rest/v1/bookings?select=signature&id=eq." + encodeURIComponent(b.id));
    return (out && out[0] && out[0].signature) || null;
  },
  async listStaff() { return (await Supa.req("/rest/v1/staff?select=user_id,name,email,role&order=created_at.asc")) || []; },
  async staffAction(body) { return Supa.req("/functions/v1/manage-staff", { method: "POST", body }); },
  async loadAll() {
    if (state.role === "viewer") {
      return availabilityData((await Supa.req("/rest/v1/rpc/get_availability", { method: "POST", body: {} })) || []);
    }
    const [bookings, blocks, settingsRows] = await Promise.all([
      this.allBookings(),
      Supa.req("/rest/v1/blocks?select=*&order=from_date.asc"),
      Supa.req("/rest/v1/settings?select=*&id=eq.1")
    ]);
    const s = (settingsRows && settingsRows[0]) || {};
    return {
      bookings: bookings || [],
      blocks: blocks || [],
      settings: Object.assign({}, DEFAULT_SETTINGS, {
        terms_ar: s.terms_ar || DEFAULT_SETTINGS.terms_ar,
        terms_en: s.terms_en || DEFAULT_SETTINGS.terms_en,
        checkin_time: (s.checkin_time || "15:00").slice(0, 5),
        checkout_time: (s.checkout_time || "03:00").slice(0, 5),
        default_security: s.default_security != null ? Number(s.default_security) : 500
      })
    };
  },
  async saveBooking(b) {
    const row = Object.assign({}, b);
    delete row._exists;
    const out = await Supa.req("/rest/v1/bookings?select=" + BOOKING_COLS, { method: "POST", body: row, prefer: "return=representation" });
    return (out && out[0]) || b;
  },
  async allBookings() {
    const all = [], size = 1000;
    for (;;) {
      const page = (await Supa.req("/rest/v1/bookings?select=" + BOOKING_COLS + "&order=checkin.asc,id.asc&limit=" + size + "&offset=" + all.length)) || [];
      all.push(...page);
      if (page.length < size) return all;
    }
  },
  // يرسل الحقول المتغيرة فقط. guarded: يرفض الحفظ إذا تغيّر التوقيع منذ آخر تحميل
  async patchBooking(b, patch, guarded) {
    const guard = !guarded ? "" : "&signed_at=" + (b.signed_at ? "eq." + encodeURIComponent(b.signed_at) : "is.null");
    const out = await Supa.req("/rest/v1/bookings?id=eq." + encodeURIComponent(b.id) + guard + "&select=" + BOOKING_COLS, {
      method: "PATCH", body: patch, prefer: "return=representation"
    });
    if (!out || !out.length) throw staleError();
    return out[0];
  },
  async deleteBooking(id) {
    await Supa.req("/rest/v1/bookings?id=eq." + encodeURIComponent(id), { method: "DELETE" });
  },
  async saveBlock(bl) {
    const isNew = !bl._exists;
    const row = Object.assign({}, bl); delete row._exists;
    let out;
    if (isNew) out = await Supa.req("/rest/v1/blocks", { method: "POST", body: row, prefer: "return=representation" });
    else out = await Supa.req("/rest/v1/blocks?id=eq." + encodeURIComponent(bl.id), { method: "PATCH", body: row, prefer: "return=representation" });
    return (out && out[0]) || bl;
  },
  async deleteBlock(id) {
    await Supa.req("/rest/v1/blocks?id=eq." + encodeURIComponent(id), { method: "DELETE" });
  },
  async saveSettings(s) {
    await Supa.req("/rest/v1/settings", {
      method: "POST",
      body: Object.assign({ id: 1 }, s),
      prefer: "resolution=merge-duplicates,return=representation"
    });
    return s;
  },
  async getContract(token) {
    const out = await Supa.req("/rest/v1/rpc/get_contract", { method: "POST", anon: true, body: { p_token: token } });
    return out || null;
  },
  async signContract(token, signature) {
    const out = await Supa.req("/rest/v1/rpc/sign_contract", {
      method: "POST", anon: true, body: { p_token: token, p_signature: signature }
    });
    if (!out) throw new Error("رابط العقد غير صالح أو أُلغي.");
    return out;
  }
};

const Store = SUPA_ON ? SupaStore : LocalStore;

/* ---------- منطق الحجوزات ---------- */
async function updateBooking(b, patch, guarded) {
  try {
    const saved = await Store.patchBooking(b, patch, guarded);
    Object.assign(b, patch, saved);
  } catch (e) {
    if (e.stale) { try { await loadData(); } catch (e2) {} closeModal(); render(); }
    throw e;
  }
}
function findConflict(unit, checkin, checkout, excludeId) {
  for (const b of state.bookings) {
    if (b.unit !== unit || b.status === "cancelled" || b.id === excludeId) continue;
    if (rangesOverlap(checkin, checkout, b.checkin, b.checkout)) return { type: "booking", item: b };
  }
  for (const bl of state.blocks) {
    if (bl.unit !== unit) continue;
    if (rangesOverlap(checkin, checkout, bl.from_date, bl.to_date)) return { type: "block", item: bl };
  }
  return null;
}
function dayStatus(unit, iso) {
  for (const bl of state.blocks) {
    if (bl.unit === unit && iso >= bl.from_date && iso < bl.to_date) return { kind: "closed", block: bl };
  }
  for (const b of state.bookings) {
    if (b.unit === unit && b.status !== "cancelled" && iso >= b.checkin && iso < b.checkout) {
      return { kind: b.status, booking: b };
    }
  }
  return { kind: "free" };
}
function signLink(token) {
  return location.origin + location.pathname + "?sign=" + token;
}
/* واتساب أو واتساب بزنس: اختيار محفوظ على هذا الجهاز */
const LS_WA = "knf-wa-app";
const waBiz = () => localStorage.getItem(LS_WA) === "business";
const waLabel = () => (waBiz() ? "إرسال العقد واتساب بزنس" : "إرسال العقد واتساب");
function waSwitch() {
  return '<div class="wa-pick"><span class="hint">الإرسال من:</span><span class="seg">' +
    [["normal", "واتساب"], ["business", "واتساب بزنس"]].map(([v, l]) =>
      '<button type="button" data-wa-app="' + v + '" class="' + ((v === "business") === waBiz() ? "active" : "") + '">' + l + "</button>").join("") + "</span></div>";
}
function bindWaSwitch(root) {
  $$("[data-wa-app]", root).forEach((el) => el.addEventListener("click", () => {
    localStorage.setItem(LS_WA, el.dataset.waApp);
    $$("[data-wa-app]").forEach((x) => x.classList.toggle("active", x.dataset.waApp === el.dataset.waApp));
    $$("#d-wa,[data-wa-booking]").forEach((x) => { x.textContent = waLabel(); });
  }));
}
function devicePlatform() {
  if (/android/i.test(navigator.userAgent)) return "android";
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) return "ios";
  return "desktop";
}
// رابط wa.me يفتح التطبيق الافتراضي، فنفتح تطبيق بزنس بالاسم على الجوال
function businessLink(url, platform) {
  const u = new URL(url), q = "send?phone=" + u.pathname.slice(1) + "&text=" + encodeURIComponent(u.searchParams.get("text") || "");
  if (platform === "android") return "intent://" + q + "#Intent;scheme=whatsapp;package=com.whatsapp.w4b;S.browser_fallback_url=" + encodeURIComponent(url) + ";end";
  if (platform === "ios") return "whatsapp-smb://" + q;
  return url;
}
function openWhatsApp(url) {
  const platform = devicePlatform();
  if (!waBiz() || platform === "desktop") { openUrl(url); return; }
  location.href = businessLink(url, platform);
  setTimeout(() => { if (!document.hidden && document.hasFocus()) toast("إذا ما انفتح واتساب بزنس، تأكد أنه مثبت أو اختر «واتساب»."); }, 3000);
}
function whatsappLink(b, token) {
  const lines = [
    "يسعدنا استضافتكم دائمًا، يرجى قبول العقد لتأكيد الحجز، شكرًا لك.",
    "افتح الرابط ووقّع العقد مباشرة، وبمجرد توقيعك يصير حجزك مؤكدًا:",
    "", // سطر فاضي قبل الرابط
    signLink(token)
  ];
  return "https://wa.me/" + normalizePhone(b.phone) + "?text=" + encodeURIComponent(lines.join("\n"));
}

/* ---------- الهيكل العام ---------- */
const TABS = [
  { id: "home", label: "الرئيسية", icon: "⌂", roles: ["owner", "editor"] },
  { id: "calendar", label: "التقويم", icon: "▦", roles: ["owner", "editor", "viewer"] },
  { id: "bookings", label: "الحجوزات", icon: "☰", roles: ["owner", "editor"] },
  { id: "more", label: "المزيد", icon: "⋯", roles: ["owner", "editor", "viewer"] },
  { id: "settings", label: "الإعدادات", icon: "⚙", roles: ["owner"] }
];
const myTabs = () => TABS.filter((t) => t.roles.includes(state.role));
const firstTab = () => (state.role === "viewer" ? "calendar" : "home");
// تعديلات الإعدادات ما تضيع بالغلط عند الانتقال
let settingsDirty = false;
const leaveSettings = () => !settingsDirty || confirm("عدّلت الإعدادات وما حفظتها. تنتقل وتتركها؟");
function go(tab) { if (!leaveSettings()) return; settingsDirty = false; state.tab = tab; if (tab !== firstTab()) guardBack(); render(); scrollTo(0, 0); if (Date.now() - lastSync > 10000) sync(); }

function logoHtml() {
  return '<div class="logo" aria-hidden="true"><img src="icons/icon-512-v3.png" alt=""></div>';
}
function demoBanner() {
  if (SUPA_ON) return "";
  return '<div class="banner">⚠️ <b>وضع تجريبي محلي:</b> البيانات محفوظة على هذا الجهاز فقط ولا تصل للزبون فعليًا. ' +
    'للتفعيل الحقيقي اربط قاعدة البيانات من «الإعدادات» (خطوات Supabase في ملف README).</div>';
}
function renderShell(contentHtml) {
  $("#app").innerHTML =
    '<header class="topbar"><div class="brand"><h1>منتجع كنف</h1><small>إدارة الحجوزات والعقود</small></div>' + logoHtml() +
    '<div class="top-btns"><button class="btn small secondary refresh" id="refresh" aria-label="تحديث">↻</button>' +
    (canEdit() ? '<button class="btn small" data-act="new-booking">+ حجز جديد</button>' : "") + "</div></header>" +
    '<main class="wrap">' + demoBanner() + contentHtml + "</main>" +
    '<nav class="bottomnav" style="grid-template-columns:repeat(' + myTabs().length + ',1fr)">' + myTabs().map((t) =>
      '<button data-tab="' + t.id + '" class="' + (state.tab === t.id ? "active" : "") + '">' +
      '<span class="ic">' + t.icon + "</span>" + t.label + "</button>").join("") + "</nav>";
  $$(".bottomnav button").forEach((btn) => btn.addEventListener("click", () => {
    state.filter = "all"; state.search = ""; state.shown = 30;
    if (btn.dataset.tab === "calendar") state.calMonth = null; // يفتح على الشهر الحالي
    go(btn.dataset.tab);
  }));
  $("#refresh").addEventListener("click", refreshNow);
  const nb = $('[data-act="new-booking"]');
  if (nb) nb.addEventListener("click", () => openMessageForm());
}

function bookingCard(b, compact) {
  const remaining = Math.max(0, (Number(b.total) || 0) - (Number(b.paid) || 0));
  return '<article class="booking"><div class="row"><div><b>' + esc(b.guest_name) + "</b> — كنف " + b.unit +
    '<div class="meta">الدخول: ' + fmtGreg(b.checkin) + " " + fmtTime(state.settings.checkin_time) +
    "<br>الخروج: " + fmtGreg(b.checkout) + " " + fmtTime(state.settings.checkout_time) +
    "<br>الجوال: " + esc(b.phone) + " · المصدر: " + esc(b.source || "—") +
    (b.created_at ? "<br>أُنشئ: " + esc(MADE_FMT.format(new Date(b.created_at))) : "") +
    (compact ? "" : "<br>الإجمالي: " + money(b.total) + " · المدفوع: " + money(b.paid) + " · المتبقي: " + money(remaining)) +
    '</div></div><span class="pill ' + b.status + '">' + STATUS_AR[b.status] + "</span></div>" +
    '<div class="btnrow"><button class="btn small secondary" data-open-booking="' + b.id + '">التفاصيل والعقد</button>' +
    (b.status !== "cancelled" ? '<button class="btn small wa" data-wa-booking="' + b.id + '">' + waLabel() + "</button>" : "") +
    "</div></article>";
}
function bindBookingCards(root) {
  $$("[data-open-booking]", root).forEach((el) => el.addEventListener("click", () => openBookingDetail(el.dataset.openBooking)));
  $$("[data-wa-booking]", root).forEach((el) => el.addEventListener("click", () => sendWhatsApp(el.dataset.waBooking)));
}

// الرابط محفوظ مع الحجز ويعمل من كل الأجهزة. الحجوزات القديمة: نستعيده من هذا الجهاز إن كان ما زال ساريًا
async function ensureToken(b) {
  if (b.sign_token) return b.sign_token;
  const local = tokenFor(b.id);
  if (local && b.token_hash && await sha256hex(local) === b.token_hash) {
    await updateBooking(b, { sign_token: local });
    return local;
  }
  if (local && b.token_hash && !confirm("رابط هذا العقد تغيّر من جهاز آخر. سيصدر رابط جديد ويتوقف أي رابط أُرسل قبله. متابعة؟")) return null;
  if (!local && b.token_hash && !confirm("رابط هذا العقد غير محفوظ. سيصدر رابط جديد ويتوقف أي رابط أُرسل قبله. متابعة؟")) return null;
  const token = newToken();
  await persistToken(b, token);
  return token;
}
async function persistToken(b, token) {
  await updateBooking(b, { sign_token: token, token_hash: await sha256hex(token) });
}
// رقم ناقص يفتح محادثة غلط في واتساب
function phoneOk(p) {
  const d = normalizePhone(p);
  return d.startsWith("966") ? d.length === 12 : d.length >= 10 && d.length <= 15;
}
function openUrl(url) { if (!window.open(url, "_blank")) location.href = url; }
// وقت إرسال العقد: منه يُحسب تنبيه «ما وقّع خلال 12 ساعة»
async function markSent(b) {
  if (b.status === "pending" && !b.signed_at) await updateBooking(b, { contract_sent_at: new Date().toISOString() });
}
async function sendWhatsApp(id) {
  const b = state.bookings.find((x) => x.id === id);
  if (!b) return;
  if (!phoneOk(b.phone)) { toast("رقم جوال " + b.guest_name + " غير صحيح. عدّله من «تعديل الحجز» ثم أرسل."); return; }
  try {
    const token = await ensureToken(b);
    if (!token) return;
    openWhatsApp(whatsappLink(b, token));
    await markSent(b);
  } catch (e) { toast(e.message); }
}

/* ---------- العقد PDF ---------- */
async function downloadContract(c) {
  const lines = (t) => String(t).split("\n").filter((s) => s.trim());
  const remaining = Math.max(0, (Number(c.total) || 0) - (Number(c.paid) || 0));
  const stay = (label, d, t) => [label, fmtGreg(d), fmtHijri(d), "الساعة " + fmtTime(t)];
  const sections = [
    { title: "موعد الحجز", boxes: [stay("الدخول", c.checkin, c.checkin_time), stay("الخروج", c.checkout, c.checkout_time)],
      rows: [["الوحدة", "كنف " + c.unit]] },
    { title: "بيانات الزائر", rows: [["الاسم", c.guest_name], ["الجوال", c.phone], ["الهوية", c.national_id || "—"], ["الجنسية", c.nationality || "—"]] },
    { title: "المبالغ", rows: [["إجمالي الحجز", money(c.total)], ["المدفوع", money(c.paid)], ["المتبقي", money(remaining)], ["التأمين المسترد", money(c.security_deposit)]] },
    { title: "الشروط والأحكام", list: lines(c.terms_ar || DEFAULT_TERMS_AR) },
    { title: "Terms and Conditions", rtl: false, list: lines(c.terms_en || DEFAULT_TERMS_EN) }
  ];
  const signed = c.signed_at ? "وُقّع بتاريخ " + new Date(c.signed_at).toLocaleString("ar-SA-u-ca-gregory-nu-latn") : "";
  if (isSigImage(c.signature)) sections.push({ title: "توقيع الزبون", image: c.signature, text: signed });
  else sections.push({ title: "توقيع الزبون", text: c.signature && !/^data:/i.test(c.signature) ? c.signature + " — " + signed : "لم يُوقّع بعد" });
  const blob = await KnfPdf.build({ title: "عقد التسكين — منتجع كنف", subtitle: "Accommodation Contract — KNF Resort", status: "حالة الحجز: " + (STATUS_AR[c.status] || c.status), logo: "icons/icon-512-v3.png", footer: "منتجع كنف", sections });
  await KnfPdf.save(blob, "عقد كنف " + c.unit + " - " + String(c.guest_name).replace(/[\\/:*?"<>|]/g, " ").trim() + " - " + c.checkin + ".pdf");
}

/* ---------- الرئيسية ---------- */
const FILTERS = {
  next: ["الحجوزات القادمة", (b, d) => b.checkin > d],
  sign: ["بانتظار التوقيع", (b, d) => b.status === "pending" && b.checkout > d]
};
function renderHome() {
  const today = opDay();
  const active = state.bookings.filter((b) => b.status !== "cancelled");
  // ضيوف اليوم ظاهرون في «الوضع الآن»
  const upcoming = active.filter((b) => b.checkin > today)
    .sort((a, b) => a.checkin.localeCompare(b.checkin)).slice(0, 8);
  const unitCard = (unit) => {
    const st = dayStatus(unit, today);
    const next = active.filter((b) => b.unit === unit && b.checkin > today).sort((a, b) => a.checkin.localeCompare(b.checkin))[0];
    const pill = st.booking ? st.kind : st.kind === "closed" ? "closed" : "free";
    return '<button class="card unit-tile" data-tile="' + unit + '"><span class="tile-top"><b>كنف ' + unit + '</b><span class="pill ' + pill + '">' +
      (st.kind === "free" ? "متاح" : st.kind === "closed" ? "مغلق" : st.kind === "confirmed" ? "محجوز" : "معلّق") + "</span></span>" +
      "<span class='tile-name'>" + (st.booking ? esc(st.booking.guest_name) : st.kind === "closed" ? esc(st.block.reason || "مغلق") : "فاضي اليوم") + "</span>" +
      (st.booking && remainingOf(st.booking) ? '<span class="due">باقي على العميل:<br>' + money(remainingOf(st.booking)) + "</span>" : "") +
      '<span class="hint next">' + (next ? "الحجز القادم: " + parseDate(next.checkin).getDate() + " " + esc(MON_FMT.format(parseDate(next.checkin))) : "لا يوجد حجز قادم") + "</span></button>";
  };
  const unsigned = active.filter((b) => FILTERS.sign[1](b, today)).length;
  const upRow = (b) => {
    const d = parseDate(b.checkin), left = Math.round((d - parseDate(today)) / 86400000);
    const when = left === 1 ? "بكرة" : left === 2 ? "بعد بكرة" : left <= 10 ? "بعد " + left + " أيام" : "بعد " + left + " يوم";
    return '<button class="up-row" data-open-booking="' + b.id + '"><span class="up-date"><b>' + d.getDate() + "</b><small>" + esc(MON_FMT.format(d)) + "</small></span>" +
      '<span class="up-main"><b>' + esc(b.guest_name) + '</b><small>كنف ' + b.unit + " · " + esc(DAY_FMT.format(d)) + " · " + when + "</small>" +
      (remainingOf(b) ? '<small class="due">باقي على العميل ' + money(remainingOf(b)) + "</small>" : "") + "</span>" +
      '<span class="pill ' + b.status + '">' + (b.status === "confirmed" ? "مؤكد" : "ما وقّع") + "</span></button>";
  };
  renderShell(
    '<div class="home-actions"><button class="btn" id="qa-msg">📋 حجز من رسالة العميل</button>' +
    '<button class="btn secondary" id="qa-new">+ حجز يدوي</button></div>' +
    '<h2 class="sec">الوضع الآن</h2><div class="tiles">' + UNITS.map(unitCard).join("") + "</div>" +
    '<button class="sign-row' + (unsigned ? " attention" : "") + '" data-stat="sign"><span>✍️ بانتظار التوقيع</span><b>' + unsigned + "</b></button>" +
    '<div class="card"><h2>الحجوزات القادمة</h2>' +
    (upcoming.length ? '<div class="up-list">' + upcoming.map(upRow).join("") + '</div>' + '<div class="btnrow"><button class="btn ghost" id="qa-all">عرض كل القادمة</button></div>' :
      '<div class="empty">لا حجوزات قادمة بعد.<br>اضغط «حجز من رسالة العميل» للبدء.</div>') +
    "</div>"
  );
  $("#qa-msg").addEventListener("click", () => openMessageForm());
  $("#qa-new").addEventListener("click", () => openBookingForm(null));
  if ($("#qa-all")) $("#qa-all").addEventListener("click", () => { state.filter = "next"; state.search = ""; state.shown = 30; go("bookings"); });
  $$("[data-stat]").forEach((el) => el.addEventListener("click", () => { state.filter = el.dataset.stat; state.search = ""; state.shown = 30; go("bookings"); }));
  $$("[data-tile]").forEach((el) => el.addEventListener("click", () => {
    const unit = Number(el.dataset.tile), st = dayStatus(unit, today);
    if (st.booking) openBookingDetail(st.booking.id);
    else { state.calUnit = unit; state.calMonth = null; go("calendar"); }
  }));
  bindBookingCards(document);
}

/* ---------- حجز من رسالة العميل ---------- */
const FIELD_AR = { guest_name: "الاسم", phone: "الجوال", national_id: "الهوية", unit: "الوحدة", checkin: "تاريخ الدخول", nights: "عدد الليالي", total: "الإجمالي", paid: "المدفوع", security_deposit: "التأمين", nationality: "الجنسية", source: "المصدر", notes: "ملاحظات" };
/* حجز جديد: من رسالة العميل أو يدوي، والتبديل بينهما من أعلى النافذة */
function newBookingTabs(active) {
  return '<div class="seg new-tabs">' + [["msg", "📋 من رسالة العميل"], ["manual", "✏️ حجز يدوي"]].map(([k, l]) =>
    '<button type="button" data-new="' + k + '" class="' + (k === active ? "active" : "") + '">' + l + "</button>").join("") + "</div>";
}
function bindNewBookingTabs(modal) {
  $$("[data-new]", modal).forEach((el) => el.addEventListener("click", () => {
    if (el.classList.contains("active")) return;
    if (modal._dirty && !confirm("ما حفظت اللي كتبته. تنتقل وتتركه؟")) return;
    if (el.dataset.new === "manual") openBookingForm(null); else openMessageForm();
  }));
}
function openMessageForm(text) {
  const modal = openModal("حجز جديد", newBookingTabs("msg") +
    '<p class="hint">الصق رسالة العميل كما هي. البرنامج يوزّع البيانات على الحجز، تراجعها أنت، وبعد الحفظ يفتح لك العقد جاهزًا للإرسال.</p>' +
    '<form id="msg-form"><textarea id="msg-text" style="min-height:210px" placeholder="الاسم: محمد العتيبي&#10;الجوال: 05xxxxxxxx&#10;رقم الهوية: 1xxxxxxxxx&#10;كنف 1&#10;تاريخ الدخول: 15/1&#10;الإجمالي: 1500">' + esc(text || "") + "</textarea>" +
    '<div class="btnrow"><button class="btn" type="submit">توزيع البيانات</button>' +
    '<button class="btn secondary" type="button" id="msg-paste">لصق</button>' +
    '<button class="btn ghost" type="button" id="msg-tpl">نسخ نموذج أرسله للعميل</button></div></form>');
  bindNewBookingTabs(modal);
  const box = $("#msg-text", modal);
  $("#msg-paste", modal).addEventListener("click", async () => {
    try { box.value = await navigator.clipboard.readText(); modal._dirty = true; } catch (e) { box.focus(); toast("اضغط مطولًا داخل المربع واختر «لصق»."); }
  });
  $("#msg-tpl", modal).addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(MSG_TEMPLATE); toast("نُسخ النموذج، أرسله للعميل ليعبّيه."); }
    catch (e) { box.value = MSG_TEMPLATE; box.select(); toast("انسخ النموذج من المربع."); }
  });
  $("#msg-form", modal).addEventListener("submit", (e) => {
    e.preventDefault();
    const r = KnfParse.parse(box.value, todayISO());
    // ما فيه خانة عربون: العربون المكتوب في الرسالة مبلغ مدفوع
    if (r.deposit && r.paid === undefined) r.paid = r.deposit;
    delete r.deposit;
    const found = Object.keys(r);
    if (!found.length) { toast("ما لقيت بيانات في الرسالة. تأكد أنك لصقتها كاملة."); return; }
    if (r.source && !SOURCES.includes(r.source)) delete r.source;
    const missing = ["guest_name", "phone", "national_id", "unit", "checkin", "total"].filter((k) => r[k] === undefined);
    if (r.phone && foreignPhone(r.phone) && !r.nationality) { r.nationality = ""; missing.push("nationality"); } // ما نكتبه سعودي من عندنا
    openBookingForm(null, r, { message: box.value, found, missing });
  });
  box.focus();
}

/* ---------- التقويم ---------- */
function renderCalendar() {
  if (!state.calMonth) { const d = new Date(); state.calMonth = new Date(d.getFullYear(), d.getMonth(), 1); }
  const first = state.calMonth;
  const year = first.getFullYear(), month = first.getMonth();
  const startOffset = first.getDay(); // الأحد=0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthName = MONTH_FMT.format(first), iso0 = year + "-" + pad(month + 1);
  const today = opDay();
  let cells = "", free = 0;
  for (let i = 0; i < startOffset; i++) cells += "<td class='dim'></td>";
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = year + "-" + pad(month + 1) + "-" + pad(d);
    const st = dayStatus(state.calUnit, iso);
    const sub = st.kind === "free" ? "متاح" : st.kind === "closed" ? "مغلق" :
      st.kind === "confirmed" ? "محجوز" : "معلّق";
    if (st.kind === "free" && iso >= today) free++;
    cells += '<td class="' + st.kind + (iso === today ? " today" : iso < today ? " past" : "") + '" data-day="' + iso + '">' +
      d + "<small>" + sub + "</small></td>";
    if ((startOffset + d) % 7 === 0 && d < daysInMonth) cells += "</tr><tr>";
  }
  renderShell(
    '<div class="card"><div class="cal-head"><button class="btn small ghost" id="cal-prev">→ ' + MONTH_NAME.format(new Date(year, month - 1, 1)) + "</button>" +
    "<b>" + monthName + '</b><button class="btn small ghost" id="cal-next">' + MONTH_NAME.format(new Date(year, month + 1, 1)) + " ←</button></div>" +
    '<div style="text-align:center;margin-bottom:10px"><span class="seg">' +
    UNITS.map((u) => '<button data-unit="' + u + '" class="' + (state.calUnit === u ? "active" : "") + '">كنف ' + u + "</button>").join("") +
    "</span></div>" +
    '<p class="cal-sum"><span>' + (addDays(year + "-" + pad(month + 1) + "-01", daysInMonth) <= today ? "شهر فات" : free ? "الأيام المتاحة: <b>" + free + "</b>" : "ما فيه أيام متاحة") + "</span>" +
    (iso0 !== today.slice(0, 7) ? '<button class="btn small secondary" id="cal-today">الشهر الحالي</button>' : "") + "</p>" +
    '<table class="cal"><tr>' + ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"].map((d) => "<th>" + d + "</th>").join("") +
    "</tr><tr>" + cells + "</tr></table>" +
    '<div class="legend">' +
    '<span><i style="background:#dff3e2"></i>متاح</span>' +
    '<span><i style="background:#fbe3e1"></i>محجوز (مؤكد)</span>' +
    '<span><i style="background:var(--warn-bg)"></i>معلّق (بانتظار التوقيع)</span>' +
    '<span><i style="background:var(--closed-bg)"></i>مغلق</span></div>' +
    (canEdit() ? '<p class="hint">اضغط أي يوم: المتاح يفتح حجزًا جديدًا بتاريخه، والمحجوز يفتح تفاصيل الحجز' + (isOwner() ? "، والمغلق يفتح إدارة الإغلاق" : "") + ".</p>" : "") + "</div>"
  );
  $("#cal-prev").addEventListener("click", () => { state.calMonth = new Date(year, month - 1, 1); render(); });
  if ($("#cal-today")) $("#cal-today").addEventListener("click", () => { const d = parseDate(today); state.calMonth = new Date(d.getFullYear(), d.getMonth(), 1); render(); });
  $("#cal-next").addEventListener("click", () => { state.calMonth = new Date(year, month + 1, 1); render(); });
  $$("[data-unit]").forEach((b) => b.addEventListener("click", () => { state.calUnit = Number(b.dataset.unit); render(); }));
  $$("[data-day]").forEach((td) => td.addEventListener("click", () => {
    const iso = td.dataset.day;
    const st = dayStatus(state.calUnit, iso);
    if (!canEdit()) { toast(fmtGreg(iso) + ": " + (st.kind === "free" ? "متاح" : st.kind === "closed" ? "مغلق" : "محجوز")); return; }
    if (st.booking) openBookingDetail(st.booking.id);
    else if (st.kind === "closed" && isOwner()) openBlockForm();
    else if (st.kind === "closed") toast("هذا اليوم مغلق" + (st.block.reason ? ": " + st.block.reason : ""));
    else openBookingForm(null, { unit: state.calUnit, checkin: iso });
  }));
}

/* ---------- الحجوزات ---------- */
function renderBookings() {
  const special = FILTERS[state.filter];
  renderShell(
    '<div class="card"><h2>الحجوزات</h2>' +
    '<input class="search" type="text" id="bk-search" placeholder="ابحث بالاسم أو الجوال أو الهوية…" value="' + esc(state.search) + '">' +
    '<span class="seg">' +
    [["all", "الكل"], ["confirmed", "مؤكد"], ["pending", "معلّق"], ["cancelled", "ملغي"]].map(([v, l]) =>
      '<button data-filter="' + v + '" class="' + (state.filter === v ? "active" : "") + '">' + l + "</button>").join("") + "</span>" +
    (special ? '<p><span class="pill pending">' + special[0] + '</span> <button class="btn small ghost" data-filter="all">عرض الكل</button></p>' : "") +
    (isOwner() ? '<div class="btnrow"><button class="btn small secondary" id="bk-export">⬇️ تصدير إكسل</button></div>' : "") +
    '<div id="bk-list"></div></div>'
  );
  if (isOwner()) $("#bk-export").addEventListener("click", (e) => busy(e.currentTarget, exportBookings));
  const search = $("#bk-search");
  let timer;
  search.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => { state.search = search.value; state.shown = 30; fillBookings(); }, 180);
  });
  $$("[data-filter]").forEach((b) => b.addEventListener("click", () => { state.filter = b.dataset.filter; state.shown = 30; render(); }));
  fillBookings();
}
/* تصدير القائمة المعروضة (حسب البحث والفلتر) إلى ملف إكسل — للمالك فقط */
async function exportBookings() {
  const list = filteredBookings().sort((a, b) => b.checkin.localeCompare(a.checkin));
  if (!list.length) { toast("ما فيه حجوزات للتصدير."); return; }
  await KnfPdf.save(KnfXlsx.build([bookingsSheet(list)]), "حجوزات كنف " + todayISO() + ".xlsx");
}
/* إيراد الحجوزات: ملف إكسل فيه الإيراد لكل شهر، ومعه صفحة بجميع الحجوزات — للمالك فقط */
async function exportRevenue() {
  if (!state.bookings.length) { toast("ما فيه حجوزات بعد."); return; }
  const list = state.bookings.slice().sort((a, b) => a.checkin.localeCompare(b.checkin));
  await KnfPdf.save(KnfXlsx.build([revenueSheet(list), bookingsSheet(list)]), "إيراد كنف " + todayISO() + ".xlsx");
}
// الشهر هو شهر الدخول. الملغي لا يدخل في الإيراد، ومبلغه المدفوع في عمود مستقل
function revenueSheet(list) {
  const months = new Map();
  list.forEach((b) => {
    const k = b.checkin.slice(0, 7);
    if (!months.has(k)) months.set(k, [0, 0, 0, 0, 0, 0, 0, 0]);
    const m = months.get(k), total = Number(b.total) || 0, paid = Number(b.paid) || 0;
    if (b.status === "cancelled") { m[7] += paid; return; }
    m[0] += 1; m[1] += nightsOf(b); m[b.unit === 2 ? 3 : 2] += total; m[4] += total; m[5] += paid; m[6] += Math.max(0, total - paid);
  });
  const keys = Array.from(months.keys()).sort();
  const num = (title, width) => ({ title, width, type: "number" });
  return {
    name: "الإيراد",
    columns: [{ title: "الشهر", width: 18 }, num("عدد الحجوزات", 14), num("الليالي", 10), num("إيراد كنف 1", 14), num("إيراد كنف 2", 14),
      num("إجمالي الإيراد", 16), num("المدفوع", 14), num("المتبقي", 14), num("مدفوع من حجوزات ملغية", 24)],
    rows: keys.map((k) => [MONTH_FMT.format(parseDate(k + "-01"))].concat(months.get(k))),
    total: ["المجموع"].concat([0, 1, 2, 3, 4, 5, 6, 7].map((i) => keys.reduce((n, k) => n + months.get(k)[i], 0)))
  };
}
function bookingsSheet(list) {
  const columns = [
    { title: "الاسم", width: 26 }, { title: "الجوال", width: 14 }, { title: "الهوية", width: 14 }, { title: "الجنسية", width: 12 },
    { title: "الوحدة", width: 10 }, { title: "الدخول", width: 13, type: "date" }, { title: "الخروج", width: 13, type: "date" },
    { title: "الليالي", width: 8, type: "number" }, { title: "الإجمالي", width: 12, type: "number" }, { title: "المدفوع", width: 12, type: "number" },
    { title: "المتبقي", width: 12, type: "number" }, { title: "التأمين", width: 12, type: "number" }, { title: "الحالة", width: 12 },
    { title: "المصدر", width: 14 }, { title: "ملاحظات", width: 34 }
  ];
  const rows = list.map((b) => {
    const total = Number(b.total) || 0, paid = Number(b.paid) || 0;
    return [b.guest_name, b.phone, b.national_id, b.nationality, "كنف " + b.unit, b.checkin, b.checkout, nightsOf(b),
      total, paid, Math.max(0, total - paid), Number(b.security_deposit) || 0,
      { pending: "معلّق", confirmed: "مؤكد", cancelled: "ملغي" }[b.status] || b.status, b.source, b.notes];
  });
  return { name: "الحجوزات", columns, rows };
}
// نرسم 30 حجزًا فقط في كل مرة حتى لا يعلّق الجوال
function filteredBookings() {
  const q = plain(state.search);
  const qPhone = /^[+\d\s()-]{4,}$/.test(q) ? localPhone(q) : ""; // الرقم بأي صيغة
  const special = FILTERS[state.filter], day = opDay();
  // الأحدث إنشاءً أولًا، و«بانتظار التوقيع» حسب الأقرب دخولًا
  const made = (b) => Date.parse(b.created_at) || 0;
  let list = state.bookings.slice().sort((a, b) => special ? a.checkin.localeCompare(b.checkin) : made(b) - made(a) || b.checkin.localeCompare(a.checkin));
  if (special) list = list.filter((b) => b.status !== "cancelled" && special[1](b, day));
  else if (state.filter !== "all") list = list.filter((b) => b.status === state.filter);
  if (q) list = list.filter((b) => plain(b.guest_name + " " + b.phone + " " + (b.national_id || "")).includes(q) || (qPhone && localPhone(b.phone).includes(qPhone)));
  return list;
}
function fillBookings() {
  const box = $("#bk-list");
  if (!box) return;
  const list = filteredBookings();
  if ($("#bk-export")) $("#bk-export").textContent = "⬇️ تصدير إكسل (" + list.length + ")";
  box.innerHTML = '<p class="hint">' + list.length + " حجز</p>" +
    (list.length ? list.slice(0, state.shown).map((b) => bookingCard(b)).join("") : '<div class="empty">لا توجد حجوزات مطابقة.</div>') +
    (list.length > state.shown ? '<div class="btnrow"><button class="btn secondary" id="bk-more" style="flex:1">عرض المزيد</button></div>' : "");
  bindBookingCards(box);
  if ($("#bk-more")) $("#bk-more").addEventListener("click", () => { state.shown += 30; fillBookings(); });
}

/* ---------- نوافذ منبثقة ---------- */
/* زر رجوع ثابت أعلى كل نافذة، وزر الرجوع في الجوال يقفل النافذة بدل ما يطلع من التطبيق */
function guardBack() { if (!(history.state && history.state.knf)) history.pushState({ knf: 1 }, ""); }
function openModal(title, html, onBack) {
  closeModal();
  const bg = document.createElement("div");
  bg.className = "modal-bg"; bg.id = "modal-bg";
  bg.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><div class="modal-head">' +
    '<button type="button" class="btn small" data-back>→ رجوع</button><b>' + title + "</b></div>" + html + "</div>";
  bg._onBack = onBack || null;
  bg.addEventListener("click", (e) => { if (e.target === bg) requestClose(); });
  bg.addEventListener("input", () => { bg._dirty = true; });
  $("[data-back]", bg).addEventListener("click", requestClose);
  document.body.appendChild(bg);
  document.body.classList.add("no-scroll");
  guardBack();
  return bg;
}
function closeModal() { const m = $("#modal-bg"); if (m) m.remove(); document.body.classList.remove("no-scroll"); }
function requestClose() {
  const m = $("#modal-bg");
  if (!m) return true;
  if (m._dirty && !confirm("ما حفظت اللي كتبته. ترجع وتتركه؟")) return false;
  closeModal();
  if (m._onBack) m._onBack();
  return true;
}
window.addEventListener("popstate", () => {
  if ($("#modal-bg")) requestClose();
  else if (state.role && state.tab !== firstTab() && leaveSettings()) { settingsDirty = false; state.tab = firstTab(); render(); }
  if ($("#modal-bg") || (state.role && state.tab !== firstTab())) guardBack();
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") requestClose(); });

/* خانة التاريخ تعرض يوم/شهر/سنة دائمًا؛ المتصفح وحده يقلبها شهر/يوم إذا لغة الجهاز إنجليزية */
function dateField(id, value) {
  return '<span class="date-box"><input type="date" id="' + id + '" required value="' + esc(value) + '"><span class="date-show" dir="ltr" aria-hidden="true"></span></span>';
}
function bindDateFields(root) {
  $$(".date-box", root).forEach((box) => {
    const input = $("input", box), show = $(".date-show", box);
    const paint = () => {
      const p = input.value.split("-").map(Number);
      show.textContent = input.value ? p[2] + " / " + p[1] + " / " + p[0] : "يوم / شهر / سنة";
      show.classList.toggle("empty", !input.value);
    };
    input.addEventListener("input", paint);
    input.addEventListener("change", paint);
    input.addEventListener("click", () => { try { input.showPicker(); } catch (e) { /* المتصفح يفتحه بنفسه */ } });
    paint();
  });
}
function openBookingForm(existing, preset, msg) {
  preset = preset || {};
  const b = existing || Object.assign({
    id: uid(), unit: msg ? null : 1, guest_name: "", phone: "", nationality: "سعودي",
    national_id: "", source: "واتساب", checkin: todayISO(), nights: 1,
    total: "", deposit_rule: "half", is_eid: false, deposit: 0, paid: "",
    security_deposit: state.settings.default_security, status: "pending", notes: ""
  }, msg ? { checkin: "" } : null, preset);
  const nights = existing ? nightsOf(b) : b.nights;
  const names = (l) => l.map((k) => FIELD_AR[k]).filter(Boolean).join("، ");
  const modal = openModal(existing ? "تعديل الحجز" : "حجز جديد",
    (!existing && !msg && !Object.keys(preset).length ? newBookingTabs("manual") : "") +
    (msg ? '<div class="banner ok">✅ تعبّأ من الرسالة: ' + names(msg.found) + ". راجعها قبل الحفظ.</div>" +
      (msg.missing.length ? '<div class="banner">⚠️ ناقص، عبّه بنفسك: <b>' + names(msg.missing) + "</b></div>" : "") : "") +
    '<form id="bk-form">' +
    '<label class="f">الوحدة</label><span class="seg" id="f-unit">' +
    UNITS.map((u) => '<button type="button" data-u="' + u + '" class="' + (b.unit === u ? "active" : "") + '">كنف ' + u + "</button>").join("") + "</span>" +
    '<label class="f">اسم الزبون *</label><input type="text" id="f-name" required value="' + esc(b.guest_name) + '">' +
    '<label class="f">رقم الجوال *</label><input type="tel" id="f-phone" required dir="ltr" style="text-align:left" placeholder="05xxxxxxxx" inputmode="tel" value="' + esc(b.phone) + '">' +
    '<div class="grid cols2"><div><label class="f">الجنسية</label><input type="text" id="f-nat" value="' + esc(b.nationality || "") + '"></div>' +
    '<div><label class="f">الهوية' + (existing && !b.national_id ? "" : " *") + '</label><input type="text" id="f-id" inputmode="numeric" placeholder="10 أرقام" value="' + esc(b.national_id || "") + '"></div></div>' +
    '<label class="f">مصدر الحجز</label><select id="f-source">' +
    SOURCES.map((s) => '<option ' + (b.source === s ? "selected" : "") + ">" + s + "</option>").join("") + "</select>" +
    '<div class="grid cols2"><div><label class="f">تاريخ الدخول *</label>' + dateField("f-checkin", b.checkin) +
    '<p class="date-say" id="f-checkin-say"></p></div>' +
    '<div><label class="f">عدد الليالي</label><input type="number" id="f-nights" min="1" max="60" value="' + nights + '">' +
    '<p class="hint" id="f-checkout-hint"></p></div></div>' +
    '<p class="avail" id="f-avail" role="status"></p>' +
    '<div class="grid cols2"><div><label class="f">إجمالي الحجز (ريال) *</label><input type="number" id="f-total" min="0" step="any" required value="' + esc(b.total) + '"></div>' +
    '<div><label class="f">التأمين المسترد (ريال)</label><input type="number" id="f-security" min="0" step="any" value="' + esc(b.security_deposit) + '"></div></div>' +
    '<div><label class="f">المدفوع فعليًا (ريال)</label><input type="number" id="f-paid" min="0" step="any" value="' + esc(b.paid) + '"></div>' +
    '<p class="hint" id="f-remaining"></p>' +
    '<label class="f">ملاحظات داخلية (لا تظهر للزبون)</label><textarea id="f-notes" style="min-height:60px">' + esc(b.notes || "") + "</textarea>" +
    '<div class="btnrow"><button class="btn" type="submit">' + (existing ? "حفظ التعديل" : "إنشاء الحجز") + "</button>" +
    '<button class="btn ghost" type="button" id="f-cancel">رجوع</button></div></form>',
    existing ? () => openBookingDetail(b.id) : msg ? () => openMessageForm(msg.message) : null
  );
  if (msg) modal._dirty = true;
  bindDateFields(modal);
  bindNewBookingTabs(modal);
  let unit = b.unit;
  $$("#f-unit button", modal).forEach((btn) => btn.addEventListener("click", () => {
    unit = Number(btn.dataset.u); modal._dirty = true;
    $$("#f-unit button", modal).forEach((x) => x.classList.toggle("active", x === btn));
    recalc();
  }));
  const recalc = () => {
    const total = Number($("#f-total").value) || 0;
    const paid = Number($("#f-paid").value) || 0;
    $("#f-remaining").textContent = total ? "المتبقي بعد المدفوع: " + money(Math.max(0, total - paid)) : "";
    const ci = $("#f-checkin").value;
    const n = Math.max(1, Number($("#f-nights").value) || 1);
    // نقول له متاح أو محجوز قبل ما يعبّي الباقي
    const clash = unit && ci ? findConflict(unit, ci, addDays(ci, n), existing ? b.id : null) : null, av = $("#f-avail");
    av.textContent = !unit || !ci ? "" : !clash ? "✅ كنف " + unit + " متاحة في هذا التاريخ" :
      clash.type === "block" ? "⛔ كنف " + unit + " مغلقة في هذا التاريخ" : "⛔ كنف " + unit + " محجوزة لـ" + clash.item.guest_name;
    av.classList.toggle("bad", !!clash);
    const d = ci ? parseDate(ci) : null, past = d && !existing && ci < opDay();
    $("#f-checkin-say").textContent = !d ? "⚠️ حدد تاريخ الدخول" : (past ? "⚠️ تاريخ فات: " : "") + fmtGreg(ci) + " (" + d.getDate() + "/" + (d.getMonth() + 1) + ") " + fmtTime(state.settings.checkin_time);
    $("#f-checkin-say").classList.toggle("bad", !d || !!past);
    $("#f-checkout-hint").textContent = !ci ? "" : "الخروج: " + fmtGreg(addDays(ci, n)) + " " + fmtTime(state.settings.checkout_time);
  };
  ["f-total", "f-paid", "f-checkin", "f-nights"].forEach((id) =>
    $("#" + id, modal).addEventListener("input", recalc));
  recalc();
  const idKeys = () => { const v = $("#f-nat", modal).value.trim(); $("#f-id", modal).inputMode = !v || /سعودي/.test(v) ? "numeric" : "text"; }; // الجواز فيه حروف
  $("#f-nat", modal).addEventListener("input", idKeys); idKeys();
  $("#f-cancel", modal).addEventListener("click", requestClose);
  $("#bk-form", modal).addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!unit) { toast("اختر الوحدة: كنف 1 أو كنف 2."); $("#f-unit").scrollIntoView({ block: "center" }); return; }
    const checkin = $("#f-checkin").value;
    const n = Math.max(1, Number($("#f-nights").value) || 1);
    const checkout = addDays(checkin, n);
    const conflict = findConflict(unit, checkin, checkout, existing ? b.id : null);
    if (conflict) {
      toast(conflict.type === "block"
        ? "تعارض: كنف " + unit + " مغلقة في هذه التواريخ."
        : "تعارض: كنف " + unit + " محجوزة لـ" + conflict.item.guest_name + " في هذه التواريخ.");
      return;
    }
    const rule = "half";
    const phoneDigits = localPhone($("#f-phone").value);
    const abroad = foreignPhone($("#f-phone").value), nat = $("#f-nat").value.trim();
    const foreigner = abroad || (nat && !/سعودي/.test(nat));
    const idDigits = arDigits($("#f-id").value).replace(foreigner ? /[^A-Za-z0-9]/g : /\D/g, "");
    const samePhone = existing && $("#f-phone").value.trim() === String(b.phone || "");
    const sameId = existing && $("#f-id").value.trim() === String(b.national_id || "");
    if (!samePhone && phoneDigits.length !== 10 && !abroad) { toast("رقم الجوال لازم يكون 10 أرقام. وإذا من خارج السعودية اكتبه مع مفتاح الدولة، مثل +965."); $("#f-phone").focus(); return; }
    if (!sameId && (foreigner ? idDigits.length < 6 || idDigits.length > 15 : idDigits.length !== 10)) { toast(foreigner ? "رقم الهوية أو الجواز غير مكتمل." : "رقم الهوية لازم يكون 10 أرقام بالضبط."); $("#f-id").focus(); return; }
    if ((Number($("#f-paid").value) || 0) > (Number($("#f-total").value) || 0)) { toast("المدفوع أكبر من إجمالي الحجز، راجع المبلغ."); $("#f-paid").focus(); return; }
    if (!existing && checkin < opDay() && !confirm("تاريخ الدخول " + fmtGreg(checkin) + " فات. تحفظ الحجز كذا؟")) return;
    if (!samePhone) $("#f-phone").value = phoneDigits;
    if (!sameId) $("#f-id").value = idDigits;
    const rec = Object.assign({}, b, {
      unit,
      guest_name: $("#f-name").value.trim(),
      phone: $("#f-phone").value.trim(),
      nationality: $("#f-nat").value.trim(),
      national_id: $("#f-id").value.trim(),
      source: $("#f-source").value,
      checkin, checkout,
      total: Number($("#f-total").value) || 0,
      security_deposit: Number($("#f-security").value) || 0,
      deposit_rule: rule,
      is_eid: rule === "eid",
      deposit: Number(b.deposit) || 0, // غير معروض؛ يبقى كما هو في الحجوزات القديمة
      paid: Number($("#f-paid").value) || 0,
      notes: $("#f-notes").value.trim()
    });
    delete rec.nights;
    const saveBtn = $("#bk-form button[type=submit]", modal);
    await busy(saveBtn, async () => { try {
      if (!existing) {
        rec.created_at = new Date().toISOString();
        const token = newToken();
        rec.sign_token = token; rec.token_hash = await sha256hex(token);
        const saved = await Store.saveBooking(rec);
        state.bookings.push(Object.assign({}, rec, saved, { _exists: true }));
        toast("تم إنشاء الحجز والعقد جاهز. أرسله للعميل ✅");
        closeModal(); render(); openBookingDetail(rec.id);
      } else {
        const patch = {};
        EDIT_FIELDS.forEach((k) => { if (!sameField(k, rec[k], b[k])) patch[k] = rec[k]; });
        if (b.signed_at && CONTRACT_FIELDS.some((k) => k in patch)) {
          if (!confirm("العقد موقّع. تغيير بياناته يمسح التوقيع ويرجع الحجز معلّقًا حتى يوقّع الزبون من جديد. متابعة؟")) return;
          Object.assign(patch, { signature: null, signed_at: null, sign_method: null });
          if (b.status !== "cancelled") patch.status = "pending";
        }
        if (Object.keys(patch).length) await updateBooking(b, patch, true);
        toast("تم حفظ التعديل.");
        closeModal(); render(); openBookingDetail(b.id);
      }
    } catch (err) { toast(err.message); } });
  });
}

function contractHtml(c) {
  const remaining = Math.max(0, (Number(c.total) || 0) - (Number(c.paid) || 0));
  const termsAr = String(c.terms_ar || DEFAULT_TERMS_AR).split("\n").filter((s) => s.trim());
  const termsEn = String(c.terms_en || DEFAULT_TERMS_EN).split("\n").filter((s) => s.trim());
  const cell = (label, value, cls) => '<div class="' + (cls || "") + '"><span>' + label + "</span><b>" + value + "</b></div>";
  const stay = (label, d, t, cls) => '<div class="stay ' + cls + '"><span>' + label + "</span><b>" + fmtGreg(d).replace("، ", "<br>") + "</b><small>" + fmtHijri(d) + "</small><strong>" + fmtTime(t) + "</strong></div>";
  return '<div class="contract"><div class="chead">' + logoHtml() +
    "<h2>عقد التسكين — منتجع كنف</h2><div class='hint'>Accommodation Contract — KNF Resort</div>" +
    '<span class="pill ' + esc(c.status) + '">' + (STATUS_AR[c.status] || esc(c.status)) + "</span></div>" +
    "<h3>موعد الحجز</h3><div class='ct'>" +
    stay("الدخول", c.checkin, c.checkin_time, "in") + stay("الخروج", c.checkout, c.checkout_time, "out") +
    cell("الوحدة", "كنف " + c.unit, "wide") + "</div>" +
    "<h3>بيانات الزائر</h3><div class='ct'>" +
    cell("الاسم", esc(c.guest_name), "wide") +
    cell("الجوال", "<bdi dir='ltr'>" + esc(c.phone) + "</bdi>") + cell("الهوية", esc(c.national_id || "—")) +
    cell("الجنسية", esc(c.nationality || "—"), "wide") + "</div>" +
    "<h3>المبالغ</h3><div class='ct'>" +
    cell("إجمالي الحجز", money(c.total), "wide total") +
    cell("المدفوع", money(c.paid)) + cell("المتبقي", money(remaining)) +
    cell("التأمين المسترد", money(c.security_deposit), "wide") + "</div>" +
    "<h3>الشروط والأحكام</h3><ol>" + termsAr.map((t) => "<li>" + esc(t) + "</li>").join("") + "</ol>" +
    "<h3 class='en'>Terms and Conditions</h3><ol class='en'>" + termsEn.map((t) => "<li>" + esc(t) + "</li>").join("") + "</ol>" +
    (c.signature
      ? "<h3>توقيع الزبون</h3>" +
        (isSigImage(c.signature)
          ? '<img class="sigimg" alt="توقيع الزبون" src="' + esc(c.signature) + '">'
          : "<p>" + (/^data:/i.test(c.signature) ? "⚠️ توقيع غير صالح" : esc(c.signature)) + "</p>") +
        '<p class="hint">وُقّع بتاريخ ' + (c.signed_at ? new Date(c.signed_at).toLocaleString("ar-SA-u-ca-gregory-nu-latn") : "—") +
        (c.sign_method === "whatsapp" ? " (موافقة واتساب سجّلها المالك)" :
         c.sign_method === "owner" ? " (على جهاز المالك)" : " (من رابط العقد)") + "</p>"
      : "") +
    "</div>";
}

async function openBookingDetail(id) {
  const b = state.bookings.find((x) => x.id === id);
  if (!b || !canEdit()) return;
  if (b.signed_at && !b.signature) {
    toast("جارٍ فتح العقد…");
    try { b.signature = await Store.signatureOf(b); } catch (e) { toast(e.message); return; }
  }
  const token = b.sign_token, unsigned = b.status !== "cancelled" && !b.signed_at;
  const modal = openModal(esc(b.guest_name) + " — كنف " + b.unit,
    '<p style="margin:10px 0"><span class="pill ' + b.status + '">' + STATUS_AR[b.status] + "</span></p>" +
    (b.status === "confirmed" && !b.signed_at ? '<p class="hint">مؤكد بدون توقيع إلكتروني. أرسل العقد إذا تبغاه يوقّع.</p>' : "") +
    (b.status === "cancelled" ? "" : '<div class="pay-row"><span>' + (remainingOf(b) ? 'المتبقي <b class="due">' + money(remainingOf(b)) + "</b>" : "✅ مدفوع بالكامل") + "</span><span class=\"pay-btns\">" +
      (remainingOf(b) ? '<button class="btn small" id="d-pay">💵 تسجيل دفعة</button>' : "") +
      (phoneOk(b.phone) ? '<a class="btn small secondary" href="tel:+' + normalizePhone(b.phone) + '">📞 اتصال</a>' : "") + "</span></div>") +
    (b.notes ? '<p class="hint">ملاحظات داخلية: ' + esc(b.notes) + "</p>" : "") +
    '<div class="actions">' +
    (b.status !== "cancelled" ? '<button class="btn wa" id="d-wa">' + waLabel() + "</button>" : "") +
    '<button class="btn" id="d-pdf">تحميل العقد PDF</button>' +
    '<button class="btn secondary" id="d-edit">تعديل الحجز</button>' +
    (unsigned ? '<button class="btn secondary" id="d-sign-owner">توقيع على جهازي</button>' : "") + "</div>" +
    (b.status !== "cancelled" ? waSwitch() : "") +
    '<details class="card more"><summary>رابط العقد وخيارات أكثر</summary>' +
    (token ? '<p><code style="word-break:break-all">' + esc(signLink(token)) + "</code></p>" : '<p class="hint">يظهر الرابط هنا بعد أول إرسال للعقد.</p>') +
    '<div class="btnrow">' +
    (token ? '<button class="btn small secondary" id="d-copy">نسخ الرابط</button>' : "") +
    '<button class="btn small secondary" id="d-preview">معاينة صفحة الزبون</button>' +
    '<button class="btn small secondary" id="d-regen">إصدار رابط جديد</button>' +
    (unsigned ? '<button class="btn small secondary" id="d-sign-wa">تسجيل موافقة واتساب</button>' : "") +
    (b.signed_at ? '<button class="btn small danger" id="d-clear-sig">مسح التوقيع</button>' : "") +
    (b.status !== "cancelled"
      ? '<button class="btn small danger" id="d-cancel">إلغاء الحجز</button>'
      : '<button class="btn small secondary" id="d-restore">استعادة الحجز</button>') +
    (isOwner() ? '<button class="btn small danger" id="d-delete">حذف نهائي</button>' : "") + "</div></details>" +
    contractHtml(contractView(b, state.settings))
  );
  const on = (sel, fn) => { const el = $(sel, modal); if (el) el.addEventListener("click", fn); };
  on("#d-pdf", (e) => busy(e.currentTarget, async () => {
    try { await downloadContract(contractView(b, state.settings)); } catch (err) { toast("تعذّر تجهيز الملف، أعد المحاولة."); }
  }));
  on("#d-wa", () => sendWhatsApp(b.id));
  bindWaSwitch(modal);
  on("#d-copy", async () => {
    try { await navigator.clipboard.writeText(signLink(token)); toast("نُسخ رابط العقد."); }
    catch (e) { toast("تعذّر النسخ، انسخه يدويًا من الأعلى."); return; }
    markSent(b).catch(() => {});
  });
  on("#d-regen", async () => {
    if (!confirm("إصدار رابط جديد يلغي الرابط القديم فورًا. متابعة؟")) return;
    try {
      await persistToken(b, newToken());
      toast("صدر رابط جديد وأُلغي القديم.");
      openBookingDetail(b.id);
    } catch (e) { toast(e.message); }
  });
  on("#d-preview", async () => {
    try {
      const t = await ensureToken(b);
      if (t) openUrl(signLink(t));
    } catch (e) { toast(e.message); }
  });
  on("#d-pay", () => openPayForm(b));
  on("#d-edit", () => openBookingForm(b));
  on("#d-sign-owner", () => openOwnerSign(b));
  on("#d-sign-wa", async () => {
    if (!confirm("تسجيل أن الزبون وافق على العقد بالواتساب؟ سيصير الحجز مؤكدًا.")) return;
    await applyOwnerSignature(b, "وافق الزبون على العقد عبر الواتساب", "whatsapp");
  });
  on("#d-clear-sig", async () => {
    if (!confirm("مسح التوقيع يعيد الحجز معلّقًا بانتظار التوقيع. متابعة؟")) return;
    const patch = { signature: null, signed_at: null, sign_method: null };
    if (b.status !== "cancelled") patch.status = "pending";
    try { await updateBooking(b, patch, true); toast("مُسح التوقيع ورجع الحجز معلّقًا."); render(); openBookingDetail(b.id); }
    catch (e) { toast(e.message); }
  });
  on("#d-cancel", async () => {
    if (!confirm("إلغاء هذا الحجز؟ سيتحرر التاريخ في التقويم.")) return;
    try { await updateBooking(b, { status: "cancelled" }); toast("أُلغي الحجز."); closeModal(); render(); }
    catch (e) { toast(e.message); }
  });
  on("#d-restore", async () => {
    const conflict = findConflict(b.unit, b.checkin, b.checkout, b.id);
    if (conflict) { toast("لا يمكن الاستعادة: يوجد تعارض في التواريخ."); return; }
    try { await updateBooking(b, { status: b.signed_at ? "confirmed" : "pending" }, true); toast("استُعيد الحجز."); render(); openBookingDetail(b.id); }
    catch (e) { toast(e.message); }
  });
  on("#d-delete", async () => {
    if (!confirm("حذف الحجز نهائيًا مع توقيعه؟ لا يمكن التراجع.")) return;
    try {
      await Store.deleteBooking(b.id);
      state.bookings = state.bookings.filter((x) => x.id !== b.id);
      toast("حُذف الحجز."); closeModal(); render();
    } catch (e) { toast(e.message); }
  });
}

/* تسجيل دفعة: يزيد على المدفوع بدون ما يلمس التوقيع */
function openPayForm(b) {
  const left = remainingOf(b);
  const modal = openModal("تسجيل دفعة — " + esc(b.guest_name),
    '<form id="pay-form"><p class="hint">الإجمالي ' + money(b.total) + " · المدفوع " + money(b.paid) + " · المتبقي <b>" + money(left) + "</b></p>" +
    '<label class="f">المبلغ اللي استلمته الآن (ريال)</label><input type="number" id="pay-amount" inputmode="decimal" min="0.01" max="' + left + '" step="any" required value="' + left + '">' +
    '<div class="btnrow"><button class="btn" type="submit">حفظ الدفعة</button></div></form>', () => openBookingDetail(b.id));
  const form = $("#pay-form", modal), input = $("#pay-amount", modal);
  form.noValidate = true;
  input.select();
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const amount = Number(input.value) || 0;
    if (amount <= 0) { toast("اكتب المبلغ اللي استلمته."); return; }
    busy($("button[type=submit]", modal), async () => {
      try {
        await loadData(); // موظف ثاني ممكن سجّل دفعة قبلك
        const now = state.bookings.find((x) => x.id === b.id);
        if (!now) throw new Error("هذا الحجز انحذف.");
        if (amount > remainingOf(now)) throw new Error("المبلغ أكبر من المتبقي (" + money(remainingOf(now)) + ").");
        await updateBooking(now, { paid: Math.round(((Number(now.paid) || 0) + amount) * 100) / 100 });
        toast(remainingOf(now) ? "تسجّلت الدفعة. المتبقي " + money(remainingOf(now)) + "." : "تسجّلت الدفعة، والحجز مدفوع بالكامل ✅");
        render(); openBookingDetail(b.id);
      } catch (err) { toast(err.message); }
    });
  });
}

async function applyOwnerSignature(b, signature, method) {
  try {
    await updateBooking(b, { signature, signed_at: new Date().toISOString(), sign_method: method, status: "confirmed" }, true);
    toast("تم التوقيع وصار الحجز مؤكدًا.");
    render(); openBookingDetail(b.id);
  } catch (e) { toast(e.message); }
}

function signaturePadHtml() {
  return '<canvas class="sigpad" id="sig-pad" width="640" height="380"></canvas>' +
    '<div class="btnrow"><button class="btn ghost small" type="button" id="sig-clear">مسح التوقيع</button></div>';
}
function initSignaturePad(modal) {
  const canvas = $("#sig-pad", modal);
  const ctx = canvas.getContext("2d");
  ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#33241a";
  let drawing = false, dirty = false, last = null;
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  };
  canvas.addEventListener("pointerdown", (e) => { drawing = true; last = pos(e); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    const p = pos(e);
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last = p; dirty = true;
  });
  const stop = () => { drawing = false; };
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
  const clear = $("#sig-clear", modal);
  if (clear) clear.addEventListener("click", () => { ctx.clearRect(0, 0, canvas.width, canvas.height); dirty = false; });
  return { isDirty: () => dirty, dataUrl: () => canvas.toDataURL("image/png") };
}

function openOwnerSign(b) {
  const modal = openModal("توقيع الزبون على جهازك",
    '<p class="hint">سلّم الجهاز للزبون ' + esc(b.guest_name) + " ليوقّع بإصبعه، وبمجرد الحفظ يصير الحجز مؤكدًا.</p>" +
    signaturePadHtml() +
    '<label class="checkline"><input type="checkbox" id="own-accept"><span>أقر بأنني قرأت العقد وشروطه وأوافق عليها.</span></label>' +
    '<div class="btnrow"><button class="btn" id="own-save">حفظ التوقيع وتأكيد الحجز</button>' +
    '<button class="btn ghost" id="own-cancel">رجوع</button></div>',
    () => openBookingDetail(b.id)
  );
  const padCtl = initSignaturePad(modal);
  $("#own-cancel", modal).addEventListener("click", requestClose);
  $("#own-save", modal).addEventListener("click", async () => {
    if (!padCtl.isDirty()) { toast("وقّع أولًا في المربع."); return; }
    if (!$("#own-accept", modal).checked) { toast("لازم يوافق الزبون على الشروط."); return; }
    await busy($("#own-save", modal), () => applyOwnerSignature(b, padCtl.dataUrl(), "owner"));
  });
}

/* ---------- إغلاق أيام ---------- */
function openBlockForm() {
  const today = opDay(), current = state.blocks.filter((bl) => bl.to_date > today).sort((x, y) => x.from_date.localeCompare(y.from_date));
  const modal = openModal("إغلاق أيام (صيانة / استخدام خاص)",
    '<form id="bl-form"><label class="f">الوحدة</label><select id="bl-unit">' +
    UNITS.map((u) => '<option value="' + u + '">كنف ' + u + "</option>").join("") + "</select>" +
    '<div class="grid cols2"><div><label class="f">أول يوم مغلق</label>' + dateField("bl-from", todayISO()) + "</div>" +
    '<div><label class="f">آخر يوم مغلق</label>' + dateField("bl-to", todayISO()) + "</div></div>" +
    '<p class="hint">ليوم واحد خل التاريخين نفس اليوم.</p>' +
    '<label class="f">السبب</label><input type="text" id="bl-reason" placeholder="صيانة، استخدام خاص…">' +
    '<div class="btnrow"><button class="btn" type="submit">إغلاق</button>' +
    '<button class="btn ghost" type="button" id="bl-cancel">رجوع</button></div></form>' +
    (current.length
      ? "<h3>الأيام المغلقة</h3>" + current.map((bl) =>
          '<div class="booking"><div class="row"><div><b>كنف ' + bl.unit + "</b>" +
          '<div class="meta">' + (addDays(bl.from_date, 1) === bl.to_date ? fmtGreg(bl.from_date) : "من " + fmtGreg(bl.from_date) + "<br>إلى " + fmtGreg(addDays(bl.to_date, -1))) +
          (bl.reason ? "<br>" + esc(bl.reason) : "") + "</div></div>" +
          '<button class="btn small danger" data-del-block="' + bl.id + '">فتح</button></div></div>').join("")
      : "")
  );
  bindDateFields(modal);
  $("#bl-cancel", modal).addEventListener("click", requestClose);
  $$("[data-del-block]", modal).forEach((btn) => btn.addEventListener("click", async () => {
    if (!confirm("فتح هذه الأيام للحجز؟")) return;
    try {
      await Store.deleteBlock(btn.dataset.delBlock);
      state.blocks = state.blocks.filter((x) => x.id !== btn.dataset.delBlock);
      toast("فُتحت الأيام."); render(); openBlockForm();
    } catch (e) { toast(e.message); }
  }));
  $("#bl-from", modal).addEventListener("change", () => { // آخر يوم يتبع أول يوم
    const f = $("#bl-from", modal), t = $("#bl-to", modal);
    if (f.value && t.value < f.value) { t.value = f.value; t.dispatchEvent(new Event("change")); }
  });
  $("#bl-form", modal).addEventListener("submit", (e) => { e.preventDefault(); busy($("#bl-form button[type=submit]", modal), async () => {
    const unit = Number($("#bl-unit", modal).value);
    const from = $("#bl-from", modal).value;
    const last = $("#bl-to", modal).value;
    if (!from || !last || last < from) { toast("آخر يوم لازم يكون نفس أول يوم أو بعده."); return; }
    const to = addDays(last, 1); // نحفظ يوم الفتح
    const conflict = findConflict(unit, from, to, null);
    if (conflict && conflict.type === "booking") {
      toast("لا يمكن الإغلاق: يوجد حجز لـ" + conflict.item.guest_name + " في هذه التواريخ.");
      return;
    }
    if (conflict) { toast("هذه الأيام أو بعضها مغلقة أصلًا."); return; }
    const bl = { id: uid(), unit, from_date: from, to_date: to, reason: $("#bl-reason", modal).value.trim() };
    try {
      const saved = await Store.saveBlock(bl);
      state.blocks.push(Object.assign({}, bl, saved, { _exists: true }));
      toast("أُغلقت الأيام."); render(); openBlockForm();
    } catch (err) { toast(err.message); }
  }); });
}

/* ---------- المزيد: تثبيت، استيراد، إغلاق ---------- */
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstall = e; });

function renderMore() {
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; // مثبّت أصلًا
  renderShell(
    (state.user ? '<div class="card"><h2>حسابي</h2><p class="hint">' + esc(state.user.email || "") + "<br>الصلاحية: <b>" + ROLE_AR[state.role] +
      '</b></p><div class="btnrow"><button class="btn danger small" id="m-logout">تسجيل الخروج</button>' +
      '<button class="btn secondary small" id="m-others">خروج من الأجهزة الثانية</button></div></div>' : "") +
    pushCard() +
    (canEdit() ? '<div class="card"><h2>إرسال العقود</h2>' + waSwitch() +
      '<p class="hint">الاختيار لهذا الجهاز فقط. على الكمبيوتر ينفتح واتساب بالحساب المربوط عندك.</p></div>' : "") +
    (isOwner() ? '<div class="card"><h2>إغلاق أيام للصيانة</h2>' +
    '<p class="hint">أغلق أيامًا لكنف 1 أو كنف 2 فتظهر «مغلق» في التقويم ويُمنع الحجز فيها.</p>' +
    '<div class="btnrow"><button class="btn secondary" id="more-block">إدارة الإغلاق</button></div></div>' : "") +
    (!isOwner() ? "" : '<div class="card"><h2>إيراد الحجوزات</h2>' +
    '<p class="hint">ملف إكسل فيه الإيراد لكل شهر ولكل وحدة، ومعه صفحة بجميع الحجوزات.</p>' +
    '<div class="btnrow"><button class="btn" id="m-revenue">💰 إيراد الحجوزات</button></div></div>') +

    (!isOwner() ? "" : '<div class="card"><h2>استيراد الحجوزات (CSV)</h2>' +
    '<p class="hint">صدّر حجوزاتك من نظامك الحالي بصيغة CSV ثم ارفع الملف هنا. الأعمدة المتوقعة: ' +
    'الاسم، الجوال، الوحدة، تاريخ الدخول، الليالي أو تاريخ الخروج، الإجمالي، المدفوع، المصدر، الهوية، الجنسية. ' +
    'بنعاين النتيجة أولًا ونرفض المتعارض والمكرر قبل الحفظ.</p>' +
    '<input type="file" id="csv-file" accept=".csv,text/csv">' +
    '<div id="csv-preview"></div></div>') +
    (standalone ? "" : '<details class="card more"' + (deferredInstall ? " open" : "") + '><summary>📲 تثبيت التطبيق على الشاشة</summary>' +
    (deferredInstall
      ? '<p class="hint">جهازك يدعم التثبيت المباشر.</p><div class="btnrow"><button class="btn" id="install-btn">تثبيت تطبيق كنف</button></div>'
      : "") +
    '<h3>آيفون (Safari)</h3><ol class="steps">' +
    "<li>افتح رابط التطبيق في متصفح <b>Safari</b>.</li>" +
    "<li>اضغط زر <b>المشاركة</b> ⬆️ أسفل الشاشة.</li>" +
    "<li>اختر <b>إضافة إلى الشاشة الرئيسية</b>.</li>" +
    "<li>سمّه «كنف» واضغط <b>إضافة</b>. بتظهر أيقونة كنف على شاشتك وتفتح كتطبيق.</li></ol>" +
    '<h3>أندرويد (Chrome)</h3><ol class="steps">' +
    "<li>افتح رابط التطبيق في <b>Chrome</b>.</li>" +
    "<li>إذا ظهر تنبيه <b>تثبيت التطبيق</b> اضغطه، أو من قائمة ⋮ اختر <b>تثبيت التطبيق / إضافة إلى الشاشة الرئيسية</b>.</li>" +
    "<li>أكّد التثبيت، وبتظهر أيقونة كنف على شاشتك.</li></ol>" +
    '<p class="hint">التحديثات تنزل على نفس الرابط والأيقونة، ما تحتاج تثبيت من جديد.</p></details>') +
    (!canEdit() ? "" : '<details class="card more"><summary>❓ كيف يوقّع الزبون؟</summary>' +
    '<p class="hint">من تفاصيل أي حجز اضغط «إرسال العقد»، ويروح للزبون رابط عقده الخاص. ' +
    "يفتحه ويوقّع بإصبعه بدون أي رقم أو رمز، وبمجرد توقيعه يصير الحجز مؤكدًا عندك تلقائيًا.</p></details>")
  );
  bindWaSwitch(document);
  if (isOwner()) $("#m-revenue").addEventListener("click", (e) => busy(e.currentTarget, exportRevenue));
  const lo = $("#m-logout");
  if (lo) lo.addEventListener("click", () => { if (confirm("تسجيل الخروج من هذا الجهاز؟")) logout(); });
  const ot = $("#m-others");
  if (ot) ot.addEventListener("click", () => {
    if (!confirm("يطلع حسابك من كل جهاز ثاني خلال ساعة، ويبقى مفتوح هنا. متابعة؟")) return;
    busy(ot, async () => { try { await Supa.endSession("others"); toast("تم. الأجهزة الثانية بتحتاج تسجيل دخول من جديد."); } catch (e) { toast(e.message); } });
  });
  const ib = $("#install-btn");
  if (ib) ib.addEventListener("click", async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    await deferredInstall.userChoice;
    deferredInstall = null;
    render();
  });
  if (isOwner()) {
    $("#more-block").addEventListener("click", openBlockForm);
    $("#csv-file").addEventListener("change", handleCsvFile);
  }
}

/* ---------- استيراد CSV ---------- */
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", inQ = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false;
      } else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === "," || ch === ";") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}
function mapCsvRow(headers, cells) {
  const get = (names) => {
    for (const n of names) {
      const i = headers.findIndex((h) => h.includes(n));
      if (i >= 0 && cells[i] != null && String(cells[i]).trim() !== "") return String(cells[i]).trim();
    }
    return "";
  };
  const num = (v) => Number(arDigits(v).replace("٫", ".").replace(/[^\d.]/g, "")) || 0;
  const unitRaw = get(["الوحدة", "unit", "المنتجع"]);
  const two = /2|٢|ثاني/.test(unitRaw), one = /1|١|اول|أول/.test(unitRaw);
  const unit = two === one ? 0 : two ? 2 : 1; // غير واضحة: ما نخمّن
  let checkin = get(["الدخول", "checkin", "check-in", "من تاريخ", "التاريخ"]);
  checkin = normalizeDate(checkin);
  let checkout = normalizeDate(get(["الخروج", "checkout", "check-out", "إلى تاريخ"]));
  const nights = num(get(["ليالي", "nights", "الليالي"])) || 1;
  if (checkin && !checkout) checkout = addDays(checkin, nights);
  const total = num(get(["الإجمالي", "الاجمالي", "total", "المبلغ"]));
  const sourceRaw = get(["المصدر", "source"]);
  return {
    id: uid(), unit,
    guest_name: get(["الاسم", "name", "الزبون", "الضيف"]),
    phone: get(["الجوال", "phone", "mobile", "الهاتف"]),
    nationality: get(["الجنسية", "nationality"]) || "سعودي",
    national_id: get(["الهوية", "national", "id number"]),
    source: SOURCES.includes(sourceRaw) ? sourceRaw :
      ({ "الاستقبال": "مباشر", "قريب أو صديق": "من طرف زبون", "عميل سابق": "زبون سابق",
         "قوقل ماب": "زار الموقع", "الموقع الإلكتروني": "زار الموقع", "اتصال هاتفي": "اتصال" }[sourceRaw] || "أخرى"),
    checkin, checkout, total,
    deposit_rule: "half", is_eid: false,
    deposit: 0,
    paid: num(get(["المدفوع", "paid"])),
    security_deposit: state.settings.default_security,
    status: /ملغ/.test(get(["الحالة", "status"])) ? "cancelled" :
      (/مؤكد|مغادرة|confirmed/.test(get(["الحالة", "status"])) ? "confirmed" : "pending"),
    notes: get(["ملاحظات", "notes"]) || "مستورد من ملف CSV",
    created_at: new Date().toISOString()
  };
}
function normalizeDate(v) {
  if (!v) return "";
  v = String(v).trim().replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  let m = v.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return m[1] + "-" + pad(m[2]) + "-" + pad(m[3]);
  m = v.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) return m[3] + "-" + pad(m[2]) + "-" + pad(m[1]);
  const d = new Date(v);
  return isNaN(d) ? "" : toISODate(d);
}
async function handleCsvFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const bytes = await file.arrayBuffer();
  let text = new TextDecoder("utf-8").decode(bytes);
  if (text.includes("\uFFFD")) text = new TextDecoder("windows-1256").decode(bytes); // ملف إكسل عربي قديم
  const rows = parseCsv(text);
  const box = $("#csv-preview");
  if (rows.length < 2) { box.innerHTML = '<p class="hint">الملف فاضي أو بدون صفوف بيانات.</p>'; return; }
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const candidates = rows.slice(1).map((cells) => mapCsvRow(headers, cells));
  const accepted = [], rejected = [];
  const pool = state.bookings.slice();
  for (const c of candidates) {
    if (!c.guest_name || !c.checkin || !c.checkout || !(c.checkout > c.checkin)) {
      rejected.push({ c, why: "بيانات ناقصة (اسم/تاريخ)" }); continue;
    }
    if (!c.unit) { rejected.push({ c, why: "الوحدة غير واضحة" }); continue; }
    const dup = pool.some((b) => b.status !== "cancelled" && b.unit === c.unit &&
      b.checkin === c.checkin && normalizePhone(b.phone) === normalizePhone(c.phone));
    if (dup) { rejected.push({ c, why: "مكرر" }); continue; }
    const conflict = c.status !== "cancelled" && (pool.some((b) => b.status !== "cancelled" && b.unit === c.unit &&
      rangesOverlap(c.checkin, c.checkout, b.checkin, b.checkout)) ||
      state.blocks.some((bl) => bl.unit === c.unit && rangesOverlap(c.checkin, c.checkout, bl.from_date, bl.to_date)));
    if (conflict) { rejected.push({ c, why: "تعارض تواريخ" }); continue; }
    accepted.push(c); pool.push(c);
  }
  box.innerHTML =
    '<p class="hint">جاهز للاستيراد: <b>' + accepted.length + "</b> حجز · مرفوض: <b>" + rejected.length + "</b></p>" +
    (accepted.length
      ? '<div class="scrollx"><table class="plain"><tr><th>الاسم</th><th>الوحدة</th><th>الدخول</th><th>الخروج</th><th>الإجمالي</th></tr>' +
        accepted.slice(0, 30).map((c) => "<tr><td>" + esc(c.guest_name) + "</td><td>كنف " + c.unit + "</td><td>" +
          c.checkin + "</td><td>" + c.checkout + "</td><td>" + money(c.total) + "</td></tr>").join("") + "</table></div>"
      : "") +
    (rejected.length
      ? '<p class="hint">المرفوض: ' + rejected.slice(0, 10).map((r) => esc(r.c.guest_name || "بدون اسم") + " (" + r.why + ")").join("، ") + "</p>"
      : "") +
    (accepted.length ? '<div class="btnrow"><button class="btn" id="csv-import">استيراد ' + accepted.length + " حجز</button></div>" : "");
  const btn = $("#csv-import");
  if (btn) btn.addEventListener("click", async () => {
    btn.disabled = true;
    let ok = 0;
    for (const c of accepted) {
      btn.textContent = "جارٍ الاستيراد… " + ok + " من " + accepted.length;
      try {
        const token = newToken();
        c.sign_token = token; c.token_hash = await sha256hex(token);
        const saved = await Store.saveBooking(c);
        state.bookings.push(Object.assign({}, c, saved, { _exists: true }));
        ok++;
      } catch (err) { /* تعارض من قاعدة البيانات: نتجاوزه */ }
    }
    toast("استُورد " + ok + " حجز." + (ok < accepted.length ? " وما دخل " + (accepted.length - ok) + "، ارفع نفس الملف مرة ثانية لإكمالها." : ""));
    state.tab = "bookings"; render();
  });
}

/* ---------- الموظفون والصلاحيات (المالك فقط) ---------- */
const ROLE_OPTIONS = (sel) => ["editor", "viewer"].map((r) => '<option value="' + r + '"' + (r === sel ? " selected" : "") + ">" + ROLE_AR[r] + "</option>").join("");
async function fillStaff() {
  const box = $("#staff-list");
  if (!box) return;
  let list;
  try { list = await Store.listStaff(); } catch (e) { box.innerHTML = '<p class="hint">' + esc(e.message) + "</p>"; return; }
  if (!box.isConnected) return;
  box.innerHTML = list.length ? list.map((s) =>
    '<div class="booking" data-staff="' + esc(s.user_id) + '"><b>' + esc(s.name) + '</b><div class="meta" dir="ltr" style="text-align:right">' + esc(s.email) + "</div>" +
    "<select data-role>" + ROLE_OPTIONS(s.role) + "</select>" +
    '<div class="btnrow"><button class="btn small secondary" data-pass>تغيير كلمة السر</button><button class="btn small danger" data-remove>حذف الحساب</button></div></div>').join("")
    : '<p class="hint">ما أضفت أحدًا بعد.</p>';
  const act = async (body, msg) => {
    try { await Store.staffAction(body); toast(msg); } catch (e) { toast(e.message); }
    fillStaff();
  };
  $$("[data-staff]", box).forEach((el, i) => {
    const s = list[i];
    $("[data-role]", el).addEventListener("change", (e) => act({ action: "role", user_id: s.user_id, role: e.target.value }, "تغيّرت صلاحية " + s.name + "."));
    $("[data-pass]", el).addEventListener("click", () => openStaffForm(s));
    $("[data-remove]", el).addEventListener("click", (e) => {
      if (confirm("حذف حساب " + s.name + "؟ يتوقف دخوله فورًا، والحجوزات اللي أضافها تبقى.")) busy(e.currentTarget, () => act({ action: "remove", user_id: s.user_id }, "حُذف الحساب."));
    });
  });
}
function openStaffForm(s) {
  const modal = openModal(s ? "كلمة سر جديدة لـ" + esc(s.name) : "إضافة شخص",
    '<form id="st-form">' + (s ? "" :
      '<label class="f">الاسم</label><input type="text" id="st-name" required>' +
      '<label class="f">البريد الإلكتروني</label><input type="email" id="st-email" required dir="ltr" style="text-align:left" autocomplete="off">' +
      '<label class="f">الصلاحية</label><select id="st-role">' + ROLE_OPTIONS("editor") + "</select>" +
      '<p class="hint"><b>موظف حجوزات:</b> يضيف ويعدّل ويلغي الحجوزات ويرسل العقود، ويشوف بيانات العملاء. ما يقدر يحذف نهائيًا ولا يغيّر الإعدادات.<br>' +
      "<b>مشاهدة المتاح فقط:</b> يشوف التقويم متاح أو محجوز، بدون أي اسم أو رقم أو مبلغ.</p>") +
    '<label class="f">كلمة السر (8 خانات أو أكثر، حروف وأرقام)</label><input type="text" id="st-pass" required minlength="8" dir="ltr" style="text-align:left" autocomplete="off">' +
    '<p class="hint">أرسل له كلمة السر بنفسك، ويدخل من نفس رابط التطبيق.' + (s ? " تغييرها يطلّعه من أجهزته." : "") + "</p>" +
    '<div class="btnrow"><button class="btn" type="submit">حفظ</button></div></form>');
  $("#st-form", modal).addEventListener("submit", (e) => {
    e.preventDefault();
    busy($("button[type=submit]", modal), async () => {
      const password = $("#st-pass", modal).value;
      try {
        await Store.staffAction(s ? { action: "password", user_id: s.user_id, password } :
          { action: "create", name: $("#st-name", modal).value.trim(), email: $("#st-email", modal).value.trim(), role: $("#st-role", modal).value, password });
        toast(s ? "تغيّرت كلمة السر." : "أُضيف الحساب، ويقدر يدخل الآن.");
        closeModal(); fillStaff();
      } catch (err) { toast(err.message); }
    });
  });
}

/* ---------- الإشعارات ---------- */
const PUSH_KINDS = [["signed", "✍️ العميل وقّع العقد"], ["unsigned", "⏰ العميل ما وقّع خلال 12 ساعة"], ["arrivals", "🔑 دخول بكرة (كل يوم 6 مساءً)"], ["new", "➕ حجز جديد من موظف"]];
const pushRpc = (name, body) => Supa.req("/rest/v1/rpc/" + name, { method: "POST", body: body || {} });
const pushCard = () => (!SUPA_ON || !canEdit() ? "" : '<div class="card"><h2>الإشعارات</h2><div id="push-box"><p class="hint">جارٍ التحميل…</p></div></div>');
async function pushSub() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}
function pushSave(sub, kinds) {
  const k = sub.toJSON().keys;
  return pushRpc("push_subscribe", { p_endpoint: sub.endpoint, p_p256dh: k.p256dh, p_auth: k.auth, p_kinds: kinds });
}
async function fillPush() {
  const box = $("#push-box");
  if (!box) return;
  const say = (html) => { if (box.isConnected) box.innerHTML = html; };
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    say(/iphone|ipad|ipod/i.test(navigator.userAgent)
      ? '<p class="hint">على الآيفون: أضف التطبيق للشاشة الرئيسية (من Safari: مشاركة ⬆️ ثم إضافة إلى الشاشة الرئيسية)، وافتحه من الأيقونة، وارجع هنا. يحتاج iOS 16.4 أو أحدث.</p>'
      : '<p class="hint">هذا المتصفح ما يدعم الإشعارات. افتح التطبيق من Chrome.</p>');
    return;
  }
  if (Notification.permission === "denied") {
    say('<div class="banner">الإشعارات مرفوضة على هذا الجهاز. اسمح بها من إعدادات الجوال أو المتصفح لتطبيق كنف، ثم ارجع هنا.</div>');
    return;
  }
  let sub, st;
  try { sub = await pushSub(); st = await pushRpc("push_state", { p_endpoint: sub ? sub.endpoint : null }); } catch (e) { say('<p class="hint">' + esc(e.message) + "</p>"); return; }
  if (!st || !st.key) { say('<p class="hint">الإشعارات غير جاهزة الآن، جرّب بعد دقائق.</p>'); return; }
  const on = !!(sub && st.kinds), kinds = on ? st.kinds : PUSH_KINDS.map((k) => k[0]);
  say((on ? '<div class="banner ok">✅ الإشعارات شغّالة على هذا الجهاز.</div>' : '<p class="hint">توصلك على هذا الجهاز حتى لو التطبيق مقفل. فعّلها على كل جوال لحاله.</p>') +
    PUSH_KINDS.map(([k, l]) => '<label class="check"><input type="checkbox" value="' + k + '"' + (kinds.includes(k) ? " checked" : "") + "> " + l + "</label>").join("") +
    '<div class="btnrow">' + (on ? '<button class="btn secondary" id="ps-test">تجربة إشعار</button><button class="btn danger" id="ps-off">إيقاف</button>'
      : '<button class="btn" id="ps-on">🔔 تفعيل الإشعارات</button>') + "</div>");
  if (!box.isConnected) return;
  const picked = () => $$("input:checked", box).map((i) => i.value);
  const click = (sel, fn) => { const el = $(sel, box); if (el) el.addEventListener("click", () => busy(el, async () => { try { await fn(); } catch (e) { toast(e.message); } })); };
  click("#ps-on", async () => {
    const want = picked();
    if (await Notification.requestPermission() !== "granted") { toast("لازم توافق على الإشعارات."); return fillPush(); }
    const reg = await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(st.key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    let s;
    try { s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); }
    catch (e) { // اشتراك قديم بمفتاح آخر
      const old = await reg.pushManager.getSubscription();
      if (!old) throw new Error("تعذّر تفعيل الإشعارات على هذا الجهاز.");
      await old.unsubscribe();
      s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    }
    await pushSave(s, want);
    await pushRpc("push_test", { p_endpoint: s.endpoint });
    toast("تفعّلت. بيوصلك إشعار تجربة الآن.");
    return fillPush();
  });
  click("#ps-test", async () => { await pushRpc("push_test", { p_endpoint: sub.endpoint }); toast("أرسلنا إشعار تجربة."); });
  click("#ps-off", async () => { await pushOff(); toast("توقفت الإشعارات على هذا الجهاز."); return fillPush(); });
  if (on) $$("input", box).forEach((i) => i.addEventListener("change", async () => {
    try { await pushSave(sub, picked()); toast("تم الحفظ."); } catch (e) { toast(e.message); fillPush(); }
  }));
}
async function pushOff() {
  const sub = await pushSub();
  if (!sub) return;
  await pushRpc("push_unsubscribe", { p_endpoint: sub.endpoint });
  await sub.unsubscribe();
}
// فتح الحجز من الإشعار
async function openFromPush(id) {
  if (!canEdit() || !/^[0-9a-f-]{36}$/i.test(id || "")) return;
  if ($("#modal-bg")) return; // لا نقفل نموذجًا مفتوحًا
  try { await loadData(); render(); } catch (e) { /* نفتح الموجود */ }
  if (state.bookings.some((b) => b.id === id)) openBookingDetail(id);
}

/* ---------- حفظ العقود الموقّعة في جوجل درايف (المالك فقط) ---------- */
async function fillDrive() {
  const box = $("#drive-box");
  if (!box) return;
  let s;
  try { s = await Supa.req("/rest/v1/rpc/drive_status", { method: "POST", body: {} }); } catch (e) { box.innerHTML = '<p class="hint">' + esc(e.message) + "</p>"; return; }
  if (!box.isConnected || !s) return;
  const seen = s.last_seen ? new Date(s.last_seen) : null;
  const late = seen && Date.now() - seen > 3600000;
  const at = seen ? esc(seen.toLocaleString("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })) : "";
  box.innerHTML = '<p class="hint">كل عقد يوقّعه الزبون ينحفظ PDF في مجلد «عقود كنف» خلال دقائق.</p>' +
    (!s.linked ? "" : !seen ? '<div class="banner">⏳ الكود جاهز، باقي تشغّله في حساب جوجل.</div>'
      : late ? '<div class="banner">⚠️ الحفظ متوقف. آخر اتصال: ' + at + ". اربط من جديد.</div>"
      : '<div class="banner ok">✅ الحفظ شغّال. آخر اتصال: ' + at + "</div>") +
    (s.linked ? '<p class="hint">محفوظ: <b>' + Number(s.saved) + "</b> · بانتظار الحفظ: <b>" + Number(s.waiting) + "</b></p>" : "") +
    '<div class="btnrow"><button class="btn' + (s.linked ? " secondary" : "") + '" id="dr-link">' + (s.linked ? "ربط من جديد" : "ربط جوجل درايف") + "</button>" +
    (s.linked ? '<button class="btn danger" id="dr-off">إيقاف</button>' : "") + "</div>";
  $("#dr-link").addEventListener("click", (e) => {
    if (s.linked && !confirm("الكود القديم يتوقف، ولازم تلصق الكود الجديد في جوجل. متابعة؟")) return;
    busy(e.currentTarget, linkDrive);
  });
  if (s.linked) $("#dr-off").addEventListener("click", (e) => {
    if (!confirm("يتوقف حفظ العقود الجديدة في درايف. الملفات المحفوظة تبقى. متابعة؟")) return;
    busy(e.currentTarget, async () => {
      try { await Supa.req("/rest/v1/rpc/link_drive", { method: "POST", body: { p_hash: null } }); toast("توقف الحفظ في درايف."); } catch (err) { toast(err.message); }
      fillDrive();
    });
  });
}
async function linkDrive() {
  const key = newToken(); // يبقى في كود المالك فقط، ونحفظ بصمته
  try { await Supa.req("/rest/v1/rpc/link_drive", { method: "POST", body: { p_hash: await sha256hex(key) } }); } catch (e) { toast(e.message); return; }
  const code = KnfDrive.script(CFG.supabaseUrl.replace(/\/$/, "") + "/functions/v1/drive-archive", key);
  const modal = openModal("ربط جوجل درايف", '<div class="banner">سوّها من الكمبيوتر أسهل، وبحساب جوجل اللي فيه مجلد كنف.</div><ol class="steps">' +
    "<li>اضغط <b>نسخ الكود</b> تحت.</li>" +
    '<li>افتح <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">script.google.com</a> وسجّل دخولك.</li>' +
    "<li>امسح المكتوب هناك، والصق الكود، واضغط حفظ 💾.</li>" +
    "<li>من القائمة فوق اختر <b>start</b> واضغط <b>Run</b> (تشغيل).</li>" +
    "<li>اضغط <b>Review permissions</b> واختر حسابك. إذا طلع تنبيه أن التطبيق غير موثّق: <b>Advanced</b> ثم <b>Go to … (unsafe)</b> ثم <b>Allow</b>. التنبيه طبيعي لأن الكود خاص فيك.</li></ol>" +
    '<div class="btnrow"><button class="btn" type="button" id="dr-copy">نسخ الكود</button></div>' +
    '<textarea id="dr-code" readonly dir="ltr" style="min-height:120px;text-align:left;font-size:12px"></textarea>' +
    '<p class="hint">⚠️ الكود فيه مفتاح خاص بعقودك، لا ترسله لأحد. يظهر مرة واحدة، وإذا ضاع اربط من جديد.</p>', () => fillDrive());
  const area = $("#dr-code", modal);
  area.value = code;
  $("#dr-copy", modal).addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(code); toast("نُسخ الكود."); } catch (e) { area.focus(); area.select(); toast("انسخ الكود من المربع."); }
  });
}

/* ---------- سجل التغييرات (المالك فقط) ---------- */
const LOG_FIELDS = { unit: "الوحدة", guest_name: "الاسم", phone: "الجوال", nationality: "الجنسية", national_id: "الهوية", source: "المصدر", checkin: "تاريخ الدخول", checkout: "تاريخ الخروج", total: "الإجمالي", paid: "المدفوع", security_deposit: "التأمين", status: "الحالة", signature: "التوقيع", notes: "الملاحظات" };
async function fillLog() {
  const box = $("#log-box");
  let list;
  try { list = (await Supa.req("/rest/v1/rpc/activity_log", { method: "POST", body: { p_limit: 40 } })) || []; } catch (e) { box.innerHTML = '<p class="hint">' + esc(e.message) + "</p>"; return; }
  const what = (l) => l.action === "insert" ? "➕ أضاف حجز" : l.action === "delete" ? "🗑️ حذف حجز" :
    "✏️ غيّر " + (l.fields.map((f) => LOG_FIELDS[f]).filter(Boolean).join("، ") || "بيانات");
  box.innerHTML = list.length ? list.map((l) => '<div class="booking"><b>' + esc(l.who) + "</b> " + esc(what(l)) +
    '<div class="meta">' + esc(l.label) + "<br>" + esc(MADE_FMT.format(new Date(l.at))) + "</div></div>").join("") : '<p class="hint">ما فيه تغييرات مسجلة بعد. السجل يبدأ من اليوم.</p>';
}

/* ---------- الإعدادات ---------- */
function renderSettings() {
  const s = state.settings;
  renderShell(
    '<div class="card"><h2>الموظفون والصلاحيات</h2><div id="staff-list"><p class="hint">جارٍ التحميل…</p></div>' +
    '<div class="btnrow"><button class="btn" id="st-add">+ إضافة شخص</button></div></div>' +
    pushCard() +
    (SUPA_ON ? '<div class="card"><h2>حفظ العقود في جوجل درايف</h2><div id="drive-box"><p class="hint">جارٍ التحميل…</p></div></div>' : "") +
    (SUPA_ON ? '<details class="card more" id="log-card"><summary>🕓 سجل التغييرات: من عدّل ومن حذف</summary><div id="log-box"><p class="hint">جارٍ التحميل…</p></div></details>' : "") +
    '<div class="card"><h2>إعدادات العقد والتشغيل</h2>' +
    '<div class="grid cols2"><div><label class="f">وقت الدخول</label><input type="time" id="s-checkin" required value="' + esc(s.checkin_time) + '"></div>' +
    '<div><label class="f">وقت الخروج</label><input type="time" id="s-checkout" required value="' + esc(s.checkout_time) + '"><p class="hint">فجر اليوم التالي</p></div></div>' +
    '<label class="f">التأمين المسترد الافتراضي (ريال)</label><input type="number" id="s-security" min="0" value="' + esc(s.default_security) + '">' +
    '<label class="f">الشروط والأحكام بالعربية (كل بند في سطر)</label><textarea id="s-terms-ar" style="min-height:260px">' + esc(s.terms_ar) + "</textarea>" +
    '<label class="f">Terms and Conditions (one clause per line)</label><textarea id="s-terms-en" dir="ltr" style="min-height:220px;text-align:left">' + esc(s.terms_en) + "</textarea>" +
    '<div class="btnrow"><button class="btn" id="s-save">حفظ الإعدادات</button></div></div>' +

    (SUPA_ON ? "" : '<div class="card"><h2>ربط قاعدة البيانات</h2>' +
      '<p class="hint">التطبيق الآن في <b>الوضع التجريبي المحلي</b>. للتفعيل الحقيقي:</p>' +
        '<ol class="steps"><li>أنشئ مشروعًا مجانيًا في Supabase.</li>' +
        "<li>شغّل ملف <code>supabase/schema.sql</code> في SQL Editor.</li>" +
        "<li>أنشئ مستخدم المالك من Authentication، وأوقف التسجيل العام.</li>" +
        "<li>الصق Project URL ومفتاح anon العام في ملف <code>config.js</code> ثم أعد النشر.</li></ol>" +
        '<p class="hint">الخطوات بالتفصيل في ملف README داخل المستودع. مفتاح anon عام والحماية من سياسات RLS، ولا تضع مفتاح service_role أبدًا.</p></div>')
  );
  settingsDirty = false;
  ["s-checkin", "s-checkout", "s-security", "s-terms-ar", "s-terms-en"].forEach((id) => $("#" + id).addEventListener("input", () => { settingsDirty = true; }));
  $("#st-add").addEventListener("click", () => openStaffForm(null));
  if (SUPA_ON) { fillDrive(); $("#log-card").addEventListener("toggle", (e) => { if (e.currentTarget.open) fillLog(); }); }
  fillStaff();
  $("#s-save").addEventListener("click", (e) => busy(e.currentTarget, async () => {
    if (!$("#s-terms-ar").value.trim() || !$("#s-terms-en").value.trim()) { toast("الشروط ما يصير تكون فاضية."); return; }
    const next = {
      terms_ar: $("#s-terms-ar").value,
      terms_en: $("#s-terms-en").value,
      checkin_time: $("#s-checkin").value.trim() || "15:00",
      checkout_time: $("#s-checkout").value.trim() || "03:00",
      default_security: Number($("#s-security").value) || 0
    };
    try {
      await Store.saveSettings(next);
      state.settings = next;
      settingsDirty = false;
      toast("حُفظت الإعدادات.");
    } catch (e) { toast(e.message); }
  }));
}

/* ---------- صفحة الزبون (رابط العقد) ---------- */
async function renderGuest(token) {
  $("#app").innerHTML = '<main class="wrap"><div class="empty">جارٍ تحميل عقدك…</div></main>';
  let c = null;
  try { c = await Store.getContract(token); }
  catch (e) { // انقطاع النت غير الرابط الملغي
    $("#app").innerHTML = '<main class="wrap"><div class="card" style="text-align:center">' + logoHtml() +
      '<h2>تعذّر فتح العقد</h2><p class="hint">تأكد من الإنترنت ثم أعد المحاولة. رابطك ما تغيّر.</p><button class="btn" id="g-retry">إعادة المحاولة</button></div></main>';
    $("#g-retry").addEventListener("click", () => renderGuest(token));
    return;
  }
  if (!c) {
    $("#app").innerHTML = '<main class="wrap"><div class="card" style="text-align:center">' + logoHtml() +
      "<h2>رابط العقد غير صالح</h2><p class='hint'>يمكن أن الرابط أُلغي أو انتهت مدته أو صدر رابط جديد بدلًا منه. " +
      "تواصل مع منتجع كنف ليصلك رابط جديد.</p></div></main>";
    return;
  }
  const already = !!c.signature;
  $("#app").innerHTML =
    '<header class="topbar"><div class="brand"><h1>منتجع كنف</h1><small>عقد التسكين</small></div>' + logoHtml() + "</header>" +
    '<main class="wrap">' +
    (already
      ? '<div class="banner ok">✅ عقدك موقّع وحجزك <b>مؤكد</b>. أهلًا وسهلًا بك في كنف.</div>'
      : '<div class="banner">يسعدنا استضافتكم دائمًا 🌿 راجع عقدك ووقّع أسفله، وبمجرد توقيعك يصير حجزك <b>مؤكدًا</b>.</div>') +
    (already ? '<div class="btnrow"><button class="btn" id="g-pdf" style="flex:1">تحميل العقد PDF</button></div>' : "") +
    contractHtml(c) +
    (already ? "" :
      '<div class="card"><h2>التوقيع</h2>' + signaturePadHtml() +
      '<label class="checkline"><input type="checkbox" id="g-accept"><span>أقر بأنني قرأت العقد وشروطه وأحكامه وأوافق عليها.</span></label>' +
      '<div class="btnrow"><button class="btn" id="g-sign">توقيع وتأكيد الحجز</button></div></div>') +
    "</main>";
  if (already) {
    $("#g-pdf").addEventListener("click", (e) => busy(e.currentTarget, async () => {
      try { await downloadContract(c); } catch (err) { toast("تعذّر تجهيز الملف، أعد المحاولة."); }
    }));
    return;
  }
  const padCtl = initSignaturePad(document);
  $("#g-sign").addEventListener("click", async () => {
    if (!padCtl.isDirty()) { toast("وقّع أولًا في المربع."); return; }
    if (!$("#g-accept").checked) { toast("لازم توافق على الشروط أولًا."); return; }
    const btn = $("#g-sign");
    btn.disabled = true; btn.textContent = "جارٍ الحفظ…";
    try {
      await Store.signContract(token, padCtl.dataUrl());
      renderGuest(token);
      toast("تم التوقيع وصار حجزك مؤكدًا 🌿");
    } catch (e) {
      // ممكن التوقيع وصل وانقطع الرد: نتأكد قبل ما نطلبه يوقّع مرة ثانية
      let now = null;
      try { now = await Store.getContract(token); } catch (e2) { /* بدون نت */ }
      if (now && now.signature) { renderGuest(token); toast("عقدك موقّع وحجزك مؤكد 🌿"); return; }
      btn.disabled = false; btn.textContent = "توقيع وتأكيد الحجز";
      toast(e.message);
    }
  });
}

/* ---------- تسجيل دخول المالك ---------- */
function renderLogin() {
  $("#app").innerHTML =
    '<main class="wrap" style="max-width:460px;padding-top:8vh"><div class="card" style="text-align:center">' +
    '<div style="display:flex;justify-content:center">' + logoHtml() + "</div>" +
    "<h2>منتجع كنف</h2><p class='hint'>تسجيل الدخول لإدارة الحجوزات</p>" +
    '<form id="login-form" style="text-align:right">' +
    '<label class="f">البريد الإلكتروني</label><input type="email" id="l-email" required dir="ltr" style="text-align:left" autocomplete="username">' +
    '<label class="f">كلمة السر</label><input type="password" id="l-pass" required dir="ltr" style="text-align:left" autocomplete="current-password">' +
    '<div class="btnrow"><button class="btn" type="submit" style="flex:1">دخول</button></div></form></div></main>';
  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    await busy($("#login-form button"), async () => {
      try {
        const user = await Supa.login($("#l-email").value.trim(), $("#l-pass").value);
        await enter();
        state.user = user;
      } catch (err) { toast(err.message); }
    });
    if (state.user) render();
  });
}

/* ---------- الإقلاع ---------- */
async function logout() {
  // الجهاز ما يستقبل أسماء العملاء بعد الخروج
  try { if ("PushManager" in window && Notification.permission === "granted") await Promise.race([pushOff(), new Promise((r) => setTimeout(r, 4000))]); } catch (e) { /* نكمل الخروج */ }
  try { await Promise.race([Supa.endSession("local"), new Promise((r) => setTimeout(r, 4000))]); } catch (e) { /* بدون نت: نمسحها من الجهاز */ }
  Supa.logout(); location.reload();
}
// نعرف الصلاحية أولًا ثم نحمّل ما يخصها فقط
async function enter() {
  state.role = await Store.role();
  if (state.role) { state.tab = firstTab(); await loadData(); }
}
function renderNoAccess() {
  $("#app").innerHTML = '<main class="wrap"><div class="card" style="text-align:center"><h2>حسابك بدون صلاحية</h2>' +
    '<p class="hint">اطلب من مالك المنتجع يضيفك من الإعدادات ← الموظفون.</p><button class="btn" id="na-out">تسجيل الخروج</button></div></main>';
  $("#na-out").addEventListener("click", logout);
}
async function loadData() { applyData(await Store.loadAll()); }
function applyData(data) {
  state.bookings = (data.bookings || []).map((b) => Object.assign({}, b, { _exists: true }));
  state.blocks = (data.blocks || []).map((b) => Object.assign({}, b, { _exists: true }));
  state.settings = data.settings;
}
/* تحديث تلقائي: يجلب التواقيع الجديدة دون لمس نموذج مفتوح */
let syncing = false, lastRaw = "", lastSync = Date.now();
function isBusy() {
  return document.hidden || !!$("#modal-bg") || state.tab === "settings" || state.tab === "more" ||
    /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
}
async function sync() {
  if (syncing || isBusy() || (SUPA_ON && !state.user)) return;
  syncing = true;
  try {
    const role = await Store.role();
    if (role !== state.role) { location.reload(); return; } // غيّر المالك الصلاحية
    if (!role) return;
    const data = await Store.loadAll();
    lastSync = Date.now();
    if (isBusy()) return;
    const raw = JSON.stringify(data);
    if (raw === lastRaw) return;
    const unsigned = new Set(state.bookings.filter((b) => !b.signed_at).map((b) => b.id));
    applyData(data);
    lastRaw = raw;
    const signed = state.bookings.filter((b) => b.signed_at && unsigned.has(b.id));
    const y = scrollY;
    render();
    scrollTo(0, y);
    if (signed.length) toast("✅ وقّع العقد: " + signed.map((b) => b.guest_name).join("، "));
  } catch (e) {
    if (SUPA_ON && !Supa.session()) { state.user = null; render(); toast("انتهت جلسة الدخول، سجّل دخولك من جديد."); }
  } finally { syncing = false; }
}
/* نسخة جديدة من التطبيق: نفتحها لحالها إذا ما فيه شيء مكتوب ما انحفظ */
const MY_VERSION = Number((($('script[src*="app.js"]') || {}).src || "").split("v=")[1]) || 0;
function canReload() {
  return !document.hidden && !$("#modal-bg") && !settingsDirty && !(($("#csv-preview") || {}).innerHTML) &&
    (!SUPA_ON || !!state.user) && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
}
let checking = false;
async function checkVersion() {
  if (checking || document.hidden || !MY_VERSION) return false;
  checking = true;
  try {
    const res = await fetch("index.html?t=" + Date.now(), { cache: "no-store" });
    const v = Number(((await res.text()).match(/app\.js\?v=(\d+)/) || [])[1]) || 0;
    // مرة واحدة لكل نسخة حتى لا يعيد الفتح بلا نهاية
    if (v <= MY_VERSION || !canReload() || sessionStorage.getItem("knf-updated") === String(v)) return false;
    sessionStorage.setItem("knf-updated", String(v));
    sessionStorage.setItem("knf-tab", state.tab);
    location.reload();
    return true;
  } catch (e) { return false; } finally { checking = false; }
}
/* زر التحديث والسحب لتحت */
let refreshing = false;
async function refreshNow() {
  if (refreshing || !leaveSettings()) return;
  settingsDirty = false; refreshing = true;
  const spin = (on) => { const el = $("#refresh"); if (el) el.classList.toggle("spin", on); };
  spin(true);
  try {
    sessionStorage.removeItem("knf-updated");
    if (await checkVersion()) return;
    await loadData(); lastSync = Date.now(); lastRaw = "";
    if (!$("#modal-bg")) render();
    toast("تم التحديث ✅");
  } catch (e) { toast(e.message); } finally { refreshing = false; spin(false); }
}
// الآيفون ما عنده سحب للتحديث داخل التطبيق المثبت
function pullToRefresh() {
  if (navigator.standalone !== true) return;
  const tip = document.createElement("div");
  tip.className = "pull"; document.body.appendChild(tip);
  let y0 = null, x0 = 0, pull = 0;
  const end = () => { if (pull > 80) refreshNow(); y0 = null; pull = 0; tip.style.transform = ""; };
  addEventListener("touchstart", (e) => { y0 = scrollY <= 0 && !$("#modal-bg") && e.touches.length === 1 ? e.touches[0].clientY : null; x0 = e.touches[0].clientX; pull = 0; }, { passive: true });
  addEventListener("touchmove", (e) => {
    if (y0 === null) return;
    const dy = e.touches[0].clientY - y0;
    pull = scrollY <= 0 && dy > Math.abs(e.touches[0].clientX - x0) * 2 ? dy : 0;
    tip.textContent = pull > 80 ? "اترك للتحديث ↻" : "اسحب للتحديث ↓";
    tip.style.transform = pull > 10 ? "translate(50%," + Math.min(pull, 110) + "px)" : "";
  }, { passive: true });
  addEventListener("touchend", end); addEventListener("touchcancel", () => { pull = 0; end(); });
}
function startSync() {
  const wake = async () => { if (!document.hidden && !await checkVersion()) sync(); };
  setInterval(wake, 45000);
  addEventListener("pageshow", (e) => { if (e.persisted) wake(); });
  addEventListener("focus", () => { if (Date.now() - lastSync > 5000) wake(); });
  pullToRefresh();
  const was = sessionStorage.getItem("knf-tab");
  if (was) {
    sessionStorage.removeItem("knf-tab");
    if (state.role && myTabs().some((t) => t.id === was)) go(was);
    if (sessionStorage.getItem("knf-updated") === String(MY_VERSION)) toast("تحدّث التطبيق لآخر نسخة ✅");
  }
  document.addEventListener("visibilitychange", wake);
  const net = () => { document.body.classList.toggle("offline", !navigator.onLine); if (navigator.onLine) sync(); };
  addEventListener("online", net); addEventListener("offline", net);
  document.body.classList.toggle("offline", !navigator.onLine);
}
function renderOffline() {
  $("#app").innerHTML = '<main class="wrap"><div class="card" style="text-align:center"><h2>تعذّر تحميل الحجوزات</h2>' +
    '<p class="hint">تأكد من الإنترنت ثم أعد المحاولة. أنت ما زلت مسجل الدخول.</p>' +
    '<button class="btn" id="retry">إعادة المحاولة</button></div></main>';
  $("#retry").addEventListener("click", () => location.reload());
}
function render() {
  if (SUPA_ON && !state.user) { renderLogin(); return; }
  if (!state.role) { renderNoAccess(); return; }
  if (!myTabs().some((t) => t.id === state.tab)) state.tab = firstTab();
  if (state.tab === "home") renderHome();
  else if (state.tab === "calendar") renderCalendar();
  else if (state.tab === "bookings") renderBookings();
  else if (state.tab === "more") renderMore();
  else if (state.tab === "settings") renderSettings();
  fillPush();
}
async function boot() {
  if ("serviceWorker" in navigator) {
    // بدون انتظار حتى لا يتأخر فتح التطبيق
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => reg.update()).catch(() => {});
  }
  const token = new URLSearchParams(location.search).get("sign");
  if (token) { renderGuest(token); return; }
  if (SUPA_ON) {
    const sess = Supa.session();
    if (sess && sess.user) {
      state.user = sess.user;
      $("#app").innerHTML = '<main class="wrap"><div class="empty">جارٍ التحميل…</div></main>';
      try { await enter(); }
      catch (e) {
        if (Supa.session()) { renderOffline(); return; }
        state.user = null;
      }
    }
  } else {
    await enter();
  }
  render();
  startSync();
  const open = new URLSearchParams(location.search).get("open");
  if (open) { history.replaceState(history.state, "", location.pathname); openFromPush(open); }
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.open) openFromPush(e.data.open); });
}
document.addEventListener("DOMContentLoaded", boot);
