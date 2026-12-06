// مكتبة معيار التفوق التعليمية: مذكرات المعايير، وأوراق العمل، والحقائب التدريبية،
// والاختبارات التشخيصية، والألعاب التعليمية، ونماذج خطط تحسين نواتج التعلم.
// كل المحتوى يُولَّد في المتصفح من بنك الأسئلة، فلا يحتاج تسجيل دخول ولا خادماً.
import { h, fmt, qN, GRADES, SUBJECTS } from './ui.js?v=202612062052';
import { questionMap, pickQuestions, renderQuestions, answerKeyTable, LETTERS } from './exam-common.js?v=202612062052';
import { NOTES, KITS, ACTIONS } from './library-content.js?v=202612062052';

const BANK = window.NAFES_BANK || {};
const OC = window.NAFES_OUTCOMES;
const app = document.getElementById('app');
const show = (...n) => app.replaceChildren(...n.filter(Boolean));
const LEVELS = { k: 'معرفة', a: 'تطبيق', r: 'استدلال' };
const gradesOf = s => [...new Set(BANK[s].items.map(q => q.g))].sort((a, b) => a - b);
const domName = (s, d) => BANK[s].domains[d].name;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* غير متاح */ } } };

const SECTIONS = {
  outcomes: { icon: '📜', title: 'نواتج التعلم والمهارات', desc: 'نواتج التعلم الرسمية للاختبارات الوطنية ٢٠٢٥ ومؤشراتها لكل صف ومادة، مرتّبة تحت معايير نافس، وجاهزة للطباعة.' },
  notes: { icon: '📘', title: 'مذكرات شرح المعايير', desc: 'شرح كل معيار لكل صف: ما يقيسه، والمهارات المطلوبة، واستراتيجيات الحل، والأخطاء الشائعة، وأمثلة محلولة وتمارين.' },
  worksheets: { icon: '📝', title: 'أوراق العمل', desc: 'ورقة عمل جديدة في كل مرة حسب المادة والصف والمعيار، جاهزة للطباعة مع مفتاح الإجابة.' },
  kits: { icon: '🎒', title: 'الحقائب التدريبية', desc: 'برامج تدريبية جاهزة للمعلمين والطلاب وأولياء الأمور: أهداف وجلسات وأنشطة وتقويم.' },
  diagnostic: { icon: '🩺', title: 'الاختبارات التشخيصية', desc: 'اختبار متوازن يغطي كل المعايير، مع جدول تشخيص يحدد المعايير التي يحتاج فيها الطالب إلى دعم.' },
  games: { icon: '🎮', title: 'الألعاب التعليمية', desc: 'تحدي الدقيقة، والمطابقة، وسباق الحساب الذهني: تعلّم ممتع على أسئلة نافس.' },
  improve: { icon: '📋', title: 'نماذج خطط تحسين نواتج التعلم', desc: 'نموذج خطة قابل للتعديل والطباعة، يُعبّأ تلقائياً بالمعايير الضعيفة والإجراءات المقترحة.' }
};

// ---------- عناصر مشتركة ----------
function head(key) {
  const S = SECTIONS[key];
  return h('div', { class: 'lib-head no-print' },
    h('a', { href: '#', class: 'lib-back' }, '→ المكتبة'),
    h('h1', null, `${S.icon} ${S.title}`), h('p', { class: 'muted' }, S.desc));
}
const opt = (v, t, sel) => h('option', { value: String(v), selected: !!sel }, t);
// قوائم المادة والصف والمعيار مترابطة
function pickers({ withDomain = true, onChange, saved = {} }) {
  const subj = h('select', { 'aria-label': 'المادة', id: 'libSubject' }, Object.entries(SUBJECTS).map(([k, v]) => opt(k, v, k === saved.subject)));
  const grade = h('select', { 'aria-label': 'الصف', id: 'libGrade' });
  const dom = withDomain ? h('select', { 'aria-label': 'المعيار', id: 'libDomain' }) : null;
  const fill = () => {
    const keepG = grade.value || saved.grade, keepD = dom && (dom.value || saved.domain);
    grade.replaceChildren(...gradesOf(subj.value).map(g => opt(g, 'الصف ' + GRADES[g], String(g) === String(keepG))));
    if (dom) dom.replaceChildren(...Object.entries(BANK[subj.value].domains).map(([k, d]) => opt(k, d.name, k === keepD)));
  };
  fill();
  subj.addEventListener('change', () => { fill(); onChange(); });
  grade.addEventListener('change', onChange);
  if (dom) dom.addEventListener('change', onChange);
  const get = () => ({ subject: subj.value, grade: Number(grade.value), domain: dom ? dom.value : 'all' });
  return { nodes: [h('label', null, 'المادة', subj), h('label', null, 'الصف', grade), dom ? h('label', null, 'المعيار', dom) : null].filter(Boolean), get };
}
const printBtn = () => h('button', { type: 'button', class: 'btn btn--primary btn--sm', onclick: () => window.print() }, '🖨 طباعة');
const docHead = (title, sub) => h('div', { class: 'lib-doc__head' },
  h('img', { src: 'assets/logo-mark.svg', alt: '', width: 40, height: 40 }),
  h('div', null, h('small', null, 'مكتبة معيار التفوق التعليمية'), h('h2', null, title), sub ? h('p', null, sub) : null));
