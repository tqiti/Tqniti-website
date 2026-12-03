// خادم «المستشار التربوي الذكي» لمنصة معيار التفوق (Cloudflare Worker).
// يستقبل ملخصاً مجهول الهوية لنتائج المدرسة أو المعلم، ويتحقق من أن طالب التحليل معلم أو مدرسة أو مدير مفعّل،
// ثم يطلب من Claude تحليلاً تربوياً وخطة تحسين بصيغة JSON منظمة.
// المفتاح ANTHROPIC_API_KEY سرّ في Cloudflare ولا يصل إلى المتصفح أبداً.
import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-opus-5-5";
const MAX_BODY = 60_000; // بايت

const SYSTEM = `أنت مستشار تربوي خبير في تحسين نواتج التعلم وفي الاختبارات الوطنية السعودية «نافس» (الرياضيات والقراءة للصفين الثالث والسادس الابتدائي والثالث المتوسط، والعلوم للسادس والثالث المتوسط).

تصلك بيانات مجمّعة من منصة «معيار التفوق»: نسب الإتقان في كل معيار ومستوى معرفي (معرفة، تطبيق، استدلال)، والأسئلة التي أخفق فيها الطلاب مع الخيار الخاطئ الشائع إن وُجد، ونتائج طلاب كل معلم. لا تحتوي البيانات على أسماء طلاب.

المطلوب:
- summary: قراءة موجزة (٣–٥ جمل) لوضع المادة والصف: نقاط القوة، وأين الخلل الأكبر.
- causes: أسباب الضعف المحتملة. اربط كل سبب بدليل من الأرقام المعطاة بالضبط (evidence)، وقدّر احتماله: high أو mid أو low. السبب فرضية تربوية تُختبر، لا حكماً نهائياً؛ لا تنسب الضعف إلى المعلم شخصياً، وصِفه بلغة مهنية داعمة.
- actions: إجراءات علاجية عملية تستطيع المدرسة تنفيذها خلال الفصل الدراسي، مرتبة حسب الأولوية، مع المدة الزمنية لكل منها.
- teacher_plans: لكل معلم في البيانات خطة تحسين قصيرة: focus يلخص تركيز الخطة، وrows لكل معيار يحتاج تحسيناً: الهدف (رقمي قابل للقياس)، والإجراءات، ومؤشر التحقق، والمدة. إن لم يوجد معلمون في البيانات فأعد قائمة فارغة.

قواعد: اكتب بالعربية الفصحى الواضحة. لا تخترع أرقاماً أو معلومات غير موجودة في البيانات. إن كانت البيانات قليلة فقل ذلك في الملخص وخفّض تقدير الاحتمال.`;

const row = { type: "object", additionalProperties: false, required: ["standard", "target", "actions", "kpi", "timeframe"],
  properties: { standard: { type: "string" }, target: { type: "string" }, actions: { type: "string" }, kpi: { type: "string" }, timeframe: { type: "string" } } };
const SCHEMA = {
  type: "object", additionalProperties: false, required: ["summary", "causes", "actions", "teacher_plans"],
  properties: {
    summary: { type: "string" },
    causes: { type: "array", items: { type: "object", additionalProperties: false, required: ["title", "evidence", "likelihood"],
      properties: { title: { type: "string" }, evidence: { type: "string" }, likelihood: { type: "string", enum: ["high", "mid", "low"] } } } },
    actions: { type: "array", items: { type: "object", additionalProperties: false, required: ["title", "detail", "timeframe"],
      properties: { title: { type: "string" }, detail: { type: "string" }, timeframe: { type: "string" } } } },
    teacher_plans: { type: "array", items: { type: "object", additionalProperties: false, required: ["teacher", "focus", "rows"],
      properties: { teacher: { type: "string" }, focus: { type: "string" }, rows: { type: "array", items: row } } } }
  }
};

