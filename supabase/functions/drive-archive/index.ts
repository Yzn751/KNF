// يسلّم العقود الموقّعة لسكربت جوجل الخاص بالمالك ليحفظها PDF في درايف.
// الدخول بمفتاح يولّده المالك من التطبيق، والمحفوظ عندنا بصمته فقط.
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
async function rpc(name: string, body: unknown) {
  const res = await fetch(URL_ + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(name + " " + res.status);
  return text ? JSON.parse(text) : null;
}
async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const day = (iso: string) => new Date(iso + "T00:00:00Z");
const fmt = (o: Intl.DateTimeFormatOptions, cal = "gregory") => new Intl.DateTimeFormat("ar-SA-u-ca-" + cal + "-nu-latn", o);
const GREG = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const HIJRI = fmt({ day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }, "islamic-umalqura");
const SIGNED = fmt({ day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" });
const money = (n: unknown) => (Number(n) || 0).toLocaleString("en-US") + " ريال";
function time(t: unknown, fallback: string) {
  const [h, m] = String(t || fallback).split(":").map(Number);
  return (h % 12 || 12) + ":" + String(m || 0).padStart(2, "0") + " " + (h < 12 ? "صباحًا" : "مساءً");
}

export function fileName(c: any) {
  const stamp = new Date(c.signed_at).toLocaleString("sv-SE", { timeZone: "Asia/Riyadh" }).slice(0, 16).replace(":", ".");
  const name = String(c.guest_name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return "عقد كنف " + c.unit + " - " + name + " - " + c.checkin + " (توقيع " + stamp + ").pdf";
}
export function contractHtml(c: any) {
  // جداول بسيطة لأن محوّل جوجل لا يدعم كل خصائص CSS الحديثة
  const row = (pairs: [string, unknown][]) => "<tr>" + pairs.map(([k, v]) =>
    '<td class="k">' + k + '</td><td class="v"' + (pairs.length === 1 ? ' colspan="3"' : "") + ">" + esc(v) + "</td>").join("") + "</tr>";
  const stay = (label: string, d: string, t: string) => '<td class="stay"><div class="sh">' + label + "</div><b>" + GREG.format(day(d)) + "</b><br>" +
    '<span class="m">' + HIJRI.format(day(d)) + "</span><br><b>الساعة " + t + "</b></td>";
  const list = (text: unknown) => "<ol>" + String(text || "").split("\n").filter((s) => s.trim()).map((s) => "<li>" + esc(s) + "</li>").join("") + "</ol>";
  const sig = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(String(c.signature || "")) ? c.signature : "";
  return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>' +
    "@page{size:A4;margin:16mm}body{font-family:Arial,sans-serif;font-size:12px;color:#33241a;direction:rtl;line-height:1.6}" +
    "h1{font-size:21px;text-align:center;margin:0}.sub{text-align:center;color:#7d6a58;border-bottom:2px solid #b98a4e;padding-bottom:8px;margin-bottom:8px}" +
    "h2{font-size:15px;color:#6b4a2f;margin:14px 0 6px}table{width:100%;border-collapse:collapse}td{border:1px solid #e3d5bf;padding:6px 9px;text-align:right}" +
    ".k{color:#7d6a58;width:18%;background:#faf5ea}.v{font-weight:bold;width:32%}.stay{width:50%;text-align:center}.sh{background:#6b4a2f;color:#fff;font-weight:bold;padding:4px;margin-bottom:5px}" +
    ".m{color:#7d6a58}ol{margin:0;padding:0 20px}li{margin-bottom:3px}.en{direction:ltr;text-align:left}.sig{border:1px solid #e3d5bf}</style></head><body>" +
    '<h1>عقد التسكين — منتجع كنف</h1><div class="sub">Accommodation Contract — KNF Resort</div>' +
    '<h2>موعد الحجز</h2><table dir="rtl"><tr>' + stay("الدخول", c.checkin, time(c.checkin_time, "15:00")) + stay("الخروج", c.checkout, time(c.checkout_time, "03:00")) + "</tr></table>" +
    '<h2>بيانات الزائر</h2><table dir="rtl">' + row([["الاسم", c.guest_name]]) + row([["الجوال", c.phone], ["الهوية", c.national_id || "—"]]) +
    row([["الجنسية", c.nationality || "—"], ["الوحدة", "كنف " + c.unit]]) + "</table>" +
    '<h2>المبالغ</h2><table dir="rtl">' + row([["إجمالي الحجز", money(c.total)], ["التأمين المسترد", money(c.security_deposit)]]) +
    row([["المدفوع", money(c.paid)], ["المتبقي", money(Math.max(0, (Number(c.total) || 0) - (Number(c.paid) || 0)))]]) + "</table>" +
    "<h2>الشروط والأحكام</h2>" + list(c.terms_ar) + '<div class="en" dir="ltr"><h2>Terms and Conditions</h2>' + list(c.terms_en) + "</div>" +
    "<h2>توقيع الزبون</h2>" + (sig ? '<img class="sig" width="260" src="' + sig + '">' : "") + "<div>وُقّع بتاريخ " + SIGNED.format(new Date(c.signed_at)) + "</div></body></html>";
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply(405, { message: "not allowed" });
  try {
    const key = req.headers.get("x-archive-key") || "";
    if (key.length < 40 || key.length > 200) return reply(401, { message: "unauthorized" });
    const folder = await rpc("drive_link_folder", { p_hash: await sha256(key) });
    if (!folder) return reply(401, { message: "unauthorized" });
    const b = await req.json().catch(() => ({}));
    if (b.action === "next") {
      const rows = (await rpc("contracts_to_archive", { p_limit: 10 })) || [];
      return reply(200, { folder, contracts: rows.map((c: any) => ({ id: c.id, signed_at: c.signed_at, file: fileName(c), html: contractHtml(c) })) });
    }
    if (b.action === "done") {
      if (!UUID.test(String(b.id || "")) || isNaN(Date.parse(b.signed_at))) return reply(400, { message: "bad request" });
      return reply(200, { saved: await rpc("mark_contract_archived", { p_id: b.id, p_signed_at: b.signed_at }) });
    }
    return reply(400, { message: "bad request" });
  } catch (e) {
    console.error(String(e));
    return reply(500, { message: "error" });
  }
});
