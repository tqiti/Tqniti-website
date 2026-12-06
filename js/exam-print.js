// صفحة طباعة الاختبار: كراسة الأسئلة، وورقة إجابة لكل طالب (تُقرأ آلياً)، وأوراق فارغة، ومفتاح الإجابة.
import { configured, db, F, onUser, errorText } from './fb.js?v=202612061935';
import { h, fmt, qN, SUBJECTS, GRADES, notConfiguredBox } from './ui.js?v=202612061935';
import { renderQuestions, answerSheet, answerKeyTable } from './exam-common.js?v=202612061935';

const app = document.getElementById('app');
const show = (...n) => app.replaceChildren(...n.filter(Boolean));
const id = new URLSearchParams(location.search).get('id') || '';
const note = (icon, title, text) => h('div', { class: 'notice notice--center' }, h('div', { class: 'notice__icon' }, icon), h('h2', null, title), h('p', null, text),
  h('a', { class: 'btn btn--primary', href: 'dashboard.html' }, 'العودة إلى لوحة التحكم'));

async function loadStudents(test, me) {
  const docs = me.role === 'teacher'
    ? (await Promise.all(test.studentIds.map(sid => F.getDoc(F.doc(db, 'users', sid)).catch(() => null)))).filter(d => d && d.exists())
    : (await F.getDocs(F.query(F.collection(db, 'users'), F.where('schoolId', '==', test.schoolId), F.where('role', '==', 'student')))).docs;
  const byId = Object.fromEntries(docs.map(d => [d.id, { id: d.id, ...d.data() }]));
  return test.studentIds.map(sid => byId[sid]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}

function render(test, students, schoolName) {
  const meta = `${SUBJECTS[test.subject] || ''} · الصف ${GRADES[test.grade] || ''} · ${qN(test.items.length)}`;
  // ترويسة رسمية للاختبار (كليشة): بيانات الوزارة والمدرسة يميناً، والشعار وسطاً، وبيانات الاختبار يساراً
  const KEY = 'mt-print-head';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { saved = {}; }
  const field = (k, label, ph, def = '') => {
    const i = h('input', { type: 'text', value: saved[k] ?? def, placeholder: ph, 'data-k': k });
    return [i, h('label', null, label, i)];
  };
  const [fRegion, lRegion] = field('region', 'المنطقة', 'مثال: الرياض');
  const [fSchool, lSchool] = field('school', 'المدرسة', 'اسم المدرسة', schoolName);
  const [fTime, lTime] = field('time', 'الزمن', 'مثال: ٤٥ دقيقة');
  const [fTerm, lTerm] = field('term', 'الفصل الدراسي', 'مثال: الأول');
  const [fYear, lYear] = field('year', 'العام الدراسي', 'مثال: ١٤٤٨هـ');
  const fLogo = h('input', { type: 'checkbox', checked: saved.logo !== false });
  const dots = (v, n = 22) => v && v.trim() ? v.trim() : '.'.repeat(n);
  const schoolText = v => !v || !v.trim() ? 'مدرسة ' + dots('', 26) : (/^(مدرسة|مدارس|ابتدائية|متوسطة|ثانوية|مجمع)/.test(v.trim()) ? v.trim() : 'مدرسة ' + v.trim());
  const head = h('div');
  const drawHead = () => {
    const term = fTerm.value.trim(), year = fYear.value.trim();
    head.replaceChildren(
      h('div', { class: 'moe-head' },
        h('div', { class: 'moe-head__side' },
          h('b', null, 'المملكة العربية السعودية'), h('b', null, 'وزارة التعليم'),
          h('span', null, 'الإدارة العامة للتعليم بمنطقة ' + dots(fRegion.value, 18)), h('span', null, schoolText(fSchool.value))),
        h('div', { class: 'moe-head__logo' }, fLogo.checked ? h('img', { src: 'assets/moe-logo.png', alt: 'وزارة التعليم' }) : null),
        h('div', { class: 'moe-head__side moe-head__side--left' },
          h('span', null, 'المادة: ', h('b', null, SUBJECTS[test.subject] || '')),
          h('span', null, 'الصف: ', h('b', null, GRADES[test.grade] || '')),
          h('span', null, 'الزمن: ', h('b', null, fmt(dots(fTime.value, 12)))),
          h('span', null, 'عدد الأسئلة: ', h('b', null, fmt(test.items.length))))),
      h('div', { class: 'moe-title' },
        h('h2', null, test.title),
        term || year ? h('p', null, fmt(['الفصل الدراسي ' + (term || '......'), year ? 'للعام الدراسي ' + year : ''].filter(Boolean).join(' '))) : null),
      h('table', { class: 'moe-student' }, h('tbody', null, h('tr', null,
        h('td', { class: 'moe-student__name' }, 'اسم الطالب: ', h('span', { class: 'dots' })),
        h('td', null, 'الفصل: ', h('span', { class: 'dots dots--s' })),
        h('td', null, 'رقم الجلوس: ', h('span', { class: 'dots dots--s' })),
        h('td', { class: 'moe-student__score' }, 'الدرجة', h('div', null, h('span', { class: 'box' }), fmt(` / ${test.items.length}`)))))),
      h('p', { class: 'moe-note' }, 'تعليمات: اقرأ كل سؤال بعناية، ثم ظلّل دائرة الإجابة الصحيحة في ورقة الإجابة. لكل سؤال إجابة صحيحة واحدة فقط.'));
  };
  const saveHead = () => {
    const o = { logo: fLogo.checked, layout: layout.value };
    [fRegion, fSchool, fTime, fTerm, fYear].forEach(i => { o[i.dataset.k] = i.value; });
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* التخزين غير متاح */ }
  };
  [fRegion, fSchool, fTime, fTerm, fYear, fLogo].forEach(i => i.addEventListener('input', () => { drawHead(); saveHead(); }));
  fLogo.addEventListener('change', () => { drawHead(); saveHead(); });
  drawHead();
  const layout = h('select', { id: 'bookletLayout', 'aria-label': 'تنسيق الكراسة' },
    h('option', { value: 'compact' }, 'مضغوط: عمودان (١٠ أسئلة فأكثر في الورقة)'),
    h('option', { value: 'normal' }, 'عادي: عمود واحد بخط أكبر'));
  layout.value = saved.layout === 'normal' ? 'normal' : 'compact';
  const booklet = h('section', { class: 'print-section booklet exam__paper booklet--' + layout.value, id: 'secBooklet' },
    head,
    h('div', { class: 'bk-body' }, ...renderQuestions(test, { mode: 'print' })),
    h('p', { class: 'bk-end' }, 'انتهت الأسئلة — مع تمنياتنا لك بالتوفيق'));
  layout.addEventListener('change', () => { booklet.className = 'print-section booklet exam__paper booklet--' + layout.value; saveHead(); });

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
      h('b', null, 'ترويسة الاختبار'),
      h('div', { class: 'print-opts print-opts--head' }, lRegion, lSchool, lTime, lTerm, lYear, h('label', null, fLogo, 'شعار الوزارة')),
      h('div', { class: 'print-opts' }, h('label', null, h('b', null, 'تنسيق الكراسة:'), layout)),
      h('p', { class: 'hint' }, 'تُحفظ هذه البيانات في جهازك وتُستخدم في كل الاختبارات التي تطبعها. الحقول الفارغة تُطبع نقاطاً لتُكتب باليد.'),
      h('hr', { class: 'sep' }),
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
    render(test, await loadStudents(test, me), me.schoolName || '');
  } catch (e) {
    console.error(e);
    show(note('⚠️', 'تعذّر فتح الاختبار', errorText(e)));
  }
});
