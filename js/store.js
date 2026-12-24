// Speicher auf dem Gerät (IndexedDB) und Abgleich über eine Datei in deinem privaten GitHub-Repository.
// Jedes Feld trägt den Zeitpunkt seiner letzten Änderung. Beim Zusammenführen gewinnt je Feld die spätere,
// so bleiben Änderungen von Mac und iPhone beide erhalten, auch wenn beide offline waren.
const Merge = (() => {
  const TIEF = new Set(['srs', 'arten']), obj = v => v && typeof v === 'object' && !Array.isArray(v);
  const flach = d => { const o = {}; for (const k in d) { if (d[k] === undefined) continue; if (TIEF.has(k) && obj(d[k])) for (const s in d[k]) o[k + '.' + s] = d[k][s]; else o[k] = d[k]; } return o; };
  const sortiert = v => Array.isArray(v) ? v.map(sortiert) : obj(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortiert(v[k])])) : v;
  const text = v => JSON.stringify(sortiert(v));
  const lebt = r => !!r && Object.values(r.f).some(([, t]) => t > (r.x || 0));
  const sicht = r => {
    if (!lebt(r)) return null; const o = {};
    for (const k in r.f) { const v = r.f[k][0]; if (v === null) continue; const i = k.indexOf('.'); if (i > 0 && TIEF.has(k.slice(0, i))) (o[k.slice(0, i)] ||= {})[k.slice(i + 1)] = v; else o[k] = v; }
    return o;
  };
  // ganz: das Dokument wird durch data ersetzt, sonst nur ergänzt. Nur wirklich geänderte Felder bekommen den Zeitpunkt t.
  const setze = (r, data, t, ganz) => {
    const n = flach(data), f = { ...(r?.f || {}) }, tot = !lebt(r);
    for (const k in n) if (tot || !f[k] || text(f[k][0]) !== text(n[k])) f[k] = [n[k], t];
    if (ganz) for (const k in f) if (!(k in n) && f[k][0] !== null) f[k] = [null, t];
    return r?.x ? { f, x: r.x } : { f };
  };
  const eins = (a, b) => {
    if (!a) return b; if (!b) return a; const f = { ...a.f };
    for (const k in b.f) { const p = f[k], q = b.f[k]; if (!p || q[1] > p[1] || (q[1] === p[1] && text(q[0]) > text(p[0]))) f[k] = q; }
    const x = Math.max(a.x || 0, b.x || 0); return x ? { f, x } : { f };
  };
  const spaet = r => Math.max(r.x || 0, ...Object.values(r.f).map(q => q[1]));
  const gueltig = r => obj(r) && obj(r.f) && Object.values(r.f).every(q => Array.isArray(q) && q.length === 2 && Number.isFinite(q[1])) && (r.x === undefined || Number.isFinite(r.x));
  return { sicht, setze, eins, lebt, spaet, text, gueltig };
})();

