// لوحة التحكم: واجهة مختلفة لكل دور (طالب، معلم، مدرسة، مدير النظام)
import { auth, configured, db, F, onUser, logout, errorText, createAccount, changePassword, resetAccountPassword, deleteAccountAuth, USER_DOMAIN, usernameOf } from './fb.js?v=202612121833';
import { h, fmt, qN, sN, countAr, ROLES, STATUS, GRADES, SUBJECTS, dateText, toDate, downloadCSV, notConfiguredBox, PLANS, PAID_PLANS, TRIAL_DAYS, WHATSAPP, planState, LINK_DAYS, newLinkCode, normCode, linkChild } from './ui.js?v=202612121833';
import { pickQuestions, availableCount } from './exam-common.js?v=202612121833';
import { readNoorFile, nameKey } from './noor.js?v=202612121833';
import { advisorPanel } from './advisor.js?v=202612121833';
import { commandRoom } from './command-room.js?v=202612121833';
import { weeklyDialog } from './weekly.js?v=202612121833';
import { questionStates, mistakesOf, challengeStreak } from './progress.js?v=202612121833';
const getToken = () => auth.currentUser.getIdToken();

const BANK = window.NAFES_BANK || {};
const dN = n => countAr(n, ['يوم', 'يومان', 'أيام', 'يوماً']);
const app = document.getElementById('app');
// replaceChildren() would print «null» for skipped sections, so drop them first.
const show = (...nodes) => app.replaceChildren(...nodes.filter(Boolean));
const who = document.getElementById('who');

// ---------- Data helpers ----------
const list = async q => (await F.getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
const col = name => F.collection(db, name);
const byDateDesc = (a, b) => (toDate(b.createdAt) || 0) - (toDate(a.createdAt) || 0);
const avg = rs => rs.length ? Math.round(rs.reduce((s, r) => s + (r.pct || 0), 0) / rs.length) : null;
const pctText = p => p == null ? '—' : fmt(p + '%');
const durText = s => s == null ? '—' : fmt(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
const domainName = (subj, d) => (BANK[subj] && BANK[subj].domains[d] && BANK[subj].domains[d].name) || d;
const gradeText = g => GRADES[g] || '—';
// هل يدرّس المعلم هذا الطالب؟ (ربط من المدرسة، أو أنشأ حسابه بنفسه)
const taughtBy = (st, tid) => (st.teacherIds || []).includes(tid) || st.teacherId === tid;
// الفصل (الشعبة): نص قصير اختياري، مثل «١» أو «أ». المفتاح «الصف|الفصل»
const normSection = v => String(v ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/^(الفصل|فصل|الشعبة|شعبة)\s*/, '').replace(/\s+/g, ' ').trim().slice(0, 10);
const classKey = (g, sec) => `${g}|${normSection(sec)}`;
const classLabel = (g, sec) => `${GRADES[g] || ''}` + (normSection(sec) ? ` — فصل ${fmt(normSection(sec))}` : ' — بدون فصل');
const bySection = (a, b) => (a.grade - b.grade) || String(a.section || '').localeCompare(String(b.section || ''), 'ar', { numeric: true }) || a.name.localeCompare(b.name, 'ar');

async function setStatus(user, status) {
  const batch = F.writeBatch(db);
  batch.update(F.doc(db, 'users', user.id), { status });
  if (user.role === 'school') {
    const upd = { status };
    // المدرسة الجديدة تبدأ بتجربة مجانية عند تفعيلها أول مرة (المدير فقط يملك ذلك)
    const snap = status === 'active' ? await F.getDoc(F.doc(db, 'schools', user.id)).catch(() => null) : null;
    if (snap && snap.exists() && !snap.data().plan) { upd.plan = 'trial'; upd.planUntil = F.Timestamp.fromDate(new Date(Date.now() + TRIAL_DAYS * 864e5)); }
    batch.update(F.doc(db, 'schools', user.id), upd);
    user.schoolPlan = upd.plan ? upd : user.schoolPlan;
  }
  await batch.commit();
  user.status = status;
}

// ---------- الاشتراك ----------
// رسالة المنع إن كانت الباقة منتهية أو ممتلئة، وإلا null
function planBlock(ps, studentsCount = 0, adding = 0) {
  if (!ps.active) return `انتهى اشتراك المدرسة (${ps.name}). جدّد الباقة لمتابعة إنشاء الاختبارات والحسابات؛ النتائج والتقارير السابقة تبقى متاحة.`;
  if (adding && studentsCount + adding > ps.limit) return `باقتك (${ps.name}) تسمح بـ ${sN(ps.limit)}، ولديك ${fmt(studentsCount)}. اطلب ترقية الباقة لإضافة المزيد.`;
  return null;
}

function subscriptionPanel(school, studentsCount, onChange, defPlan = 'school') {
  const ps = planState(school);
  const usage = ps.limit === Infinity ? null : Math.min(100, Math.round(studentsCount / ps.limit * 100));
  const pick = h('select', { id: 'planReq', 'aria-label': 'الباقة المطلوبة' },
    PAID_PLANS.map(k => h('option', { value: k, selected: k === (ps.requested || (ps.plan === 'trial' ? defPlan : ps.plan)) }, `${PLANS[k].name} — ${PLANS[k].price}`)));
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const ask = h('button', { type: 'button', class: 'btn btn--xs btn--primary' }, ps.requested ? 'تحديث الطلب' : 'طلب الباقة');
  ask.addEventListener('click', async () => {
    ask.disabled = true;
    try {
      await F.updateDoc(F.doc(db, 'schools', school.id), { requestedPlan: pick.value });
      school.requestedPlan = pick.value;
      msg.textContent = `✔ أُرسل طلب «${PLANS[pick.value].name}». لإتمام الدفع والتفعيل تواصل معنا عبر واتساب.`; msg.className = 'form__msg ok';
      if (onChange) setTimeout(onChange, 1500);
    } catch (e) { console.error(e); msg.textContent = errorText(e); msg.className = 'form__msg err'; ask.disabled = false; }
  });
  const status = !ps.set ? h('span', { class: 'badge badge--pending' }, 'لم تُحدَّد باقة')
    : !ps.active ? h('span', { class: 'badge badge--suspended' }, 'منتهية')
    : h('span', { class: 'badge ' + (ps.days != null && ps.days <= 14 ? 'badge--mid' : 'badge--active') }, ps.days != null ? `متبقٍ ${dN(ps.days)}` : 'مفعّلة');
  return h('section', { class: 'panel sub-panel' + (ps.set && !ps.active ? ' sub-panel--expired' : '') },
    h('div', { class: 'panel__head' }, h('h2', null, '💎 الاشتراك'), status),
    h('div', { class: 'sub-grid' },
      h('div', null, h('span', { class: 'muted' }, 'الباقة الحالية'), h('b', null, ps.set ? ps.name : '—')),
      h('div', null, h('span', { class: 'muted' }, 'تنتهي في'), h('b', null, ps.until ? dateText(ps.until) : '—')),
      h('div', null, h('span', { class: 'muted' }, 'الطلاب'), h('b', null, fmt(ps.limit === Infinity ? `${studentsCount} (بلا حد)` : `${studentsCount} من ${ps.limit}`)),
        usage != null ? h('div', { class: 'bd__track' }, h('span', { class: usage >= 90 ? 'is-low' : usage >= 70 ? 'is-mid' : 'is-high', style: `width:${Math.max(usage, 3)}%` })) : null)),
    ps.set && !ps.active ? h('div', { class: 'notice notice--warn' }, h('b', null, 'انتهى الاشتراك.'), h('p', null, 'النتائج والتقارير متاحة، لكن إنشاء الاختبارات والحسابات متوقف حتى التجديد.')) : null,
    ps.requested ? h('p', { class: 'muted' }, `طلبك الحالي: ${(PLANS[ps.requested] || {}).name || ps.requested} — بانتظار التفعيل من إدارة المنصة.`) : null,
    h('div', { class: 'add-form__actions' }, h('label', { class: 'stu-filter' }, ps.set && ps.plan !== 'trial' ? 'تجديد أو ترقية:' : 'اطلب باقة:', pick), ask, msg),
    h('div', { class: 'wa-line' },
      h('a', { class: 'btn btn--xs btn--wa', href: WHATSAPP, target: '_blank', rel: 'noopener' }, '💬 للدفع والتفعيل: تواصل عبر واتساب'),
      h('span', { class: 'hint' }, h('a', { href: 'index.html#plans' }, 'قارن بين الباقات'), ' · يُفعَّل الاشتراك بعد إتمام الدفع.')));
}

// ---------- UI building blocks ----------
function statCards(items) {
  return h('div', { class: 'stat-cards' }, items.map(([icon, label, value]) =>
    h('div', { class: 'stat-card' },
      h('span', { class: 'stat-card__icon' }, icon),
      h('div', null, h('strong', null, typeof value === 'number' ? fmt(value) : value), h('span', null, label)))));
}

function panel(title, actions, ...content) {
  return h('section', { class: 'panel' },
    h('div', { class: 'panel__head' }, h('h2', null, title), actions ? h('div', { class: 'panel__actions' }, actions) : null),
    ...content);
}

function table(columns, rows, empty = 'لا توجد بيانات بعد.') {
  if (!rows.length) return h('p', { class: 'empty' }, empty);
  return h('div', { class: 'tbl-wrap' },
    h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, columns.map(c => h('th', null, c[0])))),
      h('tbody', null, rows.map(r => h('tr', null, columns.map(c => h('td', { 'data-label': c[0] }, c[1](r))))))));
}

const badge = s => h('span', { class: 'badge badge--' + s }, STATUS[s] || s);

function actionBtn(text, cls, fn, after) {
  const b = h('button', { type: 'button', class: 'btn btn--xs ' + cls }, text);
  b.addEventListener('click', async () => {
    b.disabled = true;
    try { await fn(); after(); } catch (e) { console.error(e); alert(errorText(e)); b.disabled = false; }
  });
  return b;
}

function statusActions(user, after, me) {
  if (me && user.id === me.uid) return h('span', { class: 'muted' }, 'حسابك');
  const out = [];
  if (user.status !== 'active') out.push(actionBtn(user.status === 'pending' ? 'قبول' : 'تفعيل', 'btn--ok', () => setStatus(user, 'active'), after));
  if (user.status !== 'suspended') out.push(actionBtn(user.status === 'pending' ? 'رفض' : 'إيقاف', 'btn--danger', () => setStatus(user, 'suspended'), after));
  return h('div', { class: 'row-actions' }, out);
}

function bars(rows) {
  return h('div', { class: 'quiz__breakdown quiz__breakdown--flat' }, rows.map(([label, ok, n]) => {
    const pct = n ? Math.round((ok / n) * 100) : 0;
    return h('div', { class: 'bd' },
      h('div', { class: 'bd__label' }, h('span', null, label), h('span', { class: 'bd__val' }, fmt(`${ok} من ${n} (${pct}%)`))),
      h('div', { class: 'bd__track' }, h('span', {
        class: pct >= 80 ? 'is-high' : pct >= 50 ? 'is-mid' : 'is-low',
        style: `width:${Math.max(pct, 3)}%`
      })));
  }));
}

// تقرير لكل مادة: عدد الاختبارات ومتوسطها والأداء في كل معيار
function subjectReport(results) {
  const subjects = Object.keys(SUBJECTS).filter(s => results.some(r => r.subject === s));
  if (!subjects.length) return h('p', { class: 'empty' }, 'لا توجد نتائج اختبارات بعد.');
  return h('div', { class: 'subj-grid' }, subjects.map(s => {
    const rs = results.filter(r => r.subject === s);
    const dom = {};
    rs.forEach(r => Object.entries(r.byDomain || {}).forEach(([d, v]) => {
      dom[d] = dom[d] || { ok: 0, n: 0 };
      dom[d].ok += v.ok; dom[d].n += v.n;
    }));
    const order = Object.keys((BANK[s] && BANK[s].domains) || dom);
    return h('article', { class: 'subj' },
      h('header', { class: 'subj__head' },
        h('h3', null, `${(BANK[s] && BANK[s].icon) || ''} ${SUBJECTS[s]}`),
        h('span', { class: 'chip' }, 'المتوسط ' + pctText(avg(rs)))),
      h('p', { class: 'muted' }, fmt(`عدد الاختبارات: ${rs.length}`)),
      bars(order.filter(d => dom[d]).map(d => [domainName(s, d), dom[d].ok, dom[d].n])));
  }));
}

const MODE_NAMES = { challenge: '⚡ تحدي', adaptive: '🎯 تكيفي', mistakes: '📒 دفتر الأخطاء' };

// الطالب: التحدي اليومي، ودفتر الأخطاء، والاختبار التكيفي، والتقرير الأسبوعي
function dailyPanel(me, results, tests) {
  const st = challengeStreak(results);
  const mist = mistakesOf(questionStates(results, tests));
  const g = GRADES[me.grade] ? `&g=${me.grade}` : '';
  const bySubj = Object.keys(SUBJECTS).map(s => [s, mist.filter(m => m.subject === s).length]).filter(x => x[1]);
  const lastAd = results.filter(r => r.mode === 'adaptive').sort(byDateDesc)[0];
  const tile = (cls, icon, title, value, text, href, btn) => h('div', { class: 'daily__tile ' + cls },
    h('span', { class: 'daily__icon' }, icon), h('b', null, title), h('strong', null, value), h('p', { class: 'muted' }, text),
    h('a', { class: 'btn btn--xs btn--primary', href }, btn));
  return panel('⚡ تدريبك اليومي', h('div', { class: 'panel__actions' },
      h('button', { type: 'button', class: 'btn btn--xs btn--ghost', id: 'weeklyBtn', onclick: () => weeklyDialog(me, results, { schoolName: me.schoolName || '' }) }, '📅 تقريري الأسبوعي لأسرتي')),
    h('div', { class: 'daily' },
      tile('daily__tile--fire', '🔥', 'تحدي ٥ دقائق', st.streak ? `سلسلة ${fmt(st.streak)}` : 'ابدأ اليوم',
        st.today ? 'أنجزت تحدي اليوم ✔ عُد غداً لتزيد سلسلتك.' : st.streak ? 'أكمل تحدي اليوم لتحافظ على سلسلتك.' : 'خمس دقائق يومياً من الأسئلة السريعة.',
        `index.html?mode=challenge${g}#practice`, st.today ? 'تحدٍّ آخر' : 'ابدأ التحدي'),
      tile('daily__tile--book', '📒', 'دفتر أخطائي', qN(mist.length),
        mist.length ? bySubj.map(([s, n]) => `${SUBJECTS[s]} ${fmt(n)}`).join(' · ') : 'لا توجد أخطاء محفوظة. كل سؤال تخطئ فيه يُجمع هنا.',
        `index.html?mode=mistakes${bySubj[0] ? '&s=' + bySubj[0][0] : ''}#practice`, 'أعد حل أخطائي'),
      tile('daily__tile--ad', '🎯', 'الاختبار التكيفي', lastAd ? pctText(lastAd.pct) : 'اعرف مستواك',
        lastAd ? `آخر اختبار تكيفي: ${dateText(lastAd.createdAt)} في ${SUBJECTS[lastAd.subject] || ''}.` : 'تتغير صعوبة الأسئلة حسب إجاباتك.',
        `index.html?mode=adaptive${g}#practice`, 'ابدأ')));
}

function resultsTable(results, { showStudent = true, showSchool = false, schools = {} } = {}) {
  const cols = [];
  if (showStudent) cols.push(['الطالب', r => r.studentName || '—'], ['الصف', r => gradeText(r.studentGrade)]);
  if (showSchool) cols.push(['المدرسة', r => (schools[r.schoolId] && schools[r.schoolId].name) || 'بدون مدرسة']);
  cols.push(
    ['المادة', r => (SUBJECTS[r.subject] || r.subject) + (MODE_NAMES[r.mode] ? ' · ' + MODE_NAMES[r.mode] : '')],
    ['المعيار', r => r.domainFilter === 'all' ? 'جميع المعايير' : domainName(r.subject, r.domainFilter)],
    ['الدرجة', r => fmt(`${r.score} من ${r.total}`)],
    ['النسبة', r => h('b', { class: r.pct >= 80 ? 'ok' : r.pct >= 50 ? 'mid' : 'err' }, pctText(r.pct))],
    ['الزمن', r => durText(r.durationSec)],
    ['التاريخ', r => dateText(r.createdAt)]
  );
  return table(cols, results);
}

function studentRows(students, results) {
  return students.map(s => {
    const rs = results.filter(r => r.uid === s.id).sort(byDateDesc);
    return { ...s, tests: rs.length, avg: avg(rs), last: rs[0] && rs[0].createdAt };
  });
}

function resultsCSV(results, schools = {}) {
  downloadCSV('nafes-results.csv', [
    ['الطالب', 'الصف', 'المدرسة', 'المادة', 'الدرجة', 'عدد الأسئلة', 'النسبة', 'الزمن بالثواني', 'التاريخ'],
    ...results.map(r => [r.studentName, gradeText(r.studentGrade), (schools[r.schoolId] && schools[r.schoolId].name) || '',
      SUBJECTS[r.subject] || r.subject, r.score, r.total, r.pct, r.durationSec, dateText(r.createdAt)])
  ]);
}

function message(icon, title, text, ...extra) {
  return h('div', { class: 'notice notice--center' }, h('div', { class: 'notice__icon' }, icon), h('h2', null, title), h('p', null, text), ...extra);
}

