// صفحة طباعة الاختبار: كراسة الأسئلة، وورقة إجابة لكل طالب (تُقرأ آلياً)، وأوراق فارغة، ومفتاح الإجابة.
import { configured, db, F, onUser, errorText } from './fb.js';
import { h, fmt, qN, SUBJECTS, GRADES, notConfiguredBox } from './ui.js';
import { renderQuestions, answerSheet, answerKeyTable } from './exam-common.js';

const app = document.getElementById('app');
const show = (...n) => app.replaceChildren(...n.filter(Boolean));
const id = new URLSearchParams(location.search).get('id') || '';
const note = (icon, title, text) => h('div', { class: 'notice notice--center' }, h('div', { class: 'notice__icon' }, icon), h('h2', null, title), h('p', null, text),
  h('a', { class: 'btn btn--primary', href: 'dashboard.html' }, 'العودة إلى لوحة التحكم'));

async function loadStudents(test) {
  const snap = await F.getDocs(F.query(F.collection(db, 'users'), F.where('schoolId', '==', test.schoolId), F.where('role', '==', 'student')));
  const byId = Object.fromEntries(snap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
  return test.studentIds.map(sid => byId[sid]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}

function render(test, students, schoolName) {
  const meta = `${SUBJECTS[test.subject] || ''} · الصف ${GRADES[test.grade] || ''} · ${qN(test.items.length)}`;
  const booklet = h('section', { class: 'print-section booklet exam__paper', id: 'secBooklet' },
    h('div', { class: 'booklet-head' },
      h('small', { class: 'muted' }, `معيار التفوق · ${schoolName}`),
      h('h2', null, test.title),
      h('div', { class: 'name-line' }, h('span', null, meta), h('span', null, 'اسم الطالب: ..............................')),
      h('p', { class: 'muted' }, 'اقرأ كل سؤال بعناية، ثم ظلّل دائرة الإجابة الصحيحة في ورقة الإجابة.')),
    ...renderQuestions(test, { mode: 'print' }));

  const sheetsBox = h('div', { class: 'sheet-preview' });
  const sheets = h('section', { class: 'print-section sheet-scroll', id: 'secSheets' }, sheetsBox);
  const blanks = h('input', { type: 'number', min: 0, max: 60, value: 0, id: 'blankCount', style: 'width:70px' });
  const fillSheets = () => {
    const nb = Math.max(0, Math.min(60, Number(blanks.value) || 0));
    sheetsBox.replaceChildren(
      ...students.map((s, i) => answerSheet(test, { student: s, index: i + 1, schoolName })),
      ...Array.from({ length: nb }, () => answerSheet(test, { schoolName })));
  };
  blanks.addEventListener('input', fillSheets);
  fillSheets();

  const key = h('section', { class: 'print-section key-page exam__paper', id: 'secKey' },
    h('h2', null, `مفتاح الإجابة — ${test.title}`), h('p', { class: 'muted' }, meta + ' · للمعلم فقط'), answerKeyTable(test));

  const sections = { secBooklet: booklet, secSheets: sheets, secKey: key };
  const toggle = (sec, label, on = true) => {
    const cb = h('input', { type: 'checkbox', checked: on });
    cb.addEventListener('change', () => { sections[sec].hidden = !cb.checked; });
    sections[sec].hidden = !on;
    return h('label', null, cb, label);
  };
  show(
    h('div', { class: 'exam__head no-print' },
      h('div', null, h('h1', null, `طباعة: ${test.title}`), h('p', { class: 'muted' }, meta)),
      h('div', { class: 'row-actions' },
        h('button', { type: 'button', class: 'btn btn--primary', onclick: () => window.print() }, '🖨 طباعة'),
        h('a', { class: 'btn btn--ghost', href: `exam-grade.html?id=${encodeURIComponent(id)}` }, 'التصحيح والنتائج'))),
    h('div', { class: 'panel no-print' },
      h('div', { class: 'print-opts' },
        toggle('secBooklet', 'كراسة الأسئلة'),
        toggle('secSheets', fmt(`أوراق الإجابة (${students.length} باسم الطالب)`)),
        h('label', null, '+ أوراق فارغة:', blanks),
        toggle('secKey', 'مفتاح الإجابة', false)),
      h('p', { class: 'hint' }, 'اطبع على ورق A4 بمقياس ١٠٠٪ (لا تختر «ملاءمة الصفحة»). اطبع كراسة الأسئلة مرة ثم صوّرها بعدد الطلاب، ووزّع على كل طالب ورقة الإجابة التي تحمل اسمه. للتصحيح الآلي صوّر أوراق الإجابة من صفحة «التصحيح والنتائج».')),
    booklet, sheets, key);
}

if (!configured) show(notConfiguredBox());
else onUser(async me => {
  if (!me) return location.replace('login.html');
  if (!me.hasProfile || !['teacher', 'admin', 'school'].includes(me.role)) return show(note('🔒', 'هذه الصفحة للمعلمين', 'يطبع المعلم الاختبار من لوحة التحكم.'));
  try {
    const snap = await F.getDoc(F.doc(db, 'tests', id));
    if (!snap.exists()) return show(note('🔍', 'الاختبار غير موجود', 'ربما حُذف.'));
    const test = { id, ...snap.data() };
    render(test, await loadStudents(test), me.schoolName || '');
  } catch (e) {
    console.error(e);
    show(note('⚠️', 'تعذّر فتح الاختبار', errorText(e)));
  }
});