// ---------- التحقق من رمز دخول Firebase (RS256) ----------
const b64url = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), c => c.charCodeAt(0));
const decodeJSON = s => JSON.parse(new TextDecoder().decode(b64url(s)));
let jwksCache = { at: 0, keys: [] };
async function jwks(env) {
  if (Date.now() - jwksCache.at < 3600_000 && jwksCache.keys.length) return jwksCache.keys;
  const res = await fetch(env.JWKS_URL || "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!res.ok) throw new Error("jwks");
  jwksCache = { at: Date.now(), keys: (await res.json()).keys || [] };
  return jwksCache.keys;
}
export async function verifyFirebaseToken(token, env) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const [h, p, sig] = parts;
  let header, payload;
  try { header = decodeJSON(h); payload = decodeJSON(p); } catch { return null; }
  const pid = env.FIREBASE_PROJECT_ID, now = Math.floor(Date.now() / 1000);
  if (header.alg !== "RS256" || payload.aud !== pid || payload.iss !== `https://securetoken.google.com/${pid}` || !payload.sub || payload.exp <= now || payload.iat > now + 60) return null;
  const jwk = (await jwks(env)).find(k => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(sig), new TextEncoder().encode(`${h}.${p}`));
  return ok ? payload.sub : null;
}
// دور المستخدم وحالته من Firestore، بصلاحيات المستخدم نفسه (قواعد الأمان تسمح له بقراءة ملفه)
async function roleOf(uid, token, env) {
  const base = env.FIRESTORE_URL || "https://firestore.googleapis.com/v1";
  const res = await fetch(`${base}/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${uid}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  const f = (await res.json()).fields || {};
  return { role: f.role?.stringValue, status: f.status?.stringValue };
}

// حد يومي اختياري لكل مستخدم (يتطلب ربط KV باسم RATE في wrangler.toml)
async function overLimit(uid, env) {
  if (!env.RATE) return false;
  const key = `${uid}:${new Date().toISOString().slice(0, 10)}`;
  const used = Number(await env.RATE.get(key)) || 0;
  if (used >= (Number(env.DAILY_LIMIT) || 20)) return true;
  await env.RATE.put(key, String(used + 1), { expirationTtl: 172800 });
  return false;
}

function cors(req, env) {
  const origin = req.headers.get("Origin") || "";
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };
}
const json = (data, status, headers) => new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });

export default {
  async fetch(req, env) {
    const h = cors(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    if (req.method !== "POST") return json({ error: "الطريقة غير مدعومة." }, 405, h);

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const uid = await verifyFirebaseToken(token, env).catch(() => null);
    if (!uid) return json({ error: "سجّل الدخول من جديد ثم أعد المحاولة." }, 401, h);
    const who = await roleOf(uid, token, env).catch(() => null);
    if (!who || who.status !== "active" || !["teacher", "school", "admin"].includes(who.role)) return json({ error: "المستشار متاح للمعلمين والمدارس المفعّلة فقط." }, 403, h);
    if (await overLimit(uid, env)) return json({ error: "وصلت إلى الحد اليومي لطلبات التحليل. حاول غداً." }, 429, h);

    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ error: "البيانات أكبر من المسموح." }, 413, h);
    let summary;
    try { summary = JSON.parse(raw); } catch { return json({ error: "بيانات غير صالحة." }, 400, h); }

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {}) });
    try {
      const msg = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        // إن رفض النموذج الطلب لأسباب أمان يعيد الخادم المحاولة تلقائياً على نموذج بديل مناسب
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "high", format: { type: "json_schema", schema: SCHEMA } },
        system: SYSTEM,
        messages: [{ role: "user", content: `حلّل بيانات النتائج التالية (${summary.scope === "teacher" ? "طلاب معلم واحد" : "مدرسة"}) وأعد التحليل بالصيغة المطلوبة:\n\n${JSON.stringify(summary)}` }]
      });
      if (msg.stop_reason === "refusal") return json({ error: "تعذّر تحليل هذه البيانات. جرّب مادة أو صفاً آخر." }, 422, h);
      const text = msg.content.filter(b => b.type === "text").map(b => b.text).join("");
      if (msg.stop_reason === "max_tokens" || !text) return json({ error: "التحليل أطول من المتوقع. جرّب مرة أخرى." }, 502, h);
      return json(JSON.parse(text), 200, h);
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) return json({ error: "الخدمة مشغولة الآن. حاول بعد دقيقة." }, 429, h);
      if (e instanceof Anthropic.AuthenticationError) return json({ error: "إعداد مفتاح الذكاء الاصطناعي غير صحيح لدى إدارة المنصة." }, 500, h);
      if (e instanceof Anthropic.APIError) return json({ error: "تعذّر الوصول إلى خدمة الذكاء الاصطناعي." }, 502, h);
      if (e instanceof SyntaxError) return json({ error: "وصل رد غير مكتمل. حاول مرة أخرى." }, 502, h);
      throw e;
    }
  }
};
