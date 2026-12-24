#!/usr/bin/env python3
"""Prüft Lesetexte gegen deine Akte und schreibt sie in das Format der App. Ohne KI, nur mit Wörterbuch und festen Regeln.

Überblick über den Wortschatz (Grundlage für neue Texte):
    python3 werkzeug/texte_pruefen.py AKTE.json

Entwurf prüfen und, nur wenn ALLE Texte bestehen, die Datei für die App schreiben:
    python3 werkzeug/texte_pruefen.py AKTE.json ENTWURF.json AUSGABE.json

AKTE.json     Sicherung aus der App (Einstellungen > Sicherung speichern) oder akte.json aus dem Daten-Repository.
ENTWURF.json  {"texte": [{
                 "id": "2026-12-24-1",            eindeutig, daran hängt die Markierung "gelesen"
                 "art": "saetze",                 saetze, dialog, kurztext oder text
                 "titel": "你叫什么？", "titel_de": "Wie heißt du?",
                 "zeilen": [["你叫什么？", "Wie heißt du?"], ["A", "你好！", "Hallo!"]],    mit oder ohne Sprecher
                 "neu": {"本": ["běn", "Zählwort für Bücher", "measure word for books"], "叫": null},
                                                  null: Angaben aus der Akte nehmen. Eigene Angaben sind nötig,
                                                  wenn das Wort im Text etwas anderes heißt als in der Akte
                 "namen": {"王明": ["Wáng Míng", "Männername"]},
                 "geprueft": ["那个"]              Zusammensetzungen aus bekannten Teilen, die ohne Hilfe verständlich sind
               }]}
AUSGABE.json  gehört in den Ordner texte/ des PRIVATEN Daten-Repositorys, nie in dieses öffentliche Repository.
"""
import json
import pathlib
import re
import sys
import time
from datetime import datetime
from zoneinfo import ZoneInfo

# ---- Feste Regeln, hier lassen sich die Grenzen ändern ---------------------------------------------------------

ZONE = ZoneInfo('Europe/Berlin')      # für "an einem späteren Tag gewusst"
TAG = 86_400_000                      # Millisekunden pro Tag
STABIL_AB = 7                         # Tage: So stabil ist ein Wort nur, wenn es gleich mit "Leicht" bewertet wurde
BALD = 3                              # Tage: Wörter, die in dieser Zeit fällig werden, sind bevorzugt
SCHWER_AB = 7                         # Schwierigkeit (1 bis 10), ab der ein Wort als wackelig gilt

# ab: nötige Zahl geübter Wörter, neu: höchstens so viele neue Wörter, je_zeile: neue Wörter pro Zeile
ARTEN = {
    'saetze':   {'ab': 0,   'neu': 2, 'je_zeile': 1},
    'dialog':   {'ab': 60,  'neu': 2, 'je_zeile': 2},
    'kurztext': {'ab': 60,  'neu': 3, 'je_zeile': 3},
    'text':     {'ab': 200, 'neu': 4, 'je_zeile': 4, 'worte_je_neu': 20},   # ein neues Wort pro 20 Wörter
}
NAMEN_MAX = 2
SATZZEICHEN = set('，。！？、：；“”‘’（）《》…— ')

APP = pathlib.Path(__file__).resolve().parent.parent
HANZI = re.compile(r'[\u3400-\u9fff]+')


def lies(pfad):
    return json.loads(pathlib.Path(pfad).read_text(encoding='utf-8'))


# ---- Akte lesen ------------------------------------------------------------------------------------------------

def dokument(eintrag):
    """Macht aus einem Eintrag von akte.json ({"f": {Feld: [Wert, Zeit]}, "x": gelöscht}) ein einfaches Dokument.
    Entspricht Merge.sicht in js/store.js."""
    if not any(zeit > eintrag.get('x', 0) for _, zeit in eintrag['f'].values()):
        return None                                                     # gelöscht
    ergebnis = {}
    for feld, (wert, _) in eintrag['f'].items():
        if wert is None:
            continue
        haupt, punkt, unter = feld.partition('.')
        if punkt and haupt in ('srs', 'arten'):
            ergebnis.setdefault(haupt, {})[unter] = wert
        else:
            ergebnis[feld] = wert
    return ergebnis


