// المستشار التربوي الذكي: يقرأ النتائج، ويحدد أسباب الضعف المحتملة بالأدلة، ويقترح إجراءات علاجية،
// ويُعد خطة تحسين لكل معلم. يعمل محلياً بقواعد تربوية في المتصفح، ويمكنه (إن فُعّل) طلب تحليل أعمق
// من نموذج Claude عبر خادم وسيط (ai-advisor/) يُرسَل إليه ملخص مجهول الهوية دون أسماء الطلاب.
import { h, fmt, GRADES, SUBJECTS } from './ui.js?v=202612031956';
import { questionMap, correctPos } from './exam-common.js?v=202612031956';
import { NOTES, ACTIONS } from './library-content.js?v=202612031956';
import { AI_ENDPOINT } from './ai-config.js?v=202612031956';

const BANK = window.NAFES_BANK || {};
const LEVELS = { k: 'معرفة', a: 'تطبيق', r: 'استدلال' };
const domName = (s, d) => (BANK[s] && BANK[s].domains[d] && BANK[s].domains[d].name) || d;
const pct = v => v && v.n ? Math.round(v.ok / v.n * 100) : null;
const taughtBy = (st, tid) => (st.teacherIds || []).includes(tid) || st.teacherId === tid;
const gradeOf = r => Number(r.studentGrade) || Number(r.gradeFilter) || 0;
const add = (o, k, v) => { o[k] = o[k] || { ok: 0, n: 0 }; o[k].ok += v.ok; o[k].n += v.n; };
const P = p => (p == null ? '—' : fmt(p + '٪'));
const CONF = { high: ['مرتفعة', 'badge--suspended'], mid: ['متوسطة', 'badge--mid'], low: ['منخفضة', 'badge--pending'] };

// ---------- التحليل ----------
export function analyze({ results, tests = [], students = [] }) {
  const n = results.length;
  const dom = {}, lev = {}, perStu = {};
  results.forEach(r => {
    Object.entries(r.byDomain || {}).forEach(([d, v]) => add(dom, d, v));
    Object.entries(r.byLevel || {}).forEach(([l, v]) => add(lev, l, v));
    (perStu[r.uid] = perStu[r.uid] || []).push(r.pct || 0);
  });
  const stuAvg = Object.values(perStu).map(a => a.reduce((x, y) => x + y, 0) / a.length);
  // تحليل الأسئلة: نسبة الصحيح والخيار الخاطئ الشائع
  const Q = questionMap(), testMap = Object.fromEntries(tests.map(t => [t.id, t]));
  const items = {};
  results.forEach(r => {
    const t = r.testId && testMap[r.testId];
    if (!t || !Array.isArray(r.answers)) return;
    t.items.forEach((it, i) => {
      const q = Q[it.q]; if (!q) return;
      const a = r.answers[i], s = items[it.q] = items[it.q] || { id: it.q, item: q.item, n: 0, ok: 0, wrong: {} };
      s.n++;
      if (a === correctPos(it)) s.ok++;
      else if (a >= 0) { const orig = it.o[a]; s.wrong[orig] = (s.wrong[orig] || 0) + 1; }
    });
  });
  const itemList = Object.values(items).filter(s => s.n >= 2).map(s => {
    const wrongTotal = s.n - s.ok, top = Object.entries(s.wrong).sort((a, b) => b[1] - a[1])[0];
    return { ...s, p: Math.round(s.ok / s.n * 100), trap: top && wrongTotal >= 2 && top[1] / wrongTotal >= 0.5 ? { text: s.item.o[top[0]], share: Math.round(top[1] / s.n * 100) } : null };
  });
  const assigned = tests.reduce((x, t) => x + (t.studentIds || []).length, 0);
  const graded = results.filter(r => r.testId && testMap[r.testId]).length;
  return {
    n, students: Object.keys(perStu).length, avg: n ? Math.round(results.reduce((x, r) => x + (r.pct || 0), 0) / n) : null,
    domains: Object.entries(dom).map(([d, v]) => ({ d, p: pct(v), n: v.n })).sort((a, b) => a.p - b.p),
    levels: Object.fromEntries(Object.entries(lev).map(([k, v]) => [k, pct(v)])),
    below60: stuAvg.filter(x => x < 60).length, spread: stuAvg.length ? Math.round(Math.max(...stuAvg) - Math.min(...stuAvg)) : 0,
    items: itemList, participation: assigned ? Math.round(graded / assigned * 100) : null, totalStudents: students.length
  };
}

