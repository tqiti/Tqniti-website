// تقدّم الطالب المشترك بين صفحة التدريب ولوحة التحكم:
// دفتر الأخطاء (أسئلة أخطأ فيها ولم يُجب عنها صحيحة بعد)، وسلسلة أيام تحدي ٥ دقائق.
import { questionMap, correctPos } from './exam-common.js?v=202612062052';

const ms = r => { const t = r.createdAt; return t && t.toDate ? t.toDate().getTime() : t instanceof Date ? t.getTime() : (typeof t === 'number' ? t : Date.now()); };

// آخر حالة لكل سؤال من النتائج المحفوظة: { qid: { ok, t } }
// - التدريب يحفظ wrong/right (معرّفات الأسئلة).
// - الاختبار الإلكتروني أو الورقي يحفظ answers، فتُقارن بمفتاح الاختبار إن كان متاحاً.
export function questionStates(results, tests = []) {
  const T = Object.fromEntries(tests.map(t => [t.id, t]));
  const st = {};
  const put = (q, ok, t) => { if (!st[q] || st[q].t <= t) st[q] = { ok, t }; };
  results.slice().sort((a, b) => ms(a) - ms(b)).forEach(r => {
    const t = ms(r);
    (r.wrong || []).forEach(q => put(q, false, t));
    (r.right || []).forEach(q => put(q, true, t));
    const test = r.testId && T[r.testId];
    if (test && Array.isArray(r.answers)) test.items.forEach((it, i) => put(it.q, r.answers[i] === correctPos(it), t));
  });
  return st;
}

// دمج حالتين (الأحدث يغلب)
export function mergeStates(a = {}, b = {}) {
  const out = { ...a };
  for (const [q, v] of Object.entries(b)) if (!out[q] || out[q].t <= v.t) out[q] = v;
  return out;
}

// قائمة الأخطاء: [{ id, subject, item, t }] الأحدث أولاً
export function mistakesOf(states, { subject, grade } = {}) {
  const Q = questionMap();
  return Object.entries(states).filter(([q, v]) => !v.ok && Q[q])
    .map(([q, v]) => ({ ...Q[q], t: v.t }))
    .filter(x => (!subject || x.subject === subject) && (!grade || x.item.g === Number(grade)))
    .sort((a, b) => b.t - a.t);
}

const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
// أيام أداء التحدي، والسلسلة المتصلة حتى اليوم (أو حتى أمس إن لم يؤدِّه اليوم بعد)
export function challengeStreak(results, extraDays = []) {
  const days = new Set([...results.filter(r => r.mode === 'challenge').map(r => dayKey(ms(r))), ...extraDays]);
  let n = 0, d = new Date();
  const today = days.has(dayKey(d));
  if (!today) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return { streak: n, today, days: days.size };
}
export { dayKey };
