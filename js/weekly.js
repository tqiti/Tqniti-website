// التقرير الأسبوعي للأسرة: نشاط الطالب في آخر ٧ أيام مقارنة بالأسبوع السابق،
// ونقاط القوة والمهارات التي تحتاج إلى دعم، وتدريبات منزلية مقترحة بروابط مباشرة.
// يُطبع أو يُرسل عبر واتساب. يعتمد على نتائج الطالب فقط، فيعمل لولي الأمر والمعلم والمدرسة والطالب.
import { h, fmt, qN, GRADES, SUBJECTS, toDate, dateText } from './ui.js?v=202612112056';
import { questionStates, mistakesOf, challengeStreak } from './progress.js?v=202612112056';

const DAY = 864e5;
const BANK = () => window.NAFES_BANK || {};
const pctText = p => p == null ? '—' : fmt(p + '%');
const avg = rs => rs.length ? Math.round(rs.reduce((s, r) => s + (r.pct || 0), 0) / rs.length) : null;
const domName = (s, d) => (BANK()[s] && BANK()[s].domains[d] && BANK()[s].domains[d].name) || d;
const MODE = { challenge: 'تحدي ٥ دقائق', adaptive: 'اختبار تكيفي', mistakes: 'دفتر الأخطاء', mock: 'اختبار محاكي' };
const kind = r => r.testId ? (r.source === 'paper' ? 'اختبار ورقي' : 'اختبار من المعلم') : (MODE[r.mode] || 'تدريب ذاتي');
const minutes = rs => Math.round(rs.reduce((s, r) => s + (r.durationSec || 0), 0) / 60);
const dayCount = n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n % 100 >= 3 && n % 100 <= 10 ? fmt(n) + ' أيام' : fmt(n) + ' يوماً';
const siteUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '');

function domainStats(rs) {
  const out = [];
  for (const s of Object.keys(SUBJECTS)) {
    const dom = {};
    rs.filter(r => r.subject === s).forEach(r => Object.entries(r.byDomain || {}).forEach(([d, v]) => {
      dom[d] = dom[d] || { ok: 0, n: 0 }; dom[d].ok += v.ok; dom[d].n += v.n;
    }));
    Object.entries(dom).forEach(([d, v]) => { if (v.n) out.push({ s, d, n: v.n, p: Math.round(v.ok / v.n * 100) }); });
  }
  return out;
}

// يبني بيانات التقرير (تُستخدم في العرض وفي نص واتساب والاختبارات)
export function weeklyData(student, results, { now = Date.now() } = {}) {
  const t = r => (toDate(r.createdAt) || new Date(0)).getTime();
  const week = results.filter(r => now - t(r) < 7 * DAY);
  const prev = results.filter(r => now - t(r) >= 7 * DAY && now - t(r) < 14 * DAY);
  // المعايير: نتائج الأسبوع، وإن كانت قليلة فآخر ٣٠ يوماً
  const recent = week.length >= 2 ? week : results.filter(r => now - t(r) < 30 * DAY);
  const doms = domainStats(recent).filter(x => x.n >= 2);
  const weak = doms.filter(x => x.p < 60).sort((a, b) => a.p - b.p).slice(0, 3);
  const strong = doms.filter(x => x.p >= 80).sort((a, b) => b.p - a.p).slice(0, 3);
  const mistakes = mistakesOf(questionStates(results)).length;
  const st = challengeStreak(results);
  const days = new Set(week.map(r => new Date(t(r)).toDateString())).size;
  const grade = GRADES[student.grade] ? student.grade : null;
  return {
    from: new Date(now - 6 * DAY), to: new Date(now), week, prev, weak, strong, mistakes, streak: st.streak, days, grade,
    avg: avg(week), prevAvg: avg(prev), minutes: minutes(week),
    bySubject: Object.keys(SUBJECTS).map(s => ({ s, rs: week.filter(r => r.subject === s) })).filter(x => x.rs.length).map(x => ({ s: x.s, n: x.rs.length, p: avg(x.rs) }))
  };
}

