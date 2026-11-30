// أدوات واجهة مشتركة لصفحات الدخول والتسجيل ولوحة التحكم
export const ROLES = { student: 'طالب', parent: 'ولي أمر', teacher: 'معلم', school: 'مدرسة', admin: 'مدير النظام' };
export const STATUS = { active: 'مفعّل', pending: 'بانتظار الموافقة', suspended: 'موقوف' };
export const GRADES = { 3: 'الثالث الابتدائي', 6: 'السادس الابتدائي', 9: 'الثالث المتوسط' };
export const SUBJECTS = { math: 'الرياضيات', reading: 'القراءة', science: 'العلوم' };
export const STAGES = ['ابتدائي', 'متوسط', 'ابتدائي ومتوسط'];

const AR = '٠١٢٣٤٥٦٧٨٩';
export const fmt = s => String(s ?? '')
  .replace(/(\d)\.(\d)/g, '$1٫$2')
  .replace(/%/g, '٪')
  .replace(/\d/g, d => AR[d]);

// Arabic counted nouns: ١ سؤال واحد، ٢ سؤالان، ٣–١٠ أسئلة، ١١–٩٩ سؤالاً، ١٠٠ سؤال
export function countAr(n, [one, two, few, many]) {
  const r = n % 100;
  if (n === 1) return `${one} واحد`;
  if (n === 2) return two;
  if (r >= 3 && r <= 10) return `${fmt(n)} ${few}`;
  if (r >= 11) return `${fmt(n)} ${many}`;
  return `${fmt(n)} ${one}`;
}
export const qN = n => countAr(n, ['سؤال', 'سؤالان', 'أسئلة', 'سؤالاً']);
export const sN = n => countAr(n, ['طالب', 'طالبان', 'طلاب', 'طالباً']);

// h('div', {class: 'x', onclick: fn}, 'نص', child)
export function h(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && typeof v !== 'string') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  kids.flat(Infinity).forEach(c => { if (c != null && c !== false) n.append(c instanceof Node ? c : String(c)); });
  return n;
}

// Returns a valid Date or null (tolerates missing or hand-edited values).
export function toDate(ts) {
  if (!ts) return null;
  const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
  return isNaN(d) ? null : d;
}
export function dateText(ts) {
  const d = toDate(ts);
  return d ? d.toLocaleDateString('ar-SA-u-ca-gregory-nu-arab', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
}

export function setMsg(el, text, type) {
  el.textContent = text || '';
  el.className = 'form__msg' + (type ? ' ' + type : '');
}

export function downloadCSV(filename, rows) {
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n');
  const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: filename });
  document.body.append(a); a.click(); a.remove();
}

export function notConfiguredBox() {
  return h('div', { class: 'notice' },
    h('b', null, 'لم يُربط الموقع بقاعدة البيانات بعد.'),
    h('p', null, 'أضف إعدادات مشروع Firebase في الملف firebase-config.js لتفعيل التسجيل وتسجيل الدخول ولوحة التحكم. الخطوات مشروحة في ملف README.md.'));
}

// ---------- الباقات ----------
// limit: الحد الأعلى لطلاب المدرسة (Infinity = بلا حد). تُفعَّل الباقة يدوياً من لوحة الإدارة بعد الدفع.
export const PLANS = {
  trial: { name: 'التجربة المجانية', limit: 300 },
  teacher: { name: 'باقة المعلم', price: '٩٩ ريالاً سنوياً', limit: 60 },
  school: { name: 'باقة المدرسة', price: '١٢٠٠ ريال سنوياً', limit: 300 },
  premium: { name: 'المدرسة المتميزة', price: '٤ ريالات للطالب سنوياً (الحد الأدنى ٢٠٠٠ ريال)', limit: Infinity },
  enterprise: { name: 'باقة المؤسسات', price: 'حسب العدد', limit: Infinity }
};
export const PAID_PLANS = ['teacher', 'school', 'premium', 'enterprise'];
export const TRIAL_DAYS = 7;
// رقم التواصل للاشتراكات (واتساب)
export const WHATSAPP = 'https://wa.me/message/IODZFFM4UOT7K1';

// حالة اشتراك المدرسة. المدرسة التي لم تُحدَّد لها باقة بعد تبقى تعمل دون قيود.
export function planState(school) {
  if (!school || !school.plan) return { set: false, active: true, limit: Infinity, requested: school && school.requestedPlan };
  const P = PLANS[school.plan] || { name: school.plan, limit: Infinity };
  const until = toDate(school.planUntil);
  const days = until ? Math.ceil((until - Date.now()) / 864e5) : null;
  return { set: true, plan: school.plan, name: P.name, until, days, active: !until || days > 0, limit: P.limit, requested: school.requestedPlan };
}

// ---------- ربط ولي الأمر ----------
export const LINK_DAYS = 7;
const CODE_ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // دون 0/O و1/I/L
export const newLinkCode = () => Array.from(crypto.getRandomValues(new Uint32Array(8)), x => CODE_ALPH[x % CODE_ALPH.length]).join('');
export const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// يربط ولي الأمر الحالي بالطالب صاحب الرمز. يعيد { studentId, studentName } أو يرمي خطأً برسالة عربية.
export async function linkChild({ db, F, uid, name }, rawCode) {
  const code = normCode(rawCode);
  if (code.length < 8) throw new Error('الرمز يتكون من ٨ أحرف وأرقام. تأكد منه.');
  let snap;
  try { snap = await F.getDoc(F.doc(db, 'parentCodes', code)); } catch (e) { snap = null; }
  if (!snap || !snap.exists()) throw new Error('الرمز غير صحيح. اطلب من ابنك رمزاً جديداً من حسابه.');
  const c = snap.data();
  if (toDate(c.expiresAt) < new Date()) throw new Error('انتهت صلاحية الرمز. اطلب من ابنك رمزاً جديداً.');
  await F.setDoc(F.doc(db, 'parentLinks', `${uid}_${c.studentId}`), {
    parentId: uid, parentName: name || '', studentId: c.studentId, studentName: c.studentName || '', code, createdAt: F.serverTimestamp()
  });
  return { studentId: c.studentId, studentName: c.studentName };
}
