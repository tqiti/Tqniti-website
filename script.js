// Mobile menu
const toggle = document.getElementById('navToggle');
const links = document.getElementById('navLinks');
toggle.addEventListener('click', () => {
  const open = links.classList.toggle('is-open');
  toggle.setAttribute('aria-expanded', String(open));
});
links.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
  links.classList.remove('is-open');
  toggle.setAttribute('aria-expanded', 'false');
}));

// Reveal on scroll
const io = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
  });
}, { threshold: 0.12 });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

// ---------- Practice: mock test, 5-minute challenge, adaptive test, mistakes notebook ----------
const BANK = window.NAFES_BANK;
const LEVELS = { k: 'معرفة', a: 'تطبيق', r: 'استدلال' };
const LEVEL_N = { k: 1, a: 2, r: 3 };
const GRADES = { 3: 'الثالث الابتدائي', 6: 'السادس الابتدائي', 9: 'الثالث المتوسط' };
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const CHALLENGE_SEC = 300, ADAPTIVE_N = 12;
const MODES = {
  mock: { icon: '📝', name: 'اختبار محاكي' },
  challenge: { icon: '⚡', name: 'تحدي ٥ دقائق' },
  adaptive: { icon: '🎯', name: 'الاختبار التكيفي' },
  mistakes: { icon: '📒', name: 'دفتر أخطائي' }
};

// Display numbers with Arabic-Indic digits, Arabic decimal separator and percent sign.
const fmt = s => String(s)
  .replace(/(\d)\.(\d)/g, '$1٫$2')
  .replace(/%/g, '٪')
  .replace(/\d/g, d => AR_DIGITS[d]);

// Arabic counted noun: ٣–١٠ أسئلة، ١١–٩٩ سؤالاً، ١٠٠ سؤال
function qCount(n) {
  const r = n % 100;
  if (n === 0) return 'لا أسئلة';
  if (n === 1) return 'سؤال واحد';
  if (n === 2) return 'سؤالان';
  if (r >= 3 && r <= 10) return fmt(n) + ' أسئلة';
  if (r >= 11) return fmt(n) + ' سؤالاً';
  return fmt(n) + ' سؤال';
}
const dayCount = n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n % 100 >= 3 && n % 100 <= 10 ? fmt(n) + ' أيام' : fmt(n) + ' يوماً';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// Seeded generator so everyone gets the same daily challenge.
function seeded(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1e9) / 1e9; };
}

const gradesOf = subj => [...new Set(BANK[subj].items.map(q => q.g))].sort((x, y) => x - y);
// Question id = subject-index (same as js/exam-common.js)
const QID = new Map();
const QBY = {};
Object.entries(BANK).forEach(([s, S]) => S.items.forEach((q, i) => { QID.set(q, `${s}-${i}`); QBY[`${s}-${i}`] = q; }));

// ---- Local progress (per signed-in user, or this device for guests) ----
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* unavailable */ } }
};
const who = () => window.NAFES_UID || 'guest';
const localStates = () => store.get('mt-qstate:' + who(), {});
function setState(qid, ok) {
  const s = localStates();
  s[qid] = { ok, t: Date.now() };
  store.set('mt-qstate:' + who(), s);
}
// Merge with the states derived from saved results (js/site-auth.js), newest wins.
function allStates() {
  const out = { ...((window.NAFES_PROGRESS && window.NAFES_PROGRESS.states) || {}) };
  for (const [q, v] of Object.entries(localStates())) if (!out[q] || out[q].t <= v.t) out[q] = v;
  return out;
}
function mistakes(subj, grade) {
  return Object.entries(allStates()).filter(([q, v]) => !v.ok && QBY[q] && q.startsWith(subj + '-') && (grade === 'all' || QBY[q].g === Number(grade)))
    .sort((a, b) => b[1].t - a[1].t).map(([q]) => QBY[q]);
}
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function challengeDays() {
  return new Set([...store.get('mt-chal:' + who(), []), ...((window.NAFES_PROGRESS && window.NAFES_PROGRESS.challengeDays) || [])]);
}
function streak() {
  const days = challengeDays();
  const d = new Date();
  const today = days.has(dayKey(d));
  if (!today) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return { n, today };
}

