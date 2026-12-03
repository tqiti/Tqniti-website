// صفحة التصحيح الآلي: تصوير ورقة الإجابة وقراءتها، أو إدخال الإجابات يدوياً، ثم حفظ النتيجة في تقرير الطالب.
import { configured, db, F, onUser, errorText } from './fb.js?v=202612031847';
import { h, fmt, qN, countAr, SUBJECTS, GRADES, dateText, notConfiguredBox } from './ui.js?v=202612031847';
import { downloadXLSX } from './noor.js?v=202612031847';
import { LETTERS, gradeAnswers, correctPos, imageToCanvas, scanSheet, drawScanOverlay, questionMap } from './exam-common.js?v=202612031847';

const app = document.getElementById('app');
const show = (...n) => app.replaceChildren(...n.filter(Boolean));
const id = new URLSearchParams(location.search).get('id') || '';
const note = (icon, title, text) => h('div', { class: 'notice notice--center' }, h('div', { class: 'notice__icon' }, icon), h('h2', null, title), h('p', null, text),
  h('a', { class: 'btn btn--primary', href: 'dashboard.html' }, 'العودة إلى لوحة التحكم'));
const pctText = p => p == null ? '—' : fmt(p + '%');
const avg = rs => rs.length ? Math.round(rs.reduce((s, r) => s + r.pct, 0) / rs.length) : null;

