// صفحة التصحيح الآلي: تصوير ورقة الإجابة وقراءتها، أو إدخال الإجابات يدوياً، ثم حفظ النتيجة في تقرير الطالب.
import { configured, db, F, onUser, errorText } from './fb.js?v=202612112110';
import { h, fmt, qN, countAr, SUBJECTS, GRADES, dateText, notConfiguredBox } from './ui.js?v=202612112110';
import { downloadXLSX } from './noor.js?v=202612112110';
import { LETTERS, gradeAnswers, correctPos, imageToCanvas, scanSheet, drawScanOverlay, questionMap, readQR, sameTest } from './exam-common.js?v=202612112110';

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
  let unclear = new Map();      // رقم السؤال ← سبب الحاجة إلى التحقق
  let reviewing = null;         // عنصر من دفعة الأوراق يُراجع الآن

  // ---------- اختيار الطالب ----------
  const pick = h('select', { id: 'gStudent' });
  const fillPick = () => {
    const keep = pick.value;
    pick.replaceChildren(...students.map((s, i) => h('option', { value: s.id }, `${fmt(i + 1)}. ${s.name}${results[s.id] ? ' ✓ ' + pctText(results[s.id].pct) : ''}`)));
    const firstOpen = students.find(s => !results[s.id]);
    pick.value = keep && students.some(s => s.id === keep) ? keep : (firstOpen || students[0] || {}).id || '';
  };

  // قائمة الطالب داخل لوحة المراجعة (تُضبط تلقائياً من رمز QR، ويمكن تغييرها)
  const pickInWork = h('select', { id: 'gWorkStudent' });
  const fillWorkPick = sel => {
    pickInWork.replaceChildren(h('option', { value: '' }, '— اختر الطالب —'), ...students.map((st, i) => h('option', { value: st.id }, `${fmt(i + 1)}. ${st.name}`)));
    pickInWork.value = sel || '';
  };
  pickInWork.addEventListener('change', () => {
    current = students.find(st => st.id === pickInWork.value) || null;
    work.querySelector('#workTitle').textContent = current ? `مراجعة ورقة: ${current.name}` : 'مراجعة ورقة: اختر الطالب';
  });

  // ---------- شبكة الإجابات (قابلة للتعديل) ----------
  const grid = h('div', { class: 'scan-grid' });
  const scoreLine = h('p', { class: 'quiz__info' });
  const checkNote = h('p', { class: 'notice unclear-note', hidden: true });
  const drawGrid = () => {
    grid.replaceChildren(...test.items.map((it, q) => h('div', { class: 'scan-row' + (answers[q] < 0 ? ' flag' : '') + (unclear.has(q) ? ' unclear' : ''), title: unclear.get(q) || '' },
      h('b', null, fmt(q + 1)),
      ...LETTERS.map((L, pos) => {
        const b = h('button', { type: 'button', class: (answers[q] === pos ? 'on' : '') + (pos === correctPos(it) ? ' key' : ''), title: pos === correctPos(it) ? 'الإجابة الصحيحة' : '' }, L);
        // أي تعديل على السؤال يعني أن المعلم تحقق منه
        b.addEventListener('click', () => { answers[q] = answers[q] === pos ? -1 : pos; unclear.delete(q); drawGrid(); });
        return b;
      }),
      unclear.has(q) ? h('button', { type: 'button', class: 'btn btn--xs btn--ghost ok-btn', title: 'القراءة صحيحة', onclick: () => { unclear.delete(q); drawGrid(); } }, '✓') : null,
      unclear.has(q) ? h('small', { class: 'why' }, unclear.get(q)) : null)));
    const g = gradeAnswers(test, answers);
    const blank = answers.filter(a => a === -1).length, multi = answers.filter(a => a === -2).length;
    scoreLine.textContent = fmt(`الدرجة: ${g.score} من ${g.total} (${g.pct}%)`) + (blank ? fmt(` · بلا إجابة: ${blank}`) : '') + (multi ? fmt(` · أكثر من إجابة: ${multi}`) : '');
    checkNote.hidden = !unclear.size;
    checkNote.textContent = fmt(`⚠️ ${unclear.size} من الإجابات تحتاج تحققاً (الأسئلة: ${[...unclear.keys()].map(x => x + 1).join('، ')}). اضغط الحرف الصحيح، أو ✓ إن كانت القراءة صحيحة.`);
  };

  // ---------- التصوير والقراءة ----------
  const canvasBox = h('div');
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment' });
  const work = h('div', { class: 'panel', hidden: true },
    h('div', { class: 'panel__head' }, h('h2', { id: 'workTitle' }), h('div', { class: 'panel__actions' })),
    canvasBox,
    h('label', { class: 'work-student' }, 'الطالب', pickInWork),
    h('p', { class: 'muted' }, 'راجع الإجابات المقروءة، واضغط أي حرف لتعديله. الحرف المحاط بإطار أخضر هو الإجابة الصحيحة. الأسئلة المحاطة بإطار برتقالي غير واضحة وتحتاج تحققك قبل الاعتماد.'),
    checkNote, grid, scoreLine,
    h('div', { class: 'scan-actions' },
      h('button', { type: 'button', class: 'btn btn--primary', id: 'saveBtn', onclick: () => save() }, 'اعتماد النتيجة وحفظها'),
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => { work.hidden = true; reviewing = null; } }, 'إلغاء'),
      msg));

  const startWork = (title, uid = pick.value) => {
    current = students.find(s => s.id === uid) || null;
    fillWorkPick(current ? current.id : '');
    work.hidden = false;
    work.querySelector('#workTitle').textContent = current ? `${title}: ${current.name}` : `${title}: اختر الطالب`;
    msg.textContent = ''; msg.className = 'form__msg';
    return true;
  };
  // من الذي تخص الورقة؟ رمز QR أولاً، وإلا الطالب المختار
  const whoIs = (c, scan) => {
    const qr = readQR(c, scan);
    if (!qr) return { uid: null, note: '' };
    if (!sameTest(qr, id)) return { uid: null, note: 'رمز QR في هذه الورقة لاختبار آخر.', wrong: true };
    if (!students.some(st => st.id === qr.uid)) return { uid: null, note: 'صاحب رمز QR غير مكلّف بهذا الاختبار.', wrong: true };
    return { uid: qr.uid, note: '' };
  };

  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    reviewing = null;
    startWork('تصحيح ورقة');
    canvasBox.replaceChildren(h('p', { class: 'muted' }, 'جارٍ قراءة الورقة…'));
    try {
      const c = await imageToCanvas(f);
      const scan = scanSheet(c, n);
      const who = whoIs(c, scan);
      if (who.uid) {
        pick.value = who.uid;
        startWork('تصحيح ورقة', who.uid);
        msg.textContent = '🔎 تعرّفت على الطالب من رمز QR.'; msg.className = 'form__msg ok';
      } else if (who.note) { msg.textContent = '⚠️ ' + who.note; msg.className = 'form__msg err'; }
      unclear = new Map();
      if (!scan.ok) {
        answers = new Array(n).fill(-1);
        canvasBox.replaceChildren(h('div', { class: 'notice' }, h('b', null, 'لم أتمكن من تحديد ورقة الإجابة في الصورة.'),
          h('p', null, 'تأكد أن المربعات السوداء الأربعة في زوايا الورقة ظاهرة كلها، وأن الورقة مسطحة والإضاءة جيدة، ثم صوّرها مرة أخرى. ويمكنك إدخال الإجابات يدوياً من الشبكة أدناه.')));
      } else {
        answers = scan.answers.slice();
        unclear = new Map(scan.unclear.map(u => [u.q, u.reason]));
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
    reviewing = null; unclear = new Map();
    startWork('إدخال يدوي');
    answers = new Array(n).fill(-1);
    canvasBox.replaceChildren();
    drawGrid();
    work.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // يحفظ نتيجة طالب (ويستبدل السابقة إن وُجدت)
  async function writeResult(student, ans) {
    const g = gradeAnswers(test, ans);
    const r = {
      uid: student.id, schoolId: test.schoolId, studentName: student.name, studentGrade: student.grade || 0,
      subject: test.subject, gradeFilter: String(test.grade), domainFilter: test.domain || 'all',
      score: g.score, total: g.total, pct: g.pct, byDomain: g.byDomain, byLevel: g.byLevel, durationSec: 0,
      testId: id, teacherId: me.uid, source: 'paper', answers: ans.map(a => (a < 0 ? -1 : a)), enteredBy: me.uid, createdAt: F.serverTimestamp()
    };
    const ref = F.doc(db, 'results', `${id}_${student.id}`);
    if (results[student.id]) await F.deleteDoc(ref);
    await F.setDoc(ref, r);
    results[student.id] = { ...r, createdAt: new Date() };
    return g;
  }
  const refreshAll = () => { fillPick(); drawTable(); drawStats(); drawAnalysis(); drawQueue(); };

  async function save() {
    const btn = work.querySelector('#saveBtn');
    if (!current) { msg.textContent = 'اختر الطالب صاحب الورقة أولاً.'; msg.className = 'form__msg err'; return; }
    if (unclear.size && !confirm(fmt(`ما زالت ${unclear.size} من الإجابات غير متحقق منها. هل تريد الاعتماد كما هي؟`))) return;
    const prev = results[current.id];
    if (prev && !confirm(`لدى ${current.name} نتيجة محفوظة (${prev.pct}٪). هل تريد استبدالها؟`)) return;
    btn.disabled = true;
    try {
      const g = await writeResult(current, answers);
      if (reviewing) { reviewing.uid = current.id; reviewing.answers = answers.slice(); reviewing.unclear = new Map(); reviewing.status = 'saved'; reviewing = null; }
      msg.textContent = fmt(`✔ اعتُمدت نتيجة ${current.name}: ${g.score} من ${g.total} (${g.pct}%).`); msg.className = 'form__msg ok';
      refreshAll();
      setTimeout(() => { work.hidden = true; (queue.length ? batchPanel : pick).scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 1400);
    } catch (e) {
      console.error(e);
      msg.textContent = errorText(e); msg.className = 'form__msg err';
    }
    btn.disabled = false;
  }

  // ---------- تصحيح مجموعة أوراق دفعة واحدة ----------
  const queue = [];
  const STATUS = {
    reading: ['badge--pending', '⏳ جارٍ القراءة'], ready: ['badge--active', '✅ جاهزة'], check: ['badge--mid', '⚠️ تحتاج تحققاً'],
    nostudent: ['badge--mid', '👤 حدّد الطالب'], dup: ['badge--mid', '⚠️ الطالب مكرر'], error: ['badge--suspended', '❌ تعذّرت القراءة'], saved: ['badge--active', '✔ اعتُمدت']
  };
  const statusOf = it => {
    if (it.status === 'saved' || it.status === 'reading') return it.status;
    if (it.err && !it.answers) return 'error';
    if (!it.uid) return 'nostudent';
    if (queue.some(o => o !== it && o.uid === it.uid && o.status !== 'saved')) return 'dup';
    return it.unclear.size || it.err ? 'check' : 'ready';
  };
  const bFiles = h('input', { type: 'file', accept: 'image/*', multiple: true, id: 'batchFiles', hidden: true });
  const qBox = h('div');
  const doneBox = h('div', { class: 'batch-done' });
  const approveBtn = h('button', { type: 'button', class: 'btn btn--primary', id: 'approveAll' });
  async function addFiles(files) {
    const list = [...files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
    for (const f of list) {
      const it = { name: f.name, status: 'reading', unclear: new Map(), answers: null, uid: null, err: '' };
      queue.push(it); drawQueue();
      try {
        const c = await imageToCanvas(f);
        const scan = scanSheet(c, n);
        const who = whoIs(c, scan);
        it.uid = who.uid; it.err = who.note;
        if (scan.ok) {
          it.answers = scan.answers.slice();
          it.unclear = new Map(scan.unclear.map(u => [u.q, u.reason]));
          drawScanOverlay(c, scan, test);
        } else it.err = 'لم تُحدَّد الورقة في الصورة: صوّرها مرة أخرى بحيث تظهر المربعات الأربعة.';
        it.canvas = c; it.thumb = c.toDataURL('image/jpeg', 0.5);
      } catch (e) { console.error(e); it.err = 'تعذّر فتح الصورة.'; }
      it.status = 'done';
      drawQueue();
    }
  }
  bFiles.addEventListener('change', () => { addFiles(bFiles.files).then(() => { bFiles.value = ''; }); });
  const drop = h('div', { class: 'batch-drop' },
    h('b', null, '📚 اسحب صور أوراق الإجابة هنا، أو اخترها مرة واحدة'),
    h('span', { class: 'muted' }, 'يتعرّف الموقع على كل طالب من رمز QR في ورقته، ويقرأ إجاباته، ويحدد الإجابات غير الواضحة لتتحقق منها.'),
    h('label', { class: 'btn btn--primary file-btn' }, '🗂 اختيار صور الأوراق', bFiles));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('is-over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('is-over'); addFiles(e.dataTransfer.files); });

  function review(it) {
    reviewing = it;
    startWork('مراجعة ورقة', it.uid || '');
    answers = it.answers ? it.answers.slice() : new Array(n).fill(-1);
    unclear = new Map(it.unclear);
    if (it.canvas) { it.canvas.className = 'scan-canvas'; canvasBox.replaceChildren(it.canvas); } else canvasBox.replaceChildren();
    if (it.err) { msg.textContent = '⚠️ ' + it.err; msg.className = 'form__msg err'; }
    drawGrid();
    work.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function drawQueue() {
    queue.forEach(it => { if (it.status !== 'saved' && it.status !== 'reading') it.status = statusOf(it); });
    const count = k => queue.filter(it => it.status === k).length;
    const ready = queue.filter(it => it.status === 'ready');
    approveBtn.textContent = fmt(`✅ اعتماد الأوراق الجاهزة (${ready.length})`);
    approveBtn.disabled = !ready.length;
    if (!queue.length) { qBox.replaceChildren(); return; }
    qBox.replaceChildren(
      h('div', { class: 'batch-sum' },
        ...['ready', 'check', 'nostudent', 'dup', 'error', 'saved', 'reading'].filter(k => count(k)).map(k => h('span', { class: 'badge ' + STATUS[k][0] }, fmt(`${STATUS[k][1]}: ${count(k)}`))),
        approveBtn),
      h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl batch-tbl' },
        h('thead', null, h('tr', null, ...['', 'الصورة', 'الطالب', 'الدرجة', 'الحالة', ''].map(t => h('th', null, t)))),
        h('tbody', null, queue.map((it, i) => {
          const sel = h('select', { 'aria-label': 'الطالب', disabled: it.status === 'saved' },
            h('option', { value: '' }, '— اختر الطالب —'), ...students.map(st => h('option', { value: st.id, selected: st.id === it.uid }, st.name)));
          sel.addEventListener('change', () => { it.uid = sel.value || null; if (it.err && /رمز QR|غير مكلّف/.test(it.err)) it.err = ''; drawQueue(); });
          const g = it.answers ? gradeAnswers(test, it.answers) : null;
          const st = STATUS[it.status] || STATUS.reading;
          return h('tr', null,
            h('td', { 'data-label': '#' }, fmt(i + 1)),
            h('td', { 'data-label': 'الصورة' }, it.thumb ? h('img', { class: 'thumb', src: it.thumb, alt: it.name }) : h('span', { class: 'muted' }, it.name)),
            h('td', { 'data-label': 'الطالب' }, sel),
            h('td', { 'data-label': 'الدرجة' }, g ? fmt(`${g.score} من ${g.total}`) : '—'),
            h('td', { 'data-label': 'الحالة' }, h('span', { class: 'badge ' + st[0] }, st[1]),
              it.unclear.size && it.status !== 'saved' ? h('small', { class: 'muted' }, fmt(` ${it.unclear.size} غير واضحة`)) : null,
              it.err ? h('small', { class: 'err', style: 'display:block' }, it.err) : null),
            h('td', { 'data-label': '' }, it.status === 'reading' || it.status === 'saved' ? '' : h('div', { class: 'row-actions' },
              h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => review(it) }, it.status === 'ready' ? 'عرض' : 'مراجعة'),
              h('button', { type: 'button', class: 'btn btn--xs btn--ghost', title: 'إزالة', onclick: () => { queue.splice(queue.indexOf(it), 1); drawQueue(); } }, '✕'))));
        })))));
  }
  approveBtn.addEventListener('click', async () => {
    const ready = queue.filter(it => it.status === 'ready');
    const over = ready.filter(it => results[it.uid]).length;
    if (over && !confirm(fmt(`${over} من هذه الأوراق لطلاب لديهم نتائج محفوظة، وستُستبدل. هل تريد المتابعة؟`))) return;
    approveBtn.disabled = true;
    const saved = [];
    for (const it of ready) {
      const student = students.find(st => st.id === it.uid);
      try { const g = await writeResult(student, it.answers); it.status = 'saved'; saved.push({ student, g }); }
      catch (e) { console.error(e); it.err = errorText(e); }
      drawQueue();
    }
    refreshAll();
    if (!saved.length) return;
    // تحليل فوري لما اعتُمد
    const avg = Math.round(saved.reduce((x, s) => x + s.g.pct, 0) / saved.length);
    const low = saved.filter(s => s.g.pct < 60);
    doneBox.replaceChildren(h('div', { class: 'notice notice--ok' },
      h('b', null, fmt(`✔ اعتُمدت ${saved.length} ورقة. متوسط الدفعة ${avg}%.`)),
      low.length ? h('p', null, fmt(`دون ٦٠٪: ${low.map(s => s.student.name).join('، ')}.`)) : h('p', null, 'لا يوجد طالب دون ٦٠٪ في هذه الدفعة.'),
      queue.some(it => ['check', 'nostudent', 'dup', 'error'].includes(it.status)) ? h('p', null, 'بقيت أوراق تحتاج مراجعتك في الجدول أعلاه.') : null,
      h('button', { type: 'button', class: 'btn btn--sm btn--primary', onclick: () => analysisBox.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, '📊 عرض تحليل النتائج المحدّث')));
  });
  const batchPanel = h('div', { class: 'panel', id: 'batchPanel' },
    h('div', { class: 'panel__head' }, h('h2', null, '📚 تصحيح مجموعة أوراق دفعة واحدة')),
    drop, qBox, doneBox);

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
    canGrade && students.length ? batchPanel : null,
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