// ---------- Views ----------
async function studentView(me) {
  const [results, tests] = await Promise.all([
    list(F.query(col('results'), F.where('uid', '==', me.uid))),
    list(F.query(col('tests'), F.where('studentIds', 'array-contains', me.uid))).catch(() => [])
  ]);
  results.sort(byDateDesc); tests.sort(byDateDesc);
  const best = results.length ? Math.max(...results.map(r => r.pct)) : null;
  const done = new Map(results.filter(r => r.testId).map(r => [r.testId, r]));
  const pending = tests.filter(t => !done.has(t.id)).length;
  show(
    h('div', { class: 'dash__head' },
      h('div', null, h('h1', null, `أهلاً ${me.name} 👋`), h('p', { class: 'muted' }, `الصف ${gradeText(me.grade)} · ${me.schoolName || 'حساب مستقل'}`)),
      h('a', { class: 'btn btn--primary', href: 'index.html#practice' }, 'تدرّب الآن')),
    statCards([['📝', 'اختبارات منجزة', results.length], ['📊', 'متوسط النسبة', pctText(avg(results))], ['🏆', 'أفضل نتيجة', pctText(best)], ['📌', 'اختبارات بانتظارك', pending]]),
    dailyPanel(me, results, tests),
    tests.length ? panel('اختبارات من معلميك ومدرستك', null, table([
      ['الاختبار', t => t.title], ['المادة', t => SUBJECTS[t.subject] || ''], ['من', t => t.ownerName || '—'], ['الأسئلة', t => fmt(t.items.length)],
      ['النتيجة', t => done.has(t.id) ? h('b', { class: done.get(t.id).pct >= 80 ? 'ok' : done.get(t.id).pct >= 50 ? 'mid' : 'err' }, pctText(done.get(t.id).pct)) : h('span', { class: 'badge badge--pending' }, 'لم يُحل')],
      ['', t => h('a', { class: 'btn btn--xs ' + (done.has(t.id) ? 'btn--ghost' : 'btn--primary'), href: `exam.html?id=${encodeURIComponent(t.id)}` }, done.has(t.id) ? 'مراجعة الإجابات' : 'ابدأ الاختبار')]
    ], tests)) : null,
    (() => {
      const weak = Object.keys(SUBJECTS).flatMap(s => weakDomains(results, s).map(w => ({ s, ...w })));
      return results.length ? panel('مهارات تحتاج إلى تحسين', null, weak.length
        ? h('div', null, h('p', { class: 'muted' }, 'معايير كانت نسبتك فيها أقل من ٦٠٪. تدرّب عليها من صفحة التدريب باختيار المادة والمعيار.'),
          h('ul', { class: 'weak-list' }, weak.map(w => h('li', null, h('b', null, domainName(w.s, w.d)), ` (${SUBJECTS[w.s]}) `, pctB(w.p)))))
        : h('p', { class: 'ok' }, 'أحسنت! لا توجد معايير دون ٦٠٪ في نتائجك.')) : null;
    })(),
    panel('مستواك في كل معيار', null, subjectReport(results)),
    panel('سجل الاختبارات', null, resultsTable(results, { showStudent: false })),
    me.schoolId ? null : await joinCodePanel(me),
    await parentLinkPanel(me));
}

// ---------- الانضمام إلى مدرسة ----------
// المعلم أو الطالب غير المرتبط بمدرسة: ينشئ رمزاً ويعطيه لإدارة مدرسته لتضمّه إليها
async function joinCodePanel(me) {
  let codes;
  try { codes = await list(F.query(col('joinCodes'), F.where('userId', '==', me.uid))); }
  catch (e) { console.warn('join codes unavailable', e); return null; }
  const box = h('div');
  const draw = () => {
    const live = codes.filter(c => toDate(c.expiresAt) > new Date()).sort(byDateDesc)[0];
    const gen = h('button', { type: 'button', class: 'btn btn--xs btn--primary', id: 'joinGen' }, live ? 'رمز جديد' : 'إنشاء رمز الانضمام');
    gen.addEventListener('click', async () => {
      gen.disabled = true;
      try {
        await Promise.all(codes.map(c => F.deleteDoc(F.doc(db, 'joinCodes', c.id)).catch(() => {})));
        const id = newLinkCode(), expiresAt = new Date(Date.now() + LINK_DAYS * 864e5);
        await F.setDoc(F.doc(db, 'joinCodes', id), { userId: me.uid, name: me.name || '', role: me.role, subject: me.subject || '', grade: me.grade || 0,
          expiresAt: F.Timestamp.fromDate(expiresAt), createdAt: F.serverTimestamp() });
        codes = [{ id, expiresAt, createdAt: new Date() }];
        draw();
      } catch (e) { console.error(e); alert(errorText(e)); gen.disabled = false; }
    });
    box.replaceChildren(
      h('p', { class: 'muted' }, me.role === 'teacher'
        ? 'أعطِ هذا الرمز لإدارة مدرستك؛ تدخله في لوحتها فتربطك بالمدرسة. الرمز صالح ٧ أيام.'
        : 'إذا طلبت مدرستك ضمّك إليها فأعطها هذا الرمز؛ تدخله في لوحتها فيتابع معلموك نتائجك. الرمز صالح ٧ أيام.'),
      live ? h('div', { class: 'link-code' }, h('code', { dir: 'ltr', id: 'joinCode' }, live.id.replace(/(.{4})/, '$1-')), h('small', { class: 'muted' }, `صالح حتى ${dateText(live.expiresAt)}`)) : null,
      h('div', { class: 'add-form__actions' }, gen));
  };
  draw();
  return panel('🏫 الانضمام إلى مدرسة', null, box);
}

// المدرسة: إدخال رمز الانضمام لضمّ معلم أو طالب إليها
function schoolJoinPanel(me, { guard, onJoined }) {
  const input = h('input', { type: 'text', id: 'joinInput', dir: 'ltr', maxlength: 12, placeholder: 'مثال: ABCD-2345', autocomplete: 'off' });
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const preview = h('div');
  const find = h('button', { type: 'button', class: 'btn btn--primary', id: 'joinFind' }, 'تحقق من الرمز');
  const say = (t, cls = '') => { msg.textContent = t; msg.className = 'form__msg ' + cls; };
  find.addEventListener('click', async () => {
    const code = normCode(input.value);
    preview.replaceChildren();
    if (code.length < 8) return say('الرمز يتكون من ٨ أحرف وأرقام. تأكد منه.', 'err');
    find.disabled = true; say('جارٍ التحقق…');
    let c = null;
    try { const snap = await F.getDoc(F.doc(db, 'joinCodes', code)); c = snap.exists() ? snap.data() : null; }
    catch (e) { console.warn(e); }
    find.disabled = false;
    if (!c) return say('الرمز غير صحيح. اطلب من المعلم أو الطالب رمزاً جديداً من حسابه.', 'err');
    if (toDate(c.expiresAt) <= new Date()) return say('انتهت صلاحية الرمز. اطلب رمزاً جديداً.', 'err');
    say('');
    const detail = c.role === 'teacher' ? `معلم ${SUBJECTS[c.subject] || ''}` : `طالب ${gradeText(c.grade)}`;
    const ok = h('button', { type: 'button', class: 'btn btn--ok', id: 'joinConfirm' }, `ضمّ ${c.name} إلى المدرسة`);
    ok.addEventListener('click', async () => {
      const block = c.role === 'student' && guard ? guard(1) : null;
      if (block) return say(block, 'err');
      ok.disabled = true; say('جارٍ الربط…');
      try {
        await F.updateDoc(F.doc(db, 'users', c.userId), { schoolId: me.uid, schoolName: me.schoolName, city: me.city || '', status: 'active', joinCode: code });
        const snap = await F.getDoc(F.doc(db, 'users', c.userId));
        say(`✔ تم ضمّ ${c.name} إلى المدرسة${c.role === 'teacher' ? '، وفُعّل حسابه. اربطه الآن بطلابه من قسم «المعلمون وربطهم بالطلاب».' : '.'}`, 'ok');
        input.value = ''; preview.replaceChildren();
        onJoined({ id: c.userId, ...snap.data() });
      } catch (e) {
        console.error(e); ok.disabled = false;
        say(e.code === 'permission-denied' ? 'تعذّر الربط: الحساب مرتبط بمدرسة أخرى، أو انتهى اشتراك المدرسة.' : errorText(e), 'err');
      }
    });
    preview.replaceChildren(h('div', { class: 'notice notice--ok' }, h('b', null, c.name), ' — ', detail, h('div', { class: 'add-form__actions' }, ok)));
  });
  return panel('🔗 ضمّ معلم أو طالب برمز الانضمام', null,
    h('p', { class: 'muted' }, 'لا تظهر المدارس عند التسجيل. يسجّل المعلم حسابه، ثم يعطيك «رمز الانضمام» من لوحة التحكم في حسابه؛ أدخله هنا لتربطه بالمدرسة ويُفعَّل حسابه.'),
    h('div', { class: 'add-form' }, h('label', null, 'رمز الانضمام', input), h('div', { class: 'add-form__actions' }, find, msg), preview));
}

// ---------- ربط المعلم بطلابه (للمدرسة) ----------
function linkStudentsDialog(teacher, students, onDone) {
  const active = students.filter(st => st.status === 'active').sort(bySection);
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const search = h('input', { type: 'search', placeholder: 'بحث بالاسم' });
  const keys = [...new Set(active.map(st => classKey(st.grade, st.section)))];
  const groups = keys.map(k => {
    const inCls = active.filter(st => classKey(st.grade, st.section) === k);
    const boxes = inCls.map(st => h('label', { 'data-name': st.name },
      h('input', { type: 'checkbox', 'data-uid': st.id, checked: taughtBy(st, teacher.id), disabled: st.teacherId === teacher.id }), st.name,
      st.teacherId === teacher.id ? h('small', { class: 'muted' }, ' (أنشأ حسابه)') : null));
    const all = h('input', { type: 'checkbox' });
    all.addEventListener('change', () => boxes.forEach(b => { const c = b.querySelector('input'); if (!c.disabled && !b.hidden) c.checked = all.checked; }));
    const hasSec = active.some(st => st.grade === inCls[0].grade && normSection(st.section));
    return h('fieldset', { class: 'link-grade' }, h('legend', null, h('label', null, all, ` ${hasSec ? classLabel(inCls[0].grade, inCls[0].section) : GRADES[inCls[0].grade]} — تحديد الكل`)), h('div', { class: 'stu-pick' }, ...boxes));
  });
  search.addEventListener('input', () => {
    const q = search.value.trim();
    groups.forEach(gr => gr.querySelectorAll('label[data-name]').forEach(l => { l.hidden = q && !l.dataset.name.includes(q); }));
  });
  const save = h('button', { type: 'button', class: 'btn btn--primary' }, 'حفظ الربط');
  const dlg = h('dialog', { class: 'dlg dlg--wide' },
    h('h2', null, `🔗 طلاب ${teacher.name}`),
    h('p', { class: 'muted' }, `${SUBJECTS[teacher.subject] || ''} — حدّد الطلاب الذين يدرّسهم هذا المعلم. سيرى نتائجهم وتقاريرهم فقط، ويختار منهم عند إنشاء الاختبارات.`),
    active.length ? search : null,
    ...(groups.length ? groups : [h('p', { class: 'empty' }, 'لا يوجد طلاب مفعّلون في المدرسة بعد.')]),
    h('div', { class: 'add-form__actions' }, save, h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => dlg.close() }, 'إغلاق'), msg));
  save.addEventListener('click', async () => {
    const want = new Set([...dlg.querySelectorAll('input[data-uid]:checked')].map(c => c.dataset.uid));
    const changes = active.filter(st => st.teacherId !== teacher.id && (want.has(st.id) !== (st.teacherIds || []).includes(teacher.id)));
    if (!changes.length) { dlg.close(); return; }
    save.disabled = true;
    try {
      for (let i = 0; i < changes.length; i += 400) {
        const batch = F.writeBatch(db);
        changes.slice(i, i + 400).forEach(st => batch.update(F.doc(db, 'users', st.id),
          { teacherIds: want.has(st.id) ? F.arrayUnion(teacher.id) : F.arrayRemove(teacher.id) }));
        await batch.commit();
      }
      changes.forEach(st => {
        const ids = new Set(st.teacherIds || []);
        if (want.has(st.id)) ids.add(teacher.id); else ids.delete(teacher.id);
        st.teacherIds = [...ids];
      });
      msg.textContent = `✔ حُفظ الربط: عدد طلاب ${teacher.name} الآن ${fmt(active.filter(st => taughtBy(st, teacher.id)).length)}.`; msg.className = 'form__msg ok';
      setTimeout(() => { dlg.close(); onDone(); }, 900);
    } catch (e) { console.error(e); msg.textContent = errorText(e); msg.className = 'form__msg err'; save.disabled = false; }
  });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

// ---------- الفصول وربطها بالمعلمين (للمدرسة، اختياري) ----------
// ربط الفصل بمعلم يربط كل طلابه به، ويُربط به تلقائياً كل طالب يُضاف إلى الفصل لاحقاً
function classesPanel(me, schoolDoc, students, teachers, onChange) {
  const map = () => schoolDoc.classTeachers || {};
  const active = students.filter(st => st.status === 'active');
  const keys = [...new Set(active.map(st => classKey(st.grade, st.section)))]
    .sort((a, b) => { const [ga, sa] = a.split('|'), [gb, sb] = b.split('|'); return ga - gb || sa.localeCompare(sb, 'ar', { numeric: true }); });
  const tName = id => (teachers.find(t => t.id === id) || {}).name;
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const say = (t, c = '') => { msg.textContent = t; msg.className = 'form__msg ' + c; };
  async function setClass(k, tid, link) {
    const [g, sec] = k.split('|');
    const inCls = active.filter(st => classKey(st.grade, st.section) === k);
    if (link && inCls.some(st => !taughtBy(st, tid) && (st.teacherIds || []).length >= 20)) return say('بعض طلاب الفصل مرتبطون بـ ٢٠ معلماً (الحد الأعلى).', 'err');
    const next = { ...map() };
    const cur = new Set(next[k] || []);
    if (link) cur.add(tid); else cur.delete(tid);
    if (cur.size) next[k] = [...cur]; else delete next[k];
    say('جارٍ الحفظ…');
    try {
      for (let i = 0; i < inCls.length; i += 400) {
        const batch = F.writeBatch(db);
        inCls.slice(i, i + 400).forEach(st => { if (st.teacherId !== tid) batch.update(F.doc(db, 'users', st.id), { teacherIds: link ? F.arrayUnion(tid) : F.arrayRemove(tid) }); });
        if (i === 0) batch.update(F.doc(db, 'schools', me.uid), { classTeachers: next });
        await batch.commit();
      }
      if (!inCls.length) await F.updateDoc(F.doc(db, 'schools', me.uid), { classTeachers: next });
      schoolDoc.classTeachers = next;
      inCls.forEach(st => { const ids = new Set(st.teacherIds || []); if (link) ids.add(tid); else if (st.teacherId !== tid) ids.delete(tid); st.teacherIds = [...ids]; });
      say(link ? `✔ رُبط ${classLabel(g, sec)} بـ ${tName(tid)} (${sN(inCls.length)}).` : `✔ أُلغي ربط ${tName(tid)} بـ ${classLabel(g, sec)}.`, 'ok');
      setTimeout(onChange, 900);
    } catch (e) { console.error(e); say(errorText(e), 'err'); }
  }
  const actT = teachers.filter(t => t.status === 'active');
  const rows = keys.map(k => { const [g, sec] = k.split('|'); return { k, g: Number(g), sec, n: active.filter(st => classKey(st.grade, st.section) === k).length, tids: (map()[k] || []).filter(tName) }; });
  return panel('🏫 الفصول وربطها بالمعلمين (اختياري)',
    h('button', { type: 'button', class: 'btn btn--xs btn--ghost', id: 'sectionsBtn', onclick: () => sectionsDialog(active, map(), onChange) }, '🗂 توزيع الطلاب على الفصول'),
    h('p', { class: 'muted' }, 'اربط الفصل كاملاً بمعلم بضغطة واحدة: يُربط به كل طلاب الفصل، وكل طالب يُضاف إلى الفصل لاحقاً. ويبقى الربط الفردي من «المعلمون وربطهم بالطلاب» متاحاً.'),
    msg,
    table([
      ['الفصل', r => h('b', null, classLabel(r.g, r.sec))], ['الطلاب', r => fmt(r.n)],
      ['المعلمون المرتبطون', r => r.tids.length ? h('div', { class: 'chips' }, r.tids.map(tid => h('span', { class: 'chip' }, tName(tid), ' ',
        h('button', { type: 'button', class: 'chip__x', title: 'إلغاء الربط', 'aria-label': `إلغاء ربط ${tName(tid)}`, onclick: () => { if (confirm(`إلغاء ربط ${tName(tid)} بـ ${classLabel(r.g, r.sec)}؟ سيُزال من طلاب الفصل.`)) setClass(r.k, tid, false); } }, '×'))))
        : h('span', { class: 'muted' }, 'غير مرتبط')],
      ['ربط معلم', r => {
        const left = actT.filter(t => !r.tids.includes(t.id));
        if (!left.length) return h('span', { class: 'muted' }, actT.length ? '—' : 'لا يوجد معلمون');
        const sel = h('select', { class: 'mini-select', 'aria-label': 'المعلم', 'data-class': r.k }, left.map(t => h('option', { value: t.id }, `${t.name} (${SUBJECTS[t.subject] || ''})`)));
        return h('div', { class: 'row-actions' }, sel, h('button', { type: 'button', class: 'btn btn--xs btn--primary', 'data-link': r.k, onclick: e => { e.target.disabled = true; setClass(r.k, sel.value, true); } }, '🔗 ربط الفصل'));
      }]
    ], rows, 'لا يوجد طلاب مفعّلون بعد.'));
}

// توزيع الطلاب على الفصول: تحديد فصل كل طالب، ويُحدَّث ربطه بمعلمي الفصل
function sectionsDialog(students, classMap, onDone) {
  const sorted = students.slice().sort(bySection);
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const grades = Object.keys(GRADES).map(Number).filter(g => sorted.some(st => st.grade === g));
  const groups = grades.map(g => {
    const bulk = h('input', { type: 'text', maxlength: 10, placeholder: 'الفصل', class: 'sec-in' });
    const rows = sorted.filter(st => st.grade === g).map(st => h('label', { class: 'sec-row' },
      h('input', { type: 'checkbox', 'data-pick': st.id }), h('span', null, st.name),
      h('input', { type: 'text', maxlength: 10, class: 'sec-in', 'data-uid': st.id, value: normSection(st.section), 'aria-label': `فصل ${st.name}` })));
    const apply = h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => {
      const picked = rows.filter(r => r.querySelector('[data-pick]').checked);
      (picked.length ? picked : rows).forEach(r => { r.querySelector('[data-uid]').value = bulk.value; });
    } }, 'تعيين للمحدَّدين (أو للكل)');
    return h('fieldset', { class: 'link-grade' }, h('legend', null, GRADES[g]),
      h('div', { class: 'row-actions' }, bulk, apply), h('div', { class: 'sec-grid' }, ...rows));
  });
  const save = h('button', { type: 'button', class: 'btn btn--primary', id: 'sectionsSave' }, 'حفظ الفصول');
  const dlg = h('dialog', { class: 'dlg dlg--wide' },
    h('h2', null, '🗂 توزيع الطلاب على الفصول'),
    h('p', { class: 'muted' }, 'اكتب فصل كل طالب (مثل ١ أو ٢ أو أ)، أو حدّد مجموعة واكتب الفصل واضغط «تعيين». عند نقل طالب إلى فصل يُربط بمعلمي فصله الجديد، ويُزال ربطه بمعلمي فصله السابق.'),
    ...(groups.length ? groups : [h('p', { class: 'empty' }, 'لا يوجد طلاب مفعّلون بعد.')]),
    h('div', { class: 'add-form__actions' }, save, h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => dlg.close() }, 'إغلاق'), msg));
  save.addEventListener('click', async () => {
    const changes = [];
    dlg.querySelectorAll('input[data-uid]').forEach(i => {
      const st = sorted.find(x => x.id === i.dataset.uid), sec = normSection(i.value);
      if (st && sec !== normSection(st.section)) changes.push({ st, sec });
    });
    if (!changes.length) { dlg.close(); return; }
    save.disabled = true; msg.textContent = 'جارٍ الحفظ…'; msg.className = 'form__msg';
    try {
      const plan = changes.map(({ st, sec }) => {
        const oldT = classMap[classKey(st.grade, st.section)] || [], newT = classMap[classKey(st.grade, sec)] || [];
        const ids = new Set(st.teacherIds || []);
        oldT.filter(t => !newT.includes(t) && t !== st.teacherId).forEach(t => ids.delete(t));
        newT.forEach(t => ids.add(t));
        return { st, sec, ids: [...ids].slice(0, 20) };
      });
      for (let i = 0; i < plan.length; i += 400) {
        const batch = F.writeBatch(db);
        plan.slice(i, i + 400).forEach(({ st, sec, ids }) => batch.update(F.doc(db, 'users', st.id), { section: sec, teacherIds: ids }));
        await batch.commit();
      }
      plan.forEach(({ st, sec, ids }) => { st.section = sec; st.teacherIds = ids; });
      msg.textContent = `✔ حُفظ فصل ${sN(plan.length)}.`; msg.className = 'form__msg ok';
      setTimeout(() => { dlg.close(); onDone(); }, 900);
    } catch (e) { console.error(e); msg.textContent = errorText(e); msg.className = 'form__msg err'; save.disabled = false; }
  });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

