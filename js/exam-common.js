// أدوات مشتركة للاختبارات: معرّفات الأسئلة، عرضها، التصحيح، ورقة الإجابة، وقراءتها آلياً من صورة.
// لا تعتمد على Firebase حتى يمكن استخدامها واختبارها مستقلة.
import { h, fmt, qN, GRADES, SUBJECTS } from './ui.js?v=202612061746';

export const LETTERS = ['أ', 'ب', 'ج', 'د'];
export const MAX_QUESTIONS = 40;

// ---------- بنك الأسئلة ----------
// معرّف السؤال = المادة + ترتيبه في البنك. لذلك تُضاف الأسئلة الجديدة في آخر الملفات ولا يُعاد ترتيبها.
let qmap = null;
export function questionMap() {
  if (qmap) return qmap;
  qmap = {};
  for (const [subject, S] of Object.entries(window.NAFES_BANK || {})) {
    S.items.forEach((item, i) => { qmap[`${subject}-${i}`] = { id: `${subject}-${i}`, subject, item }; });
  }
  return qmap;
}

const shuffle = arr => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// يختار أسئلة عشوائية ويجعل أسئلة النص أو الشكل الواحد متتالية، ويخلط ترتيب الخيارات مرة واحدة لكل اختبار.
export function pickQuestions({ subject, grade, domain = 'all', count }) {
  const pool = Object.values(questionMap()).filter(q => q.subject === subject && q.item.g === Number(grade) && (domain === 'all' || q.item.d === domain));
  let list;
  const passages = new Map();
  pool.forEach(q => { if (q.item.p) { if (!passages.has(q.item.p)) passages.set(q.item.p, []); passages.get(q.item.p).push(q); } });
  if (passages.size) {
    // القراءة على نمط نافس: نصوص قليلة وعلى كل نص عدة أسئلة (حتى ٥)، مع بعض أسئلة المفردات المستقلة
    const singles = shuffle(pool.filter(q => !q.item.p));
    let wantSingles = Math.min(singles.length, Math.round(count * 0.3));
    list = [];
    for (const qs of shuffle([...passages.values()])) {
      if (list.length >= count - wantSingles) break;
      list.push(...shuffle(qs).slice(0, Math.min(5, count - wantSingles - list.length)));
    }
    list.push(...singles.slice(0, count - list.length));
  } else {
    list = shuffle(pool).slice(0, count);
  }
  const group = q => q.item.p || q.item.f || q.id;
  const first = new Map();
  list.forEach((q, i) => { if (!first.has(group(q))) first.set(group(q), i); });
  list.sort((a, b) => first.get(group(a)) - first.get(group(b)));
  return list.map(q => ({ q: q.id, o: shuffle([0, 1, 2, 3]) }));
}
export const availableCount = ({ subject, grade, domain = 'all' }) =>
  Object.values(questionMap()).filter(q => q.subject === subject && q.item.g === Number(grade) && (domain === 'all' || q.item.d === domain)).length;

// موضع الإجابة الصحيحة في ترتيب العرض (الخيار رقم 0 في البنك هو الصحيح دائماً)
export const correctPos = it => it.o.indexOf(0);

// ---------- التصحيح ----------
export function gradeAnswers(test, answers) {
  const Q = questionMap();
  let score = 0, total = 0;
  const byDomain = {}, byLevel = {};
  const add = (obj, k, ok) => { obj[k] = obj[k] || { ok: 0, n: 0 }; obj[k].n++; if (ok) obj[k].ok++; };
  test.items.forEach((it, i) => {
    const q = Q[it.q];
    if (!q) return;
    total++;
    const ok = answers[i] === correctPos(it);
    if (ok) score++;
    add(byDomain, q.item.d, ok);
    add(byLevel, q.item.l, ok);
  });
  return { score, total, pct: total ? Math.round((score / total) * 100) : 0, byDomain, byLevel };
}

// ---------- عرض الأسئلة (للحل الإلكتروني والطباعة) ----------
function figureEl(fid) {
  const wrap = h('figure', { class: 'quiz__fig xq__fig' });
  const holder = h('div');
  holder.innerHTML = window.NAFES_FIGS && window.NAFES_FIGS[fid] ? window.NAFES_FIGS[fid]() : '';
  wrap.append(holder);
  return wrap;
}