const Store = (() => {
  const COL = ['words', 'rads', 'chars', 'cfg'], R = new Map(), view = {}, listeners = [];
  COL.forEach(c => view[c] = new Map());
  let db = null, mode = 'laden', uhr = 0;
  const kanal = 'BroadcastChannel' in self ? new BroadcastChannel('hanzi-akte') : null;
  const emit = () => listeners.forEach(f => f());
  const zeit = () => uhr = Math.max(Date.now(), uhr + 1); // nie kleiner als ein schon gesehener Zeitpunkt
  const anwenden = (k, r) => { R.set(k, r); uhr = Math.max(uhr, Merge.spaet(r)); const i = k.indexOf('/'), c = k.slice(0, i), v = Merge.sicht(r); if (!view[c]) return; v ? view[c].set(k.slice(i + 1), v) : view[c].delete(k.slice(i + 1)); };
  const oeffne = () => new Promise((ok, no) => { const q = indexedDB.open('hanzi-akte', 1); q.onupgradeneeded = () => { q.result.createObjectStore('doks'); q.result.createObjectStore('meta'); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const tx = (s, m, f) => new Promise((ok, no) => { const t = db.transaction(s, m), r = f(t.objectStore(s)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); });
  // Sofort-Protokoll: steht synchron im localStorage, bis die Datenbank fertig ist. So geht auch dann nichts verloren,
  // wenn die App im selben Moment geschlossen wird.
  const WAL = 'hanzi-akte-wal-', eigen = WAL + Math.random().toString(36).slice(2), wal = new Map();
  const walSchreiben = () => { try { wal.size ? localStorage.setItem(eigen, JSON.stringify([...wal])) : localStorage.removeItem(eigen); } catch (e) { } };
  const walHolen = async () => {
    const alt = []; try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i).startsWith(WAL)) alt.push(localStorage.key(i)); } catch (e) { return; }
    for (const k of alt) { try { const n = rein(JSON.parse(localStorage.getItem(k)).filter(x => Merge.gueltig(x[1]))); if (n.length) await tx('doks', 'readwrite', s => { n.forEach(([a, r]) => s.put(r, a)); }); localStorage.removeItem(k); } catch (e) { } }
  };
  const sichern = paare => tx('doks', 'readwrite', s => { paare.forEach(([k, r]) => s.put(r, k)); }).then(() => true).catch(() => api.onError?.('Das Gerät konnte die Änderung nicht speichern. Ist der Speicher voll?'));
  const aendern = (k, r) => { if (mode !== 'bereit') { api.onError?.('Der Speicher ist noch nicht bereit.'); return false; } anwenden(k, r); wal.set(k, r); walSchreiben(); sichern([[k, r]]).then(ok => { if (ok && wal.get(k) === r) { wal.delete(k); walSchreiben(); } }); kanal?.postMessage([[k, r]]); emit(); api.onChange?.(); return true; };
  const rein = paare => { // Stände von anderen Geräten oder Tabs einarbeiten
    const neu = []; for (const [k, r] of paare) { const a = R.get(k), m = Merge.eins(a, r); if (!a || Merge.text(a) !== Merge.text(m)) { anwenden(k, m); neu.push([k, m]); } } if (neu.length) emit(); return neu;
  };
  if (kanal) kanal.onmessage = e => { if (mode === 'bereit') rein(e.data); };
  const api = {
    async start() {
      try {
        db = await oeffne(); db.onversionchange = () => db.close();
        const [k, v] = await Promise.all([tx('doks', 'readonly', s => s.getAllKeys()), tx('doks', 'readonly', s => s.getAll())]);
        k.forEach((x, i) => anwenden(x, v[i])); await walHolen(); mode = 'bereit'; navigator.storage?.persist?.().catch(() => { });
      } catch (e) { mode = 'fehler'; }
      emit();
    },
    on: f => listeners.push(f), all: c => view[c], get: (c, id) => view[c].get(String(id)),
    set: (c, id, d) => aendern(c + '/' + id, Merge.setze(R.get(c + '/' + id), JSON.parse(JSON.stringify(d)), zeit(), true)),
    up: (c, id, d) => aendern(c + '/' + id, Merge.setze(R.get(c + '/' + id), JSON.parse(JSON.stringify(d)), zeit(), false)),
    del: (c, id) => { const k = c + '/' + id, r = R.get(k); return r ? aendern(k, { ...r, x: zeit() }) : true; },
    meta: k => tx('meta', 'readonly', s => s.get(k)), setMeta: (k, v) => tx('meta', 'readwrite', s => v === null ? s.delete(k) : s.put(v, k)),
    stand: () => Object.fromEntries([...R].sort((a, b) => a[0] < b[0] ? -1 : 1)),
    einarbeiten: async o => { const n = rein(Object.entries(o)); if (n.length) { await sichern(n); kanal?.postMessage(n); } return n.length; },
    get mode() { return mode; },
  };
  return api;
})();