const card = document.getElementById('quizCard');
const tabsWrap = document.getElementById('subjectTabs');
let subject = 'math';
let mode = 'mock';
let setup = { grade: 'all', domain: 'all', count: '10' };
let run = null;
let timer = null;

// Deep link: index.html?mode=challenge&s=math&g=6&d=geo#practice
(() => {
  const p = new URLSearchParams(location.search);
  if (MODES[p.get('mode')]) mode = p.get('mode');
  if (BANK[p.get('s')]) subject = p.get('s');
  if (p.get('g') && gradesOf(subject).includes(Number(p.get('g')))) setup.grade = p.get('g');
  if (p.get('d') && BANK[subject].domains[p.get('d')]) setup.domain = p.get('d');
})();
const userGrade = () => window.NAFES_GRADE && gradesOf(subject).includes(window.NAFES_GRADE) ? String(window.NAFES_GRADE) : null;

function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
function elapsed() { return Math.floor((Date.now() - run.start) / 1000); }
function clock(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return fmt(`${m}:${String(s).padStart(2, '0')}`);
}
const remaining = () => Math.max(0, CHALLENGE_SEC - elapsed());

function pool() {
  return BANK[subject].items.filter(q =>
    (setup.grade === 'all' || q.g === Number(setup.grade)) &&
    (setup.domain === 'all' || q.d === setup.domain));
}

// Tabs
Object.entries(BANK).forEach(([key, s]) => {
  const b = el('button', 'filter', `${s.icon} ${s.name}`);
  b.dataset.subject = key;
  b.setAttribute('role', 'tab');
  b.addEventListener('click', () => {
    subject = key;
    setup = { grade: userGrade() && mode !== 'mock' ? userGrade() : 'all', domain: 'all', count: setup.count };
    renderSetup();
  });
  tabsWrap.append(b);
});

function syncTabs() {
  tabsWrap.querySelectorAll('[data-subject]').forEach(t => {
    const on = t.dataset.subject === subject;
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-selected', String(on));
  });
}

function selectField(label, name, options, value) {
  const wrap = el('label', 'quiz__field');
  wrap.append(el('span', null, label));
  const sel = el('select');
  sel.name = name;
  options.forEach(([v, t]) => {
    const o = el('option', null, t);
    o.value = v;
    if (String(v) === String(value)) o.selected = true;
    sel.append(o);
  });
  wrap.append(sel);
  return [wrap, sel];
}

function modeBar() {
  const bar = el('div', 'quiz__modes');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'نوع التدريب');
  Object.entries(MODES).forEach(([k, m]) => {
    const b = el('button', 'quiz__mode' + (k === mode ? ' is-active' : ''));
    b.type = 'button';
    b.dataset.mode = k;
    b.setAttribute('aria-pressed', String(k === mode));
    b.append(el('span', null, m.icon), el('b', null, m.name));
    if (k === 'mistakes') { const n = mistakes(subject, 'all').length; if (n) b.append(el('small', 'quiz__count', fmt(n))); }
    if (k === 'challenge') { const s = streak(); if (s.n) b.append(el('small', 'quiz__count', '🔥' + fmt(s.n))); }
    b.addEventListener('click', () => {
      mode = k;
      if (k !== 'mock' && setup.grade === 'all') setup.grade = userGrade() || (k === 'mistakes' ? 'all' : String(gradesOf(subject)[0]));
      renderSetup();
    });
    bar.append(b);
  });
  return bar;
}

