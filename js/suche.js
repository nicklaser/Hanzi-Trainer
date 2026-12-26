// Wörterbuchsuche nach Schriftzeichen, Pinyin, Deutsch oder Englisch.
// Zwei Quellen: idx, die kurze Liste häufiger Wörter (data/suche.json), und voll, das ganze Wörterbuch als ein langer Text
// (data/suche_voll.json, Aufbau siehe werkzeug/suche_voll.py). Häufige Wörter stehen bei gleich gutem Treffer zuerst.
const Suche = (() => {
  const { flat, han } = Core;
  const MAX = 40;            // so viele Treffer zeigt die Liste
  const GENUG = 3000;        // so viele Zeilen sieht sich die Bedeutungssuche höchstens an, kurze Wörter zuerst
  const SELTEN = .6;         // Abschlag für Wörter außerhalb der kurzen Liste: Sie folgen auf gleich gute häufige Wörter, kommen aber vor schlechteren
  const ANFANG = 300;        // so viele Zeilen, deren Pinyin mit der Eingabe beginnt

  // Alle Stellen von s im Text, an denen passt(Stelle) gilt, als Zeilen [Wort, Pinyin, Deutsch, Englisch].
  const zeileUm = (t, i) => { const a = t.lastIndexOf('\n', i) + 1, e = t.indexOf('\n', i); return { a, e, z: t.slice(a, e).split('\t').slice(1) }; };
  const mitPinyin = (t, f) => { const o = []; for (let i = t.indexOf('\n' + f); i >= 0 && o.length < ANFANG; i = t.indexOf('\n' + f, i + 1)) o.push(zeileUm(t, i + 1).z); return o; };
  const mitGenauemPinyin = (t, f) => { const o = []; for (let i = t.indexOf('\n' + f + '\t'); i >= 0; i = t.indexOf('\n' + f + '\t', i + 1)) o.push(zeileUm(t, i + 1).z); return o; };
  const mitZeichen = (t, hs) => {
    const o = []; for (let i = t.indexOf(hs); i >= 0 && o.length < MAX;) { const { a, e, z } = zeileUm(t, i); if (z[0].includes(hs) && z[0] !== hs) o.push(z); i = t.indexOf(hs, e); }
    return o;
  };
  const mitBedeutung = (t, re) => { const o = []; re.lastIndex = 0; for (let m; o.length < GENUG && (m = re.exec(t));) { const { e, z } = zeileUm(t, m.index); o.push(z); re.lastIndex = e; } return o; };

  // idx: kurze Liste, voll: langer Text oder '', wort: Abfrage eines genauen Worts. Liefert [[Wort, Pinyin, Deutsch, Englisch], …];
  // die Eigenschaft eigen nennt eingegebene Schriftzeichen, die in keinem Wörterbuch stehen.
  const finde = async (q, idx, voll, wort) => {
    q = q.trim(); if (!q) return [];
    const hs = han(q).join('');
    if (hs) {
      const ex = (await wort(hs).catch(() => [])).map(x => [hs, x[0], x[1], x[2]]), teil = ex.length || hs.length < 2 ? [] : idx.filter(x => x[0].length > 1 && hs.includes(x[0]));
      const rest = idx.filter(x => x[0] !== hs && x[0].includes(hs)).slice(0, 25), selten = voll ? mitZeichen(voll, hs).slice(0, MAX - rest.length) : [];
      return Object.assign([...ex, ...teil, ...rest, ...selten], { eigen: ex.length ? '' : hs });
    }
    const f = flat(q).replace(/[1-5]/g, ''), l = q.toLowerCase(), sicher = l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const ganzes = new RegExp('(^|[^a-zäöüß])' + sicher + '($|[^a-zäöüß])', 'i'), out = [], da = new Set();
    // Güte einer Bedeutung: 1 genau, 2 als ganzes Wort, 4 nur in einer Klammer, 5 als Wortteil, 9 gar nicht
    const guete = s => { const o = s.replace(/\([^)]*\)?/g, ''); return o.split(/;|,/).some(y => y.trim().toLowerCase() === l) ? 1 : ganzes.test(o) ? 2 : ganzes.test(s) ? 4 : l.length > 3 && s.toLowerCase().includes(l) ? 5 : 9; };
    const nimm = (x, selten) => {
      const k = x[0] + '\t' + x[1]; if (da.has(k)) return;
      const p = flat(x[1]), en = guete(x[3] || ''), r = Math.min(p === f ? 0 : f.length > 1 && p.startsWith(f) ? 3 : 9, guete(x[2] || ''), en + (en < 9 ? .5 : 0));
      if (r < 9) { da.add(k); out.push([r + selten, out.length, x]); }
    };
    idx.forEach(x => nimm(x, 0));
    if (voll && f) {
      mitGenauemPinyin(voll, f).forEach(x => nimm(x, SELTEN));
      if (f.length > 1) mitPinyin(voll, f).forEach(x => nimm(x, SELTEN));
      if (l.length > 2) mitBedeutung(voll, new RegExp(sicher, 'gi')).forEach(x => nimm(x, SELTEN));
    }
    return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, MAX).map(x => x[2]);
  };
  return { finde };
})();