async function load(test, me) {
  // المعلم يقرأ طلاب اختباره واحداً واحداً ونتائج اختباره فقط؛ المدرسة والمدير يقرآن من المدرسة كلها
  const teacher = me.role === 'teacher';
  const [us, rs] = await Promise.all([
    teacher
      ? Promise.all(test.studentIds.map(sid => F.getDoc(F.doc(db, 'users', sid)).catch(() => null))).then(ds => ({ docs: ds.filter(d => d && d.exists()) }))
      : F.getDocs(F.query(F.collection(db, 'users'), F.where('schoolId', '==', test.schoolId), F.where('role', '==', 'student'))),
    teacher
      ? F.getDocs(F.query(F.collection(db, 'results'), F.where('teacherId', '==', me.uid), F.where('testId', '==', id)))
      : F.getDocs(F.query(F.collection(db, 'results'), F.where('schoolId', '==', test.schoolId), F.where('testId', '==', id)))
  ]);
  const byId = Object.fromEntries(us.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
  const students = test.studentIds.map(s => byId[s]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const results = Object.fromEntries(rs.docs.map(d => [d.data().uid, { id: d.id, ...d.data() }]));
  return { students, results };
}

const LEVELS = { k: 'معرفة', a: 'تطبيق', r: 'استدلال' };
const cls = p => p == null ? '' : p >= 80 ? 'ok' : p >= 60 ? 'mid' : 'err';

// تحليل نتائج الاختبار: الإتقان في كل معيار، ونسبة الإجابة الصحيحة لكل سؤال وتوزيع اختيارات الطلاب
function analysisPanel(test, results) {
  const rs = Object.values(results).filter(r => Array.isArray(r.answers));
  const box = h('div', { class: 'panel' }, h('div', { class: 'panel__head' }, h('h2', null, 'تحليل النتائج والمهارات')));
  if (!rs.length) { box.append(h('p', { class: 'empty' }, 'يظهر التحليل بعد تصحيح أول ورقة أو تسليم أول طالب.')); return box; }
  const Q = questionMap(), S = window.NAFES_BANK[test.subject];
  const items = test.items.map((it, i) => {
    const q = Q[it.q], key = correctPos(it);
    const dist = [0, 0, 0, 0]; let blank = 0;
    rs.forEach(r => { const a = r.answers[i]; if (a >= 0 && a < 4) dist[a]++; else blank++; });
    const p = Math.round(dist[key] / rs.length * 100);
    const wrong = dist.map((c, pos) => ({ c, pos })).filter(x => x.pos !== key).sort((a, b) => b.c - a.c)[0];
    return { i, q, key, dist, blank, p, trap: wrong && wrong.c >= Math.max(2, dist[key]) ? wrong.pos : -1 };
  }).filter(x => x.q);
  const dom = {}, lev = {};
  items.forEach(x => {
    [[dom, x.q.item.d], [lev, x.q.item.l]].forEach(([o, k]) => { o[k] = o[k] || { ok: 0, n: 0 }; o[k].ok += x.dist[x.key]; o[k].n += rs.length; });
  });
  const pr = v => Math.round(v.ok / v.n * 100);
  const row = (label, p, extra) => h('div', { class: 'bd' },
    h('div', { class: 'bd__label' }, h('span', null, label), h('span', { class: 'bd__val' }, extra)),
    h('div', { class: 'bd__track' }, h('span', { class: p >= 80 ? 'is-high' : p >= 50 ? 'is-mid' : 'is-low', style: `width:${Math.max(p, 3)}%` })));
  const weakDom = Object.entries(dom).filter(([, v]) => pr(v) < 60).sort((a, b) => pr(a[1]) - pr(b[1]));
  const hard = items.filter(x => x.p < 50).sort((a, b) => a.p - b.p);
  const support = Object.values(results).filter(r => r.pct < 60).sort((a, b) => a.pct - b.pct);
  box.append(
    h('p', { class: 'muted' }, 'مبني على ' + (rs.length === 1 ? 'ورقة واحدة' : countAr(rs.length, ['ورقة', 'ورقتين', 'أوراق', 'ورقةً'])) + ' مصحّحة.'),
    weakDom.length || hard.length ? h('div', { class: 'notice notice--warn' },
      h('b', null, 'ما يحتاج إلى تحسين:'),
      h('ol', null,
        ...weakDom.map(([d, v]) => h('li', null, fmt(`معيار «${S.domains[d].name}»: ${pr(v)}% فقط من الإجابات صحيحة.`))),
        hard.length ? h('li', null, fmt(`${hard.length} من الأسئلة أجاب عنها أقل من نصف الطلاب إجابة صحيحة: رقم ${hard.map(x => x.i + 1).join('، ')}. يُستحسن إعادة شرحها.`)) : null,
        support.length ? h('li', null, fmt(`${support.length} من الطلاب دون ٦٠٪: ${support.map(r => r.studentName).join('، ')}.`)) : null))
      : h('div', { class: 'notice notice--ok' }, h('b', null, 'أداء جيد: لا توجد معايير دون ٦٠٪ ولا أسئلة أجاب عنها أقل من نصف الطلاب.')),
    h('h3', null, 'الإتقان حسب المعيار'),
    h('div', { class: 'quiz__breakdown quiz__breakdown--flat' }, Object.entries(dom).map(([d, v]) => row(S.domains[d].name, pr(v), fmt(`${pr(v)}%`)))),
    h('h3', null, 'حسب المستوى المعرفي'),
    h('div', { class: 'quiz__breakdown quiz__breakdown--flat' }, Object.keys(LEVELS).filter(k => lev[k]).map(k => row(LEVELS[k], pr(lev[k]), fmt(`${pr(lev[k])}%`)))),
    h('h3', null, 'تحليل الأسئلة'),
    h('p', { class: 'hint' }, 'الأخضر هو الإجابة الصحيحة، والأحمر خيار خاطئ اختاره كثير من الطلاب، وغالباً يدل على فهم خاطئ شائع.'),
    h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, ...['رقم', 'السؤال', 'المعيار', 'المستوى', 'نسبة الصحيح', 'اختيارات الطلاب'].map(t => h('th', null, t)))),
      h('tbody', null, items.map(x => h('tr', null,
        h('td', { 'data-label': 'رقم' }, fmt(x.i + 1)),
        h('td', { 'data-label': 'السؤال', class: 'item-q' }, fmt(x.q.item.q)),
        h('td', { 'data-label': 'المعيار' }, S.domains[x.q.item.d].name),
        h('td', { 'data-label': 'المستوى' }, LEVELS[x.q.item.l] || ''),
        h('td', { 'data-label': 'نسبة الصحيح' }, h('b', { class: cls(x.p) }, fmt(`${x.p}%`))),
        h('td', { 'data-label': 'اختيارات الطلاب' }, h('div', { class: 'item-dist' },
          ...LETTERS.map((L, pos) => h('span', { class: pos === x.key ? 'is-key' : pos === x.trap ? 'is-trap' : '' }, fmt(`${L}: ${x.dist[pos]}`))),
          x.blank ? h('span', null, fmt(`فارغ: ${x.blank}`)) : null))))))));
  return box;
}