function renderSetup() {
  stopTimer();
  run = null;
  syncTabs();
  const S = BANK[subject];
  card.replaceChildren(modeBar());
  if (mode !== 'mock' && mode !== 'mistakes' && setup.grade === 'all') setup.grade = userGrade() || String(gradesOf(subject)[0]);

  const titles = {
    mock: `إعدادات اختبار ${S.name}`,
    challenge: `⚡ تحدي ٥ دقائق في ${S.name}`,
    adaptive: `🎯 الاختبار التكيفي في ${S.name}`,
    mistakes: `📒 دفتر أخطائي في ${S.name}`
  };
  card.append(el('h3', 'quiz__title', titles[mode]));
  const grid = el('div', 'quiz__setup');
  const gradeOpts = gradesOf(subject).map(g => [g, 'الصف ' + GRADES[g]]);
  const [gWrap, gSel] = selectField('الصف', 'grade', mode === 'mock' || mode === 'mistakes' ? [['all', 'جميع الصفوف'], ...gradeOpts] : gradeOpts, setup.grade);
  const [dWrap, dSel] = selectField('المعيار', 'domain',
    [['all', 'جميع المعايير'], ...Object.entries(S.domains).map(([k, d]) => [k, d.name])], setup.domain);
  const [cWrap, cSel] = selectField('عدد الأسئلة', 'count',
    [['10', qCount(10)], ['20', qCount(20)], ['30', qCount(30)], ['all', 'جميع الأسئلة المتاحة']], setup.count);
  grid.append(gWrap);
  if (mode === 'mock' || mode === 'adaptive') grid.append(dWrap);
  if (mode === 'mock') grid.append(cWrap);

  const intro = el('div', 'quiz__intro');
  const info = el('p', 'quiz__info');
  const desc = el('p', 'quiz__desc');
  const startBtn = el('button', 'btn btn--primary', {
    mock: 'ابدأ الاختبار', challenge: 'ابدأ التحدي', adaptive: 'ابدأ الاختبار التكيفي', mistakes: 'أعد التدرّب على أخطائي'
  }[mode]);
  startBtn.type = 'button';
  const list = el('div', 'quiz__mlist');

  if (mode === 'challenge') {
    const s = streak();
    intro.append(
      el('p', null, 'تدريب يومي سريع: أجب عن أكبر عدد من الأسئلة خلال ٥ دقائق. أسئلة التحدي واحدة لكل طلاب الصف في اليوم نفسه.'),
      el('p', 'quiz__streak', s.n ? `🔥 سلسلتك: ${dayCount(s.n)} متتالية` + (s.today ? ' — أنجزت تحدي اليوم ✔' : ' — أكمل تحدي اليوم لتحافظ عليها') : '🔥 ابدأ سلسلتك اليوم، وعُد غداً لتزيدها.'));
  } else if (mode === 'adaptive') {
    intro.append(el('p', null, fmt(`${qCount(ADAPTIVE_N)} تتغير صعوبتها حسب إجاباتك: الإجابة الصحيحة تنقلك إلى سؤال أصعب، والخاطئة إلى سؤال أسهل. في النهاية تعرف مستواك التقديري.`)));
  } else if (mode === 'mistakes') {
    intro.append(el('p', null, 'كل سؤال أخطأت فيه يُحفظ هنا تلقائياً. أعد حله، وإذا أجبت عنه صحيحاً يخرج من الدفتر.'));
  }

  const update = () => {
    setup = { grade: gSel.value, domain: mode === 'mock' || mode === 'adaptive' ? dSel.value : 'all', count: cSel.value };
    desc.textContent = setup.domain === 'all' ? '' : S.domains[setup.domain].desc;
    list.replaceChildren();
    if (mode === 'mistakes') {
      const m = mistakes(subject, setup.grade);
      info.textContent = m.length ? `في دفترك ${qCount(m.length)} لم تُتقنها بعد` + (m.length > 20 ? ' — سنبدأ بأحدث ٢٠ منها' : '') : 'دفترك فارغ 🎉 لا توجد أخطاء محفوظة في هذه المادة. تدرّب وسيُجمع هنا كل سؤال تخطئ فيه.';
      startBtn.disabled = !m.length;
      if (m.length) {
        const by = {};
        m.forEach(q => { by[q.d] = (by[q.d] || 0) + 1; });
        const ul = el('ul', 'quiz__mdom');
        Object.entries(by).sort((a, b) => b[1] - a[1]).forEach(([d, n]) => { const li = el('li'); li.append(el('b', null, S.domains[d].name), ' ' + qCount(n)); ul.append(li); });
        list.append(ul);
      }
      return;
    }
    const n = pool().length;
    const take = mode === 'challenge' ? null : mode === 'adaptive' ? Math.min(n, ADAPTIVE_N) : setup.count === 'all' ? n : Math.min(n, Number(setup.count));
    info.textContent = !n ? 'لا توجد أسئلة بهذه الإعدادات.'
      : mode === 'challenge' ? 'الزمن: ٥ دقائق — الأسئلة من كل المعايير.'
      : 'الأسئلة المتاحة: ' + fmt(n) + ' — سيتضمن الاختبار ' + qCount(take);
    startBtn.disabled = n === 0;
  };
  [gSel, dSel, cSel].forEach(x => x.addEventListener('change', update));
  startBtn.addEventListener('click', startRun);
  update();

  card.append(intro, grid, desc, info, list, startBtn);
}

