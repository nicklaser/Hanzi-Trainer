#!/usr/bin/env python3
"""Nach jeder Änderung an der App ausführen: python3 werkzeug/version.py
Schreibt js/version.js und sw.js neu. Ohne diesen Schritt merken installierte Apps nicht, dass es etwas Neues gibt."""
import hashlib, json, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
daten = sorted(p for p in (R / 'data').rglob('*.json'))
H = lambda ps: hashlib.sha256(b''.join(p.relative_to(R).as_posix().encode() + p.read_bytes() for p in ps)).hexdigest()[:10]
app = [R / x for x in ('index.html', 'manifest.webmanifest', 'font/kai.woff2')] + sorted((R / 'icons').iterdir()) + sorted((R / 'lib').glob('*.js')) + sorted(p for p in (R / 'js').glob('*.js') if p.name != 'version.js')
vorlage = R / 'werkzeug' / 'sw.vorlage.js'
d = H(daten); a = H(app + [vorlage] + daten)
(R / 'js' / 'version.js').write_text('// Erzeugt von werkzeug/version.py\nconst VERSION = ' + json.dumps({'app': a, 'daten': d, 'dateien': {p.relative_to(R / 'data').as_posix(): p.stat().st_size for p in daten},
    'pruef': {p.relative_to(R / 'data').as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()[:16] for p in daten}}, separators=(',', ':')) + ';\n', encoding='utf-8')
liste = ['./'] + [p.relative_to(R).as_posix() for p in app if p.name != 'index.html'] + ['js/version.js']
(R / 'sw.js').write_text(vorlage.read_text(encoding='utf-8').replace('__APP__', a).replace('__DATEIEN__', json.dumps(liste)), encoding='utf-8')
print('App-Version', a, '| Daten', d)