// المدرسة: تعديل حساب معلم أو طالب بعد إنشائه (الاسم، والصف والفصل أو المادة، وكلمة مرور جديدة)
function editMemberDialog(m, { creds = [], classMap = {}, onDone, students = [] }) {
  const isStu = m.role === 'student';
  const cred = (creds || []).find(c => c.id === m.id);
  const managed = String(m.email || '').endsWith('@' + USER_DOMAIN);
  const opt = (v, t, sel) => h('option', { value: String(v), selected: !!sel }, t);
  const name = h('input', { type: 'text', id: 'emName', value: m.name || '', maxlength: 100, required: true });
  const grade = isStu ? h('select', { id: 'emGrade' }, Object.entries(GRADES).map(([g, t]) => opt(g, t, Number(g) === m.grade))) : null;
  const section = isStu ? h('input', { type: 'text', id: 'emSection', value: normSection(m.section), maxlength: 10, placeholder: 'مثل ١ أو أ (اختياري)' }) : null;
  const subject = !isStu ? h('select', { id: 'emSubject' }, Object.entries(SUBJECTS).map(([k, t]) => opt(k, t, k === m.subject))) : null;
  const pwOn = h('input', { type: 'checkbox', id: 'emPwOn' });
  const pw = h('input', { type: 'text', id: 'emPw', dir: 'ltr', value: genPassword(), minlength: 6, maxlength: 64, disabled: true });
  pwOn.addEventListener('change', () => { pw.disabled = !pwOn.checked; if (pwOn.checked) pw.select(); });
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const save = h('button', { type: 'submit', class: 'btn btn--primary', id: 'emSave' }, 'حفظ التعديلات');
  let thenLink = false;
  const linked = !isStu ? students.filter(st => taughtBy(st, m.id)) : [];
  const linkBox = !isStu ? h('fieldset', { class: 'em-pw' }, h('legend', null, '🔗 طلاب المعلم'),
      h('p', { class: 'muted' }, linked.length ? `مرتبط بـ ${sN(linked.length)}: ${linked.slice(0, 6).map(x => x.name).join('، ')}${linked.length > 6 ? '…' : ''}` : 'لم يُربط بأي طالب بعد.'),
      h('div', null, h('button', { type: 'button', class: 'btn btn--xs btn--primary', id: 'emLink', onclick: () => { thenLink = true; form.requestSubmit(); } }, 'حفظ ثم ربط الطلاب'))) : null;
  const pwBox = cred
    ? h('fieldset', { class: 'em-pw' }, h('legend', null, '🔑 كلمة المرور'),
        h('p', { class: 'muted' }, 'اسم المستخدم: ', h('code', { dir: 'ltr' }, cred.username)),
        h('p', { class: 'muted' }, 'كلمة المرور الحالية: ', h('code', { dir: 'ltr' }, cred.password)),
        h('label', { class: 'check-line' }, pwOn, 'تعيين كلمة مرور جديدة (مثلاً إذا نسيها صاحب الحساب)'), pw)
    : h('p', { class: 'muted em-note' }, managed
        ? '🔑 غيّر صاحب الحساب كلمة مروره الأولية، لذلك لا تستطيع المدرسة رؤيتها أو تغييرها. يغيّرها هو من زر «كلمة المرور» في لوحته.'
        : '🔑 هذا الحساب مسجّل ببريد صاحبه، ويدير كلمة مروره بنفسه.');
  const form = h('form', { class: 'add-form em-form' },
    h('label', null, 'الاسم', name),
    isStu ? h('div', { class: 'em-row' }, h('label', null, 'الصف', grade), h('label', null, 'الفصل', section)) : h('label', null, 'المادة', subject),
    isStu ? h('p', { class: 'hint' }, 'عند تغيير الصف أو الفصل يُربط الطالب بمعلمي فصله الجديد (إن كان الفصل مربوطاً بمعلمين)، ويُزال ربطه بمعلمي فصله السابق. نتائجه السابقة تبقى كما هي.') : null,
    linkBox,
    pwBox,
    h('div', { class: 'add-form__actions' }, save, h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => dlg.close() }, 'إلغاء')), msg);
  const dlg = h('dialog', { class: 'dlg', id: 'editMemberDlg' }, h('h2', null, `✏️ تعديل حساب ${isStu ? 'الطالب' : 'المعلم'}`), form);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const say = (t, cls = '') => { msg.textContent = t; msg.className = 'form__msg ' + cls; };
    const nm = name.value.trim().replace(/\s+/g, ' ');
    if (!nm) return say('اكتب الاسم.', 'err');
    if (pwOn.checked && pw.value.trim().length < 6) return say('كلمة المرور ٦ أحرف على الأقل.', 'err');
    const upd = { name: nm };
    if (isStu) {
      const g = Number(grade.value), sec = normSection(section.value);
      upd.grade = g; upd.section = sec;
      if (g !== m.grade || sec !== normSection(m.section)) {
        const oldT = classMap[classKey(m.grade, m.section)] || [], newT = classMap[classKey(g, sec)] || [];
        const ids = new Set(m.teacherIds || []);
        oldT.filter(t => !newT.includes(t) && t !== m.teacherId).forEach(t => ids.delete(t));
        newT.forEach(t => ids.add(t));
        upd.teacherIds = [...ids].slice(0, 20);
      }
    } else upd.subject = subject.value;
    save.disabled = true; say('جارٍ الحفظ…');
    try {
      const newPw = cred && pwOn.checked ? pw.value.trim() : null;
      if (newPw && newPw !== cred.password) {
        try { await resetAccountPassword(m.email, cred.password, newPw); }
        catch (err) {
          console.error(err);
          throw new Error(/invalid-credential|wrong-password/.test(err.code || '') ? 'تعذّر تغيير كلمة المرور: يبدو أن صاحب الحساب غيّرها بنفسه.' : errorText(err));
        }
      }
      await F.updateDoc(F.doc(db, 'users', m.id), upd);
      Object.assign(m, upd);
      if (cred) {
        const cu = { name: nm, ...(isStu ? { grade: upd.grade } : { subject: upd.subject }), ...(newPw ? { password: newPw } : {}) };
        await F.updateDoc(F.doc(db, 'credentials', m.id), cu).catch(err => console.warn('credentials not updated', err));
        Object.assign(cred, cu);
      }
      say(newPw ? `✔ حُفظت التعديلات. كلمة المرور الجديدة: ${newPw}` : '✔ حُفظت التعديلات.', 'ok');
      if (thenLink) { dlg.close(); onDone && onDone(); linkStudentsDialog(m, students, onDone); return; }
      setTimeout(() => { dlg.close(); onDone && onDone(); }, newPw ? 1800 : 800);
    } catch (err) { thenLink = false; say(err.message && !err.code ? err.message : errorText(err), 'err'); save.disabled = false; }
  });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  name.focus();
}

// ---------- الحذف النهائي للحسابات (مدير المنصة) ----------
// يحذف الحساب وكل ما يخصه: ملفه، وبطاقة دخوله، ونتائجه، واختباراته، وروابط ولي الأمر ورموزه،
// ويفك ارتباط طلابه به. ويحذف حساب الدخول نفسه إن كانت كلمة مروره الأولية محفوظة،
// وإلا سجّله في deletedAccounts فيُمنع من الدخول وإعادة إنشاء ملفه.
const qDocs = (c, field, op, val) => list(F.query(col(c), F.where(field, op, val))).catch(e => { console.warn(c, e); return []; });
async function commitChunks(ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = F.writeBatch(db);
    ops.slice(i, i + 400).forEach(fn => fn(batch));
    await batch.commit();
  }
}
// يجمع ما سيُحذف أو يُعدَّل لحساب واحد
async function deletionPlan(u) {
  const [results, tests, linksS, linksP, pCodes, jCodes, taught, created, members, space, credSnap] = await Promise.all([
    qDocs('results', 'uid', '==', u.id),
    qDocs('tests', 'ownerId', '==', u.id),
    qDocs('parentLinks', 'studentId', '==', u.id),
    qDocs('parentLinks', 'parentId', '==', u.id),
    qDocs('parentCodes', 'studentId', '==', u.id),
    qDocs('joinCodes', 'userId', '==', u.id),
    u.role === 'teacher' ? qDocs('users', 'teacherIds', 'array-contains', u.id) : [],
    u.role === 'teacher' ? qDocs('users', 'teacherId', '==', u.id) : [],
    ['school', 'teacher'].includes(u.role) ? qDocs('users', 'schoolId', '==', u.id) : [],
    F.getDoc(F.doc(db, 'schools', u.id)).catch(() => null),
    F.getDoc(F.doc(db, 'credentials', u.id)).catch(() => null)
  ]);
  const links = [...new Map([...linksS, ...linksP].map(l => [l.id, l])).values()];
  const students = [...new Map([...taught, ...created].filter(x => x.id !== u.id).map(x => [x.id, x])).values()];
  const ownSchool = u.role === 'teacher' && u.schoolId && u.schoolId !== u.id
    ? await F.getDoc(F.doc(db, 'schools', u.schoolId)).catch(() => null) : null;
  return { results, tests, links, pCodes, jCodes, students, members: members.filter(x => x.id !== u.id),
    space: space && space.exists() ? space : null, cred: credSnap && credSnap.exists() ? credSnap.data() : null,
    ownSchool: ownSchool && ownSchool.exists() ? ownSchool : null };
}
// ينفّذ الحذف. withMembers: حذف أعضاء المدرسة (أو طلاب مساحة المعلم) نهائياً بدلاً من فك ارتباطهم
async function deleteAccountForever(u, me, plan, { withMembers = false, progress = () => {} } = {}) {
  const ref = (c, id) => F.doc(db, c, id);
  if (plan.members.length && withMembers) {
    let i = 0;
    for (const m of plan.members) {
      progress(`حذف الأعضاء ${fmt(++i)} من ${fmt(plan.members.length)}…`);
      await deleteAccountForever(m, me, await deletionPlan(m), {});
    }
  }
  progress('حذف البيانات المرتبطة…');
  const ops = [];
  plan.results.forEach(r => ops.push(b => b.delete(ref('results', r.id))));
  plan.tests.forEach(t => ops.push(b => b.delete(ref('tests', t.id))));
  plan.links.forEach(l => ops.push(b => b.delete(ref('parentLinks', l.id))));
  plan.pCodes.forEach(c => ops.push(b => b.delete(ref('parentCodes', c.id))));
  plan.jCodes.forEach(c => ops.push(b => b.delete(ref('joinCodes', c.id))));
  // طلاب المعلم المحذوف: يبقون ويُفك ربطهم به
  plan.students.filter(st => !(withMembers && plan.members.some(m => m.id === st.id))).forEach(st => {
    const upd = { teacherIds: (st.teacherIds || []).filter(t => t !== u.id) };
    if (st.teacherId === u.id) upd.teacherId = '';
    ops.push(b => b.update(ref('users', st.id), upd));
  });
  // أعضاء المدرسة المحذوفة (إن لم يُحذفوا): يصبحون حسابات مستقلة
  if (!withMembers) plan.members.forEach(m => ops.push(b => b.update(ref('users', m.id),
    { schoolId: '', schoolName: '', section: '', teacherIds: [], ...(m.teacherId ? { teacherId: '' } : {}) })));
  // إزالة المعلم من فصول مدرسته
  if (plan.ownSchool) {
    const ct = plan.ownSchool.data().classTeachers || {};
    if (Object.values(ct).some(l => (l || []).includes(u.id))) {
      const next = Object.fromEntries(Object.entries(ct).map(([k, l]) => [k, (l || []).filter(t => t !== u.id)]).filter(([, l]) => l.length));
      ops.push(b => b.update(ref('schools', plan.ownSchool.id), { classTeachers: next }));
    }
  }
  await commitChunks(ops);
  // حساب الدخول
  progress('حذف حساب الدخول…');
  let authDeleted = false;
  if (plan.cred && plan.cred.password && u.email) {
    try { await deleteAccountAuth(u.email, plan.cred.password); authDeleted = true; }
    catch (e) { console.warn('auth delete failed', e); }
  }
  const last = F.writeBatch(db);
  if (!authDeleted) last.set(ref('deletedAccounts', u.id), { email: u.email || '', name: u.name || '', role: u.role || '', by: me.uid, deletedAt: F.serverTimestamp() });
  if (plan.cred) last.delete(ref('credentials', u.id));
  if (plan.space) last.delete(ref('schools', u.id));
  last.delete(ref('users', u.id));
  await last.commit();
  return { authDeleted };
}

function deleteUserDialog(u, me, onDone) {
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const summary = h('div', { class: 'del-summary' }, h('p', { class: 'muted' }, 'جارٍ حصر البيانات المرتبطة…'));
  const membersOpt = h('input', { type: 'checkbox', id: 'delMembers' });
  const membersBox = h('label', { class: 'check-line', hidden: true }, membersOpt, h('span', { id: 'delMembersText' }));
  const typed = h('input', { type: 'text', id: 'delConfirm', autocomplete: 'off', placeholder: 'اكتب: حذف' });
  const go = h('button', { type: 'submit', class: 'btn btn--danger', id: 'delGo', disabled: true }, '🗑 حذف نهائي');
  const form = h('form', { class: 'add-form' },
    h('p', null, 'سيُحذف حساب ', h('strong', null, u.name || '—'), ' (', h('span', { dir: 'ltr' }, userId(u)), ` — ${ROLES[u.role] || u.role}) نهائياً ولا يمكن التراجع.`),
    summary, membersBox,
    h('label', null, 'للتأكيد اكتب كلمة «حذف»', typed),
    h('div', { class: 'add-form__actions' }, go, h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => dlg.close() }, 'إلغاء')), msg);
  const dlg = h('dialog', { class: 'dlg', id: 'deleteUserDlg' }, h('h2', null, '🗑 حذف الحساب نهائياً'), form);
  let plan = null, busy = false;
  const ready = () => { go.disabled = busy || !plan || typed.value.trim() !== 'حذف'; };
  typed.addEventListener('input', ready);
  deletionPlan(u).then(p => {
    plan = p;
    const li = (n, t) => n ? h('li', null, fmt(`${t}: ${n}`)) : null;
    summary.replaceChildren(
      h('p', null, 'سيُحذف معه:'),
      h('ul', { class: 'del-list' },
        h('li', null, 'ملف الحساب وبيانات دخوله'),
        li(p.results.length, 'نتائج الاختبارات'), li(p.tests.length, 'الاختبارات التي أنشأها'),
        li(p.links.length, 'روابط أولياء الأمور'), p.space && u.role === 'school' ? h('li', null, 'مستند المدرسة واشتراكها') : null,
        p.space && u.role === 'teacher' ? h('li', null, 'مساحة المعلم واشتراكها') : null),
      p.students.length ? h('p', { class: 'muted' }, fmt(`يبقى طلابه (${p.students.length}) ويُفك ربطهم به فقط.`)) : null,
      h('p', { class: 'muted em-note' }, p.cred
        ? '🔑 كلمة المرور الأولية محفوظة، فيُحذف حساب الدخول نفسه نهائياً.'
        : '🔑 صاحب الحساب يدير كلمة مروره، فلا يمكن حذف بريده من خدمة الدخول عبر المتصفح؛ سيُمنع من الدخول وإعادة إنشاء الحساب. لإزالة البريد تماماً احذفه أيضاً من Firebase Console ← Authentication.'));
    if (p.members.length) {
      membersBox.hidden = false;
      membersBox.querySelector('#delMembersText').textContent = fmt(`حذف حسابات أعضائها (${p.members.length}) نهائياً أيضاً. بدون ذلك يصبحون حسابات مستقلة غير مرتبطة بمدرسة.`);
    }
    ready();
  }).catch(e => { console.error(e); summary.replaceChildren(h('p', { class: 'form__msg err' }, errorText(e))); });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (go.disabled) return;
    const say = (t, cls = '') => { msg.textContent = t; msg.className = 'form__msg ' + cls; };
    busy = true; ready(); typed.disabled = true; membersOpt.disabled = true;
    try {
      const { authDeleted } = await deleteAccountForever(u, me, plan, { withMembers: membersOpt.checked, progress: t => say(t) });
      say(authDeleted ? '✔ حُذف الحساب وكل بياناته نهائياً.' : '✔ حُذف الحساب وبياناته، ومُنع من الدخول.', 'ok');
      onDone && onDone({ removed: [u.id, ...(membersOpt.checked ? plan.members.map(m => m.id) : [])], detached: membersOpt.checked ? [] : plan.members.map(m => m.id), unlinked: plan.students.map(s => s.id) });
      setTimeout(() => dlg.close(), 1500);
    } catch (err) {
      console.error(err); say(errorText(err), 'err');
      busy = false; typed.disabled = false; membersOpt.disabled = false; ready();
    }
  });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  typed.focus();
}