// Keep questions about the same reading passage or figure together.
function groupTogether(list) {
  const group = q => q.p || q.f || q;
  const first = new Map();
  list.forEach((q, i) => { const k = group(q); if (!first.has(k)) first.set(k, i); });
  return list.slice().sort((x, y) => first.get(group(x)) - first.get(group(y)));
}

// Next adaptive question: closest level to the target that has not been asked.
function adaptivePick() {
  const used = new Set(run.list);
  const left = run.pool.filter(q => !used.has(q));
  if (!left.length) return null;
  const target = run.level;
  const dist = q => Math.abs(LEVEL_N[q.l] - target);
  const best = Math.min(...left.map(dist));
  const cands = left.filter(q => dist(q) === best);
  // Prefer a standard asked the fewest times so far, for coverage.
  const seen = {};
  run.list.forEach(q => { seen[q.d] = (seen[q.d] || 0) + 1; });
  const fewest = Math.min(...cands.map(q => seen[q.d] || 0));
  const pick = cands.filter(q => (seen[q.d] || 0) === fewest);
  return pick[Math.floor(Math.random() * pick.length)];
}

function startRun() {
  let list;
  const base = { idx: 0, answers: [], start: Date.now(), mode };
  if (mode === 'mistakes') {
    list = groupTogether(shuffle(mistakes(subject, setup.grade).slice(0, 20)));
  } else if (mode === 'challenge') {
    const all = pool();
    const solo = all.filter(q => !q.p);
    const src = solo.length >= 20 ? solo : all;
    list = shuffle(src, seeded(`${dayKey(Date.now())}|${subject}|${setup.grade}`)).slice(0, 40);
  } else if (mode === 'adaptive') {
    run = { ...base, list: [], pool: pool(), level: 2, path: [], total: Math.min(ADAPTIVE_N, pool().length) };
    run.list.push(adaptivePick());
    list = run.list;
  } else {
    list = shuffle(pool());
    if (setup.count !== 'all') list = list.slice(0, Number(setup.count));
    list = groupTogether(list);
  }
  if (mode !== 'adaptive') run = { ...base, list, total: list.length };
  stopTimer();
  timer = setInterval(() => {
    const t = document.getElementById('quizClock');
    if (run.mode === 'challenge') {
      if (t) t.textContent = '⏳ ' + clock(remaining());
      if (!remaining()) { stopTimer(); renderResult(); }
    } else if (t) t.textContent = '⏱ ' + clock(elapsed());
  }, 1000);
  renderQuestion();
  document.getElementById('practice').scrollIntoView({ block: 'start' });
}

// Figure (vector SVG drawn by questions/figures.js) with a full-screen zoom toggle.
function figureBlock(fid) {
  const fig = el('figure', 'quiz__fig');
  const zoom = el('button', 'quiz__zoom', '⤢ تكبير');
  zoom.type = 'button';
  zoom.addEventListener('click', () => {
    const on = fig.classList.toggle('is-zoomed');
    zoom.textContent = on ? '✕ إغلاق' : '⤢ تكبير';
    document.body.style.overflow = on ? 'hidden' : '';
  });
  const holder = el('div');
  holder.innerHTML = window.NAFES_FIGS[fid](); // trusted, generated locally
  fig.append(el('figcaption', null, 'تأمّل الشكل ثم أجب'), zoom, holder);
  return fig;
}

