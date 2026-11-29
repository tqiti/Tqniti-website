// التكامل مع نظام نور عبر ملفات Excel: استيراد قوائم الطلاب المصدّرة من نور، وتصدير الدرجات بصيغة Excel.
// لا يوجد ربط مباشر بخوادم نور؛ كل المعالجة تتم في المتصفح ولا يُرفع الملف إلى أي خادم.
// لا يُحفظ رقم الهوية: يُستخدم فقط لاكتشاف التكرار داخل الملف.

let loading = null;
export function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = new URL('../vendor/xlsx.full.min.js', import.meta.url).href;
      s.onload = () => resolve(window.XLSX);
      s.onerror = () => { loading = null; reject(new Error('تعذّر تحميل قارئ ملفات Excel. تحقق من الاتصال وحاول مرة أخرى.')); };
      document.head.append(s);
    });
  }
  return loading;
}

const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };
const clean = v => String(v ?? '').replace(/[٠-٩]/g, d => AR_DIGITS[d]).replace(/[‏‎ ]/g, ' ').replace(/\s+/g, ' ').trim();
const norm = v => clean(v).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

// يحوّل نص الصف في نور إلى رقم الصف في المنصة (3 أو 6 أو 9)، أو null إن كان صفاً غير مشمول
export function noorGrade(text) {
  const t = norm(text);
  if (!t) return null;
  const mid = /متوسط/.test(t), sec = /ثانوي/.test(t);
  if (sec) return null;
  const third = /ثالث|(^|\D)3(\D|$)/.test(t), sixth = /سادس|(^|\D)6(\D|$)/.test(t);
  if (mid) return third ? 9 : null;
  if (sixth) return 6;
  if (third) return 3;
  return null;
}

const NAME_PARTS = [/الاسم الاول|اسم الطالب الاول|^الاول$/, /اسم الاب|^الاب$/, /اسم الجد|^الجد$/, /اسم العائله|العائله|اللقب/];
const NOT_NAME = /الاب|الجد|العائله|الاول|المدرسه|المعلم|ولي|المرشد|المستخدم|الام/;

function findColumns(header) {
  const H = header.map(norm);
  const find = re => H.findIndex(x => re.test(x));
  let name = H.findIndex(x => /اسم الطالب|^الاسم$|الاسم الكامل|الاسم الرباعي|اسم الطالبه/.test(x) && !/الاول$/.test(x));
  if (name < 0) name = H.findIndex(x => /اسم/.test(x) && !NOT_NAME.test(x));
  const parts = NAME_PARTS.map(find);
  return {
    name, parts: parts.filter(i => i >= 0),
    grade: find(/^الصف|الصف الدراسي|^الصف$|المستوى|السنه الدراسيه/),
    section: find(/الفصل|الشعبه/),
    id: find(/الهويه|السجل المدني|رقم الطالب|الاقامه/)
  };
}

// يقرأ ملف نور (xls أو xlsx أو csv) ويعيد قائمة الطلاب
export async function readNoorFile(file, defaultGrade = null) {
  const XLSX = await loadXLSX();
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  let best = null;
  for (const sn of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' });
    // صف العناوين: أول صف (في أول ٢٠ صفاً) فيه عمود اسم
    for (let i = 0; i < Math.min(rows.length, 20); i++) {
      const cols = findColumns(rows[i]);
      if (cols.name >= 0 || cols.parts.length >= 2) {
        const cand = { sheet: sn, rows, headerRow: i, cols };
        if (!best || rows.length - i > best.rows.length - best.headerRow) best = cand;
        break;
      }
    }
  }
  if (!best) throw new Error('لم أجد عمود «اسم الطالب» في الملف. تأكد أنه قائمة طلاب مصدّرة من نور، وأن فيها عموداً للاسم.');
  const { rows, headerRow, cols } = best;
  const out = [], seen = new Set();
  let skippedGrade = 0, dup = 0, empty = 0;
  for (const r of rows.slice(headerRow + 1)) {
    let name = cols.name >= 0 ? clean(r[cols.name]) : '';
    if (!name && cols.parts.length) name = cols.parts.map(i => clean(r[i])).filter(Boolean).join(' ');
    if (!name || name.length < 3 || /^\d+$/.test(name) || /اسم/.test(name)) { if (r.some(c => clean(c))) empty++; continue; }
    const gText = cols.grade >= 0 ? clean(r[cols.grade]) : '';
    const grade = gText ? noorGrade(gText) : defaultGrade;
    if (!grade) { skippedGrade++; continue; }
    const key = cols.id >= 0 && clean(r[cols.id]) ? 'id:' + clean(r[cols.id]) : 'n:' + norm(name) + '|' + grade;
    if (seen.has(key)) { dup++; continue; }
    seen.add(key);
    out.push({ name: name.slice(0, 100), grade, gradeText: gText, section: cols.section >= 0 ? clean(r[cols.section]) : '' });
  }
  return { students: out, skippedGrade, dup, empty, sheet: best.sheet, hasGrade: cols.grade >= 0, hasSection: cols.section >= 0 };
}

// تصدير جدول إلى ملف Excel (اتجاه الورقة من اليمين لليسار)
export async function downloadXLSX(filename, sheetName, rows) {
  const XLSX = await loadXLSX();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = rows[0].map((_, i) => ({ wch: Math.max(8, ...rows.map(r => String(r[i] ?? '').length + 2)) }));
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename);
}

export const sameName = (a, b) => norm(a) === norm(b);
export const nameKey = a => norm(a);
