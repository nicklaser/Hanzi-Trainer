#!/usr/bin/env python3
"""Erzeugt data/suche_voll.json, die Suchliste über das ganze Wörterbuch. Aufruf: python3 werkzeug/suche_voll.py, danach werkzeug/version.py.

Nötig nur, wenn sich data/lex/ oder data/suche.json ändert. Die Datei enthält einen einzigen langen Text, eine Zeile pro Lesung:
    Pinyin ohne Töne und Leerzeichen <Tab> Wort <Tab> Pinyin <Tab> Deutsch <Tab> Englisch
Ein Text statt einer Liste, weil sich 184.000 Zeilen so auf dem iPhone in Millisekunden durchsuchen lassen und wenig Speicher brauchen.
Die häufigen Wörter aus data/suche.json fehlen hier, sie werden zuerst durchsucht. Kurze Wörter stehen vorn. Gesucht wird in js/suche.js."""
import json
import pathlib
import re
import unicodedata

DATEN = pathlib.Path(__file__).resolve().parent.parent / 'data'
TOENE = '\u0300\u0301\u0304\u030c'          # Gravis, Akut, Makron, Hatschek
DEUTSCH, ENGLISCH = 70, 60                  # so viele Zeichen der Bedeutung reichen für Suche und Trefferliste


def flach(pinyin):
    """Pinyin ohne Töne und Leerzeichen, genau wie Core.flat in js/core.js."""
    s = unicodedata.normalize('NFD', re.sub(r'u:|v', 'ü', pinyin.lower()))
    s = unicodedata.normalize('NFC', ''.join(z for z in s if z not in TOENE))
    return re.sub(r"[\s'’·-]", '', s.replace('ü', 'v'))


def lies(pfad):
    return json.loads((DATEN / pfad).read_text(encoding='utf-8'))


haeufig = {(x[0], x[1]) for x in lies('suche.json')}
zeilen = []
for i in range(16):
    for wort, lesungen in lies(f'lex/{i}.json')['w'].items():
        for pinyin, deutsch, englisch, *_ in lesungen:
            if (wort, pinyin) not in haeufig:
                zeilen.append((len(wort), wort, pinyin, (deutsch or '')[:DEUTSCH], (englisch or '')[:ENGLISCH]))
zeilen.sort()
text = '\n' + ''.join('\t'.join((flach(p), w, p, d, e)) + '\n' for _, w, p, d, e in zeilen)
ziel = DATEN / 'suche_voll.json'
ziel.write_text(json.dumps(text, ensure_ascii=False), encoding='utf-8')
print(f'{len(zeilen)} Zeilen, {ziel.stat().st_size / 1e6:.1f} MB')