function renderQuestion() {
  document.body.style.overflow = '';
  const S = BANK[subject];
  const { list, idx } = run;
  const item = list[idx];
  const isLast = run.mode === 'challenge' ? idx === list.length - 1 : idx === run.total - 1;
  card.replaceChildren();

  const head = el('div', 'quiz__head');
  const clockEl = el('span', run.mode === 'challenge' ? 'quiz__countdown' : null, run.mode === 'challenge' ? '⏳ ' + clock(remaining()) : '⏱ ' + clock(elapsed()));
  clockEl.id = 'quizClock';
  const ok = run.answers.filter(a => a.ok).length;
  head.append(el('span', null, run.mode === 'challenge'
    ? fmt(`سؤال ${idx + 1} · صحيح ${ok}`)
    : fmt(`سؤال ${idx + 1} من ${run.total}`)), clockEl);
  const bar = el('div', 'mock__progress');
  const fill = el('span');
  fill.style.width = run.mode === 'challenge' ? `${(elapsed() / CHALLENGE_SEC) * 100}%` : `${(idx / run.total) * 100}%`;
  bar.append(fill);

  const chips = el('div', 'quiz__chips');
  chips.append(
    el('span', 'chip', S.domains[item.d].name),
    el('span', 'chip chip--soft', LEVELS[item.l]),
    el('span', 'chip chip--soft', 'الصف ' + GRADES[item.g])
  );
  if (run.mode === 'adaptive') {
    const lv = el('span', 'chip chip--level', 'الصعوبة ' + '●'.repeat(LEVEL_N[item.l]) + '○'.repeat(3 - LEVEL_N[item.l]));
    lv.title = 'تتغير الصعوبة حسب إجاباتك';
    chips.append(lv);
  }
  if (run.mode === 'mistakes') chips.append(el('span', 'chip chip--warn', '📒 من دفتر أخطائك'));
  card.append(head, bar, chips);

  if (item.p) {
    const P = S.passages[item.p];
    const box = el('blockquote', 'quiz__passage');
    box.append(el('b', null, `اقرأ النص ثم أجب — «${P.title}»`), el('p', null, fmt(P.text)));
    card.append(box);
  }

  if (item.f && window.NAFES_FIGS && window.NAFES_FIGS[item.f]) card.append(figureBlock(item.f));

  card.append(el('h3', 'quiz__q', fmt(item.q)));
  const opts = el('div', 'quiz__opts');
  const feedback = el('p', 'quiz__fb');
  const next = el('button', 'btn btn--primary', isLast ? 'عرض النتيجة' : 'السؤال التالي');
  next.type = 'button';
  next.hidden = true;
  const actions = el('div', 'quiz__qactions');
  if (run.mode === 'challenge') {
    const end = el('button', 'btn btn--ghost btn--sm', 'إنهاء التحدي');
    end.type = 'button';
    end.addEventListener('click', () => { stopTimer(); renderResult(); });
    actions.append(end);
  }

  const order = shuffle(item.o.map((t, i) => i)); // index 0 is the correct answer
  order.forEach(i => {
    const b = el('button', 'quiz__opt', fmt(item.o[i]));
    b.type = 'button';
    b.dataset.i = i;
    b.addEventListener('click', () => {
      if (run.done) return;
      opts.querySelectorAll('button').forEach(x => {
        x.disabled = true;
        if (x.dataset.i === '0') x.classList.add('is-right');
      });
      const ok = i === 0;
      if (!ok) b.classList.add('is-wrong');
      run.answers.push({ item, ok, chosen: item.o[i] });
      setState(QID.get(item), ok);
      if (run.mode === 'adaptive') {
        run.path.push({ level: LEVEL_N[item.l], ok });
        run.level = Math.max(1, Math.min(3, LEVEL_N[item.l] + (ok ? 1 : -1)));
        if (run.list.length < run.total) { const nx = adaptivePick(); if (nx) run.list.push(nx); else run.total = run.list.length; }
      }
      const why = item.e ? ' ' + fmt(item.e) : '';
      feedback.textContent = ok
        ? (run.mode === 'mistakes' ? '✔ أحسنت! خرج هذا السؤال من دفترك.' : '✔ إجابة صحيحة!') + why
        : '✘ إجابة غير صحيحة. الإجابة الصحيحة: ' + fmt(item.o[0]) + '.' + why + (run.mode === 'mistakes' ? ' سيبقى في دفترك لتعيده لاحقاً.' : '');
      feedback.className = 'quiz__fb ' + (ok ? 'ok' : 'err');
      next.textContent = (run.mode === 'adaptive' ? run.idx === run.total - 1 : isLast) ? 'عرض النتيجة' : 'السؤال التالي';
      next.hidden = false;
      next.focus({ preventScroll: true });
    });
    opts.append(b);
  });

  next.addEventListener('click', () => {
    run.idx++;
    const more = run.mode === 'adaptive' ? run.idx < run.total && run.list[run.idx] : run.idx < run.list.length;
    if (run.mode === 'challenge' && !remaining()) return renderResult();
    more ? renderQuestion() : renderResult();
  });

  actions.prepend(next);
  card.append(opts, feedback, actions);
}