const studentLine = () => h('div', { class: 'lib-student' }, h('span', null, 'اسم الطالب: ', h('i')), h('span', null, 'الفصل: ', h('i', { class: 's' })), h('span', null, 'التاريخ: ', h('i', { class: 's' })));
const testOf = (subject, grade, ids) => ({ subject, grade, items: ids.map(q => ({ q, o: shuffle([0, 1, 2, 3]) })) });
function itemsOf(subject, grade, domain) {
  return Object.values(questionMap()).filter(x => x.subject === subject && x.item.g === grade && (domain === 'all' || x.item.d === domain));
}
// اختيار ثابت لأمثلة المذكرة حتى تبقى المذكرة نفسها في كل مرة
function spread(list, n) { if (list.length <= n) return list; const step = list.length / n; return Array.from({ length: n }, (_, i) => list[Math.floor(i * step)]); }

// ---------- ١. مذكرات شرح المعايير ----------
function notesView() {
  const doc = h('article', { class: 'lib-doc' });
  const saved = store.get('lib-notes', {});
  const p = pickers({ saved, onChange: () => draw() });
  const draw = () => {
    const { subject, grade, domain } = p.get();
    store.set('lib-notes', { subject, grade, domain });
    const N = NOTES[subject][domain], S = BANK[subject];
    const all = itemsOf(subject, grade, domain);
    const solo = all.filter(x => !x.item.p);
    const exPool = (solo.filter(x => x.item.e).length >= 3 ? solo.filter(x => x.item.e) : solo.length >= 3 ? solo : all);
    const examples = spread(exPool, 3);
    const rest = all.filter(x => !examples.includes(x) && !x.item.p);
    const practice = testOf(subject, grade, spread(rest.length >= 6 ? rest : all.filter(x => !examples.includes(x)), 6).map(x => x.id));
    const example = (x, i) => {
      const it = x.item, P = it.p && S.passages[it.p];
      return h('div', { class: 'lib-example' },
        P ? h('blockquote', { class: 'quiz__passage' }, h('b', null, `«${P.title}»`), h('p', null, fmt(P.text))) : null,
        it.f && window.NAFES_FIGS && window.NAFES_FIGS[it.f] ? (() => { const d = h('div', { class: 'lib-fig' }); d.innerHTML = window.NAFES_FIGS[it.f](); return d; })() : null,
        h('p', { class: 'lib-example__q' }, h('b', null, `مثال ${fmt(i + 1)}: `), fmt(it.q)),
        h('p', { class: 'lib-example__opts' }, it.o.map((o, j) => h('span', { class: j === 0 ? 'ok' : '' }, fmt(o)))),
        h('p', { class: 'lib-example__a' }, h('b', null, '✔ الإجابة: '), fmt(it.o[0]), it.e ? h('span', null, ' — ', fmt(it.e)) : null),
        h('small', { class: 'muted' }, `المستوى المعرفي: ${LEVELS[it.l] || ''}`));
    };
    doc.replaceChildren(
      docHead(`مذكرة شرح معيار «${domName(subject, domain)}»`, `${SUBJECTS[subject]} · الصف ${GRADES[grade]}`),
      h('section', { class: 'lib-box lib-box--what' }, h('h3', null, '🎯 ما يقيسه المعيار'), h('p', null, N.what), h('p', { class: 'muted' }, S.domains[domain].desc)),
      h('div', { class: 'lib-cols' },
        h('section', { class: 'lib-box' }, h('h3', null, '📌 المهارات المطلوبة في هذا الصف'), h('ul', null, (N.skills[grade] || []).map(t => h('li', null, t)))),
        h('section', { class: 'lib-box' }, h('h3', null, '💡 استراتيجيات الحل'), h('ul', null, N.tips.map(t => h('li', null, t))))),
      OC && OC.count(subject, grade, domain) ? h('section', { class: 'lib-box lib-box--oc' }, h('h3', null, '📜 مهارات المعيار في نواتج التعلم الرسمية ٢٠٢٥'), OC.render(subject, grade, domain)) : null,
      h('section', { class: 'lib-box lib-box--warn' }, h('h3', null, '⚠️ أخطاء شائعة'), h('ul', null, N.mistakes.map(t => h('li', null, t)))),
      h('section', { class: 'lib-box' }, h('h3', null, '✍️ أمثلة محلولة'), ...examples.map(example)),
      h('section', { class: 'lib-box lib-practice' }, h('h3', null, `🏋️ تدرّب بنفسك (${qN(practice.items.length)})`),
        h('div', { class: 'booklet booklet--compact' }, h('div', { class: 'bk-body' }, ...renderQuestions(practice, { mode: 'print' })))),
      h('section', { class: 'lib-box lib-key' }, h('h3', null, '🔑 مفتاح إجابات التمارين'), answerKeyTable(practice)));
  };
  draw();
  show(head('notes'), h('div', { class: 'lib-bar no-print' }, ...p.nodes, printBtn()), doc);
}