// خطة التدريب المنزلي للأسبوع القادم
function plan(D) {
  const g = D.grade ? `&g=${D.grade}` : '';
  const items = D.weak.map(w => {
    const OC = window.NAFES_OUTCOMES;
    const skills = OC && D.grade && OC.forDomain ? OC.forDomain(w.s, D.grade, w.d).flatMap(o => o.skills).slice(0, 2) : [];
    return { text: `تدرّب ١٥ دقيقة على «${domName(w.s, w.d)}» في ${SUBJECTS[w.s]} (نسبته ${pctText(w.p)})`, skills,
      href: `index.html?mode=mock&s=${w.s}${g}&d=${w.d}#practice` };
  });
  if (D.mistakes) items.push({ text: `أعد حل الأسئلة المحفوظة في دفتر الأخطاء (${qN(D.mistakes)})`, href: 'index.html?mode=mistakes#practice' });
  items.push({ text: 'أدِّ تحدي ٥ دقائق يومياً لتبني سلسلة متصلة', href: `index.html?mode=challenge${D.weak[0] ? '&s=' + D.weak[0].s : ''}${g}#practice` });
  if (!D.weak.length) items.push({ text: 'أدِّ اختباراً تكيفياً لتعرف مستواك وتتحدى أسئلة أصعب', href: `index.html?mode=adaptive${g}#practice` });
  return items.slice(0, 5);
}

function trend(a, b) {
  if (a == null || b == null) return null;
  const d = a - b;
  return d > 0 ? { cls: 'ok', t: `↑ ${fmt(d)} نقطة عن الأسبوع السابق` } : d < 0 ? { cls: 'err', t: `↓ ${fmt(-d)} نقطة عن الأسبوع السابق` } : { cls: 'muted', t: 'مثل الأسبوع السابق' };
}

export function weeklyText(student, D) {
  const lines = [
    `📅 التقرير الأسبوعي — ${student.name}`,
    `من ${dateText(D.from)} إلى ${dateText(D.to)}`,
    D.week.length ? `• التدريبات: ${fmt(D.week.length)} في ${dayCount(D.days)} (${fmt(D.minutes)} دقيقة)` : '• لم يتدرّب هذا الأسبوع.',
    D.avg != null ? `• المتوسط: ${pctText(D.avg)}` + (trend(D.avg, D.prevAvg) ? ` (${trend(D.avg, D.prevAvg).t})` : '') : null,
    D.streak ? `• سلسلة التحدي اليومي: ${dayCount(D.streak)}` : null,
    D.strong.length ? `• نقاط القوة: ${D.strong.map(x => domName(x.s, x.d)).join('، ')}` : null,
    D.weak.length ? `• يحتاج دعماً في: ${D.weak.map(x => `${domName(x.s, x.d)} ${pctText(x.p)}`).join('، ')}` : null,
    D.mistakes ? `• في دفتر الأخطاء: ${qN(D.mistakes)}` : null,
    '',
    'التدريب المقترح هذا الأسبوع:',
    ...plan(D).map((p, i) => `${fmt(i + 1)}. ${p.text}`),
    '',
    `معيار التفوق: ${siteUrl()}`
  ];
  return lines.filter(x => x != null).join('\n');
}

