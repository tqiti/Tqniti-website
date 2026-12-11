// الصفحة الرئيسية: تحديث أزرار الدخول، وحفظ نتائج الطالب المسجّل، وتحميل تقدمه (دفتر الأخطاء وسلسلة التحدي)
import { configured, onUser, db, F } from './fb.js?v=202612112110';
import { questionStates, dayKey } from './progress.js?v=202612112110';

const NEW_KEYS = ['mode', 'wrong', 'right'];

async function loadProgress(user) {
  try {
    const q = (...w) => F.getDocs(F.query(F.collection(db, ...w.slice(0, 1)), ...w.slice(1))).then(s => s.docs.map(d => ({ id: d.id, ...d.data() })));
    const [results, tests] = await Promise.all([
      q('results', F.where('uid', '==', user.uid)),
      q('tests', F.where('studentIds', 'array-contains', user.uid)).catch(() => [])
    ]);
    const ms = r => (r.createdAt && r.createdAt.toDate ? r.createdAt.toDate() : new Date()).getTime();
    window.NAFES_PROGRESS = {
      states: questionStates(results, tests),
      challengeDays: results.filter(r => r.mode === 'challenge').map(r => dayKey(ms(r)))
    };
    window.dispatchEvent(new Event('nafes-progress'));
  } catch (e) { console.warn('progress unavailable', e); }
}

if (configured) {
  onUser(user => {
    const signedIn = Boolean(user && user.hasProfile);
    document.querySelectorAll('[data-auth=guest]').forEach(e => { e.hidden = signedIn; });
    document.querySelectorAll('[data-auth=user]').forEach(e => { e.hidden = !signedIn; });

    if (signedIn && user.role === 'student' && user.status === 'active') {
      window.NAFES_UID = user.uid;
      window.NAFES_GRADE = user.grade || 0;
      const base = {
        uid: user.uid,
        schoolId: user.schoolId || '',
        studentName: user.name || '',
        studentGrade: user.grade || 0
      };
      const add = data => F.addDoc(F.collection(db, 'results'), { ...data, ...base, createdAt: F.serverTimestamp() });
      // إن لم تُنشر قواعد الأمان الجديدة بعد، تُحفظ النتيجة دون حقول دفتر الأخطاء (ويبقى الدفتر محفوظاً في الجهاز)
      window.NAFES_saveResult = payload => add(payload).catch(e => {
        if (!/permission/i.test(String(e && (e.code || e.message)))) throw e;
        const slim = { ...payload };
        NEW_KEYS.forEach(k => delete slim[k]);
        return add(slim);
      });
      loadProgress(user);
      window.dispatchEvent(new Event('nafes-progress'));
    } else {
      delete window.NAFES_saveResult;
      delete window.NAFES_UID;
      delete window.NAFES_GRADE;
      delete window.NAFES_PROGRESS;
    }
  });
}
