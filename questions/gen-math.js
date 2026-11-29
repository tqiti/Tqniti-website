// أسئلة رياضيات مولّدة بقوالب: الإجابة الصحيحة تُحسب آلياً، والمشتتات من الأخطاء الشائعة.
// المولّد ثابت البذرة: يُنتج الأسئلة نفسها بالترتيب نفسه في كل تحميل، فتبقى معرّفات الأسئلة ثابتة.
// تنبيه: لا تعدّل القوالب الموجودة بعد النشر (يغيّر ذلك الأسئلة المحفوظة في الاختبارات)؛ أضف قوالب جديدة في ملف آخر.
(function () {
  const BANK = window.NAFES_BANK, FIGS = window.NAFES_FIGS, G = window.NAFES_SVG;
  if (!BANK || !FIGS || !G) return;
  const { AR, svg, T, L, C, R, P, poly, arrowDefs, A, arc, at, r1 } = G;

  // ---------- أدوات ----------
  function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const rand = mulberry(20261129);
  const ri = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const pick = arr => arr[Math.floor(rand() * arr.length)];
  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
  const lcm = (a, b) => a / gcd(a, b) * b;
  const dec = x => String(+(+x).toFixed(4));
  const fr = (n, d) => { const g = gcd(n, d); n /= g; d /= g; if (d < 0) { n = -n; d = -d; } return d === 1 ? String(n) : `${n}/${d}`; };
  const pad = m => String(m).padStart(2, '0');
  const SUP = s => String(s).replace(/[0-9-]/g, c => '⁰¹²³⁴⁵⁶⁷⁸⁹'['0123456789'.indexOf(c)] || '⁻');
  const sgn = (v, x = 'س') => (v >= 0 ? `${x} + ${v}` : `${x} − ${-v}`);
  // الخيارات: الصحيح أولاً ثم ثلاثة مشتتات مختلفة
  function opts(ans, cands) {
    const out = [String(ans)], seen = new Set(out);
    for (const c of cands) {
      const v = String(c);
      if (c == null || v.includes('NaN') || v.includes('Infinity') || seen.has(v)) continue;
      seen.add(v); out.push(v);
      if (out.length === 4) return out;
    }
    throw new Error('not enough options for ' + ans);
  }
  const near = (ans, list) => list.concat([ans + 1, ans - 1, ans + 2, ans + 10, ans - 10, ans * 2]);
  const riyal = n => (n % 100 >= 3 && n % 100 <= 10 ? `${n} ريالات` : n % 100 >= 11 ? `${n} ريالاً` : `${n} ريال`);
  const MALE = ['سعد', 'خالد', 'فهد', 'علي', 'ماجد', 'يوسف', 'عمر', 'سلمان', 'تركي', 'بدر'];
  const NAMES = ['سعد', 'نورة', 'خالد', 'ريم', 'فهد', 'سارة', 'علي', 'هند', 'ماجد', 'لمى', 'يوسف', 'جود'];
  const ITEMS = [['قلم', 'أقلام', 'قلماً'], ['كتاب', 'كتب', 'كتاباً'], ['كراسة', 'كراسات', 'كراسة'], ['تفاحة', 'تفاحات', 'تفاحة'], ['بطاقة', 'بطاقات', 'بطاقة'], ['كرة', 'كرات', 'كرة'], ['وردة', 'ورود', 'وردة'], ['حبة تمر', 'حبات تمر', 'حبة تمر']];
  let figN = 0;
  const fig = (grade, draw) => { const k = `gm${grade}_${++figN}`; FIGS[k] = draw; return k; };

  // ---------- رسوم بقيم متغيرة ----------
  function barChart(title, unit, cats, step) {
    const max = Math.ceil(Math.max(...cats.map(c => c[1])) / step) * step + step;
    const x0 = 40, x1 = 470, yb = 310, k = 240 / max, slot = (x1 - x0) / cats.length;
    let b = T(260, 26, title, { w: 700, s: 17 }) + T(492, 52, unit, { s: 13, c: 'muted' });
    const every = max / step > 10 ? 2 : 1;
    for (let v = 0, i = 0; v <= max; v += step, i++) b += L(x0, yb - v * k, x1, yb - v * k, v ? 'grid' : 'ln') + (i % every === 0 ? T(482, yb - v * k + 5, AR(v), { a: 'start', s: 13 }) : '');
    b += L(x1, yb - max * k, x1, yb);
    cats.forEach(([name, v], i) => { const cx = x1 - slot * (i + 0.5); b += R(cx - 22, yb - v * k, 44, v * k, 'fill-a', ' rx="3"') + T(cx, yb + 22, name, { s: 14 }); });
    return svg(540, 350, 'تمثيل بالأعمدة', b);
  }
  function pictograph(title, rows, key) {
    const cid = 'pg' + (++figN);
    const icon = (x, y, half) => `<g${half ? ` clip-path="url(#${cid}-${Math.round(x)}-${Math.round(y)})"` : ''}>${C(x, y, 18, 'fill-c')}${C(x - 6, y - 4, 2.4, 'fill-ink')}${C(x + 6, y - 4, 2.4, 'fill-ink')}${P(`M${x - 7},${y + 5} Q${x},${y + 12} ${x + 7},${y + 5}`, 'ln-ink')}</g>` +
      (half ? `<defs><clipPath id="${cid}-${Math.round(x)}-${Math.round(y)}"><rect x="${x}" y="${y - 22}" width="24" height="44"/></clipPath></defs>` : '');
    let b = T(280, 26, title, { w: 700, s: 17 });
    rows.forEach(([name, n], i) => {
      const y = 72 + i * 56;
      b += L(30, y + 28, 530, y + 28, 'grid') + T(492, y + 6, name, { s: 15, w: 700 }) + L(450, y - 26, 450, y + 28, 'grid');
      for (let j = 0; j < Math.ceil(n); j++) b += icon(418 - j * 46, y, n - j === 0.5);
    });
    const ky = 72 + rows.length * 56 + 20;
    b += L(30, 44, 530, 44, 'grid') + icon(418, ky, false) + T(388, ky + 6, key === 2 ? '= طالبان' : `= ${AR(key)} طلاب`, { a: 'end', s: 15, w: 700 }) + T(200, ky + 6, 'المفتاح:', { s: 14, c: 'muted' });
    return svg(560, ky + 34, 'تمثيل بالصور', b);
  }
  function clockFig(hh, mm) {
    const c = 130, r = 112;
    let b = C(c, c, r, 'fill-card ln-thick');
    for (let m = 0; m < 60; m++) { const a = 90 - m * 6, big = m % 5 === 0; const [x1, y1] = at([c, c], r - (big ? 12 : 6), a), [x2, y2] = at([c, c], r - 2, a); b += L(x1, y1, x2, y2, big ? 'ln-thick' : 'ln'); }
    for (let hr = 1; hr <= 12; hr++) { const [x, y] = at([c, c], r - 30, 90 - hr * 30); b += T(x, y + 7, AR(hr), { s: 19, w: 700 }); }
    const [hx, hy] = at([c, c], 56, 90 - ((hh % 12) + mm / 60) * 30), [mx, my] = at([c, c], 88, 90 - mm * 6);
    return svg(260, 260, 'ساعة ذات عقارب', b + L(c, c, hx, hy, 'hand-h') + L(c, c, mx, my, 'hand-m') + C(c, c, 6, 'fill-ink'));
  }
  function rectFig(w, h, unit) {
    const s = Math.min(300 / w, 170 / h), W = w * s, H = h * s, x = 210 - W / 2, y = 30;
    let b = R(x, y, W, H, 'fill-soft ln-thick');
    b += T(x + W / 2, y + H + 28, `${AR(w)} ${unit}`, { s: 17, w: 700 }) + T(x - 12, y + H / 2 + 6, `${AR(h)} ${unit}`, { a: 'end', s: 17, w: 700 });
    for (const [px, py, dx, dy] of [[x, y + H, 1, -1], [x + W, y + H, -1, -1], [x, y, 1, 1], [x + W, y, -1, 1]]) b += P(`M${r1(px + dx * 12)},${r1(py)} L${r1(px + dx * 12)},${r1(py + dy * 12)} L${r1(px)},${r1(py + dy * 12)}`, 'ln');
    return svg(420, H + 80, `مستطيل بعداه ${w} و${h}`, b);
  }
  function gridFig(w, h) {
    const s = Math.min(36, 320 / w), x0 = 210 - (w * s) / 2;
    let b = '';
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) b += R(x0 + i * s, 20 + j * s, s, s, 'fill-soft ln');
    return svg(420, h * s + 40, 'شكل مكوّن من مربعات متطابقة', b + R(x0, 20, w * s, h * s, 'ln-thick'));
  }
  function triFig(a, b2) {
    const Ap = [60, 290], Bp = [360, 290], cAng = 180 - a - b2;
    const AC = 300 * Math.sin(b2 * Math.PI / 180) / Math.sin(cAng * Math.PI / 180);
    const Cp = at(Ap, AC, a);
    const top = Math.min(Cp[1], 60), shift = top < 40 ? 40 - top : 0;
    const sh = p => [p[0], p[1] + shift];
    const A2 = sh(Ap), B2 = sh(Bp), C2 = sh(Cp);
    let b = poly([A2, B2, C2], 'fill-soft ln-thick') + arc(A2, 34, 0, a, 'ln-a') + arc(B2, 34, 180 - b2, 180, 'ln-a') + arc(C2, 28, 180 + a, 360 - b2, 'ln-d');
    const la = at(A2, 58, a / 2), lb = at(B2, 58, 180 - b2 / 2), lc = at(C2, 50, 270 + (a - b2) / 2);
    b += T(la[0], la[1] + 6, AR(a) + '°', { s: 16, w: 700 }) + T(lb[0], lb[1] + 6, AR(b2) + '°', { s: 16, w: 700 }) + T(lc[0], lc[1] + 7, 'س', { s: 19, w: 700, c: 'txt-d' });
    return svg(420, 320 + shift, 'مثلث معلوم قياس زاويتين فيه', b);
  }
  function rightTriFig(a, b2, la, lb, lc) {
    const s = Math.min(280 / b2, 200 / a), B = [90, 250], Cc = [90 + b2 * s, 250], A2 = [90, 250 - a * s];
    let b = poly([A2, B, Cc], 'fill-soft ln-thick') + P(`M${B[0]},${B[1] - 16} L${B[0] + 16},${B[1] - 16} L${B[0] + 16},${B[1]}`, 'ln');
    b += T(B[0] - 12, (A2[1] + B[1]) / 2 + 6, la, { a: 'end', s: 17, w: 700, c: la === 'س' ? 'txt-d' : '' }) + T((B[0] + Cc[0]) / 2, B[1] + 28, lb, { s: 17, w: 700, c: lb === 'س' ? 'txt-d' : '' }) +
      T((A2[0] + Cc[0]) / 2 + 18, (A2[1] + Cc[1]) / 2 - 8, lc, { s: 17, w: 700, c: lc === 'س' ? 'txt-d' : '' });
    return svg(440, 290, 'مثلث قائم الزاوية', b);
  }
  function coordFig(points, max = 8) {
    const u = 34, X0 = 50, Y0 = 40 + max * u, X = x => X0 + x * u, Y = y => Y0 - y * u, mid = 'cg' + (++figN);
    let b = arrowDefs(mid);
    for (let i = 0; i <= max; i++) b += L(X(i), Y(0), X(i), Y(max), 'grid') + L(X(0), Y(i), X(max), Y(i), 'grid');
    b += A(X(0), Y(0), X(max + 0.6), Y(0), mid) + A(X(0), Y(0), X(0), Y(max + 0.6), mid);
    for (let i = 1; i <= max; i++) b += T(X(i), Y(0) + 18, AR(i), { s: 12 }) + T(X(0) - 8, Y(i) + 4, AR(i), { a: 'end', s: 12 });
    b += T(X(0) - 8, Y(0) + 16, AR(0), { a: 'end', s: 12 }) + T(X(max + 0.6) + 2, Y(0) + 18, 'س', { s: 15, w: 700 }) + T(X(0) + 12, Y(max + 0.6) + 4, 'ص', { s: 15, w: 700 });
    points.forEach(([lab, x, y]) => { b += C(X(x), Y(y), 6, 'fill-d') + T(X(x) + 10, Y(y) - 8, lab, { a: 'start', s: 16, w: 700 }); });
    return svg(X(max) + 40, Y0 + 30, 'نقاط في المستوى الإحداثي', b);
  }
  const SPIN = { 'أحمر': 'fill-d', 'أزرق': 'fill-b', 'أصفر': 'fill-c', 'أخضر': 'fill-a' };
  function spinnerFig(sectors) {
    const c = [150, 150], r = 120, n = sectors.length, mid = 'sp' + (++figN);
    let b = '';
    sectors.forEach((col, i) => {
      const a1 = 90 - i * 360 / n, a2 = 90 - (i + 1) * 360 / n;
      const [x1, y1] = at(c, r, a1), [x2, y2] = at(c, r, a2);
      b += P(`M${c[0]},${c[1]} L${r1(x1)},${r1(y1)} A${r},${r} 0 0 1 ${r1(x2)},${r1(y2)} Z`, SPIN[col] + ' stroke-bg');
      const [lx, ly] = at(c, r * 0.66, (a1 + a2) / 2);
      b += T(lx, ly + 5, col, { s: 13, w: 700, c: 'on-fill' });
    });
    b += arrowDefs(mid) + A(c[0], c[1], c[0] + 18, c[1] - 70, mid, 'ln-thick') + C(c[0], c[1], 7, 'fill-ink');
    return svg(300, 300, 'قرص دوّار مقسّم إلى أجزاء متساوية', b + C(c[0], c[1], r, 'ln'));
  }
  function cylFig(rr, hh, unit) {
    const cx = 190, top = 70, bot = 270, rx = 95, ry = 24, mid = 'cy' + (++figN);
    let b = P(`M${cx - rx},${top} L${cx - rx},${bot} A${rx},${ry} 0 0 0 ${cx + rx},${bot} L${cx + rx},${top}`, 'fill-soft ln-thick') + P(`M${cx - rx},${bot} A${rx},${ry} 0 0 1 ${cx + rx},${bot}`, 'ln-dash');
    b += `<ellipse cx="${cx}" cy="${top}" rx="${rx}" ry="${ry}" class="fill-soft2 ln-thick"/>` + L(cx, top, cx + rx, top, 'ln-d') + C(cx, top, 3.5, 'fill-ink') + T(cx + rx / 2, top - ry - 8, `${AR(rr)} ${unit}`, { s: 16, w: 700 });
    b += arrowDefs(mid) + A(cx + rx + 30, (top + bot) / 2, cx + rx + 30, top + 2, mid) + A(cx + rx + 30, (top + bot) / 2, cx + rx + 30, bot - 2, mid) + T(cx + rx + 40, (top + bot) / 2 + 6, `${AR(hh)} ${unit}`, { a: 'start', s: 16, w: 700 });
    return svg(400, 320, 'أسطوانة', b);
  }
  function boxFig(l, w, h, unit) {
    const s = Math.min(26, 220 / (l + w * 0.6)), dx = 0.55 * s, dy = -0.45 * s, ox = 60, oy = 250;
    const F = [[ox, oy], [ox + l * s, oy], [ox + l * s, oy - h * s], [ox, oy - h * s]];
    const off = p => [p[0] + w * dx, p[1] + w * dy];
    let b = poly([F[3], F[2], off(F[2]), off(F[3])], 'fill-soft2 ln-thick') + poly([F[1], off(F[1]), off(F[2]), F[2]], 'fill-b-soft ln-thick') + poly(F, 'fill-soft ln-thick');
    b += T(ox + l * s / 2, oy + 26, `${AR(l)} ${unit}`, { s: 16, w: 700 }) + T(ox - 10, oy - h * s / 2 + 6, `${AR(h)} ${unit}`, { a: 'end', s: 16, w: 700 }) +
      T(ox + l * s + w * dx / 2 + 12, oy + w * dy / 2 + 4, `${AR(w)} ${unit}`, { a: 'start', s: 16, w: 700 });
    return svg(Math.max(360, ox + l * s + w * dx + 90), 290, 'متوازي مستطيلات', b);
  }

  // ---------- قوالب الصف الثالث ----------
  const g3 = [
    [5, () => { const a = ri(125, 689), b = ri(118, 960 - a); const ans = a + b; const noCarry = ((a % 10 + b % 10) % 10) + 10 * ((Math.floor(a / 10) % 10 + Math.floor(b / 10) % 10) % 10) + 100 * (Math.floor(a / 100) + Math.floor(b / 100));
      return { d: 'num', l: 'a', q: `ناتج ${a} + ${b} =`, o: opts(ans, [noCarry, ans + 10, ans - 10, ans + 100, ans - 1]), e: 'نجمع الآحاد ثم العشرات ثم المئات مع مراعاة الحمل.' }; }],
    [5, () => { const a = ri(402, 960), b = ri(118, a - 60); const ans = a - b; const wrong = Math.abs(a % 10 - b % 10) + 10 * Math.abs(Math.floor(a / 10) % 10 - Math.floor(b / 10) % 10) + 100 * (Math.floor(a / 100) - Math.floor(b / 100));
      return { d: 'num', l: 'a', q: `ناتج ${a} − ${b} =`, o: opts(ans, [wrong, ans + 10, ans - 10, ans + 100, ans + 1]), e: `نتحقق بالجمع: ${ans} + ${b} = ${a}.` }; }],
    [5, () => { const a = ri(2, 10), b = ri(3, 10), ans = a * b; return { d: 'num', l: 'k', q: `ناتج ${a} × ${b} =`, o: opts(ans, [a * (b + 1), a * (b - 1), a + b, ans + 2]), e: `${a} × ${b} = ${ans}.` }; }],
    [4, () => { const b = ri(2, 10), q = ri(2, 10), a = b * q; return { d: 'num', l: 'k', q: `ناتج ${a} ÷ ${b} =`, o: opts(q, [q + 1, q - 1, a - b, q + 2]), e: `لأن ${b} × ${q} = ${a}.` }; }],
    [3, () => { let n; do { n = ri(1023, 9876); } while (new Set(String(n)).size < 4 || String(n).includes('0')); const pos = ri(0, 3), d = +String(n)[3 - pos], ans = d * 10 ** pos;
      return { d: 'num', l: 'k', q: `القيمة المنزلية للرقم ${d} في العدد ${n} هي:`, o: opts(ans, [0, 1, 2, 3].filter(p => p !== pos).map(p => d * 10 ** p).concat([d])), e: `الرقم ${d} في منزلة ${['الآحاد', 'العشرات', 'المئات', 'الآلاف'][pos]}.` }; }],
    [3, () => { let n; do { n = ri(101, 989); } while (n % 10 === 0 || n % 10 === 5); const ans = Math.round(n / 10) * 10;
      return { d: 'num', l: 'a', q: `تقريب العدد ${n} إلى أقرب عشرة:`, o: opts(ans, [ans === Math.floor(n / 10) * 10 ? ans + 10 : ans - 10, Math.round(n / 100) * 100, n - (n % 10), ans + 100]), e: `ننظر إلى رقم الآحاد ${n % 10}: ${n % 10 > 5 ? 'أكبر من ٥ فنقرّب للأعلى' : 'أصغر من ٥ فنقرّب للأسفل'}.` }; }],
    [3, () => { let n; do { n = ri(1201, 9899); } while (Math.floor(n / 10) % 10 === 5 || n % 100 === 0); const ans = Math.round(n / 100) * 100;
      return { d: 'num', l: 'a', q: `تقريب العدد ${n} إلى أقرب مئة:`, o: opts(ans, [ans === Math.floor(n / 100) * 100 ? ans + 100 : ans - 100, Math.round(n / 10) * 10, Math.round(n / 1000) * 1000, ans + 1000]), e: 'ننظر إلى رقم العشرات لنقرّب إلى المئة.' }; }],
    [3, () => { let ds; do { ds = [ri(1, 9), ri(1, 9), ri(1, 9)]; } while (new Set(ds).size < 3); const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(p => +p.map(i => ds[i]).join(''));
      const four = perms.sort(() => rand() - 0.5).slice(0, 4); const big = rand() < 0.5; const ans = big ? Math.max(...four) : Math.min(...four);
      return { d: 'num', l: 'k', q: `أيّ الأعداد التالية هو ${big ? 'الأكبر' : 'الأصغر'}؟`, o: opts(ans, four.filter(x => x !== ans)), e: 'نقارن رقم المئات أولاً، ثم العشرات، ثم الآحاد.' }; }],
    [4, () => { const nm = pick(NAMES), it = pick(ITEMS), g = ri(3, 9), per = ri(3, 9), ans = g * per;
      return { d: 'num', l: 'r', q: `لدى ${nm} ${g} علب، في كل علبة ${per} ${it[1]}. كم ${it[2]} في العلب كلها؟`, o: opts(ans, [g + per, ans + per, ans - g, ans + 1]), e: `${g} × ${per} = ${ans}.` }; }],
    [3, () => { const nm = pick(MALE), p1 = ri(6, 35), p2 = ri(5, 30), paid = p1 + p2 < 50 ? 50 : 100, ans = paid - p1 - p2;
      return { d: 'num', l: 'r', q: `اشترى ${nm} كتاباً بـ ${riyal(p1)} وحقيبة بـ ${riyal(p2)}، ودفع ${riyal(paid)}. كم ريالاً يتبقى له؟`, o: opts(ans, [p1 + p2, paid - p1, paid - p2, ans + 10]), e: `المشتريات ${p1} + ${p2} = ${p1 + p2}، والباقي ${paid} − ${p1 + p2} = ${ans}.` }; }],
    [3, () => { const den = pick([2, 3, 4, 5]), n = den * ri(2, 9), ans = n / den, nm = ['', '', 'نصف', 'ثلث', 'ربع', 'خُمس'][den];
      return { d: 'num', l: 'a', q: `${nm} العدد ${n} يساوي:`, o: opts(ans, [ans + 1, n - den, ans * 2, den]), e: `${n} ÷ ${den} = ${ans}.` }; }],
    [2, () => { const h = ri(1, 9), t = ri(1, 9), o = ri(1, 9); if (h === t || t === o || h === o) throw 0; const ans = h * 100 + t * 10 + o;
      return { d: 'num', l: 'k', q: `العدد الذي يساوي ${h * 100} + ${t * 10} + ${o} هو:`, o: opts(ans, [o * 100 + t * 10 + h, h * 100 + o * 10 + t, t * 100 + h * 10 + o]), e: `${h} مئات و${t} عشرات و${o} آحاد.` }; }],
    [2, () => { const odd = rand() < 0.5; const make = par => { let x; do { x = ri(101, 998); } while (x % 2 !== par); return x; };
      const ans = make(odd ? 1 : 0), others = [make(odd ? 0 : 1), make(odd ? 0 : 1), make(odd ? 0 : 1)];
      return { d: 'num', l: 'k', q: `أيّ الأعداد التالية عدد ${odd ? 'فردي' : 'زوجي'}؟`, o: opts(ans, others), e: `العدد ${odd ? 'الفردي' : 'الزوجي'} رقم آحاده ${odd ? '١ أو ٣ أو ٥ أو ٧ أو ٩' : '٠ أو ٢ أو ٤ أو ٦ أو ٨'}.` }; }],
    [3, () => { const a = ri(12, 80), s = ri(a + 5, 99), ans = s - a; return { d: 'alg', l: 'a', q: `ما العدد المفقود؟ ${a} + ☐ = ${s}`, o: opts(ans, [s + a, ans + 1, ans - 10, s]), e: `${s} − ${a} = ${ans}.` }; }],
    [3, () => { const a = ri(2, 9), k = ri(2, 10); return { d: 'alg', l: 'a', q: `ما العدد المفقود؟ ${a} × ☐ = ${a * k}`, o: opts(k, [k + 1, k - 1, a * k - a, a * k + a]), e: `${a * k} ÷ ${a} = ${k}.` }; }],
    [4, () => { const step = ri(2, 9), up = rand() < 0.6, start = up ? ri(2, 30) : ri(5 * step + 10, 99); const seq = [0, 1, 2, 3].map(i => start + (up ? 1 : -1) * i * step); const nx = seq[3] + (up ? step : -step);
      return { d: 'alg', l: 'a', q: `ما العدد التالي في النمط: ${seq.join('، ')}، ...؟`, o: opts(nx, [nx + (up ? step : -step), nx + 1, nx - 1, seq[3] + (up ? step + 1 : -(step + 1))]), e: `القاعدة: ${up ? 'إضافة' : 'طرح'} ${step} كل مرة.` }; }],
    [2, () => { const step = ri(2, 9), up = rand() < 0.5, start = up ? ri(1, 20) : ri(4 * step + 5, 90); const seq = [0, 1, 2, 3].map(i => start + (up ? 1 : -1) * i * step);
      return { d: 'alg', l: 'r', q: `القاعدة في النمط ${seq.join('، ')}، ... هي:`, o: opts(`${up ? 'إضافة' : 'طرح'} ${step}`, [`${up ? 'طرح' : 'إضافة'} ${step}`, `${up ? 'إضافة' : 'طرح'} ${step + 1}`, `الضرب في ${step}`, `${up ? 'إضافة' : 'طرح'} ${step - 1}`]), e: `كل عدد ${up ? 'يزيد' : 'ينقص'} ${step} عن الذي قبله.` }; }],
    [2, () => { const a = ri(2, 4), b = ri(3, 9); return { d: 'alg', l: 'k', q: `الجملة العددية التي تساوي ${a} × ${b} هي:`, o: opts(Array(a).fill(b).join(' + '), [`${a} + ${b}`, Array(a).fill(a).join(' + '), Array(a + 1).fill(b).join(' + ')]), e: `الضرب جمع متكرر: ${a} مجموعات في كل منها ${b}.` }; }],
    [3, () => { const w = ri(3, 12), h = ri(2, 9); if (w === h) throw 0; const f = fig(3, () => rectFig(w, h, 'سم'));
      return [{ d: 'geo', l: 'a', f, q: 'ما محيط المستطيل في الشكل؟', o: opts(`${2 * (w + h)} سم`, [`${w + h} سم`, `${w * h} سم`, `${2 * w + h} سم`]), e: `المحيط = ${w} + ${h} + ${w} + ${h} = ${2 * (w + h)} سم.` }]; }],
    [3, () => { const w = ri(3, 8), h = ri(2, 5); if (w === h) throw 0; const f = fig(3, () => gridFig(w, h));
      return { d: 'geo', l: 'a', f, q: 'كل مربع في الشكل يمثل وحدة مربعة واحدة. ما مساحة الشكل؟', o: opts(`${w * h} وحدة مربعة`, [`${2 * (w + h)} وحدة مربعة`, `${w + h} وحدة مربعة`, `${w * h - w} وحدة مربعة`]), e: `${h} صفوف في كل صف ${w} مربعات: ${h} × ${w} = ${w * h}.` }; }],
    [2, () => { const s = ri(3, 15); return { d: 'geo', l: 'a', q: `مربع طول ضلعه ${s} سم. ما محيطه؟`, o: opts(`${4 * s} سم`, [`${2 * s} سم`, `${s * s} سم`, `${s + 4} سم`]), e: `المحيط = 4 × ${s} = ${4 * s} سم.` }; }],
    [4, () => { const hh = ri(1, 12), mm = 5 * ri(1, 11), add = pick([15, 20, 30, 40, 45]); const f = fig(3, () => clockFig(hh, mm));
      const t = (h, m) => `${h}:${pad(m)}`; const tot = mm + add, h2 = ((hh - 1 + Math.floor(tot / 60)) % 12) + 1, m2 = tot % 60;
      return [
        { d: 'geo', l: 'k', f, q: 'كم الساعة التي تشير إليها الساعة في الشكل؟', o: opts(t(hh, mm), [t(mm / 5, (hh * 5) % 60), t(hh % 12 + 1, mm), t(hh, mm / 5 === 0 ? 1 : mm / 5)]), e: 'العقرب القصير يشير إلى الساعات، والطويل إلى الدقائق (كل رقم = ٥ دقائق).' },
        { d: 'geo', l: 'r', f, q: `بعد ${add} دقيقة من الوقت الموضح تصبح الساعة:`, o: opts(t(h2, m2), [t(hh, (mm + add) % 60), t(h2 % 12 + 1, m2), t(h2, (m2 + 10) % 60)]), e: `نضيف ${add} دقيقة إلى ${t(hh, mm)}.` }]; }],
    [3, () => { const conv = pick([['م', 'سم', 100], ['كجم', 'جم', 1000], ['ساعات', 'دقيقة', 60], ['أسابيع', 'يوماً', 7], ['دقائق', 'ثانية', 60], ['لترات', 'مل', 1000]]); const n = ri(3, 9), ans = n * conv[2];
      return { d: 'geo', l: 'a', q: `${n} ${conv[0]} = ☐ ${conv[1]}`, o: opts(ans, [n * 10, n + conv[2], ans / 10, ans * 10]), e: `${n} × ${conv[2]} = ${ans}.` }; }],
    [2, () => { const s = pick([['المكعب', 6, 8, 12], ['متوازي المستطيلات', 6, 8, 12], ['المنشور الثلاثي', 5, 6, 9], ['الهرم الرباعي', 5, 5, 8]]); const k = ri(1, 3), what = ['', 'أوجه', 'رؤوس', 'أحرف'][k];
      return { d: 'geo', l: 'k', q: `عدد ${what} ${s[0]}:`, o: opts(s[k], [s[1], s[2], s[3], s[k] + 1, s[k] - 1]), e: `${s[0]}: ${s[1]} أوجه، ${s[2]} رؤوس، ${s[3]} حرفاً.` }; }],
    [2, () => { const s = pick([['المثلث', 3], ['المربع', 4], ['المستطيل', 4], ['الشكل الخماسي', 5], ['الشكل السداسي', 6], ['الشكل الثماني', 8]]);
      return { d: 'geo', l: 'k', q: `عدد أضلاع ${s[0]}:`, o: opts(s[1], [s[1] + 1, s[1] - 1, s[1] + 2, 2 * s[1]]), e: `${s[0]} له ${s[1]} أضلاع.` }; }],
    [5, () => { const pool = pick([['الفاكهة المفضلة', ['التفاح', 'الموز', 'العنب', 'البرتقال', 'الفراولة']], ['الرياضة المفضلة', ['كرة القدم', 'السباحة', 'الجري', 'كرة السلة', 'كرة الطائرة']], ['اللون المفضل', ['الأحمر', 'الأزرق', 'الأخضر', 'الأصفر', 'البنفسجي']]]);
      const n = ri(4, 5), names = pool[1].slice(0, n), vals = []; while (vals.length < n) { const v = 2 * ri(1, 10); if (!vals.includes(v)) vals.push(v); }
      const cats = names.map((x, i) => [x, vals[i]]); const f = fig(3, () => barChart(`${pool[0]} لدى طلاب الفصل`, 'عدد الطلاب', cats, 2));
      const iMax = vals.indexOf(Math.max(...vals)), iMin = vals.indexOf(Math.min(...vals)); const [i, j] = [ri(0, n - 1), ri(0, n - 1)]; if (i === j) throw 0;
      const diff = Math.abs(vals[i] - vals[j]);
      return [
        { d: 'data', l: 'k', f, q: rand() < 0.5 ? 'أيّ الخيارات هو الأكثر تفضيلاً؟' : 'أيّ الخيارات هو الأقل تفضيلاً؟', o: null, e: '' },
        { d: 'data', l: 'a', f, q: `كم يزيد عدد من اختاروا ${vals[i] > vals[j] ? names[i] : names[j]} على من اختاروا ${vals[i] > vals[j] ? names[j] : names[i]}؟`, o: opts(diff, [vals[i] + vals[j], Math.max(vals[i], vals[j]), diff + 2, diff - 2 > 0 ? diff - 2 : diff + 4]), e: `${Math.max(vals[i], vals[j])} − ${Math.min(vals[i], vals[j])} = ${diff}.` },
        { d: 'data', l: 'r', f, q: `كم طالباً اختار ${names[i]} أو ${names[j]}؟`, o: opts(vals[i] + vals[j], [diff, vals[i] + vals[j] + 2, vals[i] + vals[j] - 2, vals[i] * 2]), e: `${vals[i]} + ${vals[j]} = ${vals[i] + vals[j]}.` }
      ].map((q, k) => { if (k === 0) { const most = q.q.includes('الأكثر'); const ans = names[most ? iMax : iMin]; q.o = opts(ans, names.filter(x => x !== ans)); q.e = `${most ? 'أطول' : 'أقصر'} عمود هو عمود ${ans}.`; } return q; }); }],
    [3, () => { const key = pick([2, 4]); const rows = pick([['التفاح', 'الموز', 'البرتقال'], ['القراءة', 'الرسم', 'الرياضة'], ['الحافلة', 'السيارة', 'المشي']]); const counts = rows.map(() => ri(2, 8) / (key === 4 && rand() < 0.4 ? 1 : 1)).map((c, i) => (i === 1 && key === 4 ? c + 0.5 : c));
      const f = fig(3, () => pictograph('اختيارات طلاب الفصل', rows.map((r, i) => [r, counts[i]]), key)); const i = ri(0, 2), val = counts[i] * key;
      return { d: 'data', l: 'a', f, q: `كم طالباً اختار ${rows[i]}؟`, o: opts(val, [counts[i], val + key, val - key, counts[i] + key]), e: `كل صورة = ${key === 2 ? 'طالبان' : key + ' طلاب'}، فالعدد ${counts[i]} × ${key} = ${val}.` }; }],
    [2, () => { const cols = ['حمراء', 'زرقاء', 'خضراء']; const c = [ri(1, 9), ri(1, 9), 0].sort(() => rand() - 0.5); const iMax = c.indexOf(Math.max(...c)); if (c.filter(x => x === c[iMax]).length > 1) throw 0;
      const dual = { 'حمراء': 'حمراوان', 'زرقاء': 'زرقاوان', 'خضراء': 'خضراوان' };
      const desc = cols.map((n, i) => !c[i] ? null : c[i] === 1 ? `كرة ${n}` : c[i] === 2 ? `كرتان ${dual[n]}` : `${c[i]} كرات ${n}`).filter(Boolean).join(' و'); const zero = c.indexOf(0);
      return rand() < 0.5 ? { d: 'data', l: 'a', q: `في كيس ${desc}. سُحبت كرة دون النظر. ما الحدث المستحيل؟`, o: opts(`سحب كرة ${cols[zero]}`, cols.filter((_, i) => i !== zero).map(x => `سحب كرة ${x}`).concat(['سحب كرة من الكيس'])), e: `لا توجد في الكيس كرات ${cols[zero]}.` }
        : { d: 'data', l: 'r', q: `في كيس ${desc}. سُحبت كرة دون النظر. ما اللون الأكثر احتمالاً؟`, o: opts(cols[iMax], cols.filter((_, i) => i !== iMax).concat(['الألوان متساوية الاحتمال'])), e: 'اللون الأكثر عدداً هو الأكثر احتمالاً.' }; }],
  ];

  // ---------- قوالب الصف السادس ----------
  const DEN = [2, 3, 4, 5, 6, 8, 10, 12];
  const g6 = [
    [4, () => { const d1 = pick(DEN), d2 = pick(DEN); if (d1 === d2) throw 0; const n1 = ri(1, d1 - 1), n2 = ri(1, d2 - 1); if (n1 / d1 + n2 / d2 >= 1) throw 0; const D = lcm(d1, d2), N = n1 * D / d1 + n2 * D / d2;
      const val = N / D, bad = [[n1 + n2, d1 + d2], [n1 * n2, d1 * d2], [N + 1, D], [N, D * 2]].filter(([a, b]) => Math.abs(a / b - val) > 1e-9).map(([a, b]) => fr(a, b));
      return { d: 'num', l: 'a', q: `ناتج ${n1}/${d1} + ${n2}/${d2} =`, o: opts(fr(N, D), bad), e: `نوحّد المقامات إلى ${D} ثم نجمع البسطين.` }; }],
    [3, () => { const d1 = pick(DEN), d2 = pick(DEN); if (d1 === d2) throw 0; const n1 = ri(1, d1 - 1), n2 = ri(1, d2 - 1); const D = lcm(d1, d2), N = n1 * D / d1 - n2 * D / d2; if (N <= 0) throw 0;
      const val = N / D, bad = [[Math.abs(n1 - n2), Math.abs(d1 - d2) || 1], [N + 1, D], [n1 * D / d1 + n2 * D / d2, D], [N, D * 2]].filter(([a, b]) => a > 0 && Math.abs(a / b - val) > 1e-9).map(([a, b]) => fr(a, b));
      return { d: 'num', l: 'a', q: `ناتج ${n1}/${d1} − ${n2}/${d2} =`, o: opts(fr(N, D), bad), e: `نوحّد المقامات إلى ${D} ثم نطرح البسطين.` }; }],
    [3, () => { const d = pick([3, 4, 5, 6, 8]), n = ri(1, d - 1), N = d * ri(2, 12), ans = N / d * n; return { d: 'num', l: 'a', q: `ناتج ${n}/${d} × ${N} =`, o: opts(ans, [N / d, N * n, N - n, ans + n]), e: `${N} ÷ ${d} = ${N / d}، ثم × ${n} = ${ans}.` }; }],
    [3, () => { const a = ri(11, 99) / 10, b = ri(101, 999) / 100, ans = dec(a + b); return { d: 'num', l: 'a', q: `ناتج ${dec(a)} + ${dec(b)} =`, o: opts(ans, [dec(a / 10 + b), dec(a + b / 10), dec(a + b + 1), dec(a + b - 0.1)]), e: 'نرتب الفاصلة العشرية تحت بعضها ثم نجمع.' }; }],
    [3, () => { const a = ri(101, 999) / 100, p = pick([10, 100, 1000]), mul = rand() < 0.5, ans = dec(mul ? a * p : a / p);
      return { d: 'num', l: 'k', q: `ناتج ${dec(a)} ${mul ? '×' : '÷'} ${p} =`, o: opts(ans, [10, 100, 1000, 10000].map(x => dec(mul ? a * x : a / x)).concat([dec(mul ? a / p : a * p)])), e: `عند ${mul ? 'الضرب' : 'القسمة'} على ${p} نحرك الفاصلة ${String(p).length - 1} منازل إلى ${mul ? 'اليمين' : 'اليسار'}.` }; }],
    [4, () => { const p = pick([10, 20, 25, 30, 40, 50, 75]), N = 20 * ri(2, 20), ans = N * p / 100; return { d: 'num', l: 'a', q: `${p}% من ${N} تساوي:`, o: opts(ans, [N * p / 10, p, N - p, ans * 2]), e: `${N} × ${p} ÷ 100 = ${ans}.` }; }],
    [3, () => { const d = pick([2, 4, 5, 10, 20, 25]), n = ri(1, d - 1), ans = n / d * 100; if (gcd(n, d) !== 1) throw 0; return { d: 'num', l: 'a', q: `الكسر ${n}/${d} في صورة نسبة مئوية:`, o: opts(`${ans}%`, [`${n * 10}%`, `${n}${d}%`, `${100 - ans}%`, `${ans / 10}%`]), e: `${n}/${d} = ${ans}/100 = ${ans}%.` }; }],
    [3, () => { const g = ri(2, 9), a = g * ri(2, 9), b = g * ri(2, 9); if (a === b) throw 0; const G2 = gcd(a, b); return { d: 'num', l: 'k', q: `القاسم المشترك الأكبر للعددين ${a} و ${b}:`, o: opts(G2, [lcm(a, b), G2 / 2 % 1 ? G2 * 2 : G2 / 2, Math.min(a, b), 1]), e: `أكبر عدد يقسم ${a} و${b} معاً هو ${G2}.` }; }],
    [3, () => { const a = ri(2, 12), b = ri(2, 12); if (a === b || a % b === 0 || b % a === 0) throw 0; const M = lcm(a, b); return { d: 'num', l: 'k', q: `المضاعف المشترك الأصغر للعددين ${a} و ${b}:`, o: opts(M, [a * b === M ? M * 2 : a * b, gcd(a, b), a + b, M + a]), e: `أصغر عدد يقبل القسمة على ${a} و${b} هو ${M}.` }; }],
    [2, () => { const b = ri(2, 5), e = ri(2, 4), ans = b ** e; return { d: 'num', l: 'k', q: `قيمة ${b}${SUP(e)} تساوي:`, o: opts(ans, [b * e, b + e, b ** (e + 1), e ** b === ans ? ans + 1 : e ** b]), e: `${Array(e).fill(b).join(' × ')} = ${ans}.` }; }],
    [4, () => { const price = 20 * ri(2, 25), p = pick([10, 20, 25, 50]), ans = price * (100 - p) / 100; return { d: 'num', l: 'r', q: `سعر سلعة ${riyal(price)}، وعليها خصم ${p}%. كم سعرها بعد الخصم؟`, o: opts(ans, [price * p / 100, price - p, price, ans + 10]), e: `الخصم ${price * p / 100}، والسعر الجديد ${price} − ${price * p / 100} = ${ans}.` }; }],
    [3, () => { const u = ri(2, 9), n = ri(3, 9), m = ri(3, 12); if (m === n) throw 0; const it = pick(ITEMS);
      return { d: 'alg', l: 'r', q: `ثمن ${n} ${it[1]} ${riyal(n * u)}. كم ثمن ${m} ${m <= 10 ? it[1] : it[2]} بالسعر نفسه؟`, o: opts(m * u, [m * n, n * u + m, m * u + u, (n * u) / m % 1 ? m + u : (n * u) / m]), e: `ثمن الواحد ${n * u} ÷ ${n} = ${u}، و${m} × ${u} = ${m * u}.` }; }],
    [2, () => { const pr = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97], comp = [9, 15, 21, 25, 27, 33, 35, 39, 45, 49, 51, 55, 57, 63, 65, 69, 77, 81, 85, 87, 91, 93, 95];
      const ans = pick(pr.filter(x => x > 10)); const o = new Set(); while (o.size < 3) o.add(pick(comp)); return { d: 'num', l: 'a', q: 'أيّ الأعداد التالية عدد أولي؟', o: opts(ans, [...o]), e: `${ans} لا يقبل القسمة إلا على ١ وعلى نفسه.` }; }],
    [2, () => { const v = new Set(); while (v.size < 3) v.add(ri(11, 99) / 100); const arr = [...v], asc = arr.slice().sort((a, b) => a - b); const s = x => x.map(dec).join(' ثم ');
      return { d: 'num', l: 'a', q: `الترتيب التصاعدي (من الأصغر إلى الأكبر) للأعداد ${arr.map(dec).join(' و ')}:`, o: opts(s(asc), [s(asc.slice().reverse()), s([asc[1], asc[0], asc[2]]), s([asc[0], asc[2], asc[1]])]), e: 'نقارن الأجزاء من عشرة ثم من مئة.' }; }],
    [3, () => { const x = ri(1, 9), y = ri(1, 9); if (gcd(x, y) !== 1 || x === y) throw 0; const k = ri(2, 9); return { d: 'num', l: 'k', q: `النسبة ${x * k} : ${y * k} في أبسط صورة:`, o: opts(`${x} : ${y}`, [`${y} : ${x}`, `${x * k / (k % 2 ? 1 : 2)} : ${y * k / (k % 2 ? 1 : 2)}`, `${x + 1} : ${y}`, `${x} : ${y + 1}`].filter(s => s !== `${x * k} : ${y * k}` || true)), e: `نقسم الحدين على ${k}.` }; }],
    [4, () => { const a = ri(2, 9), x = ri(2, 9), b = ri(1, 15), ans = a * x + b; return { d: 'alg', l: 'a', q: `قيمة العبارة ${a}س + ${b} عندما س = ${x}:`, o: opts(ans, [a + x + b, a * (x + b), a * x, ans + a]), e: `${a} × ${x} + ${b} = ${ans}.` }; }],
    [5, () => { const t = ri(0, 3), x = ri(2, 20), a = ri(2, 15); const forms = [[`س + ${a} = ${x + a}`, [x + 2 * a, x + 1, a]], [`س − ${a} = ${x}`, [x - a, x + 1, a]], [`${a}س = ${a * x}`, [a * x - a, x + 1, a * x + a]], [`س ÷ ${a} = ${x}`, [x / a % 1 ? x + a : x / a, x + a, x - 1]]];
      const ans = t === 1 ? x + a : t === 3 ? x * a : x; const [eq, bad] = forms[t]; return { d: 'alg', l: 'a', q: `حل المعادلة ${eq}:`, o: opts(`س = ${ans}`, bad.map(v => `س = ${v}`).concat([`س = ${ans + 2}`])), e: 'نستخدم العملية العكسية في الطرفين.' }; }],
    [3, () => { const geo = rand() < 0.4; const start = ri(1, 6), r = geo ? pick([2, 3]) : ri(3, 12); const seq = [0, 1, 2, 3].map(i => (geo ? start * r ** i : start + r * i)); const nx = geo ? seq[3] * r : seq[3] + r;
      return { d: 'alg', l: 'r', q: `العدد التالي في النمط ${seq.join('، ')}، ... هو:`, o: opts(nx, geo ? [seq[3] + (seq[3] - seq[2]), seq[3] * 2 === nx ? seq[3] * 4 : seq[3] * 2, nx + 1] : [nx + r, seq[3] * 2, nx - 1]), e: geo ? `القاعدة: الضرب في ${r}.` : `القاعدة: إضافة ${r}.` }; }],
    [3, () => { const n = ri(2, 12), w = pick([['عدد مضافاً إليه', '+', 'ن + '], ['عدد مطروحاً منه', '−', 'ن − '], ['ثلاثة أمثال عدد مضافاً إليها', '3+', ''], ['عدد مقسوماً على', '÷', 'ن ÷ ']]);
      if (w[1] === '3+') return { d: 'alg', l: 'k', q: `العبارة الجبرية التي تعبّر عن «ثلاثة أمثال عدد مضافاً إليها ${n}»:`, o: opts(`3ن + ${n}`, [`3(ن + ${n})`, `ن + 3 + ${n}`, `${n}ن + 3`]), e: '«ثلاثة أمثال عدد» = 3ن.' };
      const ans = w[2] + n; return { d: 'alg', l: 'k', q: `العبارة الجبرية التي تعبّر عن «${w[0]} ${n}»:`, o: opts(ans, [`ن + ${n}`, `ن − ${n}`, `${n}ن`, `ن ÷ ${n}`, `${n} − ن`].filter(x => x !== ans)), e: '' }; }],
    [3, () => { const x = ri(1, 7), y = ri(1, 7); if (x === y || gcd(x, y) !== 1) throw 0; const k = ri(2, 9), tot = (x + y) * k;
      return { d: 'alg', l: 'r', q: `في فصل ${tot} طالباً، ونسبة البنين إلى البنات ${x} : ${y}. كم عدد البنات؟`, o: opts(y * k, [x * k, tot / 2 % 1 ? tot - y : tot / 2, y * (k + 1), tot - x]), e: `مجموع الأجزاء ${x + y}، وكل جزء = ${tot} ÷ ${x + y} = ${k}، فالبنات = ${y} × ${k}.` }; }],
    [3, () => { const b = 2 * ri(2, 12), h = ri(3, 15), ans = b * h / 2; return { d: 'geo', l: 'a', q: `مثلث طول قاعدته ${b} سم وارتفاعه ${h} سم. ما مساحته؟`, o: opts(`${ans} سم²`, [`${b * h} سم²`, `${b + h} سم²`, `${ans + b} سم²`]), e: `½ × ${b} × ${h} = ${ans} سم².` }; }],
    [2, () => { const b = ri(4, 15), h = ri(3, 12); return { d: 'geo', l: 'a', q: `متوازي أضلاع طول قاعدته ${b} م وارتفاعه ${h} م. ما مساحته؟`, o: opts(`${b * h} م²`, [`${b * h / 2} م²`, `${2 * (b + h)} م²`, `${b + h} م²`]), e: `المساحة = القاعدة × الارتفاع = ${b * h} م².` }; }],
    [3, () => { const w = ri(4, 15), h = ri(3, 10); if (w === h) throw 0; const f = fig(6, () => rectFig(w, h, 'م'));
      return [{ d: 'geo', l: 'a', f, q: 'ما مساحة المستطيل في الشكل؟', o: opts(`${w * h} م²`, [`${2 * (w + h)} م²`, `${w + h} م²`, `${w * h / 2} م²`]), e: `${w} × ${h} = ${w * h} م².` },
        { d: 'geo', l: 'a', f, q: 'ما محيط المستطيل في الشكل؟', o: opts(`${2 * (w + h)} م`, [`${w * h} م`, `${w + h} م`, `${2 * w + h} م`]), e: `2 × (${w} + ${h}) = ${2 * (w + h)} م.` }]; }],
    [3, () => { const l = ri(3, 9), w = ri(2, 6), h = ri(2, 6); const f = fig(6, () => boxFig(l, w, h, 'سم'));
      return { d: 'geo', l: 'a', f, q: 'ما حجم متوازي المستطيلات في الشكل؟', o: opts(`${l * w * h} سم³`, [`${l + w + h} سم³`, `${2 * (l * w + w * h + l * h)} سم³`, `${l * w} سم³`]), e: `${l} × ${w} × ${h} = ${l * w * h} سم³.` }; }],
    [3, () => { const a = ri(12, 78), comp = rand() < 0.5; const ans = comp ? 90 - a : 180 - a; return { d: 'geo', l: 'a', q: `زاويتان ${comp ? 'متتامتان' : 'متكاملتان'}، قياس إحداهما ${a}°. قياس الأخرى:`, o: opts(`${ans}°`, [`${comp ? 180 - a : 90 - a}°`, `${a}°`, `${360 - a}°`]), e: `مجموع الزاويتين ${comp ? 'المتتامتين ٩٠°' : 'المتكاملتين ١٨٠°'}.` }; }],
    [4, () => { const a = 5 * ri(5, 16), b = 5 * ri(5, 16); if (a + b > 155) throw 0; const x = 180 - a - b; const f = fig(6, () => triFig(a, b));
      return { d: 'geo', l: 'a', f, q: 'ما قيمة س في المثلث؟', o: opts(`${x}°`, [`${180 - a}°`, `${a + b}°`, `${360 - a - b}°`, `${x + 10}°`]), e: `180 − (${a} + ${b}) = ${x}°.` }; }],
    [3, () => { const r = ri(2, 10), area = rand() < 0.5; const ans = dec(area ? 3.14 * r * r : 2 * 3.14 * r);
      return { d: 'geo', l: 'a', q: `${area ? 'مساحة' : 'محيط'} دائرة نصف قطرها ${r} سم (ط ≈ 3.14):`, o: opts(`${ans} ${area ? 'سم²' : 'سم'}`, [dec(area ? 2 * 3.14 * r : 3.14 * r * r), dec(3.14 * r), dec(area ? 3.14 * 2 * r * 2 * r : 3.14 * r * 4)].map(v => `${v} ${area ? 'سم²' : 'سم'}`)), e: area ? `ط × نق² = 3.14 × ${r * r}.` : `2 × ط × نق = 2 × 3.14 × ${r}.` }; }],
    [2, () => { const m = pick([ri(10, 85), 90, ri(95, 175), 180]); const ans = m < 90 ? 'حادة' : m === 90 ? 'قائمة' : m < 180 ? 'منفرجة' : 'مستقيمة';
      return { d: 'geo', l: 'k', q: `الزاوية التي قياسها ${m}° زاوية:`, o: opts(ans, ['حادة', 'قائمة', 'منفرجة', 'مستقيمة'].filter(x => x !== ans)), e: 'الحادة أقل من ٩٠°، والقائمة ٩٠°، والمنفرجة بين ٩٠° و١٨٠°، والمستقيمة ١٨٠°.' }; }],
    [4, () => { const labs = ['أ', 'ب', 'ج', 'د'], pts = []; while (pts.length < 4) { const x = ri(1, 7), y = ri(1, 7); if (x !== y && !pts.some(p => (p[1] === x && p[2] === y) || (p[1] === y && p[2] === x))) pts.push([labs[pts.length], x, y]); }
      const f = fig(6, () => coordFig(pts, 8)); const i = ri(0, 3), [lab, x, y] = pts[i]; const c = (a, b) => `(${a}، ${b})`;
      return [{ d: 'geo', l: 'k', f, q: `ما إحداثيا النقطة ${lab}؟`, o: opts(c(x, y), [c(y, x), ...pts.filter((_, j) => j !== i).map(p => c(p[1], p[2]))]), e: 'نقرأ الإحداثي السيني (الأفقي) أولاً ثم الصادي.' },
        { d: 'geo', l: 'a', f, q: `أيّ النقاط إحداثياها ${c(pts[(i + 1) % 4][1], pts[(i + 1) % 4][2])}؟`, o: opts(pts[(i + 1) % 4][0], labs.filter(l => l !== pts[(i + 1) % 4][0])), e: '' }]; }],
    [2, () => { const conv = pick([['سم', 'م', 100], ['جم', 'كجم', 1000], ['مل', 'لتر', 1000], ['م', 'كم', 1000]]); const n = ri(2, 95) * (conv[2] / 100) * ri(1, 9), ans = dec(n / conv[2]);
      return { d: 'geo', l: 'a', q: `${n} ${conv[0]} = ☐ ${conv[1]}`, o: opts(ans, [dec(n * conv[2]), dec(n / 10), dec(n / conv[2] * 10), dec(n / conv[2] / 10)]), e: `نقسم على ${conv[2]}.` }; }],
    [4, () => { const k = ri(4, 6), vals = Array.from({ length: k }, () => ri(2, 30)); const s = vals.reduce((a, b) => a + b, 0); const fix = (k - s % k) % k; vals[0] += fix; const mean = (s + fix) / k;
      return { d: 'data', l: 'a', q: `المتوسط الحسابي للأعداد ${vals.join('، ')}:`, o: opts(mean, [s + fix, mean + 1, mean - 1, vals.slice().sort((a, b) => a - b)[Math.floor(k / 2)]]), e: `المجموع ${s + fix} ÷ ${k} = ${mean}.` }; }],
    [3, () => { const k = pick([5, 7]), vals = []; while (vals.length < k) { const v = ri(1, 40); if (!vals.includes(v)) vals.push(v); } const so = vals.slice().sort((a, b) => a - b), med = so[(k - 1) / 2];
      return { d: 'data', l: 'a', q: `الوسيط للبيانات ${vals.join('، ')}:`, o: opts(med, [vals[(k - 1) / 2], so[(k - 1) / 2 + 1], Math.round(vals.reduce((a, b) => a + b) / k), so[0]]), e: `بعد الترتيب: ${so.join('، ')}، والقيمة الوسطى ${med}.` }; }],
    [2, () => { const m = ri(2, 20), others = []; while (others.length < 5) { const v = ri(1, 25); if (v !== m && !others.includes(v)) others.push(v); } const data = [m, m, m, ...others.slice(0, 2), others[2], others[2]].sort(() => rand() - 0.5);
      return { d: 'data', l: 'k', q: `المنوال للبيانات ${data.join('، ')}:`, o: opts(m, [others[2], others[0], others[1]]), e: `القيمة ${m} تكررت ٣ مرات.` }; }],
    [2, () => { const vals = Array.from({ length: 5 }, () => ri(3, 60)); const R2 = Math.max(...vals) - Math.min(...vals); if (!R2) throw 0;
      return { d: 'data', l: 'a', q: `المدى للبيانات ${vals.join('، ')}:`, o: opts(R2, [Math.max(...vals), Math.min(...vals), R2 + 1, Math.max(...vals) + Math.min(...vals)]), e: 'المدى = أكبر قيمة − أصغر قيمة.' }; }],
    [4, () => { const n = pick([4, 6, 8]), cols = Object.keys(SPIN), sectors = Array.from({ length: n }, (_, i) => cols[i % (n === 6 ? 3 : 4)]).sort(() => rand() - 0.5); const col = pick(cols.filter(c => sectors.includes(c))); const cnt = sectors.filter(s => s === col).length;
      const f = fig(6, () => spinnerFig(sectors)); return { d: 'data', l: 'a', f, q: `أُدير مؤشر القرص المقسّم إلى أجزاء متساوية. ما احتمال أن يقف عند اللون ال${col}؟`, o: opts(fr(cnt, n), [fr(1, n) === fr(cnt, n) ? fr(2, n) : fr(1, n), fr(cnt, n + 1), fr(n - cnt, n), `${cnt}/${n - cnt}`]), e: `${cnt} أجزاء من ${n} = ${fr(cnt, n)}.` }; }],
    [3, () => { const t = pick(['عدد زوجي', 'عدد أكبر من 4', 'عدد أولي', 'عدد يقبل القسمة على 3', 'العدد 6']); const fav = { 'عدد زوجي': 3, 'عدد أكبر من 4': 2, 'عدد أولي': 3, 'عدد يقبل القسمة على 3': 2, 'العدد 6': 1 }[t];
      return { d: 'data', l: 'a', q: `رُمي مكعب أرقام مرقّم من 1 إلى 6. ما احتمال ظهور ${t}؟`, o: opts(fr(fav, 6), [fr(fav + 1, 6), fr(6 - fav, 6) === fr(fav, 6) ? fr(1, 6) : fr(6 - fav, 6), `${fav}/${6 - fav || 1}`, fr(1, fav + 1)]), e: `عدد النواتج المطلوبة ${fav} من ٦.` }; }],
    [3, () => { const pool = [['عدد الزوار', ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء']], ['الكتب المستعارة', ['الأول', 'الثاني', 'الثالث', 'الرابع']]]; const p = pick(pool); const vals = []; while (vals.length < 4) { const v = 5 * ri(2, 18); if (!vals.includes(v)) vals.push(v); }
      const cats = p[1].map((n, i) => [n, vals[i]]); const f = fig(6, () => barChart(p[0], 'العدد', cats, 5)); const i = ri(0, 3), j = (i + ri(1, 3)) % 4; const tot = vals.reduce((a, b) => a + b, 0);
      return [{ d: 'data', l: 'a', f, q: `ما مجموع القيم في الأعمدة الأربعة؟`, o: opts(tot, [tot + 5, tot - 5, Math.max(...vals) * 4, tot + 10]), e: `${vals.join(' + ')} = ${tot}.` },
        { d: 'data', l: 'r', f, q: `ما الفرق بين قيمتي «${p[1][i]}» و«${p[1][j]}»؟`, o: opts(Math.abs(vals[i] - vals[j]), [vals[i] + vals[j], Math.abs(vals[i] - vals[j]) + 5, Math.max(vals[i], vals[j]), Math.abs(vals[i] - vals[j]) + 10]), e: '' }]; }],
  ];

  // ---------- قوالب الصف الثالث المتوسط ----------
  const TRIPLES = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [6, 8, 10], [9, 12, 15], [12, 16, 20], [20, 21, 29], [9, 40, 41], [15, 20, 25]];
  const g9 = [
    [5, () => { const t = ri(0, 3), a = ri(2, 12), b = ri(2, 12); const ex = [[`(-${a}) × ${b}`, -a * b, [a * b, -a - b, a - b]], [`(-${a}) + (-${b})`, -a - b, [a + b, -a + b, a * b]], [`${a} − (-${b})`, a + b, [a - b, -a - b, -a * b]], [`(-${a * b}) ÷ ${b}`, -a, [a, -b, a * b]]][t];
      return { d: 'num', l: 'a', q: `ناتج ${ex[0]} =`, o: opts(ex[1], ex[2].concat([ex[1] + 1])), e: 'ضرب أو قسمة عددين مختلفين في الإشارة سالب، والطرح يساوي جمع النظير.' }; }],
    [3, () => { const b = pick([2, 3]), m = ri(1, 3), n = ri(1, 3); const ans = b ** (m + n); return { d: 'num', l: 'a', q: `قيمة ${b}${SUP(m)} × ${b}${SUP(n)}:`, o: opts(ans, [b ** (m * n) === ans ? ans * b : b ** (m * n), (b * b) ** (m + n), ans + b, b * (m + n)]), e: `نجمع الأسس: ${b}${SUP(m + n)} = ${ans}.` }; }],
    [3, () => { const n = ri(4, 20), sq = n * n; return { d: 'num', l: 'k', q: `الجذر التربيعي للعدد ${sq}:`, o: opts(n, [n + 1, n - 1, sq / 2, 2 * n]), e: `لأن ${n} × ${n} = ${sq}.` }; }],
    [3, () => { const m = ri(11, 99) / 10, e = ri(3, 7), N = Math.round(m * 10 ** e); return { d: 'num', l: 'a', q: `الصيغة العلمية للعدد ${N}:`, o: opts(`${dec(m)} × 10${SUP(e)}`, [`${dec(m * 10)} × 10${SUP(e - 1)}`, `${dec(m)} × 10${SUP(e + 1)}`, `${dec(m)} × 10${SUP(e - 1)}`]), e: 'في الصيغة العلمية يكون المعامل بين ١ و١٠.' }; }],
    [3, () => { const old = pick([20, 40, 50, 80, 120, 200, 400]), p = pick([10, 20, 25, 50]), up = rand() < 0.5, nw = old * (100 + (up ? p : -p)) / 100; const diff = Math.abs(nw - old);
      return { d: 'num', l: 'r', q: `${up ? 'ارتفع' : 'انخفض'} سعر سلعة من ${riyal(old)} إلى ${riyal(nw)}. نسبة ${up ? 'الزيادة' : 'النقص'}:`, o: opts(`${p}%`, [`${Math.round(diff / nw * 100)}%`, `${diff}%`, `${p * 2}%`, `${100 - p}%`]), e: `التغير ${diff}، ونسبته إلى السعر الأصلي ${diff} ÷ ${old} = ${p}%.` }; }],
    [3, () => { const P2 = 500 * ri(2, 20), r = ri(2, 6), t = ri(2, 5), I = P2 * r * t / 100; return { d: 'num', l: 'r', q: `أودع شخص ${riyal(P2)} بفائدة بسيطة ${r}% سنوياً. مقدار الفائدة بعد ${t} سنوات:`, o: opts(riyal(I), [riyal(P2 * r / 100), riyal(P2 + I), riyal(I * 2)]), e: `الفائدة = ${P2} × ${r}% × ${t} = ${I}.` }; }],
    [2, () => { const a = ri(2, 15), b = ri(2, 15); if (a === b) throw 0; const ans = Math.abs(a - b); return { d: 'num', l: 'k', q: `قيمة |${a} − ${b}|:`, o: opts(ans, [a - b === ans ? -ans : a - b, a + b, -(a + b)]), e: 'القيمة المطلقة بُعد العدد عن الصفر، فهي غير سالبة.' }; }],
    [5, () => { const x = ri(-6, 12), a = ri(2, 9), b = ri(-20, 20); if (!b || !x) throw 0; const c = a * x + b; const eq = `${a}س ${b > 0 ? '+' : '−'} ${Math.abs(b)} = ${c}`;
      return { d: 'alg', l: 'a', q: `حل المعادلة ${eq}:`, o: opts(`س = ${x}`, [`س = ${-x}`, `س = ${x + 1}`, ((c + b) / a) % 1 === 0 && (c + b) / a !== x ? `س = ${(c + b) / a}` : `س = ${x - 2}`, `س = ${c - b}`]), e: `${a}س = ${c - b}، إذن س = ${x}.` }; }],
    [3, () => { const a = ri(2, 9), b = ri(2, 12); return { d: 'alg', l: 'k', q: `تبسيط العبارة ${a}(س + ${b}):`, o: opts(`${a}س + ${a * b}`, [`${a}س + ${b}`, `س + ${a * b}`, `${a}س + ${a + b}`]), e: 'خاصية التوزيع.' }; }],
    [4, () => { const x1 = ri(-4, 4), y1 = ri(-4, 4), dx = ri(1, 5), dy = ri(-8, 8); if (!dy) throw 0; const x2 = x1 + dx, y2 = y1 + dy, m = fr(dy, dx);
      return { d: 'alg', l: 'a', q: `ميل المستقيم المار بالنقطتين (${x1}، ${y1}) و(${x2}، ${y2}):`, o: opts(m, [fr(dx, dy), fr(-dy, dx), String(dy), String(dy + dx)]), e: `الميل = (${y2} − ${y1}) ÷ (${x2} − ${x1}) = ${m}.` }; }],
    [3, () => { const a = ri(-5, 6), b = ri(-9, 9), x = ri(-4, 6); if (!a) throw 0; const ans = a * x + b; return { d: 'alg', l: 'a', q: `إذا كانت د(س) = ${a}س ${b >= 0 ? '+' : '−'} ${Math.abs(b)}، فما قيمة د(${x})؟`, o: opts(ans, [a + x + b, a * x - b, ans + a, -ans || ans + 2]), e: `${a} × (${x}) ${b >= 0 ? '+' : '−'} ${Math.abs(b)} = ${ans}.` }; }],
    [3, () => { const a = ri(2, 15), b = ri(a + 2, 30), gt = rand() < 0.5; return { d: 'alg', l: 'a', q: `حل المتباينة س + ${a} ${gt ? '>' : '<'} ${b}:`, o: opts(`س ${gt ? '>' : '<'} ${b - a}`, [`س ${gt ? '<' : '>'} ${b - a}`, `س ${gt ? '>' : '<'} ${b + a}`, `س = ${b - a}`]), e: `نطرح ${a} من الطرفين.` }; }],
    [3, () => { const x = ri(1, 9), y = ri(1, 9); if (x === y) throw 0; const c = (a, b) => `س = ${a} ، ص = ${b}`; return { d: 'alg', l: 'a', q: `حل النظام: س + ص = ${x + y} ، س − ص = ${x - y}`, o: opts(c(x, y), [c(y, x), c(x + 1, y - 1), c(x + y, x - y)]), e: `بجمع المعادلتين: 2س = ${2 * x}.` }; }],
    [4, () => { const p = ri(-7, 7), q = ri(-7, 7); if (!p || !q || p === q || Math.abs(p + q) <= 1) throw 0; const B = p + q, Cc = p * q; const term = v => (v >= 0 ? `+ ${v}` : `− ${-v}`);
      const fac = (a, b) => `(${sgn(a)})(${sgn(b)})`; return { d: 'alg', l: 'a', q: `تحليل العبارة س² ${term(B)}س ${term(Cc)}:`, o: opts(fac(p, q), [fac(-p, -q), fac(p, -q), fac(-p, q), fac(B, Cc)]), e: `نبحث عن عددين حاصل ضربهما ${Cc} ومجموعهما ${B}: ${p} و${q}.` }; }],
    [2, () => { const k = ri(2, 12); return { d: 'alg', l: 'a', q: `تحليل العبارة س² − ${k * k}:`, o: opts(`(س − ${k})(س + ${k})`, [`(س − ${k})²`, `(س + ${k})²`, `(س − ${k * k})(س + 1)`]), e: 'فرق بين مربعين.' }; }],
    [3, () => { const a1 = ri(-5, 12), d = ri(2, 9), n = ri(8, 25), an = a1 + (n - 1) * d; return { d: 'alg', l: 'r', q: `الحد رقم ${n} في المتتابعة ${a1}، ${a1 + d}، ${a1 + 2 * d}، ... هو:`, o: opts(an, [a1 + n * d, an - d, n * d, an + 1]), e: `${a1} + (${n} − 1) × ${d} = ${an}.` }; }],
    [3, () => { const s = ri(5, 40), sum = 3 * s + 3; return { d: 'alg', l: 'r', q: `ثلاثة أعداد صحيحة متتالية مجموعها ${sum}. ما أصغرها؟`, o: opts(s, [s + 1, s - 1, sum / 3, s + 2].filter(v => v !== s + 1 || true)), e: `ن + (ن + 1) + (ن + 2) = ${sum}، إذن 3ن = ${sum - 3}.` }; }],
    [5, () => { const [a0, b0, c0] = pick(TRIPLES), k = pick([1, 1, 2]), a = a0 * k, b = b0 * k, c = c0 * k; const leg = rand() < 0.4;
      const f = fig(9, () => rightTriFig(a, b, `${AR(a)} سم`, leg ? 'س' : `${AR(b)} سم`, leg ? `${AR(c)} سم` : 'س'));
      return leg ? { d: 'geo', l: 'r', f, q: 'ما طول الضلع س في المثلث القائم؟', o: opts(`${b} سم`, [`${c - a} سم`, `${c + a} سم`, `${b + 1} سم`]), e: `${c}² − ${a}² = ${b * b}، والجذر ${b}.` }
        : { d: 'geo', l: 'a', f, q: 'ما طول الوتر س في المثلث القائم؟', o: opts(`${c} سم`, [`${a + b} سم`, `${c + 1} سم`, `${a * b} سم`]), e: `${a}² + ${b}² = ${c * c}، والجذر ${c}.` }; }],
    [3, () => { const r = 7 * ri(1, 4), area = rand() < 0.5, ans = area ? 22 * r * r / 7 : 2 * 22 * r / 7; return { d: 'geo', l: 'a', q: `${area ? 'مساحة' : 'محيط'} دائرة نصف قطرها ${r} سم (ط ≈ 22/7):`, o: opts(`${ans} ${area ? 'سم²' : 'سم'}`, [area ? 2 * 22 * r / 7 : 22 * r * r / 7, 22 * r / 7, area ? ans * 2 : ans / 2].map(v => `${v} ${area ? 'سم²' : 'سم'}`)), e: area ? 'ط × نق².' : '2 × ط × نق.' }; }],
    [3, () => { const r = ri(1, 6), h = ri(2, 12), V = dec(3.14 * r * r * h); const f = fig(9, () => cylFig(r, h, 'سم'));
      return { d: 'geo', l: 'a', f, q: 'ما حجم الأسطوانة في الشكل؟ (ط ≈ 3.14)', o: opts(`${V} سم³`, [dec(3.14 * r * h), dec(2 * 3.14 * r * h), dec(3.14 * r * r)].map(v => `${v} سم³`)), e: `ط × نق² × ع = 3.14 × ${r * r} × ${h}.` }; }],
    [2, () => { const r = ri(1, 6), h = 3 * ri(1, 4), V = dec(3.14 * r * r * h / 3); return { d: 'geo', l: 'a', q: `حجم مخروط نصف قطر قاعدته ${r} سم وارتفاعه ${h} سم (ط ≈ 3.14):`, o: opts(`${V} سم³`, [dec(3.14 * r * r * h), dec(3.14 * r * h / 3), dec(3.14 * r * r * h / 2)].map(v => `${v} سم³`)), e: 'حجم المخروط = ⅓ × ط × نق² × ع.' }; }],
    [3, () => { const n = pick([5, 6, 8, 9, 10, 12]), nm = { 5: 'الخماسي', 6: 'السداسي', 8: 'الثماني', 9: 'التساعي', 10: 'العشاري', 12: 'ذي الاثني عشر ضلعاً' }[n]; const each = rand() < 0.5, S = (n - 2) * 180;
      return each ? { d: 'geo', l: 'r', q: `قياس الزاوية الداخلية للمضلع ${nm} المنتظم:`, o: opts(`${S / n}°`, [`${360 / n}°`, `${S}°`, `${180 - S / n}°`]), e: `(${n} − 2) × 180 ÷ ${n}.` }
        : { d: 'geo', l: 'a', q: `مجموع قياسات الزوايا الداخلية للمضلع ${nm}:`, o: opts(`${S}°`, [`${n * 180}°`, `${S - 180}°`, `360°`]), e: `(${n} − 2) × 180 = ${S}°.` }; }],
    [3, () => { const [a, b, c] = pick(TRIPLES.slice(0, 6)); const x1 = ri(-3, 4), y1 = ri(-3, 4); const sx = pick([1, -1]), sy = pick([1, -1]);
      return { d: 'geo', l: 'a', q: `المسافة بين النقطتين (${x1}، ${y1}) و(${x1 + sx * a}، ${y1 + sy * b}):`, o: opts(c, [a + b, c + 1, c * c, Math.abs(a - b) || c - 1]), e: `الجذر التربيعي لـ (${a}² + ${b}²) = ${c}.` }; }],
    [2, () => { const x1 = ri(-6, 6), y1 = ri(-6, 6), x2 = x1 + 2 * ri(1, 5), y2 = y1 + 2 * ri(-4, 4); const c = (a, b) => `(${a}، ${b})`;
      return { d: 'geo', l: 'a', q: `نقطة منتصف القطعة المستقيمة الواصلة بين ${c(x1, y1)} و${c(x2, y2)}:`, o: opts(c((x1 + x2) / 2, (y1 + y2) / 2), [c(x2 - x1, y2 - y1), c((x2 - x1) / 2, (y2 - y1) / 2), c(x1 + x2, y1 + y2), c((y1 + y2) / 2, (x1 + x2) / 2)]), e: 'نأخذ متوسط الإحداثيات.' }; }],
    [3, () => { const x = ri(1, 8), y = ri(1, 8); if (x === y) throw 0; const t = ri(0, 2), c = (a, b) => `(${a}، ${b})`; const ax = ['محور السينات', 'محور الصادات', 'نقطة الأصل'][t]; const ans = [c(x, -y), c(-x, y), c(-x, -y)][t];
      return { d: 'geo', l: 'a', q: `صورة النقطة ${c(x, y)} بالانعكاس حول ${ax}:`, o: opts(ans, [c(x, -y), c(-x, y), c(-x, -y), c(y, x)]), e: '' }; }],
    [2, () => { const k = ri(2, 4), p = 3 * ri(3, 9); return { d: 'geo', l: 'r', q: `مثلثان متشابهان نسبة التشابه بينهما 1 : ${k}، ومحيط الأصغر ${p} سم. محيط الأكبر:`, o: opts(`${p * k} سم`, [`${p * k * k} سم`, `${p + k} سم`, `${p / 3 * k} سم`]), e: 'نسبة المحيطين تساوي نسبة التشابه.' }; }],
    [3, () => { const ways = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]; const s = ri(2, 12); return { d: 'data', l: 'r', q: `رُمي مكعبا أرقام معاً. ما احتمال أن يكون مجموع العددين ${s}؟`, o: opts(fr(ways[s], 36), [fr(1, 11), fr(1, 6) === fr(ways[s], 36) ? fr(1, 36) : fr(1, 6), fr(ways[s] + 1, 36), fr(s, 36) === fr(ways[s], 36) ? fr(2, 36) : fr(s, 36)]), e: `عدد الحالات المواتية ${ways[s]} من ٣٦.` }; }],
    [3, () => { const t = ri(0, 2), n = ri(4, 8); const q = [`عدد طرق ترتيب ${n === 4 ? '4 كتب' : `${n} كتب`} مختلفة على رف:`, `عدد طرق اختيار رئيس ونائب له من بين ${n} طلاب:`, `عدد طرق اختيار طالبين (دون ترتيب) من بين ${n} طلاب:`][t];
      const f = m => (m <= 1 ? 1 : m * f(m - 1)); const ans = [f(n), n * (n - 1), n * (n - 1) / 2][t]; if (t === 0 && n > 6) throw 0;
      return { d: 'data', l: 'a', q, o: opts(ans, [n * n, n * (n - 1), n * (n - 1) / 2, 2 * n, f(n)].filter(v => v !== ans)), e: ['n!', 'الترتيب مهم: n × (n − 1).', 'الترتيب غير مهم: n × (n − 1) ÷ 2.'][t].replace(/n/g, n) }; }],
    [2, () => { const p = ri(5, 95) / 100; return { d: 'data', l: 'k', q: `إذا كان احتمال حدث ما ${dec(p)}، فاحتمال عدم وقوعه:`, o: opts(dec(1 - p), [dec(p), dec(1 + p), dec(p / 10), dec(1 - p + 0.1)]), e: 'الاحتمال المكمّل = 1 − الاحتمال.' }; }],
    [3, () => { const r = ri(1, 6), b = ri(1, 6), t = r + b; return { d: 'data', l: 'r', q: `في كيس ${r} ${r === 1 ? 'كرة حمراء' : r === 2 ? 'كرتان حمراوان' : 'كرات حمراء'} و${b} ${b === 1 ? 'كرة زرقاء' : b === 2 ? 'كرتان زرقاوان' : 'كرات زرقاء'}. سُحبت كرة وأُعيدت، ثم سُحبت أخرى. احتمال أن تكون الكرتان حمراوين:`, o: opts(fr(r * r, t * t), [fr(r, t), fr(2 * r, t), fr(r * (r - 1) || 1, t * (t - 1)), fr(r * r + 1, t * t)].filter(v => v !== fr(r * r, t * t))), e: `${fr(r, t)} × ${fr(r, t)} = ${fr(r * r, t * t)}.` }; }],
    [3, () => { const k = ri(4, 6), m = ri(10, 30), vals = Array.from({ length: k - 1 }, () => ri(m - 8, m + 8)); const miss = m * k - vals.reduce((a, b) => a + b, 0); if (miss <= 0) throw 0;
      return { d: 'data', l: 'r', q: `متوسط ${k} أعداد يساوي ${m}. إذا كانت ${k - 1} منها ${vals.join('، ')}، فما العدد الخامس${k === 5 ? '' : ''}؟`.replace('الخامس', ['', '', '', '', 'الرابع', 'الخامس', 'السادس'][k]), o: opts(miss, [m, miss + k, m * k, miss - 1]), e: `المجموع الكلي ${m} × ${k} = ${m * k}.` }; }],
    [2, () => { const vals = []; while (vals.length < 6) { const v = 2 * ri(1, 25); if (!vals.includes(v)) vals.push(v); } const so = vals.slice().sort((a, b) => a - b), med = (so[2] + so[3]) / 2;
      return { d: 'data', l: 'a', q: `الوسيط للبيانات ${vals.join('، ')}:`, o: opts(dec(med), [so[2], so[3], vals[2], dec(vals.reduce((a, b) => a + b) / 6)].map(dec)), e: `بعد الترتيب: القيمتان الوسطيان ${so[2]} و${so[3]}، ومتوسطهما ${dec(med)}.` }; }],
  ];

  function fill(grade, list, target = 200) {
    const items = BANK.math.items;
    let have = items.filter(q => q.g === grade).length;
    const seen = new Set(items.map(q => q.q + '|' + q.o.join('|')));
    const total = list.reduce((s, [w]) => s + w, 0);
    let guard = 0;
    while (have < target && guard++ < 20000) {
      let x = rand() * total, gen = list[0][1];
      for (const [w, g] of list) { if ((x -= w) < 0) { gen = g; break; } }
      let out;
      try { out = gen(); } catch { continue; }
      for (const q of [].concat(out)) {
        if (have >= target) break;
        const key = q.q + '|' + q.o.join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({ g: grade, d: q.d, l: q.l, q: q.q, o: q.o, e: q.e || '', ...(q.f ? { f: q.f } : {}) });
        have++;
      }
    }
  }
  fill(3, g3); fill(6, g6); fill(9, g9);
})();