// ---------- أسباب الضعف المحتملة (قواعد تربوية مبنية على الأدلة) ----------
export function diagnose(a, subject) {
  const causes = [];
  const L = a.levels, weak = a.domains.filter(x => x.p < 60 && x.n >= 3);
  if (a.n < 5) causes.push({ conf: 'low', title: 'البيانات ما زالت قليلة', evidence: fmt(`التحليل مبني على ${a.n} نتيجة فقط.`), why: 'كلما زادت الاختبارات المصحّحة صار التشخيص أدق. طبّق اختباراً تشخيصياً شاملاً من المكتبة.' });
  if (L.k != null && L.r != null && L.k - L.r >= 15) causes.push({ conf: L.k - L.r >= 25 ? 'high' : 'mid', title: 'ضعف في مهارات التفكير العليا (الاستدلال)', evidence: `إتقان أسئلة المعرفة ${P(L.k)} مقابل ${P(L.r)} في الاستدلال.`, why: 'الطلاب يتذكرون المعلومات لكنهم يتعثرون حين يُطلب منهم تحليل موقف جديد أو تبرير الحل؛ وهذا شائع حين يركّز التدريس على الحفظ والتمارين المباشرة.' });
  if (L.k != null && L.k < 60) causes.push({ conf: 'high', title: 'فجوات في المعارف والمهارات الأساسية', evidence: `إتقان أسئلة المعرفة نفسها ${P(L.k)}.`, why: 'ضعف المتطلبات السابقة يجعل بقية المهارات تتعثر؛ يحتاج الطلاب مراجعة الأساسيات قبل التقدّم.' });
  if (L.a != null && L.k != null && L.k - L.a >= 15) causes.push({ conf: 'mid', title: 'صعوبة نقل المعرفة إلى التطبيق', evidence: `المعرفة ${P(L.k)} والتطبيق ${P(L.a)}.`, why: 'يعرف الطلاب القاعدة لكن لا يحسنون توظيفها في مسائل لفظية أو مواقف حياتية.' });
  // الأخطاء المتكررة مجمّعة لكل معيار (حتى سؤالين دليلاً لكل معيار)
  const traps = a.items.filter(x => x.trap && x.p < 60).sort((x, y) => y.trap.share - x.trap.share);
  const byDom = {};
  traps.forEach(t => { (byDom[t.item.d] = byDom[t.item.d] || []).push(t); });
  Object.entries(byDom).slice(0, 3).forEach(([d, ts]) => causes.push({ conf: ts[0].trap.share >= 40 ? 'high' : 'mid', title: `مفهوم خاطئ شائع في «${domName(subject, d)}»`,
    evidence: ts.slice(0, 2).map(t => `في سؤال «${fmt(t.item.q)}» اختار ${P(t.trap.share)} من الطلاب «${fmt(t.trap.text)}» بدل «${fmt(t.item.o[0])}».`).join(' '),
    why: 'اتفاق كثير من الطلاب على الخيار الخاطئ نفسه يدل غالباً على فهم خاطئ مشترك، لا على التخمين.' + (ts.length > 2 ? fmt(` (ظهر النمط في ${ts.length} من الأسئلة.)`) : '') }));
  if (subject === 'reading') {
    const d = Object.fromEntries(a.domains.map(x => [x.d, x.p]));
    if (d.ret != null && d.inf != null && d.ret - d.inf >= 15) causes.push({ conf: 'mid', title: 'قراءة حرفية سطحية', evidence: `الاسترجاع ${P(d.ret)} والاستنتاج ${P(d.inf)}.`, why: 'يجد الطلاب المعلومة المكتوبة صراحة، لكن لا يقرؤون ما بين السطور.' });
    if (d.voc != null && d.voc < 60) causes.push({ conf: 'mid', title: 'محدودية الحصيلة اللغوية', evidence: `المفردات والتراكيب ${P(d.voc)}.`, why: 'ضعف المفردات يضعف فهم النص كله؛ ويرتبط بقلة القراءة الحرة.' });
  }
  if (a.participation != null && a.participation < 70) causes.push({ conf: 'mid', title: 'استكمال التقويم منخفض', evidence: `صُحّح ${P(a.participation)} فقط من الأوراق المكلّف بها الطلاب.`, why: 'غياب جزء من النتائج يضعف دقة الصورة، وقد يعني ضعف متابعة الطلاب غير المنجزين.' });
  if (a.students >= 4 && a.spread >= 45 && a.below60 >= 2) causes.push({ conf: 'mid', title: 'تفاوت كبير بين الطلاب', evidence: fmt(`الفرق بين أعلى متوسط وأدناه ${a.spread} درجة، و${a.below60} من الطلاب دون ٦٠٪.`), why: 'الشرح الموحّد لا يناسب الجميع؛ يحتاج الصف تدريساً متمايزاً ومجموعات دعم.' });
  if (weak.length && !causes.some(c => /مفهوم خاطئ/.test(c.title))) causes.push({ conf: 'mid', title: `ضعف عام في معيار «${domName(subject, weak[0].d)}»`, evidence: `نسبة الإتقان ${P(weak[0].p)}.`, why: NOTES[subject] && NOTES[subject][weak[0].d] ? 'من الأخطاء الشائعة في هذا المعيار: ' + NOTES[subject][weak[0].d].mistakes.slice(0, 2).join('، ') + '.' : '' });
  const order = { high: 0, mid: 1, low: 2 };
  return causes.sort((x, y) => order[x.conf] - order[y.conf]);
}

