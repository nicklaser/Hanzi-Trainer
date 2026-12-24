// Oberfläche: Akte, Wörter, Üben-Übersicht, Nachschlagen, Fenster.
const App = (() => {
  const { esc, han, dayStr, dayDe, flat, level } = Core, $ = id => document.getElementById(id);
  const POS = { L: 'Links', R: 'Rechts', O: 'Oben', U: 'Unten', W: 'Rahmen', I: 'Innen', M: 'Mitte', S: 'Alleinstehend', X: 'Nicht sichtbar' };
  const STAND = ['neu', 'wird gelernt', 'bekannt', 'sitzt'];
  const CFG = { neu: 10, arten: { r: true, w: true, h: true, z: true }, ret: .9, streng: 1.1, kai: false, nachs: true, pyzu: true, dezu: false, tippen: false, gruppe: 'rad', sort: 'neu' };
  const ui = { tab: 'akte', rad: 0, such: '', allRad: false, zu: {} };
  let W = [], Z = new Map(), R = new Map(), bereit = false, dirty = false;

  // ---- Zustand ableiten
  const cfg = () => Core.merge(CFG, Store.get('cfg', 'main') || {});
  const setCfg = p => Store.get('cfg', 'main') ? Store.up('cfg', 'main', p) : Store.set('cfg', 'main', p);
  const akte = n => { const d = Store.get('rads', n); return d?.met ? d : null; };
  const rechne = () => {
    W = [...Store.all('words')].map(([id, d]) => ({ ...d, id })).filter(w => w.w);
    Z = new Map(); R = new Map();
    for (const w of W) for (const [c, n, pos, form, py] of w.ch || []) {
      let z = Z.get(c);
      if (!z) { const o = Store.get('chars', Core.hex(c)) || {}; z = { c, n: o.n || n, pos: o.pos || pos, form: o.n ? (o.form || '') : form, py, note: o.note || '', srs: o.srs || null, ws: [] }; Z.set(c, z); }
      if (!z.ws.includes(w)) z.ws.push(w);
    }
    for (const z of Z.values()) { if (!z.n) continue; if (!R.has(z.n)) R.set(z.n, { zs: [], ws: new Set() }); const r = R.get(z.n); r.zs.push(z); z.ws.forEach(w => r.ws.add(w)); }
  };
  const offen = () => [...R.keys()].filter(n => { const d = Store.get('rads', n); return !d?.met && !d?.skip; }).sort((a, b) => R.get(b).ws.size - R.get(a).ws.size || a - b);
  const plan = () => Core.plan(W, [...Z.values()].filter(z => akte(z.n)), cfg());
  const rad = n => Daten.rad[n];

  // ---- Bausteine
  const schema = p => {
    const f = `var(--p-${p})`, k = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${f}"/>`, o = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="none" stroke="var(--line2)" stroke-dasharray="2 2"/>`;
    const m = { L: k(4, 4, 10, 24) + o(17, 4, 11, 24), R: o(4, 4, 11, 24) + k(18, 4, 10, 24), O: k(4, 4, 24, 9) + o(4, 16, 24, 12), U: o(4, 4, 24, 12) + k(4, 19, 24, 9), W: `<path d="M4 4h24v24H4zM10 10v12h12V10z" fill="${f}" fill-rule="evenodd"/>`, I: o(4, 4, 24, 24) + k(10, 10, 12, 12), M: o(4, 4, 6, 24) + k(12.5, 4, 7, 24) + o(22, 4, 6, 24), S: k(5, 5, 22, 22), X: `<path d="M8 16h16" stroke="${f}" stroke-width="3" stroke-dasharray="4 3"/>` };
    return `<svg class="schema" viewBox="0 0 32 32" role="img" aria-label="${POS[p] || ''}"><rect x=".5" y=".5" width="31" height="31" rx="6" fill="var(--card)" stroke="var(--line)"/>${m[p] || ''}</svg>`;
  };
  const wstand = w => { const c = cfg().arten, s = ['r', 'w', 'h'].filter(a => c[a]).map(a => level(w.srs?.[a])); return s.length ? (s.every(x => x === 3) ? 3 : s[0] === 0 ? 0 : Math.max(1, Math.min(2, Math.max(...s)))) : 0; };
  const wortZeile = (w, hits = []) => {
    const c = cfg(), l = wstand(w);
    return `<button class="wort" data-a="wort" data-x="${esc(w.id)}"><span class="h">${[...w.w].map(x => hits.includes(x) ? `<i>${esc(x)}</i>` : esc(x)).join('')}</span><span><span class="py ${c.pyzu ? 'verd' : ''}">${esc(w.py)}</span><span class="de ${c.dezu ? 'verd' : ''}">${esc(w.de || w.en)}</span></span><span class="kp">${esc(w.kap || '')}<span class="punkt l${l}" title="${STAND[l]}"></span></span></button>`;
  };
  const radZeile = (n, cls = '') => {
    const r = rad(n), q = R.get(n), f = (r.f || []).map(x => x.f).filter((x, i, a) => x !== r.g && a.indexOf(x) === i);
    return `<button class="radz ${cls}" data-a="rad" data-x="${n}" ${ui.rad === n ? 'aria-current="true"' : ''}><span class="g h">${r.g}</span><span><b>${esc(r.de)}</b><span class="kl mut">${esc(r.p)}${f.length ? ` · <span class="h">${f.join(' ')}</span>` : ''}</span></span><span class="z">${q ? q.ws.size : ''}</span></button>`;
  };

  // ---- Akte
  const vorschlaege = liste => `<div class="vorschl">${liste.map(n => {
    const r = rad(n), zs = R.get(n)?.zs || [];
    return `<div><span class="h">${r.g}</span><span><b>${esc(r.de)}</b><br><span class="kl mut">${esc(r.p)} · in <span class="h">${zs.slice(0, 4).map(z => z.c).join(' ')}</span>${n <= 6 ? '<br>nur zum Einordnen' : ''}</span></span><span style="display:grid;gap:4px"><button class="b s v" data-a="auf" data-x="${n}">Aufnehmen</button><button class="b s" data-a="nicht" data-x="${n}">Nein</button></span></div>`;
  }).join('')}</div>`;
  const SORT = { neu: 'Zuletzt kennengelernt', worte: 'Meiste Wörter', heft: 'Heftseite', striche: 'Strichzahl', nr: 'Radikalnummer' };
  const met = () => {
    const a = [...Store.all('rads').values()].filter(d => d.met && rad(d.n)), s = cfg().sort, k = d => ({ neu: 0, worte: -(R.get(d.n)?.ws.size || 0), heft: d.heft || 9999, striche: rad(d.n).s, nr: d.n }[s]);
    return a.sort((x, y) => s === 'neu' ? (y.met > x.met ? 1 : y.met < x.met ? -1 : (y.t || 0) - (x.t || 0)) : k(x) - k(y) || x.n - y.n).map(d => d.n);
  };
  const vAkte = () => {
    const m = met(), o = offen(), breit = matchMedia('(min-width:901px)').matches;
    if (!W.length && !m.length) return `<div class="titel"><h1>Deine Radikal-Akte</h1></div><div class="leer"><span class="h">部首</span><h2>Noch ist deine Akte leer</h2><p style="max-width:48ch">Füge ein Wort hinzu, das du lernst. Die App schlägt dir seine Radikale vor, und du nimmst sie mit einem Tipp auf.</p><div class="reihe" style="justify-content:center"><button class="b v" data-a="neu">Erstes Wort hinzufügen</button><button class="b" data-a="vorrat">Aus dem Vorrat übernehmen</button></div></div>`;
    if (breit && !ui.rad && m.length) ui.rad = m[0];
    const auf = ui.rad && rad(ui.rad), rest = Daten.liste.filter(r => !akte(r.n));
    return `<div class="titel ${auf ? 'akteoffen' : ''}"><div><h1>Deine Radikal-Akte</h1><p class="mut">${m.length} von 214 Radikalen kennengelernt, ${W.length} ${W.length === 1 ? 'Wort' : 'Wörter'}</p></div>
      <label class="feld" style="grid-auto-flow:column;align-items:center;gap:8px">Sortieren<select data-i="sort" id="sort">${Object.entries(SORT).map(([k, v]) => `<option value="${k}" ${cfg().sort === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
      ${o.length && !(auf && !breit) ? `<section class="neuda"><h2>${o.length === 1 ? 'Ein neues Radikal' : o.length + ' neue Radikale'} in deinen Wörtern</h2><p>Hast du ${o.length === 1 ? 'es' : 'sie'} kennengelernt? Dann nimm ${o.length === 1 ? 'es' : 'sie'} auf.</p>${vorschlaege(o.slice(0, ui.alleV ? 999 : 6))}<div class="reihe"><button class="b" style="color:var(--ink)" data-a="aufalle">Alle ${o.length} aufnehmen</button>${o.length > 6 && !ui.alleV ? `<button class="b" style="color:var(--ink)" data-a="allev">Alle zeigen</button>` : ''}</div></section>` : ''}
      <div class="akte ${auf ? 'auf' : ''}"><div class="links"><div class="liste">${m.map(n => radZeile(n)).join('') || '<p class="mut">Noch kein Radikal aufgenommen.</p>'}</div>
      <details class="wgr" style="margin-top:18px" ${ui.allRad ? 'open' : ''} data-t="allRad"><summary><b>Noch nicht kennengelernt (${rest.length})</b></summary><div style="display:block"><div class="liste">${rest.map(r => radZeile(r.n, 'unb')).join('')}</div></div></details></div>
      ${auf ? `<div><button class="b s zurueck" data-a="radzu">Zurück zur Liste</button>${blatt(ui.rad)}</div>` : ''}</div>`;
  };
  const blatt = n => {
    const r = rad(n), d = akte(n), q = R.get(n) || { zs: [], ws: new Set() }, gr = new Map();
    for (const w of [...q.ws].sort((a, b) => b.t - a.t)) { const hits = q.zs.filter(z => z.ws.includes(w)), p = hits[0].pos; if (!gr.has(p)) gr.set(p, []); gr.get(p).push([w, hits.map(z => z.c)]); }
    const st = [0, 0, 0, 0]; q.ws.forEach(w => st[wstand(w)]++);
    return `<article class="blatt"><div class="bkopf"><button class="gross h" data-a="zeichen" data-x="${r.g}" aria-label="Strichfolge von ${r.g}">${r.g}</button><div><h2>${esc(r.de)}<small>${esc(r.p)}</small></h2><div class="reihe" style="margin-top:10px"><span class="chip">${r.s} ${r.s === 1 ? 'Strich' : 'Striche'}</span><span class="chip">Nr. ${n}</span>${r.t ? `<span class="chip">Langzeichen <span class="h">${r.t}</span></span>` : ''}${d ? `<span class="chip">seit ${dayDe(d.met)}</span>` : ''}</div>${r.nick ? `<p class="h kl" style="margin-top:8px">${esc(r.nick)}</p>` : ''}</div></div>
      ${d ? '' : `<div class="reihe"><button class="b v" data-a="auf" data-x="${n}">In meine Akte aufnehmen</button><span class="mut kl">Dieses Radikal kennst du noch nicht.</span></div>`}
      ${r.hin ? `<div><p class="hinweis">${esc(r.hin)}</p>${r.vgl ? `<div class="reihe" style="margin-top:10px"><span class="kl mut">Vergleichen:</span>${r.vgl.map(v => `<button class="chip" data-a="rad" data-x="${v}"><span class="h">${rad(v).g}</span> ${esc(rad(v).de)}</button>`).join('')}</div>` : ''}</div>` : ''}
      ${r.f.length ? `<div class="formen">${r.f.map(f => `<div>${schema(f.pos)}<span class="h">${f.f}</span><span class="kl"><b>${POS[f.pos]}</b>${f.nick ? ` <span class="h">${esc(f.nick)}</span>` : ''}<br>${f.wann ? esc(f.wann) : f.bsp ? `z. B. <span class="h">${esc(f.bsp)}</span>` : ''}</span></div>`).join('')}</div>` : ''}
      <div><div class="reihe" style="justify-content:space-between;margin-bottom:12px"><h2 style="font-size:22px">Deine Wörter (${q.ws.size})</h2>${q.ws.size ? `<button class="b s" data-a="frei" data-x="rad:${n}">Schreiben üben</button>` : ''}</div>
      ${gr.size ? [...'LRTOUWIMSX'].filter(p => gr.has(p)).map(p => `<div class="gruppe"><h3>${schema(p)}${POS[p]}<span class="chip">${gr.get(p).length}</span></h3>${gr.get(p).map(([w, h]) => wortZeile(w, h)).join('')}</div>`).join('') : '<p class="mut">Noch keines deiner Wörter steht unter diesem Radikal.</p>'}
      ${q.ws.size ? `<p class="kl mut" style="margin-top:14px">${[3, 2, 1, 0].filter(i => st[i]).map(i => `${st[i]} ${STAND[i]}`).join(', ')}</p>` : ''}</div>
      ${d ? `<div class="form"><label class="feld">Heftseite<input id="rheft" inputmode="numeric" data-i="rheft" data-x="${n}" value="${esc(d.heft || '')}" placeholder="z. B. 12"></label><label class="feld">Kennengelernt am<input id="rmet" type="date" data-c="rmet" data-x="${n}" value="${d.met}"></label><label class="feld ganz">Meine Notiz<textarea id="rnote" data-i="rnote" data-x="${n}" placeholder="Eselsbrücke, Ausnahme, Fundstelle im Lehrbuch">${esc(d.note || '')}</textarea></label><div class="ganz"><div class="reihe"><button class="b s" data-a="druck">Seite drucken</button><button class="b s weg" data-a="radweg" data-x="${n}">Aus der Akte nehmen</button></div></div></div>` : ''}</article>`;
  };

  // ---- Wörter
  const GR = { rad: 'Radikal', pos: 'Platz', kap: 'Kapitel', stand: 'Lernstand', zeit: 'Zuletzt' };
  const vWoerter = () => {
    const c = cfg();
    return `<div class="titel"><h1>Meine Wörter</h1><div class="reihe"><button class="b" data-a="vorrat">Vorrat</button><button class="b v" data-a="neu">Wort hinzufügen</button></div></div>
    ${W.length ? `<div class="reihe" style="margin-bottom:12px"><span class="kl mut">Ordnen nach</span>${Object.entries(GR).map(([k, v]) => `<button class="chip" data-a="gruppe" data-x="${k}" aria-pressed="${c.gruppe === k}">${v}</button>`).join('')}</div>
    <div class="reihe" style="margin-bottom:16px"><input class="such" id="wsuch" type="search" data-i="wsuch" value="${esc(ui.such)}" placeholder="Suchen: 你好, nihao, hallo" aria-label="Wörter durchsuchen"><button class="chip" data-a="pyzu" aria-pressed="${c.pyzu}">Pinyin verdecken</button><button class="chip" data-a="dezu" aria-pressed="${c.dezu}">Bedeutung verdecken</button></div><div id="wliste">${wListe()}</div>` : `<div class="leer"><span class="h">生词</span><p>Hier stehen später deine Wörter, geordnet nach Radikal.</p></div>`}`;
  };
  const wListe = () => {
    const c = cfg(), q = ui.such.trim(), f = flat(q), ql = q.toLowerCase();
    const ws = W.filter(w => !q || w.w.includes(q) || (f && flat(w.py).includes(f)) || (w.de + ' ' + w.en + ' ' + (w.kap || '') + ' ' + (w.note || '')).toLowerCase().includes(ql)).sort((a, b) => b.t - a.t);
    if (!ws.length) return '<p class="mut">Kein Wort passt zur Suche.</p>';
    const box = (id, kopf, zeilen) => `<details class="wgr" data-t="g:${id}" ${ui.zu['g:' + id] ? '' : 'open'}><summary>${kopf}<span class="chip">${zeilen.length}</span></summary><div>${zeilen.join('')}</div></details>`;
    const g = new Map(), leg = (k, z) => { if (!g.has(k)) g.set(k, []); g.get(k).push(z); };
    if (c.gruppe === 'zeit') return `<div class="blatt"><div>${ws.map(w => wortZeile(w)).join('')}</div></div>`;
    if (c.gruppe === 'kap') { ws.forEach(w => leg(w.kap || 'Ohne Kapitel', wortZeile(w))); return [...g].sort((a, b) => a[0].localeCompare(b[0], 'de', { numeric: true })).map(([k, z]) => box(k, `<b>${esc(k)}</b>`, z)).join(''); }
    if (c.gruppe === 'stand') { ws.forEach(w => leg(wstand(w), wortZeile(w))); return [...g].sort((a, b) => a[0] - b[0]).map(([k, z]) => box('s' + k, `<span class="punkt l${k}"></span><b>${STAND[k][0].toUpperCase() + STAND[k].slice(1)}</b>`, z)).join(''); }
    const feld = c.gruppe === 'pos' ? 'pos' : 'n';
    for (const w of ws) { const zs = [...new Set(han(w.w))].map(x => Z.get(x)).filter(z => z?.n); for (const k of new Set(zs.map(z => z[feld]))) leg(k, wortZeile(w, zs.filter(z => z[feld] === k).map(z => z.c))); }
    if (c.gruppe === 'pos') return [...'LROUWIMSX'].filter(p => g.has(p)).map(p => box(p, `${schema(p)}<b>${POS[p]}</b>`, g.get(p))).join('');
    return [...g].sort((a, b) => !!akte(b[0]) - !!akte(a[0]) || b[1].length - a[1].length || a[0] - b[0]).map(([n, z]) => box(n, `<span class="h">${rad(n).g}</span><span><b>${esc(rad(n).de)}</b><br><span class="kl mut">${esc(rad(n).p)}</span></span>${akte(n) ? '' : '<span class="chip neu">nicht in der Akte</span>'}`, z)).join('');
  };

  // ---- Üben
  const ART = { r: 'Lesen', w: 'Schreiben', h: 'Hören und Töne', z: 'Radikale' };
  const vUeben = () => {
    const p = plan(), c = cfg(), alle = [...p.learn, ...p.due, ...p.neu], z = a => alle.filter(x => x.art === a).length, kap = [...new Set(W.map(w => w.kap).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
    if (!W.length) return `<div class="titel"><h1>Üben</h1></div><div class="leer"><span class="h">练</span><p>Zum Üben brauchst du mindestens ein Wort in deiner Akte.</p><button class="b v" data-a="neu">Wort hinzufügen</button></div>`;
    const tage = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i); const k = dayStr(+d); return [i === 0 ? 'Heute' : i === 1 ? 'Morgen' : d.toLocaleDateString('de-DE', { weekday: 'long' }), i === 0 ? p.due.length + p.learn.length : p.next.filter(x => dayStr(x.d) === k).length]; }), mx = Math.max(1, ...tage.map(t => t[1]));
    const st = [0, 0, 0, 0]; W.forEach(w => st[wstand(w)]++);
    const bald = p.next.find(x => x.st !== 2);
    return `<div class="start"><section class="heute"><h1>${alle.length ? `${alle.length} ${alle.length === 1 ? 'Karte' : 'Karten'} für heute` : 'Für heute ist alles geschafft'}</h1>
      <div class="zahlen">${Object.keys(ART).map(a => `<div style="${c.arten[a] ? '' : 'opacity:.5'}"><b>${z(a)}</b>${ART[a]}</div>`).join('')}</div>
      <p>${alle.length ? `${p.learn.length + p.due.length} zur Wiederholung, ${p.neu.length} neu.` : bald ? `Die nächste Karte kommt in ${Core.span(bald.d - Date.now())} zurück.` : 'Du kannst trotzdem frei schreiben üben.'}</p>
      <button class="b v" data-a="start" ${alle.length ? '' : 'disabled'}>Übung starten</button></section>
      <div style="display:grid;gap:20px;align-content:start"><section class="karte"><h2>Wiederholungen in den nächsten Tagen</h2><div class="tage">${tage.map(([a, b]) => `<div><span>${a}</span><i style="width:${b / mx * 100}%"></i><b>${b}</b></div>`).join('')}</div></section></div>
      <section class="karte"><h2>Frei schreiben üben</h2><p class="mut kl" style="margin-bottom:12px">Aus dem Kopf schreiben, ohne Einfluss auf die Wiederholung.</p><div class="reihe"><button class="chip" data-a="frei" data-x="alle">Alle Wörter</button>${kap.map(k => `<button class="chip" data-a="frei" data-x="kap:${esc(k)}">${esc(k)}</button>`).join('')}</div></section>
      <section class="karte"><h2>Lernstand</h2>${[3, 2, 1, 0].map(i => `<div class="reihe" style="padding:4px 0"><span class="punkt l${i}"></span>${STAND[i][0].toUpperCase() + STAND[i].slice(1)}<b style="margin-left:auto">${st[i]}</b></div>`).join('')}</section></div>`;
  };

  // ---- Nachschlagen
  const vSuchen = () => `<div class="titel"><h1>Nachschlagen</h1></div>
    <section class="abschnitt"><label class="feld">Wort oder Zeichen<input id="nsuch" type="search" data-i="nsuch" placeholder="电脑, diannao, Computer" autocomplete="off" autocapitalize="off"></label><div id="ntreff"></div></section>
    <section class="abschnitt"><h2>Leicht zu verwechseln</h2><div class="paare">${Daten.verw.map(v => `<div class="paar"><h3>${esc(v[0])}</h3><div>${[1, 5].map(i => `<button data-a="rad" data-x="${v[i]}"><span class="h">${v[i + 1]}</span><b>${esc(rad(v[i]).de.split(',')[0].split(' (')[0])}</b><br>${esc(v[i + 2])}<br><span class="bsp">${esc(v[i + 3])}</span></button>`).join('')}</div></div>`).join('')}</div></section>
    <section class="abschnitt"><h2>Zwölf Baupläne für Zeichen</h2><div class="bau">${Daten.bau.map(b => `<div><span class="h" style="display:block">${b[2]}</span><b>${esc(b[1])}</b><br>${esc(b[3])}</div>`).join('')}</div></section>
    <section class="abschnitt"><h2>Alle 214 Radikale</h2><p class="mut" style="margin:-6px 0 12px">Umrandet sind die Radikale in deiner Akte.</p>${[...new Set(Daten.liste.map(r => r.s))].sort((a, b) => a - b).map(s => `<h3 style="font-size:16px;margin:16px 0 8px">${s} ${s === 1 ? 'Strich' : 'Striche'}</h3><div class="g214">${Daten.liste.filter(r => r.s === s).map(r => `<button class="${akte(r.n) ? 'da' : ''}" data-a="rad" data-x="${r.n}"><span class="h">${r.g}</span>${esc(r.de.split(',')[0].split(' (')[0])}</button>`).join('')}</div>`).join('')}</section>`;

  const suche = async q => {
    q = q.trim(); if (!q) return [];
    const idx = await Daten.suche(), hs = han(q).join('');
    if (hs) {
      const ex = (await Daten.wort(hs).catch(() => [])).map(x => [hs, x[0], x[1], x[2]]), rest = idx.filter(x => x[0] !== hs && x[0].includes(hs)).slice(0, 25);
      const teil = ex.length || hs.length < 2 ? [] : idx.filter(x => x[0].length > 1 && hs.includes(x[0]));
      return Object.assign([...ex, ...teil, ...rest], { eigen: ex.length ? '' : hs });
    }
    const f = flat(q).replace(/[1-5]/g, ''), l = q.toLowerCase(), wort = new RegExp('(^|[^a-zäöüß])' + l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-zäöüß])', 'i'), out = [];
    idx.forEach((x, i) => {
      const p = flat(x[1]), g = s => s.replace(/\([^)]*\)?/g, '').split(/;|,/).some(y => y.trim().toLowerCase() === l) ? 1 : wort.test(s.replace(/\([^)]*\)?/g, '')) ? 2 : wort.test(s) ? 4 : l.length > 3 && s.toLowerCase().includes(l) ? 5 : 9;
      const r = Math.min(p === f ? 0 : f.length > 1 && p.startsWith(f) ? 3 : 9, g(x[2]), g(x[3]) + (g(x[3]) < 9 ? .5 : 0)); if (r < 9) out.push([r, i, x]);
    });
    return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 40).map(x => x[2]);
  };
  const treffer = (r, a) => (r.eigen ? `<button class="treff" data-a="${a}" data-x="${esc(r.eigen)}" data-y=""><span class="h">${esc(r.eigen)}</span><span>Nicht im Wörterbuch.<br><span class="mut kl">Trotzdem öffnen und selbst ausfüllen</span></span><span></span></button>` : '') + (r.map(x => { const da = W.some(w => w.w === x[0] && flat(w.py) === flat(x[1])); return `<button class="treff" data-a="${a}" data-x="${esc(x[0])}" data-y="${esc(x[1])}"><span class="h">${esc(x[0])}</span><span><b style="color:var(--blau)">${esc(x[1])}</b><br>${esc(x[2] || x[3])}</span><span class="kl mut">${da ? 'in deiner Akte' : ''}</span></button>`; }).join('') || (r.eigen ? '' : '<p class="mut" style="padding:12px 0">Nichts gefunden. Versuche Schriftzeichen, Pinyin ohne Töne oder ein deutsches Wort.</p>'));
  const suchFeld = (id, aus, a) => { clearTimeout(suchFeld.t); suchFeld.t = setTimeout(async () => { const q = $(id)?.value || ''; try { const r = await suche(q); if ($(aus) && $(id).value === q) $(aus).innerHTML = q.trim() ? treffer(r, a) : ''; } catch (e) { if ($(aus)) $(aus).innerHTML = '<p class="hinweis">Das Wörterbuch lädt gerade nicht. Prüfe die Verbindung und tippe noch einmal.</p>'; } }, 180); };

  // ---- Fenster (Stapel)
  const F = []; const dlg = () => $('fenster');
  const zeig = async () => { const f = F.at(-1); if (!f) { if (dlg().open) dlg().close(); return; } $('ftitel').textContent = f.t; document.querySelector('[data-a=fzurueck]').hidden = F.length < 2; if (!dlg().open) dlg().showModal(); const el = $('finh'); el.scrollTop = 0; await f.f(el); };
  const fenster = (t, f) => { F.push({ t, f }); return zeig(); };
  const fzu = () => { F.length = 0; zeig(); if (dirty) render(); };

  // ---- Wort anlegen und bearbeiten
  const chBauen = async (w, py) => { const sy = py.trim().split(/\s+/), hs = han(w); return Promise.all(hs.map(async (c, i) => { const z = await Daten.zeichen(c).catch(() => null), p = sy.length === hs.length ? sy[i] : z?.les[0]?.[0] || ''; return z ? [c, z.n, z.pos, z.form, p] : [c, 0, 'X', '', p]; })); };
  const kapitel = () => [...new Set([...W.map(w => w.kap), 'Kap. 1', 'Kap. 2', 'Kap. 3', 'Kap. 4', 'Kap. 5', 'Kap. 6'].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
  const letztes = () => W.filter(w => w.kap !== Texte.KAPITEL).sort((a, b) => b.t - a.t)[0]?.kap || '';
  const fNeu = () => fenster('Wort hinzufügen', el => { el.innerHTML = `<label class="feld">Suchen<input id="fsuch" type="search" data-i="fsuch" placeholder="电脑, diannao oder Computer" autocomplete="off" autocapitalize="off"></label><div id="ftreff"><p class="mut">Tippe Schriftzeichen, Pinyin ohne Töne oder ein deutsches oder englisches Wort.</p></div>`; $('fsuch').focus(); });
  let entw = null;
  const fForm = async (w, py, id) => {
    const alt = id ? W.find(x => x.id === id) : W.find(x => x.w === w && py && flat(x.py) === flat(py));
    fenster(alt ? 'Wort bearbeiten' : 'In die Akte eintragen', async el => {
      el.innerHTML = '<p class="mut">Wird geladen …</p>';
      const les = await Daten.wort(w).catch(() => []), l = les.find(x => x[0] === py) || les[0];
      let v = alt || (l ? { py: l[0], de: l[1], en: l[2], ex: l[3] || 0 } : { py: (await Promise.all(han(w).map(c => Daten.zeichen(c).catch(() => null)))).map(z => z?.les[0]?.[0] || '').join(' ').trim(), de: '', en: '', ex: 0 });
      entw = { w, id: alt?.id, ex: v.ex || 0 };
      const ch = await chBauen(w, v.py), neu = [...new Set(ch.map(x => x[1]))].filter(n => n && !akte(n));
      el.innerHTML = `<div class="mitte"><span class="h riesig ${han(w).length > 2 ? 'lang' : ''}" style="font-size:72px">${esc(w)}</span>${les.length > 1 && !alt ? `<div class="reihe" style="justify-content:center">${les.slice(0, 4).map(x => `<button class="chip" data-a="lesung" data-x="${esc(w)}" data-y="${esc(x[0])}" aria-pressed="${x[0] === v.py}">${esc(x[0])}</button>`).join('')}</div>` : ''}</div>
        ${!l && !alt ? '<p class="hinweis">Dieses Wort steht nicht im Wörterbuch. Bitte prüfe Pinyin und Bedeutung selbst.</p>' : ''}
        <div class="form"><label class="feld">Pinyin (Silben mit Leerzeichen)<input id="wpy" value="${esc(v.py)}" autocapitalize="off"></label><label class="feld">Kapitel<input id="wkap" list="kaps" value="${esc(alt ? alt.kap || '' : letztes())}" placeholder="z. B. Kap. 5"></label>
        <label class="feld ganz">Bedeutung (Deutsch)<input id="wde" value="${esc(v.de)}"></label><label class="feld ganz">Bedeutung (Englisch)<input id="wen" value="${esc(v.en)}"></label>
        <label class="feld ganz">Notiz<input id="wnote" value="${esc(alt?.note || '')}" placeholder="Fundstelle, Eselsbrücke"></label></div><datalist id="kaps">${kapitel().map(k => `<option value="${esc(k)}">`).join('')}</datalist>
        <div><h3 style="margin-bottom:8px">Zeichen und Radikale</h3><div style="display:grid;gap:8px">${ch.map(x => { const z = Z.get(x[0]), n = z?.n || x[1]; return `<div class="zch"><span class="h">${x[0]}</span><span>${n ? `<b><span class="h">${rad(n).g}</span> ${esc(rad(n).de)}</b><br><span class="kl mut">${POS[z?.pos || x[2]]}</span>` : 'Radikal unbekannt'}</span>${n && !akte(n) ? '<span class="chip neu">neu für dich</span>' : '<span></span>'}</div>`; }).join('')}</div></div>
        <button class="b v" data-a="wspeichern">${alt ? 'Änderungen speichern' : neu.length ? 'Speichern und Radikale prüfen' : 'Speichern'}</button>`;
    });
  };
  const nachNeu = ws => { // nach dem Eintragen: neue Radikale direkt zur Bestätigung anbieten
    rechne(); const ns = [...new Set(ws.flatMap(w => han(w).map(c => Z.get(c)?.n)))].filter(n => n && offen().includes(n));
    F.length = 0; if (!ns.length) { fzu(); return; }
    fenster(ns.length === 1 ? 'Neues Radikal' : 'Neue Radikale', el => { const o = ns.filter(n => offen().includes(n)); if (!o.length) { fzu(); return; } el.innerHTML = `<p>Diese Radikale stecken in dem, was du gerade eingetragen hast. Nimm auf, was du kennengelernt hast.</p>${vorschlaege(o).replace('class="vorschl"', 'class="vorschl" style="margin:0"')}<div class="reihe"><button class="b v" data-a="aufdiese" data-x="${o.join(',')}">Alle aufnehmen</button><button class="b" data-a="fzu">Später entscheiden</button></div>`; });
  };
  const eintragen = liste => { const t = Date.now(); let ok = true; liste.forEach((w, i) => { const id = w.id || Core.wordId(w.w, w.py); ok = Store.set('words', id, { w: w.w, py: w.py, de: w.de, en: w.en, ex: w.ex || 0, kap: w.kap || '', note: w.note || '', ch: w.ch, srs: w.srs || {}, t: w.t || t + i }) && ok; }); return ok; };

  const fWort = id => fenster('Wort', async el => {
    const w = W.find(x => x.id === id); if (!w) { F.pop(); zeig(); return; }
    const c = cfg();
    el.innerHTML = `<div class="mitte"><span class="h" style="font-size:clamp(54px,17vw,84px);line-height:1.1">${esc(w.w)}</span><div class="ant" style="text-align:center"><span class="py">${esc(w.py)}</span><br>${esc(w.de)}${w.en ? `<br><span class="mut" style="font-size:16px">${esc(w.en)}</span>` : ''}</div><div class="reihe" style="justify-content:center"><button class="b s" data-a="sprich" data-x="${esc(w.w)}">Anhören</button><button class="b s" data-a="frei" data-x="wort:${esc(w.id)}">Schreiben üben</button><button class="b s" data-a="bearb" data-x="${esc(w.id)}">Bearbeiten</button></div></div>
      ${w.ex ? `<div class="karte"><span class="h" style="font-size:21px">${esc(w.ex[0])}</span> <button class="chip" data-a="sprich" data-x="${esc(w.ex[0])}">Anhören</button><br>${esc(w.ex[1])}</div>` : ''}
      <div style="display:grid;gap:8px">${[...new Set(han(w.w))].map(x => { const z = Z.get(x); return `<button class="zch" data-a="zeichen" data-x="${x}"><span class="h">${x}</span><span><b>${esc(z?.py || '')}</b><br><span class="kl">${z?.n ? `<span class="h">${rad(z.n).g}</span> ${esc(rad(z.n).de)}, ${POS[z.pos].toLowerCase()}` : ''}</span></span>${z?.n ? schema(z.pos) : ''}</button>`; }).join('')}</div>
      ${w.note ? `<p class="karte">${esc(w.note)}</p>` : ''}
      <div class="karte"><h2>Lernstand</h2>${['r', 'w', 'h'].filter(a => c.arten[a]).map(a => { const s = a === 'r' && c.nachs ? Core.vorgezogen(w.srs?.r, w.nach) : w.srs?.[a]; return `<div class="reihe" style="padding:3px 0"><span class="punkt l${level(s)}"></span>${ART[a]}<span class="mut kl" style="margin-left:auto">${s ? (s.d <= Date.now() ? 'jetzt fällig' : 'wieder in ' + Core.span(s.d - Date.now())) + `, ${s.r}-mal geübt` : a === 'r' || !c.arten.r ? 'noch neu' : 'startet nach dem Lesen'}</span></div>`; }).join('')}</div>
      <div class="reihe"><span class="kl mut">${esc(w.kap || 'Ohne Kapitel')}, eingetragen am ${dayDe(dayStr(w.t))}</span><button class="b s weg" style="margin-left:auto" data-a="wweg" data-x="${esc(w.id)}">Löschen</button></div>`;
  });
  const fZeichen = c => fenster('Zeichen', async el => {
    el.innerHTML = '<p class="mut">Wird geladen …</p>';
    const [d, teile] = await Promise.all([Daten.zeichen(c).catch(() => null), Daten.teile().catch(() => ({}))]), z = Z.get(c), o = Store.get('chars', Core.hex(c)) || {}, n = o.n || z?.n || d?.n, pos = o.pos || z?.pos || d?.pos || 'X';
    const parts = d?.dec ? [...d.dec].filter(x => !/[\u2ff0-\u2fff]/.test(x)) : [];
    el.innerHTML = `<div class="mitte"><div class="gitter" id="zgit" style="width:min(300px,78vw);height:min(300px,78vw)"></div><p class="kl mut" id="zinfo" role="status"></p><div class="reihe" style="justify-content:center"><button class="b s v" data-a="zanim">Vormachen</button><button class="b s" data-a="zschritt">Strich für Strich</button><button class="b s" data-a="znach">Nachzeichnen</button><button class="b s" data-a="zkopf">Aus dem Kopf</button><button class="b s" data-a="sprich" data-x="${c}">Anhören</button></div></div>
      <div>${(d?.les || []).slice(0, 4).map(x => `<p style="padding:4px 0"><b style="color:var(--blau)">${esc(x[0])}</b> ${esc(x[1] || x[2])}${x[1] && x[2] ? `<br><span class="mut kl">${esc(x[2])}</span>` : ''}</p>`).join('') || '<p class="mut">Keine Angaben im Wörterbuch.</p>'}</div>
      ${parts.length ? `<div><h3 style="margin-bottom:8px">Aufbau</h3><div class="zer">${parts.map(x => `<div><span class="h">${x}</span>${esc((teile[x] || [])[0] || '')}<br>${x === d.klang ? '<b>Klang</b>' : esc((teile[x] || [])[1] || '')}</div>`).join('')}</div>${d.klang ? `<p class="kl mut" style="margin-top:8px"><span class="h">${d.klang}</span> gibt einen Hinweis auf den Klang${d.sinn ? `, <span class="h">${d.sinn}</span> auf die Bedeutung` : ''}.</p>` : ''}</div>` : ''}
      ${n ? `<button class="zch" data-a="rad" data-x="${n}"><span class="h">${rad(n).g}</span><span><b>Radikal: ${esc(rad(n).de)}</b><br><span class="kl mut">${POS[pos]}${akte(n) ? '' : ', noch nicht in deiner Akte'}</span></span>${schema(pos)}</button>` : ''}
      ${z ? `<div class="form"><label class="feld">Radikal ändern<select data-c="zrad" data-x="${c}">${Daten.liste.map(r => `<option value="${r.n}" ${r.n === n ? 'selected' : ''}>${r.g} ${esc(r.de)}</option>`).join('')}</select></label><label class="feld">Platz ändern<select data-c="zpos" data-x="${c}">${Object.entries(POS).map(([k, v]) => `<option value="${k}" ${k === pos ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="feld ganz">Meine Notiz<textarea data-i="znote" data-x="${c}" id="znote" placeholder="Eselsbrücke zu ${c}">${esc(o.note || '')}</textarea></label></div>
      <div><h3 style="margin-bottom:6px">In deinen Wörtern</h3>${z.ws.map(w => wortZeile(w, [c])).join('')}</div>` : `<button class="b" data-a="form" data-x="${c}" data-y="">Als Wort eintragen</button>`}`;
    Trainer.zeichenBlatt($('zgit'), $('zinfo'), c);
  });
  const fVorrat = kap => fenster('Vorrat', async el => {
    el.innerHTML = '<p class="mut">Wird geladen …</p>'; const v = await Daten.vorrat(), ks = [...new Set(v.map(x => x[4]))], k = kap || F.at(-1).k || ks[0]; F.at(-1).k = k;
    const da = x => W.some(w => w.w === x[0] && flat(w.py) === flat(x[1])), l = v.filter(x => x[4] === k), frei = l.filter(x => !da(x));
    el.innerHTML = `<p>Die 96 Startwörter aus deiner ersten Version. Übernimm, was du wirklich lernst.</p><div class="reihe">${ks.map(x => `<button class="chip" data-a="vkap" data-x="${esc(x)}" aria-pressed="${x === k}">${esc(x)}</button>`).join('')}</div>${frei.length ? `<button class="b v" data-a="vkapitel" data-x="${esc(k)}">${frei.length === l.length ? `Alle ${l.length} Wörter` : `Die übrigen ${frei.length}`} aus ${esc(k)} übernehmen</button>` : ''}<div>${l.map(x => `<div class="treff"><span class="h">${x[0]}</span><span><b style="color:var(--blau)">${esc(x[1])}</b><br>${esc(x[2])}</span>${da(x) ? '<span class="mut kl">übernommen</span>' : `<button class="b s" data-a="vwort" data-x="${v.indexOf(x)}">Übernehmen</button>`}</div>`).join('')}</div>`;
  });
  const ausVorrat = x => ({ w: x[0], py: x[1], de: x[2], en: x[3], kap: x[4] === 'Weitere' ? '' : x[4], ch: x[5], ex: x[6] });
  const eSync = () => {
    const uhr = t => t ? new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'noch nie', o = Offline, Z = { laeuft: 'Abgleich läuft …', ok: `Abgeglichen am ${uhr(Sync.am)}`, offline: `Gerade offline. Zuletzt abgeglichen am ${uhr(Sync.am)}`, fehler: Sync.text };
    return `<h3 style="margin-bottom:8px">Abgleich mit deinen anderen Geräten</h3>${Sync.repo ? `<p>Verbunden mit <b>${esc(Sync.repo)}</b><br><span class="${Sync.zustand === 'fehler' ? 'hinweis' : 'mut'}" style="display:block;margin-top:6px">${esc(Z[Sync.zustand] || '')}</span></p><div class="reihe" style="margin-top:10px"><button class="b" data-a="syncjetzt">Jetzt abgleichen</button><button class="b weg" data-a="syncweg">Trennen</button></div>`
      : `<p class="kl mut" style="margin-bottom:10px">Dein Lernstand liegt nur auf diesem Gerät. Für den Abgleich brauchst du ein privates GitHub-Repository und einen Zugangsschlüssel. Die Schritte stehen in der README.</p><form class="form" data-f="sync"><label class="feld">Privates Repository<input id="srepo" placeholder="meinname/hanzi-akte-daten" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"></label><label class="feld">Zugangsschlüssel<input id="stoken" type="password" placeholder="github_pat_…" autocomplete="off"></label><p class="hinweis ganz" id="sfehler" role="alert" hidden></p><button class="b v ganz" id="sknopf">Verbinden</button></form>`}
      <h3 style="margin:22px 0 8px">Offline</h3><p>${{ bereit: 'Alles liegt auf diesem Gerät. Die App läuft auch ohne Internet.', laedt: `Wird geladen: ${Math.floor(o.anteil * 100)} %`, unvollstaendig: 'Noch unvollständig. Einige Zeichen fehlen ohne Internet.', nicht: 'Dieser Browser kann die App nicht offline speichern.' }[o.zustand] || 'Wird geprüft …'}</p>${o.zustand === 'unvollstaendig' ? '<button class="b s" style="margin-top:8px" data-a="offladen">Erneut laden</button>' : ''}`;
  };
  const syncNeu = () => { status(); const e = $('esync'); if (e && !e.contains(document.activeElement?.closest?.('form'))) e.innerHTML = eSync(); };
  const verbinde = async () => {
    const k = $('sknopf'), f = $('sfehler'); k.disabled = true; k.textContent = 'Wird verbunden …'; f.hidden = true;
    const e = await Sync.verbinden($('srepo').value, $('stoken').value);
    if (e) { if ($('sfehler')) { $('sfehler').textContent = e; $('sfehler').hidden = false; $('sknopf').disabled = false; $('sknopf').textContent = 'Verbinden'; } }
    else { if ($('esync')) $('esync').innerHTML = eSync(); toast('Verbunden. Dein Lernstand ist abgeglichen.'); render(); }
  };
  const fEinst = () => fenster('Einstellungen', el => {
    const c = cfg(), k = (a, t, h, v) => `<label class="reihe" style="flex-wrap:nowrap;padding:8px 0;min-height:44px"><input type="checkbox" data-c="${a}" ${v ? 'checked' : ''}><span>${t}${h ? `<br><span class="kl mut">${h}</span>` : ''}</span></label>`;
    el.innerHTML = `<div><h3>Übungsarten</h3>${k('art-r', 'Lesen', 'Zeichen sehen, Aussprache und Bedeutung wissen', c.arten.r)}${k('art-w', 'Schreiben', 'Bedeutung sehen, Zeichen aus dem Kopf schreiben', c.arten.w)}${k('art-h', 'Hören und Töne', 'Wort hören, richtige Töne wählen', c.arten.h)}${k('art-z', 'Radikale', 'Zeichen sehen, Radikal wählen', c.arten.z)}${k('tippen', 'Pinyin beim Lesen eintippen', 'Zum Beispiel ni3 hao3 oder nǐ hǎo', c.tippen)}</div>
      <div><h3>Lesetexte</h3>${k('nachs', 'Nachgeschlagene Wörter früher wiederholen', 'Sie kommen am nächsten Tag wieder, höchstens fünf pro Text. Als Fehler zählen sie nicht.', c.nachs)}</div>
      <div class="form"><label class="feld">Neue Karten pro Tag und Art<input type="number" min="0" max="100" data-c="neu" value="${c.neu}" inputmode="numeric"></label><label class="feld">Ziel beim Erinnern<select data-c="ret">${[[.85, '85 %, weniger Karten'], [.9, '90 %, empfohlen'], [.95, '95 %, viele Karten']].map(([v, t]) => `<option value="${v}" ${c.ret === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label class="feld">Genauigkeit beim Schreiben<select data-c="streng">${[[.8, 'Streng'], [1.1, 'Normal'], [1.5, 'Großzügig']].map(([v, t]) => `<option value="${v}" ${c.streng === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label class="feld">Schrift der Zeichen<select data-c="kai"><option value="">Druckschrift (黑体)</option><option value="1" ${c.kai ? 'selected' : ''}>Schulschrift (楷体)</option></select></label></div>
      <div id="esync">${eSync()}</div>
      <div><h3 style="margin-bottom:8px">Sicherung</h3><div class="reihe"><button class="b" data-a="export">Sicherung speichern</button><label class="b">Sicherung einlesen<input type="file" accept=".json,application/json" data-c="import" style="position:absolute;width:1px;height:1px;opacity:0"></label></div><p class="kl mut" style="margin-top:8px">Liest auch Sicherungen aus deiner alten Hanzi Radical Wiki. Vorhandene Wörter bleiben erhalten.</p></div>
      <p class="kl mut">Quellen: HanDeDict (CC BY-SA 3.0), CC-CEDICT (CC BY-SA 4.0), Radikale nach Unicode Unihan, Zerlegung und Striche aus Make Me a Hanzi und Hanzi Writer, Häufigkeit aus complete-hsk-vocabulary, Wiederholung mit FSRS (ts-fsrs), Schulschrift LXGW WenKai. App-Version ${VERSION.app}.</p>`;
  });

  // ---- Ton
  let stimme = null; const stimmen = () => { try { const v = speechSynthesis.getVoices().filter(v => /^zh/i.test(v.lang)); stimme = v.find(x => /zh[-_](CN|Hans)/i.test(x.lang) && /tingting|premium|enhanced/i.test(x.name)) || v.find(x => /zh[-_](CN|Hans)/i.test(x.lang)) || v.find(x => !/HK|yue/i.test(x.lang)) || null; } catch (e) { } };
  try { stimmen(); speechSynthesis.addEventListener?.('voiceschanged', stimmen); } catch (e) { }
  const sprich = async t => {
    if (!stimme) stimmen();
    if (stimme) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = stimme; u.lang = stimme.lang; u.rate = .85; speechSynthesis.speak(u); return true; }
    toast('Auf diesem Gerät fehlt eine chinesische Stimme.'); return false;
  };

  // ---- Meldungen
  const toast = (t, l, f) => { const el = $('toast'); el.innerHTML = `<span>${esc(t)}</span>${l ? `<button>${esc(l)}</button>` : ''}`; if (l) el.querySelector('button').onclick = () => { el.hidden = true; f(); }; el.hidden = false; (dlg().open ? dlg() : document.body).append(el); clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, l ? 7000 : 2600); };

  // ---- Zeichnen
  const V = { akte: vAkte, woerter: vWoerter, ueben: vUeben, texte: () => Texte.ansicht(), suchen: vSuchen };
  const ios = /iPhone|iPad/.test(navigator.userAgent) && navigator.standalone === false;
  const status = () => {
    const el = $('status'), t = Store.mode === 'fehler' ? 'Dieses Gerät erlaubt keinen Speicher, vielleicht wegen eines privaten Fensters. Änderungen gehen hier nicht.'
      : ios ? 'Lege die App zuerst auf den Home-Bildschirm: Teilen, dann „Zum Home-Bildschirm“. Trage erst dort Wörter ein, denn Safari speichert getrennt.'
      : Sync.zustand === 'fehler' ? Sync.text : Offline.zustand === 'laedt' ? `Wörterbuch wird für die Offline-Nutzung geladen: ${Math.floor(Offline.anteil * 100)} %` : Offline.zustand === 'unvollstaendig' && navigator.onLine ? 'Das Wörterbuch ist noch nicht vollständig auf dem Gerät. In den Einstellungen kannst du es erneut laden.' : '';
    el.hidden = !t; el.textContent = t;
  };
  const kopf = () => { document.querySelectorAll('nav [data-x]').forEach(b => b.dataset.x === ui.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); const p = bereit ? plan() : null, n = p ? p.learn.length + p.due.length + p.neu.length : 0; $('faellig').textContent = n ? ` ${n}` : ''; };
  const schrift = () => { const k = cfg().kai; document.documentElement.toggleAttribute('data-kai', k); };
  const tippt = () => { const a = document.activeElement; return a && $('main').contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };
  const render = (hart) => {
    status(); if (!bereit) return;
    rechne(); schrift(); kopf();
    if (!hart && (tippt() || dlg().open || !$('trainer').hidden)) { dirty = true; return; }
    dirty = false; $('main').innerHTML = V[ui.tab](); if (ui.tab !== 'texte') Texte.verlassen();
  };
  const tab = (t, r) => { ui.tab = V[t] ? t : 'akte'; if (r !== undefined) ui.rad = r; try { const h = ui.tab === 'akte' && ui.rad ? 'radikal-' + ui.rad : ui.tab; if (location.hash !== '#' + h) history.replaceState(null, '', '#' + h); } catch (e) { } render(true); scrollTo(0, 0); };
  const vonHash = () => { const h = location.hash.slice(1), m = h.match(/^radikal-(\d+)$/); if (m && +m[1] >= 1 && +m[1] <= 214) { ui.tab = 'akte'; ui.rad = +m[1]; } else if (V[h]) ui.tab = h; };

  const auf = ns => { const t = Date.now(); let ok = 0; ns.forEach((n, i) => { n = +n; ok += Store.set('rads', n, { ...(Store.get('rads', n) || {}), n, skip: false, met: dayStr(), t: t + i }) ? 1 : 0; }); rechne(); if (ok) toast(ok === 1 ? `${rad(+ns[0]).g} ${rad(+ns[0]).de} steht jetzt in deiner Akte.` : `${ok} Radikale aufgenommen.`); return ok; };
  const neuZeigen = () => { if (F.length) zeig(); else render(true); };
  const warten = new Map(); const spaeter = (k, f) => { clearTimeout(warten.get(k)); warten.set(k, setTimeout(f, 500)); };
  const zset = (c, p) => { const k = Core.hex(c), o = Store.get('chars', k) || {}; return Store.set('chars', k, { ...o, c, ...p }); };

  const sichern = async () => {
    const data = JSON.stringify({ app: 'hanzi-akte', v: 1, am: new Date().toISOString(), words: [...Store.all('words')], rads: [...Store.all('rads')], chars: [...Store.all('chars')], cfg: [...Store.all('cfg')] }), name = `hanzi-akte-${dayStr()}.json`;
    const f = new File([data], name, { type: 'application/json' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  const ALT = { kou: 30, ren: 9, shui: 85, shou: 64, mu: 75, xin: 61, cao: 140, yan: 149, nv: 38, ri: 72, tu: 32, si: 120, huo: 86, chuo: 162, jin: 167, guang: 53, dao: 18, shi: 184, yue_moon: 74, rou: 130, men: 169, mian: 40, mu_eye: 109, chi: 60, ne: 104, fu: 170, yi: 163, zu: 157, quan: 94, yu: 96, shi_spirit: 113, yi_cloth: 145, bing: 15, wei: 31, chang: 27, niu: 93, xing: 144, zi: 39, che: 159, zhu: 118, pu: 66, bei: 154, ma: 187, lao: 125, zhao: 87, jin_cloth: 50, ge: 62 };
  const einlesen = async f => {
    let d; try { d = JSON.parse(await f.text()); } catch (e) { toast('Diese Datei ist keine lesbare Sicherung.'); return; }
    if (d.app === 'hanzi-akte') {
      let n = 0; for (const c of ['words', 'rads', 'chars']) for (const [id, x] of d[c] || []) if (!Store.get(c, id) && x && typeof x === 'object') { if (Store.set(c, id, x)) n++; }
      // Einstellungen und gelesene Texte: nur ergänzen, was auf diesem Gerät noch fehlt
      for (const [id, x] of d.cfg || []) if (x && typeof x === 'object') { const da = Store.get('cfg', id); if (!da) Store.set('cfg', id, x); else { const fehlt = Object.fromEntries(Object.entries(x).filter(([k]) => !(k in da))); if (id !== 'main' && Object.keys(fehlt).length) Store.up('cfg', id, fehlt); } }
      toast(`${n} Einträge eingelesen. Vorhandene blieben unverändert.`);
    } else {
      const s = d.state || d; if (!Array.isArray(s.words) || !Array.isArray(s.radicals)) { toast('Diese Datei ist keine passende Sicherung.'); return; }
      const v = await Daten.vorrat(), eig = s.words.filter(w => w.word && !/^w\d{1,3}$/.test(w.id || '')); let n = 0;
      for (const w of eig) {
        const hs = han(w.word).join(''); if (!hs || W.some(x => x.w === hs)) continue;
        const les = await Daten.wort(hs).catch(() => []), l = les.find(x => flat(x[0]) === flat(w.pinyin)) || les[0], py = l?.[0] || (w.pinyin && w.pinyin !== '—' ? w.pinyin : '');
        if (eintragen([{ w: hs, py, de: l?.[1] || '', en: w.meaning && !w.meaning.startsWith('(') ? w.meaning : l?.[2] || '', ex: l?.[3] || 0, kap: (w.chapter || '').replace('Ch.', 'Kap.').replace(/^(Ref|Unsorted)$/, ''), note: w.page || '', ch: await chBauen(hs, py) }])) n++;
      }
      let k = 0; for (const r of s.radicals) if (r.note && ALT[r.id] && !Store.get('rads', ALT[r.id])?.note) { const sn = altNotiz.has(r.note); if (!sn) { const o = Store.get('rads', ALT[r.id]) || { n: ALT[r.id] }; Store.set('rads', ALT[r.id], { ...o, note: r.note }); k++; } }
      toast(`Alte Sicherung gelesen: ${n} eigene Wörter${k ? `, ${k} Notizen` : ''}.`);
    }
    fzu(); render(true);
  };
  const altNotiz = new Set(["In 休 (rest), think of a person (亻) leaning against a tree (木).", "没 (méi, 'not have') carries 氵 — don't force a water story; just tag the shape.", "Compare 他 (亻, he) · 她 (女, she) · 它 (宀, it) — all pronounced tā!", "家 = roof (宀) over pig (豕) — historically households kept pigs inside!", "看 (kàn) = hand shading an eye to see into the distance!", "Keep on a separate notebook page from Right 阝 (邑)!", "Keep on a separate notebook page from Left 阝 (阜)!", "哀 (sorrow) = 口 tucked inside split 衣. 衷 (inner heart) = 中 tucked inside split 衣.", "Notice 冰 literally puts ice (冫) beside water (水).", "Break any of these out into its own radical entry anytime using '+ Add Word' → 'New Radical'.", "Memorize 我 as one high-frequency whole unit.", "书 (book) lost its original Traditional radical (曰 inside 書) during simplification."]);

  // ---- Aktionen
  const A = {
    tab: x => { if (x === 'akte' && ui.tab === 'akte') ui.rad = 0; if (x === 'texte' && ui.tab === 'texte') Texte.zurListe(); ui.such = ui.tab === x ? ui.such : ''; tab(x); },
    rad: x => { F.length = 0; zeig(); tab('akte', +x); }, radzu: () => tab('akte', 0),
    auf: x => { if (auf([x])) neuZeigen(); }, aufalle: () => { if (auf(offen())) render(true); }, aufdiese: x => { if (auf(x.split(','))) fzu(); render(true); }, allev: () => { ui.alleV = true; render(true); },
    nicht: x => { const n = +x, o = Store.get('rads', n) || {}; if (Store.set('rads', n, { ...o, n, skip: true })) { rechne(); neuZeigen(); toast(`${rad(n).g} wird nicht mehr vorgeschlagen.`, 'Rückgängig', () => { Store.set('rads', n, { ...o, n, skip: false }); neuZeigen(); }); } },
    radweg: x => { const n = +x, o = Store.get('rads', n); if (Store.set('rads', n, { ...o, met: null, skip: true })) { render(true); toast(`${rad(n).g} ist nicht mehr in deiner Akte.`, 'Rückgängig', () => { Store.set('rads', n, o); render(true); }); } },
    gruppe: x => { setCfg({ gruppe: x }); render(true); }, pyzu: () => { setCfg({ pyzu: !cfg().pyzu }); render(true); }, dezu: () => { setCfg({ dezu: !cfg().dezu }); render(true); },
    neu: () => fNeu(), form: (x, y) => fForm(x, y), lesung: (x, y) => { F.pop(); fForm(x, y); }, wort: x => fWort(x), zeichen: x => fZeichen(x), bearb: x => { const w = W.find(q => q.id === x); fForm(w.w, w.py, x); },
    nach: (x, y) => { const w = W.find(q => q.w === x && flat(q.py) === flat(y)); if (w) fWort(w.id); else if (han(x).length === 1) fZeichen(x); else fForm(x, y); },
    wspeichern: async (x, y, el) => {
      const py = $('wpy').value.trim().replace(/\s+/g, ' '), d = { py, de: $('wde').value.trim(), en: $('wen').value.trim(), kap: $('wkap').value.trim(), note: $('wnote').value.trim() };
      if (!d.de && !d.en) { toast('Trage noch eine Bedeutung ein.'); $('wde').focus(); return; }
      el.disabled = true; const e = entw, ch = await chBauen(e.w, py);
      if (e.id) { if (Store.up('words', e.id, { ...d, ch })) { rechne(); F.pop(); zeig(); toast('Gespeichert.'); } else el.disabled = false; return; }
      if (eintragen([{ w: e.w, ex: e.ex, ch, ...d }])) { toast(`${e.w} ist eingetragen.`); nachNeu([e.w]); render(true); } else el.disabled = false;
    },
    wweg: x => { const o = Store.get('words', x); if (Store.del('words', x)) { F.length = 0; zeig(); render(true); toast(`${o.w} gelöscht.`, 'Rückgängig', () => { Store.set('words', x, o); render(true); }); } },
    vorrat: () => fVorrat(), vkap: x => { F.at(-1).k = x; zeig(); },
    vwort: async x => { const v = (await Daten.vorrat())[+x]; if (eintragen([ausVorrat(v)])) { rechne(); const s = $('finh').scrollTop; await zeig(); $('finh').scrollTop = s; toast(`${v[0]} übernommen.`); } },
    vkapitel: async x => { const v = (await Daten.vorrat()).filter(q => q[4] === x && !W.some(w => w.w === q[0] && flat(w.py) === flat(q[1]))); if (eintragen(v.map(ausVorrat))) { toast(`${v.length} Wörter übernommen.`); nachNeu(v.map(q => q[0])); render(true); } },
    syncjetzt: () => Sync.jetzt(), syncweg: async () => { await Sync.trennen(); $('esync').innerHTML = eSync(); toast('Getrennt. Dein Lernstand bleibt auf diesem Gerät.'); }, offladen: () => Offline.laden(), druck: () => print(),
    einst: () => fEinst(), export: sichern, sprich: x => sprich(x), fzu, fzurueck: () => { F.pop(); zeig(); },
    start: () => Trainer.start(), frei: x => { const [k, v] = [x.split(':')[0], x.slice(x.indexOf(':') + 1)], ws = W.filter(w => k === 'alle' || (k === 'kap' && w.kap === v) || (k === 'wort' && w.id === v) || (k === 'rad' && R.get(+v)?.ws.has(w))); F.length = 0; zeig(); Trainer.frei(ws); },
    zanim: () => Trainer.blatt.anim(), zschritt: () => Trainer.blatt.schritt(), znach: () => Trainer.blatt.nach(true), zkopf: () => Trainer.blatt.nach(false),
  };
  const I = { // Eingaben während des Tippens
    wsuch: el => { ui.such = el.value; clearTimeout(I.t); I.t = setTimeout(() => { const l = $('wliste'); if (l) l.innerHTML = wListe(); }, 120); },
    nsuch: () => suchFeld('nsuch', 'ntreff', 'nach'), fsuch: () => suchFeld('fsuch', 'ftreff', 'form'),
    rnote: el => { const n = +el.dataset.x, v = el.value; spaeter('n' + n, () => Store.up('rads', n, { note: v })); }, rheft: el => { const n = +el.dataset.x, v = parseInt(el.value) || 0; spaeter('h' + n, () => Store.up('rads', n, { heft: v })); },
    znote: el => { const c = el.dataset.x, v = el.value; spaeter('z' + c, () => zset(c, { note: v })); },
    sort: el => { setCfg({ sort: el.value }); render(true); },
  };
  const C = {
    rmet: el => el.value && Store.up('rads', +el.dataset.x, { met: el.value }),
    zrad: el => { const c = el.dataset.x, n = +el.value; zset(c, { n, pos: Z.get(c)?.pos || 'X' }); rechne(); toast(`${c} steht jetzt unter ${rad(n).g}.`); zeig(); }, zpos: el => { const c = el.dataset.x; zset(c, { n: Z.get(c).n, form: Z.get(c).form, pos: el.value }); rechne(); toast('Platz geändert.'); zeig(); },
    neu: el => setCfg({ neu: Math.max(0, Math.min(100, parseInt(el.value) || 0)) }), ret: el => setCfg({ ret: +el.value }), streng: el => setCfg({ streng: +el.value }), kai: el => { setCfg({ kai: !!el.value }); schrift(); }, tippen: el => setCfg({ tippen: el.checked }), nachs: el => setCfg({ nachs: el.checked }),
    import: el => el.files[0] && einlesen(el.files[0]),
  };
  ['r', 'w', 'h', 'z'].forEach(a => C['art-' + a] = el => setCfg({ arten: { [a]: el.checked } }));

  const start = async () => {
    vonHash();
    addEventListener('hashchange', () => { vonHash(); render(true); });
    document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled && A[b.dataset.a]) A[b.dataset.a](b.dataset.x, b.dataset.y, b); });
    document.addEventListener('input', e => I[e.target.dataset?.i]?.(e.target));
    document.addEventListener('change', e => C[e.target.dataset?.c]?.(e.target));
    document.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.f === 'sync') verbinde(); });
    document.addEventListener('toggle', e => { const t = e.target.dataset?.t; if (t === 'allRad') ui.allRad = e.target.open; else if (t) ui.zu[t] = !e.target.open; }, true);
    document.addEventListener('focusout', () => setTimeout(() => { if (dirty && !tippt()) render(); }, 50));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
    dlg().addEventListener('close', () => { F.length = 0; if ($('toast').parentNode !== document.body) document.body.append($('toast')); if (dirty) render(); });
    dlg().addEventListener('click', e => { if (e.target === dlg()) fzu(); });
    let br = matchMedia('(min-width:901px)'); br.addEventListener('change', () => render());
    Store.onError = t => toast(t); Store.on(() => render()); Sync.on = syncNeu; Offline.on = syncNeu;
    try { await Daten.init(); } catch (e) { $('main').innerHTML = '<div class="leer"><p>Die Radikaldaten laden nicht. Öffne die App einmal mit Internet.</p></div>'; Offline.start(); return; }
    await Store.start(); await Texte.start(); bereit = true; render(true); Sync.start(); Offline.start();
  };
  return { start, cfg, plan, rad, akte, sprich, toast, render, schema, POS, ART, zset, fWort, eintragen, chBauen, get W() { return W; }, get Z() { return Z; }, rechne, fenster, fzu };
})();