// ---------- ولي الأمر ----------
// لوحة الطالب: إنشاء رمز ربط لولي الأمر، وعرض أولياء الأمور المرتبطين وإلغاء ربطهم
async function parentLinkPanel(me) {
  let codes, links;
  try {
    [codes, links] = await Promise.all([
      list(F.query(col('parentCodes'), F.where('studentId', '==', me.uid))),
      list(F.query(col('parentLinks'), F.where('studentId', '==', me.uid)))
    ]);
  } catch (e) { console.warn('parent links unavailable', e); return null; }
  const box = h('div');
  const draw = () => {
    const live = codes.filter(c => toDate(c.expiresAt) > new Date()).sort(byDateDesc)[0];
    const gen = h('button', { type: 'button', class: 'btn btn--xs btn--primary' }, live ? 'رمز جديد' : 'إنشاء رمز الربط');
    gen.addEventListener('click', async () => {
      gen.disabled = true;
      try {
        await Promise.all(codes.map(c => F.deleteDoc(F.doc(db, 'parentCodes', c.id)).catch(() => {})));
        const id = newLinkCode(), expiresAt = new Date(Date.now() + LINK_DAYS * 864e5);
        await F.setDoc(F.doc(db, 'parentCodes', id), { studentId: me.uid, studentName: me.name || '', expiresAt: F.Timestamp.fromDate(expiresAt), createdAt: F.serverTimestamp() });
        codes = [{ id, expiresAt, createdAt: new Date() }];
        draw();
      } catch (e) { console.error(e); alert(errorText(e)); gen.disabled = false; }
    });
    box.replaceChildren(
      h('p', { class: 'muted' }, 'أعطِ هذا الرمز لولي أمرك؛ يدخله في حسابه فيتابع نتائجك ومستواك. الرمز صالح ٧ أيام، ويمكن أن يستخدمه الأب والأم معاً.'),
      live ? h('div', { class: 'link-code' }, h('code', { dir: 'ltr' }, live.id.replace(/(.{4})/, '$1-')), h('small', { class: 'muted' }, `صالح حتى ${dateText(live.expiresAt)}`)) : null,
      h('div', { class: 'add-form__actions' }, gen),
      h('h3', null, 'أولياء الأمور المرتبطون'),
      table([['الاسم', l => l.parentName || '—'], ['منذ', l => dateText(l.createdAt)],
        ['', l => h('button', { type: 'button', class: 'btn btn--xs btn--danger', onclick: async e => {
          if (!confirm(`إلغاء ربط «${l.parentName}»؟ لن يرى نتائجك بعد ذلك.`)) return;
          e.target.disabled = true;
          try { await F.deleteDoc(F.doc(db, 'parentLinks', l.id)); links.splice(links.indexOf(l), 1); draw(); }
          catch (err) { alert(errorText(err)); e.target.disabled = false; }
        } }, 'إلغاء الربط')]], links, 'لا يوجد ولي أمر مرتبط بحسابك بعد.'));
  };
  draw();
  return panel('👨‍👩‍👧 ربط ولي الأمر', null, box);
}

function linkForm(me, onLinked) {
  const input = h('input', { type: 'text', id: 'childCode', dir: 'ltr', maxlength: 12, placeholder: 'مثال: ABCD-2345', autocomplete: 'off' });
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const go = h('button', { type: 'button', class: 'btn btn--primary' }, 'ربط');
  go.addEventListener('click', async () => {
    go.disabled = true; msg.textContent = 'جارٍ الربط…'; msg.className = 'form__msg';
    try {
      const c = await linkChild({ db, F, uid: me.uid, name: me.name }, input.value);
      msg.textContent = `✔ تم ربط حسابك بـ ${c.studentName}.`; msg.className = 'form__msg ok';
      input.value = '';
      setTimeout(onLinked, 900);
    } catch (e) { console.error(e); msg.textContent = e.code ? errorText(e) : e.message; msg.className = 'form__msg err'; }
    go.disabled = false;
  });
  return h('div', { class: 'add-form' },
    h('label', null, 'رمز الربط من حساب ابنك', input),
    h('div', { class: 'add-form__actions' }, go, msg),
    h('p', { class: 'hint' }, 'يجد ابنك الرمز في لوحة التحكم من حسابه، في قسم «ربط ولي الأمر» ← «إنشاء رمز الربط». إذا كان حسابه من المدرسة فاطلب منه الدخول بالاسم وكلمة المرور المطبوعين على بطاقته.'));
}

async function parentView(me) {
  const links = (await list(F.query(col('parentLinks'), F.where('parentId', '==', me.uid)))).sort(byDateDesc);
  const kids = await Promise.all(links.map(async l => {
    const [u, rs] = await Promise.all([
      F.getDoc(F.doc(db, 'users', l.studentId)).then(d => d.exists() ? { id: d.id, ...d.data() } : null).catch(() => null),
      list(F.query(col('results'), F.where('uid', '==', l.studentId))).catch(() => [])
    ]);
    return { link: l, user: u || { id: l.studentId, name: l.studentName }, results: rs.sort(byDateDesc) };
  }));
  const rerender = () => parentView(me);
  const addBox = panel('➕ ربط ابن أو ابنة', null, linkForm(me, rerender));
  const childCard = k => {
    const rs = k.results, s = k.user;
    const best = rs.length ? Math.max(...rs.map(r => r.pct)) : null;
    const last = rs[0];
    const weak = Object.keys(SUBJECTS).flatMap(sj => weakDomains(rs, sj).map(w => ({ sj, ...w })));
    const since = new Date(Date.now() - 7 * 864e5);
    const week = rs.filter(r => toDate(r.createdAt) > since).length;
    const unlink = h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: async e => {
      if (!confirm(`إلغاء متابعة «${s.name}»؟`)) return;
      e.target.disabled = true;
      try { await F.deleteDoc(F.doc(db, 'parentLinks', k.link.id)); rerender(); } catch (err) { alert(errorText(err)); e.target.disabled = false; }
    } }, 'إلغاء المتابعة');
    return h('section', { class: 'panel child' },
      h('div', { class: 'panel__head' },
        h('div', null, h('h2', null, `🎓 ${s.name}`), h('p', { class: 'muted' }, [s.grade ? `الصف ${gradeText(s.grade)}` : '', s.schoolName || 'حساب مستقل'].filter(Boolean).join(' · '))),
        h('div', { class: 'panel__actions' },
          h('button', { type: 'button', class: 'btn btn--xs btn--primary', onclick: () => weeklyDialog(s, rs, { schoolName: s.schoolName || '' }) }, '📅 التقرير الأسبوعي'),
          h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => reportDialog(s, rs, [], s.schoolName || '') }, '📄 التقرير الكامل'), unlink)),
      statCards([['📝', 'الاختبارات', rs.length], ['📊', 'المتوسط', pctText(avg(rs))], ['🏆', 'أفضل نتيجة', pctText(best)], ['📅', 'اختبارات هذا الأسبوع', week]]),
      !rs.length ? h('div', { class: 'notice' }, h('b', null, 'لم يؤدِّ أي اختبار بعد.'), h('p', null, 'شجّعه على التدرّب من صفحة الاختبارات المحاكية، ولو ١٠ أسئلة يومياً.'))
        : h('div', { class: 'parent-tips' },
          last ? h('p', null, 'آخر اختبار: ', h('b', null, `${SUBJECTS[last.subject] || ''} `), pctB(last.pct), h('span', { class: 'muted' }, ` · ${dateText(last.createdAt)}`)) : null,
          weak.length ? h('div', { class: 'notice notice--warn' }, h('b', null, 'مهارات يحتاج إلى دعمك فيها:'),
            h('ul', { class: 'weak-list' }, weak.map(w => h('li', null, h('b', null, domainName(w.sj, w.d)), ` (${SUBJECTS[w.sj]}) `, pctB(w.p)))),
            h('p', null, 'اقترح عليه التدرّب على هذه المعايير تحديداً من صفحة التدريب، وناقش معه الأسئلة التي أخطأ فيها.'))
            : h('div', { class: 'notice notice--ok' }, h('b', null, 'أداء جيد: لا توجد مهارات دون ٦٠٪. 👏'))),
      rs.length ? h('details', { class: 'child__more' }, h('summary', null, 'المستوى في كل معيار وسجل الاختبارات'),
        subjectReport(rs), resultsTable(rs.slice(0, 30), { showStudent: false })) : null);
  };
  show(
    h('div', { class: 'dash__head' },
      h('div', null, h('h1', null, `أهلاً ${me.name} 👋`), h('p', { class: 'muted' }, 'تابع مستوى أبنائك ونتائجهم والمهارات التي يحتاجون إلى دعمك فيها.')),
      h('a', { class: 'btn btn--ghost', href: 'index.html#practice' }, 'صفحة التدريب')),
    kids.length ? statCards([['👨‍👩‍👧', 'الأبناء', kids.length], ['📝', 'مجموع الاختبارات', kids.reduce((n, k) => n + k.results.length, 0)]]) : null,
    ...kids.map(childCard),
    kids.length ? null : message('👨‍👩‍👧', 'اربط حساب ابنك', 'اطلب من ابنك رمز الربط من حسابه، ثم أدخله أدناه لتتابع نتائجه.'),
    addBox);
}

function rulesNotice(what) {
  return panel(what, null, h('div', { class: 'notice' },
    h('b', null, 'هذه الميزة تحتاج تحديث قواعد الأمان في Firebase.'),
    h('p', null, 'اطلب من مدير المنصة نشر النسخة الجديدة من ملف firestore.rules، ثم حدّث الصفحة.')));
}

function credsPanel(creds, schoolName, note) {
  return panel(fmt(`بيانات الدخول (${creds.length})`),
    creds.length ? h('div', { class: 'panel__actions' },
      h('button', { type: 'button', class: 'btn btn--xs btn--primary', onclick: () => printCards(creds, schoolName) }, 'طباعة بطاقات الدخول'),
      h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => credentialsCSV(creds, schoolName) }, 'تنزيل CSV')) : null,
    h('p', { class: 'muted' }, note),
    table([
      ['الاسم', c => h('span', null, c.name, c.fresh ? h('span', { class: 'badge badge--active new-tag' }, 'جديد') : null)],
      ['النوع', roleDetail],
      ['اسم المستخدم', c => h('code', { dir: 'ltr' }, c.username)],
      ['كلمة المرور', c => h('code', { dir: 'ltr' }, c.password)],
      ['', c => h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => printCards([c], schoolName) }, 'طباعة')]
    ], creds, 'لا توجد حسابات بعد.'));
}

// تقرير طالب واحد: المتوسط، والمستوى في كل معيار، والمعايير التي تحتاج دعماً، وسجل الاختبارات
function reportDialog(s, rs, tests, schoolName) {
  rs = rs.slice().sort(byDateDesc);
  const title = id => (tests.find(t => t.id === id) || {}).title;
  const best = rs.length ? Math.max(...rs.map(r => r.pct)) : null;
  const weak = [];
  for (const subj of Object.keys(SUBJECTS)) {
    const dom = {};
    rs.filter(r => r.subject === subj).forEach(r => Object.entries(r.byDomain || {}).forEach(([d, v]) => { dom[d] = dom[d] || { ok: 0, n: 0 }; dom[d].ok += v.ok; dom[d].n += v.n; }));
    Object.entries(dom).forEach(([d, v]) => { if (v.n >= 2 && v.ok / v.n < 0.6) weak.push(`${domainName(subj, d)} (${SUBJECTS[subj]}) ${pctText(Math.round(v.ok / v.n * 100))}`); });
  }
  const content = h('div', { class: 'report' },
    h('h2', null, `تقرير الطالب: ${s.name}`),
    h('p', { class: 'muted' }, `الصف ${gradeText(s.grade)} · ${schoolName}` + (usernameOf(s.email) ? ` · ${usernameOf(s.email)}` : '')),
    statCards([['📝', 'الاختبارات', rs.length], ['📊', 'المتوسط', pctText(avg(rs))], ['🏆', 'أفضل نتيجة', pctText(best)]]),
    weak.length ? h('div', { class: 'notice' }, h('b', null, 'معايير تحتاج إلى دعم (أقل من ٦٠٪):'), h('p', null, weak.join('، '))) : null,
    h('h3', null, 'المستوى في كل معيار'),
    subjectReport(rs),
    h('h3', null, 'سجل الاختبارات'),
    table([
      ['الاختبار', r => r.testId ? (title(r.testId) || 'اختبار معلم') : (MODE_NAMES[r.mode] || 'تدريب ذاتي')],
      ['النوع', r => r.source === 'paper' ? 'ورقي' : r.testId ? 'إلكتروني' : 'تدريب'],
      ['المادة', r => SUBJECTS[r.subject] || r.subject],
      ['الدرجة', r => fmt(`${r.score} من ${r.total}`)],
      ['النسبة', r => h('b', { class: r.pct >= 80 ? 'ok' : r.pct >= 50 ? 'mid' : 'err' }, pctText(r.pct))],
      ['التاريخ', r => dateText(r.createdAt)]
    ], rs, 'لم يؤدِّ الطالب أي اختبار بعد.'));
  const dlg = h('dialog', { class: 'dlg dlg--wide' }, content,
    h('div', { class: 'add-form__actions' },
      h('button', { type: 'button', class: 'btn btn--primary', onclick: () => printReport(content) }, 'طباعة التقرير'),
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => { dlg.close(); weeklyDialog(s, rs, { schoolName }); } }, '📅 التقرير الأسبوعي للأسرة'),
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => dlg.close() }, 'إغلاق')));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

function printReport(content) {
  document.getElementById('printArea')?.remove();
  const area = h('div', { id: 'printArea', class: 'report' }, content.cloneNode(true));
  document.body.append(area);
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); area.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 50);
}

