// غرفة قيادة نواتج التعلم: لوحة مدير المدرسة. تعرض وضع المدرسة كاملاً من أول نظرة:
// مؤشرات رئيسية، والإتقان حسب المادة، وتطور الأداء خلال العام، وخريطة الصفوف والمواد، وتوصيات ذكية للمدير.
import { h, fmt, GRADES, SUBJECTS, toDate, dateText, sN } from './ui.js?v=202612121833';

const DAY = 864e5;
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const mean = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
const P = p => (p == null ? '—' : fmt(p + '٪'));
const taughtBy = (st, tid) => (st.teacherIds || []).includes(tid) || st.teacherId === tid;
const gradeOf = r => Number(r.studentGrade) || Number(r.gradeFilter) || 0;
const sev = p => p == null ? 'none' : p >= 80 ? 'good' : p >= 60 ? 'warn' : 'bad';
const SEV_TXT = { good: '✓ متقن', warn: '◐ متوسط', bad: '⚠ يحتاج دعماً', none: '' };

// بداية العام الدراسي: ١ أغسطس
const yearStart = now => new Date(now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1, 7, 1);

export function commandRoom({ me, members, results, tests = [], onReport, onOpenAdvisor, scrollTo }) {
  const now = new Date();
  const teachers = members.filter(m => m.role === 'teacher');
  const students = members.filter(m => m.role === 'student');
  const node = h('section', { class: 'cr', 'aria-label': 'غرفة قيادة نواتج التعلم' });
  const periodSel = h('select', { 'aria-label': 'الفترة', id: 'crPeriod' },
    h('option', { value: '30' }, 'آخر ٣٠ يوماً'), h('option', { value: '90' }, 'آخر ٩٠ يوماً'), h('option', { value: 'year' }, 'العام الدراسي'));
  const body = h('div', { class: 'cr__body' });
  node.append(
    h('header', { class: 'cr__head' },
      h('div', null, h('small', null, 'معيار التفوق | غرفة القيادة'), h('h2', null, 'غرفة قيادة نواتج التعلم'),
        h('p', null, `${me.schoolName || ''} · ${dateText(now)}`)),
      h('label', { class: 'cr__period' }, 'الفترة ', periodSel)),
    body);

  const draw = () => {
    const v = periodSel.value;
    const from = v === 'year' ? yearStart(now) : new Date(now - Number(v) * DAY);
    const span = now - from, prevFrom = new Date(from - span);
    const at = r => toDate(r.createdAt) || now;
    const cur = results.filter(r => at(r) >= from), prev = results.filter(r => at(r) >= prevFrom && at(r) < from);
    const base = cur.length ? cur : results; // إن لم توجد نتائج في الفترة نعرض الكل مع تنبيه
    // ---------- المؤشرات ----------
    const readiness = mean(base.map(r => r.pct || 0));
    const prevAvg = mean(prev.map(r => r.pct || 0));
    const delta = cur.length && prevAvg != null ? readiness - prevAvg : null;
    const activeIds = new Set(cur.map(r => r.uid));
    const activeStudents = students.filter(s => activeIds.has(s.id)).length;
    const teacherIds = new Set(teachers.map(t => t.id));
    const tTests = tests.filter(t => teacherIds.has(t.ownerId) && (toDate(t.createdAt) || now) >= from);
    const assigned = tTests.reduce((n, t) => n + (t.studentIds || []).length, 0);
    const graded = results.filter(r => r.testId && tTests.some(t => t.id === r.testId)).length;
    const completion = assigned ? Math.round(graded / assigned * 100) : null;
    const byStu = {};
    base.forEach(r => { (byStu[r.uid] = byStu[r.uid] || []).push(r.pct || 0); });
    const stuAvg = Object.entries(byStu).map(([uid, a]) => ({ uid, avg: mean(a), st: students.find(s => s.id === uid) })).filter(x => x.st);
    const needs = stuAvg.filter(x => x.avg < 60).sort((a, b) => a.avg - b.avg);

    const tile = (label, value, sub, opts = {}) => h(opts.onclick ? 'button' : 'div', { type: opts.onclick ? 'button' : null, class: 'cr__tile' + (opts.hero ? ' cr__tile--hero' : '') + (opts.alert ? ' cr__tile--alert' : ''), onclick: opts.onclick || null, title: opts.title || '' },
      h('span', { class: 'cr__label' }, label), h('b', { class: 'cr__value' }, value), sub ? h('span', { class: 'cr__sub' }, sub) : null);
    const deltaEl = delta == null ? h('span', { class: 'muted' }, cur.length ? 'لا توجد بيانات للفترة السابقة للمقارنة' : 'لا نتائج في هذه الفترة؛ يُعرض كل ما سبق')
      : h('span', { class: 'cr__delta ' + (delta >= 0 ? 'up' : 'down') }, (delta >= 0 ? '↑ تحسن بمقدار ' : '↓ تراجع بمقدار ') + fmt(Math.abs(delta)) + ' نقطة');

    // ---------- الإتقان حسب المادة (قائمة مقاييس) ----------
    const subj = Object.keys(SUBJECTS).map(s => ({ s, p: mean(base.filter(r => r.subject === s).map(r => r.pct || 0)), n: base.filter(r => r.subject === s).length })).filter(x => x.n);
    const meters = h('div', { class: 'cr__meters' }, subj.length ? subj.map(x => h('div', { class: 'cr__meter', tabindex: 0, title: fmt(`${SUBJECTS[x.s]}: ${x.p}% من ${x.n} نتيجة`) },
      h('span', { class: 'cr__mname' }, SUBJECTS[x.s]),
      h('span', { class: 'cr__track' }, h('span', { class: 'cr__fill cr__fill--' + sev(x.p), style: `width:${Math.max(x.p, 2)}%` })),
      h('b', { class: 'cr__mval' }, P(x.p)), h('small', { class: 'cr__msev cr__msev--' + sev(x.p) }, SEV_TXT[sev(x.p)]))) : [h('p', { class: 'empty' }, 'لا توجد نتائج بعد.')]);

    // ---------- تطور الأداء خلال العام (خط) ----------
    const ys = yearStart(now), months = [];
    for (let d = new Date(ys); d <= now; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(d);
    const series = months.map(m => {
      const end = new Date(m.getFullYear(), m.getMonth() + 1, 1);
      const rs = results.filter(r => { const t = at(r); return t >= m && t < end; });
      return { label: MONTHS[m.getMonth()], p: mean(rs.map(r => r.pct || 0)), n: rs.length };
    });
    const trend = lineChart(series);

    // ---------- خريطة الصفوف × المواد ----------
    const grades = [...new Set(base.map(gradeOf))].filter(g => GRADES[g]).sort((a, b) => a - b);
    const heat = grades.length ? h('div', { class: 'tbl-wrap' }, h('table', { class: 'cr__heat' },
      h('thead', null, h('tr', null, h('th', null, 'الصف'), ...subj.map(x => h('th', null, SUBJECTS[x.s])))),
      h('tbody', null, grades.map(g => h('tr', null, h('th', null, GRADES[g]), ...subj.map(x => {
        const rs = base.filter(r => r.subject === x.s && gradeOf(r) === g), p = mean(rs.map(r => r.pct || 0));
        const step = p == null ? 0 : p >= 90 ? 5 : p >= 80 ? 4 : p >= 70 ? 3 : p >= 60 ? 2 : 1;
        return h('td', { class: 'cr__cell cr__cell--' + step, tabindex: p == null ? null : 0, title: p == null ? 'لا بيانات' : fmt(`${SUBJECTS[x.s]} · ${GRADES[g]}: ${p}% (${rs.length} نتيجة)`) }, p == null ? '—' : P(p));
      })))))) : h('p', { class: 'empty' }, 'لا توجد نتائج بعد.');

    // ---------- التوصيات الذكية للمدير ----------
    const recs = [];
    const combos = [];
    grades.forEach(g => subj.forEach(x => { const rs = base.filter(r => r.subject === x.s && gradeOf(r) === g); if (rs.length >= 3) combos.push({ s: x.s, g, p: mean(rs.map(r => r.pct || 0)), n: rs.length }); }));
    combos.sort((a, b) => a.p - b.p);
    combos.filter(c => c.p < 70).slice(0, 2).forEach(c => recs.push({ icon: '🎯', pri: c.p < 60 ? 'عاجل' : 'مهم', text: `إعداد برنامج علاجي لمهارات ${SUBJECTS[c.s]} للصف ${GRADES[c.g]} (الإتقان ${P(c.p)}).`,
      action: onOpenAdvisor ? ['افتح المستشار التربوي', () => onOpenAdvisor(c.s, c.g)] : null }));
    // الطلاب الأكثر تحسناً: متوسط الفترة الحالية مقابل السابقة
    const improved = students.map(s => {
      const a = mean(cur.filter(r => r.uid === s.id).map(r => r.pct || 0)), b = mean(prev.filter(r => r.uid === s.id).map(r => r.pct || 0));
      return { s, d: a != null && b != null ? a - b : null };
    }).filter(x => x.d != null && x.d >= 10).sort((a, b) => b.d - a.d).slice(0, 5);
    if (improved.length) recs.push({ icon: '🏅', pri: 'تحفيز', text: `تكريم الطلاب الأكثر تحسناً في هذه الفترة: ${improved.map(x => `${x.s.name} (+${fmt(x.d)})`).join('، ')}.` });
    const weekAgo = new Date(now - 7 * DAY);
    const idle = teachers.filter(t => t.status === 'active' && !tests.some(x => x.ownerId === t.id && (toDate(x.createdAt) || now) >= weekAgo));
    if (idle.length) recs.push({ icon: '📅', pri: 'متابعة', text: `متابعة المعلمين الذين لم ينفذوا اختباراً هذا الأسبوع: ${idle.map(t => t.name).join('، ')}.` });
    const lowGrade = teachers.map(t => { const ts = tTests.filter(x => x.ownerId === t.id), as = ts.reduce((n, x) => n + (x.studentIds || []).length, 0), gr = results.filter(r => ts.some(x => x.id === r.testId)).length; return { t, p: as ? Math.round(gr / as * 100) : null }; }).filter(x => x.p != null && x.p < 70);
    if (lowGrade.length) recs.push({ icon: '✅', pri: 'متابعة', text: `استكمال تصحيح الاختبارات المكلّفة: ${lowGrade.map(x => `${x.t.name} (${P(x.p)})`).join('، ')}. التصحيح بالدفعة يختصر الوقت.` });
    const unlinked = students.filter(s => s.status === 'active' && !teachers.some(t => taughtBy(s, t.id)));
    if (unlinked.length && teachers.length) recs.push({ icon: '🔗', pri: 'تنظيم', text: `${sN(unlinked.length)} غير مرتبطين بأي معلم، فلا تظهر نتائجهم لمعلميهم.`, action: scrollTo ? ['ربط الطلاب بالمعلمين', () => scrollTo('teachers')] : null });
    const inactivePct = students.length ? Math.round((students.length - activeStudents) / students.length * 100) : 0;
    if (students.length && inactivePct >= 30) recs.push({ icon: '📣', pri: 'مشاركة', text: `${P(inactivePct)} من الطلاب لم يتدربوا أو يختبروا في هذه الفترة. شجّعهم على التدريب اليومي، وادعُ أولياء الأمور لربط حساباتهم.` });
    if (needs.length) recs.push({ icon: '🛟', pri: 'عاجل', text: `${sN(needs.length)} يحتاجون إلى تدخل (متوسط دون ٦٠٪). وجّه معلميهم لاختبارات علاجية وخطط دعم فردية.`, action: ['عرض الأسماء', () => showNeeds()] });
    if (!recs.length) recs.push({ icon: '🌟', pri: 'ممتاز', text: 'لا توجد ملاحظات عاجلة. حافظ على وتيرة الاختبارات الأسبوعية والمراجعة الدورية.' });

    const showNeeds = () => {
      const dlg = h('dialog', { class: 'dlg dlg--wide' },
        h('h2', null, `🛟 طلاب يحتاجون إلى تدخل (${fmt(needs.length)})`),
        h('p', { class: 'muted' }, 'متوسطهم في الفترة المختارة أقل من ٦٠٪، مرتبين من الأقل.'),
        h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
          h('thead', null, h('tr', null, ...['الطالب', 'الصف', 'المتوسط', 'المعلمون', ''].map(t => h('th', null, t)))),
          h('tbody', null, needs.map(x => h('tr', null, h('td', null, x.st.name), h('td', null, GRADES[x.st.grade] || '—'), h('td', null, h('b', { class: 'err' }, P(x.avg))),
            h('td', null, teachers.filter(t => taughtBy(x.st, t.id)).map(t => t.name).join('، ') || '—'),
            h('td', null, onReport ? h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => onReport(x.st) }, '📄 التقرير') : '')))))),
        h('div', { class: 'add-form__actions' }, h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => dlg.close() }, 'إغلاق')));
      dlg.addEventListener('close', () => dlg.remove());
      document.body.append(dlg); dlg.showModal();
    };

    body.replaceChildren(
      h('div', { class: 'cr__kpis' },
        tile('مؤشر جاهزية المدرسة', P(readiness), deltaEl, { hero: true, title: 'متوسط نسب الإتقان في كل نتائج الفترة' }),
        tile('عدد الطلاب', fmt(students.length), `${fmt(activeStudents)} نشط في الفترة`),
        tile('إنجاز المعلمين للتقويم', P(completion), completion == null ? 'لم يُنشئ المعلمون اختبارات في الفترة' : fmt(`${graded} ورقة مصحّحة من ${assigned}`), { title: 'نسبة الأوراق المصحّحة من المكلّف بها في اختبارات المعلمين' }),
        tile('طلاب يحتاجون إلى تدخل', fmt(needs.length), needs.length ? 'اضغط لعرض الأسماء' : 'لا يوجد طالب دون ٦٠٪', { alert: needs.length > 0, onclick: needs.length ? showNeeds : null })),
      h('div', { class: 'cr__grid' },
        h('article', { class: 'cr__card' }, h('h3', null, 'مستوى الإتقان حسب المادة'), meters),
        h('article', { class: 'cr__card' }, h('h3', null, 'تطور الأداء خلال العام'), trend)),
      h('div', { class: 'cr__grid' },
        h('article', { class: 'cr__card' }, h('h3', null, 'خريطة الإتقان: الصفوف × المواد'), heat,
          h('div', { class: 'cr__legend' }, h('span', null, 'أقل من ٦٠٪'), ...[1, 2, 3, 4, 5].map(i => h('i', { class: 'cr__cell--' + i })), h('span', null, '٩٠٪ فأكثر'))),
        h('article', { class: 'cr__card cr__recs' }, h('h3', null, '💡 التوصيات الذكية للمدير'),
          h('ul', null, recs.map(r => h('li', null, h('span', { class: 'cr__ricon' }, r.icon),
            h('div', null, h('span', { class: 'cr__rpri' }, r.pri), h('p', null, r.text),
              r.action ? h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: r.action[1] }, r.action[0]) : null)))))),
      h('details', { class: 'cr__table' }, h('summary', null, 'عرض بيانات اللوحة كجدول'),
        h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
          h('thead', null, h('tr', null, h('th', null, 'الشهر'), h('th', null, 'متوسط الإتقان'), h('th', null, 'عدد النتائج'))),
          h('tbody', null, series.map(x => h('tr', null, h('td', null, x.label), h('td', null, P(x.p)), h('td', null, fmt(x.n)))))))));
  };
  periodSel.addEventListener('change', draw);
  draw();
  return node;
}