// ---------- الإجراءات العلاجية ----------
export function recommend(a, subject, grade, causes) {
  const acts = [];
  a.domains.filter(x => x.p < 80).slice(0, 3).forEach((x, i) => acts.push({
    pri: i === 0 && x.p < 60 ? 'عاجل' : 'مهم', title: `علاج معيار «${domName(subject, x.d)}» (${P(x.p)})`,
    detail: (ACTIONS[subject] && ACTIONS[subject][x.d]) || '', domain: x.d,
    links: [[`library.html#notes`, '📘 مذكرة المعيار'], ['library.html#worksheets', '📝 أوراق عمل'], ['library.html#diagnostic', '🩺 اختبار تشخيصي']]
  }));
  if (causes.some(c => /الاستدلال/.test(c.title))) acts.push({ pri: 'مهم', title: 'تنمية التفكير والاستدلال', detail: 'خصّص ١٠ دقائق في كل حصة لسؤال مفتوح يُطلب فيه تبرير الإجابة، واستخدم استراتيجية «فكّر – زاوج – شارك»، وقدّم أسئلة نافس من مستوى الاستدلال في المراجعة.', links: [['library.html#kits', '🎒 الحقائب التدريبية']] });
  if (causes.some(c => /مفهوم خاطئ/.test(c.title))) acts.push({ pri: 'عاجل', title: 'تصحيح المفاهيم الخاطئة الشائعة', detail: 'اعرض السؤال والخيار الخاطئ الشائع على الصف، وناقش لماذا يبدو مقنعاً ولماذا هو خطأ، ثم أعطِ سؤالين مشابهين للتحقق.', links: [] });
  if (causes.some(c => /الأساسية/.test(c.title))) acts.push({ pri: 'عاجل', title: 'برنامج مراجعة للمتطلبات السابقة', detail: 'مراجعة يومية قصيرة (١٠ دقائق) للمهارات الأساسية لمدة أسبوعين، مع لعبة «تحدي الدقيقة» أو «سباق الحساب الذهني» للتثبيت.', links: [['library.html#games', '🎮 الألعاب التعليمية']] });
  if (causes.some(c => /تفاوت/.test(c.title))) acts.push({ pri: 'مهم', title: 'تدريس متمايز ومجموعات دعم', detail: 'قسّم الطلاب إلى مجموعات حسب المعيار الضعيف، وأعطِ كل مجموعة اختباراً علاجياً قصيراً من لوحة التحكم.', links: [] });
  if (causes.some(c => /استكمال/.test(c.title))) acts.push({ pri: 'مهم', title: 'رفع نسبة استكمال التقويم', detail: 'تابع الطلاب الذين لم يحلّوا الاختبارات، واستخدم التصحيح بالدفعة لاعتماد أوراق الفصل كاملة.', links: [] });
  if (subject === 'reading' && causes.some(c => /الحصيلة|سطحية/.test(c.title))) acts.push({ pri: 'مهم', title: 'برنامج القراءة اليومية', detail: 'قراءة حرة ١٥ دقيقة يومياً مع سؤال استنتاج واحد بعد كل نص، وإشراك أولياء الأمور في المتابعة من حساباتهم.', links: [['library.html#kits/reading-strategies', '🎒 حقيبة استراتيجيات القراءة']] });
  return acts;
}

