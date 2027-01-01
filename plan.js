/* Workout plans: turns typed text, Excel, CSV, Word or PDF files into a week of exercises. Everything runs on this device.
   A plan is { 1: {t, x: [exercise]}, ... 7: ... } where 1 is Monday, t is a title like "Chest" and
   an exercise is { n: name, s: sets, r: reps, d: time, w: weight, k: distance, o: note }. */
(() => {
  'use strict';
  const FULL = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const DAYS = FULL.map((d) => d[0].toUpperCase() + d.slice(1));
  const LONG = FULL.join('|'), SHORT = 'mon|tues?|weds?|thu(?:rs?)?|fri|sat|sun';
  const ONE = `(?:${LONG}|${SHORT}|day\\s*[1-7])`;
  // "Monday", "Mon / Thu", "Mon-Fri", "Day 1", then maybe a title or exercises on the same line
  const HEAD = new RegExp(`^\\W*(${ONE}(?:\\s*(?:,|&|\\band\\b|/|\\+|-|–|—|\\bto\\b)\\s*${ONE}(?![a-z]))*)(?![a-z])\\s*(.*)$`, 'i');
  const ALL = /^\W*(every ?day|daily|all days|weekdays|weekends?)\b\s*(.*)$/i;
  const dayNo = (s) => { s = s.toLowerCase().trim(); const m = s.match(/^day\s*(\d)/); return m ? +m[1] : FULL.findIndex((d) => d.startsWith(s.slice(0, 3))) + 1; };
  const NUM = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30 };

  function heading(line) {
    let m = line.match(ALL);
    if (m) {
      const w = m[1].toLowerCase();
      return { days: w === 'weekdays' ? [1, 2, 3, 4, 5] : w.startsWith('weekend') ? [6, 7] : [1, 2, 3, 4, 5, 6, 7], rest: m[2].replace(/^[\s:.\-–—|)]+/, '') };
    }
    m = line.match(HEAD);
    if (!m) return null;
    // "Sun salutation" is an exercise: a short day name must stand alone or be followed by a sign
    const last = m[1].match(new RegExp(`${ONE}$`, 'i'))[0];
    if (!new RegExp(`^(${LONG}|day\\s*\\d)$`, 'i').test(last) && m[2] && !/^[:.\-–—|)(,]/.test(m[2])) return null;
    const days = [], parts = m[1].split(new RegExp(`(${ONE})`, 'i')).filter((x) => x.trim());
    let range = false;
    parts.forEach((p) => {
      if (new RegExp(`^${ONE}$`, 'i').test(p.trim())) {
        const d = dayNo(p);
        if (range && days.length) for (let i = days[days.length - 1] + 1; i < d; i++) days.push(i);
        if (!days.includes(d)) days.push(d);
      } else range = /-|–|—|to/i.test(p);
    });
    return { days, rest: m[2].replace(/^[\s:.\-–—|),]+/, '').replace(/^\((.*)\)$/, '$1').trim() };
  }

  const N = '(\\d+(?:[.,]\\d+)?)', R = '(\\d+(?:\\s*(?:-|–|to)\\s*\\d+)?)';
  const unitOf = (u) => (/^h/i.test(u) ? 'hr' : /^m/i.test(u) ? 'min' : 'sec');
  const TIME = '(hours?|hrs?|h|minutes?|mins?|min|m(?=\\s*(?:rest|$))|seconds?|secs?|s)';
  function parseEx(raw) {
    let t = ` ${raw} `.replace(/[\u2610-\u2612\u25a0-\u25ff\u2022\u2023\u25e6\uf0b7✓✔]/g, ' ').replace(/^\s*(?:[-*–—>]+|\d{1,2}[.)](?=\s))\s*/, ' ').replace(/[×✕✖]/g, 'x');
    t = t.replace(new RegExp(`\\b(${Object.keys(NUM).join('|')})\\b(?=\\s+(?:more\\s+)?(?:sets?|reps?|rounds?|times|min|sec|hour))`, 'gi'), (w) => NUM[w.toLowerCase()]);
    t = t.replace(/(\d),(\d{3})(?!\d)/g, '$1$2').replace(/(\d)-(?=(?:min|sec|hour|km|kg)[a-z]*\b)/gi, '$1 '); // 1,000 and "20-minute"
    const e = {}, notes = [];
    const take = (re, fn) => { t = t.replace(re, (...a) => { const v = fn(...a); return v === false ? a[0] : ' '; }); };
    take(/\(([^)]*)\)/g, (_, x) => { if (/\d/.test(x) && !/side|leg|arm|each|per/i.test(x)) return false; if (x.trim()) notes.push(x.trim()); });
    t = t.replace(/[()]/g, ' ');
    take(/\b(\d+\s*(?:-\s*\d+\s*)?(?:s|secs?|seconds?|mins?|minutes?)\s+rest|rest\s*(?:for|of|:|-)?\s*\d+\s*(?:-\s*\d+\s*)?(?:s|secs?|seconds?|mins?|minutes?)?)\b/i, (_, x) => { notes.push(x.toLowerCase().replace(/\s+/g, ' ')); });
    take(/\b((?:each|per) (?:side|leg|arm|hand)|both sides)\b/i, (_, x) => { notes.push(x.toLowerCase()); });
    take(new RegExp(`\\b${N}\\s*(kgs?|kilos?|lbs?|pounds?)\\b`, 'i'), (_, a, u) => { e.w = `${a.replace(',', '.')} ${/^k/i.test(u) ? 'kg' : 'lb'}`; });
    take(new RegExp(`\\b${N}\\s*(km|kms|kilomet(?:er|re)s?|miles?|met(?:er|re)s?)\\b`, 'i'), (_, a, u) => { e.k = `${a.replace(',', '.')} ${/^k/i.test(u) ? 'km' : /^mi/i.test(u) ? 'miles' : 'm'}`; });
    if (!e.k) take(/\b(\d{2,5})\s*m\b/i, (_, a) => { if (+a < 50) return false; e.k = `${a} m`; }); // 100 m sprint; "30 m" is more likely minutes
    take(/\b(\d+)\s*(?:sets?)?\s*(?:x|\*|of)\s*max\b/i, (_, a) => { e.s = +a; e.r = 'max'; });
    // 3 x 10, 3 x 30 sec, 3 sets of 10
    take(new RegExp(`\\b(\\d+)\\s*(?:sets?)?\\s*(?:x|\\*|sets? of|of)\\s*${R}\\s*${TIME}?(?:\\s*reps?)?(?![a-z\\d])`, 'i'), (_, a, b, u) => {
      e.s = +a; if (u) e.d = `${b.replace(/\s+/g, '')} ${unitOf(u)}`; else e.r = b.replace(/\s*(-|–|to)\s*/, '-');
    });
    if (e.s == null) take(/\b(\d+)\s*(?:sets?|rounds?)\b/i, (_, a) => { e.s = +a; });
    if (e.s == null) take(/\bsets?\s*[:=]?\s*(\d+)\b/i, (_, a) => { e.s = +a; });
    if (e.r == null) take(new RegExp(`\\b${R}\\s*(?:reps?|repetitions?|times)\\b`, 'i'), (_, a) => { e.r = a.replace(/\s*(-|–|to)\s*/, '-'); });
    if (e.r == null) take(new RegExp(`\\breps?\\s*[:=]?\\s*${R}\\b`, 'i'), (_, a) => { e.r = a.replace(/\s*(-|–|to)\s*/, '-'); });
    if (e.d == null) take(new RegExp(`\\b${N}(?:\\s*(?:-|–|to)\\s*(\\d+))?\\s*${TIME}(?![a-z])`, 'i'), (_, a, b, u) => { e.d = `${a.replace(',', '.')}${b ? '-' + b : ''} ${unitOf(u)}`; });
    take(/\b(to failure|till failure|until failure|amrap|max(?:imum)? reps?|max)\b/i, () => { if (e.r != null) return false; e.r = 'max'; });
    if (e.r == null) take(new RegExp(`^\\s*${R}(?=\\s+[a-z])`, 'i'), (_, a) => { e.r = a.replace(/\s+/g, ''); }); // "10 push-ups"
    if (e.r == null && e.d == null && e.k == null) t = t.replace(new RegExp(`(\\p{L}|\\p{M})[\\s:\\-–]+${R}\\s*$`, 'iu'), (_, c, a) => { e.r = a.replace(/\s+/g, ''); return c; }); // "push-ups 10"
    let n = t.replace(/[@]/g, ' ').replace(/\b(?:sets?|reps?)\b(?=\s*$)/i, ' ').replace(/\s+/g, ' ').replace(/^[\s:;,.\-–—|x*@]+(?=\S)|[\s:;,.\-–—|@]+$/gi, (m, i) => (i === 0 && /x/i.test(m) && !/^\s*x\s/i.test(m) ? m : '')).replace(/^(?:of|for)\s+|\s+(?:of|for|x|at|with)$/gi, '').trim();
    if (!/[^\W\d_]/u.test(n) && !/\p{L}/u.test(n)) n = '';
    if (n) e.n = (n[0].toUpperCase() + n.slice(1)).slice(0, 60);
    if (notes.length) e.o = notes.join(', ').slice(0, 60);
    return e;
  }
  const hasAmount = (e) => e.s != null || e.r != null || e.d != null || e.k != null || e.w != null;
  // one line can hold several: "10 push-ups, one set, 10 pull-ups, one set, jump rope 30 minutes"
  function parseLine(line) {
    const out = [];
    line.split(/[;\n]|,(?!\d{3})(?=\s|\D)|\s\|\s/).forEach((p) => {
      if (!p.trim()) return;
      const e = parseEx(p), prev = out[out.length - 1];
      if (e.n) out.push(e);
      else if (prev) Object.entries(e).forEach(([k, v]) => { if (k === 'o') prev.o = prev.o ? `${prev.o}, ${v}` : v; else if (prev[k] == null) prev[k] = v; });
      else if (hasAmount(e) || e.o) out.push(e);
    });
    return out;
  }
  const REST = /^\W*(?:complete |full |active )?(?:rest|off|rest ?day|day off|recovery|holiday)(?: day)?\W*$/i;
  const HEADER_WORDS = /^(?:\W|\b(?:s\.?no|no|day|days|date|exercises?|workouts?|activity|name|movement|sets?|reps?|repetitions?|time|duration|minutes?|mins?|weight|load|kg|rest|notes?|remarks?|distance|and|or)\b)+$/i;

  function parse(text) {
    const days = {}, loose = [], unused = [];
    let cur = null, wait = null; // wait: words after the day name that are a title if exercises follow
    const put = (d, e) => { (days[d] = days[d] || { t: '', x: [] }).x.push(e); };
    const flush = () => { if (wait && cur) parseLine(wait).filter((e) => e.n).forEach((e) => cur.forEach((d) => put(d, { ...e }))); wait = null; };
    const addLine = (line) => {
      const list = parseLine(line);
      if (cur && list.length && !list[0].n) { // only "3 x 10": belongs to the exercise above
        const e = list.shift();
        cur.forEach((d) => { const x = days[d] && days[d].x, p = x && x[x.length - 1]; if (p) Object.entries(e).forEach(([k, v]) => { if (p[k] == null) p[k] = v; }); });
      }
      list.filter((e) => e.n).forEach((e) => {
        if (!hasAmount(e) && (/:\s*$/.test(line) || line.length > 70)) { unused.push(line.trim()); return; }
        if (cur) cur.forEach((d) => put(d, { ...e })); else loose.push(e);
      });
    };
    text.replace(/\r/g, '').split('\n').forEach((raw) => {
      const line = raw.replace(/\s+/g, ' ').trim();
      if (!line || HEADER_WORDS.test(line) && !heading(line)) return;
      const h = heading(line);
      if (h) {
        flush(); cur = h.days;
        cur.forEach((d) => { days[d] = days[d] || { t: '', x: [] }; });
        if (!h.rest || REST.test(h.rest)) return;
        if (parseLine(h.rest).some(hasAmount)) addLine(h.rest); else wait = h.rest;
        return;
      }
      if (REST.test(line)) { wait = null; return; }
      if (wait) { const t = wait; wait = null; cur.forEach((d) => { days[d].t = t.replace(/^\W+|\W+$/g, '').slice(0, 40); }); }
      addLine(line);
    });
    flush();
    return { days, loose, unused };
  }

  // ---------- back to text, for editing the whole week ----------
  function exText(e) {
    const a = [];
    if (e.s != null && e.r != null) a.push(`${e.s} x ${e.r}`);
    else if (e.s != null && e.d != null) a.push(`${e.s} x ${e.d}`);
    else if (e.s != null) a.push(`${e.s} ${e.s === 1 ? 'set' : 'sets'}`);
    else if (e.r != null) a.push(`${e.r} reps`);
    if (e.d != null && !(e.s != null && e.r == null)) a.push(e.d);
    if (e.k) a.push(e.k);
    if (e.w) a.push(e.w);
    if (e.o) a.push(`(${e.o})`);
    return `${e.n} ${a.join(' ')}`.trim();
  }
  const toText = (days) => [1, 2, 3, 4, 5, 6, 7].map((d) => { const x = days && days[d];
    return `${DAYS[d - 1]}${x && x.t ? `: ${x.t}` : ''}\n${x && x.x.length ? x.x.map(exText).join('\n') : 'Rest'}`; }).join('\n\n');
  // how it reads in the list: "3 sets × 10 · 20 kg"
  function exInfo(e) {
    const a = [], set = e.s != null ? `${e.s} ${e.s === 1 ? 'set' : 'sets'}` : '';
    const reps = e.r == null ? '' : e.r === 'max' ? 'as many as you can' : `${e.r} ${String(e.r) === '1' ? 'rep' : 'reps'}`;
    if (set && reps) a.push(`${set} × ${reps}`); else if (set && e.d) a.push(`${set} × ${e.d}`); else if (set || reps) a.push(set || reps);
    if (e.d && !(set && !reps)) a.push(e.d);
    if (e.k) a.push(e.k);
    if (e.w) a.push(e.w);
    if (e.o) a.push(e.o);
    return a.join(' · ');
  }
  // a file with "Week 1", "Week 2"...: let the person choose one
  function weeks(text) {
    const out = []; let cur = null;
    text.split('\n').forEach((l) => {
      const m = l.match(/^\W*week\s*[-:#]?\s*(\d{1,2}|one|two|three|four)\b(?!\s*(?:plan|program|challenge))\W*(.*)$/i);
      if (m) { const name = `Week ${NUM[m[1].toLowerCase()] || +m[1]}`; cur = out.find((w) => w.name === name); if (!cur) out.push(cur = { name, text: '' }); if (m[2]) cur.text += m[2] + '\n'; } else if (cur) cur.text += l + '\n';
    });
    return out.length > 1 ? out : [];
  }

  // ---------- tables (Excel, CSV, Word tables, PDF tables) → text ----------
  const clean = (c) => String(c == null ? '' : c).replace(/[ \t]+/g, ' ').trim();
  const COLS = [['day', /^(day|days|weekday)$/i], ['name', /^(exercises?( name)?|workouts?|activit(y|ies)|movements?|name|training)$/i], ['sets', /^(no\.? of )?sets?$/i], ['reps', /^(no\.? of )?(reps?|repetitions?|reps? ?\/ ?time|count)$/i],
    ['min', /^(time|duration|minutes?|mins?)( ?\(?min(ute)?s?\)?)?$/i], ['sec', /^(seconds?|secs?|time ?\(?secs?(onds?)?\)?)$/i], ['kg', /^(weights?|load|kgs?)( ?\(?kgs?\)?)?$/i], ['rest', /^rest( ?(time|period))?( ?\(?(s|secs?|seconds|min|mins)\)?)?$/i], ['km', /^distance( ?\(?kms?\)?)?$/i], ['note', /^(notes?|remarks?|comments?|instructions?|tips?)$/i], ['week', /^week$/i]];
  const colOf = (c) => (COLS.find(([, re]) => re.test(clean(c))) || [])[0];
  const isDay = (c) => { const h = heading(clean(c)); return h && h.days.length === 1 && (!h.rest || h.rest.length < 30) && !/\d+\s*(x|sets|reps|min)/i.test(h.rest) ? h : null; };
  function rowsToText(rows, name) {
    rows = rows.map((r) => r.map(clean));
    const out = [];
    const nm = name && heading(name); if (nm || /^week\s*\d+$/i.test(name || '')) out.push(name);
    let mode = null, cols = [], buf = null, last = { day: '', week: '' };
    const flush = () => { if (buf) buf.forEach((b) => { out.push(b.head, ...b.lines, ''); }); buf = null; };
    rows.forEach((r) => {
      const full = r.filter(Boolean);
      if (!full.length) return;
      if (full.length === 1 && /^\W*week\s*\d+/i.test(full[0])) { flush(); mode = null; out.push(full[0]); return; }
      if (full.filter(isDay).length >= 2) { // days across the top
        flush(); mode = 'days'; buf = []; cols = r.map((c) => { if (!c || !isDay(c)) return null; const b = { head: c, lines: [] }; buf.push(b); return b; });
        return;
      }
      const kinds = r.map(colOf);
      if (kinds.filter(Boolean).length >= 2 && kinds.includes('name')) { flush(); mode = 'cols'; cols = kinds; last = { day: '', week: '' }; return; }
      if (mode === 'days') {
        r.forEach((c, i) => { if (c && cols[i]) cols[i].lines.push(...c.split('\n')); });
        return;
      }
      if (mode === 'cols') {
        const g = {}; r.forEach((c, i) => { if (c && cols[i]) g[cols[i]] = c.replace(/\n/g, ' '); });
        if (g.week && g.week !== last.week) { last.week = g.week; out.push(`Week ${g.week.replace(/\D+/g, '') || g.week}`); }
        if (g.day && g.day !== last.day) { last.day = g.day; out.push(g.day); }
        if (!g.day && !g.sets && !g.reps && full.length === 1 && heading(full[0])) { out.push(full[0]); return; }
        if (!g.name) return;
        const num = (v) => /^\d+([.,]\d+)?(\s*(-|–|to)\s*\d+)?$/.test(v || '');
        let s = g.name;
        const timed = g.reps && !num(g.reps) && /\d/.test(g.reps);
        if (g.sets && num(g.sets) && g.reps && (num(g.reps) || timed)) s += ` ${parseInt(g.sets, 10)} x ${g.reps}`;
        else { if (g.sets) s += num(g.sets) ? ` ${parseInt(g.sets, 10)} sets` : ` ${g.sets}`; if (g.reps) s += num(g.reps) ? ` ${g.reps} reps` : ` ${g.reps}`; }
        if (g.min) s += num(g.min) ? ` ${g.min} min` : ` ${g.min}`;
        if (g.sec) s += num(g.sec) ? ` ${g.sec} sec` : ` ${g.sec}`;
        if (g.km) s += num(g.km) ? ` ${g.km} km` : ` ${g.km}`;
        if (g.kg) s += num(g.kg) ? ` ${g.kg} kg` : /^\D+$/.test(g.kg) ? ` (${g.kg})` : ` ${g.kg}`;
        if (g.rest) s += /[a-z]/i.test(g.rest) ? ` (rest ${g.rest.replace(/^rest\s*/i, '')})` : ` (rest ${g.rest} sec)`;
        if (g.note) s += ` (${g.note.replace(/[()]/g, ' ').slice(0, 50)})`;
        out.push(s.replace(/,/g, ' '));
        return;
      }
      // no headings: a day in the first cell, then exercises; numbers belong to the exercise before them
      let cells = full, line = '';
      if (heading(cells[0]) && cells.length > 1) { out.push(cells[0]); cells = cells.slice(1); }
      const nums = [];
      const end = () => { if (line) out.push(line + (nums.length === 2 ? ` ${nums[0]} x ${nums[1]}` : nums.length ? ` ${nums.join(' ')}` : '')); line = ''; nums.length = 0; };
      cells.forEach((c) => {
        if (/\n/.test(c)) { end(); out.push(...c.split('\n')); } else if (/^\d+$/.test(c) && line) nums.push(c);
        else if (parseEx(c).n || !line) { end(); line = c; } else line += ` ${c}`;
      });
      end();
    });
    flush();
    return out.join('\n');
  }

  // ---------- files ----------
  const fail = (msg) => { const e = new Error(msg); e.plain = msg; return e; };
  async function unzip(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf); let e = buf.byteLength - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw fail('This file looks damaged, so I could not open it.');
    if (typeof DecompressionStream === 'undefined') throw fail('This browser is too old to open Excel or Word files. Update it, or save the plan as a CSV file.');
    const files = {}; let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0; i--) {
      const m = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
      files[new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl))] = async () => {
        const s = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), data = u.subarray(s, s + size);
        return m === 0 ? new TextDecoder().decode(data) : new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      };
      p += 46 + nl + xl + cl;
    }
    return files;
  }
  const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
  const tags = (n, t) => [...n.getElementsByTagNameNS('*', t)];
  async function readXlsx(buf) {
    const z = await unzip(buf);
    if (!z['xl/workbook.xml']) throw fail('This does not look like an Excel file.');
    const strings = z['xl/sharedStrings.xml'] ? tags(xml(await z['xl/sharedStrings.xml']()), 'si').map((s) => tags(s, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('')) : [];
    // cells Excel turned into dates ("10-12" becomes 10 December) can't be trusted
    let dateStyle = new Set();
    if (z['xl/styles.xml']) {
      const st = xml(await z['xl/styles.xml']()), xf = tags(st, 'cellXfs')[0];
      const custom = {}; tags(st, 'numFmt').forEach((f) => { custom[f.getAttribute('numFmtId')] = /[dy]/i.test(f.getAttribute('formatCode').replace(/"[^"]*"|\[[^\]]*\]/g, '')); });
      if (xf) dateStyle = new Set([...xf.children].map((x, i) => [i, +x.getAttribute('numFmtId')]).filter(([, id]) => (id >= 14 && id <= 17) || custom[id]).map(([i]) => i));
    }
    const rels = {}; tags(xml(await z['xl/_rels/workbook.xml.rels']()), 'Relationship').forEach((r) => { rels[r.getAttribute('Id')] = r.getAttribute('Target'); });
    const parts = [], warn = new Set();
    for (const s of tags(xml(await z['xl/workbook.xml']()), 'sheet')) {
      if (s.getAttribute('state') && s.getAttribute('state') !== 'visible') continue;
      const id = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      const f = z[(rels[id] || '').replace(/^\//, '').replace(/^(?!xl\/)/, 'xl/')];
      if (!f) continue;
      const rows = tags(xml(await f()), 'row').slice(0, 1000).map((r) => {
        const row = [];
        tags(r, 'c').forEach((c, i) => {
          const ref = (c.getAttribute('r') || '').match(/^[A-Z]+/), col = ref ? [...ref[0]].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1 : i;
          const t = c.getAttribute('t'), val = (tags(c, 'v')[0] || {}).textContent;
          let out = t === 's' ? strings[+val] : t === 'inlineStr' ? tags(c, 't').map((x) => x.textContent).join('') : val;
          if (out && t !== 's' && t !== 'str' && t !== 'inlineStr' && dateStyle.has(+c.getAttribute('s'))) {
            const w = new Date(Date.UTC(1899, 11, 30) + out * 864e5); out = `${w.getUTCDate()}-${w.getUTCMonth() + 1}`;
            warn.add('Excel had turned some cells into dates, like "10-12" into 10 December. Check those numbers.');
          } else if (out && !t && /^\d+\.\d{4,}/.test(out)) out = String(Math.round(out * 100) / 100);
          if (col < 60) row[col] = out;
        });
        return Array.from(row, (x) => (x == null ? '' : x));
      });
      parts.push(rowsToText(rows, s.getAttribute('name')));
    }
    return { text: parts.filter((p) => p.trim()).join('\n\n'), warn: [...warn] };
  }
  async function readDocx(buf) {
    const z = await unzip(buf);
    if (!z['word/document.xml']) throw fail('This does not look like a Word file.');
    const body = tags(xml(await z['word/document.xml']()), 'body')[0];
    const para = (p) => { let s = ''; const walk = (n) => [...n.childNodes].forEach((c) => { if (c.localName === 't') s += c.textContent; else if (c.localName === 'br') s += '\n'; else if (c.localName === 'tab') s += ' '; else walk(c); }); walk(p); return s; };
    const out = [...body.children].map((n) => (n.localName === 'p' ? para(n) : n.localName === 'tbl' ? rowsToText(tags(n, 'tr').map((r) => tags(r, 'tc').map((c) => tags(c, 'p').map(para).join('\n')))) : ''));
    return { text: out.join('\n'), warn: [] };
  }
  function readCsv(s) {
    const head = s.slice(0, 2000), sep = [',', ';', '\t'].map((c) => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = [[]]; let c = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const x = s[i];
      if (q) { if (x === '"' && s[i + 1] === '"') { c += '"'; i++; } else if (x === '"') q = false; else c += x; } else if (x === '"' && !c) q = true;
      else if (x === sep) { rows[rows.length - 1].push(c); c = ''; } else if (x === '\n') { rows[rows.length - 1].push(c); c = ''; rows.push([]); } else if (x !== '\r') c += x;
    }
    rows[rows.length - 1].push(c);
    return { text: rowsToText(rows), warn: [] };
  }
  const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(fail('The PDF reader did not load. Check your internet and try again.')); document.head.appendChild(s); });
  // pieces of text with positions → rows of cells
  function layout(items) {
    const rows = [];
    items.filter((i) => i.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x).forEach((i) => {
      const r = rows.find((q) => Math.abs(q.y - i.y) < Math.max(2, i.h * 0.4));
      if (r) r.items.push(i); else rows.push({ y: i.y, items: [i] });
    });
    return rows.map((r) => {
      const cells = [];
      r.items.sort((a, b) => a.x - b.x).forEach((i) => {
        const p = cells[cells.length - 1], gap = p ? i.x - p.x2 : 0;
        if (p && gap < i.h * 0.9) { p.s += (gap > i.h * 0.12 && !/\s$/.test(p.s) ? ' ' : '') + i.s; p.x2 = i.x + i.w; } else cells.push({ s: i.s, x: i.x, x2: i.x + i.w });
      });
      return cells.map((c) => ({ ...c, s: c.s.trim() }));
    });
  }
  // under a heading row, each cell goes in the column it sits below
  function align(rows) {
    let head = null;
    return rows.map((r) => {
      const isHead = r.filter((c) => isDay(c.s)).length >= 2 || (r.filter((c) => colOf(c.s)).length >= 2 && r.some((c) => colOf(c.s) === 'name'));
      if (isHead) { head = r; return r.map((c) => c.s); }
      if (!head || (r.length === 1 && heading(r[0].s)) || (r.length === 1 && /^week/i.test(r[0].s))) return r.map((c) => c.s);
      const out = head.map(() => '');
      r.forEach((c) => {
        let best = 0, bd = Infinity;
        head.forEach((h, i) => { const over = Math.min(c.x2, h.x2) - Math.max(c.x, h.x), d = over > 0 ? -over : Math.min(Math.abs(c.x - h.x), Math.abs((c.x + c.x2) / 2 - (h.x + h.x2) / 2)); if (d < bd) { bd = d; best = i; } });
        out[best] = out[best] ? `${out[best]} ${c.s}` : c.s;
      });
      return out;
    });
  }
  async function readPdf(buf) {
    if (!window.pdfjsLib) { await script('vendor/pdf.min.js'); await script('vendor/pdf.worker.min.js'); }
    let doc;
    try { doc = await window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise; }
    catch (e) { throw fail(/password/i.test(e.name + e.message) ? 'This PDF is locked with a password. Save a copy without the password and try again.' : 'I could not open this PDF. It may be damaged.'); }
    const rows = [];
    for (let p = 1; p <= Math.min(doc.numPages, 30); p++) {
      const c = await (await doc.getPage(p)).getTextContent();
      rows.push(...layout(c.items.filter((i) => i.str != null).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height || 10 }))));
    }
    const pages = doc.numPages; doc.destroy();
    if (!rows.length) throw fail('This PDF is a picture (a photo or scan), so there are no words in it for me to read. Type the plan instead.');
    return { text: rowsToText(align(rows)), warn: pages > 30 ? ['I read the first 30 pages only.'] : [] };
  }
  async function readFile(file) {
    if (file.size > 20e6) throw fail('This file is too big. The limit is 20 MB.');
    const buf = await file.arrayBuffer(), b = new Uint8Array(buf.slice(0, 8)), ext = (file.name.match(/\.(\w+)$/) || [])[1] || '';
    const sig = String.fromCharCode(...b);
    if (sig.startsWith('%PDF')) return readPdf(buf);
    if (sig.startsWith('PK')) return /^docx$/i.test(ext) ? readDocx(buf) : readXlsx(buf);
    if (b[0] === 0xd0 && b[1] === 0xcf) throw fail('This is an old or locked Office file. Open it, save it as .xlsx (without a password), and import that.');
    if (/^(csv|tsv|txt|md)$/i.test(ext) || /^text\//.test(file.type)) {
      const s = new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(buf).replace(/^\ufeff/, '');
      return /^(csv|tsv)$/i.test(ext) ? readCsv(s) : { text: s, warn: [] };
    }
    throw fail('I can read PDF, Excel (.xlsx), Word (.docx), CSV and text files. This is a different kind of file.');
  }
  window.PLAN = { DAYS, parse, parseLine, parseEx, toText, exText, exInfo, weeks, readFile, rowsToText };
})();