// قسم «اختباراتي»: إنشاء اختبار من بنك الأسئلة وتعيينه للطلاب، وقائمة الاختبارات مع الطباعة والتصحيح
function testsPanel(me, students, tests, results, onChange, { title: panelTitle = 'اختباراتي', teachers = [], locked = null } = {}) {
  const B = window.NAFES_BANK || {};
  const isSchool = me.role === 'school';
  const schoolId = isSchool ? me.uid : (me.schoolId || me.uid);
  const teacherPick = isSchool && teachers.length ? h('select', { id: 'tTeacher' },
    h('option', { value: '' }, 'كل طلاب الصف'), ...teachers.map(t => h('option', { value: t.id }, `طلاب ${t.name}`))) : null;
  const opt = (v, t, sel) => h('option', { value: String(v), selected: !!sel }, t);
  const subj = h('select', { id: 'tSubject' }, Object.entries(SUBJECTS).map(([k, v]) => opt(k, v, k === (me.subject || 'math'))));
  const grade = h('select', { id: 'tGrade' });
  const domain = h('select', { id: 'tDomain' });
  const count = h('select', { id: 'tCount' }, [10, 15, 20, 30, 40].map(n => opt(n, qN(n), n === 20)));
  const title = h('input', { type: 'text', id: 'tTitle', maxlength: 80 });
  const avail = h('p', { class: 'hint' });
  const box = h('div', { class: 'stu-pick' });
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const go = h('button', { type: 'button', class: 'btn btn--primary' }, 'إنشاء الاختبار');
  const gradesOf = sj => [...new Set(B[sj].items.map(q => q.g))].sort((a, b) => a - b);
  const fillGrade = () => { const keep = grade.value; grade.replaceChildren(...gradesOf(subj.value).map(g => opt(g, GRADES[g]))); if ([...grade.options].some(o => o.value === keep)) grade.value = keep; };
  const fillDomain = () => domain.replaceChildren(opt('all', 'جميع المعايير'), ...Object.entries(B[subj.value].domains).map(([k, d]) => opt(k, d.name)));
  const fillStudents = () => {
    const g = Number(grade.value);
    const inGrade = students.filter(x => x.grade === g && x.status === 'active').sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    const owner = teacherPick && teacherPick.value ? teacherPick.value : me.uid;
    const anyMine = inGrade.some(x => taughtBy(x, owner));
    box.replaceChildren(...(inGrade.length ? [
      h('label', { class: 'stu-all' }, h('input', { type: 'checkbox', checked: true, onchange: e => box.querySelectorAll('input[data-uid]').forEach(c => { c.checked = e.target.checked; }) }), 'تحديد الكل'),
      ...inGrade.map(x => h('label', null, h('input', { type: 'checkbox', 'data-uid': x.id, checked: anyMine ? taughtBy(x, owner) : true }), x.name))
    ] : [h('p', { class: 'muted' }, 'لا يوجد طلاب مفعّلون في هذا الصف بعد. أضف طلابك أولاً.')]));
  };
  const update = () => {
    const n = availableCount({ subject: subj.value, grade: grade.value, domain: domain.value });
    avail.textContent = 'الأسئلة المتاحة في البنك لهذه الإعدادات: ' + fmt(n);
    if (!title.dataset.touched) title.value = `اختبار ${SUBJECTS[subj.value]} — الصف ${GRADES[grade.value]}`;
  };
  title.addEventListener('input', () => { title.dataset.touched = '1'; });
  subj.addEventListener('change', () => { fillGrade(); fillDomain(); fillStudents(); update(); });
  grade.addEventListener('change', () => { fillStudents(); update(); });
  domain.addEventListener('change', update);
  if (teacherPick) teacherPick.addEventListener('change', fillStudents);
  fillGrade(); fillDomain(); fillStudents(); update();

  const listBox = h('div');
  const refreshList = () => listBox.replaceChildren(table([
    ['الاختبار', t => h('b', null, t.title)],
    ['المادة والصف', t => `${SUBJECTS[t.subject] || ''} · ${GRADES[t.grade] || ''}`],
    ['الأسئلة', t => fmt(t.items.length)],
    ['المصحَّح', t => fmt(`${results.filter(r => r.testId === t.id).length} من ${t.studentIds.length}`)],
    ['المتوسط', t => pctText(avg(results.filter(r => r.testId === t.id)))],
    ['', t => h('div', { class: 'row-actions' },
      h('a', { class: 'btn btn--xs btn--primary', href: `exam-print.html?id=${encodeURIComponent(t.id)}` }, '🖨 طباعة'),
      h('a', { class: 'btn btn--xs btn--ok', href: `exam-grade.html?id=${encodeURIComponent(t.id)}` }, '✔ التصحيح والتحليل'),
      h('button', { type: 'button', class: 'btn btn--xs btn--danger', onclick: async e => {
        if (!confirm(`حذف «${t.title}»؟ تبقى نتائج الطلاب محفوظة في تقاريرهم.`)) return;
        e.target.disabled = true;
        try { await F.deleteDoc(F.doc(db, 'tests', t.id)); tests.splice(tests.indexOf(t), 1); refreshList(); if (onChange) onChange(); }
        catch (err) { alert(errorText(err)); e.target.disabled = false; }
      } }, 'حذف'))]
  ], tests, 'لم تنشئ اختبارات بعد.'));
  refreshList();

  go.addEventListener('click', async () => {
    const ids = [...box.querySelectorAll('input[data-uid]:checked')].map(c => c.dataset.uid);
    const n = Math.min(Number(count.value), availableCount({ subject: subj.value, grade: grade.value, domain: domain.value }));
    const fail = t => { msg.textContent = t; msg.className = 'form__msg err'; };
    if (locked) return fail(locked);
    if (!title.value.trim()) return fail('اكتب عنواناً للاختبار.');
    if (!n) return fail('لا توجد أسئلة بهذه الإعدادات.');
    if (!ids.length) return fail('اختر طالباً واحداً على الأقل.');
    go.disabled = true;
    const data = {
      title: title.value.trim().slice(0, 80), subject: subj.value, grade: Number(grade.value), domain: domain.value,
      items: pickQuestions({ subject: subj.value, grade: grade.value, domain: domain.value, count: n }),
      studentIds: ids, ownerId: me.uid, ownerName: isSchool ? (me.schoolName || me.name) : me.name, ownerRole: me.role, schoolId, createdAt: F.serverTimestamp()
    };
    try {
      const ref = await F.addDoc(col('tests'), data);
      tests.unshift({ id: ref.id, ...data, createdAt: new Date() });
      refreshList();
      msg.textContent = `✔ أُنشئ الاختبار (${qN(data.items.length)} لـ ${sN(ids.length)}). يظهر الآن للطلاب في حساباتهم، ويمكنك طباعته من القائمة أدناه.`;
      if (onChange) onChange();
      msg.className = 'form__msg ok';
      title.dataset.touched = ''; update();
    } catch (e) { console.error(e); fail(errorText(e)); }
    go.disabled = false;
  });

  const details = h('details', { class: 'test-new', open: !tests.length && !locked },
      h('summary', null, '➕ إنشاء اختبار جديد'),
      h('div', { class: 'add-form' },
        h('label', null, 'عنوان الاختبار', title),
        h('div', { class: 'add-form__row' }, h('label', null, 'المادة', subj), h('label', null, 'الصف', grade), h('label', null, 'المعيار', domain), h('label', null, 'عدد الأسئلة', count)),
        avail,
        h('div', null, h('b', null, 'الطلاب المكلّفون بالاختبار'), teacherPick ? h('label', { class: 'stu-filter' }, 'تحديد: ', teacherPick) : null, box),
        h('div', { class: 'add-form__actions' }, go, msg),
        h('p', { class: 'hint' }, 'تُختار الأسئلة عشوائياً من البنك، وتبقى أسئلة النص أو الشكل الواحد متتالية. يحل الطالب الاختبار من حسابه فيُصحَّح فوراً، أو تطبعه وتصحّح أوراق الإجابة بتصويرها من الموقع نفسه.')));
  const node = panel(panelTitle, null, locked ? h('div', { class: 'notice notice--warn' }, h('b', null, locked)) : null, details, listBox);

  // اختبار علاجي جاهز: يملأ النموذج بالمادة والصف والمعيار والطلاب المحددين
  const prefill = ({ subject, grade: g, domain: d, studentIds, title: t, note }) => {
    subj.value = subject; fillGrade(); grade.value = String(g); fillDomain(); domain.value = d;
    if (teacherPick) teacherPick.value = '';
    fillStudents();
    if (studentIds && studentIds.length) box.querySelectorAll('input[data-uid]').forEach(c => { c.checked = studentIds.includes(c.dataset.uid); });
    title.value = t || `اختبار علاجي: ${domainName(subject, d)} — الصف ${GRADES[g]}`; title.dataset.touched = '1';
    update();
    details.open = true;
    msg.textContent = note || 'جُهّز اختبار علاجي للطلاب الذين يحتاجون دعماً في هذا المعيار. راجع الإعدادات ثم اضغط «إنشاء الاختبار».';
    msg.className = 'form__msg ok';
    details.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return { node, refreshList, prefill };
}

// ---------- تحليل المهارات ----------
const LEVELS = { k: 'معرفة', a: 'تطبيق', r: 'استدلال' };
const rate = v => v && v.n ? Math.round(v.ok / v.n * 100) : null;
const gradeOfResult = r => Number(r.studentGrade) || Number(r.gradeFilter) || 0;
function tally(rs, key) {
  const out = {};
  rs.forEach(r => Object.entries(r[key] || {}).forEach(([k, v]) => { out[k] = out[k] || { ok: 0, n: 0 }; out[k].ok += v.ok; out[k].n += v.n; }));
  return out;
}
const levelBadge = p => p == null ? h('span', { class: 'muted' }, '—')
  : h('span', { class: 'badge ' + (p >= 80 ? 'badge--active' : p >= 60 ? 'badge--mid' : 'badge--suspended') }, p >= 80 ? 'متقن' : p >= 60 ? 'متوسط' : 'يحتاج تحسين');
const pctB = p => h('b', { class: p == null ? '' : p >= 80 ? 'ok' : p >= 60 ? 'mid' : 'err' }, pctText(p));

// المعايير التي يحتاج فيها طالب إلى دعم (أقل من ٦٠٪ مع سؤالين على الأقل)
function weakDomains(rs, subject) {
  const dom = tally(rs.filter(r => r.subject === subject), 'byDomain');
  return Object.entries(dom).filter(([, v]) => v.n >= 2 && v.ok / v.n < 0.6).map(([d, v]) => ({ d, p: rate(v) })).sort((a, b) => a.p - b.p);
}

// لوحة «المهارات التي تحتاج إلى تحسين»: الإتقان في كل معيار ومستوى معرفي، والطلاب الذين يحتاجون دعماً
// مهارات كل معيار حسب وثيقة نواتج التعلم ٢٠٢٥؛ تُفتح المعايير الضعيفة تلقائياً
function outcomesBlock(s, g, rows) {
  const OC = window.NAFES_OUTCOMES;
  if (!OC || !OC.has(s, g) || !rows.length) return null;
  const sorted = rows.slice().sort((a, b) => a.p - b.p);
  return h('div', { class: 'oc-block' },
    h('h3', null, '🧩 مهارات كل معيار (نواتج التعلم ٢٠٢٥)'),
    h('p', { class: 'muted' }, 'المؤشرات الرسمية التي يقيسها الاختبار الوطني لكل معيار في هذا الصف. المعايير دون ٦٠٪ مفتوحة لتبدأ بها.'),
    ...sorted.map(r => {
      const n = OC.count(s, g, r.d);
      if (!n) return null;
      const d = h('details', { class: 'oc', open: r.p < 60, 'data-domain': r.d },
        h('summary', null, h('b', null, domainName(s, r.d)), ' ', pctB(r.p), h('span', { class: 'muted' }, fmt(` · ${n} مهارة`))));
      d.append(OC.render(s, g, r.d));
      return d;
    }),
    h('a', { class: 'btn btn--xs btn--ghost', href: `library.html#outcomes/${s}-${g}` }, '📜 كل نواتج التعلم للصف (للطباعة)'));
}

function skillsPanel(results, students, { title = 'المهارات التي تحتاج إلى تحسين', onRemedial, onReport, schoolName = '' } = {}) {
  const subjects = Object.keys(SUBJECTS).filter(s => results.some(r => r.subject === s));
  if (!subjects.length) return panel(title, null, h('p', { class: 'empty' }, 'يظهر التحليل بعد تصحيح أول اختبار.'));
  const opt = (v, t) => h('option', { value: String(v) }, t);
  const subj = h('select', { 'aria-label': 'المادة' }, subjects.map(s => opt(s, SUBJECTS[s])));
  const grade = h('select', { 'aria-label': 'الصف' });
  const body = h('div');
  const byId = Object.fromEntries(students.map(s => [s.id, s]));
  const fillGrade = () => {
    const gs = [...new Set(results.filter(r => r.subject === subj.value).map(gradeOfResult))].filter(g => GRADES[g]).sort((a, b) => a - b);
    grade.replaceChildren(...gs.map(g => opt(g, 'الصف ' + GRADES[g])));
  };
  const draw = () => {
    const s = subj.value, g = Number(grade.value);
    const rs = results.filter(r => r.subject === s && gradeOfResult(r) === g);
    const dom = tally(rs, 'byDomain'), lev = tally(rs, 'byLevel');
    // إتقان كل طالب في كل معيار
    const per = {};
    rs.forEach(r => {
      const st = per[r.uid] = per[r.uid] || { uid: r.uid, name: (byId[r.uid] && byId[r.uid].name) || r.studentName || '—', rs: [] };
      st.rs.push(r);
    });
    const stuList = Object.values(per).map(st => ({ ...st, avg: avg(st.rs), weak: weakDomains(st.rs, s) }));
    const order = Object.keys((BANK[s] && BANK[s].domains) || dom).filter(d => dom[d]);
    // الطلاب دون ٦٠٪ في هذا المعيار (حتى لو جاء عليه سؤال واحد)
    const weakIn = d => stuList.filter(st => { const v = tally(st.rs, 'byDomain')[d]; return v && v.n && v.ok / v.n < 0.6; });
    const rows = order.map(d => ({ d, p: rate(dom[d]), v: dom[d], weak: weakIn(d), rated: stuList.filter(st => tally(st.rs, 'byDomain')[d]).length }));
    const priorities = rows.filter(r => r.p < 60).sort((a, b) => a.p - b.p).slice(0, 3);
    // خطة تحسين جاهزة في المكتبة بالمعايير التي لم تصل إلى الإتقان
    const openPlan = () => {
      const weak = rows.filter(r => r.p < 80).sort((a, b) => a.p - b.p);
      try { sessionStorage.setItem('mt-plan', JSON.stringify({ subject: s, grade: g, school: schoolName || '', rows: (weak.length ? weak : rows).map(r => ({ d: r.d, pct: r.p })) })); } catch (e) { /* غير متاح */ }
      location.href = 'library.html#improve';
    };
    body.replaceChildren(
      h('div', { class: 'row-actions' }, h('button', { type: 'button', class: 'btn btn--xs btn--primary', onclick: openPlan }, '📋 خطة تحسين لهذه النتائج'),
        h('a', { class: 'btn btn--xs btn--ghost', href: 'library.html#notes' }, '📘 مذكرات شرح المعايير')),
      h('p', { class: 'muted' }, fmt(`مبني على ${rs.length} نتيجة لـ ${stuList.length} من الطلاب. المعيار المتقن ٨٠٪ فأكثر، ويحتاج تحسيناً إذا قلّ عن ٦٠٪.`)),
      priorities.length ? h('div', { class: 'notice notice--warn' },
        h('b', null, 'أولويات التحسين:'),
        h('ol', null, priorities.map(r => h('li', null, `${domainName(s, r.d)}: `, pctB(r.p), fmt(` — ${r.weak.length} من الطلاب دون ٦٠٪`)))))
        : h('div', { class: 'notice notice--ok' }, h('b', null, 'لا توجد معايير دون ٦٠٪ في هذا الصف.'), h('p', null, 'تابع المعايير المتوسطة لرفعها إلى مستوى الإتقان.')),
      table([
        ['المعيار', r => domainName(s, r.d)],
        ['الإتقان', r => pctB(r.p)],
        ['الإجابات الصحيحة', r => fmt(`${r.v.ok} من ${r.v.n}`)],
        ['طلاب دون ٦٠٪', r => fmt(`${r.weak.length} من ${r.rated}`)],
        ['المستوى', r => levelBadge(r.p)],
        ['', r => onRemedial && r.p < 80 ? h('button', { type: 'button', class: 'btn btn--xs btn--primary', onclick: () => onRemedial({ subject: s, grade: g, domain: r.d, studentIds: r.weak.map(x => x.uid) }) }, '🎯 اختبار علاجي') : '']
      ], rows),
      outcomesBlock(s, g, rows),
      h('h3', null, 'حسب المستوى المعرفي'),
      bars(Object.keys(LEVELS).filter(k => lev[k]).map(k => [LEVELS[k], lev[k].ok, lev[k].n])),
      h('h3', null, 'طلاب يحتاجون إلى دعم'),
      table([
        ['الطالب', st => st.name],
        ['المتوسط', st => pctB(st.avg)],
        ['المعايير التي تحتاج تحسيناً', st => st.weak.length ? st.weak.map(w => `${domainName(s, w.d)} ${pctText(w.p)}`).join('، ') : '—'],
        ['', st => onReport && byId[st.uid] ? h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => onReport(byId[st.uid]) }, '📄 التقرير') : '']
      ], stuList.filter(st => st.weak.length || st.avg < 60).sort((a, b) => b.weak.length - a.weak.length || a.avg - b.avg), 'لا يوجد طلاب دون ٦٠٪ في أي معيار. أحسنتم!'));
  };
  subj.addEventListener('change', () => { fillGrade(); draw(); });
  grade.addEventListener('change', draw);
  fillGrade(); draw();
  return panel(title, h('div', { class: 'panel__actions' }, subj, grade), body);
}

// متابعة المعلمين: طلابهم واختباراتهم ونسبة التصحيح ومتوسط طلابهم وأضعف معيار
function teachersPanel(teachers, students, tests, results) {
  const rows = teachers.map(t => {
    const ts = tests.filter(x => x.ownerId === t.id);
    const ids = new Set(ts.map(x => x.id));
    const rs = results.filter(r => r.testId && ids.has(r.testId));
    const assigned = ts.reduce((n, x) => n + x.studentIds.length, 0);
    const dom = {};
    rs.forEach(r => Object.entries(r.byDomain || {}).forEach(([d, v]) => { const k = r.subject + '|' + d; dom[k] = dom[k] || { ok: 0, n: 0 }; dom[k].ok += v.ok; dom[k].n += v.n; }));
    const weakest = Object.entries(dom).filter(([, v]) => v.n >= 3).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n)[0];
    const dates = [...ts, ...rs].map(x => toDate(x.createdAt)).filter(Boolean);
    return { t, students: students.filter(s => taughtBy(s, t.id)).length, tests: ts.length, done: rs.length, assigned, avg: avg(rs),
      weakest: weakest ? { label: domainName(weakest[0].split('|')[0], weakest[0].split('|')[1]), p: rate(weakest[1]) } : null,
      last: dates.length ? new Date(Math.max(...dates)) : null };
  });
  return panel('متابعة المعلمين', null,
    h('p', { class: 'muted' }, 'نشاط كل معلم: الطلاب الذين أضافهم، والاختبارات التي أنشأها، ونسبة ما صُحّح منها، ومتوسط طلابه، وأضعف معيار لديهم.'),
    table([
      ['المعلم', r => r.t.name], ['المادة', r => SUBJECTS[r.t.subject] || '—'], ['طلابه', r => fmt(r.students)],
      ['الاختبارات', r => fmt(r.tests)],
      ['المصحَّح', r => r.assigned ? h('span', null, fmt(`${r.done} من ${r.assigned}`), ' ', pctB(Math.round(r.done / r.assigned * 100))) : '—'],
      ['متوسط الطلاب', r => pctB(r.avg)],
      ['أضعف معيار', r => r.weakest ? h('span', null, r.weakest.label + ' ', pctB(r.weakest.p)) : '—'],
      ['آخر نشاط', r => r.last ? dateText(r.last) : h('span', { class: 'badge badge--pending' }, 'لا نشاط')]
    ], rows, 'لا يوجد معلمون بعد.'));
}

// كل اختبارات المدرسة (للمتابعة): من أنشأها، ونسبة التصحيح، والمتوسط، ورابط التحليل
function schoolTestsPanel(tests, results, me) {
  const rows = tests.filter(t => t.ownerId !== me.uid);
  return panel('اختبارات المعلمين', null, table([
    ['الاختبار', t => h('b', null, t.title)], ['المعلم', t => t.ownerName || '—'],
    ['المادة والصف', t => `${SUBJECTS[t.subject] || ''} · ${GRADES[t.grade] || ''}`],
    ['المصحَّح', t => fmt(`${results.filter(r => r.testId === t.id).length} من ${t.studentIds.length}`)],
    ['المتوسط', t => pctB(avg(results.filter(r => r.testId === t.id)))],
    ['التاريخ', t => dateText(t.createdAt)],
    ['', t => h('a', { class: 'btn btn--xs btn--ghost', href: `exam-grade.html?id=${encodeURIComponent(t.id)}` }, '📊 النتائج والتحليل')]
  ], rows.sort(byDateDesc), 'لم ينشئ المعلمون اختبارات بعد.'));
}