function breakdown(title, keyFn, nameFn) {
  const groups = new Map();
  run.answers.forEach(a => {
    const k = keyFn(a.item);
    const g = groups.get(k) || { ok: 0, n: 0 };
    g.n++; if (a.ok) g.ok++;
    groups.set(k, g);
  });
  const box = el('div', 'quiz__breakdown');
  box.append(el('h4', null, title));
  groups.forEach((g, k) => {
    const pct = Math.round((g.ok / g.n) * 100);
    const row = el('div', 'bd');
    const label = el('div', 'bd__label');
    label.append(el('span', null, nameFn(k)), el('span', 'bd__val', fmt(`${g.ok} من ${g.n} (${pct}%)`)));
    const track = el('div', 'bd__track');
    const fill = el('span', pct >= 80 ? 'is-high' : pct >= 50 ? 'is-mid' : 'is-low');
    fill.style.width = Math.max(pct, 3) + '%';
    track.append(fill);
    row.append(label, track);
    box.append(row);
  });
  return box;
}

function tally(keyFn) {
  const out = {};
  run.answers.forEach(a => {
    const k = keyFn(a);
    out[k] = out[k] || { ok: 0, n: 0 };
    out[k].n++; if (a.ok) out[k].ok++;
  });
  return out;
}

// Ability estimate for the adaptive test: weight the last answers by difficulty.
function adaptiveLevel() {
  const last = run.path.slice(-8);
  if (!last.length) return null;
  const v = last.reduce((s, p) => s + (p.ok ? p.level : p.level - 1), 0) / last.length; // 0..3
  if (v >= 2.3) return { key: 'high', name: 'متقدم', text: 'تجيب بثبات عن أسئلة الاستدلال، وهي أصعب أسئلة نافس. حافظ على مستواك بالتحدي اليومي.' };
  if (v >= 1.4) return { key: 'mid', name: 'متوسط', text: 'تتقن أسئلة المعرفة والتطبيق. ركّز على أسئلة الاستدلال التي تحتاج تفسيراً وربطاً لتصل إلى المستوى المتقدم.' };
  return { key: 'low', name: 'يحتاج إلى دعم', text: 'ابدأ بمراجعة المفاهيم الأساسية في هذه المادة، ثم أعد الاختبار التكيفي بعد أسبوع لترى تقدمك.' };
}

function pathChart() {
  const box = el('div', 'quiz__path');
  box.setAttribute('aria-label', 'مسار الصعوبة خلال الاختبار');
  run.path.forEach((p, i) => {
    const c = el('span', 'quiz__step ' + (p.ok ? 'ok' : 'err'));
    c.style.height = (p.level * 28) + 'px';
    c.title = fmt(`سؤال ${i + 1}: ${['', 'معرفة', 'تطبيق', 'استدلال'][p.level]} — ${p.ok ? 'صحيح' : 'خطأ'}`);
    c.textContent = p.ok ? '✔' : '✘';
    box.append(c);
  });
  return box;
}

