#!/usr/bin/env python3
"""يضيف خط AL-Mohanad المرخّص إلى الموقع بصيغة WOFF2.
الاستخدام (من جذر المستودع، بعد الحصول على ترخيص الاستخدام التجاري والتضمين في المواقع):
    pip install fonttools brotli
    python3 tools/add-mohanad.py path/to/AL-Mohanad-Regular.ttf path/to/AL-Mohanad-Bold.ttf
يحوّل الملفين إلى assets/fonts/AL-Mohanad-Regular.woff2 و AL-Mohanad-Bold.woff2،
ويفعّل روابطهما في assets/fonts/fonts.css، ثم شغّل tools/stamp-version.py وانشر.
"""
import sys
from fontTools.ttLib import TTFont

if len(sys.argv) != 3:
    sys.exit(__doc__)
CSS = 'assets/fonts/fonts.css'
css = open(CSS, encoding='utf8').read()
for src, weight, name in ((sys.argv[1], 400, 'AL-Mohanad-Regular'), (sys.argv[2], 700, 'AL-Mohanad-Bold')):
    font = TTFont(src)
    font.flavor = 'woff2'
    out = f'assets/fonts/{name}.woff2'
    font.save(out)
    marker = f'/* MOHANAD-URL-{weight} */'
    if marker in css:
        css = css.replace(marker, f', url("{name}.woff2") format("woff2")')
    print(f'{src} -> {out}')
open(CSS, 'w', encoding='utf8').write(css)
print('fonts.css updated. Now run: python3 tools/stamp-version.py')