// ---------- ملف الصف: كل ما يخص الصف في مكان واحد ----------
let classTab = null, classSec = '';
function classFilePanel({ me, students, results, tests, teachers = null, onRemedial, onReport, onAdvisor }) {
  const scope = me.role === 'school' ? 'المدرسة' : 'طلابي';
  const B = window.NAFES_BANK || {};
  const grades = Object.keys(GRADES).map(Number);
  const count = g => students.filter(st => st.grade === g).length + results.filter(r => gradeOfResult(r) === g).length + (tests || []).filter(t => t.grade === g).length;
  if (classTab == null) {
    try { classTab = Number(localStorage.getItem('mt-class-tab')) || null; } catch (e) { /* غير متاح */ }
    if (!grades.includes(classTab)) classTab = grades.find(g => count(g)) || grades[0];
  }
  const body = h('div', { class: 'cf__body' });
  const tabs = h('div', { class: 'cf__tabs', role: 'tablist' });
  const secs = h('div', { class: 'cf__secs' });
  const draw = () => {
    const g = classTab;
    tabs.replaceChildren(...grades.map(x => h('button', { type: 'button', role: 'tab', class: 'filter' + (x === g ? ' is-active' : ''), 'aria-selected': String(x === g), 'data-grade': x,
      onclick: () => { classTab = x; classSec = ''; try { localStorage.setItem('mt-class-tab', String(x)); } catch (e) { /* غير متاح */ } draw(); } },
      'الصف ' + GRADES[x], h('small', null, fmt(` (${students.filter(st => st.grade === x).length})`)))));
    // فصول الصف (إن وُزّع الطلاب على فصول)
    const secList = [...new Set(students.filter(st => st.grade === g).map(st => normSection(st.section)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar', { numeric: true }));
    if (classSec && !secList.includes(classSec)) classSec = '';
    secs.replaceChildren(...(secList.length ? [h('span', { class: 'muted' }, 'الفصل:'),
      ...['', ...secList].map(x => h('button', { type: 'button', class: 'chip' + (x === classSec ? '' : ' chip--soft'), 'data-sec': x, 'aria-pressed': String(x === classSec),
        onclick: () => { classSec = x; draw(); } }, x ? fmt(x) : 'كل الفصول'))] : []));
    const sts = students.filter(st => st.grade === g && (!classSec || normSection(st.section) === classSec));
    const inSec = new Set(sts.map(st => st.id));
    const rs = results.filter(r => gradeOfResult(r) === g && (!classSec || inSec.has(r.uid))).sort(byDateDesc);
    const ts = (tests || []).filter(t => t.grade === g && (!classSec || (t.studentIds || []).some(id => inSec.has(id)))).sort(byDateDesc);
    const rows = studentRows(sts, rs);
    const active = rows.filter(r => r.tests).length;
    const needs = rows.filter(r => r.avg != null && r.avg < 60);
    // أضعف المعايير في الصف عبر كل المواد
    const weak = [];
    Object.keys(SUBJECTS).forEach(sj => {
      const srs = rs.filter(r => r.subject === sj);
      Object.entries(tally(srs, 'byDomain')).forEach(([d, v]) => {
        if (v.n < 2) return;
        const p = rate(v);
        if (p >= 80) return;
        const per = {};
        srs.forEach(r => { const x = (r.byDomain || {})[d]; if (x) { per[r.uid] = per[r.uid] || { ok: 0, n: 0 }; per[r.uid].ok += x.ok; per[r.uid].n += x.n; } });
        weak.push({ sj, d, p, ids: Object.entries(per).filter(([, x]) => x.ok / x.n < 0.6).map(([u]) => u) });
      });
    });
    weak.sort((a, b) => a.p - b.p);
    const subjFor = [me.subject, ...Object.keys(SUBJECTS)].find(sj => sj && B[sj] && B[sj].items.some(q => q.g === g));
    const newTest = onRemedial && subjFor ? h('button', { type: 'button', class: 'btn btn--xs btn--primary', 'data-act': 'new-test', onclick: () => onRemedial({ subject: subjFor, grade: g, domain: 'all',
      title: `اختبار ${SUBJECTS[subjFor]} — الصف ${GRADES[g]}`, note: `جُهّز اختبار لطلاب الصف ${GRADES[g]}. اختر المادة والمعيار وعدد الأسئلة ثم اضغط «إنشاء الاختبار».` }) }, '➕ اختبار جديد لهذا الصف') : null;
    const csv = () => downloadCSV(`class-${g}-results.csv`, [
      ['الطالب', 'المادة', 'الدرجة', 'عدد الأسئلة', 'النسبة', 'التاريخ'],
      ...rs.map(r => [r.studentName, SUBJECTS[r.subject] || r.subject, r.score, r.total, r.pct, dateText(r.createdAt)])]);
    const content = h('div', { class: 'cf__content' },
      h('h3', { class: 'cf__title' }, `ملف الصف ${GRADES[g]}${classSec ? ' — فصل ' + fmt(classSec) : ''} — ${me.schoolName || ''}`),
      statCards([['🎒', 'الطلاب', sts.length], ['✅', 'تدرّبوا أو اختبروا', active], ['📊', 'متوسط الصف', pctText(avg(rs))],
        ['🗂', 'الاختبارات', ts.length], ['📝', 'النتائج', rs.length], ['🛟', 'يحتاجون إلى تدخل', needs.length]]),
      h('h3', null, 'مستوى الصف في كل مادة ومعيار'),
      subjectReport(rs),
      h('h3', null, 'المعايير التي تحتاج إلى تحسين'),
      table([
        ['المعيار', w => domainName(w.sj, w.d)], ['المادة', w => SUBJECTS[w.sj]], ['الإتقان', w => pctB(w.p)], ['المستوى', w => levelBadge(w.p)],
        ['طلاب دون ٦٠٪', w => fmt(w.ids.length)],
        ['', w => onRemedial ? h('button', { type: 'button', class: 'btn btn--xs btn--primary', onclick: () => onRemedial({ subject: w.sj, grade: g, domain: w.d, studentIds: w.ids }) }, '🎯 اختبار علاجي') : '']
      ], weak.slice(0, 8), rs.length ? 'كل المعايير متقنة (٨٠٪ فأكثر). أحسنتم!' : 'يظهر التحليل بعد تصحيح أول اختبار لهذا الصف.'),
      h('h3', null, 'اختبارات الصف'),
      table([
        ['الاختبار', t => h('b', null, t.title)], ['المادة', t => SUBJECTS[t.subject] || ''], ['أنشأه', t => t.ownerName || '—'],
        ['المصحَّح', t => fmt(`${results.filter(r => r.testId === t.id).length} من ${(t.studentIds || []).length}`)],
        ['المتوسط', t => pctB(avg(results.filter(r => r.testId === t.id)))], ['التاريخ', t => dateText(t.createdAt)],
        ['', t => h('div', { class: 'row-actions' },
          h('a', { class: 'btn btn--xs btn--ghost', href: `exam-print.html?id=${encodeURIComponent(t.id)}` }, '🖨 طباعة'),
          h('a', { class: 'btn btn--xs btn--ghost', href: `exam-grade.html?id=${encodeURIComponent(t.id)}` }, '📊 التصحيح والتحليل'))]
      ], ts, 'لا توجد اختبارات لهذا الصف بعد.'),
      h('h3', null, 'طلاب الصف'),
      table([
        ['الطالب', st => st.name],
        ...(teachers ? [['المعلمون', st => teachers.filter(t => taughtBy(st, t.id)).map(t => t.name).join('، ') || h('span', { class: 'muted' }, 'غير مرتبط')]] : []),
        ['الاختبارات', st => fmt(st.tests)], ['المتوسط', st => pctB(st.avg)], ['المستوى', st => levelBadge(st.avg)],
        ['آخر نشاط', st => st.last ? dateText(st.last) : h('span', { class: 'badge badge--pending' }, 'لا نشاط')],
        ['', st => onReport ? h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => onReport(st) }, '📄 التقرير') : '']
      ], rows.sort((a, b) => (a.avg ?? 101) - (b.avg ?? 101) || a.name.localeCompare(b.name, 'ar')), `لا يوجد طلاب في هذا الصف ضمن ${scope}.`),
      h('h3', null, 'أحدث نتائج الصف'),
      resultsTable(rs.slice(0, 15)));
    body.replaceChildren(
      h('div', { class: 'row-actions cf__actions' }, newTest,
        onAdvisor && rs.length ? h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => onAdvisor(g) }, '🧭 المستشار التربوي لهذا الصف') : null,
        h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => printReport(content) }, '🖨 طباعة ملف الصف'),
        rs.length ? h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: csv }, 'تصدير CSV') : null),
      content);
  };
  draw();
  const node = panel('📚 ملف الصف', null, h('p', { class: 'muted' }, 'كل ما يخص الصف في مكان واحد: تحليله، واختباراته، وطلابه، ونتائجه. اختر الصف:'), tabs, secs, body);
  node.classList.add('cf');
  return node;
}

// يفتح المستشار التربوي على صف معيّن
const openAdvisorGrade = g => {
  const a = document.querySelector('.advisor'); if (!a) return;
  const gr = a.querySelector('#advGrade');
  if (gr && [...gr.options].some(o => o.value === String(g))) { gr.value = String(g); gr.dispatchEvent(new Event('change')); }
  a.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

async function teacherView(me) {
  // المعلم المستقل يعمل في مساحته الخاصة (معرّفها معرّف حسابه)، والمرتبط بمدرسة يعمل في مساحتها
  const solo = !me.schoolId;
  const sid = me.schoolId || me.uid;
  // طلاب المعلم فقط: من ربطتهم المدرسة به، ومن أنشأ حساباتهم بنفسه
  const [linked, created, tests] = await Promise.all([
    list(F.query(col('users'), F.where('role', '==', 'student'), F.where('teacherIds', 'array-contains', me.uid))).catch(e => { console.warn('linked students unavailable', e); return []; }),
    list(F.query(col('users'), F.where('role', '==', 'student'), F.where('teacherId', '==', me.uid))).catch(e => { console.warn('own students unavailable', e); return []; }),
    list(F.query(col('tests'), F.where('ownerId', '==', me.uid))).catch(e => { console.warn('tests unavailable', e); return null; })
  ]);
  const students = [...new Map([...linked, ...created].filter(u => u.role === 'student').map(u => [u.id, u])).values()];
  // نتائج طلابه، ونتائج اختباراته
  const lists = await Promise.all([
    list(F.query(col('results'), F.where('teacherId', '==', me.uid))).catch(() => []),
    ...students.map(st => list(F.query(col('results'), F.where('uid', '==', st.id))).catch(() => []))
  ]);
  const results = [...new Map(lists.flat().map(r => [r.id, r])).values()];
  let creds = null;
  try { creds = (await list(F.query(col('credentials'), F.where('teacherId', '==', me.uid)))).sort(byDateDesc); }
  catch (e) { console.warn('credentials unavailable', e); }
  results.sort(byDateDesc);
  if (tests) tests.sort(byDateDesc);
  const schoolSnap = await F.getDoc(F.doc(db, 'schools', sid)).catch(() => null);
  const wsDoc = { id: sid, ...(schoolSnap && schoolSnap.exists() ? schoolSnap.data() : {}) };
  const plan = planState(schoolSnap && schoolSnap.exists() ? schoolSnap.data() : null);
  const ready = tests !== null && creds !== null;
  const joinPanel = solo ? await joinCodePanel(me) : null;
  const block = (...a) => { const m = planBlock(...a); return m && solo ? m.replace('اشتراك المدرسة', 'اشتراكك') : m; };
  const ctx = { schoolId: sid, schoolName: me.schoolName || '', city: me.city || '', createdBy: me.uid, teacherId: me.uid };
  const addPanel = ready ? addAccountsPanel(ctx, { allowTeachers: false, guard: (r, n) => block(plan, students.length, n), existing: () => students.map(x => x.name) }, made => {
    made.forEach(({ user, cred }) => { students.push(user); creds.unshift(cred); });
    render();
  }) : rulesNotice('إضافة طلابي وإنشاء الاختبارات');
  const tp = ready ? testsPanel(me, students, tests, results, () => render(), { locked: block(plan) }) : null;
  const report = st => reportDialog(st, results.filter(r => r.uid === st.id), tests || [], me.schoolName);

  const render = () => {
    const ids = new Set(students.map(st => st.id));
    const myResults = results.filter(r => ids.has(r.uid));
    const rows = studentRows(students, myResults).sort((a, b) => (a.grade - b.grade) || a.name.localeCompare(b.name, 'ar'));
    if (tp) tp.refreshList();
    show(
      h('div', { class: 'dash__head' },
        h('div', null, h('h1', null, `أهلاً ${me.name} 👋`), h('p', { class: 'muted' }, `معلم ${SUBJECTS[me.subject] || ''} · ${me.schoolName || 'معلم مستقل'}`))),
      solo ? subscriptionPanel(wsDoc, students.length, () => location.reload(), 'teacher') : null,
      !solo && plan.set && (!plan.active || (plan.days != null && plan.days <= 7)) ? h('div', { class: 'notice notice--warn' }, h('b', null, plan.active ? `اشتراك المدرسة ينتهي خلال ${dN(plan.days)}.` : 'انتهى اشتراك المدرسة.'), h('p', null, 'تواصل مع إدارة مدرستك لتجديد الباقة.')) : null,
      statCards([['🎒', 'طلابي', students.length], ['🗂', 'اختباراتي', tests ? tests.length : 0], ['📝', 'نتائج طلابي', myResults.length],
        ['📊', 'متوسط طلابي', pctText(avg(myResults))]]),
      !students.length ? h('div', { class: 'notice' }, h('b', null, 'لا يوجد طلاب مرتبطون بك بعد.'),
        h('p', null, solo ? 'أضف طلابك من قسم «إضافة طلابي» أو استوردهم من ملف نور، ثم أنشئ لهم الاختبارات. تطبع لكل طالب بطاقة دخول باسم مستخدم وكلمة مرور.'
          : 'تربط إدارة المدرسة طلاب فصولك بحسابك من لوحتها (قسم «المعلمون» ← «ربط الطلاب»)، أو أضف طلابك بنفسك من قسم «إضافة طلابي». لا تظهر لك إلا نتائج طلابك.')) : null,
      classFilePanel({ me, students, results: myResults, tests: tests || [], onRemedial: tp ? tp.prefill : null, onReport: report, onAdvisor: openAdvisorGrade }),
      tp ? tp.node : null,
      advisorPanel({ scope: 'teacher', me, results: myResults, students, tests: tests || [], schoolName: me.schoolName, onRemedial: tp ? tp.prefill : null, getToken }),
      skillsPanel(myResults, students, { title: 'المهارات التي يحتاج طلابي إلى تحسينها', onRemedial: tp ? tp.prefill : null, onReport: report, schoolName: me.schoolName }),
      addPanel,
      creds && creds.length ? credsPanel(creds, me.schoolName, 'كلمات المرور الأولية لطلابك. تختفي كلمة المرور من هنا عندما يغيّرها الطالب.') : null,
      panel(fmt(`طلابي وتقاريرهم (${students.length})`), null, table([
        ['الاسم', st => st.name],
        ['الصف', st => gradeText(st.grade)], ['اسم المستخدم', st => h('span', { dir: 'ltr' }, usernameOf(st.email) || '—')],
        ['الاختبارات', st => fmt(st.tests)], ['المتوسط', st => pctText(st.avg)], ['آخر اختبار', st => st.last ? dateText(st.last) : '—'],
        ['', st => h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => report(st) }, '📄 التقرير')]
      ], rows, 'لا يوجد طلاب مرتبطون بك بعد.')),
      panel('أداء طلابي حسب المعايير', null, subjectReport(myResults)),
      panel('أحدث نتائج طلابي', h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => resultsCSV(myResults) }, 'تصدير CSV'),
        resultsTable(myResults.slice(0, 50))),
      joinPanel ? h('details', { class: 'panel join-opt' }, h('summary', null, h('b', null, '🏫 ربط حسابك بمدرستك (اختياري)')),
        h('p', { class: 'muted' }, 'إذا اشتركت مدرستك في المنصة فيمكنها ضمّك إليها: تتابع الإدارة نتائج طلابك، وتعمل باشتراك المدرسة. طلابك الحاليون يبقون معك.'),
        joinPanel) : null);
  };
  render();
}

// ---------- Accounts created by a school ----------
const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'; // no 0/O, 1/l/I
const rand = n => crypto.getRandomValues(new Uint32Array(n));
const genPassword = (n = 8) => Array.from(rand(n), x => ALPH[x % ALPH.length]).join('');
const genUsername = role => (role === 'teacher' ? 't' : 's') + String(100000 + (rand(1)[0] % 900000));
const loginUrl = () => new URL('login.html', location.href).href;
const userId = u => usernameOf(u.email) || u.email;
// Arabic counted noun for «حساب»
const accCount = n => n === 1 ? 'حساب واحد' : n === 2 ? 'حسابان' : (n % 100 >= 3 && n % 100 <= 10) ? fmt(n) + ' حسابات' : n % 100 >= 11 ? fmt(n) + ' حساباً' : fmt(n) + ' حساب';
const roleDetail = c => c.role === 'student' ? `طالب · ${gradeText(c.grade)}` : `معلم · ${SUBJECTS[c.subject] || ''}`;

async function createMember(ctx, { name, role, grade, subject, section = '' }) {
  section = role === 'student' ? normSection(section) : '';
  // طالب في فصل مرتبط بمعلمين: يُربط بهم تلقائياً
  const classTids = role === 'student' && !ctx.teacherId && ctx.teachersFor ? ctx.teachersFor(grade, section).slice(0, 20) : [];
  for (let attempt = 0; attempt < 4; attempt++) {
    const username = genUsername(role), password = genPassword(), email = `${username}@${USER_DOMAIN}`;
    let uid;
    try { uid = await createAccount(email, password); }
    catch (e) { if (e.code === 'auth/email-already-in-use') continue; throw e; }
    const profile = {
      name, email, phone: '', role, status: 'active', schoolId: ctx.schoolId, schoolName: ctx.schoolName,
      grade: role === 'student' ? grade : 0, subject: role === 'teacher' ? subject : '', city: ctx.city || '', stage: '',
      username, createdBy: ctx.createdBy, createdAt: F.serverTimestamp(), ...(ctx.teacherId ? { teacherId: ctx.teacherId, teacherIds: [ctx.teacherId] } : {}),
      ...(classTids.length ? { teacherIds: classTids } : {}), ...(section ? { section } : {})
    };
    const cred = { username, password, name, role, grade: profile.grade, subject: profile.subject, schoolId: ctx.schoolId, createdAt: F.serverTimestamp(), ...(ctx.teacherId ? { teacherId: ctx.teacherId } : {}) };
    const batch = F.writeBatch(db);
    batch.set(F.doc(db, 'users', uid), profile);
    batch.set(F.doc(db, 'credentials', uid), cred);
    await batch.commit();
    const now = new Date();
    return { user: { id: uid, ...profile, createdAt: now }, cred: { id: uid, ...cred, createdAt: now, fresh: true } };
  }
  throw Object.assign(new Error('username'), { code: 'username-collision' });
}

function printCards(rows, schoolName) {
  document.getElementById('printArea')?.remove();
  const area = h('div', { id: 'printArea' }, rows.map(c => h('div', { class: 'pcard' },
    h('div', { class: 'pcard__brand' }, 'معيار التفوق'),
    h('b', { class: 'pcard__name' }, c.name),
    h('span', { class: 'pcard__meta' }, `${roleDetail(c)} · ${schoolName}`),
    h('dl', null,
      h('dt', null, 'اسم المستخدم'), h('dd', { dir: 'ltr' }, c.username),
      h('dt', null, 'كلمة المرور'), h('dd', { dir: 'ltr' }, c.password)),
    h('small', { dir: 'ltr' }, loginUrl()))));
  document.body.append(area);
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); area.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 50);
}

function credentialsCSV(rows, schoolName) {
  downloadCSV('nafes-accounts.csv', [
    ['الاسم', 'النوع', 'الصف أو المادة', 'اسم المستخدم', 'كلمة المرور', 'المدرسة', 'رابط الدخول'],
    ...rows.map(c => [c.name, ROLES[c.role], c.role === 'student' ? gradeText(c.grade) : (SUBJECTS[c.subject] || ''), c.username, c.password, schoolName, loginUrl()])
  ]);
}