function renderResult() {
  stopTimer();
  if (run.done) return;
  run.done = true;
  const S = BANK[subject];
  const total = run.answers.length;
  card.replaceChildren();
  if (!total) {
    const top = el('div', 'quiz__result');
    top.append(el('h3', null, run.mode === 'challenge' ? 'انتهى الوقت قبل أن تجيب عن أي سؤال.' : 'لم تُجب عن أي سؤال.'));
    const again = el('button', 'btn btn--primary', 'حاول مرة أخرى');
    again.type = 'button';
    again.addEventListener('click', renderSetup);
    card.append(top, again);
    return;
  }
  const score = run.answers.filter(a => a.ok).length;
  const pct = Math.round((score / total) * 100);
  const msg = pct >= 80 ? 'ممتاز! مستواك متقدم 🌟'
    : pct >= 60 ? 'جيد جداً! واصل التدريب لتصل إلى التميز 💪'
    : 'بداية جيدة! راجع المعايير التي تحتاج إلى تحسين ثم أعد المحاولة 📚';

  const top = el('div', 'quiz__result');
  top.append(el('span', 'chip chip--soft', `${MODES[run.mode].icon} ${MODES[run.mode].name}`), el('div', 'quiz__score', fmt(`${score} / ${total}`)));
  if (run.mode === 'challenge') {
    const days = store.get('mt-chal:' + who(), []);
    if (!days.includes(dayKey(Date.now()))) store.set('mt-chal:' + who(), [...days.slice(-60), dayKey(Date.now())]);
    const s = streak();
    top.append(el('h3', null, fmt(`أجبت عن ${qCount(total)} صحيح منها ${score} في ${clock(Math.min(elapsed(), CHALLENGE_SEC))}`)),
      el('p', 'quiz__streak', `🔥 سلسلتك: ${dayCount(s.n)} متتالية. عُد غداً لتحدٍّ جديد!`));
  } else if (run.mode === 'adaptive') {
    const L = adaptiveLevel();
    top.append(el('h3', null, 'مستواك التقديري: '), el('p', 'quiz__level quiz__level--' + L.key, L.name), el('p', null, L.text), pathChart(),
      el('p', 'quiz__desc', 'ارتفاع العمود = صعوبة السؤال (معرفة، تطبيق، استدلال).'));
  } else if (run.mode === 'mistakes') {
    const left = mistakes(subject, 'all').length;
    top.append(el('h3', null, fmt(`صحّحت ${score} من أخطائك 👏`)), el('p', null, left ? `بقي في دفترك ${qCount(left)} في ${S.name}.` : 'دفترك في هذه المادة فارغ الآن 🎉'));
  } else {
    top.append(el('h3', null, msg));
  }
  top.append(el('p', null, fmt(`نسبة الإجابات الصحيحة في ${S.name}: ${pct}% — الزمن: `) + clock(elapsed())));
  card.append(top);

  // Save the result for signed-in students (handled by js/site-auth.js).
  const save = el('p', 'quiz__save');
  const ids = (ok) => [...new Set(run.answers.filter(a => a.ok === ok).map(a => QID.get(a.item)))].slice(0, 100);
  const payload = {
    subject, gradeFilter: String(setup.grade), domainFilter: setup.domain,
    score, total, pct, durationSec: elapsed(),
    byDomain: tally(a => a.item.d), byLevel: tally(a => a.item.l),
    mode: run.mode, wrong: ids(false), right: ids(true)
  };
  if (window.NAFES_saveResult) {
    save.textContent = 'جارٍ حفظ النتيجة في لوحتك…';
    window.NAFES_saveResult(payload)
      .then(() => { save.textContent = '✔ حُفظت النتيجة في لوحة التحكم.'; save.classList.add('ok'); })
      .catch(() => { save.textContent = 'تعذّر حفظ النتيجة. تحقق من اتصالك.'; save.classList.add('err'); });
  } else {
    save.append('لحفظ نتائجك ومتابعة تقدمك ', Object.assign(el('a', null, 'سجّل الدخول كطالب'), { href: 'login.html' }), '.');
  }
  top.append(save);

  card.append(
    breakdown('الأداء حسب المعيار', q => q.d, k => S.domains[k].name),
    breakdown('الأداء حسب المستوى المعرفي', q => q.l, k => LEVELS[k])
  );

  const wrong = run.answers.filter(a => !a.ok);
  if (wrong.length) {
    const det = el('details', 'quiz__review');
    det.append(el('summary', null, fmt(`مراجعة الأخطاء (${wrong.length})`) + ' — حُفظت في دفتر أخطائك'));
    const ol = el('ol');
    wrong.forEach(a => {
      const li = el('li');
      li.append(
        el('p', 'quiz__review-q', fmt(a.item.q)),
        el('p', 'err', 'إجابتك: ' + fmt(a.chosen)),
        el('p', 'ok', 'الصحيحة: ' + fmt(a.item.o[0]))
      );
      if (a.item.e) li.append(el('p', 'quiz__review-e', fmt(a.item.e)));
      ol.append(li);
    });
    det.append(ol);
    card.append(det);
  }

  const actions = el('div', 'hero__cta quiz__actions');
  const again = el('button', 'btn btn--primary', {
    mock: 'اختبار جديد بنفس الإعدادات', challenge: 'تحدٍّ جديد', adaptive: 'أعد الاختبار التكيفي', mistakes: 'تابع دفتر أخطائي'
  }[run.mode]);
  again.type = 'button';
  again.addEventListener('click', () => { mode = run.mode; run.mode === 'mistakes' ? renderSetup() : startRun(); });
  const change = el('button', 'btn btn--ghost', 'تغيير الإعدادات');
  change.type = 'button';
  change.addEventListener('click', renderSetup);
  actions.append(again, change);
  if (run.mode !== 'mistakes' && wrong.length) {
    const fix = el('button', 'btn btn--ghost', '📒 أعد حل أخطائي الآن');
    fix.type = 'button';
    fix.addEventListener('click', () => { mode = 'mistakes'; setup.grade = 'all'; renderSetup(); });
    actions.append(fix);
  }
  card.append(actions);
}

