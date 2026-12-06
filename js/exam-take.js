// صفحة حل الاختبار للطالب: تُعرض الأسئلة كلها، ويُصحَّح الاختبار آلياً عند التسليم مرة واحدة فقط.
import { configured, db, F, onUser, errorText } from './fb.js?v=202612061935';
import { h, fmt, qN, SUBJECTS, GRADES, notConfiguredBox } from './ui.js?v=202612061935';
import { renderQuestions, gradeAnswers } from './exam-common.js?v=202612061935';

const app = document.getElementById('app');
const show = (...n) => app.replaceChildren(...n.filter(Boolean));
const id = new URLSearchParams(location.search).get('id') || '';
const note = (icon, title, text, ...extra) => h('div', { class: 'notice notice--center' }, h('div', { class: 'notice__icon' }, icon), h('h2', null, title), h('p', null, text), ...extra);
const back = () => h('a', { class: 'btn btn--primary', href: 'dashboard.html' }, 'العودة إلى لوحة التحكم');

function header(test) {
  return h('div', { class: 'exam__head' },
    h('div', null, h('h1', null, test.title),
      h('p', { class: 'muted' }, `${SUBJECTS[test.subject] || ''} · الصف ${GRADES[test.grade] || ''} · ${qN(test.items.length)} · ${test.ownerRole === 'school' ? 'المدرسة' : 'المعلم'}: ${test.ownerName || ''}`)));
}

function showResult(test, r) {
  const cls = r.pct >= 80 ? 'ok' : r.pct >= 50 ? 'mid' : 'err';
  show(header(test),
    h('div', { class: 'panel quiz__result' },
      h('div', { class: 'quiz__score' }, fmt(`${r.score} / ${r.total}`)),
      h('h3', { class: cls }, fmt(`${r.pct}%`)),
      h('p', { class: 'muted' }, r.source === 'paper' ? 'صُحّحت ورقة إجابتك آلياً من معلمك.' : 'صُحّح اختبارك آلياً، ووصلت النتيجة إلى معلمك.'),
      back()),
    h('div', { class: 'exam__paper' }, h('h2', null, 'مراجعة الإجابات'),
      h('p', { class: 'muted' }, 'الإجابة الصحيحة باللون الأخضر، وإجابتك الخاطئة باللون الأحمر.'),
      ...renderQuestions(test, { mode: 'review', answers: r.answers || [] })));
}

function showExam(test, me) {
  const start = Date.now();
  const form = h('form', { class: 'exam__paper', novalidate: true }, ...renderQuestions(test, { mode: 'take' }));
  const counter = h('b');
  const clock = h('span', { class: 'muted' });
  const submit = h('button', { type: 'button', class: 'btn btn--primary' }, 'تسليم الإجابات');
  const n = test.items.length;
  const answers = () => test.items.map((_, i) => { const c = form.querySelector(`input[name="q${i}"]:checked`); return c ? Number(c.value) : -1; });
  const update = () => { counter.textContent = fmt(`أجبت عن ${answers().filter(a => a >= 0).length} من ${n}`); };
  form.addEventListener('change', update);
  update();
  const tick = setInterval(() => { const s = Math.floor((Date.now() - start) / 1000); clock.textContent = '⏱ ' + fmt(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); }, 1000);
  submit.addEventListener('click', async () => {
    const ans = answers(), blank = ans.filter(a => a < 0).length;
    if (blank && !confirm(`لم تُجب عن ${qN(blank)}. هل تريد التسليم؟ لا يمكن تعديل الإجابات بعد التسليم.`)) return;
    if (!blank && !confirm('هل تريد تسليم الإجابات؟ لا يمكن تعديلها بعد التسليم.')) return;
    submit.disabled = true;
    const g = gradeAnswers(test, ans);
    const r = {
      uid: me.uid, schoolId: me.schoolId || '', studentName: me.name || '', studentGrade: me.grade || 0,
      subject: test.subject, gradeFilter: String(test.grade), domainFilter: test.domain || 'all',
      score: g.score, total: g.total, pct: g.pct, byDomain: g.byDomain, byLevel: g.byLevel,
      durationSec: Math.floor((Date.now() - start) / 1000),
      testId: id, teacherId: test.ownerId, source: 'online', answers: ans, createdAt: F.serverTimestamp()
    };
    try {
      await F.setDoc(F.doc(db, 'results', `${id}_${me.uid}`), r);
      clearInterval(tick);
      window.scrollTo(0, 0);
      showResult(test, r);
    } catch (e) {
      console.error(e);
      alert('تعذّر حفظ الإجابات: ' + errorText(e));
      submit.disabled = false;
    }
  });
  show(header(test),
    h('div', { class: 'exam__bar' }, counter, clock, submit),
    h('p', { class: 'muted' }, 'اختر إجابة واحدة لكل سؤال، ثم اضغط «تسليم الإجابات». يُصحَّح الاختبار آلياً فور التسليم.'),
    form,
    h('div', { class: 'exam__bar' }, counter.cloneNode(), h('span'), (() => { const b = h('button', { type: 'button', class: 'btn btn--primary' }, 'تسليم الإجابات'); b.addEventListener('click', () => submit.click()); return b; })()));
  // the bottom counter mirrors the top one
  const bottom = app.querySelectorAll('.exam__bar b')[1];
  form.addEventListener('change', () => { bottom.textContent = counter.textContent; });
  bottom.textContent = counter.textContent;
}

if (!configured) show(notConfiguredBox());
else onUser(async me => {
  if (!me) return location.replace('login.html');
  if (!me.hasProfile || me.role !== 'student') return show(note('🎒', 'هذه الصفحة للطلاب', 'يحل الطالب الاختبار من حسابه. المعلم يطبع الاختبار أو يصحّحه من لوحة التحكم.', back()));
  if (me.status !== 'active') return show(note('⛔', 'الحساب غير مفعّل', 'تواصل مع مدرستك.', back()));
  try {
    const snap = await F.getDoc(F.doc(db, 'tests', id));
    if (!snap.exists()) return show(note('🔍', 'الاختبار غير موجود', 'ربما حذفه المعلم.', back()));
    const test = { id, ...snap.data() };
    const prev = await F.getDocs(F.query(F.collection(db, 'results'), F.where('uid', '==', me.uid), F.where('testId', '==', id)));
    if (!prev.empty) return showResult(test, prev.docs[0].data());
    showExam(test, me);
  } catch (e) {
    console.error(e);
    show(note('⚠️', 'تعذّر فتح الاختبار', e.code === 'permission-denied' ? 'هذا الاختبار غير مخصص لك.' : errorText(e), back()));
  }
});
