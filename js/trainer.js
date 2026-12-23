// Trainer: Lesen, Schreiben, Hören/Töne, Radikale. Dazu das Schreibfeld im Zeichenfenster.
const Trainer = (() => {
  const { esc, han } = Core, $ = id => document.getElementById(id), el = () => $('trainer');
  const farbe = v => { const s = document.createElement('i'); s.style.color = `var(${v})`; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; };
  const RASTER = '<svg class="raster" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 0v100M0 50h100M0 0l100 100M100 0L0 100" stroke="var(--line)" stroke-width=".6" stroke-dasharray="2.500 2" fill="none"/></svg>';

  // Schreibfeld. Liefert null, wenn es für das Zeichen keine Strichdaten gibt.
  const feld = async (box, c, { umriss = false, zeigen = false } = {}) => {
    const d = await Daten.striche(c); if (!d || !box.isConnected) return null;
    box.innerHTML = RASTER + '<div></div>'; const g = box.clientWidth;
    const hw = HanziWriter.create(box.lastChild, c, { width: g, height: g, padding: g * .07, showOutline: umriss, showCharacter: zeigen, strokeColor: farbe('--ink'), radicalColor: farbe('--rot'), outlineColor: farbe('--line'), drawingColor: farbe('--blau'), highlightColor: farbe('--ocker'), drawingWidth: Math.max(10, g / 18), strokeAnimationSpeed: 1.2, delayBetweenStrokes: 160, charDataLoader: () => d });
    return { hw, n: d.strokes.length, rad: d.radStrokes };
  };

  // ---- Zeichenfenster
  let B = null;
  const zeichenBlatt = async (box, info, c) => {
    B = null; const f = await feld(box, c, { umriss: true, zeigen: true }).catch(() => null);
    if (!f) { box.innerHTML = `<span class="h" style="position:absolute;inset:0;display:grid;place-items:center;font-size:140px">${esc(c)}</span>`; info.textContent = 'Für dieses Zeichen gibt es keine Strichfolge.'; return; }
    const grund = `${f.n} ${f.n === 1 ? 'Strich' : 'Striche'}${f.rad ? ', Radikal farbig' : ''}`; info.textContent = grund; B = { ...f, box, info, c, i: 0, grund };
  };
  const blatt = {
    anim() { if (!B) return; B.i = 0; B.hw.cancelQuiz(); B.info.textContent = B.grund; B.hw.showOutline(); B.hw.animateCharacter(); },
    schritt() { if (!B) return; B.hw.cancelQuiz(); B.hw.showOutline(); if (B.i >= B.n) B.i = 0; if (!B.i) B.hw.hideCharacter({ duration: 0 }); B.hw.animateStroke(B.i++); B.info.textContent = `Strich ${B.i} von ${B.n}`; },
    async nach(umriss) {
      if (!B) return; const { box, info, c, grund } = B, f = await feld(box, c, { umriss }); if (!f) return; B = { ...f, box, info, c, i: 0, grund };
      info.textContent = umriss ? 'Zeichne die Striche in der richtigen Reihenfolge nach.' : 'Schreibe das Zeichen aus dem Kopf.';
      f.hw.quiz({ leniency: App.cfg().streng, showHintAfterMisses: 3, onComplete: r => { info.textContent = r.totalMistakes ? `Fertig, ${r.totalMistakes} ${r.totalMistakes === 1 ? 'Fehlversuch' : 'Fehlversuche'}.` : 'Fehlerlos geschrieben.'; } });
    },
  };

  // ---- Sitzung
  let S = null;
  const start = () => { const q = Core.mix(App.plan()); if (!q.length) return; lauf({ q, frei: false }); };
  const frei = ws => { if (!ws.length) { App.toast('Hier gibt es noch keine Wörter.'); return; } const a = [...ws]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } lauf({ q: a.map(w => ({ key: w.id + ':w', art: 'w', ref: w })), frei: true }); };
  const lauf = s => { S = { ...s, getan: 0, wdh: 0, spaeter: [], zurueck: null, los: Date.now(), k: null }; const t = el(); t.hidden = false; document.body.style.overflow = 'hidden'; t.innerHTML = `<div class="tkopf"><button class="b s" data-t2="ende">Beenden</button><div class="balken"><i id="tbar" style="width:0"></i></div><button class="b s" data-t2="undo" id="tundo" hidden>Rückgängig</button><span class="mut kl" id="tzahl"></span></div><div class="tmitte" id="tm"></div><div class="tfuss" id="tf"></div>`; weiter(); };
  const ende = () => { S = null; Sync.jetzt(); try { speechSynthesis.cancel(); } catch (e) { } el().hidden = true; el().innerHTML = ''; document.body.style.overflow = ''; App.render(true); };
  // Aktuelle Karte aus dem Speicher holen: der Bezug kann seit Beginn der Sitzung neu geladen worden sein.
  const frisch = k => k.art === 'z' ? App.Z.get(k.ref.c) : App.W.find(w => w.id === k.ref.id);
  const karte = (k, r) => k.art === 'z' ? r.srs : r.srs?.[k.art];
  const weiter = () => {
    if (!S) return; App.rechne(); const jetzt = Date.now(); S.spaeter.sort((a, b) => a.d - b.d);
    let k = S.spaeter[0]?.d <= jetzt ? S.spaeter.shift() : S.q.shift() || (S.spaeter[0]?.d < jetzt + 20 * 6e4 ? S.spaeter.shift() : null);
    const rest = S.q.length + S.spaeter.filter(x => x.d < jetzt + 20 * 6e4).length + (k ? 1 : 0);
    $('tbar').style.width = S.getan / Math.max(1, S.getan + rest) * 100 + '%'; $('tzahl').textContent = rest ? `noch ${rest}` : ''; $('tundo').hidden = !S.zurueck;
    if (!k) return schluss();
    const r = frisch(k); if (!r) return weiter();
    S.k = k; S.r = r; S.vor = 0; S.offen = false; S.taste = null; ({ r: lesen, w: schreiben, h: hoeren, z: radikal })[k.art](r);
  };
  const schluss = () => {
    const p = App.plan(), n = p.learn.length + p.due.length + p.neu.length;
    $('tm').innerHTML = `<span class="h" style="font-size:88px;line-height:1.1;color:var(--gruen)">好</span><h2 style="font-size:28px">${S.frei ? 'Schreibübung fertig' : 'Übung fertig'}</h2><p>${S.getan} ${S.getan === 1 ? 'Karte' : 'Karten'} geübt${S.wdh ? `, davon ${S.wdh} noch einmal` : ''}.</p>`;
    $('tf').innerHTML = `<button class="b v" data-t2="ende">Fertig</button>${!S.frei && n ? `<button class="b" data-t2="mehr">Weitere ${n} üben</button>` : ''}`; S.k = null; $('tbar').style.width = '100%';
  };
  const speichern = (k, r, c) => k.art === 'z' ? App.zset(r.c, { srs: c }) : Store.up('words', r.id, { srs: { [k.art]: c } });
  const werte = g => {
    if (!S?.k || !S.offen) return; const k = S.k, r = S.r; S.k = null; S.getan++; if (g === 1) S.wdh++;
    if (S.frei) { if (g === 1) S.q.splice(Math.min(S.q.length, 3), 0, k); return weiter(); }
    const alt = karte(k, r) || null, neu = Core.grade(alt, g, App.cfg().ret);
    if (!speichern(k, r, neu)) return ende();
    S.zurueck = { k, id: r.id || r.c, alt }; if (neu.st !== 2) S.spaeter.push({ ...k, d: neu.d }); weiter();
  };
  const undo = () => { const z = S?.zurueck; if (!z) return; const r = frisch(z.k); if (!r) return; speichern(z.k, r, z.alt); S.spaeter = S.spaeter.filter(x => x.key !== z.k.key); if (S.k) S.q.unshift(S.k); S.q.unshift(z.k); S.getan--; S.zurueck = null; weiter(); };

  const noten = vor => { // vor: Vorschlag 1 bis 4, 0 ohne
    S.offen = true; S.vor = vor; const p = S.frei ? null : Core.preview(karte(S.k, S.r) || null, App.cfg().ret), N = ['Nochmal', 'Schwer', 'Gut', 'Leicht'];
    $('tf').innerHTML = `<div class="note4">${N.map((t, i) => `<button data-t2="note" data-n="${i + 1}" class="${vor === i + 1 ? 'vor n' + vor : ''}">${t}<small>${p ? Core.span(p[i]) : ''}</small></button>`).join('')}</div>`;
  };
  const antwort = w => {
    const z = [...new Set(han(w.w))].map(c => App.Z.get(c)).filter(z => z?.n);
    return `<div class="ant"><span class="py">${esc(w.py)}</span><br>${esc(w.de || w.en)}${w.de && w.en ? `<br><span class="mut" style="font-size:16px">${esc(w.en)}</span>` : ''}</div><div class="reihe" style="justify-content:center">${z.map(x => `<span class="chip"><span class="h">${x.c}</span> ${App.rad(x.n).g} ${esc(App.rad(x.n).de.split(',')[0].split(' (')[0])}</span>`).join('')}</div><div class="reihe" style="justify-content:center"><button class="b s" data-t2="ton">Anhören</button><button class="b s" data-t2="mehrzu">Details</button></div>${w.ex ? `<p><span class="h" style="font-size:19px">${esc(w.ex[0])}</span><br><span class="mut kl">${esc(w.ex[1])}</span></p>` : ''}`;
  };
  const gross = w => `<span class="h riesig ${han(w).length > 2 ? 'lang' : ''}">${esc(w)}</span>`;

  const lesen = w => {
    const t = App.cfg().tippen;
    $('tm').innerHTML = `<span class="art">Wie klingt es, was heißt es?</span>${gross(w.w)}${t ? '<input id="tpy" style="max-width:300px;text-align:center" placeholder="Pinyin, z. B. ni3 hao3" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Pinyin">' : ''}<div id="ta" class="mitte"></div>`;
    $('tf').innerHTML = `<button class="b v" data-t2="auf">Antwort zeigen</button>`; if (t) $('tpy').focus();
    S.taste = () => {
      let v = 0, m = ''; const e = $('tpy'); if (e) { const x = e.value.trim(); e.blur(); e.disabled = true; if (x) { const r = Core.checkPinyin(x, w.py); v = r === 'richtig' ? 3 : r === 'falsch' ? 1 : 2; m = `<p style="font-weight:700;color:var(--${v === 3 ? 'gruen' : 'rott'})">${{ richtig: 'Pinyin richtig', ton: 'Silben richtig, Ton falsch', ohneton: 'Silben richtig, Töne fehlen', falsch: 'Pinyin falsch' }[r]}</p>`; } }
      $('ta').innerHTML = m + antwort(w); noten(v);
    };
  };

  const schreiben = async w => {
    const hs = han(w.w), k = S.k; let i = 0, err = 0, tipps = 0, str = 0, auf = false, f = null, nr = 0;
    $('tm').innerHTML = `<div class="ant"><b>${esc(w.de || w.en)}</b><br><span class="py">${esc(w.py)}</span></div>${hs.length > 1 ? '<div class="felder h" id="tfe"></div>' : ''}<div class="gitter" id="tg"></div><p class="kl mut" id="ti" role="status"></p>`;
    const h = $('trainer').clientHeight, g = Math.floor(Math.min(innerWidth - 32, h - (hs.length > 1 ? 330 : 280), 440)); $('tg').style.width = $('tg').style.height = Math.max(200, g) + 'px';
    const felder = () => { if ($('tfe')) $('tfe').innerHTML = hs.map((c, j) => `<span class="${j === i ? 'jetzt' : ''}">${j < i ? c : ''}</span>`).join(''); };
    const knoepfe = () => { $('tf').innerHTML = `<div class="reihe" style="justify-content:center"><button class="b" data-t2="tipp">Nächster Strich</button><button class="b" data-t2="neuan">Von vorn</button><button class="b" data-t2="loes">Weiß ich nicht</button></div>`; };
    const quiz = umriss => { nr = 0; f.hw.quiz({
      leniency: App.cfg().streng, showHintAfterMisses: 3, highlightOnComplete: true,
      onMistake: () => { if (!umriss) err++; $('ti').textContent = 'Nicht ganz. Versuch den Strich noch einmal.'; },
      onCorrectStroke: d => { nr = d.strokeNum + 1; $('ti').textContent = d.strokesRemaining ? `noch ${d.strokesRemaining} ${d.strokesRemaining === 1 ? 'Strich' : 'Striche'}` : ''; },
      onComplete: () => { setTimeout(() => { if (S?.k !== k) return; i++; felder(); i < hs.length ? los() : fertig(); }, 550); },
    }); };
    const los = async () => {
      felder(); $('ti').textContent = 'Schreibe aus dem Kopf.';
      f = await feld($('tg'), hs[i]).catch(() => null); if (S?.k !== k) return;
      if (!f) { $('tg').innerHTML = `<span class="h" style="position:absolute;inset:0;display:grid;place-items:center;font-size:120px">${hs[i]}</span>`; $('ti').textContent = 'Keine Strichdaten, dieses Zeichen wird übersprungen.'; setTimeout(() => { if (S?.k !== k) return; i++; i < hs.length ? los() : fertig(); }, 1200); return; }
      str += f.n; quiz(false);
    };
    const fertig = () => {
      const v = Core.suggest(err, tipps, str, auf); S.taste = null;
      $('tm').innerHTML = `<span class="art">${auf ? 'Mit Lösung geschrieben' : err || tipps ? `${err} ${err === 1 ? 'Fehlversuch' : 'Fehlversuche'}${tipps ? `, ${tipps} ${tipps === 1 ? 'Tipp' : 'Tipps'}` : ''}` : 'Fehlerlos geschrieben'}</span>${gross(w.w)}${antwort(w)}`; noten(v);
    };
    S.schreib = {
      tipp: () => { if (!f) return; tipps++; f.hw.highlightStroke(Math.min(nr, f.n - 1)); },
      neuan: () => { if (!f) return; f.hw.cancelQuiz(); feld($('tg'), hs[i]).then(x => { if (x && S?.k === k) { f = x; quiz(false); $('ti').textContent = 'Von vorn.'; } }); },
      loes: async () => { if (!f) return; auf = true; f.hw.cancelQuiz(); f.hw.showOutline(); $('ti').textContent = 'Schau zu und schreib es dann nach.'; await f.hw.animateCharacter(); if (S?.k !== k) return; f.hw.hideCharacter({ duration: 0 }); f.hw.showOutline(); $('ti').textContent = 'Jetzt du: Zeichne nach.'; quiz(true); },
    };
    knoepfe(); los();
  };

  const hoeren = w => {
    const o = Core.toneOptions(w.w, w.py);
    $('tm').innerHTML = `<span class="art">Welche Töne hörst du?</span><button class="b" data-t2="ton" style="width:120px;height:120px;border-radius:50%" aria-label="Noch einmal anhören"><svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="var(--blau)" stroke-width="1.600"><path d="M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12"/></svg></button><div id="ta" class="mitte"></div>`;
    $('tf').innerHTML = `<div class="wahl">${o.all.map(x => `<button data-t2="wahl" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div><button class="b s" data-t2="stumm">Ich kann gerade nicht hören</button>`;
    App.sprich(w.w);
    S.wahl = b => { const ok = b.dataset.v === o.right; const m = `<p style="font-weight:700;color:var(--${ok ? 'gruen' : 'rott'})">${ok ? 'Richtig' : `Falsch, du hast ${esc(b.dataset.v)} gewählt`}</p>`; $('tm').innerHTML = m + gross(w.w) + antwort(w); noten(ok ? 3 : 1); };
  };

  const radikal = z => {
    const r = App.rad(z.n), pool = new Set(), add = n => { if (n && n !== z.n && n > 6 && App.rad(n)?.g !== r.g) pool.add(n); };
    const misch = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    (r.vgl || []).forEach(add); misch([...Store.all('rads').values()].filter(d => d.met).map(d => d.n)).forEach(add); misch([30, 9, 85, 64, 75, 61, 140, 149, 38, 72, 32, 162]).forEach(add);
    const o = misch([z.n, ...[...pool].slice(0, 3)]);
    $('tm').innerHTML = `<span class="art">Unter welchem Radikal steht das Zeichen?</span>${gross(z.c)}<div id="ta" class="mitte"></div>`;
    $('tf').innerHTML = `<div class="wahl">${o.map(n => `<button data-t2="wahl" data-v="${n}"><span class="h">${App.rad(n).g}</span><small>${esc(App.rad(n).de)}</small></button>`).join('')}</div>`;
    S.wahl = b => {
      const ok = +b.dataset.v === z.n; $('ta').innerHTML = `<p style="font-weight:700;color:var(--${ok ? 'gruen' : 'rott'})">${ok ? 'Richtig' : `Nein, nicht ${App.rad(+b.dataset.v).g}`}</p><div class="reihe" style="justify-content:center">${App.schema(z.pos)}<span class="ant"><span class="h">${esc(z.form || r.g)}</span> ${esc(r.de)}, ${App.POS[z.pos].toLowerCase()}</span></div><p class="mut">${esc(z.py)} · ${z.ws.slice(0, 3).map(w => `<span class="h">${esc(w.w)}</span> ${esc((w.de || w.en).split(/[;,]/)[0])}`).join(' · ')}</p>${r.hin && !ok ? `<p class="hinweis" style="text-align:left;max-width:52ch">${esc(r.hin)}</p>` : ''}`; noten(ok ? 3 : 1);
    };
  };

  const T = {
    ende, undo, mehr: () => start(), auf: () => { const f = S?.taste; if (f) { S.taste = null; f(); } }, note: b => werte(+b.dataset.n), wahl: b => { const f = S?.wahl; if (f && !S.offen) f(b); },
    ton: () => App.sprich(S.r.w), mehrzu: () => App.fWort(S.r.id), tipp: () => S.schreib?.tipp(), neuan: () => S.schreib?.neuan(), loes: () => S.schreib?.loes(),
    stumm: () => { S.q = S.q.filter(x => x.art !== 'h'); S.k = null; App.toast('Hörkarten kommen in der nächsten Übung wieder.'); weiter(); },
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-t2]'); if (b && !b.disabled && S !== undefined && T[b.dataset.t2]) T[b.dataset.t2](b); });
  document.addEventListener('keydown', e => {
    if (!S || el().hidden || $('fenster').open || e.metaKey || e.ctrlKey || e.altKey) return;
    const inp = e.target.id === 'tpy';
    if (S.taste && (e.key === 'Enter' || (e.key === ' ' && !inp))) { e.preventDefault(); T.auf(); }
    else if (S.offen && !inp && (/^[1-4]$/.test(e.key) || e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); werte(/^[1-4]$/.test(e.key) ? +e.key : S.vor || 3); }
    else if (!S.offen && /^[1-4]$/.test(e.key) && !inp) document.querySelectorAll('#tf [data-t2=wahl]')[+e.key - 1]?.click();
  });
  return { start, frei, zeichenBlatt, blatt };
})();
