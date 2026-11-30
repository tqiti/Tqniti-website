#!/usr/bin/env python3
"""يضيف رقم إصدار (?v=...) لكل ملفات JS وCSS المحلية في الصفحات وفي أوامر import،
حتى يحمّل المتصفح النسخة الجديدة بعد كل تحديث بدل نسخة قديمة محفوظة عنده.
شغّله من جذر المستودع قبل كل نشر:  python3 tools/stamp-version.py
"""
import glob
import re
import time

V = time.strftime('%Y%m%d%H%M')
# مسار محلي (لا يبدأ بـ http أو //) لملف js أو css، مع إصدار سابق اختياري
LOCAL = r"""(?P<q>['"])(?P<path>(?!https?:|//)[\w./-]+\.(?:js|css))(?:\?v=\d+)?(?P=q)"""

def stamp(text, pattern):
    return re.sub(pattern, lambda m: f"{m.group('q')}{m.group('path')}?v={V}{m.group('q')}", text)

changed = 0
for f in glob.glob('*.html'):
    s = open(f, encoding='utf8').read()
    # src="..." و href="...css" في الوسوم، و from '...' في السكربتات المضمّنة
    n = re.sub(r'((?:src|href)=)' + LOCAL, lambda m: f"{m.group(1)}{m.group('q')}{m.group('path')}?v={V}{m.group('q')}", s)
    n = re.sub(r'(from\s+)' + LOCAL, lambda m: f"{m.group(1)}{m.group('q')}{m.group('path')}?v={V}{m.group('q')}", n)
    if n != s:
        open(f, 'w', encoding='utf8').write(n); changed += 1
for f in glob.glob('js/*.js'):
    s = open(f, encoding='utf8').read()
    n = re.sub(r'((?:from|import)\s*\(?\s*)' + LOCAL, lambda m: f"{m.group(1)}{m.group('q')}{m.group('path')}?v={V}{m.group('q')}", s)
    if n != s:
        open(f, 'w', encoding='utf8').write(n); changed += 1
print(f'version {V}: updated {changed} files')