// يبني قائمة الأسئلة. mode: 'take' (أزرار اختيار) أو 'print' أو 'review' (يوضح الإجابة الصحيحة واختيار الطالب)
export function renderQuestions(test, { mode = 'print', answers = [] } = {}) {
  const Q = questionMap();
  const out = [];
  let lastShared = null;
  // في الطباعة يوضع النص أو الشكل وأسئلته في مجموعة واحدة حتى لا تنفصل بين الأعمدة
  let group = null;
  const put = n => (group ? group.append(n) : out.push(n));
  test.items.forEach((it, i) => {
    const q = Q[it.q];
    if (!q) return;
    const S = window.NAFES_BANK[q.subject], item = q.item;
    const shared = item.p || item.f || null;
    if (mode === 'print' && shared !== lastShared) group = null;
    if (shared && shared !== lastShared) {
      if (mode === 'print') { group = h('div', { class: 'xq-group' + (item.p ? ' xq-group--passage' : ' xq-group--fig') }); out.push(group); }
      if (item.p) {
        const P = S.passages[item.p];
        put(h('blockquote', { class: 'quiz__passage xq__passage' }, h('b', null, `اقرأ النص ثم أجب عن الأسئلة التي تليه — «${P.title}»`), h('p', null, fmt(P.text))));
      } else {
        put(h('div', { class: 'xq__figwrap' }, h('b', { class: 'xq__figcap' }, 'تأمّل الشكل ثم أجب عن الأسئلة التي تليه'), figureEl(item.f)));
      }
    }
    lastShared = shared;
    const right = correctPos(it), chosen = answers[i];
    const opts = h('div', { class: 'xq__opts' }, it.o.map((orig, pos) => {
      const cls = ['xq__opt'];
      if (mode === 'review') { if (pos === right) cls.push('is-right'); else if (pos === chosen) cls.push('is-wrong'); }
      const letter = h('span', { class: 'xq__letter' }, LETTERS[pos]);
      const text = h('span', null, fmt(item.o[orig]));
      if (mode === 'take') {
        return h('label', { class: cls.join(' ') }, h('input', { type: 'radio', name: `q${i}`, value: String(pos) }), letter, text);
      }
      return h('div', { class: cls.join(' ') }, letter, text);
    }));
    const head = h('div', { class: 'xq__q' }, h('span', { class: 'xq__num' }, fmt(i + 1)), h('span', null, fmt(item.q)));
    const block = h('div', { class: 'xq', id: `xq-${i}` }, head, opts);
    if (mode === 'review' && item.e) block.append(h('p', { class: 'xq__exp' }, fmt(item.e)));
    put(block);
  });
  return out;
}

export function answerKeyTable(test) {
  const Q = questionMap();
  const rows = test.items.map((it, i) => {
    const q = Q[it.q];
    const S = q && window.NAFES_BANK[q.subject];
    return h('tr', null, h('td', null, fmt(i + 1)), h('td', { class: 'key-letter' }, LETTERS[correctPos(it)]),
      h('td', null, q ? S.domains[q.item.d].name : '—'));
  });
  return h('table', { class: 'tbl key-tbl' }, h('thead', null, h('tr', null, h('th', null, 'السؤال'), h('th', null, 'الإجابة'), h('th', null, 'المعيار'))), h('tbody', null, rows));
}

// ---------- ورقة الإجابة (مقاسات بالمليمتر على ورقة A4) ----------
export const SHEET = {
  w: 210, h: 297, marker: 10,
  markers: [[17, 17], [193, 17], [17, 280], [193, 280]], // مراكز علامات الزوايا: أعلى يسار، أعلى يمين، أسفل يسار، أسفل يمين
  r: 3, y0: 106, dy: 8.4, perCol: 20,
  cols: [{ num: 186, ref: 178.5, x: [170, 158, 146, 134] }, { num: 94, ref: 86.5, x: [78, 66, 54, 42] }]
};
export function bubbleCenter(q, pos) {
  const c = SHEET.cols[Math.floor(q / SHEET.perCol)], row = q % SHEET.perCol;
  return [c.x[pos], SHEET.y0 + row * SHEET.dy];
}
const refPoint = q => { const c = SHEET.cols[Math.floor(q / SHEET.perCol)]; return [c.ref, SHEET.y0 + (q % SHEET.perCol) * SHEET.dy]; };