renderSetup();
if (new URLSearchParams(location.search).get('mode')) setTimeout(() => document.getElementById('practice').scrollIntoView({ block: 'start' }), 50);
// Refresh counts when the signed-in student's saved progress arrives.
window.addEventListener('nafes-progress', () => { if (!run) renderSetup(); });

// Question counts shown on the page
(() => {
  const all = Object.values(BANK).flatMap(S => S.items);
  const set = (k, v) => document.querySelectorAll(`[data-stat="${k}"]`).forEach(e => { e.textContent = v; });
  set('total', fmt(all.length));
  set('totalq', qCount(all.length));
  set('figs', qCount(all.filter(q => q.f).length));
})();

// ---------- Standards map ----------
const map = document.getElementById('stdMap');
Object.values(BANK).forEach(S => {
  const box = el('article', 'std reveal is-visible');
  const h = el('header', 'std__head');
  h.append(el('h3', null, `${S.icon} ${S.name}`), el('span', 'chip', qCount(S.items.length)));
  box.append(h);
  const grades = [...new Set(S.items.map(q => q.g))].sort((x, y) => x - y);
  box.append(el('p', 'std__grades', 'الصفوف: ' + grades.map(g => GRADES[g]).join('، ')));
  const ul = el('ul', 'std__list');
  Object.entries(S.domains).forEach(([k, d]) => {
    const n = S.items.filter(q => q.d === k).length;
    const li = el('li');
    const t = el('div', 'std__row');
    t.append(el('b', null, d.name), el('span', 'std__n', fmt(String(n))));
    li.append(t, el('p', null, d.desc));
    ul.append(li);
  });
  box.append(ul);
  const figs = S.items.filter(q => q.f).length;
  if (figs) box.append(el('p', 'std__levels', 'منها ' + qCount(figs) + ' على أشكال ورسوم بيانية'));
  const lv = Object.entries(LEVELS).map(([k, name]) => `${name} ${S.items.filter(q => q.l === k).length}`).join(' · ');
  box.append(el('p', 'std__levels', fmt('المستويات المعرفية: ' + lv)));
  map.append(box);
});

document.getElementById('year').textContent = new Date().getFullYear();