// ---------- نواتج التعلم والمهارات (وثيقة هيئة تقويم التعليم والتدريب ٢٠٢٥) ----------
function outcomesView(id) {
  const doc = h('article', { class: 'lib-doc' });
  const [hs, hg] = (id || '').split('-');
  const saved = BANK[hs] ? { subject: hs, grade: Number(hg), domain: 'all' } : store.get('lib-outcomes', {});
  const p = pickers({ saved, onChange: () => draw() });
  // «كل المعايير» خيار إضافي في قائمة المعيار
  const dom = p.nodes[2].querySelector('select');
  const addAll = () => { if (!dom.querySelector('option[value="all"]')) dom.prepend(opt('all', 'كل المعايير', saved.domain === 'all' || !saved.domain)); };
  addAll(); if (!saved.domain || saved.domain === 'all') dom.value = 'all';
  p.nodes[0].querySelector('select').addEventListener('change', () => { addAll(); dom.value = 'all'; draw(); });
  const draw = () => {
    const { subject, grade, domain } = p.get();
    store.set('lib-outcomes', { subject, grade, domain });
    const doms = domain === 'all' ? Object.keys(BANK[subject].domains) : [domain];
    const total = doms.reduce((n, d) => n + OC.count(subject, grade, d), 0);
    doc.replaceChildren(
      docHead(`نواتج التعلم ومهاراتها — ${SUBJECTS[subject]}`, `الصف ${GRADES[grade]} · ${domain === 'all' ? 'كل المعايير' : 'معيار «' + domName(subject, domain) + '»'} · ${fmt(total)} مهارة`),
      h('p', { class: 'muted lib-oc-note' }, 'المصدر: ', OC.source, '. النواتج محددة لنهاية الصف (غير مقسّمة على الفصول الدراسية)، وكل مهارة مُدرجة تحت معيار نافس الذي يقيسها في الموقع.'),
      ...doms.map(d => {
        const n = OC.count(subject, grade, d);
        return n ? h('section', { class: 'lib-box lib-box--oc', 'data-domain': d },
          h('h3', null, `🎯 ${domName(subject, d)} `, h('small', { class: 'muted' }, `(${fmt(n)} مهارة)`)),
          OC.render(subject, grade, d)) : null;
      }));
  };
  draw();
  show(head('outcomes'), h('div', { class: 'lib-bar no-print' }, ...p.nodes, printBtn()), doc);
}