export function weeklyContent(student, results, { schoolName = '' } = {}) {
  const D = weeklyData(student, results);
  const tr = trend(D.avg, D.prevAvg);
  const card = (icon, label, value, sub) => h('div', { class: 'stat-card' }, h('span', { class: 'stat-card__icon' }, icon),
    h('div', null, h('strong', null, value), h('span', null, label), sub ? h('small', { class: 'weekly__sub ' + sub.cls }, sub.t) : null));
  return h('div', { class: 'report weekly' },
    h('h2', null, `📅 التقرير الأسبوعي — ${student.name}`),
    h('p', { class: 'muted' }, [GRADES[student.grade] ? 'الصف ' + GRADES[student.grade] : '', schoolName, `من ${dateText(D.from)} إلى ${dateText(D.to)}`].filter(Boolean).join(' · ')),
    h('div', { class: 'stat-cards' },
      card('📝', 'تدريبات هذا الأسبوع', fmt(D.week.length), { cls: 'muted', t: `الأسبوع السابق: ${fmt(D.prev.length)}` }),
      card('📊', 'متوسط الأسبوع', pctText(D.avg), tr),
      card('⏱', 'دقائق التدريب', fmt(D.minutes), { cls: 'muted', t: `في ${dayCount(D.days)}` }),
      card('🔥', 'سلسلة التحدي اليومي', dayCount(D.streak)),
      card('📒', 'في دفتر الأخطاء', qN(D.mistakes))),
    !D.week.length ? h('div', { class: 'notice notice--warn' }, h('b', null, 'لم يتدرّب هذا الأسبوع.'), h('p', null, 'عشر دقائق يومياً تصنع فرقاً كبيراً. ابدأ بتحدي ٥ دقائق من الخطة أدناه.')) : null,
    D.bySubject.length ? h('div', null, h('h3', null, 'الأداء حسب المادة هذا الأسبوع'),
      h('ul', { class: 'weekly__subj' }, D.bySubject.map(x => h('li', null, h('b', null, SUBJECTS[x.s]), ` — ${fmt(x.n)} تدريب، المتوسط `, h('b', { class: x.p >= 80 ? 'ok' : x.p >= 60 ? 'mid' : 'err' }, pctText(x.p)))))) : null,
    h('div', { class: 'weekly__cols' },
      h('div', { class: 'notice notice--ok' }, h('b', null, '🌟 نقاط القوة'),
        D.strong.length ? h('ul', null, D.strong.map(x => h('li', null, `${domName(x.s, x.d)} (${SUBJECTS[x.s]}) ${pctText(x.p)}`))) : h('p', null, 'تظهر بعد تدريبات أكثر.')),
      h('div', { class: 'notice notice--warn' }, h('b', null, '🎯 يحتاج إلى دعم'),
        D.weak.length ? h('ul', null, D.weak.map(x => h('li', null, `${domName(x.s, x.d)} (${SUBJECTS[x.s]}) ${pctText(x.p)}`))) : h('p', null, 'لا توجد معايير دون ٦٠٪. أحسنت!'))),
    h('h3', null, '🏠 التدريب المنزلي المقترح هذا الأسبوع'),
    h('ol', { class: 'weekly__plan' }, plan(D).map(p => h('li', null,
      h('a', { href: p.href, target: '_blank', rel: 'noopener' }, p.text),
      p.skills && p.skills.length ? h('ul', { class: 'weekly__skills' }, p.skills.map(s => h('li', null, s))) : null))),
    h('p', { class: 'muted weekly__tip' }, '💡 للأسرة: اجلس مع ابنك ١٠ دقائق، واسأله عن سؤال أخطأ فيه وكيف صحّحه؛ الحديث عن الخطأ يثبّت التعلّم أكثر من حل أسئلة جديدة.'),
    D.week.length ? h('details', { class: 'weekly__log' }, h('summary', null, 'تفاصيل تدريبات الأسبوع'),
      h('ul', null, D.week.map(r => h('li', null, `${dateText(r.createdAt)} — ${SUBJECTS[r.subject] || ''} · ${kind(r)} · `, h('b', null, pctText(r.pct)))))) : null);
}

function print(content) {
  document.getElementById('printArea')?.remove();
  const area = h('div', { id: 'printArea', class: 'report' }, content.cloneNode(true));
  area.querySelectorAll('details').forEach(d => { d.open = true; });
  document.body.append(area);
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); area.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 50);
}

export function weeklyDialog(student, results, opts = {}) {
  const content = weeklyContent(student, results, opts);
  const text = weeklyText(student, weeklyData(student, results));
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); msg.textContent = '✔ نُسخ نص التقرير.'; msg.className = 'form__msg ok'; }
    catch (e) { msg.textContent = 'تعذّر النسخ؛ استخدم زر واتساب.'; msg.className = 'form__msg err'; }
  };
  const dlg = h('dialog', { class: 'dlg dlg--wide', id: 'weeklyDlg' }, content, msg,
    h('div', { class: 'add-form__actions' },
      h('a', { class: 'btn btn--wa', href: 'https://wa.me/?text=' + encodeURIComponent(text), target: '_blank', rel: 'noopener' }, '📲 إرسال عبر واتساب'),
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: copy }, 'نسخ النص'),
      h('button', { type: 'button', class: 'btn btn--primary', onclick: () => print(content) }, '🖨 طباعة'),
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => dlg.close() }, 'إغلاق')));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}