// خط بياني لسلسلة واحدة، الزمن من اليمين إلى اليسار، مع خط تتبع وتلميح عند المرور
function lineChart(series) {
  const W = 640, H = 230, L = 18, R = 46, T = 14, B = 34;
  const iw = W - L - R, ih = H - T - B, n = series.length;
  const x = i => n === 1 ? L + iw / 2 : W - R - (i * iw) / (n - 1);
  const y = p => T + ih - (Math.max(30, p) - 30) / 70 * ih; // المحور من ٣٠٪ إلى ١٠٠٪
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); if (text != null) e.textContent = text; return e; };
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cr__line', role: 'img', 'aria-label': 'تطور متوسط الإتقان شهرياً' });
  [40, 60, 80, 100].forEach(v => { svg.append(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'cr__gridl' }), el('text', { x: W - R + 8, y: y(v) + 4, class: 'cr__axis', 'text-anchor': 'start' }, fmt(v + '٪'))); });
  series.forEach((s, i) => svg.append(el('text', { x: x(i), y: H - 10, class: 'cr__axis', 'text-anchor': 'middle' }, s.label)));
  const pts = series.map((s, i) => s.p == null ? null : [x(i), y(s.p), s]).filter(Boolean);
  if (pts.length) {
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    if (pts.length > 1) svg.append(el('path', { d: `${d} L${pts[pts.length - 1][0]} ${T + ih} L${pts[0][0]} ${T + ih} Z`, class: 'cr__area' }));
    svg.append(el('path', { d, class: 'cr__path' }));
    pts.forEach(p => svg.append(el('circle', { cx: p[0], cy: p[1], r: 5, class: 'cr__dot' })));
    const last = pts[pts.length - 1];
    svg.append(el('text', { x: last[0], y: last[1] - 12, class: 'cr__lastlbl', 'text-anchor': 'middle' }, fmt(last[2].p + '٪')));
  } else svg.append(el('text', { x: W / 2, y: H / 2, class: 'cr__axis', 'text-anchor': 'middle' }, 'لا توجد نتائج هذا العام بعد'));
  // طبقة التفاعل
  const wrap = h('div', { class: 'cr__chart' });
  const tip = h('div', { class: 'cr__tip', hidden: true });
  const cross = el('line', { y1: T, y2: T + ih, class: 'cr__cross', visibility: 'hidden' });
  svg.append(cross);
  series.forEach((s, i) => {
    const hit = el('rect', { x: x(i) - (n > 1 ? iw / (n - 1) / 2 : iw / 2), y: T, width: n > 1 ? iw / (n - 1) : iw, height: ih + 20, fill: 'transparent', tabindex: 0 });
    const on = () => {
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
      tip.replaceChildren(h('b', null, s.p == null ? '—' : fmt(s.p + '٪')), h('span', null, ` ${s.label} · ${fmt(s.n)} نتيجة`));
      tip.hidden = false; tip.style.left = (x(i) / W * 100) + '%';
    };
    const off = () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; };
    hit.addEventListener('pointerenter', on); hit.addEventListener('focus', on); hit.addEventListener('pointerleave', off); hit.addEventListener('blur', off);
    svg.append(hit);
  });
  wrap.append(svg, tip);
  return wrap;
}