// ---------- ٢. أوراق العمل ----------
function worksheetsView() {
  const doc = h('article', { class: 'lib-doc' });
  const saved = store.get('lib-ws', {});
  const count = h('select', { 'aria-label': 'عدد الأسئلة' }, [5, 10, 15, 20].map(n => opt(n, qN(n), n === (saved.count || 10))));
  const keyOn = h('input', { type: 'checkbox', checked: saved.key !== false });
  const allOpt = h('option', { value: 'all' }, 'كل المعايير');
  const p = pickers({ saved, onChange: () => draw() });
  const domSel = p.nodes[2].querySelector('select'); domSel.prepend(allOpt); if (!saved.domain || saved.domain === 'all') domSel.value = 'all';
  const draw = () => {
    const { subject, grade } = p.get(), domain = domSel.value, n = Number(count.value);
    store.set('lib-ws', { subject, grade, domain, count: n, key: keyOn.checked });
    const items = pickQuestions({ subject, grade, domain, count: n });
    const test = { subject, grade, items };
    doc.replaceChildren(
      docHead(`ورقة عمل: ${domain === 'all' ? SUBJECTS[subject] : domName(subject, domain)}`, `${SUBJECTS[subject]} · الصف ${GRADES[grade]} · ${qN(items.length)}`),
      studentLine(),
      h('div', { class: 'booklet booklet--compact' }, h('div', { class: 'bk-body' }, ...renderQuestions(test, { mode: 'print' }))),
      keyOn.checked ? h('section', { class: 'lib-box lib-key lib-pagebreak' }, h('h3', null, '🔑 مفتاح الإجابة (للمعلم)'), answerKeyTable(test)) : null);
  };
  domSel.addEventListener('change', draw); count.addEventListener('change', draw); keyOn.addEventListener('change', draw);
  draw();
  show(head('worksheets'), h('div', { class: 'lib-bar no-print' }, ...p.nodes, h('label', null, 'العدد', count),
    h('label', { class: 'lib-check' }, keyOn, 'مفتاح الإجابة'),
    h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: draw }, '🔄 ورقة جديدة'), printBtn()), doc);
}

// ---------- ٣. الحقائب التدريبية ----------
function kitsView(id) {
  const kit = KITS.find(k => k.id === id);
  if (kit) {
    return show(head('kits'), h('div', { class: 'lib-bar no-print' }, h('a', { class: 'btn btn--ghost btn--sm', href: '#kits' }, '→ كل الحقائب'), printBtn()),
      h('article', { class: 'lib-doc' },
        docHead(`حقيبة تدريبية: ${kit.title}`, `الفئة المستهدفة: ${kit.audience} · المدة: ${kit.hours}`),
        h('section', { class: 'lib-box lib-box--what' }, h('h3', null, '🎯 الأهداف'), h('ol', null, kit.goals.map(g => h('li', null, g)))),
        ...kit.sessions.map((s, i) => h('section', { class: 'lib-box lib-session' },
          h('h3', null, `الجلسة ${fmt(i + 1)}: ${s.title}`, h('span', { class: 'chip' }, '⏱ ' + s.time)),
          h('ol', null, s.acts.map(a => h('li', null, a))))),
        h('div', { class: 'lib-cols' },
          h('section', { class: 'lib-box' }, h('h3', null, '🧰 الأدوات والمصادر'), h('ul', null, kit.tools.map(t => h('li', null, t)))),
          h('section', { class: 'lib-box' }, h('h3', null, '📏 التقويم'), h('ul', null, kit.assess.map(t => h('li', null, t)))))));
  }
  show(head('kits'), h('div', { class: 'lib-grid' }, KITS.map(k => h('a', { class: 'lib-card', href: '#kits/' + k.id },
    h('span', { class: 'lib-card__icon' }, k.icon), h('h3', null, k.title),
    h('p', null, `${k.audience}`), h('small', { class: 'muted' }, `${k.hours} · ${fmt(k.sessions.length)} ${k.sessions.length > 2 ? 'جلسات' : k.sessions.length === 2 ? 'جلستان' : 'جلسة'}`)))));
}