// خطة تحسين جاهزة (تُفتح في نموذج الخطة بالمكتبة)
export function planRows(a) {
  return a.domains.filter(x => x.p < 80).map(x => ({ d: x.d, pct: x.p }));
}
function openPlan({ subject, grade, rows, school, by }) {
  try { sessionStorage.setItem('mt-plan', JSON.stringify({ subject, grade, school, by, rows })); } catch (e) { /* غير متاح */ }
  window.open('library.html#improve', '_blank');
}

// ملخص مجهول الهوية يُرسل للتحليل بالذكاء الاصطناعي (لا أسماء طلاب)
export function aiSummary({ subject, grade, scope, overall, teacherStats }) {
  return {
    scope, subject: SUBJECTS[subject], grade: GRADES[grade],
    overall: {
      results: overall.n, students: overall.students, average: overall.avg, studentsBelow60: overall.below60, participation: overall.participation,
      standards: overall.domains.map(x => ({ standard: domName(subject, x.d), mastery: x.p, answers: x.n })),
      cognitiveLevels: Object.fromEntries(Object.entries(overall.levels).map(([k, v]) => [LEVELS[k], v])),
      hardestQuestions: overall.items.filter(x => x.p < 60).sort((x, y) => x.p - y.p).slice(0, 8).map(x => ({ question: x.item.q, standard: domName(subject, x.item.d), level: LEVELS[x.item.l], correct: x.item.o[0], percentCorrect: x.p, commonWrongAnswer: x.trap ? x.trap.text : null, commonWrongShare: x.trap ? x.trap.share : null }))
    },
    teachers: teacherStats.map(t => ({ teacher: t.name, students: t.a.students, results: t.a.n, average: t.a.avg, weakestStandards: t.a.domains.slice(0, 3).map(x => ({ standard: domName(subject, x.d), mastery: x.p })), cognitiveLevels: Object.fromEntries(Object.entries(t.a.levels).map(([k, v]) => [LEVELS[k], v])) }))
  };
}