def lies_akte(pfad):
    """Liefert (Wörter, Einstellungen) aus einer Sicherung oder aus akte.json."""
    d = lies(pfad)
    if d.get('app') == 'hanzi-akte':
        return [w for _, w in d['words'] if w.get('w')], dict(d.get('cfg', [])).get('main', {})
    if d.get('app') == 'hanzi-akte-sync':
        doks = {k: dokument(e) for k, e in d['doks'].items()}
        return ([w for k, w in doks.items() if k.startswith('words/') and w and w.get('w')], doks.get('cfg/main') or {})
    sys.exit(f'{pfad} ist weder eine Sicherung noch akte.json.')


def tag(ms):
    return datetime.fromtimestamp(ms / 1000, ZONE).date()


def lesekarte(wort, cfg):
    """Die Karte, an der wir Kenntnis messen: Lesen, oder Schreiben, falls Lesen abgeschaltet ist."""
    art = 'r' if cfg.get('arten', {}).get('r', True) else 'w'
    return wort.get('srs', {}).get(art)


def geuebt(karte):
    """Zählt ein Wort als geübt? Dieselbe Regel steht als Core.geuebt in js/core.js, bitte beide zusammen ändern.
    st: 0 neu, 1 lernt, 2 wiederholt, 3 vergessen und wieder im Lernen."""
    if not karte:
        return False
    if karte['st'] == 3:
        return True
    return karte['st'] == 2 and (tag(karte['lr']) > tag(karte['f']) or karte['s'] >= STABIL_AB)


def wackelig(karte, jetzt):
    """Geübt, aber bald fällig, schwer oder schon einmal vergessen. Solche Wörter sollen oft in Texten vorkommen."""
    return geuebt(karte) and (karte['st'] == 3 or karte['d'] < jetzt + BALD * TAG or karte['D'] >= SCHWER_AB
                              or (karte['l'] > 0 and karte['s'] < 21))


# ---- Text in Wörter zerlegen -----------------------------------------------------------------------------------

def zerlege(zeichen, erlaubt, lexikon):
    """Günstigste Zerlegung einer Zeichenkette (dynamische Programmierung).

    Ein erlaubtes Wort kostet 1, ein anderes Wort aus dem Wörterbuch deutlich mehr, ein loses Zeichen am meisten.
    So bleibt ein unbekanntes Wort nur dann übrig, wenn sich die Stelle nicht aus erlaubten Wörtern bilden lässt."""
    beste = [(0, [])]
    for ende in range(1, len(zeichen) + 1):
        wege = []
        for anfang in range(max(0, ende - 8), ende):
            wort = zeichen[anfang:ende]
            if wort in erlaubt:
                kosten = 1
            elif wort in lexikon:
                kosten = 10 + 2 * len(wort)
            elif len(wort) == 1:
                kosten = 30
            else:
                continue
            wege.append((beste[anfang][0] + kosten, beste[anfang][1] + [wort]))
        beste.append(min(wege, key=lambda w: (w[0], len(w[1]))))
    return beste[-1][1]


def zusammensetzungen(worte, erlaubt, lexikon):
    """Wörterbucheinträge, die mehrere erlaubte Wörter überspannen, zum Beispiel 看 + 电影 = 看电影.
    Ihre Bedeutung kann von den Teilen abweichen, deshalb muss jede im Entwurf unter "geprueft" stehen."""
    funde = set()
    for a in range(len(worte)):
        for b in range(a + 2, len(worte) + 1):
            wort = ''.join(worte[a:b])
            if wort in lexikon and wort not in erlaubt:
                funde.add(wort)
    return funde