// ---------- ٤. الاختبارات التشخيصية ----------
function diagnosticView() {
  const doc = h('article', { class: 'lib-doc' });
  const saved = store.get('lib-diag', {});
  const p = pickers({ withDomain: false, saved, onChange: () => draw() });
  const draw = () => {
    const { subject, grade } = p.get();
    store.set('lib-diag', { subject, grade });
    const doms = Object.keys(BANK[subject].domains).filter(d => itemsOf(subject, grade, d).length);
    let items;
    if (subject === 'reading') items = pickQuestions({ subject, grade, count: 15 });
    else items = doms.flatMap(d => pickQuestions({ subject, grade, domain: d, count: 4 }));
    const test = { subject, grade, items };
    const Q = questionMap();
    const byDom = {};
    items.forEach((it, i) => { const d = Q[it.q].item.d; (byDom[d] = byDom[d] || []).push(i + 1); });
    doc.replaceChildren(
      docHead(`اختبار تشخيصي: ${SUBJECTS[subject]}`, `الصف ${GRADES[grade]} · ${qN(items.length)} تغطي ${fmt(Object.keys(byDom).length)} معايير`),
      studentLine(),
      h('p', { class: 'muted' }, 'الهدف من هذا الاختبار تحديد مستوى الطالب في كل معيار قبل التدريس أو بعده، وليس رصد درجة.'),
      h('div', { class: 'booklet booklet--compact' }, h('div', { class: 'bk-body' }, ...renderQuestions(test, { mode: 'print' }))),
      h('section', { class: 'lib-box lib-pagebreak' }, h('h3', null, '🩺 جدول التشخيص (يعبّئه المعلم)'),
        h('p', { class: 'muted' }, 'صحّح الأسئلة بمفتاح الإجابة، ثم اكتب عدد الإجابات الصحيحة لكل معيار وحدّد المستوى: متقن ٨٠٪ فأكثر، ومتوسط ٦٠–٧٩٪، ويحتاج دعماً أقل من ٦٠٪.'),
        h('table', { class: 'tbl lib-diag' },
          h('thead', null, h('tr', null, ...['المعيار', 'أرقام الأسئلة', 'الصحيح', 'متقن', 'متوسط', 'يحتاج دعماً'].map(t => h('th', null, t)))),
          h('tbody', null, Object.entries(byDom).map(([d, ns]) => h('tr', null,
            h('td', null, domName(subject, d)), h('td', null, fmt(ns.join('، '))), h('td', null, fmt(`.... / ${ns.length}`)),
            h('td', null, '☐'), h('td', null, '☐'), h('td', null, '☐')))))),
      h('section', { class: 'lib-box lib-key' }, h('h3', null, '🔑 مفتاح الإجابة'), answerKeyTable(test)),
      h('p', { class: 'muted no-print' }, '💡 لتصحيحه آلياً ومعرفة نتيجة كل معيار تلقائياً: أنشئ من حساب المعلم اختباراً بالمادة والصف نفسيهما، واطبعه أو اجعل الطلاب يحلّونه إلكترونياً.'));
  };
  draw();
  show(head('diagnostic'), h('div', { class: 'lib-bar no-print' }, ...p.nodes, h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: draw }, '🔄 نسخة أخرى'), printBtn()), doc);
}

// ---------- ٥. الألعاب التعليمية ----------
const GAMES = {
  minute: { icon: '⏱️', title: 'تحدي الدقيقة', desc: 'أجب عن أكبر عدد من الأسئلة في ٦٠ ثانية.' },
  match: { icon: '🧩', title: 'المطابقة', desc: 'طابِق كل سؤال بإجابته الصحيحة بأقل عدد من المحاولات.' },
  mental: { icon: '⚡', title: 'سباق الحساب الذهني', desc: '١٠ عمليات حسابية سريعة حسب صفك. اكتب الناتج بأسرع وقت.' }
};
const shortPool = (subject, grade) => itemsOf(subject, grade, 'all').map(x => x.item)
  .filter(it => !it.p && !it.f && it.q.length <= 95 && it.o.every(o => String(o).length <= 40));