// ---------- رمز QR لكل طالب ----------
// يحمل معرّف الاختبار ومعرّف الطالب، فتتعرف صفحة التصحيح على صاحب الورقة تلقائياً.
export const QR_BOX = { x: 21, y: 26, size: 30 }; // بالمليمتر، أعلى يسار الورقة بعيداً عن علامة الزاوية
// محتوى قصير (أول ٨ أحرف من معرّف الاختبار + معرّف الطالب) ليبقى الرمز بمربعات كبيرة سهلة القراءة
export const qrPayload = (testId, uid) => `M|${String(testId).slice(0, 8)}|${uid}`;
export const sameTest = (qr, testId) => qr && qr.testId === String(testId).slice(0, 8);
export function parseQR(text) {
  const m = /^M\|([^|]+)\|([^|]+)$/.exec(String(text || '').trim());
  return m ? { testId: m[1], uid: m[2] } : null;
}
function qrSvg(text) {
  const q = window.qrcode(0, 'M');
  q.addData(text); q.make();
  const n = q.getModuleCount(), pad = 3, N = n + pad * 2;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + pad} ${r + pad}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges" width="100%" height="100%"><rect width="${N}" height="${N}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
// يقرأ رمز QR من صورة الورقة. يقوّم منطقة الرمز أولاً بالتحويل المحسوب من علامات الزوايا، ثم يجرب الصورة كاملة.
export function readQR(canvas, scan) {
  if (!window.jsQR) return null;
  const W = canvas.width, H = canvas.height;
  const src = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  if (scan && scan.ok) {
    for (const scale of [9, 6, 12]) {
      const m = 4, x0 = QR_BOX.x - m, y0 = QR_BOX.y - m, side = QR_BOX.size + m * 2, P = Math.round(side * scale);
      const out = new Uint8ClampedArray(P * P * 4);
      for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
        const [u, v] = scan.map(x0 + i / scale, y0 + j / scale);
        const x = Math.round(u), y = Math.round(v), o = (j * P + i) * 4;
        if (x < 0 || y < 0 || x >= W || y >= H) { out[o] = out[o + 1] = out[o + 2] = 255; } else { const k = (y * W + x) * 4; out[o] = src[k]; out[o + 1] = src[k + 1]; out[o + 2] = src[k + 2]; }
        out[o + 3] = 255;
      }
      const r = window.jsQR(out, P, P, { inversionAttempts: 'dontInvert' });
      const p = r && parseQR(r.data);
      if (p) return p;
    }
  }
  const r = window.jsQR(src, W, H, { inversionAttempts: 'dontInvert' });
  return r ? parseQR(r.data) : null;
}

const mm = (el, x, y, w, hh) => { el.style.left = x + 'mm'; el.style.top = y + 'mm'; if (w != null) el.style.width = w + 'mm'; if (hh != null) el.style.height = hh + 'mm'; return el; };