// ---------- الواجهة ----------
export function advisorPanel({ scope, me, results, students, teachers = [], tests = [], schoolName = '', onRemedial = null, getToken = null }) {
  const subjects = Object.keys(SUBJECTS).filter(s => results.some(r => r.subject === s));
  const wrap = h('section', { class: 'panel advisor' });
  const title = h('div', { class: 'panel__head' }, h('h2', null, '🤖 المستشار التربوي الذكي'),
    h('span', { class: 'muted' }, scope === 'school' ? 'يقرأ نتائج المدرسة ويقترح خطة لكل معلم' : 'يقرأ نتائج طلابك ويقترح خطتك'));
  if (!subjects.length) { wrap.append(title, h('p', { class: 'empty' }, 'يبدأ المستشار عمله بعد تصحيح أول اختبار.')); return wrap; }
  const subj = h('select', { 'aria-label': 'المادة', id: 'advSubject' }, subjects.map(s => h('option', { value: s, selected: scope === 'teacher' && s === me.subject }, SUBJECTS[s])));
  const grade = h('select', { 'aria-label': 'الصف', id: 'advGrade' });
  const body = h('div', { class: 'advisor__body' });
  const fillGrades = () => {
    const gs = [...new Set(results.filter(r => r.subject === subj.value).map(gradeOf))].filter(g => GRADES[g]).sort((a, b) => a - b);
    grade.replaceChildren(...gs.map(g => h('option', { value: String(g) }, 'الصف ' + GRADES[g])));
  };
  const run = () => {
    const s = subj.value, g = Number(grade.value);
    const rs = results.filter(r => r.subject === s && gradeOf(r) === g);
    const overall = analyze({ results: rs, tests: tests.filter(t => t.subject === s), students });
    const causes = diagnose(overall, s);
    // الطلاب دون ٦٠٪ في كل معيار (لتوجيه الاختبار العلاجي إليهم فقط)
    const weakIds = d => { const t = {}; rs.forEach(r => { const v = (r.byDomain || {})[d]; if (v) add(t, r.uid, v); }); return Object.entries(t).filter(([, v]) => v.n && v.ok / v.n < 0.6).map(([u]) => u); };
    const acts = recommend(overall, s, g, causes);
    // لكل معلم: نتائج طلابه في هذه المادة والصف، أو نتائج اختباراته
    const tlist = scope === 'school' ? teachers.filter(t => t.status === 'active' && (!t.subject || t.subject === s)) : [{ id: me.uid, name: me.name, subject: s }];
    const teacherStats = tlist.map(t => {
      const ids = new Set(students.filter(st => taughtBy(st, t.id)).map(st => st.id));
      const trs = rs.filter(r => ids.has(r.uid) || r.teacherId === t.id);
      return { id: t.id, name: t.name, a: analyze({ results: trs, tests: tests.filter(x => x.ownerId === t.id), students: [...ids] }) };
    }).filter(t => t.a.n);
    const conf = c => h('span', { class: 'badge ' + CONF[c][1] }, 'الاحتمال: ' + CONF[c][0]);
    body.replaceChildren(
      h('div', { class: 'advisor__sum' },
        h('div', null, h('b', null, P(overall.avg)), h('span', null, 'متوسط النتائج')),
        h('div', null, h('b', null, fmt(overall.n)), h('span', null, 'نتيجة محلّلة')),
        h('div', null, h('b', null, fmt(overall.below60)), h('span', null, 'طلاب دون ٦٠٪')),
        h('div', null, h('b', null, overall.domains.length ? domName(s, overall.domains[0].d) : '—'), h('span', null, 'أضعف معيار'))),
      h('h3', null, '🔍 أسباب الضعف المحتملة'),
      causes.length ? h('div', { class: 'advisor__cards' }, causes.map(c => h('article', { class: 'advisor__card' },
        h('div', { class: 'advisor__card-head' }, h('b', null, c.title), conf(c.conf)),
        h('p', { class: 'advisor__ev' }, '📊 ', c.evidence), c.why ? h('p', { class: 'muted' }, c.why) : null)))
        : h('p', { class: 'ok' }, 'لا تظهر أسباب ضعف واضحة؛ النتائج جيدة. حافظ على المراجعة الدورية.'),
      h('h3', null, '💊 الإجراءات العلاجية المقترحة'),
      h('ol', { class: 'advisor__acts' }, acts.map(x => h('li', null,
        h('div', null, h('span', { class: 'badge ' + (x.pri === 'عاجل' ? 'badge--suspended' : 'badge--mid') }, x.pri), ' ', h('b', null, x.title)),
        x.detail ? h('p', null, x.detail) : null,
        h('div', { class: 'row-actions' }, ...x.links.map(([href, t]) => h('a', { class: 'btn btn--xs btn--ghost', href, target: '_blank' }, t)),
          onRemedial && x.domain ? h('button', { type: 'button', class: 'btn btn--xs btn--primary', onclick: () => onRemedial({ subject: s, grade: g, domain: x.domain, studentIds: weakIds(x.domain) }) }, '🎯 اختبار علاجي') : null)))),
      h('h3', null, scope === 'school' ? '📋 خطط التحسين لكل معلم' : '📋 خطة التحسين'),
      teacherStats.length ? h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, ...['المعلم', 'متوسط طلابه', 'المعايير التي تحتاج تحسيناً', 'المستوى الأضعف', ''].map(t => h('th', null, t)))),
        h('tbody', null, teacherStats.map(t => {
          const rows = planRows(t.a), lv = Object.entries(t.a.levels).sort((x, y) => x[1] - y[1])[0];
          return h('tr', null,
            h('td', null, t.name), h('td', null, P(t.a.avg)),
            h('td', null, rows.length ? rows.map(r => `${domName(s, r.d)} ${P(r.pct)}`).join('، ') : h('span', { class: 'ok' }, 'كل المعايير متقنة')),
            h('td', null, lv ? `${LEVELS[lv[0]]} ${P(lv[1])}` : '—'),
            h('td', null, h('button', { type: 'button', class: 'btn btn--xs btn--primary', onclick: () => openPlan({ subject: s, grade: g, rows: rows.length ? rows : planRows(overall), school: schoolName, by: t.name }) }, '📋 فتح خطته')));
        })))) : h('p', { class: 'muted' }, scope === 'school' ? 'لا توجد نتائج مرتبطة بمعلمين في هذه المادة والصف بعد. اربط المعلمين بطلابهم من قسم «المعلمون».' : 'لا توجد نتائج لطلابك في هذه المادة والصف بعد.'),
      aiBox(s, g, overall, teacherStats));
  };
  // ---------- التحليل الأعمق بالذكاء الاصطناعي (اختياري) ----------
  const aiBox = (s, g, overall, teacherStats) => {
    const box = h('div', { class: 'advisor__ai' });
    if (!AI_ENDPOINT || !getToken) {
      box.append(h('p', { class: 'muted' }, '✨ التحليل الأعمق بالذكاء الاصطناعي غير مفعّل بعد في هذه المنصة. التحليل أعلاه يعمل دونه.'));
      return box;
    }
    const btn = h('button', { type: 'button', class: 'btn btn--primary', id: 'advAi' }, '✨ تحليل أعمق بالذكاء الاصطناعي');
    const out = h('div');
    btn.addEventListener('click', async () => {
      btn.disabled = true; out.replaceChildren(h('p', { class: 'muted' }, '⏳ يحلل المستشار النتائج… قد يستغرق ذلك دقيقة.'));
      try {
        const res = await fetch(AI_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await getToken() },
          body: JSON.stringify(aiSummary({ subject: s, grade: g, scope, overall, teacherStats })) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'تعذّر الحصول على التحليل.');
        out.replaceChildren(renderAI(data, s, g));
      } catch (e) { console.error(e); out.replaceChildren(h('p', { class: 'err' }, '⚠️ ' + e.message)); }
      btn.disabled = false;
    });
    box.append(h('p', { class: 'muted' }, 'يُرسل ملخص مجهول الهوية (نسب الإتقان والأسئلة الأصعب وأسماء المعلمين، دون أسماء الطلاب) إلى نموذج Claude ليقدّم قراءة تربوية أعمق وخطة مفصّلة لكل معلم.'), btn, out);
    return box;
  };
  const renderAI = (d, s, g) => h('div', { class: 'advisor__ai-out' },
    h('h3', null, '✨ قراءة المستشار بالذكاء الاصطناعي'),
    d.summary ? h('p', null, d.summary) : null,
    (d.causes || []).length ? h('div', { class: 'advisor__cards' }, d.causes.map(c => h('article', { class: 'advisor__card' },
      h('div', { class: 'advisor__card-head' }, h('b', null, c.title), c.likelihood && CONF[c.likelihood] ? h('span', { class: 'badge ' + CONF[c.likelihood][1] }, 'الاحتمال: ' + CONF[c.likelihood][0]) : null),
      c.evidence ? h('p', { class: 'advisor__ev' }, '📊 ', c.evidence) : null))) : null,
    (d.actions || []).length ? h('ol', { class: 'advisor__acts' }, d.actions.map(x => h('li', null, h('b', null, x.title), x.detail ? h('p', null, x.detail) : null, x.timeframe ? h('small', { class: 'muted' }, '⏱ ' + x.timeframe) : null))) : null,
    ...(d.teacher_plans || []).map(tp => h('details', { class: 'advisor__plan' },
      h('summary', null, `📋 خطة ${tp.teacher}${tp.focus ? ' — ' + tp.focus : ''}`),
      h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, ...['المعيار', 'الهدف', 'الإجراءات', 'مؤشر التحقق', 'المدة'].map(t => h('th', null, t)))),
        h('tbody', null, (tp.rows || []).map(r => h('tr', null, h('td', null, r.standard), h('td', null, r.target), h('td', null, r.actions), h('td', null, r.kpi), h('td', null, r.timeframe)))))))),
    h('p', { class: 'muted' }, 'تحليل آلي استرشادي؛ راجعه بخبرتك التربوية قبل اعتماده.'));
  subj.addEventListener('change', () => { fillGrades(); run(); });
  grade.addEventListener('change', run);
  fillGrades(); run();
  wrap.append(title, h('div', { class: 'advisor__bar' }, h('label', null, 'المادة ', subj), h('label', null, 'الصف ', grade),
    h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => printAdvisor(wrap) }, '🖨 طباعة التقرير')), body);
  return wrap;
}

function printAdvisor(node) {
  document.getElementById('printArea')?.remove();
  const area = h('div', { id: 'printArea', class: 'report' }, node.cloneNode(true));
  area.querySelectorAll('button, select, .advisor__ai').forEach(x => x.remove());
  document.body.append(area); document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); area.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 50);
}