// Abgleich: holen, zusammenführen, zurückschreiben. Bei gleichzeitigem Schreiben lehnt GitHub ab, dann beginnt es von vorn.
const Sync = (() => {
  const DATEI = 'akte.json', API = 'https://api.github.com';
  let conf = null, laeuft = null, nochmal = false, timer = 0, erste = 0;
  const S = { zustand: 'aus', text: '', am: 0, on: null, danach: null }; // danach: läuft nach jedem gelungenen Abgleich
  const melde = (z, t = '') => { S.zustand = z; S.text = t; S.on?.(); };
  const zu64 = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 32768) o += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(o); };
  const von64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
  class Fehler extends Error { constructor(t, s) { super(t); this.s = s; } }
  const ruf = async (pfad, o = {}, c = conf) => {
    let r; try { r = await fetch(API + pfad, { ...o, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + c.token, ...(o.body ? { 'Content-Type': 'application/json' } : {}) } }); }
    catch (e) { throw new Fehler('offline', 0); }
    if (r.status === 401) throw new Fehler('Der Zugangsschlüssel ist ungültig oder abgelaufen. Trage in den Einstellungen einen neuen ein.', 401);
    return r;
  };
  const holen = async () => {
    const r = await ruf(`/repos/${conf.repo}/contents/${DATEI}`);
    if (r.status === 404) return { sha: null, o: {} };
    if (!r.ok) throw new Fehler(r.status === 403 || r.status === 429 ? 'GitHub lehnt den Zugriff gerade ab. Prüfe die Rechte des Schlüssels.' : `GitHub antwortet mit Fehler ${r.status}.`, r.status);
    const j = await r.json(); let c = j.content;
    if (!c && j.size) { const b = await ruf(`/repos/${conf.repo}/git/blobs/${j.sha}`); if (!b.ok) throw new Fehler(`GitHub antwortet mit Fehler ${b.status}.`, b.status); c = (await b.json()).content; }
    let d; try { d = JSON.parse(von64(c || '')); } catch (e) { throw new Fehler(`${DATEI} in deinem Repository ist nicht lesbar. Zur Sicherheit wurde nichts überschrieben.`, 1); }
    if (d.app !== 'hanzi-akte-sync' || typeof d.doks !== 'object') throw new Fehler(`${DATEI} in deinem Repository gehört nicht zu dieser App. Es wurde nichts überschrieben.`, 1);
    if (d.v > 1) throw new Fehler('Der Lernstand stammt aus einer neueren App-Version. Schließe die App und öffne sie neu.', 1);
    for (const k in d.doks) if (!/^(words|rads|chars|cfg)\/[\w-]+$/.test(k) || !Merge.gueltig(d.doks[k])) throw new Fehler(`${DATEI} enthält einen ungültigen Eintrag. Es wurde nichts überschrieben.`, 1);
    return { sha: j.sha, o: d.doks };
  };
  const lauf = async () => {
    for (let i = 0; i < 5; i++) {
      const { sha, o } = await holen(); await Store.einarbeiten(o); const s = Store.stand();
      if (Merge.text(s) === Merge.text(o)) return;
      const r = await ruf(`/repos/${conf.repo}/contents/${DATEI}`, { method: 'PUT', body: JSON.stringify({ message: 'Lernstand ' + new Date().toLocaleString('de-DE'), content: zu64(JSON.stringify({ app: 'hanzi-akte-sync', v: 1, doks: s })), ...(sha ? { sha } : {}) }) });
      if (r.ok) return;
      if (r.status === 409 || r.status === 422) { await new Promise(f => setTimeout(f, 300 + Math.random() * 900)); continue; }
      throw new Fehler(r.status === 403 ? 'Der Schlüssel darf nicht schreiben. Er braucht „Contents: Read and write“.' : r.status === 404 ? 'GitHub findet das Repository nicht, oder der Schlüssel hat keinen Zugriff darauf.' : `GitHub antwortet mit Fehler ${r.status}.`, r.status);
    }
    throw new Fehler('Ein anderes Gerät schreibt gerade. Der nächste Versuch folgt gleich.', 409);
  };
  // Nur lesen: ein Ordner als Liste oder eine JSON-Datei aus dem Daten-Repository, null wenn es sie nicht gibt.
  const lies = async pfad => {
    const r = await ruf(`/repos/${conf.repo}/contents/${pfad}`); if (r.status === 404) return null;
    if (!r.ok) throw new Fehler(`GitHub antwortet mit Fehler ${r.status}.`, r.status);
    const j = await r.json(); return Array.isArray(j) ? j : JSON.parse(von64(j.content || ''));
  };
  const jetzt = () => {
    clearTimeout(timer); timer = 0; erste = 0; if (!conf) return Promise.resolve(false);
    if (laeuft) { nochmal = true; return laeuft; }
    melde('laeuft');
    return laeuft = (async () => {
      try { do { nochmal = false; await lauf(); } while (nochmal); S.am = Date.now(); await Store.setMeta('am', S.am); melde('ok'); S.danach?.(); return true; }
      catch (e) { if (e.s === 0) melde('offline'); else { melde('fehler', e.message || 'Der Abgleich ist fehlgeschlagen.'); if (e.s === 409) spaeter(20000); } return false; }
      finally { laeuft = null; }
    })();
  };
  // Nach Änderungen etwas warten, damit eine Übung nicht für jede Karte einzeln schreibt.
  const spaeter = (ms = 12000) => { if (!conf) return; erste ||= Date.now(); clearTimeout(timer); timer = setTimeout(jetzt, Math.max(0, Math.min(ms, erste + 90000 - Date.now()))); };
  // repo muss ein echter Getter bleiben: Object.assign würde nur den leeren Wert vom Start kopieren.
  return Object.defineProperty(Object.assign(S, {
    async start() {
      conf = await Store.meta('sync').catch(() => null) || null; S.am = await Store.meta('am').catch(() => 0) || 0;
      Store.onChange = () => spaeter(); addEventListener('online', jetzt); addEventListener('offline', () => conf && melde('offline'));
      document.addEventListener('visibilitychange', () => { if (document.hidden ? timer : Date.now() - S.am > 30000) jetzt(); });
      setInterval(() => { if (!document.hidden && Date.now() - S.am > 280000) jetzt(); }, 300000); if (conf) jetzt();
    },
    async verbinden(repo, token) {
      repo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$|\/+$/g, ''); token = token.trim();
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return 'Schreibe das Repository als Name/Repository, zum Beispiel meinname/hanzi-akte-daten.';
      if (!token) return 'Es fehlt der Zugangsschlüssel.';
      try {
        const r = await ruf('/repos/' + repo, {}, { token }); if (r.status === 404) return 'GitHub findet das Repository nicht, oder der Schlüssel hat keinen Zugriff darauf.'; if (!r.ok) return `GitHub antwortet mit Fehler ${r.status}.`;
        if (!(await r.json()).private) return 'Dieses Repository ist öffentlich. Dein Lernstand wäre für alle sichtbar. Nimm bitte ein privates.';
      } catch (e) { return e.s === 0 ? 'Keine Verbindung zu GitHub. Bist du online?' : e.message; }
      conf = { repo, token }; if (!await jetzt()) { const t = S.text || 'Der Abgleich ist fehlgeschlagen.'; conf = null; melde('aus'); return t; }
      await Store.setMeta('sync', conf); return '';
    },
    async trennen() { conf = null; clearTimeout(timer); await Store.setMeta('sync', null); melde('aus'); },
    jetzt, lies,
  }), 'repo', { get: () => conf?.repo || '' });
})();
