# Hanzi-Akte

Persönliche Akte über chinesische Radikale, mit Vokabelheft und Trainer (Lesen, Schreiben, Töne, Radikale).
Läuft auf Mac und iPhone als Web-App, auch ohne Internet.

## 1. App veröffentlichen (einmal)

1. Diesen Ordner auf GitHub hochladen.
   - **GitHub Desktop:** *File > Add Local Repository*, diesen Ordner wählen, dann *Publish repository*. Den Haken bei *Keep this code private* entfernen.
   - **Terminal:** auf GitHub ein leeres öffentliches Repository `hanzi-akte` anlegen, dann hier:
     ```sh
     git remote add origin https://github.com/DEINNAME/hanzi-akte.git
     git push -u origin main
     ```
2. Auf GitHub im Repository: *Settings > Pages*. Bei *Source* „Deploy from a branch“, bei *Branch* `main` und `/ (root)` wählen, dann *Save*.
3. Nach etwa ein bis zwei Minuten läuft die App unter `https://DEINNAME.github.io/hanzi-akte/`.

GitHub Pages braucht im kostenlosen Tarif ein öffentliches Repository. Öffentlich ist nur der Code der App, nie dein Lernstand.

## 2. Aufs iPhone

1. Die Adresse in **Safari** öffnen.
2. *Teilen > Zum Home-Bildschirm*, „Als Web-App öffnen“ eingeschaltet lassen, *Hinzufügen*.
3. Die App **über das neue Symbol** öffnen und erst dort Wörter eintragen. Safari und das Symbol speichern getrennt.
4. Mit WLAN geöffnet lassen, bis die Ladeanzeige verschwindet (etwa 40 MB). Unter *Einstellungen* steht dann „Alles liegt auf diesem Gerät“.

Auf dem Mac geht dasselbe in Safari mit *Ablage > Zum Dock hinzufügen*, oder du nutzt die Seite einfach im Browser.

## 3. Abgleich zwischen den Geräten (einmal)

1. Auf GitHub ein zweites, **privates** Repository anlegen, zum Beispiel `hanzi-akte-daten`. Es darf leer sein.
2. Einen Zugangsschlüssel erstellen: <https://github.com/settings/personal-access-tokens/new>
   - *Expiration:* zum Beispiel ein Jahr. Danach brauchst du einen neuen.
   - *Repository access:* „Only select repositories“, nur `hanzi-akte-daten`.
   - *Permissions > Repository permissions > Contents:* „Read and write“.
   - *Generate token* und den Schlüssel kopieren. GitHub zeigt ihn nur einmal.
3. In der App auf **jedem** Gerät: *Einstellungen > Abgleich*, Repository als `DEINNAME/hanzi-akte-daten` und den Schlüssel eintragen, *Verbinden*.

Die App gleicht beim Öffnen, nach jeder Übung und kurz nach Änderungen ab. Ohne Netz wartet sie, bis wieder eine Verbindung da ist.
Haben beide Geräte offline etwas geändert, bleibt beides erhalten. Nur wenn dasselbe Feld betroffen ist, gilt die spätere Änderung.

**Zum Schlüssel:** Er liegt nur auf deinen Geräten und wird nur an `api.github.com` geschickt. Er gehört nie in dieses Repository.
Andere Seiten unter `DEINNAME.github.io` könnten den Browser-Speicher mitlesen. Veröffentliche dort also nichts, dem du nicht vertraust.
Geht ein Gerät verloren, lösche den Schlüssel auf GitHub.

## 4. Lesetexte

Die Texte liegen im **privaten** Repository im Ordner `texte/`, eine Datei pro Lieferung. Dieses öffentliche Repository enthält nie Texte,
denn sie verraten deinen Wortschatz. Neue Datei hochladen: im privaten Repository *Add file > Upload files*, dabei muss sie im Ordner `texte` landen.
Nach dem nächsten Abgleich steht sie in der App unter *Texte*, auch ohne Internet.

Jeder Text muss vorher durch das Prüfskript. Es zerlegt ihn in Wörter, vergleicht sie mit deiner Akte und lehnt ihn ab, wenn zu viel unbekannt ist:

```sh
python3 werkzeug/texte_pruefen.py AKTE.json                             # Überblick: geübte, wackelige und neue Wörter
python3 werkzeug/texte_pruefen.py AKTE.json ENTWURF.json AUSGABE.json   # prüfen und schreiben
```

Aufbau des Entwurfs und alle Grenzen stehen am Anfang des Skripts, die Grammatikwörter in `werkzeug/grammatik.json`.

## Etwas an der App ändern

Nach jeder Änderung einmal ausführen, sonst merken die installierten Apps nichts davon:

```sh
python3 werkzeug/version.py
```

Danach committen und pushen. Die App meldet beim nächsten Öffnen „Eine neue Version ist da“.
Lokal testen: `python3 -m http.server` in diesem Ordner, dann <http://localhost:8000>.

| Datei | Inhalt |
|---|---|
| `index.html` | Grundgerüst und Aussehen |
| `js/core.js` | Pinyin, Wiederholung (FSRS), Kartenauswahl |
| `js/daten.js` | Zugriff auf Wörterbuch und Strichdaten |
| `js/suche.js` | Suche nach Schriftzeichen, Pinyin, Deutsch, Englisch. Suchliste: `werkzeug/suche_voll.py` erzeugt `data/suche_voll.json` |
| `js/store.js` | Speicher auf dem Gerät und Abgleich mit GitHub |
| `js/offline.js`, `sw.js` | Offline-Betrieb und Aktualisierung |
| `js/app.js` | Akte, Wörter, Nachschlagen, Einstellungen |
| `js/trainer.js` | Trainer und Schreibfeld |
| `js/texte.js` | Lesetexte: Liste, Lesen, Nachschlagen |
| `data/` | Radikale, Vorrat, Wörterbuch (`lex/`), Striche (`str/`) |

Quellen und Lizenzen stehen in [LIZENZEN.md](LIZENZEN.md).
