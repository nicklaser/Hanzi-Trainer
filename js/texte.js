// Lesetexte: Liste, Lesen, Nachschlagen durch Antippen oder Markieren.
// Die Texte liegen im privaten Daten-Repository im Ordner texte/ (eine Datei pro Lieferung). Die App liest sie nur,
// schreibt dort nie, und behält sie für unterwegs auf dem Gerät. Geprüft und erzeugt werden sie mit werkzeug/texte_pruefen.py.
//
// Im Lernstand (akte.json) stehen nur zwei Dinge, beide in Formen, die auch ältere App-Versionen annehmen:
//   cfg/lesen      { Text-ID: Tag, an dem du ihn gelesen hast }
//   words/….nach   Zeitpunkt, zu dem du ein geübtes Wort beim Lesen nachgeschlagen hast (siehe Core.vorgezogen)
const Texte = (() => {
  const { esc, han, dayStr, dayDe } = Core, $ = id => document.getElementById(id);
  const ART = { saetze: 'Sätze', dialog: 'Dialog', kurztext: 'Kurzer Text', text: 'Text' };
  const KAPITEL = 'Lesetexte';   // unter diesem Kapitel stehen Wörter, die du aus einem Text übernimmst
  const NACH_MAX = 5;            // höchstens so viele Wörter pro Text und Tag früher wiederholen
  const MARK_MAX = 12;           // so viele Zeichen lassen sich auf einmal nachschlagen

  let dateien = {};              // Dateiname -> { sha, texte }, liegt in IndexedDB unter meta/texte
  let fehler = '';               // Grund, falls neue Texte nicht geladen werden konnten
  // Zustand der Ansicht. Pinyin und Übersetzung sind bei jedem Öffnen wieder verdeckt.
  let offen = null, pinyin = false, deutsch = new Set(), tafel = null;
  // Markierte Stelle {z, a, b}: in Zeile z ("t" ist der Titel) vom a-ten bis zum b-ten Schriftzeichen. Satzzeichen zählen nicht mit.
  let mark = null;

  // ---- Bestand
  const alle = () => Object.keys(dateien).sort().reverse().flatMap(n => dateien[n].texte);
  const finde = id => alle().find(t => t.id === id);
  const gelesen = id => (Store.get('cfg', 'lesen') || {})[id] || '';
  const merke = (id, tag) => Store.get('cfg', 'lesen') ? Store.up('cfg', 'lesen', { [id]: tag }) : Store.set('cfg', 'lesen', { [id]: tag });

  // Nur Dateien annehmen, die genau so aussehen, wie das Prüfskript sie schreibt.
  const gueltig = d => d?.app === 'hanzi-akte-texte' && d.v === 1 && Array.isArray(d.texte) && d.texte.every(t =>
    /^[\w-]+$/.test(t.id || '') && Array.isArray(t.titel) && Array.isArray(t.zeilen) && t.zeilen.every(z => Array.isArray(z.z)) && t.glossar && typeof t.glossar === 'object');

  // Nach jedem gelungenen Abgleich: Ordner auflisten und nur neue oder geänderte Dateien holen.
  // Ein Fehler hier stört den Abgleich des Lernstands nicht. Vorhandene Texte bleiben dann einfach stehen.
  const holen = async () => {
    try {
      const liste = await Sync.lies('texte') || [], neu = {}; let anders = false, schlecht = '';
      for (const f of liste) {
        if (f.type !== 'file' || !/\.json$/i.test(f.name)) continue;
        if (dateien[f.name]?.sha === f.sha) { neu[f.name] = dateien[f.name]; continue; }
        const d = await Sync.lies('texte/' + encodeURIComponent(f.name)).catch(e => { if (e.s === 0) throw e; return null; });
        if (gueltig(d)) { neu[f.name] = { sha: f.sha, texte: d.texte }; anders = true; }
        else { schlecht = d?.v > 1 ? `${f.name} braucht eine neuere App-Version.` : `${f.name} ist keine gültige Textdatei.`; if (dateien[f.name]) neu[f.name] = dateien[f.name]; }
      }
      if (Object.keys(dateien).some(n => !neu[n])) anders = true;
      const andererFehler = fehler !== schlecht; fehler = schlecht;
      if (anders) { dateien = neu; await Store.setMeta('texte', { dateien }); }
      if (anders || andererFehler) App.render();
    } catch (e) { if (e.s !== 0) { fehler = 'Neue Texte konnten nicht geladen werden. ' + (e.s ? e.message : ''); } }
  };
  const start = async () => { dateien = (await Store.meta('texte').catch(() => null))?.dateien || {}; Sync.danach = holen; };

  // ---- Wörter
  const inAkte = (w, py) => App.W.find(x => x.w === w && (!py || Core.flat(x.py) === Core.flat(py)));
  // Neu ist, was die Lieferung als neu kennzeichnet, solange du es noch nicht geübt hast.
  const istNeu = (t, w) => { if (!t.neu.includes(w)) return false; const a = inAkte(w); return !(a && Core.geuebt(a.srs?.r)); };

  // Ein geübtes Wort nachzuschlagen heißt: Es sitzt nicht ganz. Es kommt am nächsten Tag wieder, zählt aber nie als Fehler.
  const vormerken = a => {
    if (!App.cfg().nachs || !a || a.srs?.r?.st !== 2 || !offen) return false;
    if (a.nach > a.srs.r.lr && dayStr(a.nach) === dayStr()) return true;           // heute schon vorgemerkt
    if (Core.vorgezogen(a.srs.r, Date.now()) === a.srs.r) return false;            // kommt ohnehin spätestens morgen
    const t = finde(offen), drin = new Set(t.zeilen.flatMap(z => z.z).filter(Array.isArray).map(x => x[0]));
    if (App.W.filter(x => drin.has(x.w) && x.nach && dayStr(x.nach) === dayStr()).length >= NACH_MAX) return false;
    return Store.up('words', a.id, { nach: Date.now() });
  };

  // ---- Liste
  const zeileListe = t => {
    const g = gelesen(t.id), n = t.neu.filter(w => istNeu(t, w)).length;
    return `<button class="ltext" data-l="auf" data-x="${esc(t.id)}"><span class="h">${t.titel.map(x => esc(Array.isArray(x) ? x[0] : x)).join('')}</span><span class="kl mut">${ART[t.art] || 'Text'} · ${t.worte} Wörter${n ? ` · ${n} neu` : ''}${g ? ` · gelesen am ${dayDe(g)}` : ''}</span></button>`;
  };
  const vListe = () => {
    const a = alle(), neu = a.filter(t => !gelesen(t.id)), alt = a.filter(t => gelesen(t.id)), n = App.W.filter(w => Core.geuebt(w.srs?.r)).length;
    const hinweis = fehler ? `<p class="hinweis" style="margin-bottom:16px">${esc(fehler)}</p>` : '';
    if (!a.length) return `<div class="titel"><h1>Lesetexte</h1></div>${hinweis}<div class="leer"><span class="h">读</span><h2>Noch keine Texte</h2><p style="max-width:48ch">${Sync.repo ? `Neue Texte kommen in den Ordner <b>texte</b> in deinem Repository ${esc(Sync.repo)}. Nach dem nächsten Abgleich stehen sie hier, auch ohne Internet.` : 'Texte kommen über den Abgleich auf dieses Gerät. Richte ihn zuerst in den Einstellungen ein.'}</p>${Sync.repo ? '<button class="b" data-a="syncjetzt">Jetzt abgleichen</button>' : '<button class="b" data-a="einst">Einstellungen öffnen</button>'}</div>`;
    return `<div class="titel"><div><h1>Lesetexte</h1><p class="mut">${n} ${n === 1 ? 'geübtes Wort' : 'geübte Wörter'} in deiner Akte</p></div></div>${hinweis}
      ${neu.length ? `<section class="abschnitt"><h2>Noch nicht gelesen</h2><div class="ltexte">${neu.map(zeileListe).join('')}</div></section>` : '<p class="karte">Du hast alle Texte gelesen.</p>'}
      ${alt.length ? `<section class="abschnitt" style="margin-top:28px"><h2>Gelesen</h2><div class="ltexte">${alt.map(zeileListe).join('')}</div></section>` : ''}`;
  };

  // ---- Lesen
  // Wörter und Satzzeichen so gruppieren, dass kein Satzzeichen allein am Zeilenanfang steht.
  // Jedes Schriftzeichen steckt in einem eigenen .lc, damit es sich einzeln markieren lässt. Das Pinyin setzt die Formatvorlage aus data-y darüber.
  const bausteine = (t, z) => {
    const gruppen = []; let vor = '';
    for (const x of z) {
      if (Array.isArray(x)) {
        const [w, py] = x, neu = istNeu(t, w);
        gruppen.push(`${vor}<span class="lw${neu ? ' neu' : ''}" role="button" tabindex="0" data-l="wort" data-x="${esc(w)}" data-y="${esc(py)}">${[...w].map(c => `<span class="lc">${esc(c)}</span>`).join('')}</span>`); vor = '';
      } else {
        const m = x.match(/^([，。！？、：；”’）》…—\s]*)(.*)$/s);
        if (gruppen.length) gruppen[gruppen.length - 1] += esc(m[1]); else vor += esc(m[1]);
        vor += esc(m[2]);
      }
    }
    if (vor && gruppen.length) gruppen[gruppen.length - 1] += vor;
    return gruppen.map(g => `<span class="lg">${g}</span>`).join('<wbr>'); // <wbr>: nur zwischen den Gruppen umbrechen
  };
  const vText = t => {
    const g = gelesen(t.id), auf = deutsch.size === t.zeilen.length, neu = t.neu.some(w => istNeu(t, w));
    return `<div class="lseite"><button class="b s" data-l="zu" style="margin-bottom:12px">Alle Texte</button>
      <article class="blatt lblatt ${pinyin ? 'mitpy' : ''}" id="lesetext"><div class="bkopf" style="display:block"><h2 class="h" data-z="t" style="line-height:1.5">${bausteine(t, t.titel)}</h2>${auf ? `<p>${esc(t.titel_de)}</p>` : ''}<p class="kl mut" style="margin-top:4px">${ART[t.art] || 'Text'} · ${t.worte} Wörter${g ? ` · gelesen am ${dayDe(g)}` : ''}</p>
        <div class="reihe" style="margin-top:12px"><button class="chip" data-l="pinyin" aria-pressed="${pinyin}">Pinyin zeigen</button><button class="chip" data-l="deutsch" aria-pressed="${auf}">Übersetzung zeigen</button></div></div>
        <div class="lzeilen">${t.zeilen.map((z, i) => `<div class="lzeile"><div class="h" data-z="${i}">${z.s ? `<span class="lsp">${esc(z.s)}</span>` : ''}${bausteine(t, z.z)}</div><button class="chip" data-l="zeile" data-x="${i}" aria-pressed="${deutsch.has(i)}" aria-label="Übersetzung von Zeile ${i + 1}">DE</button>${deutsch.has(i) ? `<p class="lde">${esc(z.de)}</p>` : ''}</div>`).join('')}</div>
        <div><p class="kl mut">Tippe auf ein Wort, um es nachzuschlagen. Für einzelne Zeichen halte eines kurz gedrückt und zieh bei Bedarf weiter. Ein Rahmen zeigt dann das ganze Wort. Tippe darauf, um es auszuwählen.${neu ? ' Farbig unterlegte Wörter sind neu für dich.' : ''}</p>
        <button class="b ${g ? '' : 'v'}" style="margin-top:14px" data-l="gelesen">${g ? 'Wieder als ungelesen markieren' : 'Als gelesen markieren'}</button></div></article></div>`;
  };
  const ansicht = () => { const t = offen && finde(offen); if (!t) { offen = null; tafel = null; mark = null; } setTimeout(tafelZeigen); return t ? vText(t) : vListe(); };

  // ---- Markierung
  // Eigene Markierung statt der des Browsers: Die blaue Auswahl von iOS lässt sich nicht gestalten und kennt keine Wörter.
  const zeichenIn = z => [...document.querySelectorAll(`#lesetext [data-z="${z}"] .lc`)];
  // Was steckt in einer Markierung? drin: ihre Zeichen, teil: Wörter, von denen nur ein Teil markiert ist.
  const inhalt = m => {
    const alleZ = m ? zeichenIn(m.z) : [], drin = alleZ.slice(m?.a, m ? m.b + 1 : 0), worte = [...new Set(drin.map(c => c.parentNode))];
    return { alleZ, drin, worte, teil: worte.filter(w => [...w.children].some(c => !drin.includes(c))) };
  };
  const ganzes = wort => { const z = wort.closest('[data-z]').dataset.z, l = zeichenIn(z), a = l.indexOf(wort.firstElementChild); return { z, a, b: a + wort.children.length - 1 }; };
  // Pinyin der markierten Zeichen aus dem Text, damit bei mehreren Lesungen die richtige erscheint. Leer, wenn nicht eindeutig.
  const pinyinVon = i => {
    const o = []; for (const w of i.worte) { const s = w.dataset.y.split(' '); if (s.length !== w.children.length) { if (i.teil.includes(w)) return ''; o.push(w.dataset.y); } else o.push(...s.filter((_, k) => i.drin.includes(w.children[k]))); }
    return o.join(' ');
  };
  const zeichne = (m = mark) => {
    document.querySelectorAll('#lesetext .m, #lesetext .teil').forEach(x => x.classList.remove('m', 'm1', 'm2', 'teil'));
    const i = inhalt(m); if (!i.drin.length) return;
    i.drin.forEach(c => c.classList.add('m')); i.drin[0].classList.add('m1'); i.drin.at(-1).classList.add('m2'); i.teil.forEach(w => w.classList.add('teil'));
  };
  const markiere = async m => {
    const i = inhalt(m); if (!i.drin.length) return; mark = m; zeichne();
    await nachschlagen(i.drin.map(c => c.textContent).join(''), pinyinVon(i));
    // So weit rollen, dass die Tafel die Stelle nicht verdeckt (Ränder dafür: scroll-padding in index.html).
    if (mark === m) inhalt(m).drin.at(-1)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  // ---- Tafel am unteren Rand: Pinyin, Bedeutung, Radikale
  // Liefert die möglichen Lesungen [{w, py, de, en, ex, art}] einer markierten oder angetippten Stelle.
  const lesungen = async (t, w, py) => {
    const a = inAkte(w, py), h = t.neu.includes(w) && t.glossar[w]?.[1]; if (a) return [{ w, py: a.py, de: a.de, en: a.en, a, hier: h && h !== a.de ? h : '' }]; // hier: Bedeutung in diesem Text
    const les = await Daten.wort(w).catch(() => null), g = Object.hasOwn(t.glossar, w) ? t.glossar[w] : null;
    if (g && (!py || Core.flat(g[0]) === Core.flat(py))) { const l = les?.find(x => Core.flat(x[0]) === Core.flat(g[0])); return [{ w, py: g[0], de: g[1], en: g[2], ex: l?.[3] || 0, name: (t.namen || []).includes(w), gr: !t.neu.includes(w) && !(t.namen || []).includes(w) }]; }
    if (!les) throw Error('Wörterbuch fehlt');
    const passt = py ? les.filter(x => x[0] === py) : les;
    return (passt.length ? passt : les).slice(0, 3).map(x => ({ w, py: x[0], de: x[1], en: x[2], ex: x[3] || 0 }));
  };
  // Steht eine markierte Stelle nicht als Ganzes im Wörterbuch: in die längsten bekannten Teile zerlegen.
  const teile = async s => { const o = []; for (let i = 0; i < s.length;) { let n = Math.min(8, s.length - i); while (n > 1 && !(await Daten.wort(s.slice(i, i + n)).catch(() => [])).length) n--; o.push(s.slice(i, i + n)); i += n; } return o; };
  const radikale = async w => (await Promise.all([...new Set(han(w))].map(async c => { const z = App.Z.get(c) || await Daten.zeichen(c).catch(() => null); return z?.n ? `<button class="zch" data-a="zeichen" data-x="${c}"><span class="h">${c}</span><span><b><span class="h">${App.rad(z.n).g}</span> ${esc(App.rad(z.n).de)}</b><br><span class="kl mut">${App.POS[z.pos]}${App.akte(z.n) ? '' : ', noch nicht in deiner Akte'}</span></span>${App.schema(z.pos)}</button>` : ''; }))).join('');

  let lauf = 0; // verhindert, dass eine langsame ältere Abfrage eine neuere überschreibt
  const nachschlagen = async (w, py = '') => {
    const t = finde(offen), nr = ++lauf; if (!t) return;
    const m = inhalt(mark), kopf = `<button class="b s" data-l="tafelzu" style="margin-left:auto">Schließen</button>`;
    // Ist nur ein Teil eines Wortes markiert, bietet auch die Tafel das ganze Wort an.
    const teil = m.teil.length ? `<div class="reihe"><span class="kl mut">Teil von</span>${m.teil.map(x => `<button class="chip lganz" data-l="ganz" data-x="${m.alleZ.indexOf(x.firstElementChild)}"><span class="h">${esc(x.dataset.x)}</span> ${esc(x.dataset.y)}</button>`).join('')}</div>` : '';
    const setze = html => { if (nr !== lauf) return; tafel = { w, py, html }; tafelZeigen(); };
    if ([...w].length > MARK_MAX) return setze(`<div class="reihe"><p>Markiere höchstens ${MARK_MAX} Zeichen.</p>${kopf}</div>`);
    try {
      const l = await lesungen(t, w, py);
      if (!l.length) {
        const s = await teile(w);
        const zeilen = await Promise.all(s.map(async x => { const y = (await lesungen(t, x, ''))[0]; return `<button class="treff" data-l="wort" data-x="${esc(x)}" data-y="${esc(y?.py || '')}"><span class="h">${esc(x)}</span><span><b style="color:var(--blau)">${esc(y?.py || '')}</b><br>${esc(y?.de || y?.en || 'Nicht im Wörterbuch')}</span><span></span></button>`; }));
        return setze(`<div class="reihe"><span class="h ltw">${esc(w)}</span>${kopf}</div>${teil}${s.length > 1 ? '<p class="kl mut">Steht nicht als ein Wort im Wörterbuch. Die Teile:</p>' : ''}${zeilen.join('')}`);
      }
      const a = l[0].a, frueher = a ? vormerken(a) : false, r = await radikale(w);
      const stand = l[0].name ? 'Eigenname' : l[0].gr ? 'Grammatikwort' : a ? `In deiner Akte, ${Core.geuebt(a.srs?.r) ? 'geübt' : 'noch nicht geübt'}` : 'Nicht in deiner Akte';
      setze(`<div class="reihe"><span class="h ltw">${esc(w)}</span><button class="b s" data-a="sprich" data-x="${esc(w)}">Anhören</button>${kopf}</div>${teil}
        ${l.map((x, i) => `<div class="ltl"><p><b style="color:var(--blau)">${esc(x.py)}</b> ${esc(x.de || x.en)}${x.de && x.en ? `<br><span class="kl mut">${esc(x.en)}</span>` : ''}</p>${a || x.name ? '' : `<button class="b s v" data-l="neu" data-x="${i}">In meine Wörter</button>`}</div>`).join('')}
        ${l[0].hier ? `<p>Hier im Text: <b>${esc(l[0].hier)}</b></p>` : ''}
        <div class="reihe"><span class="chip">${stand}</span>${a ? `<button class="chip" data-a="wort" data-x="${esc(a.id)}">Zum Wort</button>` : ''}${frueher ? `<span class="kl mut">Kommt morgen in der Übung wieder.</span><button class="chip" data-l="nichtfrueher" data-x="${esc(a.id)}">Nicht nötig</button>` : ''}</div><div class="ltr">${r}</div>`);
      if (nr === lauf) tafel.l = l;
    } catch (e) { setze(`<div class="reihe"><p>Das Wörterbuch ist noch nicht auf diesem Gerät. Öffne die App einmal mit Internet.</p>${kopf}</div>`); }
  };
  function tafelZeigen() {
    const el = $('lesetafel'), da = !!(tafel && $('lesetext')); el.hidden = !da; document.body.toggleAttribute('data-tafel', da);
    if (da && el.dataset.h !== tafel.html) { el.innerHTML = el.dataset.h = tafel.html; el.scrollTop = 0; }
    if (!da) { el.innerHTML = ''; delete el.dataset.h; }
    document.querySelectorAll('#lesetext .lw').forEach(x => x.classList.toggle('an', da && x.dataset.x === tafel.w));
    zeichne(da ? mark : null);
  }
  const tafelZu = () => { lauf++; tafel = null; mark = null; tafelZeigen(); };

  // Ein Tipp nimmt das Wort auf. Seine Radikale nimmst du wie immer selbst auf, die App erinnert dich in der Akte daran.
  const aufnehmen = async (x, b) => {
    const e = tafel?.l?.[+x]; if (!e || inAkte(e.w, e.py)) return; b.disabled = true;
    const ch = await App.chBauen(e.w, e.py);
    if (inAkte(e.w, e.py) || !App.eintragen([{ w: e.w, py: e.py, de: e.de, en: e.en, ex: e.ex, kap: KAPITEL, ch }])) { b.disabled = false; return; }
    App.rechne(); const n = new Set(ch.map(y => y[1]).filter(r => r && !App.akte(r) && !Store.get('rads', r)?.skip)).size;
    App.toast(`${e.w} ist eingetragen.${n ? ` ${n === 1 ? 'Ein neues Radikal wartet' : n + ' neue Radikale warten'} in deiner Akte.` : ''}`);
    App.render(true); nachschlagen(e.w, e.py);
  };

  // ---- Bedienung
  const L = {
    auf: x => { offen = x; pinyin = false; deutsch = new Set(); tafelZu(); App.render(true); scrollTo(0, 0); },
    zu: () => { offen = null; tafelZu(); App.render(true); scrollTo(0, 0); },
    pinyin: () => { pinyin = !pinyin; App.render(true); },
    deutsch: () => { const n = finde(offen).zeilen.length; deutsch = deutsch.size === n ? new Set() : new Set(Array(n).keys()); App.render(true); },
    zeile: x => { deutsch.has(+x) ? deutsch.delete(+x) : deutsch.add(+x); App.render(true); },
    gelesen: () => { const g = gelesen(offen); if (!merke(offen, g ? null : dayStr())) return; if (g) App.render(true); else { L.zu(); App.toast('Als gelesen markiert.'); } },
    wort: (x, y, b) => {
      if (b.classList.contains('lw')) return markiere(ganzes(b));                                        // Wort im Text
      const n = inhalt(mark).drin.map(c => c.textContent).join('').indexOf(x);                            // Teil aus der Tafel
      return n < 0 ? nachschlagen(x, y) : markiere({ z: mark.z, a: mark.a + n, b: mark.a + n + x.length - 1 });
    },
    ganz: x => { const c = mark && zeichenIn(mark.z)[+x]; if (c) markiere(ganzes(c.parentNode)); },
    tafelzu: () => tafelZu(), neu: (x, y, b) => aufnehmen(x, b),
    nichtfrueher: (x, y, b) => { if (Store.up('words', x, { nach: null })) { b.previousElementSibling.remove(); b.remove(); tafel.html = $('lesetafel').dataset.h = $('lesetafel').innerHTML; } },
  };
  // Markieren: mit dem Finger ein Zeichen kurz halten oder waagerecht wischen, mit der Maus ziehen. Senkrechtes Wischen rollt weiter die Seite.
  const HALTEN = 350;                         // Millisekunden, ab denen ein ruhender Finger markiert
  let zug = null, geradeMarkiert = false;     // zug: laufende Geste { id, z, a, b, x, y, maus, an, uhr }
  const nahe = (z, x, y) => {                 // Nummer des Schriftzeichens, das dem Punkt am nächsten liegt, bevorzugt in derselben Textzeile
    let n = 0, d = Infinity;
    zeichenIn(z).forEach((c, i) => { const r = c.getBoundingClientRect(), e = Math.max(r.left - x, 0, x - r.right) + 3 * Math.max(r.top - y, 0, y - r.bottom); if (e < d) { d = e; n = i; } });
    return n;
  };
  const stelle = () => ({ z: zug.z, a: Math.min(zug.a, zug.b), b: Math.max(zug.a, zug.b) });
  const zugEnde = () => { clearTimeout(zug?.uhr); const war = zug?.an; zug = null; return war; };
  document.addEventListener('pointerdown', e => {
    geradeMarkiert = false; if (zug) { if (zugEnde()) zeichne(); return; }                                 // zweiter Finger: abbrechen
    const k = e.target.closest?.('.lg')?.closest('#lesetext [data-z]'); if (!k || !e.isPrimary || e.button) return;
    const a = nahe(k.dataset.z, e.clientX, e.clientY);
    zug = { id: e.pointerId, z: k.dataset.z, a, b: a, x: e.clientX, y: e.clientY, maus: e.pointerType === 'mouse', an: false };
    if (!zug.maus) zug.uhr = setTimeout(() => { if (zug) { zug.an = true; zeichne(stelle()); } }, HALTEN);
  });
  document.addEventListener('pointermove', e => {
    if (!zug || e.pointerId !== zug.id) return;
    if (!zug.an) {
      const dx = Math.abs(e.clientX - zug.x), dy = Math.abs(e.clientY - zug.y);
      if (zug.maus ? dx + dy > 4 : dx > 10 && dx > 1.5 * dy) { clearTimeout(zug.uhr); zug.an = true; }
      else { if (!zug.maus && dx + dy > 12) zugEnde(); return; }                                           // der Finger rollt die Seite
    }
    zug.b = nahe(zug.z, e.clientX, e.clientY); zeichne(stelle());
  });
  document.addEventListener('pointerup', e => { if (!zug || e.pointerId !== zug.id) return; const m = stelle(); if (zugEnde()) { geradeMarkiert = true; markiere(m); } });
  document.addEventListener('pointercancel', () => { if (zugEnde()) zeichne(); });
  $('main').addEventListener('touchmove', e => { if (zug?.an && e.cancelable) e.preventDefault(); }, { passive: false }); // beim Markieren nicht rollen
  document.addEventListener('contextmenu', e => { if (zug && !zug.maus) e.preventDefault(); });
  // Kopieren geht weiter: Ohne andere Auswahl landet die markierte Stelle in der Zwischenablage.
  document.addEventListener('copy', e => { if (mark && tafel && getSelection().isCollapsed && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { e.clipboardData.setData('text/plain', tafel.w); e.preventDefault(); } });

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-l]'); if (!b || b.disabled || !L[b.dataset.l]) return;
    if (geradeMarkiert && b.classList.contains('lw')) { geradeMarkiert = false; return; }                   // gehört noch zum Markieren
    L[b.dataset.l](b.dataset.x, b.dataset.y, b);
  });
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('lw')) { e.preventDefault(); geradeMarkiert = false; e.target.click(); }
    else if (e.key === 'Escape' && tafel && !$('fenster').open) L.tafelzu();
  });

  return { start, ansicht, KAPITEL, zurListe: () => { offen = null; tafelZu(); }, verlassen: () => { if (tafel) tafelZu(); } };
})();