// The add-accounts form is built once so typed names and messages survive re-renders.
function addAccountsPanel(ctx, { allowTeachers = true, guard = null, existing = () => [] } = {}, onCreated) {
  const opt = (v, t) => h('option', { value: v }, t);
  const role = h('select', { id: 'newRole' }, opt('student', 'طلاب'), allowTeachers ? opt('teacher', 'معلمون') : null);
  const grade = h('select', { id: 'newGrade' }, Object.entries(GRADES).map(([k, v]) => opt(k, v)));
  const subject = h('select', { id: 'newSubject' }, Object.entries(SUBJECTS).map(([k, v]) => opt(k, v)));
  const section = h('input', { type: 'text', id: 'newSection', maxlength: 10, placeholder: 'مثال: ١', autocomplete: 'off' });
  const gradeWrap = h('div', { class: 'add-form__row' }, h('label', null, 'الصف', grade), h('label', null, 'الفصل (اختياري)', section));
  const subjWrap = h('label', { hidden: true }, 'المادة', subject);
  const names = h('textarea', { id: 'newNames', rows: 6, placeholder: 'اكتب اسماً واحداً في كل سطر، مثل:\nمحمد أحمد العتيبي\nسارة خالد الشهري' });
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const go = h('button', { type: 'button', class: 'btn btn--primary' }, 'إنشاء الحسابات');
  role.addEventListener('change', () => { gradeWrap.hidden = role.value !== 'student'; subjWrap.hidden = role.value !== 'teacher'; });

  go.addEventListener('click', async () => {
    const lines = names.value.split('\n').map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
    if (!lines.length) { msg.textContent = 'اكتب اسماً واحداً على الأقل.'; msg.className = 'form__msg err'; return; }
    if (lines.length > 100) { msg.textContent = 'أنشئ ١٠٠ حساب كحد أقصى في كل مرة.'; msg.className = 'form__msg err'; return; }
    if (lines.some(n => n.length > 100)) { msg.textContent = 'أحد الأسماء أطول من ١٠٠ حرف.'; msg.className = 'form__msg err'; return; }
    const blocked = guard && guard(role.value, lines.length);
    if (blocked) { msg.textContent = blocked; msg.className = 'form__msg err'; return; }
    go.disabled = true;
    const failed = await createAll(lines.map(n => ({ name: n, role: role.value, grade: Number(grade.value), subject: subject.value, section: section.value })), msg);
    names.value = failed.map(x => x.name).join('\n');
    if (failed.length) msg.textContent += ' بقيت الأسماء في المربع لإعادة المحاولة.';
    go.disabled = false;
  });

  // ينشئ الحسابات واحداً واحداً، ويتوقف عند حد Firebase أو انقطاع الاتصال. يعيد ما لم يُنشأ.
  async function createAll(items, out) {
    const made = [], failed = [];
    let stopped = '';
    for (let i = 0; i < items.length; i++) {
      out.textContent = fmt(`جارٍ إنشاء الحساب ${i + 1} من ${items.length}…`); out.className = 'form__msg';
      try { made.push(await createMember(ctx, items[i])); }
      catch (e) {
        console.error(e);
        failed.push(items[i]);
        if (['auth/too-many-requests', 'auth/quota-exceeded', 'permission-denied', 'auth/network-request-failed'].includes(e.code)) {
          stopped = errorText(e); failed.push(...items.slice(i + 1)); break;
        }
      }
    }
    onCreated(made);
    out.textContent = (made.length ? `تم إنشاء ${accCount(made.length)}.` : 'لم يُنشأ أي حساب.') + (failed.length && made.length ? ` لم يُنشأ ${accCount(failed.length)}.` : '') + (stopped ? ' ' + stopped : '');
    out.className = 'form__msg ' + (failed.length ? 'err' : 'ok');
    return failed;
  }

  // ---------- الاستيراد من نور ----------
  const nFile = h('input', { type: 'file', id: 'noorFile', accept: '.xls,.xlsx,.csv' });
  const nGrade = h('select', { id: 'noorGrade' }, opt('', 'من عمود الصف في الملف'), ...Object.entries(GRADES).map(([k, v]) => opt(k, v)));
  const nSkip = h('input', { type: 'checkbox', checked: true });
  const nBox = h('div');
  const nMsg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  let pending = [];
  const nGo = h('button', { type: 'button', class: 'btn btn--primary', hidden: true });
  const preview = async () => {
    const f = nFile.files[0];
    if (!f) return;
    nBox.replaceChildren(h('p', { class: 'muted' }, 'جارٍ قراءة الملف…')); nGo.hidden = true; nMsg.textContent = '';
    try {
      const r = await readNoorFile(f, nGrade.value ? Number(nGrade.value) : null);
      const have = new Set(existing().map(nameKey));
      const isNew = st => !have.has(nameKey(st.name));
      const fresh = r.students.filter(isNew), already = r.students.length - fresh.length;
      pending = (nSkip.checked ? fresh : r.students).map(st => ({ name: st.name, role: 'student', grade: st.grade, subject: '', section: normSection(st.section) }));
      const byGrade = Object.keys(GRADES).map(g => [g, pending.filter(x => x.grade === Number(g)).length]).filter(([, n]) => n);
      nBox.replaceChildren(...[
        h('div', { class: 'notice ' + (pending.length ? 'notice--ok' : '') },
          h('b', null, `في الملف ${sN(r.students.length)} من الصفوف المشمولة` + (pending.length !== r.students.length ? `، سيُنشأ منها ${accCount(pending.length)}` : '') + '.'),
          h('ul', { class: 'weak-list' },
            ...byGrade.map(([g, n]) => h('li', null, `${GRADES[g]}: ${fmt(n)}`)),
            already ? h('li', null, `موجودون مسبقاً في المنصة بالاسم نفسه: ${fmt(already)}${nSkip.checked ? ' (سيتم تخطيهم)' : ''}`) : null,
            r.skippedGrade ? h('li', null, `من صفوف غير مشمولة (المنصة للثالث والسادس الابتدائي والثالث المتوسط): ${fmt(r.skippedGrade)}` + (!r.hasGrade && !nGrade.value ? ' — لا يوجد عمود للصف، اختر الصف من القائمة' : '')) : null,
            r.dup ? h('li', null, `مكررون في الملف وتم تخطيهم: ${fmt(r.dup)}`) : null)),
        pending.length ? table([['#', (x) => fmt(pending.indexOf(x) + 1)], ['الاسم', x => x.name], ['الصف', x => GRADES[x.grade]], ...(r.hasSection ? [['الفصل', x => x.section ? fmt(x.section) : '—']] : [])], pending.slice(0, 8)) : null,
        r.hasSection ? h('p', { class: 'muted' }, 'يُحفظ فصل كل طالب من الملف، ويُربط تلقائياً بمعلمي فصله إن كان الفصل مرتبطاً بمعلمين.') : null,
        pending.length > 8 ? h('p', { class: 'muted' }, fmt(`… و${pending.length - 8} غيرهم`)) : null].filter(Boolean));
      nGo.textContent = `إنشاء حسابات ${accCount(pending.length)}`;
      nGo.hidden = !pending.length;
    } catch (e) { console.error(e); nBox.replaceChildren(h('div', { class: 'notice notice--warn' }, h('b', null, e.message || 'تعذّرت قراءة الملف.'))); }
  };
  [nFile, nGrade, nSkip].forEach(x => x.addEventListener('change', preview));
  nGo.addEventListener('click', async () => {
    const students = pending.length;
    const blocked = guard && guard('student', students);
    if (blocked) { nMsg.textContent = blocked; nMsg.className = 'form__msg err'; return; }
    if (!confirm(`إنشاء حسابات ${accCount(students)} من ملف نور؟`)) return;
    nGo.disabled = true;
    pending = await createAll(pending, nMsg);
    nGo.textContent = `إعادة المحاولة لـ ${accCount(pending.length)}`;
    nGo.hidden = !pending.length; nGo.disabled = false;
    if (pending.length) nMsg.textContent += ' اضغط «إعادة المحاولة» لاحقاً لإكمال الباقي.';
  });
  const noorBox = h('details', { class: 'test-new noor' },
    h('summary', null, '📥 استيراد الطلاب من نظام نور (Excel)'),
    h('div', { class: 'add-form' },
      h('p', { class: 'muted' }, 'صدّر قائمة الطلاب من نظام نور بصيغة Excel، ثم ارفع الملف هنا. تقرأ المنصة اسم الطالب وصفه، وتنشئ لكل طالب حساباً باسم مستخدم وكلمة مرور. الملف يُقرأ في جهازك فقط ولا يُرفع، ولا يُحفظ رقم الهوية.'),
      h('div', { class: 'add-form__row' }, h('label', null, 'ملف نور', nFile), h('label', null, 'الصف', nGrade)),
      h('label', { class: 'check-line' }, nSkip, h('span', null, 'تخطّي الطلاب الموجودين مسبقاً بالاسم نفسه')),
      nBox,
      h('div', { class: 'add-form__actions' }, nGo, nMsg)));

  return panel(allowTeachers ? 'إضافة طلاب ومعلمين' : 'إضافة طلابي', null,
    h('p', { class: 'muted' }, 'يُنشأ لكل اسم حساب مفعّل باسم مستخدم وكلمة مرور عشوائية، ويظهر في جدول «بيانات الدخول» لتطبعه أو تنزّله.'),
    h('div', { class: 'add-form' },
      h('div', { class: 'add-form__row' }, allowTeachers ? h('label', null, 'نوع الحسابات', role) : null, gradeWrap, subjWrap),
      h('label', null, 'الأسماء', names),
      h('div', { class: 'add-form__actions' }, go, msg)),
    noorBox,
    h('p', { class: 'hint' }, 'يسمح Firebase افتراضياً بإنشاء ١٠٠ حساب في الساعة. لأعداد أكبر ارفع الحد من Authentication ← Settings ← Sign-up quota.'));
}

async function schoolView(me) {
  const [members, results, tests] = await Promise.all([
    list(F.query(col('users'), F.where('schoolId', '==', me.uid))),
    list(F.query(col('results'), F.where('schoolId', '==', me.uid))),
    list(F.query(col('tests'), F.where('schoolId', '==', me.uid))).catch(e => { console.warn('tests unavailable', e); return null; })
  ]);
  results.sort(byDateDesc);
  if (tests) tests.sort(byDateDesc);
  const ownTests = tests ? tests.filter(t => t.ownerId === me.uid) : null;
  const schoolSnap = await F.getDoc(F.doc(db, 'schools', me.uid)).catch(() => null);
  const schoolDoc = { id: me.uid, ...(schoolSnap && schoolSnap.exists() ? schoolSnap.data() : {}) };
  const plan = () => planState(schoolDoc);
  const studentsNow = () => members.filter(m => m.role === 'student').length;
  let tp = null;
  const liveStudents = [];
  // Saved credentials need the updated security rules; without them the rest still works.
  let creds = null;
  try { creds = (await list(F.query(col('credentials'), F.where('schoolId', '==', me.uid)))).sort(byDateDesc); }
  catch (e) { console.warn('credentials unavailable', e); }

  const addPanel = creds ? addAccountsPanel({ schoolId: me.uid, schoolName: me.schoolName, city: me.city || '', createdBy: me.uid,
    teachersFor: (g, sec) => ((schoolDoc.classTeachers || {})[classKey(g, sec)] || []).filter(id => members.some(m => m.id === id && m.role === 'teacher' && m.status === 'active')) },
    { allowTeachers: true, guard: (r, n) => planBlock(plan(), studentsNow(), r === 'student' ? n : 0), existing: () => members.filter(m => m.role === 'student').map(m => m.name) }, made => {
    made.forEach(({ user, cred }) => { members.push(user); creds.unshift(cred); });
    render();
  }) : panel('إضافة طلاب ومعلمين', null, h('div', { class: 'notice' },
    h('b', null, 'هذه الميزة تحتاج تحديث قواعد الأمان في Firebase.'),
    h('p', null, 'اطلب من مدير المنصة نشر النسخة الجديدة من ملف firestore.rules، ثم حدّث الصفحة.')));

  const joinPanel = schoolJoinPanel(me, { guard: n => planBlock(plan(), studentsNow(), n),
    onJoined: u => { members.push(u); setTimeout(render, 1500); } });
  const editBtn = m => h('button', { type: 'button', class: 'btn btn--xs btn--ghost', 'data-edit': m.id,
    onclick: () => editMemberDialog(m, { creds, classMap: schoolDoc.classTeachers || {}, onDone: render, students: members.filter(x => x.role === 'student') }) }, '✏️ تعديل');
  const render = () => {
    const teachers = members.filter(m => m.role === 'teacher');
    const students = members.filter(m => m.role === 'student');
    const pending = members.filter(m => m.status === 'pending');
    const report = s => reportDialog(s, results.filter(r => r.uid === s.id), tests || [], me.schoolName);
    liveStudents.splice(0, liveStudents.length, ...students);
    if (ownTests && !tp) tp = testsPanel(me, liveStudents, ownTests, results, () => render(), { title: 'اختبارات المدرسة: إنشاء وطباعة وتصحيح آلي', teachers: teachers.filter(t => t.status === 'active'), locked: planBlock(plan()) });
    if (tp) tp.refreshList();
    const credPanel = creds ? panel(fmt(`بيانات الدخول (${creds.length})`),
      creds.length ? h('div', { class: 'panel__actions' },
        h('button', { type: 'button', class: 'btn btn--xs btn--primary', onclick: () => printCards(creds, me.schoolName) }, 'طباعة بطاقات الدخول'),
        h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => credentialsCSV(creds, me.schoolName) }, 'تنزيل CSV')) : null,
      h('p', { class: 'muted' }, 'كلمات المرور الأولية للحسابات التي أنشأتها المدرسة. تختفي كلمة المرور من هنا عندما يغيّرها صاحب الحساب.'),
      table([
        ['الاسم', c => h('span', null, c.name, c.fresh ? h('span', { class: 'badge badge--active new-tag' }, 'جديد') : null)],
        ['النوع', roleDetail],
        ['اسم المستخدم', c => h('code', { dir: 'ltr' }, c.username)],
        ['كلمة المرور', c => h('code', { dir: 'ltr' }, c.password)],
        ['', c => h('div', { class: 'row-actions' }, h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => printCards([c], me.schoolName) }, 'طباعة'),
          members.some(x => x.id === c.id) ? editBtn(members.find(x => x.id === c.id)) : null)]
      ], creds, 'لم تُنشأ حسابات من المدرسة بعد.')) : null;

    show(
      h('div', { class: 'dash__head' },
        h('div', null, h('h1', null, me.schoolName), h('p', { class: 'muted' }, `${me.city || ''} · ${me.stage || ''} · المسؤول: ${me.name}`))),
      commandRoom({ me, members, results, tests: tests || [], onReport: report,
        onOpenAdvisor: (s, g) => { const a = document.querySelector('.advisor'); if (!a) return; const sj = a.querySelector('#advSubject'), gr = a.querySelector('#advGrade');
          sj.value = s; sj.dispatchEvent(new Event('change')); gr.value = String(g); gr.dispatchEvent(new Event('change')); a.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
        scrollTo: k => { const t = [...document.querySelectorAll('.panel h2')].find(x => k === 'teachers' && /المعلمون وربطهم/.test(x.textContent)); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }),
      classFilePanel({ me, students, results, tests: tests || [], teachers, onRemedial: tp ? tp.prefill : null, onReport: report, onAdvisor: openAdvisorGrade }),
      subscriptionPanel(schoolDoc, students.length, render),
      statCards([['👩‍🏫', 'المعلمون', teachers.length], ['🎒', 'الطلاب', students.length], ['🗂', 'الاختبارات المنشأة', tests ? tests.length : 0],
        ['📝', 'النتائج المصحّحة', results.length], ['📊', 'متوسط النتائج', pctText(avg(results))], ['⏳', 'طلبات معلّقة', pending.length]]),
      pending.length ? panel('طلبات الانضمام المعلّقة', null, table([
        ['الاسم', m => m.name], ['النوع', m => ROLES[m.role]], ['المادة', m => SUBJECTS[m.subject] || '—'],
        ['البريد', m => h('span', { dir: 'ltr' }, m.email)], ['التاريخ', m => dateText(m.createdAt)], ['الإجراء', m => statusActions(m, render)]
      ], pending)) : null,
      joinPanel,
      tp ? tp.node : rulesNotice('إنشاء اختبارات المدرسة وتصحيحها'),
      advisorPanel({ scope: 'school', me, results, students, teachers, tests: tests || [], schoolName: me.schoolName, onRemedial: tp ? tp.prefill : null, getToken }),
      skillsPanel(results, students, { title: 'المهارات التي تحتاج إلى تحسين في المدرسة', onRemedial: tp ? tp.prefill : null, onReport: report, schoolName: me.schoolName }),
      tests ? teachersPanel(teachers, students, tests, results) : null,
      tests ? schoolTestsPanel(tests, results, me) : null,
      addPanel,
      credPanel,
      panel('أداء المدرسة حسب المعايير', null, subjectReport(results)),
      classesPanel(me, schoolDoc, students, teachers, render),
      panel('المعلمون وربطهم بالطلاب', null,
        h('p', { class: 'muted' }, 'يرى كل معلم طلابه المرتبطين به فقط ونتائجهم. اضغط «ربط الطلاب» لتحديد الطلاب الذين يدرّسهم كل معلم، ويمكن ربط الطالب بأكثر من معلم. ولتغيير مادة المعلم أو اسمه اضغط «✏️ تعديل».'),
        table([
        ['الاسم', m => m.name], ['المادة', m => SUBJECTS[m.subject] || '—'], ['اسم المستخدم / البريد', m => h('span', { dir: 'ltr' }, userId(m))],
        ['طلابه', m => fmt(students.filter(st => taughtBy(st, m.id)).length)],
        ['الحالة', m => badge(m.status)],
        ['الإجراء', m => h('div', { class: 'row-actions' }, h('button', { type: 'button', class: 'btn btn--xs btn--primary', onclick: () => linkStudentsDialog(m, students, render) }, '🔗 ربط الطلاب'), editBtn(m), statusActions(m, render))]
      ], teachers, 'لا يوجد معلمون بعد.')),
      panel('الطلاب', null, table([
        ['الاسم', s => s.name], ['الصف', s => gradeText(s.grade)], ['الفصل', s => normSection(s.section) ? fmt(normSection(s.section)) : '—'], ['اسم المستخدم / البريد', s => h('span', { dir: 'ltr' }, userId(s))],
        ['المعلمون', s => teachers.filter(t => taughtBy(s, t.id)).map(t => t.name).join('، ') || h('span', { class: 'muted' }, 'غير مرتبط')],
        ['الاختبارات', s => fmt(s.tests)], ['المتوسط', s => pctText(s.avg)],
        ['الحالة', s => badge(s.status)], ['الإجراء', s => h('div', { class: 'row-actions' }, h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => report(s) }, '📄 التقرير'), editBtn(members.find(x => x.id === s.id) || s), statusActions(s, render))]
      ], studentRows(students.slice().sort(bySection), results), 'لا يوجد طلاب بعد.')),
      panel('أحدث النتائج', h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => resultsCSV(results) }, 'تصدير CSV'),
        resultsTable(results.slice(0, 100))));
  };
  render();
}