function gamesView(id) {
  if (!GAMES[id]) {
    return show(head('games'), h('div', { class: 'lib-grid' }, Object.entries(GAMES).map(([k, g]) => h('a', { class: 'lib-card', href: '#games/' + k },
      h('span', { class: 'lib-card__icon' }, g.icon), h('h3', null, g.title), h('p', null, g.desc),
      h('small', { class: 'muted' }, 'أفضل نتيجة: ' + fmt(store.get('lib-best-' + k, '—')))))));
  }
  const G = GAMES[id];
  const stage = h('div', { class: 'game' });
  const saved = store.get('lib-game', {});
  const p = pickers({ withDomain: false, saved: id === 'mental' ? { subject: 'math', grade: saved.grade } : saved, onChange: () => intro() });
  if (id === 'mental') p.nodes[0].hidden = true;
  const intro = () => {
    const { subject, grade } = p.get();
    store.set('lib-game', { subject, grade });
    stage.replaceChildren(h('div', { class: 'game__intro' }, h('div', { class: 'game__big' }, G.icon), h('h2', null, G.title), h('p', null, G.desc),
      h('button', { type: 'button', class: 'btn btn--primary', id: 'gameStart', onclick: () => ({ minute, match, mental })[id](subject, grade) }, '▶ ابدأ')));
  };
  const finish = (score, text, better) => {
    const key = 'lib-best-' + id, best = store.get(key, null);
    const isBest = best == null || better(score, best);
    if (isBest) store.set(key, score);
    stage.replaceChildren(h('div', { class: 'game__intro' }, h('div', { class: 'game__big' }, isBest ? '🏆' : '🎉'), h('h2', null, text),
      h('p', null, isBest ? 'رقم قياسي جديد!' : `أفضل نتيجة لك: ${fmt(best)}`),
      h('button', { type: 'button', class: 'btn btn--primary', onclick: intro }, '🔄 العب مرة أخرى')));
  };

  function minute(subject, grade) {
    const pool = shuffle(shortPool(subject, grade));
    let score = 0, done = 0, left = 60, i = 0;
    const clock = h('b', { class: 'game__clock' }), board = h('div');
    const tick = setInterval(() => { left--; clock.textContent = '⏱ ' + fmt(left); if (left <= 0) end(); }, 1000);
    const end = () => { clearInterval(tick); finish(score, `أجبت إجابة صحيحة عن ${qN(score)} من ${fmt(done)}`, (a, b) => a > b); };
    const next = () => {
      if (i >= pool.length) return end();
      const it = pool[i++], order = shuffle([0, 1, 2, 3]);
      board.replaceChildren(h('p', { class: 'game__q' }, fmt(it.q)), h('div', { class: 'game__opts' }, order.map(o => {
        const b = h('button', { type: 'button', class: 'game__opt' }, fmt(it.o[o]));
        b.addEventListener('click', () => {
          done++; if (o === 0) score++;
          b.classList.add(o === 0 ? 'is-right' : 'is-wrong');
          board.querySelectorAll('.game__opt').forEach(x => { x.disabled = true; });
          if (o !== 0) board.querySelectorAll('.game__opt')[order.indexOf(0)].classList.add('is-right');
          scoreEl.textContent = '⭐ ' + fmt(score);
          setTimeout(() => { if (left > 0) next(); }, o === 0 ? 350 : 900);
        });
        return b;
      })));
    };
    const scoreEl = h('b', null, '⭐ ٠');
    clock.textContent = '⏱ ' + fmt(left);
    stage.replaceChildren(h('div', { class: 'game__bar' }, clock, scoreEl), board);
    next();
  }

  function match(subject, grade) {
    const seen = new Set();
    const pairs = shuffle(shortPool(subject, grade)).filter(it => it.q.length <= 70 && String(it.o[0]).length <= 24 && !seen.has(it.o[0]) && seen.add(it.o[0])).slice(0, 6);
    let first = null, tries = 0, found = 0;
    const cards = shuffle(pairs.flatMap((it, k) => [{ k, t: it.q, kind: 'q' }, { k, t: String(it.o[0]), kind: 'a' }]));
    const info = h('b', null);
    const upd = () => { info.textContent = fmt(`المحاولات: ${tries} · المطابَق: ${found} من ${pairs.length}`); };
    const grid = h('div', { class: 'match' }, cards.map(c => {
      const b = h('button', { type: 'button', class: 'match__card match__card--' + c.kind }, fmt(c.t));
      b.addEventListener('click', () => {
        if (b.classList.contains('is-done') || b === first) return;
        if (!first) { first = b; first._c = c; b.classList.add('is-sel'); return; }
        tries++;
        const a = first; a.classList.remove('is-sel'); first = null;
        if (a._c.k === c.k && a._c.kind !== c.kind) {
          a.classList.add('is-done'); b.classList.add('is-done'); found++; upd();
          if (found === pairs.length) setTimeout(() => finish(tries, `أنهيت المطابقة في ${fmt(tries)} محاولة`, (x, y) => x < y), 500);
        } else {
          a.classList.add('is-bad'); b.classList.add('is-bad'); upd();
          setTimeout(() => { a.classList.remove('is-bad'); b.classList.remove('is-bad'); }, 600);
        }
      });
      return b;
    }));
    upd();
    stage.replaceChildren(h('div', { class: 'game__bar' }, info, h('span', { class: 'muted' }, 'اضغط سؤالاً ثم إجابته')), grid);
  }

  function mental(_s, grade) {
    const r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const gen = () => {
      const t = r(0, 3);
      if (grade === 3) return [`${r(10, 60)} + ${r(5, 39)}`, `${r(40, 99)} − ${r(5, 39)}`, `${r(2, 10)} × ${r(2, 10)}`, (() => { const b = r(2, 10), q = r(2, 10); return `${b * q} ÷ ${b}`; })()][t];
      if (grade === 6) return [`${r(11, 25)} × ${r(3, 9)}`, (() => { const b = r(3, 12), q = r(3, 12); return `${b * q} ÷ ${b}`; })(), `${r(1, 9) * 10}٪ من ${r(1, 9) * 100}`, `${r(-20, -1)} + ${r(5, 30)}`][t];
      return [`${r(4, 15)}²`, (() => { const v = r(2, 15); return `√${v * v}`; })(), `${r(-12, -2)} × ${r(2, 9)}`, `${r(2, 9)} × ${r(-9, -2)} + ${r(1, 20)}`][t];
    };
    const evalExpr = e => {
      let x = e.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/(\d+)²/, '($1*$1)').replace(/√(\d+)/, 'Math.sqrt($1)')
        .replace(/(\d+)٪ من (\d+)/, '($1/100*$2)');
      return Math.round(Function('return ' + x)() * 100) / 100;
    };
    const ops = Array.from({ length: 10 }, gen);
    let i = 0, ok = 0; const t0 = Date.now();
    const input = h('input', { type: 'text', inputmode: 'numeric', class: 'game__input', dir: 'ltr', autocomplete: 'off', 'aria-label': 'الناتج' });
    const q = h('p', { class: 'game__q game__q--big', dir: 'ltr' }), fb = h('p', { class: 'game__fb' }), bar = h('b');
    const show1 = () => { bar.textContent = fmt(`${i + 1} من ١٠ · صحيح: ${ok}`); q.textContent = fmt(ops[i] + ' = ?'); input.value = ''; input.focus(); };
    const submit = () => {
      const v = Number(input.value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('−', '-').trim());
      if (input.value.trim() === '' || Number.isNaN(v)) return;
      const ans = evalExpr(ops[i]);
      if (v === ans) { ok++; fb.textContent = '✔ صحيح'; fb.className = 'game__fb ok'; } else { fb.textContent = fmt(`✗ الناتج ${ans}`); fb.className = 'game__fb err'; }
      i++;
      if (i >= ops.length) { const s = Math.round((Date.now() - t0) / 1000); return setTimeout(() => finish(ok, fmt(`${ok} من ١٠ في ${s} ثانية`), (a, b) => a > b), 700); }
      show1();
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    stage.replaceChildren(h('div', { class: 'game__bar' }, bar), q, h('div', { class: 'game__answer' }, input, h('button', { type: 'button', class: 'btn btn--primary', onclick: submit }, 'تحقق')), fb);
    show1();
  }

  show(head('games'), h('div', { class: 'lib-bar no-print' }, h('a', { class: 'btn btn--ghost btn--sm', href: '#games' }, '→ كل الألعاب'), ...p.nodes), stage);
  intro();
}

