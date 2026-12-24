// Reine Hilfsfunktionen ohne Oberfläche: Text, Pinyin, Wiederholung (FSRS), Auswahl der Karten.
const Core = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isHan = c => /[\u3400-\u9fff]/.test(c);
  const han = s => [...String(s || '')].filter(isHan);
  const pad = n => String(n).padStart(2, '0');
  const dayStr = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const dayDe = s => s ? s.split('-').reverse().join('.') : '';
  const tomorrow = (now = Date.now()) => { const d = new Date(now); d.setHours(24, 0, 0, 0); return +d; };

  // ---- Pinyin
  const MARK = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
  const UNMARK = {}; for (const v in MARK) [...MARK[v]].forEach((c, i) => UNMARK[c] = [v, i + 1]);
  const syl = s => { // "hǎo" -> {b:"hao", t:3}
    let t = 5, b = '';
    for (const c of s.toLowerCase().normalize('NFC')) { const m = UNMARK[c]; if (m) { b += m[0]; t = m[1]; } else b += c; }
    return { b, t };
  };
  const mark = (b, t) => {
    if (t === 5 || !t) return b;
    let i = b.search(/[ae]/); if (i < 0) i = b.indexOf('ou');
    if (i < 0) for (let k = b.length - 1; k >= 0; k--) if ('iouü'.includes(b[k])) { i = k; break; }
    return i < 0 ? b : b.slice(0, i) + MARK[b[i]][t - 1] + b.slice(i + 1);
  };
  const flat = s => String(s || '').toLowerCase().replace(/u:|v/g, 'ü').normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '').normalize('NFC').replace(/ü/g, 'v').replace(/[\s'’·-]/g, '');
  // Vergleicht eine Eingabe wie "ni3hao3", "ni3 hao3" oder "nǐ hǎo" mit der Lösung, Silbe für Silbe.
  const checkPinyin = (inp, py) => {
    const want = py.trim().split(/\s+/).map(syl), raw = inp.toLowerCase().replace(/u:|v/g, 'ü').normalize('NFC');
    const letters = flat(raw).replace(/[0-9]/g, ''), wantL = want.map(x => flat(x.b)).join('');
    if (letters !== wantL) return 'falsch';
    let rest = raw.replace(/[\s'’-]/g, ''), ok = true, given = false;
    for (const w of want) {
      let b = '', t = 5;
      while (b.length < w.b.length && rest) { const c = rest[0]; rest = rest.slice(1); const m = UNMARK[c]; if (m) { b += m[0]; t = m[1]; given = true; } else b += c; }
      if (/^[0-5]/.test(rest)) { t = +rest[0] || 5; rest = rest.slice(1); given = true; }
      if (t !== w.t) ok = false;
    }
    return ok ? 'richtig' : given ? 'ton' : 'ohneton';
  };
  // Vier Antworten mit gleichen Silben und anderen Tönen. Ausgelassen wird, was durch Tonsandhi genauso klingt.
  const toneOptions = (word, py, rnd = Math.random) => {
    const S = py.trim().split(/\s+/).map(syl), chars = han(word), key = a => a.join('');
    const fixed = S.map((s, i) => s.t === 5 || (chars.length === S.length && '一不'.includes(chars[i])));
    const right = S.map(s => s.t), seen = new Set([key(right)]), out = [];
    const same = v => v.every((t, i) => t === right[i] || (t === 2 && right[i] === 3 && right[i + 1] === 3));
    for (let k = 0; k < 200 && out.length < 3; k++) {
      const v = right.map((t, i) => fixed[i] || (S.length > 1 && rnd() < .45) ? t : 1 + Math.floor(rnd() * 4));
      if (seen.has(key(v)) || same(v)) continue;
      seen.add(key(v)); out.push(v);
    }
    const all = [right, ...out].map(v => v.map((t, i) => mark(S[i].b, t)).join(' '));
    const r = all[0]; for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[all[i], all[j]] = [all[j], all[i]]; }
    return { all, right: r };
  };

  // ---- Wiederholung. Karte: d fällig, s Stabilität, D Schwierigkeit, st Zustand (0 neu, 1 lernt, 2 wiederholt, 3 lernt neu), f erstes Mal
  const sched = (ret = .9) => FSRS.fsrs({ request_retention: ret, enable_fuzz: true, enable_short_term: true, maximum_interval: 1500 });
  const toCard = c => c ? { due: new Date(c.d), stability: c.s, difficulty: c.D, elapsed_days: 0, scheduled_days: c.sd || 0, learning_steps: c.ls || 0, reps: c.r, lapses: c.l, state: c.st, last_review: new Date(c.lr) } : FSRS.createEmptyCard();
  const fromCard = (k, first) => ({ d: +k.due, s: +k.stability.toFixed(4), D: +k.difficulty.toFixed(4), sd: k.scheduled_days, ls: k.learning_steps, r: k.reps, l: k.lapses, st: k.state, lr: +k.last_review, f: first });
  const grade = (c, g, ret, now = Date.now()) => fromCard(sched(ret).next(toCard(c), new Date(now), g).card, c?.f || now);
  const preview = (c, ret, now = Date.now()) => [1, 2, 3, 4].map(g => grade(c, g, ret, now).d - now);
  const span = ms => { const m = Math.max(1, Math.round(ms / 6e4)); if (m < 60) return m + ' Min.'; const h = Math.round(m / 60); if (h < 24) return h + ' Std.'; const d = Math.round(h / 24); return d < 45 ? d + (d === 1 ? ' Tag' : ' Tage') : d < 540 ? Math.round(d / 30.4) + ' Mon.' : (d / 365).toFixed(1).replace('.', ',') + ' J.'; };
  const isDue = (c, now, eod) => c && (c.st === 2 ? c.d < eod : c.d <= now);
  // Gilt ein Wort als geübt? Dieselbe Regel steht als geuebt() in werkzeug/texte_pruefen.py, bitte beide zusammen ändern.
  // Wiederholkarte, die an einem späteren Tag als dem ersten gewusst wurde, oder gleich mit „Leicht“ begann (Stabilität ab 7 Tagen).
  const geuebt = c => !!c && (c.st === 3 || (c.st === 2 && (dayStr(c.lr) > dayStr(c.f) || c.s >= 7)));
  // Beim Lesen nachgeschlagen (Zeitpunkt nach): Die Karte wird schon am nächsten Tag fällig. Die gespeicherte Karte bleibt
  // unverändert, deshalb kann ein Nachschlagen nie eine Wiederholung von einem anderen Gerät überschreiben.
  const vorgezogen = (c, nach) => c?.st === 2 && nach > c.lr && tomorrow(nach) < c.d ? { ...c, d: tomorrow(nach) } : c;
  const level = c => !c ? 0 : c.st !== 2 ? 1 : c.s >= 21 ? 3 : 2; // neu, lernt, bekannt, sitzt

  /* words: [{id,w,srs}], chars: [{c,n,pos,srs}] mit aufgenommenem Radikal; cfg.arten {r,w,h,z}
     Neue Schreib-, Hör- und Radikalkarten öffnen sich erst, wenn das Lesen des Wortes sitzt. */
  const plan = (words, chars, cfg, now = Date.now()) => {
    const eod = tomorrow(now), today = dayStr(now), A = cfg.arten, learn = [], due = [], fresh = [], next = [];
    const cap = { r: cfg.neu, w: cfg.neu, h: cfg.neu, z: cfg.neu };
    const each = (key, art, card, open, ref) => {
      if (!A[art]) return;
      if (card) {
        if (dayStr(card.f) === today) cap[art]--;
        if (isDue(card, now, eod)) (card.st === 2 ? due : learn).push({ key, art, ref, d: card.d });
        else next.push({ key, art, ref, d: card.d, st: card.st });
      } else if (open) fresh.push({ key, art, ref });
    };
    const known = new Set();
    for (const w of [...words].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1))) {
      const s = w.srs || {}, open = !A.r || s.r?.st === 2;
      if (open) han(w.w).forEach(c => known.add(c));
      each(w.id + ':r', 'r', cfg.nachs ? vorgezogen(s.r, w.nach) : s.r, true, w); each(w.id + ':w', 'w', s.w, open, w); each(w.id + ':h', 'h', s.h, open, w);
    }
    for (const z of chars) if (z.n > 6 && !'XS'.includes(z.pos)) each('z:' + z.c, 'z', z.srs, known.has(z.c), z);
    const neu = fresh.filter(x => cap[x.art]-- > 0);
    learn.sort((a, b) => a.d - b.d); due.sort((a, b) => a.d - b.d); next.sort((a, b) => a.d - b.d);
    return { learn, due, neu, next };
  };
  // Neue Karten zwischen die Wiederholungen mischen, dieselbe Vokabel nie zweimal direkt hintereinander.
  const mix = p => {
    const a = [...p.learn, ...p.due], b = [...p.neu], out = [], step = Math.max(1, Math.floor(a.length / (b.length || 1)));
    while (a.length || b.length) { out.push(...a.splice(0, step)); if (b.length) out.push(b.shift()); }
    for (let i = 1; i < out.length; i++) if (out[i].ref === out[i - 1].ref) { const j = out.findIndex((x, k) => k > i && x.ref !== out[i - 1].ref); if (j > 0) [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  };
  const suggest = (err, hints, strokes, gaveUp) => gaveUp ? 1 : (e => e <= Math.max(1, strokes * .15) ? 3 : e <= strokes * .45 ? 2 : 1)(err + 2 * hints);
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? merge(o[k], b[k]) : b[k]; return o; };
  const hex = s => [...s].map(c => c.codePointAt(0).toString(16)).join('');
  const wordId = (w, py) => hex(w) + '-' + (py.split(/\s+/).map(x => { const s = syl(x); return s.b.replace(/ü/g, 'v').replace(/[^a-z]/g, '') + s.t; }).join('') || 'x');
  return { esc, isHan, han, dayStr, dayDe, tomorrow, syl, mark, flat, checkPinyin, toneOptions, grade, preview, span, isDue, geuebt, vorgezogen, level, plan, mix, suggest, merge, hex, wordId };
})();
