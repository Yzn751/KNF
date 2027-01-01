// إدارة حسابات الموظفين. المالك فقط: نتحقق من جلسته ومن جدول owners في كل طلب.
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CORS = {
  "Access-Control-Allow-Origin": "https://yzn751.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ROLES = ["editor", "viewer"];

// 8 خانات أو أكثر فيها حرف ورقم، وليست جزءًا من البريد
function weak(password: string, email = "") {
  const user = email.split("@")[0].toLowerCase();
  if (password.length < 8 || password.length > 72) return "كلمة السر لازم 8 خانات أو أكثر";
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return "كلمة السر لازم فيها حروف وأرقام";
  if (user.length > 3 && password.toLowerCase().includes(user)) return "كلمة السر ما يصير فيها اسم البريد";
  return "";
}
function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
async function api(path: string, method = "GET", body?: unknown, auth = "Bearer " + KEY) {
  const res = await fetch(URL_ + path, {
    method,
    headers: { apikey: KEY, Authorization: auth, "Content-Type": "application/json", Prefer: "return=representation" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* نص غير JSON */ }
  return { ok: res.ok, data };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply(405, { message: "غير مسموح" });
  try {
    const auth = req.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return reply(401, { message: "سجّل دخولك أولًا" });
    const me = await api("/auth/v1/user", "GET", undefined, auth);
    if (!me.ok || !UUID.test(me.data?.id || "")) return reply(401, { message: "انتهت جلسة الدخول، سجّل دخولك من جديد." });
    const owner = await api("/rest/v1/owners?select=user_id&user_id=eq." + me.data.id);
    if (!owner.ok || owner.data?.length !== 1) return reply(403, { message: "هذا الإجراء للمالك فقط" });

    const b = await req.json().catch(() => ({}));
    if (b.action === "create") {
      const email = String(b.email || "").trim().toLowerCase();
      const name = String(b.name || "").trim().slice(0, 80);
      const password = String(b.password || "");
      if (!name || !/^\S+@\S+\.\S+$/.test(email)) return reply(400, { message: "اكتب الاسم وبريدًا صحيحًا" });
      const bad = weak(password, email);
      if (bad) return reply(400, { message: bad });
      if (!ROLES.includes(b.role)) return reply(400, { message: "صلاحية غير معروفة" });
      const u = await api("/auth/v1/admin/users", "POST", { email, password, email_confirm: true });
      if (!u.ok || !u.data?.id) {
        const m = String(u.data?.msg || u.data?.message || "");
        return reply(400, { message: /already|exist/i.test(m) ? "هذا البريد مسجل من قبل" : "تعذّر إنشاء الحساب: " + m });
      }
      const s = await api("/rest/v1/staff", "POST", { user_id: u.data.id, role: b.role, name, email });
      if (!s.ok) {
        await api("/auth/v1/admin/users/" + u.data.id, "DELETE");
        return reply(500, { message: "تعذّر حفظ الموظف" });
      }
      return reply(200, s.data[0]);
    }

    // بقية الإجراءات على موظف موجود فقط، فلا يمكن أن تمس حساب المالك
    if (!UUID.test(String(b.user_id || ""))) return reply(400, { message: "موظف غير معروف" });
    const row = "/rest/v1/staff?user_id=eq." + b.user_id;
    const found = await api(row);
    if (!found.ok || found.data?.length !== 1) return reply(404, { message: "الموظف غير موجود" });

    if (b.action === "role") {
      if (!ROLES.includes(b.role)) return reply(400, { message: "صلاحية غير معروفة" });
      const s = await api(row, "PATCH", { role: b.role });
      return s.ok ? reply(200, s.data[0]) : reply(500, { message: "تعذّر تغيير الصلاحية" });
    }
    if (b.action === "password") {
      const bad = weak(String(b.password || ""), String(found.data[0].email || ""));
      if (bad) return reply(400, { message: bad });
      const s = await api("/auth/v1/admin/users/" + b.user_id, "PUT", { password: String(b.password) });
      if (!s.ok) return reply(500, { message: "تعذّر تغيير كلمة السر" });
      const out = await api("/rest/v1/rpc/revoke_sessions", "POST", { p_user: b.user_id }); // يطلع من كل أجهزته
      return out.ok ? reply(200, { ok: true }) : reply(500, { message: "تغيّرت كلمة السر، لكن ما قدرنا نطلّعه من أجهزته. أعد المحاولة." });
    }
    if (b.action === "remove") {
      const s = await api("/auth/v1/admin/users/" + b.user_id, "DELETE");
      return s.ok ? reply(200, { ok: true }) : reply(500, { message: "تعذّر حذف الحساب" });
    }
    return reply(400, { message: "إجراء غير معروف" });
  } catch {
    return reply(500, { message: "خطأ غير متوقع، أعد المحاولة" });
  }
});