// ---------- ٦. نماذج خطط تحسين نواتج التعلم ----------
function improveView() {
  const handoff = (() => { try { const v = JSON.parse(sessionStorage.getItem('mt-plan') || 'null'); sessionStorage.removeItem('mt-plan'); return v; } catch (e) { return null; } })();
  const saved = handoff || store.get('lib-plan', {});
  const p = pickers({ withDomain: false, saved, onChange: () => {} });
  const field = (label, val = '') => { const i = h('input', { type: 'text', value: val }); return [i, h('label', null, label, i)]; };
  const [fSchool, lSchool] = field('المدرسة', saved.school || '');
  const [fPeriod, lPeriod] = field('الفترة', saved.period || 'الفصل الدراسي ......');
  const [fBy, lBy] = field('إعداد', saved.by || '');
  const body = h('tbody');
  const cell = (t = '') => h('td', { contenteditable: 'true' }, t);
  const addRow = (r = {}) => body.append(h('tr', null, cell(r.d || ''), cell(r.now || ''), cell(r.target || ''), cell(r.actions || ''), cell(r.who || ''), cell(r.when || ''), cell(r.kpi || ''),
    h('td', { class: 'no-print' }, h('button', { type: 'button', class: 'btn btn--xs btn--ghost', title: 'حذف الصف', onclick: e => e.target.closest('tr').remove() }, '✕'))));
  const suggest = rows => {
    const { subject } = p.get();
    body.replaceChildren();
    const list = rows || Object.keys(BANK[subject].domains).map(d => ({ d }));
    list.forEach(r => {
      const pct = r.pct;
      const target = pct == null ? 'رفع الإتقان إلى ٨٠٪' : `رفع الإتقان من ${fmt(pct)}٪ إلى ${fmt(Math.min(100, Math.max(80, Math.ceil((pct + 20) / 5) * 5)))}٪`;
      addRow({ d: domName(subject, r.d), now: pct == null ? '' : fmt(pct) + '٪', target, actions: ACTIONS[subject][r.d], who: 'معلم المادة', when: '٦ أسابيع',
        kpi: 'نتيجة اختبار تشخيصي بعدي من مكتبة المنصة' });
    });
  };
  const saveDraft = () => store.set('lib-plan', { ...p.get(), school: fSchool.value, period: fPeriod.value, by: fBy.value });
  [fSchool, fPeriod, fBy].forEach(i => i.addEventListener('input', saveDraft));
  if (handoff && handoff.rows) suggest(handoff.rows); else suggest();
  const title = h('h2', { class: 'lib-plan__title' });
  const meta = h('p');
  const upd = () => { const { subject, grade } = p.get(); title.textContent = `خطة تحسين نواتج التعلم — ${SUBJECTS[subject]}`; meta.textContent = `الصف ${GRADES[grade]} · ${fPeriod.value} · المدرسة: ${fSchool.value || '..........'} · إعداد: ${fBy.value || '..........'}`; };
  [fSchool, fPeriod, fBy].forEach(i => i.addEventListener('input', upd));
  p.nodes.forEach(n => n.querySelector('select').addEventListener('change', () => { upd(); saveDraft(); }));
  upd();
  show(head('improve'),
    h('div', { class: 'lib-bar no-print' }, ...p.nodes, lSchool, lPeriod, lBy),
    h('div', { class: 'lib-bar no-print' },
      h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: () => suggest() }, '✨ تعبئة مقترحة لكل المعايير'),
      h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: () => addRow() }, '➕ صف جديد'), printBtn()),
    handoff ? h('div', { class: 'notice notice--ok no-print' }, h('b', null, 'عُبّئت الخطة من نتائج طلابك:'), h('p', null, 'المعايير المدرجة هي التي تحتاج إلى تحسين، مع نسبة الإتقان الحالية. عدّل أي خانة بالضغط عليها.')) : h('p', { class: 'muted no-print' }, 'اضغط أي خانة في الجدول لتعديلها. يمكنك تعبئة الخطة تلقائياً من نتائج طلابك من لوحة التحكم ← «المهارات التي تحتاج إلى تحسين» ← «خطة تحسين».'),
    h('article', { class: 'lib-doc lib-plan' },
      h('div', { class: 'lib-doc__head' }, h('img', { src: 'assets/logo-mark.svg', alt: '', width: 40, height: 40 }), h('div', null, h('small', null, 'مكتبة معيار التفوق التعليمية'), title, meta)),
      h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl lib-plan__tbl' },
        h('thead', null, h('tr', null, ...['المعيار', 'الوضع الحالي', 'الهدف', 'الإجراءات والاستراتيجيات', 'المسؤول', 'المدة', 'مؤشر التحقق', ''].map((t, i) => h('th', { class: i === 7 ? 'no-print' : '' }, t)))),
        body)),
      h('div', { class: 'lib-sign' }, h('span', null, 'معلم المادة: ..................'), h('span', null, 'المشرف / الموجّه: ..................'), h('span', null, 'قائد المدرسة: ..................'))));
}