export function answerSheet(test, { student = null, index = null, schoolName = '' } = {}) {
  const n = test.items.length;
  const sheet = h('div', { class: 'omr-sheet' });
  for (const [x, y] of SHEET.markers) sheet.append(mm(h('div', { class: 'omr-marker' }), x - SHEET.marker / 2, y - SHEET.marker / 2, SHEET.marker, SHEET.marker));
  const head = mm(h('div', { class: 'omr-head' },
    h('div', { class: 'omr-brand' }, 'معيار التفوق · ورقة الإجابة'),
    h('div', { class: 'omr-title' }, test.title),
    h('div', { class: 'omr-meta' }, `${SUBJECTS[test.subject] || ''} · الصف ${GRADES[test.grade] || ''} · ${qN(n)}${schoolName ? ' · ' + schoolName : ''}`),
    h('div', { class: 'omr-name' }, h('span', null, 'اسم الطالب: '), h('b', null, student ? student.name : ''), index != null ? h('span', { class: 'omr-idx' }, `ورقة رقم ${fmt(index)}`) : null),
    h('div', { class: 'omr-help' },
      h('span', null, 'ظلّل دائرة واحدة فقط لكل سؤال تظليلاً كاملاً بقلم رصاص أو أزرق داكن، ولا تكتب خارج الدوائر.'),
      h('span', { class: 'omr-eg' }, 'صحيح: ', h('i', { class: 'omr-eg-on' }), '  خطأ: ', h('i', { class: 'omr-eg-x' }, '✕'), h('i', { class: 'omr-eg-x' }, '✓')))), 30, 26, 150, 62);
  const withQR = !!(student && test.id && window.qrcode);
  if (withQR) {
    mm(head, QR_BOX.x + QR_BOX.size + 4, 26, 180 - (QR_BOX.x + QR_BOX.size + 4), 62);
    const qr = mm(h('div', { class: 'omr-qr' }), QR_BOX.x, QR_BOX.y, QR_BOX.size, QR_BOX.size);
    qr.innerHTML = qrSvg(qrPayload(test.id, student.id));
    sheet.append(qr, mm(h('div', { class: 'omr-qr-cap' }, 'رمز الطالب — لا تكتب عليه'), QR_BOX.x - 2, QR_BOX.y + QR_BOX.size + 0.5, QR_BOX.size + 4, 4));
  }
  sheet.append(head);
  for (let c = 0; c < Math.ceil(n / SHEET.perCol); c++) {
    const col = SHEET.cols[c];
    col.x.forEach((x, pos) => sheet.append(mm(h('div', { class: 'omr-colhead' }, LETTERS[pos]), x - 3, SHEET.y0 - 10, 6, 5)));
  }
  for (let q = 0; q < n; q++) {
    const col = SHEET.cols[Math.floor(q / SHEET.perCol)], y = SHEET.y0 + (q % SHEET.perCol) * SHEET.dy;
    sheet.append(mm(h('div', { class: 'omr-num' }, fmt(q + 1)), col.num - 5, y - 2.6, 10, 5.2));
    for (let pos = 0; pos < 4; pos++) {
      const [x] = bubbleCenter(q, pos);
      sheet.append(mm(h('div', { class: 'omr-bubble' }), x - SHEET.r, y - SHEET.r, SHEET.r * 2, SHEET.r * 2));
    }
  }
  sheet.append(mm(h('div', { class: 'omr-foot' }, 'لا تطوِ الورقة ولا تكتب على المربعات السوداء في الزوايا'), 30, 287, 150, 5));
  return sheet;
}

// ---------- القراءة الآلية لورقة الإجابة من صورة ----------
export async function imageToCanvas(file, maxDim = 1600) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
  }
  const w0 = src.width, h0 = src.height, k = Math.min(1, maxDim / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}

function solveHomography(src, dst) {
  // 8 معادلات لثمانية مجاهيل: يحوّل (x,y) بالمليمتر إلى (u,v) بالبكسل
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    if (Math.abs(A[c][c]) < 1e-12) return null;
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const hh = b.map((v, i) => v / A[i][i]);
  return (x, y) => { const d = hh[6] * x + hh[7] * y + 1; return [(hh[0] * x + hh[1] * y + hh[2]) / d, (hh[3] * x + hh[4] * y + hh[5]) / d]; };
}

