// Wörterbuch, Strichdaten und Radikale. Wird stückweise geladen und im Speicher behalten.
const Daten = (() => {
  const cache = new Map(), GROSS = 10; // höchstens zehn große Teile gleichzeitig im Arbeitsspeicher
  const hole = async url => {
    const u = `${url}?v=${VERSION.daten}`;
    for (let i = 0; ; i++) try { const r = await fetch(u); if (!r.ok) throw Error(r.status); return await r.json(); }
    catch (e) { // ohne Netz auch die Fassung einer älteren Datenversion, zum Beispiel kurz nach einem Update
      const r = await self.caches?.match(u, { ignoreVary: true }).catch(() => null) || await self.caches?.match(url, { ignoreVary: true, ignoreSearch: true }).catch(() => null); if (r) return r.json(); if (i > 1 || !navigator.onLine) throw e; await new Promise(r => setTimeout(r, 500 * (i + 1))); }
  };
  const json = url => {
    let p = cache.get(url); cache.delete(url);
    if (!p) { p = hole(url); p.catch(() => cache.delete(url)); }
    cache.set(url, p); const g = [...cache.keys()].filter(k => /lex|str/.test(k)); if (g.length > GROSS) cache.delete(g[0]);
    return p;
  };
  let voll = false;
  const shard = c => c.codePointAt(0) % 16;
  const lex = c => json(`data/lex/${shard(c)}.json`);
  const api = {
    json, rad: {}, liste: [],
    async init() {
      const r = await json('data/radikale.json');
      api.liste = r.rad; r.rad.forEach(x => api.rad[x.n] = x); api.verw = r.verw; api.bau = r.bau;
    },
    vorrat: () => json('data/vorrat.json'), suche: () => json('data/suche.json'),
    // Das ganze Wörterbuch als Suchtext (siehe suche.js). Bleibt nach dem ersten Mal im Arbeitsspeicher.
    suchtext: () => json('data/suche_voll.json').then(t => { voll = true; return t; }), vollDa: () => voll,
    teile: () => json('data/teile.json'),
    async striche(c) { return (await json(`data/str/${shard(c)}.json`))[c] || null; },
    // Zeichen: {n Radikal, pos, form, dec Zerlegung, s Striche, klang, sinn, lesungen}
    async zeichen(c) {
      const d = await lex(c), z = d.z[c], w = d.w[c] || [];
      return z ? { c, n: z[0], pos: z[1], form: z[2], dec: z[3], s: z[4], klang: z[5], sinn: z[6], les: w } : null;
    },
    async wort(w) { return w ? (await lex(w[0])).w[w] || [] : []; },
  };
  return api;
})();