// ---------- الصفحة الرئيسية للمكتبة والتنقل ----------
function hub() {
  show(
    h('div', { class: 'lib-hero' },
      h('span', { class: 'badge badge--brand' }, '📚 مكتبة معيار التفوق التعليمية'),
      h('h1', null, 'كل ما يحتاجه المعلم والطالب للتفوق في نافس'),
      h('p', { class: 'lead' }, 'مذكرات وأوراق عمل وحقائب تدريبية واختبارات تشخيصية وألعاب ونماذج خطط، مبنية على معايير نافس وبنك يضم أكثر من ١٦٠٠ سؤال. جاهزة للاستخدام والطباعة.')),
    h('div', { class: 'lib-grid' }, Object.entries(SECTIONS).map(([k, S]) => h('a', { class: 'lib-card', href: '#' + k },
      h('span', { class: 'lib-card__icon' }, S.icon), h('h3', null, S.title), h('p', null, S.desc), h('span', { class: 'lib-card__go' }, 'افتح ←')))));
}

function route() {
  const [k, id] = location.hash.slice(1).split('/');
  window.scrollTo(0, 0);
  ({ outcomes: () => outcomesView(id), notes: notesView, worksheets: worksheetsView, kits: () => kitsView(id), diagnostic: diagnosticView, games: () => gamesView(id), improve: improveView }[k] || hub)();
}
window.addEventListener('hashchange', route);
route();