class Pruefer:
    def __init__(self, worte, cfg):
        self.jetzt = int(time.time() * 1000)
        self.akte = {w['w']: w for w in worte}
        self.karten = {w['w']: lesekarte(w, cfg) for w in worte}
        self.geuebt = {w for w, k in self.karten.items() if geuebt(k)}
        self.wackelig = {w for w in self.geuebt if wackelig(self.karten[w], self.jetzt)}
        self.grammatik = lies(APP / 'werkzeug' / 'grammatik.json')
        self.lexikon, self.zeichen = {}, set()
        for i in range(16):
            teil = lies(APP / 'data' / 'lex' / f'{i}.json')
            self.lexikon.update(teil['w'])
            self.zeichen |= set(teil['z'])

    def zeile(self, text, erlaubt, pinyin):
        """Zerlegt eine Zeile. Liefert (Bausteine für die App, Wörter, Zusammensetzungen)."""
        bausteine, worte, offen = [], [], set()
        for stueck in re.findall(r'[\u3400-\u9fff]+|[^\u3400-\u9fff]+', text):
            if not HANZI.fullmatch(stueck):
                bausteine.append(stueck)
                continue
            w = zerlege(stueck, erlaubt, self.lexikon)
            offen |= zusammensetzungen(w, erlaubt, self.lexikon)
            worte += w
            bausteine += [[x, pinyin.get(x, '')] for x in w]
        return bausteine, worte, offen

    def text(self, t):
        """Prüft einen Text. Liefert (Fehlerliste, Bericht, fertiger Text für die App)."""
        fehler, regeln = [], ARTEN.get(t.get('art'))
        if not regeln:
            return [f'unbekannte Art {t.get("art")!r}'], '', None
        if not re.fullmatch(r'[\w-]+', t.get('id', '')):
            fehler.append('id fehlt oder enthält andere Zeichen als Buchstaben, Ziffern, _ und -')

        # Angaben zu neuen Wörtern: aus dem Entwurf oder, bei null, aus der Akte
        neu = {}
        for wort, angabe in t.get('neu', {}).items():
            if angabe is None and wort in self.akte:
                a = self.akte[wort]
                angabe = [a['py'], a.get('de', ''), a.get('en', '')]
            if not angabe or not angabe[0] or not (angabe[1] or angabe[2]):
                fehler.append(f'{wort}: Pinyin oder Bedeutung fehlt')
                continue
            if wort in self.geuebt:
                fehler.append(f'{wort} ist schon geübt und darf nicht als neu gelten')
            neu[wort] = angabe
        namen = t.get('namen', {})

        erlaubt = self.geuebt | set(self.grammatik) | set(neu) | set(namen)
        pinyin = {**{w: a[0] for w, a in self.grammatik.items()}, **{w: self.akte[w]['py'] for w in self.geuebt},
                  **{w: a[0] for w, a in neu.items()}, **{w: a[0] for w, a in namen.items()}}

        # Zeile für Zeile prüfen
        zeilen, alle, gesehen, offen = [], [], set(), set()
        for nr, z in enumerate(t['zeilen'], 1):
            sprecher, chinesisch, deutsch = z if len(z) == 3 else ('', *z)
            bausteine, worte, o = self.zeile(chinesisch, erlaubt, pinyin)
            erstmals = {w for w in worte if w in neu} - gesehen
            if len(erstmals) > regeln['je_zeile']:
                fehler.append(f'Zeile {nr} führt {len(erstmals)} neue Wörter ein ({" ".join(sorted(erstmals))}), erlaubt: {regeln["je_zeile"]}')
            if not deutsch.strip():
                fehler.append(f'Zeile {nr} hat keine Übersetzung')
            gesehen |= erstmals
            offen |= o
            alle += worte
            zeilen.append({'z': bausteine, 'de': deutsch, **({'s': sprecher} if sprecher else {})})
        titel, titelworte, o = self.zeile(t['titel'], erlaubt, pinyin)
        offen |= o

        # Regeln für den ganzen Text
        unbekannt = sorted({w for w in alle + titelworte if w not in erlaubt})
        if unbekannt:
            fehler.append('unbekannte Wörter: ' + ' '.join(unbekannt))
        fremd = sorted({c for z in t['zeilen'] for c in z[-2] if not HANZI.match(c) and c not in SATZZEICHEN})
        if fremd:
            fehler.append('unerwartete Zeichen: ' + ' '.join(fremd))
        fehlt = sorted({c for w in alle for c in w} - self.zeichen)
        if fehlt:
            fehler.append('nicht im Wörterbuch (Langzeichen?): ' + ' '.join(fehlt))
        ungeprueft = sorted(offen - set(t.get('geprueft', [])))
        if ungeprueft:
            fehler.append('Zusammensetzungen prüfen: ' + ', '.join(
                f'{w} ({(self.lexikon[w][0][1] or self.lexikon[w][0][2])[:40]})' for w in ungeprueft))
        if len(self.geuebt) < regeln['ab']:
            fehler.append(f'{t["art"]} erst ab {regeln["ab"]} geübten Wörtern, du hast {len(self.geuebt)}')
        grenze = min(regeln['neu'], len(alle) // regeln['worte_je_neu']) if 'worte_je_neu' in regeln else regeln['neu']
        if len(gesehen) > grenze:
            fehler.append(f'{len(gesehen)} neue Wörter, erlaubt: {grenze}')
        for wort in sorted((set(neu) - gesehen) | {n for n in namen if n not in alle}):
            fehler.append(f'{wort} ist angegeben, kommt aber nicht vor')
        if len(namen) > NAMEN_MAX:
            fehler.append(f'{len(namen)} Namen, erlaubt: {NAMEN_MAX}')

        # Glossar: alles, was die App nicht aus deiner Akte weiß
        benutzt = set(alle) | set(titelworte)
        glossar = {w: self.grammatik[w] for w in self.grammatik if w in benutzt and w not in self.geuebt}
        glossar.update(neu)
        glossar.update({n: [a[0], a[1], a[2] if len(a) > 2 else ''] for n, a in namen.items()})
        fertig = {'id': t.get('id'), 'art': t['art'], 'titel': titel, 'titel_de': t['titel_de'], 'zeilen': zeilen,
                  'worte': len(alle), 'neu': [w for w in neu if w in gesehen], 'namen': list(namen), 'glossar': glossar}
        anteil = 1 - len(gesehen) / max(1, len(alle))
        bericht = (f'{len(alle)} Wörter, neu: {" ".join(fertig["neu"]) or "keine"}, übrige: {anteil:.0%}, '
                   f'wackelige Wörter: {" ".join(sorted(self.wackelig & benutzt)) or "keine"}')
        return fehler, bericht, fertig


def ueberblick(p):
    n = len(p.geuebt)
    stufe = [a for a, r in ARTEN.items() if n >= r['ab']]
    ungeuebt = [w for w in p.akte if w not in p.geuebt]
    print(f'{len(p.akte)} Wörter in der Akte, davon {n} geübt. Möglich: {", ".join(stufe)}')
    print('geübt und sicher:', ' '.join(sorted(p.geuebt - p.wackelig)) or 'keine')
    print('geübt, aber wackelig (bevorzugen):', ' '.join(sorted(p.wackelig)) or 'keine')
    print('eingetragen, noch nicht geübt (zählen als neu):', ' '.join(ungeuebt) or 'keine')


def main(argumente):
    if len(argumente) not in (1, 3):
        sys.exit(__doc__)
    p = Pruefer(*lies_akte(argumente[0]))
    ueberblick(p)
    if len(argumente) == 1:
        return
    texte, fertig, gut = lies(argumente[1])['texte'], [], True
    if len({t.get('id') for t in texte}) != len(texte):
        sys.exit('Zwei Texte haben dieselbe id.')
    for t in texte:
        fehler, bericht, f = p.text(t)
        print(f'\n{"ABGELEHNT" if fehler else "bestanden"}  {t.get("id")}  {t.get("titel")}  {bericht}')
        for x in fehler:
            print('   -', x)
        gut = gut and not fehler
        fertig.append(f)
    if not gut:
        sys.exit('\nNichts geschrieben: Erst müssen alle Texte bestehen.')
    ziel = pathlib.Path(argumente[2]).resolve()
    if APP in ziel.parents:
        sys.exit('\nNichts geschrieben: Texte verraten deinen Wortschatz und gehören nicht in das öffentliche Repository.')
    ziel.write_text(json.dumps({'app': 'hanzi-akte-texte', 'v': 1, 'am': datetime.now(ZONE).isoformat(timespec='seconds'),
                                'texte': fertig}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'\n{len(fertig)} Texte geschrieben: {ziel}')


if __name__ == '__main__':
    main(sys.argv[1:])