// يقرأ الورقة: يحدد العلامات السوداء الأربع في الزوايا، ثم يقيس تظليل كل دائرة.
// النتيجة: { ok, answers: [موضع 0..3 أو -1 فارغ أو -2 أكثر من دائرة], scores, map, reason }
export function scanSheet(canvas, n) {
  const W = canvas.width, H = canvas.height;
  const px = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const gray = new Float32Array(W * H);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) gray[i] = 0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2];

  // عتبة محلية (تتحمل اختلاف الإضاءة والظلال)
  const IW = W + 1, I = new Float64Array(IW * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) { row += gray[y * W + x]; I[(y + 1) * IW + x + 1] = I[y * IW + x + 1] + row; }
  }
  const s = Math.max(15, Math.round(Math.max(W, H) / 14)), half = s >> 1;
  const dark = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - half), y1 = Math.min(H, y + half + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - half), x1 = Math.min(W, x + half + 1);
      const mean = (I[y1 * IW + x1] - I[y0 * IW + x1] - I[y1 * IW + x0] + I[y0 * IW + x0]) / ((x1 - x0) * (y1 - y0));
      dark[y * W + x] = gray[y * W + x] < mean * 0.78 && gray[y * W + x] < 170 ? 1 : 0;
    }
  }
  // المكوّنات المتصلة
  const label = new Int32Array(W * H), comps = [], stack = new Int32Array(W * H);
  let next = 1;
  for (let i = 0; i < W * H; i++) {
    if (!dark[i] || label[i]) continue;
    let sp = 0, count = 0, sx = 0, sy = 0, minx = W, maxx = 0, miny = H, maxy = 0;
    stack[sp++] = i; label[i] = next;
    while (sp) {
      const p = stack[--sp], x = p % W, y = (p - x) / W;
      count++; sx += x; sy += y;
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
      if (x > 0 && dark[p - 1] && !label[p - 1]) { label[p - 1] = next; stack[sp++] = p - 1; }
      if (x < W - 1 && dark[p + 1] && !label[p + 1]) { label[p + 1] = next; stack[sp++] = p + 1; }
      if (y > 0 && dark[p - W] && !label[p - W]) { label[p - W] = next; stack[sp++] = p - W; }
      if (y < H - 1 && dark[p + W] && !label[p + W]) { label[p + W] = next; stack[sp++] = p + W; }
    }
    const bw = maxx - minx + 1, bh = maxy - miny + 1, side = Math.sqrt(count);
    if (bw / bh > 0.55 && bw / bh < 1.8 && count / (bw * bh) > 0.72 && side > Math.max(W, H) * 0.012 && side < Math.max(W, H) * 0.12) {
      comps.push({ cx: sx / count, cy: sy / count, area: count });
    }
    next++;
  }
  comps.sort((a, b) => b.area - a.area);
  const cand = comps.slice(0, 16);
  if (cand.length < 4) return { ok: false, reason: 'markers' };
  // أفضل رباعي: علامات متقاربة الحجم تشكّل أكبر مساحة
  const order = pts => {
    const tl = pts.reduce((a, b) => (b.cx + b.cy < a.cx + a.cy ? b : a));
    const br = pts.reduce((a, b) => (b.cx + b.cy > a.cx + a.cy ? b : a));
    const tr = pts.reduce((a, b) => (b.cx - b.cy > a.cx - a.cy ? b : a));
    const bl = pts.reduce((a, b) => (b.cx - b.cy < a.cx - a.cy ? b : a));
    return new Set([tl, tr, bl, br]).size === 4 ? [tl, tr, bl, br] : null;
  };
  const quadArea = ([tl, tr, bl, br]) => Math.abs((tl.cx * tr.cy - tr.cx * tl.cy) + (tr.cx * br.cy - br.cx * tr.cy) + (br.cx * bl.cy - bl.cx * br.cy) + (bl.cx * tl.cy - tl.cx * bl.cy)) / 2;
  let best = null, bestScore = 0;
  for (let a = 0; a < cand.length; a++) for (let b = a + 1; b < cand.length; b++) for (let c = b + 1; c < cand.length; c++) for (let d = c + 1; d < cand.length; d++) {
    const pts = [cand[a], cand[b], cand[c], cand[d]];
    const areas = pts.map(p => p.area);
    if (Math.max(...areas) / Math.min(...areas) > 2.6) continue;
    const o = order(pts);
    if (!o) continue;
    const ar = quadArea(o);
    if (ar < W * H * 0.15) continue;
    // نسبة أبعاد الورقة تقريباً (العرض إلى الارتفاع ≈ 176/263)
    const wTop = Math.hypot(o[1].cx - o[0].cx, o[1].cy - o[0].cy), hLeft = Math.hypot(o[2].cx - o[0].cx, o[2].cy - o[0].cy);
    const ratio = wTop / hLeft;
    if (ratio < 0.4 || ratio > 1.05) continue;
    const sc = ar * Math.min(...areas);
    if (sc > bestScore) { bestScore = sc; best = o; }
  }
  if (!best) return { ok: false, reason: 'markers' };
  const map = solveHomography(SHEET.markers, best.map(p => [p.cx, p.cy]));
  if (!map) return { ok: false, reason: 'markers' };

  const sampleMean = (cx, cy, rad) => {
    let sum = 0, cnt = 0;
    for (let dy = -rad; dy <= rad; dy += 0.35) for (let dx = -rad; dx <= rad; dx += 0.35) {
      if (dx * dx + dy * dy > rad * rad) continue;
      const [u, v] = map(cx + dx, cy + dy);
      const x = Math.round(u), y = Math.round(v);
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      sum += gray[y * W + x]; cnt++;
    }
    return cnt ? sum / cnt : 255;
  };
  const answers = [], scores = [], unclear = [];
  for (let q = 0; q < n; q++) {
    const [rx, ry] = refPoint(q);
    const ref = Math.max(60, sampleMean(rx, ry, 1.4));
    const sc = [0, 1, 2, 3].map(pos => { const [x, y] = bubbleCenter(q, pos); return Math.max(0, (ref - sampleMean(x, y, SHEET.r * 0.62)) / ref); });
    scores.push(sc);
    const sorted = sc.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
    const [top, second] = sorted;
    if (top[0] < 0.28) answers.push(-1);
    else if (second[0] >= 0.28 && top[0] - second[0] < 0.22) answers.push(-2);
    else answers.push(top[1]);
    // إجابات تحتاج تحققاً من المعلم قبل الاعتماد
    const a = answers[q];
    if (a === -1) unclear.push({ q, reason: top[0] >= 0.14 ? 'تظليل خفيف جداً أو ممسوح' : 'بلا إجابة' });
    else if (a === -2) unclear.push({ q, reason: 'أكثر من إجابة مظللة' });
    else if (top[0] < 0.42) unclear.push({ q, reason: 'تظليل خفيف' });
    else if (second[0] >= 0.12) unclear.push({ q, reason: 'آثار تظليل على خيار آخر (ربما مسح)' });
  }
  return { ok: true, answers, scores, map, unclear };
}

