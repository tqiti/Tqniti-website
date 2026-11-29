// صفحة التصحيح الآلي: تصوير ورقة الإجابة وقراءتها، أو إدخال الإجابات يدوياً، ثم حفظ النتيجة في تقرير الطالب.
import { configured, db, F, onUser, errorText } from './fb.js';
import { h, fmt, qN, SUBJECTS, GRADES, dateText, notConfiguredBox } from './ui.js';
import { LETTERS, gradeAnswers, correctPos, imageToCanvas, scanSheet, drawScanOverlay } from './exam-common.js';

const app = document.getElementById('app');
const show = (...n) => app.replaceChildren(...n.filter(Boolean));
const id = new URLSearchParams(location.search).get('id') || '';
const note = (icon, title, text) => h('div', { class: 'notice notice--center' }, h('div', { class: 'notice__icon' }, icon), h('h2', null, title), h('p', null, text),
  h('a', { class: 'btn btn--primary', href: 'dashboard.html' }, 'العودة إلى لوحة التحكم'));
const pctText = p => p == null ? '—' : fmt(p + '%');
const avg = rs => rs.length ? Math.round(rs.reduce((s, r) => s + r.pct, 0) / rs.length) : null;

async function load(test) {
  const [us, rs] = await Promise.all([
    F.getDocs(F.query(F.collection(db, 'users'), F.where('schoolId', '==', test.schoolId), F.where('role', '==', 'student'))),
    F.getDocs(F.query(F.collection(db, 'results'), F.where('schoolId', '==', test.schoolId), F.where('testId', '==', id)))
  ]);
  const byId = Object.fromEntries(us.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
  const students = test.studentIds.map(s => byId[s]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const results = Object.fromEntries(rs.docs.map(d => [d.data().uid, { id: d.id, ...d.data() }]));
  return { students, results };
}

function render(test, me, students, results) {
  const n = test.items.length;
  let answers = new Array(n).fill(-1), current = null;

  // ---------- اختيار الطالب ----------
  const pick = h('select', { id: 'gStudent' });
  const fillPick = () => {
    const keep = pick.value;
    pick.replaceChildren(...students.map((s, i) => h('option', { value: s.id }, `${fmt(i + 1)}. ${s.name}${results[s.id] ? ' ✓ ' + pctText(results[s.id].pct) : ''}`)));
    const firstOpen = students.find(s => !results[s.id]);
    pick.value = keep && students.some(s => s.id === keep) ? keep : (firstOpen || students[0] || {}).id || '';
  };

  // ---------- شبكة الإجابات (قابلة للتعديل) ----------
  const grid = h('div', { class: 'scan-grid' });
  const scoreLine = h('p', { class: 'quiz__info' });
  const drawGrid = () => {
    grid.replaceChildren(...test.items.map((it, q) => h('div', { class: 'scan-row' + (answers[q] < 0 ? ' flag' : '') },
      h('b', null, fmt(q + 1)),
      ...LETTERS.map((L, pos) => {
        const b = h('button', { type: 'button', class: (answers[q] === pos ? 'on' : '') + (pos === correctPos(it) ? ' key' : ''), title: pos === correctPos(it) ? 'الإجابة الصحيحة' : '' }, L);
        b.addEventListener('click', () => { answers[q] = answers[q] === pos ? -1 : pos; drawGrid(); });
        return b;
      }))));
    const g = gradeAnswers(test, answers);
    const blank = answers.filter(a => a === -1).length, multi = answers.filter(a => a === -2).length;
    scoreLine.textContent = fmt(`الدرجة: ${g.score} من ${g.total} (${g.pct}%)`) + (blank ? fmt(` · بلا إجابة: ${blank}`) : '') + (multi ? fmt(` · أكثر من إجابة: ${multi}`) : '');
  };

  // ---------- التصوير والقراءة ----------
  const canvasBox = h('div');
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment' });
  const work = h('div', { class: 'panel', hidden: true },
    h('div', { class: 'panel__head' }, h('h2', { id: 'workTitle' }), h('div', { class: 'panel__actions' })),
    canvasBox,
    h('p', { class: 'muted' }, 'راجع الإجابات المقروءة، واضغط أي حرف لتعديله. الحرف المحاط بإطار أخضر هو الإجابة الصحيحة، والأسئلة البرتقالية بلا إجابة أو فيها أكثر من إجابة.'),
    grid, scoreLine,
    h('div', { class: 'scan-actions' },
      h('button', { type: 'button', class: 'btn btn--primary', id: 'saveBtn', onclick: () => save() }, 'حفظ النتيجة'),
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => { work.hidden = true; } }, 'إلغاء'),
      msg));

  const startWork = (title) => {
    current = students.find(s => s.id === pick.value);
    if (!current) return false;
    work.hidden = false;
    work.querySelector('#workTitle').textContent = `${title}: ${current.name}`;
    msg.textContent = ''; msg.className = 'form__msg';
    return true;
  };

  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f || !startWork('تصحيح ورقة')) return;
    canvasBox.replaceChildren(h('p', { class: 'muted' }, 'جارٍ قراءة الورقة…'));
    try {
      const c = await imageToCanvas(f);
      const scan = scanSheet(c, n);
      if (!scan.ok) {
        answers = new Array(n).fill(-1);
        canvasBox.replaceChildren(h('div', { class: 'notice' }, h('b', null, 'لم أتمكن من تحديد ورقة الإجابة في الصورة.'),
          h('p', null, 'تأكد أن المربعات السوداء الأربعة في زوايا الورقة ظاهرة كلها، وأن الورقة مسطحة والإضاءة جيدة، ثم صوّرها مرة أخرى. ويمكنك إدخال الإجابات يدوياً من الشبكة أدناه.')));
      } else {
        answers = scan.answers.slice();
        drawScanOverlay(c, scan, test);
        c.className = 'scan-canvas';
        canvasBox.replaceChildren(c);
      }
      drawGrid();
      work.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      console.error(e);
      canvasBox.replaceChildren(h('div', { class: 'notice' }, h('b', null, 'تعذّر فتح الصورة.'), h('p', null, 'جرّب صورة بصيغة JPG أو PNG.')));
    }
  });

  const manual = () => {
    if (!startWork('إدخال يدوي')) return;
    answers = new Array(n).fill(-1);
    canvasBox.replaceChildren();
    drawGrid();
    work.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  async function save() {
    const btn = work.querySelector('#saveBtn');
    const g = gradeAnswers(test, answers);
    const prev = results[current.id];
    if (prev && !confirm(`لدى ${current.name} نتيجة محفوظة (${prev.pct}٪). هل تريد استبدالها؟`)) return;
    btn.disabled = true;
    const r = {
      uid: current.id, schoolId: test.schoolId, studentName: current.name, studentGrade: current.grade || 0,
      subject: test.subject, gradeFilter: String(test.grade), domainFilter: test.domain || 'all',
      score: g.score, total: g.total, pct: g.pct, byDomain: g.byDomain, byLevel: g.byLevel, durationSec: 0,
      testId: id, teacherId: me.uid, source: 'paper', answers: answers.map(a => (a < 0 ? -1 : a)), enteredBy: me.uid, createdAt: F.serverTimestamp()
    };
    try {
      const ref = F.doc(db, 'results', `${id}_${current.id}`);
      if (prev) await F.deleteDoc(ref);
      await F.setDoc(ref, r);
      results[current.id] = { ...r, createdAt: new Date() };
      msg.textContent = fmt(`✔ حُفظت نتيجة ${current.name}: ${g.score} من ${g.total} (${g.pct}%).`); msg.className = 'form__msg ok';
      fillPick(); drawTable(); drawStats();
      setTimeout(() => { work.hidden = true; pick.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 1400);
    } catch (e) {
      console.error(e);
      msg.textContent = errorText(e); msg.className = 'form__msg err';
    }
    btn.disabled = false;
  }

  // ---------- النتائج ----------
  const tableBox = h('div');
  const drawTable = () => {
    const rows = students.map(s => ({ s, r: results[s.id] }));
    tableBox.replaceChildren(h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, ...['الطالب', 'الدرجة', 'النسبة', 'الطريقة', 'التاريخ', ''].map(t => h('th', null, t)))),
      h('tbody', null, rows.map(({ s, r }) => h('tr', null,
        h('td', { 'data-label': 'الطالب' }, s.name),
        h('td', { 'data-label': 'الدرجة' }, r ? fmt(`${r.score} من ${r.total}`) : '—'),
        h('td', { 'data-label': 'النسبة' }, r ? h('b', { class: r.pct >= 80 ? 'ok' : r.pct >= 50 ? 'mid' : 'err' }, pctText(r.pct)) : h('span', { class: 'badge badge--pending' }, 'لم يُصحَّح')),
        h('td', { 'data-label': 'الطريقة' }, r ? (r.source === 'paper' ? 'ورقة مصوّرة' : 'إلكتروني') : '—'),
        h('td', { 'data-label': 'التاريخ' }, r ? dateText(r.createdAt) : '—'),
        h('td', { 'data-label': '' }, h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => { pick.value = s.id; pick.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, r ? 'إعادة التصحيح' : 'تصحيح'))))))));
  };
  const stats = h('div', { class: 'stat-cards' });
  const drawStats = () => {
    const rs = Object.values(results);
    stats.replaceChildren(...[['👥', 'الطلاب', fmt(students.length)], ['✔', 'المصحَّح', fmt(rs.length)], ['📊', 'المتوسط', pctText(avg(rs))], ['🏆', 'أعلى نتيجة', rs.length ? pctText(Math.max(...rs.map(r => r.pct))) : '—']]
      .map(([i, l, v]) => h('div', { class: 'stat-card' }, h('span', { class: 'stat-card__icon' }, i), h('div', null, h('strong', null, v), h('span', null, l)))));
  };

  fillPick(); drawTable(); drawStats();
  show(
    h('div', { class: 'exam__head' },
      h('div', null, h('h1', null, `التصحيح الآلي: ${test.title}`), h('p', { class: 'muted' }, `${SUBJECTS[test.subject] || ''} · الصف ${GRADES[test.grade] || ''} · ${qN(n)}`)),
      h('a', { class: 'btn btn--ghost', href: `exam-print.html?id=${encodeURIComponent(id)}` }, '🖨 طباعة الاختبار')),
    stats,
    h('div', { class: 'panel' },
      h('div', { class: 'panel__head' }, h('h2', null, 'تصحيح ورقة إجابة')),
      students.length ? h('div', { class: 'add-form' },
        h('label', null, 'الطالب', pick),
        h('div', { class: 'scan-actions' },
          h('label', { class: 'btn btn--primary file-btn' }, '📷 تصوير ورقة الإجابة', file),
          h('button', { type: 'button', class: 'btn btn--ghost', onclick: manual }, '✍️ إدخال يدوي')),
        h('p', { class: 'hint' }, 'صوّر الورقة كاملة من الأعلى، بحيث تظهر المربعات السوداء الأربعة في زواياها، في مكان جيد الإضاءة. يقرأ الموقع الدوائر المظللة ويصحّحها، ثم تراجعها وتحفظها.')) :
        h('p', { class: 'muted' }, 'لا يوجد طلاب مكلّفون بهذا الاختبار.')),
    work,
    h('div', { class: 'panel' }, h('div', { class: 'panel__head' }, h('h2', null, 'النتائج')), tableBox));
}

if (!configured) show(notConfiguredBox());
else onUser(async me => {
  if (!me) return location.replace('login.html');
  if (!me.hasProfile || me.role !== 'teacher' || me.status !== 'active') return show(note('🔒', 'هذه الصفحة للمعلمين', 'يصحّح المعلم صاحب الاختبار أوراق الإجابة من هنا.'));
  try {
    const snap = await F.getDoc(F.doc(db, 'tests', id));
    if (!snap.exists()) return show(note('🔍', 'الاختبار غير موجود', 'ربما حُذف.'));
    const test = { id, ...snap.data() };
    if (test.ownerId !== me.uid) return show(note('🔒', 'ليس اختبارك', 'يصحّح الاختبار المعلم الذي أنشأه.'));
    const { students, results } = await load(test);
    render(test, me, students, results);
  } catch (e) {
    console.error(e);
    show(note('⚠️', 'تعذّر فتح الاختبار', errorText(e)));
  }
});
