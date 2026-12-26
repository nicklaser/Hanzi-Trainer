// Offline: Die App selbst hält der Service Worker (sw.js) bereit. Wörterbuch und Strichdaten lädt diese Datei einmal aufs Gerät.
const Offline = (() => {
  const S = { zustand: 'unbekannt', anteil: 0, on: null }, NAME = 'daten-' + VERSION.daten;
  const melde = (z, a = S.anteil) => { S.zustand = z; S.anteil = a; S.on?.(); };
  let busy = false;
  // Ändert sich eine Datendatei, bekommt der ganze Speicher einen neuen Namen. Unveränderte Dateien (gleiche Prüfsumme) zieht
  // die App dann aus dem alten Speicher um, statt sie noch einmal herunterzuladen.
  const pruefsumme = async r => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
  const umziehen = async (n, ziel, alte) => {
    for (const a of alte) { const r = await a.match('data/' + n, { ignoreSearch: true, ignoreVary: true }); if (r && await pruefsumme(r.clone()) === VERSION.pruef[n]) { await ziel.put(`data/${n}?v=${VERSION.daten}`, r); return true; } }
    return false;
  };
  const laden = async () => {
    if (busy) return; if (!('caches' in self) || !navigator.serviceWorker) return melde('nicht'); busy = true;
    try {
      const c = await caches.open(NAME), da = new Set((await c.keys()).map(r => new URL(r.url).pathname.split('/data/')[1])), alle = Object.entries(VERSION.dateien), summe = alle.reduce((s, x) => s + x[1], 0);
      let fertig = alle.reduce((s, [n, g]) => s + (da.has(n) ? g : 0), 0); let offen = alle.filter(([n]) => !da.has(n));
      const alte = await Promise.all((await caches.keys()).filter(k => k.startsWith('daten-') && k !== NAME).map(k => caches.open(k)));
      if (alte.length) { const rest = []; for (const x of offen) if (await umziehen(x[0], c, alte).catch(() => false)) fertig += x[1]; else rest.push(x); offen = rest; }
      if (offen.length) {
        melde('laedt', fertig / summe);
        const zug = async () => { for (let x; (x = offen.shift());) { const u = `data/${x[0]}?v=${VERSION.daten}`, r = await fetch(u); if (!r.ok) throw Error(r.status); await c.put(u, r); fertig += x[1]; melde('laedt', fertig / summe); } };
        await Promise.all([zug(), zug(), zug()]);
      }
      for (const k of await caches.keys()) if (k.startsWith('daten-') && k !== NAME) await caches.delete(k);
      await navigator.serviceWorker.ready; melde('bereit', 1);
    } catch (e) { melde('unvollstaendig'); } finally { busy = false; }
  };
  const start = async () => {
    if (!navigator.serviceWorker) return melde('nicht');
    let neu = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (neu) location.reload(); });
    try {
      const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      const frage = w => App.toast('Eine neue Version ist da.', 'Neu laden', () => { neu = true; w.postMessage('neu'); });
      if (reg.waiting && navigator.serviceWorker.controller) frage(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) frage(w); }); });
      let zuletzt = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - zuletzt > 36e5) { zuletzt = Date.now(); reg.update().catch(() => { }); } });
    } catch (e) { return melde('nicht'); }
    addEventListener('online', () => S.zustand !== 'bereit' && laden()); laden();
  };
  return Object.assign(S, { start, laden });
})();