function render(test, me, students, results, canGrade = true) {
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
      fillPick(); drawTable(); drawStats(); drawAnalysis();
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
        h('td', { 'data-label': '' }, canGrade ? h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => { pick.value = s.id; pick.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, r ? 'إعادة التصحيح' : 'تصحيح') : '')))))));
  };
  const stats = h('div', { class: 'stat-cards' });
  const drawStats = () => {
    const rs = Object.values(results);
    stats.replaceChildren(...[['👥', 'الطلاب', fmt(students.length)], ['✔', 'المصحَّح', fmt(rs.length)], ['📊', 'المتوسط', pctText(avg(rs))], ['🏆', 'أعلى نتيجة', rs.length ? pctText(Math.max(...rs.map(r => r.pct))) : '—']]
      .map(([i, l, v]) => h('div', { class: 'stat-card' }, h('span', { class: 'stat-card__icon' }, i), h('div', null, h('strong', null, v), h('span', null, l)))));
  };

  // ملف Excel مرتب بالأسماء لتسهيل رصد الدرجات في نظام نور
  const exportXLSX = async btn => {
    btn.disabled = true;
    try {
      const rows = students.map(s => ({ s, r: results[s.id] })).sort((a, b) => a.s.name.localeCompare(b.s.name, 'ar'));
      await downloadXLSX(`درجات-${test.title}.xlsx`.replace(/[\\/:*?"<>|]/g, '-'), 'الدرجات', [
        ['م', 'اسم الطالب', 'الصف', 'الدرجة', 'الدرجة الكاملة', 'النسبة ٪', 'طريقة التصحيح'],
        ...rows.map(({ s, r }, i) => [i + 1, s.name, GRADES[s.grade] || '', r ? r.score : 'لم يُصحَّح', r ? r.total : n, r ? r.pct : '', r ? (r.source === 'paper' ? 'ورقي' : 'إلكتروني') : ''])
      ]);
    } catch (e) { console.error(e); alert(e.message || 'تعذّر التصدير.'); }
    btn.disabled = false;
  };
  const analysisBox = h('div');
  const drawAnalysis = () => analysisBox.replaceChildren(analysisPanel(test, results));
  fillPick(); drawTable(); drawStats(); drawAnalysis();
  show(
    h('div', { class: 'exam__head' },
      h('div', null, h('h1', null, `${canGrade ? 'التصحيح الآلي' : 'نتائج'}: ${test.title}`), h('p', { class: 'muted' }, `${SUBJECTS[test.subject] || ''} · الصف ${GRADES[test.grade] || ''} · ${qN(n)} · أنشأه: ${test.ownerName || ''}`)),
      h('a', { class: 'btn btn--ghost', href: `exam-print.html?id=${encodeURIComponent(id)}` }, '🖨 طباعة الاختبار')),
    stats,
    canGrade ? null : h('div', { class: 'notice' }, h('b', null, 'عرض للمتابعة فقط.'), h('p', null, 'يصحّح الاختبار من أنشأه. يمكنك متابعة النتائج وتحليل المهارات هنا.')),
    canGrade ? h('div', { class: 'panel' },
      h('div', { class: 'panel__head' }, h('h2', null, 'تصحيح ورقة إجابة')),
      students.length ? h('div', { class: 'add-form' },
        h('label', null, 'الطالب', pick),
        h('div', { class: 'scan-actions' },
          h('label', { class: 'btn btn--primary file-btn' }, '📷 تصوير ورقة الإجابة', file),
          h('button', { type: 'button', class: 'btn btn--ghost', onclick: manual }, '✍️ إدخال يدوي')),
        h('p', { class: 'hint' }, 'صوّر الورقة كاملة من الأعلى، بحيث تظهر المربعات السوداء الأربعة في زواياها، في مكان جيد الإضاءة. يقرأ الموقع الدوائر المظللة ويصحّحها، ثم تراجعها وتحفظها.')) :
        h('p', { class: 'muted' }, 'لا يوجد طلاب مكلّفون بهذا الاختبار.')) : null,
    work,
    h('div', { class: 'panel' }, h('div', { class: 'panel__head' }, h('h2', null, 'النتائج'),
      h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: e => exportXLSX(e.target) }, '⬇️ تصدير Excel لرصد الدرجات')), tableBox),
    analysisBox);
}

if (!configured) show(notConfiguredBox());
else onUser(async me => {
  if (!me) return location.replace('login.html');
  if (!me.hasProfile || !['teacher', 'school', 'admin'].includes(me.role) || me.status !== 'active') return show(note('🔒', 'هذه الصفحة للمعلمين والمدارس', 'يصحّح صاحب الاختبار أوراق الإجابة من هنا.'));
  try {
    const snap = await F.getDoc(F.doc(db, 'tests', id));
    if (!snap.exists()) return show(note('🔍', 'الاختبار غير موجود', 'ربما حُذف.'));
    const test = { id, ...snap.data() };
    const owner = test.ownerId === me.uid;
    const supervisor = me.role === 'admin' || (me.role === 'school' && test.schoolId === me.uid);
    if (!owner && !supervisor) return show(note('🔒', 'ليس اختبارك', 'يصحّح الاختبار من أنشأه.'));
    const { students, results } = await load(test, me);
    render(test, me, students, results, owner);
  } catch (e) {
    console.error(e);
    show(note('⚠️', 'تعذّر فتح الاختبار', errorText(e)));
  }
});