// يرسم نتيجة القراءة فوق الصورة للمراجعة
export function drawScanOverlay(canvas, scan, test) {
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = Math.max(2, canvas.width / 400);
  for (const [x, y] of SHEET.markers) {
    const [u, v] = scan.map(x, y);
    ctx.strokeStyle = '#2563eb'; ctx.strokeRect(u - 12, v - 12, 24, 24);
  }
  scan.answers.forEach((a, q) => {
    const right = correctPos(test.items[q]);
    for (let pos = 0; pos < 4; pos++) {
      const [x, y] = bubbleCenter(q, pos);
      const [u, v] = scan.map(x, y), [u2] = scan.map(x + SHEET.r + 0.8, y);
      const rad = Math.abs(u2 - u);
      if (pos === a) { ctx.strokeStyle = pos === right ? '#16a34a' : '#dc2626'; ctx.beginPath(); ctx.arc(u, v, rad, 0, Math.PI * 2); ctx.stroke(); }
      else if (pos === right && a !== right) { ctx.strokeStyle = 'rgba(22,163,74,.55)'; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.arc(u, v, rad, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
    }
    if (scan.unclear && scan.unclear.some(u => u.q === q)) {
      const [x1, y1] = bubbleCenter(q, 0), [x4] = bubbleCenter(q, 3);
      const [a1, b1] = scan.map(x1 + SHEET.r + 2, y1 - SHEET.r - 1.5), [a2, b2] = scan.map(x4 - SHEET.r - 2, y1 + SHEET.r + 1.5);
      ctx.save(); ctx.strokeStyle = '#f59e0b'; ctx.setLineDash([6, 4]); ctx.strokeRect(Math.min(a1, a2), Math.min(b1, b2), Math.abs(a2 - a1), Math.abs(b2 - b1)); ctx.restore();
    }
    if (a < 0) {
      const [x, y] = bubbleCenter(q, 0), [u, v] = scan.map(x + 6, y);
      ctx.fillStyle = '#d97706'; ctx.font = `bold ${Math.round(canvas.width / 45)}px sans-serif`; ctx.fillText(a === -1 ? '?' : '!!', u, v + 5);
    }
  });
}