async function adminView(me) {
  const [users, schoolDocs, results] = await Promise.all([
    list(col('users')),
    list(col('schools')),
    list(F.query(col('results'), F.orderBy('createdAt', 'desc'), F.limit(1000)))
  ]);
  const schools = Object.fromEntries(schoolDocs.map(s => [s.id, s]));
  const usersById = Object.fromEntries(users.map(u => [u.id, u]));
  const TABS = { overview: 'نظرة عامة', pending: 'الطلبات المعلّقة', users: 'المستخدمون', schools: 'المدارس', results: 'النتائج' };
  let tab = (location.hash.slice(1) in TABS) ? location.hash.slice(1) : 'overview';
  const filters = { q: '', role: 'all', status: 'all', subject: 'all' };
  const body = h('div');

  const syncSchool = u => { if (u.role === 'school' && schools[u.id]) schools[u.id].status = u.status; };
  const rerender = () => { users.forEach(syncSchool); renderTab(); };
  // بعد الحذف النهائي: إزالة الحسابات المحذوفة ونتائجها من البيانات المعروضة
  const afterDelete = ({ removed, detached }) => {
    const gone = new Set(removed);
    for (let i = users.length - 1; i >= 0; i--) if (gone.has(users[i].id)) { delete usersById[users[i].id]; users.splice(i, 1); }
    for (let i = results.length - 1; i >= 0; i--) if (gone.has(results[i].uid)) results.splice(i, 1);
    for (let i = schoolDocs.length - 1; i >= 0; i--) if (gone.has(schoolDocs[i].id)) { delete schools[schoolDocs[i].id]; schoolDocs.splice(i, 1); }
    detached.forEach(id => { const m = usersById[id]; if (m) Object.assign(m, { schoolId: '', schoolName: '', section: '', teacherIds: [] }); });
    rerender();
  };

  const tabsBar = h('div', { class: 'quiz__tabs dash__tabs', role: 'tablist' });
  function renderTabs() {
    const pendingN = users.filter(u => u.status === 'pending').length;
    tabsBar.replaceChildren(...Object.entries(TABS).map(([k, label]) => h('button', {
      type: 'button', class: 'filter' + (k === tab ? ' is-active' : ''), role: 'tab',
      onclick: () => { tab = k; history.replaceState(null, '', '#' + k); renderTab(); }
    }, label, k === 'pending' && pendingN ? h('span', { class: 'count' }, fmt(pendingN)) : null)));
  }

  function roleSelect(u) {
    if (u.role === 'school' || u.id === me.uid) return ROLES[u.role];
    const sel = h('select', { class: 'mini-select', 'aria-label': 'تغيير الدور' },
      ['student', 'teacher', 'admin'].map(r => h('option', { value: r, selected: r === u.role }, ROLES[r])));
    sel.addEventListener('change', async () => {
      if (!confirm(`تغيير دور «${u.name}» إلى «${ROLES[sel.value]}»؟`)) { sel.value = u.role; return; }
      try { await F.updateDoc(F.doc(db, 'users', u.id), { role: sel.value }); u.role = sel.value; rerender(); }
      catch (e) { alert(errorText(e)); sel.value = u.role; }
    });
    return sel;
  }

  const daysBadge = ps => !ps.set ? h('span', { class: 'muted' }, '—')
    : !ps.active ? h('span', { class: 'badge badge--suspended' }, 'منتهية')
    : h('span', { class: 'badge ' + (ps.days <= 7 ? 'badge--suspended' : ps.days <= 30 ? 'badge--mid' : 'badge--active') }, `متبقٍ ${dN(ps.days)}`);
  const planCell = s => { const ps = planState(s); return !ps.set ? h('span', { class: 'muted' }, 'غير محددة')
    : h('span', null, ps.name, h('br'), h('small', { class: 'muted' }, ps.until ? `حتى ${dateText(ps.until)}` : ''), h('br'), daysBadge(ps)); };

  // تفعيل أو تجديد باقة مدرسة: من اليوم، أو من تاريخ انتهاء الباقة الحالية إن كانت سارية
  function planControls(s) {
    const doc = schools[s.id];
    const plan = h('select', { class: 'mini-select', 'aria-label': 'الباقة' },
      Object.entries(PLANS).map(([k, P]) => h('option', { value: k, selected: k === (doc.requestedPlan || doc.plan || 'school') }, P.name)));
    const dur = h('select', { class: 'mini-select', 'aria-label': 'المدة' },
      [[1, 'شهر'], [3, '٣ أشهر'], [6, '٦ أشهر'], [12, 'سنة']].map(([m, t]) => h('option', { value: m, selected: m === 12 }, t)));
    const go = h('button', { type: 'button', class: 'btn btn--xs btn--ok' }, 'تفعيل');
    go.addEventListener('click', async () => {
      const cur = planState(doc);
      const from = cur.set && cur.active && cur.until && cur.plan === plan.value ? cur.until : new Date();
      const until = new Date(from); until.setMonth(until.getMonth() + Number(dur.value));
      if (!confirm(`تفعيل «${PLANS[plan.value].name}» لمدرسة «${doc.name}» حتى ${dateText(until)}؟`)) return;
      go.disabled = true;
      try {
        const upd = { plan: plan.value, planUntil: F.Timestamp.fromDate(until), requestedPlan: '' };
        await F.updateDoc(F.doc(db, 'schools', s.id), upd);
        Object.assign(doc, upd, { planUntil: until });
        const i = schoolDocs.findIndex(x => x.id === s.id); if (i >= 0) Object.assign(schoolDocs[i], doc);
        rerender();
      } catch (e) { console.error(e); alert(errorText(e)); go.disabled = false; }
    });
    return h('div', { class: 'row-actions' }, plan, dur, go);
  }

  const schoolOf = u => u.role === 'school' ? (u.schoolName || '—') : ((schools[u.schoolId] && schools[u.schoolId].name) || u.schoolName || '—');

  const VIEWS = {
    overview() {
      const by = r => users.filter(u => u.role === r);
      const subs = schoolDocs.map(s => ({ s, ps: planState(s) })).filter(x => x.ps.set).sort((a, b) => (a.ps.until || 0) - (b.ps.until || 0));
      const soon = subs.filter(x => x.ps.active && x.ps.days != null && x.ps.days <= 7).length, ended = subs.filter(x => !x.ps.active).length;
      const perSchool = schoolDocs.map(s => {
        const rs = results.filter(r => r.schoolId === s.id);
        return { ...s, students: users.filter(u => u.schoolId === s.id && u.role === 'student').length,
          teachers: users.filter(u => u.schoolId === s.id && u.role === 'teacher').length, tests: rs.length, avg: avg(rs) };
      }).sort((a, b) => b.tests - a.tests);
      return [
        statCards([['🎒', 'الطلاب', by('student').length], ['👩‍🏫', 'المعلمون', by('teacher').length], ['🏫', 'المدارس', by('school').length],
          ['📝', 'الاختبارات', results.length], ['📊', 'متوسط النتائج', pctText(avg(results))], ['⏳', 'طلبات معلّقة', users.filter(u => u.status === 'pending').length]]),
        panel('💎 الاشتراكات', h('a', { class: 'btn btn--xs btn--ghost', href: '#schools', onclick: () => { tab = 'schools'; renderTab(); } }, 'إدارة الباقات'),
          statCards([['✅', 'اشتراكات سارية', subs.length - ended], ['⏰', 'تنتهي خلال ٧ أيام', soon], ['⛔', 'منتهية', ended]]),
          h('p', { class: 'muted' }, 'مرتبة من الأقرب انتهاءً. لتجديد اشتراك افتح تبويب «المدارس» واختر الباقة والمدة ثم «تفعيل».'),
          table([
            ['المدرسة', x => x.s.name], ['المسؤول', x => (usersById[x.s.id] && usersById[x.s.id].name) || '—'],
            ['الجوال', x => h('span', { dir: 'ltr' }, (usersById[x.s.id] && usersById[x.s.id].phone) || '—')],
            ['الباقة', x => x.ps.name], ['تاريخ الانتهاء', x => x.ps.until ? dateText(x.ps.until) : '—'], ['المتبقي', x => daysBadge(x.ps)]
          ], subs, 'لم تُفعَّل أي باقة بعد. الباقة تبدأ تلقائياً بالتجربة المجانية عند قبول المدرسة.')),
        panel('الأداء العام حسب المعايير', null, subjectReport(results)),
        panel('ترتيب المدارس', null, table([
          ['المدرسة', s => s.kind === 'teacher' ? h('span', null, s.name, ' ', h('span', { class: 'badge badge--mid' }, 'معلم مستقل')) : s.name], ['المدينة', s => s.city || '—'], ['المعلمون', s => fmt(s.teachers)], ['الطلاب', s => fmt(s.students)],
          ['الاختبارات', s => fmt(s.tests)], ['المتوسط', s => pctText(s.avg)], ['الحالة', s => badge(s.status)]
        ], perSchool, 'لا توجد مدارس مسجّلة بعد.'))
      ];
    },
    pending() {
      const rows = users.filter(u => u.status === 'pending').sort(byDateDesc);
      return [panel('الطلبات المعلّقة', null, table([
        ['الاسم', u => u.name], ['النوع', u => ROLES[u.role]], ['المدرسة', schoolOf], ['المدينة', u => u.city || '—'],
        ['البريد', u => h('span', { dir: 'ltr' }, u.email)], ['الجوال', u => h('span', { dir: 'ltr' }, u.phone || '—')],
        ['التاريخ', u => dateText(u.createdAt)], ['الإجراء', u => statusActions(u, rerender, me)]
      ], rows, 'لا توجد طلبات معلّقة. 🎉'))];
    },
    users() {
      const q = filters.q.trim().toLowerCase();
      const rows = users.filter(u =>
        (filters.role === 'all' || u.role === filters.role) &&
        (filters.status === 'all' || u.status === filters.status) &&
        (!q || [u.name, u.email, schoolOf(u)].some(x => String(x || '').toLowerCase().includes(q)))
      ).sort(byDateDesc);
      const search = h('input', { type: 'search', placeholder: 'بحث بالاسم أو البريد أو المدرسة', value: filters.q });
      search.addEventListener('input', () => { filters.q = search.value; const pos = search.selectionStart; renderTab(); const s = body.querySelector('input[type=search]'); s.focus(); s.setSelectionRange(pos, pos); });
      const roleF = h('select', { onchange: e => { filters.role = e.target.value; renderTab(); } },
        h('option', { value: 'all' }, 'كل الأدوار'), Object.entries(ROLES).map(([k, v]) => h('option', { value: k, selected: filters.role === k }, v)));
      const statusF = h('select', { onchange: e => { filters.status = e.target.value; renderTab(); } },
        h('option', { value: 'all' }, 'كل الحالات'), Object.entries(STATUS).map(([k, v]) => h('option', { value: k, selected: filters.status === k }, v)));
      const exportBtn = h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => downloadCSV('nafes-users.csv', [
        ['الاسم', 'البريد', 'الجوال', 'الدور', 'الحالة', 'المدرسة', 'الصف', 'المادة', 'تاريخ التسجيل'],
        ...rows.map(u => [u.name, u.email, u.phone, ROLES[u.role], STATUS[u.status], schoolOf(u), u.grade ? gradeText(u.grade) : '', SUBJECTS[u.subject] || '', dateText(u.createdAt)])
      ]) }, 'تصدير CSV');
      return [panel(fmt(`المستخدمون (${rows.length})`), exportBtn,
        h('div', { class: 'toolbar' }, search, roleF, statusF),
        table([
          ['الاسم', u => u.name], ['اسم المستخدم / البريد', u => h('span', { dir: 'ltr' }, userId(u))], ['الدور', roleSelect],
          ['المدرسة', schoolOf], ['التفاصيل', u => u.role === 'student' ? gradeText(u.grade) : u.role === 'teacher' ? (SUBJECTS[u.subject] || '—') : '—'],
          ['الحالة', u => badge(u.status)], ['التسجيل', u => dateText(u.createdAt)],
          ['الإجراء', u => u.id === me.uid ? statusActions(u, rerender, me) : h('div', { class: 'row-actions' }, statusActions(u, rerender, me),
            h('button', { type: 'button', class: 'btn btn--xs btn--danger', 'data-del': u.id, onclick: () => deleteUserDialog(u, me, afterDelete) }, '🗑 حذف نهائي'))]
        ], rows, 'لا يوجد مستخدمون مطابقون.'))];
    },
    schools() {
      const rows = schoolDocs.map(s => ({ ...s, user: usersById[s.id],
        teachers: users.filter(u => u.schoolId === s.id && u.role === 'teacher').length,
        students: users.filter(u => u.schoolId === s.id && u.role === 'student').length,
        rs: results.filter(r => r.schoolId === s.id) })).sort(byDateDesc);
      const requests = rows.filter(s => s.requestedPlan);
      return [
        requests.length ? panel(fmt(`طلبات الباقات (${requests.length})`), null,
          h('p', { class: 'muted' }, 'بعد استلام الدفع اختر الباقة والمدة واضغط «تفعيل». يُحذف الطلب تلقائياً بعد التفعيل.'),
          table([['المدرسة', s => s.name], ['المسؤول', s => s.user ? s.user.name : '—'], ['الجوال', s => h('span', { dir: 'ltr' }, (s.user && s.user.phone) || '—')],
            ['البريد', s => h('span', { dir: 'ltr' }, (s.user && s.user.email) || '—')], ['الطلاب', s => fmt(s.students)],
            ['الباقة المطلوبة', s => h('b', null, (PLANS[s.requestedPlan] || {}).name || s.requestedPlan)], ['الإجراء', s => planControls(s)]], requests)) : null,
        panel(fmt(`المدارس (${rows.length})`), null, table([
        ['المدرسة', s => s.name], ['المدينة', s => s.city || '—'],
        ['المسؤول', s => s.user ? s.user.name : '—'], ['المعلمون', s => fmt(s.teachers)], ['الطلاب', s => fmt(s.students)],
        ['الاختبارات', s => fmt(s.rs.length)], ['الحالة', s => badge(s.status)],
        ['الباقة', s => planCell(s)],
        ['تفعيل الباقة', s => planControls(s)],
        ['الإجراء', s => s.user ? statusActions(s.user, rerender, me) : '—']
      ], rows, 'لا توجد مدارس مسجّلة بعد.'))];
    },
    results() {
      const rows = results.filter(r => filters.subject === 'all' || r.subject === filters.subject);
      const subjF = h('select', { onchange: e => { filters.subject = e.target.value; renderTab(); } },
        h('option', { value: 'all' }, 'كل المواد'), Object.entries(SUBJECTS).map(([k, v]) => h('option', { value: k, selected: filters.subject === k }, v)));
      return [panel(fmt(`النتائج (${rows.length})`), h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: () => resultsCSV(rows, schools) }, 'تصدير CSV'),
        h('div', { class: 'toolbar' }, subjF),
        rows.length >= 1000 ? h('p', { class: 'muted' }, 'تُعرض أحدث ١٠٠٠ نتيجة.') : null,
        resultsTable(rows, { showSchool: true, schools }))];
    }
  };

  function renderTab() {
    renderTabs();
    body.replaceChildren(...VIEWS[tab]());
  }

  show(
    h('div', { class: 'dash__head' },
      h('div', null, h('h1', null, 'لوحة تحكم الإدارة'), h('p', { class: 'muted' }, `مرحباً ${me.name} — إدارة المستخدمين والمدارس ومتابعة النتائج`))),
    tabsBar, body);
  renderTab();
}

function passwordDialog() {
  const field = (label, id, ac) => h('label', null, label, h('input', { type: 'password', id, autocomplete: ac, dir: 'ltr', required: true, minlength: 6 }));
  const msg = h('p', { class: 'form__msg', role: 'status', 'aria-live': 'polite' });
  const save = h('button', { type: 'submit', class: 'btn btn--primary' }, 'حفظ');
  const cancel = h('button', { type: 'button', class: 'btn btn--ghost' }, 'إلغاء');
  const form = h('form', { class: 'form form--flat' },
    h('h2', null, 'تغيير كلمة المرور'),
    field('كلمة المرور الحالية', 'pwCur', 'current-password'),
    field('كلمة المرور الجديدة (٦ أحرف على الأقل)', 'pwNew', 'new-password'),
    field('تأكيد كلمة المرور الجديدة', 'pwNew2', 'new-password'),
    h('div', { class: 'add-form__actions' }, save, cancel), msg);
  const dlg = h('dialog', { class: 'dlg' }, form);
  cancel.addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => dlg.remove());
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const cur = form.pwCur.value, nw = form.pwNew.value;
    if (nw.length < 6) { msg.textContent = 'كلمة المرور الجديدة يجب ألا تقل عن ٦ أحرف.'; msg.className = 'form__msg err'; return; }
    if (nw !== form.pwNew2.value) { msg.textContent = 'كلمتا المرور غير متطابقتين.'; msg.className = 'form__msg err'; return; }
    save.disabled = true;
    try {
      await changePassword(cur, nw);
      msg.textContent = '✔ تم تغيير كلمة المرور.'; msg.className = 'form__msg ok';
      setTimeout(() => dlg.close(), 1200);
    } catch (err) {
      msg.textContent = err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' ? 'كلمة المرور الحالية غير صحيحة.' : errorText(err);
      msg.className = 'form__msg err'; save.disabled = false;
    }
  });
  document.body.append(dlg);
  dlg.showModal();
}

const VIEWS = { student: studentView, parent: parentView, teacher: teacherView, school: schoolView, admin: adminView };

// ---------- Boot ----------
if (!configured) {
  show(notConfiguredBox());
} else {
  onUser(async me => {
    if (!me) return location.replace('login.html');
    who.replaceChildren(
      h('span', { class: 'who__name' }, me.name || me.email, me.role ? h('small', null, ROLES[me.role]) : null),
      h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: passwordDialog }, 'كلمة المرور'),
      h('button', { type: 'button', class: 'btn btn--xs btn--ghost', onclick: logout }, 'خروج'));

    if (me.deleted) {
      return show(message('🗑', 'تم حذف هذا الحساب',
        'حذفت إدارة المنصة هذا الحساب نهائياً، فلم يعد بالإمكان استخدامه. للاستفسار تواصل مع إدارة المنصة.',
        h('button', { type: 'button', class: 'btn btn--primary', onclick: logout }, 'خروج')));
    }
    if (!me.hasProfile) {
      return show(message('⚠️', 'لم يكتمل إنشاء حسابك',
        'تم إنشاء حساب الدخول لكن تعذّر حفظ بياناتك. تواصل مع إدارة المنصة لإكمال التسجيل.'));
    }
    if (me.role === 'teacher' && !me.schoolId && me.status === 'pending') {
      return show(message('🏫', 'اربط حسابك بمدرستك',
        'أنشئ «رمز الانضمام» وأعطه لإدارة مدرستك؛ تدخله في لوحتها فيُفعَّل حسابك وتربطك بطلابك. يمكنك في الأثناء التدرّب على الاختبارات المحاكية.',
        h('a', { class: 'btn btn--ghost', href: 'index.html#practice' }, 'تدرّب الآن')), await joinCodePanel(me));
    }
    if (me.status === 'pending') {
      return show(message('⏳', 'حسابك بانتظار الموافقة',
        me.role === 'school' ? 'ستراجع إدارة المنصة بيانات مدرستك وتفعّل الحساب قريباً.'
          : 'ستفعّل مدرستك أو إدارة المنصة حسابك قريباً. يمكنك في الأثناء التدرّب على الاختبارات المحاكية.',
        h('a', { class: 'btn btn--primary', href: 'index.html#practice' }, 'تدرّب الآن')));
    }
    if (me.status !== 'active') {
      return show(message('⛔', 'الحساب موقوف', 'تم إيقاف هذا الحساب. تواصل مع مدرستك أو إدارة المنصة.'));
    }
    try {
      await VIEWS[me.role](me);
    } catch (e) {
      console.error(e);
      show(message('⚠️', 'تعذّر تحميل البيانات', errorText(e)));
    }
  });
}
