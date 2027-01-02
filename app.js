/* Streak: habits + fitness tracker. All data lives in localStorage on this device. */
(() => {
  'use strict';

  const KEY = 'streak-app-v1';
  const $ = (id) => document.getElementById(id);

  // ---------- storage ----------
  const blank = () => ({ habits: [], log: {}, profile: null, foods: {}, workout: null });
  let state, saved = null; // saved: the text last read or written, to notice another open copy of the app
  try { saved = localStorage.getItem(KEY); } catch { /* blocked */ }
  try { state = Object.assign(blank(), JSON.parse(saved) || {}); }
  catch { state = blank(); }
  const save = () => {
    const t = state.log[todayKey()], g = t && t.food && t.food.length ? goalCals() : 0;
    if (g) t.goal = g; // each day keeps the calorie goal it had, so a new goal doesn't rewrite old days in the overview
    cheerReady(); cheerSoon();
    try { const s = JSON.stringify(state); localStorage.setItem(KEY, s); saved = s; }
    catch { toast('Could not save: storage is full or blocked'); }
  };

  // ---------- dates ----------
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const todayKey = () => keyOf(new Date());
  let current = todayKey();

  const day = (k = current) => {
    if (!state.log[k]) state.log[k] = { habits: {}, food: [], ex: [], water: 0 };
    return state.log[k];
  };
  const peek = (k) => state.log[k] || { habits: {}, food: [], ex: [], water: 0 };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sum = (arr, f) => arr.reduce((a, x) => a + (Number(x[f]) || 0), 0);

  // ---------- toast ----------
  let toastTimer, undoAll = null, undoCount = 0, allRemovals = true, lastAlone = false;
  function toast(msg, undo, alone) { // alone: Undo takes back only this change, not the ones before it
    const t = $('toast');
    if (undo) {
      const before = !alone && !lastAlone && t.classList.contains('show') ? undoAll : null, last = undo;
      undoCount = before ? undoCount + 1 : 1;
      undo = undoAll = () => { undoAll = null; last(); if (before) before(); };
      allRemovals = (before ? allRemovals : true) && msg.startsWith('Removed');
      if (before) msg = allRemovals ? `Removed ${undoCount} items` : `${undoCount} changes`;
      lastAlone = !!alone;
    } else undoAll = null;
    t.textContent = msg;
    t.classList.toggle('has-undo', !!undo);
    if (undo) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Undo';
      let used = false;
      // right after a swipe the browser can swallow the click, so the finger lifting off counts too (a moment later, or a real click would land on what is under it)
      b.onpointerup = () => setTimeout(() => b.onclick(), 80);
      b.onclick = () => { if (used) return; used = true; t.classList.remove('show'); clearTimeout(toastTimer); undo(); };
      t.appendChild(b);
    }
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), undo ? 5000 : 1800);
  }

  // ---------- swipe a row to the right to remove it (touch, mouse or trackpad drag) ----------
  // Move and release are followed on the whole window, so leaving the row or a very quick flick can't lose them.
  // A removal redraws the list, so all waiting removals happen together once no swipe is in progress.
  let swiping = false;
  const removals = [];
  let removeTimer = null;
  const flushRemovals = () => { removeTimer = null; if (!swiping) removals.splice(0).forEach((f) => f()); };
  const flushSoon = (ms) => { clearTimeout(removeTimer); removeTimer = setTimeout(flushRemovals, ms); };
  const atEdge = (e) => e.pointerType === 'touch' && (e.clientX < 16 || e.clientX > innerWidth - 16); // the phone's own back swipe starts there
  function swipeable(container, onRemove) {
    let el = null, pid = null, x0 = 0, y0 = 0, dx = 0, drag = false, block = false;
    const limit = () => Math.min(100, el.offsetWidth * 0.35);
    const reset = (s) => { s.style.transform = ''; s.classList.remove('dragging'); s.parentElement.classList.remove('far'); };
    function track(x, y) {
      dx = x - x0; const dy = y - y0;
      if (!drag) {
        if (dx < -10 && -dx > Math.abs(dy) * 1.2) { finish(false); return; } // to the left is the next page, see below
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          drag = true; el.classList.add('dragging');
          try { container.setPointerCapture(pid); } catch { /* pointer already released */ }
        } else { if (Math.abs(dy) > 12) finish(false); return; }
      }
      dx = Math.max(0, dx);
      el.style.transform = `translateX(${dx}px)`;
      el.parentElement.classList.toggle('far', dx > limit());
    }
    function finish(released) {
      if (!el) return;
      const s = el, gone = released && drag && dx > limit();
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      if (drag) { block = true; setTimeout(() => { block = false; }, 50); }
      el = null; swiping = false;
      if (gone) {
        s.classList.remove('dragging'); s.dataset.gone = '1';
        s.style.transform = 'translateX(110%)';
        if (navigator.vibrate) navigator.vibrate(10);
        const id = s.dataset.id;
        removals.push(() => onRemove(id)); flushSoon(160);
      } else { reset(s); if (removals.length) flushSoon(removeTimer ? 160 : 0); }
    }
    const move = (e) => {
      if (!el || e.pointerId !== pid) return;
      if (e.pointerType === 'mouse' && !(e.buttons & 1)) { finish(true); return; } // the release happened where we couldn't see it
      track(e.clientX, e.clientY);
    };
    const up = (e) => { if (el && e.pointerId === pid) { track(e.clientX, e.clientY); finish(true); } };
    const cancel = (e) => { if (e.pointerId === pid) finish(false); };
    container.addEventListener('pointerdown', (e) => {
      const s = e.target.closest('.swipe');
      if (!s || s.dataset.gone || e.button > 0 || atEdge(e) || e.target.closest('input,select,textarea')) return;
      if (el) { if (e.pointerType === 'touch' && !e.isPrimary) return; finish(false); }
      el = s; pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = 0; drag = false; swiping = true;
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    });
    container.addEventListener('dragstart', (e) => e.preventDefault()); // the browser's own drag-and-drop would cut the swipe short
    // a swipe shouldn't also count as a tap
    container.addEventListener('click', (e) => { if (block) { e.stopPropagation(); e.preventDefault(); block = false; } }, true);
  }
  const swipeWrap = (tag, inner) => `<${tag} class="sw-wrap"><div class="sw-bg" aria-hidden="true"><span>Remove</span></div>${inner}</${tag}>`;

  // small forms that open on a tap: a tap anywhere outside folds them; scrolling doesn't, nor a panel opened on top
  function foldOutside(id, close) {
    const el = $(id); let down = null;
    document.addEventListener('pointerdown', (e) => { down = el.classList.contains('hidden') || el.contains(e.target) || e.target.closest('.sheet, #modal') ? null : [e.clientX, e.clientY]; }, true);
    document.addEventListener('pointerup', (e) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 10) {
        if (el.contains(document.activeElement)) document.activeElement.blur(); // saves what was typed
        setTimeout(close, 60);
      }
      down = null;
    }, true);
  }

  // ---------- in-page confirm (browser confirm() is blocked in some previews) ----------
  function ask(msg, yes = 'Yes', alt = '') { // with alt, a second choice: answers true, 'alt' or false
    return new Promise((resolve) => {
      $('modalText').textContent = msg;
      $('modalYes').textContent = yes;
      $('modalAlt').textContent = alt; $('modalAlt').classList.toggle('hidden', !alt);
      $('modal').classList.toggle('three', !!alt);
      $('modalYes').classList.toggle('danger', !alt); $('modalYes').classList.toggle('primary', !!alt);
      $('modal').classList.remove('hidden');
      const done = (v) => { $('modal').classList.add('hidden'); $('modalYes').onclick = $('modalNo').onclick = $('modalAlt').onclick = null; resolve(v); };
      $('modalAlt').onclick = () => done('alt');
      $('modalYes').onclick = () => done(true);
      $('modalNo').onclick = () => done(false);
    });
  }

  // ---------- tabs ----------
  let view = 'habits';
  function show(v) {
    view = v;
    document.querySelectorAll('.view').forEach((el) => el.classList.toggle('active', el.id === 'view-' + v));
    document.querySelectorAll('.tab').forEach((el) => el.classList.toggle('active', el.dataset.view === v));
    window.scrollTo(0, 0);
    render();
  }
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));

  // ---------- swipe sideways to the next or previous page ----------
  // A swipe to the right that starts on something you can swipe away belongs to that row (see swipeable).
  const PAGES = ['habits', 'food', 'workout', 'goals'];
  {
    let on = false, drag = false, pid, x0, y0, t0, dx, row, page, block = false;
    const scrolls = (n) => { for (; n && n !== document.body; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true; return false; };
    const rest = () => { if (page) { page.style.transform = page.style.opacity = ''; page.classList.remove('moving'); } };
    const end = (e) => {
      if (!on || (e && e.pointerId !== pid)) return;
      on = false; if (!drag) return;
      drag = false; block = true; setTimeout(() => { block = false; }, 60);
      const to = PAGES[PAGES.indexOf(view) + (dx < 0 ? 1 : -1)], far = Math.abs(dx), quick = far > 36 && far / (Date.now() - t0) > 0.4;
      const go = e && e.type === 'pointerup' && to && (far > Math.min(90, innerWidth * 0.24) || quick), left = dx < 0;
      rest(); if (!go) return;
      if (document.activeElement && page.contains(document.activeElement)) document.activeElement.blur(); // saves what was typed
      show(to);
      const next = $('view-' + to); next.classList.add(left ? 'from-right' : 'from-left');
      setTimeout(() => next.classList.remove('from-right', 'from-left'), 260);
    };
    document.addEventListener('pointerdown', (e) => {
      if (on) { dx = 0; end({ pointerId: pid, type: 'pointercancel' }); return; } // a second finger: not a swipe
      const n = e.target, a = document.activeElement;
      if (e.pointerType === 'mouse' || !e.isPrimary || atEdge(e) || onTop() || n.closest('.sheet, .toast') || (n === a && /^(INPUT|TEXTAREA)$/.test(n.tagName)) || scrolls(n)) return;
      on = true; drag = false; pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); dx = 0; row = !!n.closest('.swipe'); page = $('view-' + view);
    });
    document.addEventListener('pointermove', (e) => {
      if (!on || e.pointerId !== pid) return;
      dx = e.clientX - x0; const dy = Math.abs(e.clientY - y0);
      if (!drag) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > dy * 1.2) { if (row && dx > 0) { on = false; return; } drag = true; page.classList.add('moving'); } else { if (dy > 12) on = false; return; }
      }
      const way = PAGES[PAGES.indexOf(view) + (dx < 0 ? 1 : -1)];
      page.style.transform = `translateX(${way ? dx : dx * 0.18}px)`; page.style.opacity = way ? 1 - Math.min(0.7, Math.abs(dx) / innerWidth) : 1;
    });
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
    document.addEventListener('click', (e) => { if (block) { block = false; e.stopPropagation(); e.preventDefault(); } }, true); // a swipe isn't also a tap
  }

  // ---------- header: name and Overview on Habits and Food, week on Workout ----------
  const monthOf = (k) => k.slice(0, 7);
  let month = monthOf(todayKey()); // the month shown in the habit opened with the dots; the small tiles always show this month
  const addMonths = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  [['prevDay', -7], ['nextDay', 7]].forEach(([i, by]) => $(i).addEventListener('click', () => { wday = addDays(wday, by); render(); }));

  function renderHeader() {
    const t = todayKey();
    ['prevDay', 'nextDay'].forEach((i) => $(i).classList.toggle('off', view === 'goals')); // a goal isn't for one day
    const named = view === 'habits' || view === 'food';
    document.querySelector('.top').classList.toggle('named', named);
    if (named) {
      $('topName').textContent = view === 'food' ? 'Food' : fromKey(t).toLocaleDateString(undefined, { month: 'long' });
      $('ovBtn').classList.toggle('hidden', view !== 'habits'); $('foBtn').classList.toggle('hidden', view !== 'food');
      renderOldDay(); return;
    }
    if (view === 'goals') { $('dateLabel').textContent = 'Goals'; $('dateSub').textContent = ''; return; }
    if (view === 'workout') {
      const a = monday(wday), b = addDays(a, 6), now = monday(t), f = (k) => fromKey(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      $('dateLabel').textContent = a === now ? 'This week' : a === addDays(now, 7) ? 'Next week' : a === addDays(now, -7) ? 'Last week' : f(a);
      $('dateSub').textContent = `${f(a)} – ${f(b)}`;
      $('nextDay').disabled = a >= addDays(now, 7 * 52);
      return;
    }
  }

  // Food shows today; another day is opened from the Overview, and a line on top then says which day it is
  function renderOldDay() {
    const t = todayKey(), old = current !== t;
    $('oldDay').classList.toggle('hidden', !old); if (!old) return;
    const date = fromKey(current).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', ...(current.slice(0, 4) === t.slice(0, 4) ? {} : { year: 'numeric' }) });
    $('dayText').innerHTML = `${esc(date)}${current === addDays(t, -1) ? '<small>Yesterday</small>' : ''}`;
  }
  const goDay = (k) => { current = k; render(); };
  $('dayBack').addEventListener('click', () => { goDay(todayKey()); window.scrollTo(0, 0); });

  // ---------- calorie goal ----------
  const ageOf = (p) => {
    if (!p.dob) return p.age || null; // people who typed an age before there was a date of birth
    const [y, m, d] = p.dob.split('-').map(Number), n = new Date();
    return n.getFullYear() - y - (n.getMonth() + 1 < m || (n.getMonth() + 1 === m && n.getDate() < d) ? 1 : 0);
  };
  const missing = (p) => { p = p || {}; const a = ageOf(p); return [[a >= 13 && a <= 110, 'date of birth'], [p.sex, 'sex'], [p.height, 'height'], [p.weight, 'weight']].filter(([ok]) => !ok).map(([, n]) => n); };
  // the target weight against today's decides lose, keep or gain; p.goal keeps the direction from when the target was set.
  // Moderate or Extreme and the level then pick the number from the chart in formulas.js
  const FX = window.FORMULAS;
  function aim(p) {
    let dir = 0, reached = false;
    if (p.target) {
      const diff = p.target - p.weight, d = Math.sign(p.goal || 0) || Math.sign(diff);
      reached = diff * d < 0.3 && diff * d > -2; // there, or a little past it: hold
      dir = reached ? 0 : Math.sign(diff);
    }
    const thin = dir < 0 && ageOf(p) >= 18 && p.weight / (p.height / 100) ** 2 < 18.5; // already underweight: no cut
    const young = dir < 0 && ageOf(p) < 18; // under 18: no extreme loss
    const speed = p.speed === 'extreme' && !young ? 'extreme' : 'moderate', hold = !dir || thin, level = (hold ? p.keepLevel : p.level) || 1;
    const way = hold ? 'keep' : dir > 0 ? 'gain' : 'lose', base = hold ? FX.keep[level - 1] : FX[way][speed][level - 1];
    const nudge = p.nudge && p.nudge.way === way ? p.nudge.n : 0; // steps you accepted from the weight check
    return { dir, reached, thin, young, speed, hold, level, way, nudge, x: base + nudge };
  }
  function calc(p) {
    if (!p || missing(p).length) return null;
    const way = aim(p), raw = Math.round(p.weight * FX.poundsPerKg * way.x), floor = FX.lowest[p.sex] || FX.lowest.male;
    return {
      goal: p.override ? Number(p.override) : Math.max(floor, raw),
      raw, floor, way,
      protein: Math.round(p.weight * (p.weight > 90 ? FX.protein.above90 : FX.protein.upTo90)),
      floored: raw < floor && !p.override,
    };
  }
  const goalCals = () => (calc(state.profile) || {}).goal || 0;

  // ---------- habits: one month calendar per habit ----------
  const COLORS = ['#34dbb9', '#4ba3f7', '#9982f8', '#4ddae9', '#6180fe', '#7eeca8', '#37c2ef', '#c48bee'];
  // habits made before the Tide colours (Jan 2027) have one of these saved; each is shown as the new colour in the same place
  const OLD_COLORS = ['#22c55e', '#3b82f6', '#a855f7', '#f97316', '#ec4899', '#eab308', '#14b8a6', '#ef4444'];
  const tint = (c) => COLORS[OLD_COLORS.indexOf(c)] || c || COLORS[0];
  const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']; // weeks start on Monday
  const isDone = (h, k) => !!peek(k).habits[h.id];

  function streak(h) {
    // consecutive done days ending today (or yesterday, if today isn't ticked yet)
    let k = todayKey(), n = 0;
    if (!isDone(h, k)) k = addDays(k, -1); // today still counts as open
    for (let i = 0; i < 3650; i++) { if (isDone(h, k)) n++; else if (!restDay(h, k)) break; k = addDays(k, -1); }
    return n;
  }
  function best(h) {
    const keys = Object.keys(state.log).filter((k) => state.log[k].habits[h.id]).sort();
    let b = 0, run = 0, prev = null;
    const joined = (a, b) => { let k = addDays(a, 1); while (k < b && restDay(h, k)) k = addDays(k, 1); return k === b; }; // planned rest days don't break it
    keys.forEach((k) => { run = prev && joined(prev, k) ? run + 1 : 1; b = Math.max(b, run); prev = k; });
    return b;
  }

  // a tile per habit: tap it to tick today. The dots button opens the whole month, where any day can be changed.
  let openHabit = null, popHabit = null; // the habit whose month is open; the one just ticked
  const TICKED = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg>';
  function monthHTML(h) {
    const t = todayKey(), big = openHabit === h.id, at = big ? month : monthOf(t), [y, m] = at.split('-').map(Number);
    const days = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    let done = 0, upto = 0;
    let cells = WEEK.map((d) => `<span class="wd">${d}</span>`).join('') + '<span></span>'.repeat(lead);
    for (let d = 1; d <= days; d++) {
      const k = `${at}-${pad(d)}`, on = isDone(h, k), future = k > t;
      if (!future) upto++;
      if (on) done++;
      const cls = `box${on ? ' on' : ''}${k === t ? ' today' : ''}${future ? ' later' : ''}${k === t && popHabit === h.id ? ' pop' : ''}`;
      const label = `${h.name}, ${fromKey(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
      cells += big ? `<button type="button" class="${cls}" data-h="${h.id}" data-k="${k}" ${future ? 'disabled' : ''} aria-pressed="${on}" aria-label="${esc(label)}">${d}</button>` : `<span class="${cls}">${d}</span>`;
    }
    const tick = isDone(h, t), name = esc(h.name), ofMonth = ovName(at, { month: 'long', ...(at.slice(0, 4) === t.slice(0, 4) ? {} : { year: 'numeric' }) });
    const stats = big ? `<div class="hc-stats"><span><b>${done}</b>/${upto} days</span><span><b>${upto ? Math.round((done / upto) * 100) : 0}%</b></span><span>In a row <b>${streak(h)}</b></span><span>Best <b>${best(h)}</b></span></div>` : '';
    return swipeWrap('div', `<article class="hcard swipe${big ? ' big' : ''}${tick ? ' done' : ''}" data-id="${h.id}" style="--c:${esc(tint(h.color))}">
      ${big ? '' : `<button type="button" class="hit" data-today="${h.id}" aria-pressed="${tick}" aria-label="${name}, today"></button>`}
      <header class="hc-head"><i aria-hidden="true">${TICKED}</i><h3>${name}</h3></header>${big ? `<div class="hc-month"><b>${ofMonth}</b><button type="button" class="icon-btn" data-by="-1" aria-label="Previous month">‹</button><button type="button" class="icon-btn" data-by="1" aria-label="Next month"${at >= monthOf(t) ? ' disabled' : ''}>›</button></div>` : ''}${stats}
      <div class="mgrid"${big ? '' : ' aria-hidden="true"'}>${cells}</div>${big ? `<div class="hc-do"><button type="button" class="btn" data-edit="${h.id}">Edit name or colour</button><p>Swipe this card right to delete the habit.</p></div>` : ''}
      <button type="button" class="hc-more" data-open="${h.id}" aria-expanded="${big}" aria-label="${big ? 'Close' : 'Open'} ${ofMonth} for ${name}">${big ? 'Close' : '⋯'}</button>
    </article>`).replace('class="sw-wrap"', `class="sw-wrap${big ? ' wide' : ''}"`);
  }

  function renderHabits() {
    const t = todayKey();
    const doneToday = state.habits.filter((h) => isDone(h, t)).length;
    $('habitSummary').textContent = state.habits.length
      ? `Today: ${doneToday} of ${state.habits.length} done`
      : 'Add your first habit, then tap it each day you do it.';
    renderStreak();
    $('habitCards').innerHTML = state.habits.map(monthHTML).join('');
    renderTip();
    $('newHabitBtn').classList.toggle('hidden', !$('habitForm').classList.contains('hidden'));
  }

  $('habitCards').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.open) {
      const id = b.dataset.open; openHabit = openHabit === id ? null : id; month = monthOf(todayKey()); renderHabits();
      const card = [...document.querySelectorAll('.hcard')].find((x) => x.dataset.id === id);
      card.querySelector('.hc-more').focus({ preventScroll: true }); card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    if (b.dataset.edit) { openEdit(b.dataset.edit); return; }
    if (b.dataset.by) {
      month = addMonths(month, +b.dataset.by); renderHabits();
      const s = $('habitCards').querySelector(`[data-by="${b.dataset.by}"]`); if (s && !s.disabled) s.focus({ preventScroll: true });
      return;
    }
    const id = b.dataset.today || b.dataset.h, k = b.dataset.today ? todayKey() : b.dataset.k, d = day(k);
    if (d.habits[id]) delete d.habits[id]; else d.habits[id] = true;
    popHabit = d.habits[id] && k === todayKey() ? id : null; // only today's box moves
    const at = b.dataset.today ? `[data-today="${id}"]` : `[data-h="${id}"][data-k="${k}"]`;
    save(); render(); popHabit = null;
    const again = $('habitCards').querySelector(at); if (again) again.focus({ preventScroll: true });
    if (d.habits[id] && navigator.vibrate) navigator.vibrate(12);
  });
  function removeHabit(id) {
    const i = state.habits.findIndex((x) => x.id === id);
    if (i < 0) return;
    const h = state.habits[i]; const ticks = {}, t = todayKey(), full = () => { ovLoad(); return picksNow().length > 0 && streakDay(t) === 'on'; }, was = full();
    Object.entries(state.log).forEach(([k, d]) => { if (d.habits[id]) { ticks[k] = d.habits[id]; delete d.habits[id]; } });
    state.habits.splice(i, 1); if (openHabit === id) openHabit = null;
    if (!was && full()) state.streak.shown = t; // the day is now complete only because a habit went: nothing to celebrate
    save(); render();
    toast(`Removed "${h.name}"`, () => {
      state.habits.splice(i, 0, h);
      Object.entries(ticks).forEach(([k, v]) => { day(k).habits[id] = v; });
      save(); render();
    });
  }
  swipeable($('habitCards'), (id) => { tipDone(); removeHabit(id); });
  // one hint about swiping and editing, until you've done one of them or tapped it away; the first tile nudges to the right once to show what it means
  let nudged = false;
  const tipSeen = () => state.tipHabits >= 2; // 2: the hint changed when swiping left began to change pages
  function tipDone() { if (!tipSeen()) { state.tipHabits = 2; $('habTip').classList.add('hidden'); save(); } }
  function renderTip() {
    const on = !tipSeen() && state.habits.length > 0; $('habTip').classList.toggle('hidden', !on);
    if (!on || nudged) return;
    nudged = true;
    setTimeout(() => { const w = $('habitCards').querySelector('.sw-wrap'); if (w && !tipSeen() && view === 'habits') { w.classList.add('nudge'); setTimeout(() => w.classList.remove('nudge'), 1700); } }, 900);
  }
  $('habTipOk').addEventListener('click', tipDone);

  // new habit form
  let newColor = COLORS[0];
  const swatches = (now) => COLORS.map((c) => `<button type="button" class="sw${c === now ? ' on' : ''}" style="--c:${c}" data-color="${c}" aria-label="Colour ${c}" aria-pressed="${c === now}"></button>`).join('');
  const renderSwatches = () => { $('habitColors').innerHTML = swatches(newColor); };
  $('habitColors').addEventListener('click', (e) => {
    const b = e.target.closest('[data-color]');
    if (b) { newColor = b.dataset.color; renderSwatches(); }
  });
  const openForm = (open) => {
    $('habitForm').classList.toggle('hidden', !open);
    $('newHabitBtn').classList.toggle('hidden', open);
    if (open) { newColor = COLORS[state.habits.length % COLORS.length]; renderSwatches(); $('habitName').focus(); }
  };
  $('newHabitBtn').addEventListener('click', () => openForm(true));
  $('habitCancel').addEventListener('click', () => openForm(false));
  foldOutside('habitForm', () => { if (!$('habitForm').classList.contains('hidden') && !$('habitName').value.trim()) openForm(false); });
  $('habitForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('habitName').value.trim();
    if (!name) return;
    state.habits.push({ id: uid(), name, color: newColor, days: [true, true, true, true, true, true, true], created: todayKey() });
    ensureHabit(); save();
    $('habitName').value = '';
    openForm(false); render();
    toast('Habit added');
  });

  // ---------- daily calorie summary (top of Food) ----------
  function renderCalories() {
    const d = peek(current);
    const eaten = sum(d.food, 'cal');
    const prot = sum(d.food, 'prot');
    const goal = goalCals();
    const left = goal ? goal - eaten : 0;
    $('calGoal').textContent = goal ? goal.toLocaleString() : 'Not set';
    $('calEaten').textContent = eaten.toLocaleString();
    const pGoal = (calc(state.profile) || {}).protein || 0;
    $('protEaten').textContent = Math.round(prot) + (pGoal ? ` / ${pGoal} g` : ' g');
    const pct = goal ? Math.min(1, eaten / goal) : 0;
    $('calRing').parentNode.style.setProperty('--p', Math.max(0, pct) * 100); // how far round the curved line goes
    $('calRing').parentNode.classList.toggle('empty-day', pct <= 0);
    $('calRing').classList.toggle('over', goal > 0 && left < 0);
    if (!goal) {
      $('calLeft').textContent = eaten.toLocaleString();
      $('calLeftLabel').textContent = 'kcal eaten';
    } else {
      $('calLeft').textContent = Math.abs(left).toLocaleString();
      $('calLeftLabel').textContent = left < 0 ? 'kcal over' : 'kcal left';
    }
  }

  // ---------- food ----------
  const mealNow = () => { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 21 ? 'Dinner' : 'Snack'; };
  let meal = mealNow(), mealFor = meal;
  // the day moves on to the next meal: so does the button, unless you are in the middle of typing
  function mealClock() { const m = mealNow(); if (m !== mealFor && !$('foodText').value.trim()) { mealFor = m; meal = m; } }
  function renderMealSeg() {
    document.querySelectorAll('#mealSeg button').forEach((b) => b.classList.toggle('on', b.dataset.meal === meal));
  }
  $('mealSeg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-meal]');
    if (b) { meal = b.dataset.meal; renderMealSeg(); }
  });
  // ---------- food search: reference data in fooddb.js ----------
  // Each food has kcal per 100 g from its source and real portion weights, so the number shown is the
  // source's value for that portion: grams x kcal per 100 g / 100.
  const SRC = { U: 'USDA', I: 'Indian Nutrient Databank', O: 'Packet label (Open Food Facts)', M: 'Your own', R: 'Standard recipe (estimate)' };

  // Ingredient lists (ingredients.js) are big, so they load the first time you type a food.
  let ingState = 0; // 0 not loaded, 1 loading, 2 ready
  function loadIngredients() {
    if (ingState) return;
    ingState = 1;
    const sc = document.createElement('script');
    sc.src = 'ingredients.js';
    sc.onload = () => { ingState = 2; const box = $('foodPreview'); if (box.contains(document.activeElement)) box.addEventListener('focusout', () => setTimeout(renderPreview, 250), { once: true }); else renderPreview(); }; // not under your fingers while you type an amount
    sc.onerror = () => { ingState = 0; };
    document.head.appendChild(sc);
  }
  const ingOf = (r) => (ingState === 2 && window.INGR && r ? window.INGR.d[r.n] : null);
  const MASS = { g: 1, gm: 1, gms: 1, gram: 1, grams: 1, gr: 1, kg: 1000, ml: 1, l: 1000, litre: 1000, liter: 1000, ltr: 1000 };
  // household measures: which portion words to look for, and a standard fallback in grams/ml
  const MEASURE = {
    cup: [['cup'], 240], katori: [['katori', 'bowl'], 150], bowl: [['bowl', 'katori'], 150], plate: [['plate'], 250],
    glass: [['glass'], 250], mug: [['mug', 'cup'], 250], tbsp: [['tablespoon', 'tbsp'], 15], tablespoon: [['tablespoon', 'tbsp'], 15],
    tsp: [['teaspoon', 'tsp'], 5], teaspoon: [['teaspoon', 'tsp'], 5], spoon: [['tablespoon', 'teaspoon'], 10],
    slice: [['slice'], null], piece: [['piece', 'item', 'pc'], null], pc: [['piece', 'item'], null], scoop: [['scoop'], 30],
    can: [['can'], 330], bottle: [['bottle'], 500], packet: [['packet', 'package', 'pack', 'serving'], null], pack: [['packet', 'package', 'pack', 'serving'], null],
    serving: [['serving'], null], ladle: [['ladle'], 75], handful: [['handful'], 30], peg: [['peg'], 30], large: [['large'], null], small: [['small'], null], medium: [['medium'], null],
  };
  const UNIT_ALIAS = { cups: 'cup', katoris: 'katori', bowls: 'bowl', plates: 'plate', glasses: 'glass', mugs: 'mug', tablespoons: 'tbsp', tbsps: 'tbsp', teaspoons: 'tsp', tsps: 'tsp', spoons: 'spoon',
    slices: 'slice', pieces: 'piece', pcs: 'piece', nos: 'piece', no: 'piece', scoops: 'scoop', cans: 'can', bottles: 'bottle', packets: 'packet', packs: 'pack', servings: 'serving', handfuls: 'handful', pegs: 'peg', big: 'large', ladles: 'ladle', karandi: 'ladle' };
  const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, half: 0.5, quarter: 0.25, couple: 2, dozen: 12 };
  const STOP = new Set(['of', 'a', 'an', 'the', 'some', 'little', 'bit', 'my', 'had', 'ate', 'drank', 'i', 'for', 'in', 'on', 'homemade', 'home', 'made', 'fresh', 'extra', 'about', 'around', 'approx', 'also', 'then', 'just', 'nos', 'x', 'breakfast', 'lunch', 'dinner', 'snack', 'snacks', 'today', 'morning', 'evening', 'night']);
  const PHRASES = [['shawarma plate', 'shawarmaplate'], ['chicken 65', 'chicken65'], ['gobi 65', 'gobi65'], ['paneer 65', 'paneer65'], ['milk shake', 'milkshake'], ['ice cream', 'icecream'], ['peanut butter', 'peanutbutter'], ['water melon', 'watermelon'], ['ice tea', 'iced tea'], ['sugar cane', 'sugarcane'], ['7 up', 'sevenup'], ['7up', 'sevenup'], ['5 star', 'fivestar'], ['5star', 'fivestar'], ['soft drink', 'softdrink'], ['lady finger', 'okra'], ['ladies finger', 'okra'],
    ['french fries', 'frenchfries'], ['finger chips', 'frenchfries'], ['french fry', 'frenchfries'], ['cold drink', 'softdrink']];
  // words that mean the same food (Indian English and Hindi names included)
  const SYN = {
    cookie: ['biscuit'], curd: ['yogurt', 'dahi'], dahi: ['yogurt', 'curd'], yogurt: ['curd', 'dahi'], yoghurt: ['yogurt'], shake: ['milkshake'], milkshake: ['shake'],
    brinjal: ['eggplant', 'baingan'], baingan: ['eggplant', 'brinjal'], eggplant: ['brinjal', 'baingan'], bhindi: ['okra'], okra: ['bhindi'], capsicum: ['pepper'],
    aloo: ['potato'], potato: ['aloo'], gobi: ['cauliflower', 'gobhi'], gobhi: ['cauliflower', 'gobi'], cauliflower: ['gobi', 'gobhi'], chawal: ['rice'], anda: ['egg'], egg: ['anda'],
    doodh: ['milk'], chai: ['tea'], tea: ['chai'], roti: ['chapati'], chapati: ['roti'], chapathi: ['chapati'], phulka: ['chapati'], prawn: ['shrimp'], shrimp: ['prawn'],
    whisky: ['whiskey'], mutton: ['lamb', 'goat'], coke: ['cola'], cola: ['coke'], paratha: ['parantha', 'parotta'], parantha: ['paratha'], parotta: ['paratha'], dosai: ['dosa'], idly: ['idli'],
    vadai: ['vada'], sadam: ['sadham'], sadham: ['sadam'], pakoda: ['pakora'], pakora: ['pakoda'], kuruma: ['kurma'], porotta: ['parotta'], barotta: ['porotta'], pathiri: ['pathiri'], donut: ['doughnut'], doughnut: ['donut'], laddu: ['ladoo', 'laddoo'], ladoo: ['laddu', 'laddoo'], laddoo: ['laddu', 'ladoo'], puri: ['poori'], poori: ['puri'], wada: ['vada'], sambhar: ['sambar'], biriyani: ['biryani'], biryani: ['biriyani'], omelet: ['omelette', 'omlet'], omelette: ['omelet', 'omlet'], omlet: ['omelette'],
    fries: ['fry'], pulav: ['pulao'], pulao: ['pulav', 'pilaf'], kheer: ['payasam'], chickpea: ['chana', 'channa', 'chole'], chana: ['chickpea', 'channa', 'chole'], chole: ['chana', 'channa', 'chickpea', 'chhole'],
    veg: ['vegetable', 'vegetarian', 'meatless'], vegetable: ['veg'], rajma: ['rajmah', 'kidney bean'], rajmah: ['rajma'], golgappa: ['pani', 'puri'], maggi: ['noodle', 'ramen'], noodle: ['noodles'], softdrink: ['soda', 'cola'], soda: ['softdrink'], lassi: ['lassi'], ghee: ['ghee'], sabzi: ['sabji', 'curry'], sabji: ['sabzi'],
  };
  const ASK_WORDS = new Set(['cookie', 'biscuit', 'chip', 'crisp', 'chocolate', 'cake', 'noodle', 'bread', 'juice', 'soda', 'softdrink', 'cereal', 'icecream', 'sweet', 'mithai', 'namkeen', 'curry', 'sabzi', 'sabji', 'chutney', 'pickle', 'sandwich', 'pasta', 'soup', 'salad', 'shake', 'milkshake', 'smoothie', 'biryani', 'paratha', 'parantha', 'kheer', 'halwa', 'ladoo', 'laddu', 'barfi', 'burfi', 'dal', 'khichdi', 'pulao', 'raita', 'pizza', 'burger', 'roll', 'wrap', 'cracker', 'bar', 'candy', 'drink', 'tea', 'coffee', 'payasam', 'thoran']);
  const SOFT = new Set(['raw', 'whole', 'white', 'ns', 'as', 'to', 'cooked', 'boiled', 'plain', 'hot', 'cold', 'fresh', 'home', 'recipe', 'regular', 'nfs', 'ns', 'indian', 'style', 'with', 'and', 'or', 'as', 'to', 'type', 'made', 'from']);
  // what a plain word normally means, where several dishes share it
  const USUAL = { ...(window.USUAL || {}), chai: 'Masala chai (with milk and sugar)', 'potato fry': 'Urulaikizhangu varuval', 'okra fry': 'Vendakkai poriyal', 'rava upma': 'Uppumavu (rava upma)', pickle: 'Mango pickle (kadumanga)', soup: 'Soup, NFS',
    'పెసరట్టు': 'Pesarattu', 'പത്തിരി': 'Pathiri (ari pathiri)', sambar: 'Sambar (Kerala, with coconut)', sambhar: 'Sambar (Kerala, with coconut)', rasam: 'Rasam (Kerala)', 'coconut chutney': 'Coconut chutney (Kerala, for dosa)', // the user's choice
    'black coffee': 'Coffee, brewed', coffee: 'Filter coffee (with milk and sugar)', tea: 'Masala chai (with milk and sugar)', ladoo: 'Boondi laddu', pakora: 'Onion pakora', pakoda: 'Onion pakora', 'peanut chutney': 'Verkadalai chutney (peanut)', 'onion chutney': 'Kara chutney (onion)', 'chicken biryani': 'Thalassery chicken biryani',
    'beef curry': 'Kerala beef curry', upma: 'Uppumavu (rava upma)', 'banana chips': 'Banana chips (kaya varuthathu)', 'കഞ്ഞി': 'Kanji (rice porridge)', dal: 'Dal tadka (toor dal)',
    appam: 'Palappam (appam)', 'അപ്പം': 'Palappam (appam)', kappa: 'Kappa puzhukku', 'കപ്പ': 'Kappa puzhukku', vada: 'Uzhunnu vada', 'വട': 'Uzhunnu vada', 'fish curry': 'Kerala fish curry (red)', 'meen curry': 'Kerala fish curry (red)', 'മീൻ കറി': 'Kerala fish curry (red)',
    stew: 'Vegetable stew (ishtu)', ishtu: 'Vegetable stew (ishtu)', choru: 'Matta rice (cooked)', chor: 'Matta rice (cooked)', 'ചോറ്': 'Matta rice (cooked)', chaya: 'Kerala chaya (milk tea)', 'ചായ': 'Kerala chaya (milk tea)', buttermilk: 'Sambharam',
    butter: 'Butter, stick', oreo: 'Cookie, chocolate sandwich', cheese: 'Cheese, NFS', oats: 'Oats, raw', juice: 'Fruit juice, NFS', milkshake: 'Milk shake, home recipe, chocolate', shake: 'Milk shake, home recipe, chocolate',
    'chocolate milkshake': 'Milk shake, home recipe, chocolate', 'chocolate shake': 'Milk shake, home recipe, chocolate', popcorn: 'Popcorn, NFS', 'french fries': 'Potato, french fries, NFS', fries: 'Potato, french fries, NFS', 'whey protein': 'Nutritional powder mix (EAS Whey Protein Powder)', 'hakka noodles': 'Veg hakka noodles',
    'garlic bread': 'Garlic bread, NFS', macaroni: 'Masala pasta (Indian style)', 'green curry': 'Thai green curry (chicken)', 'red curry': 'Thai red curry (chicken)', 'thai red curry': 'Thai red curry (chicken)', 'chicken soup': 'Soup, chicken', mayonnaise: 'Mayonnaise, regular', 'grilled chicken': 'Grilled chicken (whole leg, no skin)', 'ग्रिल्ड चिकन': 'Grilled chicken (whole leg, no skin)',
    'मैगी': 'Maggi (cooked)', 'शावरमा': 'Chicken shawarma roll', 'soybean curd': 'Soybean curd', chocolate: 'Chocolate candy', chips: 'Potato chips, NFS', cake: 'Cake or cupcake, NFS', toast: 'Bread, white, toasted', sandwich: 'Sandwich, NFS', halwa: 'Rava kesari', salad: 'Tossed salad', papad: 'Pappadam (fried)', 'ghee roast': 'Ghee roast dosa', sev: 'Omapodi', mutton: 'Goat', 'नान': 'Naan (plain)', 'रोटी': 'Roti (phulka, no ghee)', 'खीर': 'Kheer (rice kheer)', 'बाटी': 'Baati with ghee', 'चूरमा': 'Churma ladoo', 'काठी रोल': 'Kathi roll (chicken)', 'ಹುಳಿ': 'Udupi sambar (huli)', 'roti with ghee': 'Roti with ghee', curd: 'Curd (dahi, whole milk)', dahi: 'Curd (dahi, whole milk)', 'black tea': 'Tea, hot, leaf, black' };
  const PLAIN = new Set(['garlic', 'tofu', 'corn', 'cauliflower', 'mushroom', 'tomato', 'potato', 'aloo', 'onion', 'mint', 'coriander', 'coconut', 'pav', 'bread', 'paneer', 'egg', 'chicken', 'mutton', 'rice', 'milk', 'banana', 'fish', 'prawn', 'beef', 'pork', 'duck', 'cabbage', 'carrot', 'beetroot', 'bean', 'mango', 'lemon', 'lime', 'jackfruit', 'pineapple', 'okra', 'cucumber', 'papaya', 'ginger', 'spinach', 'pumpkin', 'ghee', 'jaggery', 'shrimp', 'squid', 'plantain', 'tapioca', 'cassava', 'kerala', 'tea', 'coffee', 'peanut', 'sago', 'cookie', 'greens', 'brinjal', 'sesame', 'liver', 'crab', 'drumstick', 'prune', 'apricot', 'yam', 'jowar', 'bajra', 'ragi', 'water', 'sugar', 'salt', 'flour', 'cream', 'butter', 'honey', 'pepper', 'leave', 'seed', 'powder', 'oil', 'nut', 'spice', 'green', 'leaf',
    ...'mayo cheesecake meat raw dry black brown mixed yellow pudding fruit dip gravy instant street cold hard wheat lentil mash mashed veggie batter gram puffed ball empty eggplant tuna shark vermicelli fenugreek dumpling groundnut chickpea stuffed roasted powder country broken tender sponge paper mini bath more royal thick soaked savoury creamy charcoal bbq bucket style stick dragon heaven drum minute double fermented string nice layer layered pulp poppy north south east side pearl spot bitter snake horse ground hotel bakery scramble scrambled spiced porridge ripe flattened sprouted military combo plain long stir hopper lamb rose sweet spicy hot dried red white breakfast asia mexican arabic arabian kfc'.split(' ')]);
  const ODD = new Set(['reduced', 'light', 'lite', 'diet', 'lowfat', 'nonfat', 'low', 'free', 'canned', 'frozen', 'dry', 'dried', 'mix', 'powder', 'uncooked', 'decaffeinated', 'sweetened', 'unsweetened', 'dehydrated', 'concentrate', 'restaurant', 'fast', 'babyfood', 'imitation', 'substitute', 'unprepared']);
  const sing = (w) => (w.length > 3 && /oes$/.test(w) ? w.slice(0, -2) : w.length > 4 && /ies$/.test(w) && !/(cookie|smoothie|brownie|calorie|movie)s$/.test(w) ? w.slice(0, -3) + 'y' : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
  // ml for liquid and semi-liquid foods: grams per ml (thin rasam is close to water, thick masala is lighter per spoon)
  const DENS = [[/potato masala|aloo masala/i, 0.85], [/\bhoney\b/i, 1.4], [/\boil\b|\bghee\b/i, 0.92],
    [/rasam|soup|juice|\bmilk\b|\btea\b|chai|coffee|lassi|buttermilk|chaas|water|soda|cola|\bdrink|shake|smoothie|beverage|sambharam|sarbath|chaya|kanji|koozh|thandai|mojito|falooda|sol kadhi|pakhala|thukpa|neer mor|panakam|jigarthanda|kaapi|ragi malt/i, 1.03],
    [/sambar|\bdal\b|curry|kurma|korma|gravy|chole|chana masala|rajma|kadhi|stew|chutney|raita|curd|dahi|yogurt|kheer|payasam|sauce|pulissery|kalan\b|olan\b|erissery|theeyal|pradhaman|moilee|kuzhambu|salna|kootu|gothsu|\bpappu\b|pulusu|charu\b|ulavacharu|salan|dalcha|mappas|haleem|aleesa|paruppu$|\bsaaru\b|\bhuli\b|\brassa\b|gassi|\bamti\b|\bvaran\b|\bjhol\b|tenga|korma|xacuti|vindaloo|rogan josh|nihari|yakhni|dhansak|\bdalma\b|tambuli|basundi|rabri|aamras|bassaru|massoppu|chicken tikka masala|pachadi|kichadi|bhaji|masala\b|makhani|paneer butter/i, 1.05]];
  const SOLID = /vepudu|rotte|pulihora|annam|garelu|\bbath\b|mandi|pudding|cake|\bdosa\b|biryani|\brice\b|\bvada\b(?! curry)|vadai|sadam|sundal|pongal|poriyal|varuval|idli|parotta \(|laddu|bonda|pakoda|sevai|cutlet|\bfry\b|varuthathu|puttu|appam|roast|podi|pudi\b|halwa|khichdi|khichuri|dhokli|baati|bafla|chawal|barfi|chaat|thepla|(bhindi|arbi) masala|pasta|pizza|sandwich|burger|omelette|noodles|maggi|kabsa/i;
  const dens = (r) => { const d = r && !(SOLID.test(r.n) && !/drink|milk(?! barfi)/i.test(r.n)) && DENS.find(([re]) => re.test(r.n)); return d ? d[1] : null; };

  // Usual sides for a main food, as grams of side per gram of main (a typical amount, you can change it)
  const PM = 'Potato masala (aloo masala)', SAM = 'Sambar (Kerala, with coconut)', CC = 'Coconut chutney (Kerala, for dosa)', TC = 'Tomato chutney', GC = 'Green chutney (mint coriander)',
    KUR = 'Veg kurma', DAL = 'Dal tadka (toor dal)', CURD = 'Curd (dahi, whole milk)', CHOLE = 'Chole (chana masala)', RAS = 'Rasam (Kerala)';
  const KAD = 'Kadala curry', STEW = 'Vegetable stew (ishtu)', EGG = 'Egg roast (mutta roast)', BEEF = 'Kerala beef curry', CHK = 'Kerala chicken curry (nadan)', FISH = 'Kerala fish curry (red)';
  const RAITA = 'Boondi raita', PBM = 'Paneer butter masala', PAL = 'Palak paneer', BUT = 'Butter chicken', MAK = 'Dal makhani', ALG = 'Aloo gobi', RAJ = 'Rajma masala';
  const SIDES = [
    [/^(veg|egg|chicken|schezwan) fried rice|hakka noodles|^(chicken|egg|schezwan) noodles/i, null, [['Chilli chicken (Indian style)', 0.4], ['Gobi manchurian (dry)', 0.4], ['Veg manchurian gravy', 0.5], ['Chilli paneer', 0.4]]],
    [/kuboos/i, null, [['Al faham chicken', 1], ['Garlic sauce (toum)', 0.2]]],
    [/al faham/i, null, [['Kuboos', 0.5], ['Garlic sauce (toum)', 0.1]]],
    [/bisi bele bath|vangi bath/i, null, [[RAITA, 0.4], ['Pappadam (fried)', 0.04]]],
    [/khara bath/i, /chow chow/i, [[CC, 0.2], [SAM, 0.5]]],
    [/ragi mudde/i, null, [['Bassaru', 0.75], ['Massoppu (soppina saaru)', 0.75], ['Koli saaru', 1], ['Mutton saaru', 1]]],
    [/(akki|ragi) rotti/i, null, [['Badanekayi ennegai', 1], [CC, 0.4]]],
    [/kotte kadubu|^pundi/i, null, [[SAM, 1.5], [CC, 0.4]]],
    [/kadambuttu/i, null, [['Pandi curry', 1]]],
    [/(sabudana|batata|maddur) vada/i, null, [[GC, 0.3]]],
    [/thalipeeth|thepla/i, null, [[CURD, 1], ['Mango pickle (kadumanga)', 0.1]]],
    [/dal khichdi|khichuri/i, null, [[CURD, 0.4], ['Gujarati kadhi', 0.6]]],
    [/^litti/i, null, [['Aloo chokha', 0.8], ['Baingan bharta', 0.8]]],
    [/makki ki roti/i, null, [['Sarson ka saag', 1.9]]],
    [/^luchi/i, null, [['Cholar dal', 1.7], ['Dum aloo', 1.7]]],
    [/^baati/i, null, [['Panchmel dal', 1.1]]],
    [/\bnaan\b|kulcha|(tandoori|rumali|missi) roti/i, null, [[PBM, 1.5], [PAL, 1.5], [BUT, 1.5], [MAK, 1.5], [CHOLE, 1.5]]],
    [/pulao|tehri|(mutton|kolkata chicken|lucknowi chicken|donne) biryani/i, null, [['Cucumber raita (kheera raita)', 0.4], [RAITA, 0.4]]],
    [/pesarattu \(|mla pesarattu/i, null, [['Allam pachadi', 0.1], [CC, 0.15]]],
    [/pesarattu/i, null, [['Allam pachadi', 0.2], ['Rava upma', 0.8], [CC, 0.3]]],
    [/hyderabadi .*biryani/i, null, [['Mirchi ka salan', 0.2], ['Perugu pachadi', 0.25]]],
    [/bagara rice/i, null, [['Dalcha', 0.5], ['Andhra chicken curry (kodi kura)', 0.5]]],
    [/ragi sangati/i, null, [['Andhra chicken curry (kodi kura)', 0.75], ['Gongura pappu', 0.6]]],
    [/^pidi/i, null, [[CHK, 0.75]]],
    [/paal kappa/i, null, [[FISH, 0.75], [BEEF, 0.75]]],
    [/(jonna|sajja) rotte/i, null, [['Gutti vankaya kura', 1.2], [DAL, 1.2]]],
    [/garelu/i, /perugu/i, [['Allam pachadi', 0.3], [CC, 0.5]]],
    [/kothu parotta/i, null, [['Parotta salna', 0.3], [CURD, 0.2]]],
    [/sadam|^(lemon|coconut) rice/i, null, [['Urulaikizhangu varuval', 0.25], ['Pappadam (fried)', 0.04], ['Mango pickle (kadumanga)', 0.04]]],
    [/puttu/i, /sura/i, [[KAD, 1.1], ['Cherupayar curry', 1.1], ['Steamed nendran banana', 0.9]]],
    [/palappam|^appam/i, null, [[STEW, 0.9], [KAD, 0.9], [EGG, 0.9]]],
    [/idiyappam/i, null, [[STEW, 1.1], [EGG, 0.9], [KAD, 1.1]]],
    [/porotta|parotta/i, /salna|kurma/i, [[BEEF, 1], [CHK, 1], [EGG, 0.8], ['Vegetable kurma (Kerala)', 1], ['Parotta kurma (hotel style)', 1], ['Parotta salna', 1]]],
    [/pathiri/i, /chatti/i, [[CHK, 1.4], [BEEF, 1.4]]],
    [/^kappa puzhukku/i, null, [[FISH, 0.6], [BEEF, 0.6], ['Ulli chammanthi', 0.08]]],
    [/^matta rice/i, null, [['Sambar (Kerala, with coconut)', 0.6], [FISH, 0.6], ['Moru curry', 0.6], ['Cabbage thoran', 0.25]]],
    [/ghee rice/i, null, [[CHK, 0.6], [BEEF, 0.6]]],
    [/\b(poori|puri)\b/i, /pani|bhaji|bhature|chole|sev|dahi|batata|bhel/i, [[PM, 1.3], [CHOLE, 1.6], [KUR, 1.3]]],
    [/masala dosa|dosa, with filling/i, null, [[SAM, 0.5], [CC, 0.15], [TC, 0.12]]],
    [/\bdosa\b|pesarattu/i, null, [[SAM, 1.2], ['Tiffin sambar', 1.2], [CC, 0.35], ['Kara chutney (onion)', 0.3], [TC, 0.3], [PM, 0.8], [GC, 0.3]]],
    [/\bidli\b/i, /idli podi/i, [[SAM, 2], ['Tiffin sambar', 2], [CC, 0.6], ['Kara chutney (onion)', 0.5], [TC, 0.5], ['Kandi podi', 0.2], [GC, 0.5]]],
    [/\bvada\b/i, /pav|parippu|ulli|curry/i, [[SAM, 2.5], [CC, 0.7], [GC, 0.6]]],
    [/uttapam/i, null, [[SAM, 1.5], [CC, 0.4], [TC, 0.35]]],
    [/pongal/i, /sakkarai/i, [[SAM, 0.5], [CC, 0.15]]],
    [/\bupma\b|upma \(/i, null, [[CC, 0.2], [SAM, 0.5]]],
    [/bhatura|bhature/i, /chole/i, [[CHOLE, 1.1]]],
    [/chapati|\broti\b|phulka/i, /rotisserie/i, [[DAL, 2], [ALG, 1.5], [PAL, 1.9], [PBM, 1.9], [RAJ, 1.9], [KUR, 1.5], [CURD, 1]]],
    [/paratha|parantha/i, null, [[CURD, 1], [GC, 0.25]]],
    [/^rice\b|steamed rice/i, /fried|biryani|pudding|flour|cake|noodle|milk|puffed|wild|glutinous|brown|sushi|dessert/i, [[SAM, 0.9], [RAS, 0.9], [DAL, 0.9], [CURD, 0.6]]],
  ];
  const sidesOf = (r) => { if (!r) return null; const m = SIDES.find(([re, no]) => re.test(r.n) && !(no && no.test(r.n))); return m ? m[2] : null; };
  const byName = (n) => { if (!foodIndex) buildIndex(); return foodIndex.find((r) => r.n === n && !r.mine); };
  const shortName = (n) => n.replace(/\s*\(.*?\)/g, '').replace(/,.*$/, '');
  function mainLabel(m) {
    const nm = shortName(m.food.n).toLowerCase().split('/')[0];
    if (m.pi >= 0) {
      const l = m.food.u[m.pi][0].replace(/^1 /, '').replace(/,.*$/, '').replace(/\s*\(.*$/, '');
      if (/^(item|piece|pc|medium|small|large|serving)\b/.test(l)) return `${fmt(m.count)} ${nm}`;
      if (nm.includes(l)) return `${fmt(m.count)} ${nm}`;
      return l.includes(nm.split(' ')[0]) ? `${fmt(m.count)} ${l}` : `${fmt(m.count)} ${l} ${nm}`;
    }
    return `${fmt(m.grams)} g ${nm}`;
  }
  const r5 = (g) => Math.max(5, Math.round(g / 5) * 5);
  // a side typed without an amount ("masala", "sambar") after a main: use the usual side and a typical amount
  function linkSides() {
    preview.forEach((x, j) => {
      if (x.userAmt) return;
      const typed = tokens(x.q.name).filter((w) => !STOP.has(w));
      if (!typed.length) return;
      if (x.food && sidesOf(x.food) && [...x.food.head].every((w) => typed.includes(w))) return; // "vada, dosa": a main of its own, not the dosa chutney
      for (let k = j - 1; k >= 0; k--) {
        const m = preview[k]; const list = m.food && sidesOf(m.food);
        if (!list) continue;
        const hit = list.find(([n]) => { const r = byName(n); return r && typed.every((w) => [w, ...(SYN[w] || [])].some((a) => r.ts.has(a))) && typed.some((w) => [w, ...(SYN[w] || [])].some((a) => r.head.has(a) || (r.alias && r.alias.has(a)))); });
        if (!hit) continue;
        const r = byName(hit[0]);
        const changed = x.food !== r;
        if (changed) { x.lv = readLevels(x.text).lv; x.unknown = false; x.ambiguous = false; x.closest = false; x.ing = null; x.edited = false; }
        if (x.q.qty == null && !x.q.unit) {
          x.food = r;
          const g = r5(m.grams * hit[1]);
          const d = x.pi === -3 ? dens(r) : null;
          if (d) x.count = Math.round(g / d); else { x.pi = -1; x.count = g; }
          x.linked = mainLabel(m);
        } else if (changed || x.pi == null) setFood(x, r);
        calcItem(x, !!x.ing);
        return;
      }
      x.linked = null;
    });
  }
  function sidesHTML(x, i) {
    const list = x.food && sidesOf(x.food);
    if (!list) return '';
    const have = new Set(preview.map((y) => y.food));
    const chips = list.map(([n, f]) => [byName(n), f]).filter(([r]) => r && !have.has(r));
    if (!chips.length) return '';
    return `<div class="sides"><span class="sub">Had it with?</span>${chips.map(([r, f]) => { const g = r5(x.grams * f);
      return `<button type="button" class="side" data-side="${esc(shortName(r.n).toLowerCase())}">+ ${esc(shortName(r.n))} <span>${g} g · ${Math.round(r.k * g / 100)} kcal</span></button>`; }).join('')}</div>`;
  }

  const SAME = { toast: 'toasted', kulambu: 'kuzhambu', 'இட்லி': 'idli', 'தோசை': 'dosa', 'சாம்பார்': 'sambar', 'ரசம்': 'rasam', 'வடை': 'vada', 'காபி': 'coffee', 'டீ': 'tea', 'சாதம்': 'sadam', 'சோறு': 'rice', 'பூரி': 'poori', 'சப்பாத்தி': 'chapati', 'முட்டை': 'egg', 'பால்': 'milk',
    'ఇడ్లీ': 'idli', 'ఇడ్లి': 'idli', 'దోశ': 'dosa', 'దోస': 'dosa', 'సాంబార్': 'sambar', 'సాంబారు': 'sambar', 'రసం': 'rasam', 'వడ': 'vada', 'కాఫీ': 'coffee', 'టీ': 'tea', 'చాయ్': 'chai', 'అన్నం': 'rice', 'పూరి': 'poori', 'పూరీ': 'poori', 'చపాతి': 'chapati', 'చపాతీ': 'chapati', 'గుడ్డు': 'egg', 'పాలు': 'milk',
    'ಇಡ್ಲಿ': 'idli', 'ದೋಸೆ': 'dosa', 'ಸಾಂಬಾರ್': 'sambar', 'ಸಾಂಬಾರು': 'sambar', 'ರಸಂ': 'rasam', 'ವಡೆ': 'vada', 'ಕಾಫಿ': 'coffee', 'ಟೀ': 'tea', 'ಚಹಾ': 'chai', 'ಅನ್ನ': 'rice', 'ಪೂರಿ': 'poori', 'ಚಪಾತಿ': 'chapati', 'ಮೊಟ್ಟೆ': 'egg', 'ಹಾಲು': 'milk',
    'इडली': 'idli', 'डोसा': 'dosa', 'सांबर': 'sambar', 'सांभर': 'sambar', 'रसम': 'rasam', 'वडा': 'vada', 'वड़ा': 'vada', 'कॉफी': 'coffee', 'कॉफ़ी': 'coffee', 'चाय': 'chai', 'चावल': 'rice', 'पूरी': 'poori', 'चपाती': 'chapati', 'अंडा': 'egg', 'दूध': 'milk', 'दाल': 'dal', 'दही': 'curd' };
  function tokens(s, src) {
    let t = ' ' + s.normalize('NFC').replace(/[\u200c\u200d]/g, '').toLowerCase().replace(/[^a-z0-9\u0900-\u0dff]+/g, ' ') + ' ';
    PHRASES.forEach(([a, b]) => { t = t.split(' ' + a + ' ').join(' ' + b + ' '); t = t.split(' ' + a + 's ').join(' ' + b + ' '); });
    return t.trim().split(/\s+/).filter(Boolean).map((w) => {
      w = sing(w);
      w = SAME[w] || w;
      // "biscuit" means a cookie in India; in USDA it means an American scone-like bread
      if (w === 'biscuit' && src !== 'U') w = 'cookie';
      return w;
    });
  }

  let foodIndex = null;
  function buildIndex() {
    const rows = [];
    Object.entries(state.foods).forEach(([key, f]) => {
      const portions = f.g ? [[f.unit || '1 serving', f.g]] : [['1 serving', 100]];
      let k = f.g ? (f.cal * 100) / f.g : f.cal; // old saved foods were "kcal per serving"
      const old = !f.nog && f.src === 'M' && f.g === 100 && f.unit === '1 serving'; // saved before counts were kept: the calories were for all of them
      if (old) k /= readQty(key).qty || 1;
      rows.push({ nog: f.nog || old || !f.g, n: f.name, k, p: f.g ? (f.prot || 0) * 100 / f.g : f.prot || 0, u: portions, s: f.src || 'M', mine: true });
    });
    (window.FOODDB || []).forEach(([n, k, p, u, s, a, bi]) => rows.push({ n, k, p, a, bi, u: u ? u.split(';').map((x) => { const i = x.lastIndexOf('|'); return [x.slice(0, i), Number(x.slice(i + 1))]; }) : [], s }));
    rows.forEach((r) => {
      // no portion in the source: still let you count them, with the assumed weight shown
      if (!r.u.length) { r.bare = true; r.u = [/parle-?\s?g\b/i.test(r.n) ? ['1 biscuit, about', 5] : /biscuit|cookie/i.test(r.n) ? ['1 biscuit, about', 8] : ['1 portion', 100]]; }
      r.t = tokens(r.n, r.s); r.ts = new Set(r.t);
      r.head = new Set(tokens(r.n.split(',')[0].replace(/\(.*?\)/g, ' '), r.s)); // the part before the first comma
      if (r.a) { r.alias = new Set(tokens(r.a, r.s)); r.alias.forEach((w) => r.ts.add(w)); }
      r.nm = tokens(r.n.replace(/\(.*?\)/g, ' '), r.s).join(' ');
      r.paren = [...r.n.matchAll(/\((.*?)\)/g)].map((m) => tokens(m[1], r.s).join(' '));
      r.ap = r.a ? ` ${tokens(r.a, r.s).join(' ')} ` : '';
      const us = r.mine ? [] : Object.keys(USUAL).filter((w) => USUAL[w] === r.n).map((w) => tokens(w).join(' '));
      if (us.length) r.usual = us;
      r.pt = new Set(r.u.flatMap(([l]) => tokens(l, r.s)).filter((w) => w.length > 3)); // portion words, e.g. "1 Oreo sandwich"
    });
    foodIndex = rows;
  }

  function score(q, r, phrase) {
    let hit = 0, literal = 0;
    const used = new Set();
    q.forEach((w) => {
      const alts = [w, ...(SYN[w] || [])];
      const m = alts.find((a) => r.ts.has(a));
      if (m) { hit++; if (m === w) literal++; alts.forEach((a) => used.add(a)); }
      else if (r.pt.has(w)) { hit += 0.9; used.add(w); }
    });
    if (!hit) return 0;
    const full = hit >= q.length - 0.11;
    let s = hit / q.length;
    if (!full) s *= 0.5;
    // an everyday word that is only part of a dish's other names ("water dosa") is not that dish
    else if (q.length === 1 && r.s === 'R' && PLAIN.has(q[0]) && !r.t.includes(q[0]) && !r.usual) s *= 0.5;
    let extra = 0;
    r.ts.forEach((t) => { if (!used.has(t) && !(r.alias && r.alias.has(t))) extra += SOFT.has(t) ? 0.3 : ODD.has(t) ? 2.5 : 1; });
    s -= 0.035 * extra;
    s += 0.08 * literal / q.length;
    if (used.has(r.t[0])) s += 0.04; // the food's main word is one you typed
    if (full && [...r.head].every((t) => used.has(t) || SOFT.has(t))) s += 0.1; // e.g. "Banana, raw" for "banana"
    if (r.alias && q.every((w) => r.alias.has(w)) && !(r.s === 'R' && q.length === 1 && PLAIN.has(q[0]) && ![...r.head].every((t) => t === q[0] || SOFT.has(t)))) s += 0.25; // a common name for this food
    if (full) { // the whole name, or one of its other names, typed exactly
      if (phrase === r.nm) s += 0.3; else if (r.paren.includes(phrase) && !PLAIN.has(phrase)) s += 0.2;
      else if (r.ap && q.length > 1 && r.ap.includes(` ${phrase} `)) s += 0.1;
    }
    if (r.usual) { if (r.usual.includes(phrase)) s += full ? 0.5 : 1; } // "hot water" is water, not a cocoa "made with water"
    if (r.ts.has('nfs') || /\bNS as to\b/.test(r.n)) s += 0.03;
    if (r.bare) s -= 0.05;
    if (r.mine) s += full && [...r.head].every((t) => used.has(t) || SOFT.has(t)) ? 0.6 : 0.15; // your own version of exactly this food comes first
    return s;
  }
  function search(text, limit = 8) {
    if (!foodIndex) buildIndex();
    const q = tokens(text).filter((w) => !STOP.has(w));
    if (!q.length) return [];
    const res = [], phrase = q.join(' ');
    foodIndex.forEach((r) => { const s = score(q, r, phrase); if (s > 0.2) res.push([s, r]); });
    res.sort((a, b) => b[0] - a[0] || a[1].n.length - b[1].n.length);
    return res.slice(0, limit).map(([s, r]) => ({ s, r, full: s > 0.55 }));
  }

  // Reads "2", "200g", "half plate", "1 cup" etc. and returns what is left as the food name.
  function readQty(text) {
    // "chicken 65" is a name, not 65 chickens
    const words = text.toLowerCase().replace(/\b(chicken|gobi|paneer)\s+65\b/g, (_, a) => a + '65').replace(/\b7\s*-?\s*up\b/g, 'sevenup').replace(/\b5\s*-?\s*stars?\b/g, 'fivestar').replace(/(^|\s)\.(\d)/g, '$10.$2').replace(/(\d)\s*(g|gm|gms|grams?|kg|ml|l|ltr|litres?|liters?)\b/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').split(/\s+/).filter(Boolean);
    let qty = null, unit = null; const rest = [];
    words.forEach((w, i) => {
      const afterNum = i > 0 && (/^[\d./]+$/.test(words[i - 1]) || words[i - 1] in NUM_WORDS);
      if (/^\d+(\.\d+)?$/.test(w)) qty = qty === 0.5 ? 0.5 + Number(w) : Number(w);
      else if (/^\d+\/\d+$/.test(w)) { const [a, b] = w.split('/').map(Number); qty = (qty || 0) + a / b; }
      else if (w === 'a' || w === 'an') { if (qty == null) qty = 1; }
      else if (w in NUM_WORDS) qty = qty && w === 'half' ? qty + 0.5 : (w === 'dozen' && qty ? qty * 12 : NUM_WORDS[w]);
      else if (w in MASS && afterNum && !unit) unit = w;
      else if (['small', 'medium', 'large', 'big', 'regular'].includes(w)) { /* size, read separately */ }
      else if (!unit && (w in MEASURE || w in UNIT_ALIAS) && !['large', 'small', 'medium', 'big'].includes(w)) unit = UNIT_ALIAS[w] || w;
      else rest.push(w);
    });
    return { qty, unit, name: rest.join(' ') };
  }

  // Works out which portion and how many, for one food and what was typed.
  function pickPortion(r, qty, unit, sizeWord, words) {
    const n = qty == null ? 1 : qty;
    if (unit && /^(ml|l|ltr|litre|liter)$/.test(unit) && dens(r)) return { pi: -3, count: n * MASS[unit], grams: n * MASS[unit] * dens(r) };
    if (unit && unit in MASS) return { pi: -1, count: n * MASS[unit], grams: n * MASS[unit] };
    const u = r.u;
    if (qty == null && !unit && !sizeWord && r.bi != null) return { pi: r.bi, count: 1, grams: u[r.bi][1] };
    const find = (words) => u.findIndex(([l]) => words.some((w) => new RegExp('\\b' + w).test(l.toLowerCase())));
    if (sizeWord) { const i = find([sizeWord]); if (i >= 0) return { pi: i, count: n, grams: n * u[i][1] }; }
    if (!unit && words && words.length) {
      const i = u.findIndex(([l]) => { const lt = tokens(l, r.s); return words.some((w) => w.length > 3 && lt.includes(w)); });
      if (i >= 0) return { pi: i, count: n, grams: n * u[i][1] };
    }
    if (unit && MEASURE[unit]) {
      const i = find(MEASURE[unit][0]);
      if (i >= 0) return { pi: i, count: n, grams: n * u[i][1] };
      if (MEASURE[unit][1]) return { pi: -2, unit, count: n, grams: n * MEASURE[unit][1] };
    }
    if (u.length) return { pi: 0, count: n, grams: n * u[0][1] };
    return { pi: -1, count: 100 * n, grams: 100 * n };
  }

  // less / normal / more oil and sugar. ADJ says how much each changes the dish's calories; dishes without an entry get no choice
  const adjOf = (n) => (window.ADJ || {})[n] || null;
  const adjFor = (r) => (r && !r.mine && r.s !== 'O' ? adjOf(r.n) : null);
  const lvMult = (d, lv) => (d && lv ? 1 + [1, 2].reduce((t, k) => t + (d[k] && lv[k] ? d[k][lv[k] < 0 ? 0 : 1] : 0), 0) : 1);
  const lvText = (d, lv) => (d && lv ? [1, 2].filter((k) => d[k] && lv[k]).map((k) => `, ${lv[k] < 0 ? 'less' : 'more'} ${k === 1 ? d[0].toLowerCase() : 'sugar'}`).join('') : '');
  function lvHTML(d, lv, i) {
    if (!d) return '';
    return [1, 2].filter((k) => d[k]).map((k) => { const l = k === 1 ? d[0] : 'Sugar';
      return `<div class="lv" role="group" aria-label="${l}"><span>${l}</span>${[[-1, 'Less'], [0, 'Normal'], [1, 'More']].map(([v, t]) =>
        `<button type="button" data-lv="${i}:${k}:${v}" aria-pressed="${((lv && lv[k]) || 0) === v}" aria-label="${t} ${l.toLowerCase()}">${t}</button>`).join('')}</div>`; }).join('');
  }
  // "dosa less oil", "extra sugar chai"
  const LV_WORDS = /\b(less|low|more|extra)\s+(oil|ghee|butter|sugar)\b/gi;
  function readLevels(text) {
    const lv = { 1: 0, 2: 0 };
    const rest = text.replace(LV_WORDS, (_, a, b) => { lv[/sugar/i.test(b) ? 2 : 1] = /less|low/i.test(a) ? -1 : 1; return ' '; }).replace(/\s+/g, ' ').trim();
    return (lv[1] || lv[2]) && /[^\d\s.]/.test(rest) ? { rest, lv } : { rest: text, lv: { 1: 0, 2: 0 } };
  }
  function makeItem(full, pick) {
    const { rest: text, lv } = readLevels(full);
    const q = readQty(text);
    const sizeWord = (text.toLowerCase().match(/\b(small|medium|large|big)\b/) || [])[1];
    const found = q.name ? search(q.name) : [];
    const best = pick || (found[0] && found[0].full ? found[0].r : null);
    const item = { text: full, q, lv, sizeWord: sizeWord === 'big' ? 'large' : sizeWord, options: found.map((f) => f.r), unknown: !best && !found.length };
    // a general word like "biscuit" or "chips" that fits many foods: ask which one
    const qt = tokens(q.name).filter((w) => !STOP.has(w));
    const strong = found.filter((f) => f.full);
    item.ambiguous = !pick && !(found[0] && found[0].r.mine) && (
      (qt.length === 1 && ASK_WORDS.has(qt[0]) && strong.length >= 3) ||
      (strong.length >= 4 && strong[0].s - strong[3].s < 0.03));
    if (!best && found.length) { item.ambiguous = true; item.closest = true; }
    if (best) setFood(item, best);
    return item;
  }
  function setFood(item, r) {
    item.food = r;
    item.unknown = false;
    const p = pickPortion(r, item.q.qty, item.q.unit, item.sizeWord, tokens(item.q.name));
    Object.assign(item, p);
    calcItem(item);
  }
  function calcItem(item, keepIng) {
    const r = item.food;
    if (!r) return;
    item.grams = item.pi >= 0 ? item.count * r.u[item.pi][1] : item.pi === -2 ? item.count * MEASURE[item.unit][1] : item.pi === -3 ? item.count * (dens(r) || 1) : item.count;
    if (!keepIng) item.ing = null;
    const mult = lvMult(adjFor(r), item.lv);
    if (item.ing && item.edited) {
      // your ingredient amounts: the source's value, scaled by how much your ingredients change the total
      const [f] = ingOf(r); const N = window.INGR.n;
      const base = item.ing.reduce((a, x) => a + x.g0 * N[x.i][1], 0);
      const now = item.ing.reduce((a, x) => a + x.g * N[x.i][1], 0);
      const pBase = item.ing.reduce((a, x) => a + x.g0 * N[x.i][2], 0);
      const pNow = item.ing.reduce((a, x) => a + x.g * N[x.i][2], 0);
      item.kcal = Math.round(((r.k * item.grams) / 100) * (base ? now / base : 1) * (item.ingM || 1));
      item.prot = Math.round(((r.p * item.grams) / 100) * (pBase ? pNow / pBase : 1) * 10) / 10;
      void f;
    } else {
      item.kcal = Math.round((r.k * mult * item.grams) / 100);
      item.prot = Math.round((r.p * item.grams) / 10) / 10;
    }
  }
  const FAT_ING = /^(oil\b|olive oil|vegetable oil|shortening|table fat|butter\b|margarine|salad dressing, mayo)/i, SUGAR_ING = /^(sugars?\b|syrups?\b|simple syrup|honey|milk, canned, condensed)/i;
  function startIng(item) {
    const d = ingOf(item.food);
    if (!d) return;
    const N = window.INGR.n, a = adjFor(item.food), rd = (g) => (g >= 10 ? Math.round(g) : Math.round(g * 10) / 10);
    const of = (n) => (!a ? 1 : a[1] && item.lv[1] && FAT_ING.test(n) ? 1 + 0.3 * item.lv[1] : a[2] && item.lv[2] && SUGAR_ING.test(n) ? 1 + 0.5 * item.lv[2] : 1);
    item.ing = d[1].map(([i, share]) => { const g = (share * item.grams) / 100; return { i, g: rd(g * of(N[i][0])), g0: rd(g) }; });
    // opening the list must not move the calories: carry over what the rounded amounts leave out
    const t = (k) => item.ing.reduce((s, x) => s + x[k] * N[x.i][1], 0);
    item.ingM = t('g') ? lvMult(a, item.lv) * t('g0') / t('g') : 1;
  }
  function ingHTML(x, i) {
    const N = window.INGR.n;
    const [f] = ingOf(x.food);
    return `<div class="ings"><p class="sub">Ingredients in your portion (${fmt(x.grams)} g). Change any amount and the calories update.</p>
      ${x.ing.map((g, j) => `<label class="ing"><span>${esc(N[g.i][0])}</span>
        <input type="number" inputmode="decimal" min="0" step="any" data-ing="${i}:${j}" value="${fmt(g.g)}" aria-label="${esc(N[g.i][0])} grams"><em>g</em>
        <b>${Math.round(g.g * N[g.i][1] * f / 100)}</b></label>`).join('')}
    </div>`;
  }
  const fmt = (n) => String(Math.round(n * 100) / 100);
  function portionText(item) {
    const r = item.food;
    if (item.pi >= 0 && r.nog) return `${fmt(item.count)} × ${r.u[item.pi][0].replace(/^1 /, '')}`;
    if (item.pi >= 0) return `${fmt(item.count)} × ${r.u[item.pi][0].replace(/^1 /, '')} (${fmt(r.u[item.pi][1])} g each)`;
    if (item.pi === -2) return `${fmt(item.count)} × ${item.unit} (standard ${MEASURE[item.unit][1]} g/ml)`;
    if (item.pi === -3) return `${fmt(item.count)} ml (≈ ${Math.round(item.grams)} g)`;
    return `${fmt(item.grams)} g`;
  }

  // "1,5", "2½" and "one and a half" are amounts, not two foods
  const FRAC = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8' };
  const amounts = (t) => t.replace(/(\d),(\d{3})(?!\d)/g, '$1$2').replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2').replace(/\s*([½¼¾⅓⅔⅛])\s*/g, (_, f) => ` ${FRAC[f]} `)
    .replace(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten) (?:and|n|&) (?:a |an |one )?(half|quarter)\b/gi, (_, a, f) => `${a} ${/half/i.test(f) ? '1/2' : '1/4'}`)
    .replace(/\b(?:a|one) (cup|katori|bowl|plate|glass|mug|slice|spoon|piece) and (?:a )?half\b/gi, '1 1/2 $1').replace(/\bthree[ -]quarters?\b/gi, '3/4');
  const MILKY = /(^|[,;+&\n]|\band\b)(\s*(?:(?:\d[\d./ ]*|a|one|two|three|half)\s+)?(?:(?:small |big |large )?(?:cups?|glass(?:es)?|mugs?)\s+(?:of\s+)?)?(?:milk |masala |filter |hot |ginger )?(?:tea|chai|chaya|coffee|kaapi))\s+(?:with|and)\s+(?:milk(?: and |, ?)?)?(?:sugar)?(?=\s*(?:$|[,;+&\n]|\band\b))/gi; // these already count their milk and sugar
  function splitParts(text) {
    return amounts(text).replace(MILKY, '$1$2').replace(/\s*(?:,|\bwith\b|\band\b)\s*(?=(?:less|low|more|extra)\s+(?:oil|ghee|butter|sugar)\s*(?:$|,|;|\n|\+|&|\band\b|\bwith\b))/gi, ' ').replace(/^\s*(breakfast|lunch|dinner|snacks?)\s*[:\-–]?\s*/i, '')
      .replace(/\b(dal|daal) (chawal|rice)\b|दाल चावल/gi, 'rice, dal').replace(/\bbread butter\b/gi, 'bread, butter')
      .replace(/(bajra |jowar |ragi |makki ki )?\b(roti|chapati|chapathi|phulka)s? with ghee\b/gi, (m, g) => !g ? 'ghee roti' : /bajra/i.test(g) ? 'ghee bajra rotla' : m).replace(/\bsweet ?corn\b(?!\s+(soup|chicken|veg))/gi, 'corn').replace(/\btofu\b(?!\s+(curry|and))/gi, 'soybean curd').replace(/\bbajra rotis?\b/gi, 'sajja rotte')
      .replace(/\b(shawarma plate|plate shawarma)\b/gi, 'shawarmaplate').replace(/\bmac(aroni)? (and|n|&) cheese\b/gi, 'mac cheese').replace(/\bhot (and|n|&) sour\b/gi, 'hot sour').replace(/\boats with milk\b/gi, 'milk oats')
      .split(/,|;|\+|&|\n|\s(?:और|आणि|ಮತ್ತು|మరియు|மற்றும்)\s|\band\b|\bwith\b|\bplus\b/i).map((x) => x.trim()).filter(Boolean);
  }

  // you typed "less sugar" but this food has no such choice: say so instead of ignoring it quietly
  function lvMissing(x) {
    const d = adjFor(x.food), miss = [1, 2].filter((k) => x.lv[k] && !(d && d[k]));
    return miss.length ? `<div class="sub">No less or more ${miss.map((k) => (k === 1 ? 'oil' : 'sugar')).join(' or ')} choice for this food, so these are its normal calories.</div>` : '';
  }
  let preview = [];
  function rowHTML(x, i) {
    if (x.showIng && !x.ing && x.food) startIng(x);
    if (!x.food) {
      return `<div class="pv unknown${x.closest ? ' ask' : ''}" data-i="${i}">
        <div class="pv-main"><div class="grow"><div class="title">${esc(x.text)}</div>
        <div class="sub">${x.closest ? 'No exact match. Pick the closest food below, search packet foods, or type the calories.' : 'Not found. Search packet foods, or type the calories yourself.'}</div></div>
        <input type="number" inputmode="numeric" min="0" max="10000" data-kcal="${i}" value="${x.kcal ?? ''}" placeholder="kcal" aria-label="Calories for ${esc(x.text)}"></div>
        <div class="pv-actions"><button type="button" class="link" data-online="${i}">Search packet foods online</button>
        </div>
        ${x.closest || x.showAlts ? altsHTML(x, i, true) : ''}${x.onlineMsg ? `<p class="sub">${esc(x.onlineMsg)}</p>` : ''}
      </div>`;
    }
    const r = x.food;
    const opts = r.u.map(([l, g], j) => `<option value="${j}" ${x.pi === j ? 'selected' : ''}>${esc(l)}${r.nog ? '' : ` (${fmt(g)} g)`}</option>`).join('')
      + (x.pi === -2 ? `<option value="-2" selected>${esc(x.unit)} (${MEASURE[x.unit][1]} g)</option>` : '')
      + (r.nog ? '' : `<option value="-1" ${x.pi === -1 ? 'selected' : ''}>grams</option>`)
      + (dens(r) ? `<option value="-3" ${x.pi === -3 ? 'selected' : ''}>ml</option>` : '');
    return `<div class="pv${x.ambiguous ? ' ask' : ''}" data-i="${i}">
      <div class="pv-main"><div class="grow">
        <div class="title">${esc(r.n)}</div>
        <div class="sub">${esc(portionText(x))} · <span class="src src-${r.s}">${esc(SRC[r.s])}</span>${x.edited ? ' · changed by you' : ''}</div>
        ${lvMissing(x)}
        ${x.linked ? `<div class="sub typical">Typical amount for ${esc(x.linked)}. Change it if you had more or less.</div>` : ''}
      </div><div class="kc">${x.kcal}<small>kcal</small></div></div>
      ${x.ambiguous ? `<p class="askq">Which one did you mean? Pick the exact one:</p>${altsHTML(x, i, true)}` : ''}
      <div class="pv-edit">
        <input type="number" inputmode="decimal" min="0" step="any" data-count="${i}" value="${fmt(x.count)}" aria-label="Amount">
        <select data-portion="${i}" aria-label="Portion">${opts}</select>
        <input type="number" inputmode="numeric" min="0" data-kcal="${i}" value="${x.kcal}" aria-label="Calories" title="Calories">
      </div>
      <div class="pv-actions">
        ${x.ambiguous ? '' : `<button type="button" class="link" data-alts="${i}">${x.showAlts ? 'Hide other matches' : 'Not this? Other matches'}</button>`}
        ${ingOf(r) ? `<button type="button" class="link" data-ings="${i}">${x.showIng ? 'Hide ingredients' : 'Ingredients'}</button>` : ''}
      </div>
      ${lvHTML(adjFor(r), x.lv, i)}
      ${sidesHTML(x, i)}
      ${x.showIng && x.ing ? ingHTML(x, i) : ''}
      ${x.showAlts && !x.ambiguous ? altsHTML(x, i) : ''}${x.onlineMsg ? `<p class="sub">${esc(x.onlineMsg)}</p>` : ''}
    </div>`;
  }
  function altsHTML(x, i, all) {
    const list = (x.online || []).concat(x.options).filter((r) => r !== x.food || all).slice(0, 10);
    const more = `<button type="button" class="link" data-online="${i}">Search packet foods online</button>`;
    if (!list.length) return `<p class="sub">No other matches.</p>${x.food ? more : ''}`;
    return `<div class="alts">${list.map((r) => {
      const idx = x.options.indexOf(r) >= 0 ? 'o' + x.options.indexOf(r) : 'n' + (x.online || []).indexOf(r);
      const d = r.u[0] ? `${r.u[0][0]} ≈ ${Math.round(r.k * r.u[0][1] / 100)} kcal` : `${Math.round(r.k)} kcal per 100 g`;
      return `<button type="button" class="alt${r === x.food ? ' on' : ''}" data-pick="${i}" data-opt="${idx}"><b>${esc(r.n)}</b><span>${esc(d)} · ${esc(SRC[r.s])}</span></button>`;
    }).join('')}</div>${x.food ? more : ''}`;
  }
  function renderPreview() {
    const box = $('foodPreview');
    if (preview.length) loadIngredients();
    if (!preview.length) { box.innerHTML = ''; return; }
    const total = preview.reduce((a, x) => a + (Number(x.kcal) || 0), 0);
    box.innerHTML = preview.map(rowHTML).join('') + `<div class="pv-total"><span>Total</span><span id="pvTotal">${total} kcal</span></div>`;
  }
  const updateTotal = () => { const t = $('pvTotal'); if (t) t.textContent = preview.reduce((a, x) => a + (Number(x.kcal) || 0), 0) + ' kcal'; };

  let pvTimer;
  function refreshPreview() {
    const parts = splitParts($('foodText').value);
    // keep choices already made for parts that didn't change
    preview = parts.map((t) => preview.find((x) => x.text === t) || makeItem(t));
    linkSides();
    renderPreview();
  }
  $('foodText').addEventListener('input', () => {
    clearTimeout(pvTimer);
    pvTimer = setTimeout(() => {
      // "breakfast: 2 idli" also picks the meal
      const m = $('foodText').value.toLowerCase().match(/\b(breakfast|lunch|dinner|snacks?)\b/);
      if (m) { meal = m[1].startsWith('snack') ? 'Snack' : m[1][0].toUpperCase() + m[1].slice(1); renderMealSeg(); }
      refreshPreview();
    }, 300);
  });

  $('foodPreview').addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.count != null) {
      const x = preview[t.dataset.count]; x.count = Number(t.value) || 0; x.edited = false; if (x.linked) { x.linked = null; x.userAmt = true; } calcItem(x);
      const row = t.closest('.pv');
      if (x.showIng) { startIng(x); const box = row.querySelector('.ings'); if (box) box.outerHTML = ingHTML(x, +t.dataset.count); } row.querySelector('[data-kcal]').value = x.kcal; row.querySelector('.kc').firstChild.textContent = x.kcal;
      row.querySelector('.sub').firstChild.textContent = portionText(x) + ' · ';
      const ty = row.querySelector('.typical'); if (ty && !x.linked) ty.remove();
      // sides that follow this food get their typical amount again
      const before = preview.map((y) => y.kcal); linkSides();
      preview.forEach((y, j) => { if (j !== +t.dataset.count && y.kcal !== before[j]) { const el = $('foodPreview').querySelector(`.pv[data-i="${j}"]`); if (el) el.outerHTML = rowHTML(y, j); } });
      const sd = row.querySelector('.sides'); if (sd) sd.outerHTML = sidesHTML(x, +t.dataset.count) || '<div class="sides"></div>';
      updateTotal();
    } else if (t.dataset.ing != null) {
      const [ii, j] = t.dataset.ing.split(':').map(Number); const x = preview[ii];
      x.ing[j].g = Math.max(0, Number(t.value) || 0); x.edited = true; calcItem(x, true);
      const row = t.closest('.pv'); row.querySelector('[data-kcal]').value = x.kcal; row.querySelector('.kc').firstChild.textContent = x.kcal;
      const N = window.INGR.n; const [f] = ingOf(x.food);
      t.closest('.ing').querySelector('b').textContent = Math.round(x.ing[j].g * N[x.ing[j].i][1] * f / 100);
      updateTotal();
    } else if (t.dataset.kcal != null) {
      const x = preview[t.dataset.kcal]; x.kcal = t.value === '' ? null : Math.round(Number(t.value)); x.edited = !!x.food;
      const kc = t.closest('.pv').querySelector('.kc'); if (kc) kc.firstChild.textContent = x.kcal ?? '';
      updateTotal();
    }
  });
  $('foodPreview').addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.portion == null) return;
    const x = preview[t.dataset.portion]; const v = Number(t.value);
    if (v === -1 && x.pi !== -1) { x.count = Math.round(x.grams); }
    else if (v === -3 && x.pi !== -3) { x.count = Math.round(x.grams / (dens(x.food) || 1)); }
    else if (v >= 0 && x.pi < 0) { x.count = 1; }
    const wasLinked = x.linked && (v === -1 || v === -3);
    x.pi = v; x.edited = false; if (!wasLinked && x.linked) { x.linked = null; x.userAmt = true; } calcItem(x); linkSides(); renderPreview();
  });
  $('foodPreview').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.alts != null) { const x = preview[b.dataset.alts]; x.showAlts = !x.showAlts; renderPreview(); }
    else if (b.dataset.ings != null) { const x = preview[b.dataset.ings]; x.showIng = !x.showIng; if (x.showIng && !x.ing) startIng(x); renderPreview(); }
    else if (b.dataset.pick != null) {
      const x = preview[b.dataset.pick]; const o = b.dataset.opt;
      const r = o[0] === 'o' ? x.options[+o.slice(1)] : x.online[+o.slice(1)];
      x.ambiguous = false; x.showAlts = false; x.edited = false; x.linked = null; x.userAmt = true; setFood(x, r); renderPreview();
    } else if (b.dataset.lv) {
      const [i, k, v] = b.dataset.lv.split(':').map(Number), x = preview[i];
      x.lv = { ...x.lv, [k]: v }; x.edited = false; calcItem(x); renderPreview();
      const n = $('foodPreview').querySelector(`[data-lv="${b.dataset.lv}"]`); if (n) n.focus({ preventScroll: true });
    } else if (b.dataset.online != null) onlineSearch(preview[b.dataset.online]);
    else if (b.dataset.side != null) {
      const ta = $('foodText'); ta.value = ta.value.replace(/[\s,]+$/, '') + ', ' + b.dataset.side;
      clearTimeout(pvTimer); refreshPreview();
    }
  });

  // ---------- Open Food Facts: packaged foods, looked up only when you tap the button ----------
  async function onlineSearch(x) {
    const name = (x.q.name || x.text).replace('sevenup', '7up').replace('fivestar', '5 star');
    x.onlineMsg = 'Searching Open Food Facts…'; renderPreview();
    try {
      const code = name.replace(/\s/g, '');
      const fields = 'code,product_name,brands,nutriments,serving_size,serving_quantity';
      const url = /^\d{8,14}$/.test(code)
        ? `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${fields}`
        : `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(name)}&json=1&page_size=12&fields=${fields}`;
      const res = await fetch(url);
      if (!res.ok && res.status !== 404) throw new Error(res.status);
      const d = res.ok ? await res.json() : {}; // 404: they don't know this barcode
      const prods = d.product ? [d.product] : d.products || [];
      x.online = prods.map(offToFood).filter(Boolean);
      x.onlineMsg = x.online.length ? `Found ${x.online.length} packet food${x.online.length === 1 ? '' : 's'}. Tap the right one.` : 'Nothing found online. Type the calories from the packet.';
      if (x.online.length) x.showAlts = true;
      if (x.online.length) x.ambiguous = false;
    } catch {
      x.onlineMsg = location.hostname.endsWith('claude.ai') || location.hostname.includes('claudeusercontent')
        ? 'Online search is blocked in this preview. It works once the app is hosted.'
        : 'Could not reach Open Food Facts. Check your internet, or type the calories.';
    }
    renderPreview();
  }
  function offToFood(p) {
    const n = p.nutriments || {}; const k = Number(n['energy-kcal_100g']);
    const name = (p.product_name || '').trim(); const brand = (p.brands || '').split(',')[0].trim();
    if (!name || !(k > 0)) return null;
    const u = [];
    const sq = Number(p.serving_quantity); const ss = p.serving_size || '';
    const m = ss.match(/(\d+)\s*(biscuits?|cookies?|pieces?|pcs?|bars?|slices?)/i);
    if (sq > 0) {
      if (m && +m[1] > 0) { u.push([`1 ${m[2].toLowerCase().replace(/s$/, '').replace('cookie', 'biscuit')}`, Math.round((sq / +m[1]) * 10) / 10]); }
      u.push([`1 serving (${ss.slice(0, 24)})`, sq]);
    }
    return { n: brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name, k, p: Number(n.proteins_100g) || 0, u, s: 'O', code: p.code };
  }

  $('foodForm').addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(pvTimer); newDay();
    if (!preview.length || splitParts($('foodText').value).join('|') !== preview.map((x) => x.text).join('|')) refreshPreview();
    if (!preview.length) { toast('Type what you ate first'); return; }
    const missing = preview.filter((x) => x.kcal == null);
    if (missing.length) { toast(`Add calories for "${missing[0].text}"`); return; }
    const none = preview.find((x) => x.food && !(x.count > 0) && !x.edited);
    if (none) { toast(`Type how much ${shortName(none.food.n).toLowerCase()} you had`); const box = $('foodPreview').querySelector(`[data-count="${preview.indexOf(none)}"]`); if (box) box.focus(); return; }
    const ask1 = preview.find((x) => x.ambiguous && x.food && !x.edited);
    if (ask1) { toast(`Pick which "${ask1.q.name}" you had`); return; }
    preview.forEach((x) => {
      const label = x.food ? `${x.food.n}${lvText(adjFor(x.food), x.lv)} · ${portionText(x)}` : x.text;
      const entry = { id: uid(), name: label, cal: x.kcal, prot: x.prot || 0, meal, src: x.edited || !x.food ? 'M' : x.food.s };
      // keep what's needed to change the amount later
      if (x.food && x.grams > 0) entry.amt = { n: x.food.n, lv: x.lv, k: (x.kcal * 100) / x.grams / lvMult(adjFor(x.food), x.lv), p: ((x.prot || 0) * 100) / x.grams, u: x.food.u, pi: x.pi, unit: x.unit, count: x.count, d: dens(x.food), s: x.food.s, ...(x.food.nog ? { nog: 1 } : {}) };
      day().food.push(entry);
      // remember foods you typed yourself, packet foods you picked online, and numbers you changed
      if (!x.food) {
        const { qty, unit, name } = x.q, mass = unit in MASS;
        state.foods[(name || x.text).toLowerCase()] = { name: name || x.text, cal: mass ? x.kcal : x.kcal / (qty || 1), prot: 0, g: mass ? (qty || 1) * MASS[unit] : 100, unit: mass ? '1 portion' : `1 ${unit || 'serving'}`, src: 'M', nog: !mass };
      }
      else if (x.food.s === 'O' && !x.food.mine) { state.foods[x.food.n.toLowerCase()] = { name: x.food.n, cal: Math.round(x.food.k * (x.food.u[0] ? x.food.u[0][1] : 100) / 100), prot: x.food.p * (x.food.u[0] ? x.food.u[0][1] : 100) / 100, g: x.food.u[0] ? x.food.u[0][1] : 100, unit: x.food.u[0] ? x.food.u[0][0] : '100 g', src: 'O' }; }
      else if (x.edited && x.grams > 0) { state.foods[(x.q.name || x.text).toLowerCase()] = { name: `${x.q.name || x.text} (my version)`, cal: Math.round(x.kcal / (x.count || 1)), prot: x.prot / (x.count || 1), g: x.grams / (x.count || 1), unit: x.pi >= 0 ? x.food.u[x.pi][0] : '1 serving', src: 'M' }; }
    });
    foodIndex = null;
    const total = preview.reduce((a, x) => a + x.kcal, 0);
    save();
    $('foodText').value = ''; preview = []; renderPreview();
    render(); toast(`Added ${total} kcal to ${meal}`);
  });

  function renderFood() {
    mealClock(); renderMealSeg();
    const d = peek(current);
    const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
    $('mealList').innerHTML = meals.map((m) => {
      const items = d.food.filter((f) => f.meal === m);
      if (!items.length) return '';
      return `<div class="meal"><div class="meal-head"><span>${m}</span><span>${sum(items, 'cal')} kcal</span></div>
        <ul class="list">${items.map((f) => swipeWrap('li', `<div class="item swipe" data-id="${f.id}">
          <button type="button" class="grow tap" data-edit-food="${f.id}" aria-label="Change ${esc(f.name)}"><div class="title">${esc(f.name)}</div><div class="sub">${f.cal} kcal${f.prot ? ` · ${f.prot} g protein` : ''}</div></button>
          <span class="chev" aria-hidden="true">›</span></div>`)).join('')}</ul></div>`;
    }).join('') + (d.food.length ? '<p class="hint">Tap a food to change it. Swipe it right to remove it.</p>' : '') || '<p class="empty">No food logged for this day yet.</p>';


  }
  // ---------- change a food you already logged ----------
  const amtGrams = (a) => a.pi >= 0 ? a.count * a.u[a.pi][1] : a.pi === -2 ? a.count * MEASURE[a.unit][1] : a.pi === -3 ? a.count * (a.d || 1) : a.count;
  // Entries without a saved amount (older ones, or calories typed by hand): work it out from the logged name
  function recoverAmt(f) {
    const cut = f.name.lastIndexOf(' · '), n = f.name.slice(0, cut), t = f.name.slice(cut + 3);
    const make = (a) => { const g = amtGrams(a); a.k = g ? (f.cal * 100) / g : 0; a.p = g ? ((f.prot || 0) * 100) / g : 0; return a; };
    if (cut > 0) {
      if (!foodIndex) buildIndex();
      const r = foodIndex.find((x) => x.n === n), base = { n, u: r ? r.u.map((x) => [...x]) : [], d: dens({ n }), s: f.src };
      let m = t.match(/^([\d.]+) × (.+) \(([\d.]+) g each\)$/);
      if (m) {
        let pi = base.u.findIndex(([l, g]) => l.replace(/^1 /, '') === m[2] && fmt(g) === m[3]);
        if (pi < 0) { base.u.unshift([`1 ${m[2]}`, +m[3]]); pi = 0; }
        return make({ ...base, pi, count: +m[1] });
      }
      m = t.match(/^([\d.]+) × (\w+) \(standard/);
      if (m && MEASURE[m[2]] && MEASURE[m[2]][1]) return make({ ...base, pi: -2, unit: m[2], count: +m[1] });
      m = t.match(/^([\d.]+) ml\b/);
      if (m) return make({ ...base, d: base.d || 1, pi: -3, count: +m[1] });
      m = t.match(/^([\d.]+) × ([a-z]+)$/i);
      if (m) return make({ ...base, u: [[`1 ${m[2]}`, 100]], d: null, nog: 1, pi: 0, count: +m[1] });
      m = t.match(/^([\d.]+) g$/);
      if (m) return make({ ...base, pi: -1, count: +m[1] });
    }
    const q = readQty(f.name.replace(/[×·]/g, ' ')), name = q.name || f.name;
    if (q.unit in MASS) return make({ n: name, u: [], d: null, pi: -1, count: (q.qty || 1) * MASS[q.unit], s: f.src });
    return make({ n: name, u: [[`1 ${q.unit || 'serving'}`, 100]], d: null, pi: 0, count: q.qty || 1, s: f.src, nog: 1 }); // just a number of them, weight unknown
  }
  function amtText(a) {
    if (a.nog) return `${fmt(a.count)} × ${a.u[0][0].replace(/^1 /, '')}`;
    if (a.pi >= 0) return `${fmt(a.count)} × ${a.u[a.pi][0].replace(/^1 /, '')} (${fmt(a.u[a.pi][1])} g each)`;
    if (a.pi === -2) return `${fmt(a.count)} × ${a.unit} (standard ${MEASURE[a.unit][1]} g/ml)`;
    if (a.pi === -3) return `${fmt(a.count)} ml (≈ ${Math.round(amtGrams(a))} g)`;
    return `${fmt(a.count)} g`;
  }
  // The panel slides up from the bottom. Every change is saved straight away; closing it offers Undo.
  const sheet = $('sheet'), sheetBox = $('sheetBox');
  let ed = null; // the food being changed: { k: day, id, before: copy for Undo, base: grams kept while trying other units }
  const edFood = () => ed && day(ed.k).food.find((x) => x.id === ed.id);
  // "item" or "medium" says little on its own: call it "idli" or "medium dosa"
  function pieceName(a, l) {
    const nm = shortName(a.n).toLowerCase().split('/')[0], w = l.replace(/^1 /, '').replace(/\s*\(.*$/, '').replace(/,.*$/, '').trim();
    if (/^(item|serving|piece|pc|fruit)$/i.test(w)) return w === 'serving' && !a.nog ? w : nm;
    return /^(extra |jumbo |very )?(small|medium|large|regular|miniature)$/i.test(w) ? `${w} ${nm}` : w;
  }
  const unitName = (a) => a.pi >= 0 ? pieceName(a, a.u[a.pi][0]) : a.pi === -2 ? a.unit : a.pi === -3 ? 'ml' : 'grams';
  function unitChips(a) {
    const c = [];
    a.u.map(([l, g], j) => [j, a.nog ? pieceName(a, l) : `${pieceName(a, l)} · ${fmt(g)} g`, l]).filter(([j, , l]) => j === a.pi || !/(surface|cubic) inch/.test(l))
      .forEach((x, n) => { if (n < 6 || x[0] === a.pi) c.push(x); });
    if (a.pi === -2 || a.unit in MEASURE && a.unit0) c.push([-2, `${a.unit} · ${MEASURE[a.unit][1]} g`]);
    if (!a.nog) c.push([-1, 'grams']);
    if (a.d && !a.nog) c.push([-3, 'ml']);
    return c.length < 2 ? '' : c.map(([v, l]) => `<button type="button" data-unit="${v}" aria-pressed="${v === a.pi}">${esc(l)}</button>`).join('');
  }
  function openSheet(id) {
    const f = day().food.find((x) => x.id === id);
    if (!f) return;
    const before = JSON.stringify(f);
    if (!f.amt) f.amt = recoverAmt(f);
    const a = f.amt;
    if (a.pi === -2) a.unit0 = 1; // keep offering the household measure it was logged with
    ed = { k: current, id, before, base: amtGrams(a), at: Date.now() };
    sheetBox.innerHTML = `<div class="grab" aria-hidden="true"></div>
      <div class="sh-head"><h2 id="shTitle">${esc(a.n)}</h2>
        <label class="sh-kcal"><input type="text" inputmode="numeric" id="shKcal" aria-label="Calories" maxlength="5" autocomplete="off"><span>kcal</span></label></div>
      <div class="stepper">
        <button type="button" data-step="-1" aria-label="Less">−</button>
        <label><input type="text" inputmode="decimal" id="shAmt" maxlength="7" autocomplete="off" aria-label="Amount"><span id="shUnit"></span></label>
        <button type="button" data-step="1" aria-label="More">+</button>
      </div>
      <div class="chips" id="shUnits" role="group" aria-label="Unit"></div>
      <div id="shLv"></div>
      <div class="seg" id="shMeal" role="group" aria-label="Meal">${['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((m) => `<button type="button" data-m="${m}">${m}</button>`).join('')}</div>
      <button type="button" class="btn primary" id="shDone">Done</button>`;
    refreshSheet();
    sheetBox.style.transform = '';
    sheet.classList.add('open');
    document.body.classList.add('sheet-open');
    outside().forEach((el) => { el.inert = true; });
    sheetBox.scrollTop = 0;
    sheetBox.classList.toggle('fits', sheetBox.scrollHeight <= sheetBox.clientHeight + 1);
    sheetBox.focus({ preventScroll: true }); // no cursor, no keyboard until you tap a number
  }
  const outside = () => [...document.body.children].filter((el) => !['SCRIPT'].includes(el.tagName) && !el.classList.contains('sheet') && !['modal', 'toast'].includes(el.id));
  // shows the current values; skips the box being typed in
  function refreshSheet() {
    const f = edFood(); if (!f) return;
    const a = f.amt, typing = document.activeElement;
    const set = (el, v) => { if (el && el !== typing) el.value = v; };
    set($('shKcal'), f.cal);
    set($('shAmt'), fmt(a.count));
    $('shUnit').textContent = unitName(a);
    $('shUnits').innerHTML = unitChips(a);
    $('shLv').innerHTML = lvHTML(amtAdj(a), a.lv, 's');
    $('shMeal').querySelectorAll('button').forEach((b) => { const on = b.dataset.m === f.meal; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  const amtAdj = (a) => (a.s !== 'O' && !/\(my version\)$/.test(a.n) && !a.nog ? adjOf(a.n) : null);
  function saveSheet(keepKcal) {
    const f = edFood(); if (!f) return;
    const a = f.amt;
    if (!keepKcal) f.cal = Math.round(a.k * lvMult(amtAdj(a), a.lv) * amtGrams(a) / 100);
    f.prot = Math.round(a.p * amtGrams(a) / 10) / 10;
    f.name = `${a.n}${lvText(amtAdj(a), a.lv)} · ${amtText(a)}`;
    save(); refreshSheet(); render();
  }
  function setAmount(v) {
    const f = edFood(); if (!f) return;
    f.amt.count = v; ed.base = amtGrams(f.amt);
    saveSheet();
  }
  function stepAmount(dir) {
    const f = edFood(); if (!f) return;
    const a = f.amt, c = a.count;
    const fine = a.pi === -1 || a.pi === -3; // grams and ml move in tens, pieces and cups by one
    const st = fine ? (c < 20 || (c === 20 && dir < 0) ? 5 : 10) : 1;
    const v = dir > 0 ? (Math.floor(c / st + 1e-6) + 1) * st : (Math.ceil(c / st - 1e-6) - 1) * st;
    setAmount(Math.max(fine ? Math.min(5, c) : Math.min(0.5, c), v));
  }
  function setUnit(v) {
    const f = edFood(), a = f && f.amt; if (!a || a.pi === v) return;
    const g = ed.base;
    a.pi = v;
    a.count = v === -1 ? Math.round(g) || 1 : v === -3 ? Math.round(g / (a.d || 1)) || 1 : Math.max(0.1, Math.round(g / (v === -2 ? MEASURE[a.unit][1] : a.u[v][1]) * 10) / 10);
    saveSheet();
  }
  function closeSheet() {
    if (!ed) return;
    const { k, id, before } = ed, f = edFood();
    ed = null;
    if (sheet.contains(document.activeElement)) document.activeElement.blur();
    sheet.classList.remove('open'); sheetBox.style.transform = '';
    document.body.classList.remove('sheet-open');
    outside().forEach((el) => { el.inert = false; });
    const row = $('mealList').querySelector(`[data-edit-food="${id}"]`);
    if (row) row.focus({ preventScroll: true, focusVisible: false });
    const old = JSON.parse(before);
    if (f && (f.cal !== old.cal || f.name !== old.name || f.meal !== old.meal)) {
      toast('Saved', () => { const l = day(k).food, i = l.findIndex((x) => x.id === id); if (i >= 0) l[i] = old; save(); render(); });
    }
  }
  const num = (t) => { const v = Number(t.trim().replace(',', '.')); return t.trim() && v > 0 && v < 100000 ? v : null; };
  sheetBox.addEventListener('input', (e) => {
    const v = num(e.target.value), f = edFood();
    if (v == null || !f) return; // half-typed or empty: keep the last good number
    if (e.target.id === 'shAmt') setAmount(v);
    else if (e.target.id === 'shKcal') { f.cal = Math.round(v); f.amt.k = (f.cal * 100) / amtGrams(f.amt) / lvMult(amtAdj(f.amt), f.amt.lv); f.src = 'M'; saveSheet(true); }
  });
  // tapping a number selects all of it, so typing replaces it
  sheetBox.addEventListener('focusin', (e) => { const t = e.target; if (t.tagName === 'INPUT') { t.select(); setTimeout(() => { if (document.activeElement === t) t.setSelectionRange(0, t.value.length); }, 0); } });
  sheetBox.addEventListener('focusout', () => setTimeout(refreshSheet, 0));
  sheetBox.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (e.detail > 0) sheetBox.focus({ preventScroll: true }); // clicked, not keyed: Enter should now close, not press this button again
    if (b.id === 'shDone') closeSheet();
    else if (b.dataset.step) stepAmount(+b.dataset.step);
    else if (b.dataset.unit) { setUnit(+b.dataset.unit); const n = sheetBox.querySelector(`[data-unit="${b.dataset.unit}"]`); if (n && !e.detail) n.focus({ preventScroll: true }); }
    else if (b.dataset.lv) {
      const f = edFood(), [, k, v] = b.dataset.lv.split(':').map(Number); if (!f) return;
      f.amt.lv = { 1: 0, 2: 0, ...f.amt.lv, [k]: v }; saveSheet();
      const n = sheetBox.querySelector(`[data-lv="${b.dataset.lv}"]`); if (n && !e.detail) n.focus({ preventScroll: true });
    }
    else if (b.dataset.m) { const f = edFood(); if (f) { f.meal = b.dataset.m; save(); refreshSheet(); render(); } }
  });
  document.addEventListener('keydown', (e) => {
    if (!ed) return;
    if (e.key === 'Escape' || (e.key === 'Enter' && e.target.tagName !== 'BUTTON')) { e.preventDefault(); closeSheet(); }
  });
  // a tap that starts and ends outside the panel closes it (the wait ignores the second half of a double-click)
  let downOutside = false;
  sheet.addEventListener('pointerdown', (e) => { downOutside = e.target === sheet; });
  sheet.addEventListener('click', (e) => { if (e.target === sheet && downOutside && ed && Date.now() - ed.at > 350) closeSheet(); });
  // pull a panel down to close it
  function pullDown(sheetBox, closeSheet) {
    let pid = null, y0 = 0, x0 = 0, dy = 0, drag = false, block = false;
    const stop = (close) => {
      if (pid == null) return;
      pid = null; sheetBox.classList.remove('dragging');
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel);
      if (drag) { block = true; setTimeout(() => { block = false; }, 50); }
      sheetBox.style.transform = ''; if (close && drag && dy > 70) closeSheet();
    };
    const move = (e) => {
      if (e.pointerId !== pid) return;
      if (e.pointerType === 'mouse' && !(e.buttons & 1)) { stop(true); return; }
      dy = e.clientY - y0;
      if (!drag) {
        if (dy > 10 && dy > Math.abs(e.clientX - x0) && sheetBox.scrollTop <= 0) { drag = true; sheetBox.classList.add('dragging'); try { sheetBox.setPointerCapture(pid); } catch { /* released */ } } else return;
      }
      sheetBox.style.transform = `translateY(${Math.max(0, dy)}px)`;
    };
    const up = (e) => { if (e.pointerId === pid) { move(e.pointerType === 'mouse' ? { pointerId: pid, clientX: e.clientX, clientY: e.clientY } : e); stop(true); } };
    const cancel = (e) => { if (e.pointerId === pid) stop(false); };
    sheetBox.addEventListener('pointerdown', (e) => {
      if (pid != null || e.button > 0 || !e.isPrimary || e.target.closest('input,select,textarea')) return;
      pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; dy = 0; drag = false;
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    });
    // on a touch screen the browser takes a downward drag for scrolling; at the top of the panel it is a pull instead
    let ty = 0, tx = 0, pull = null;
    sheetBox.addEventListener('touchstart', (e) => { const t = e.touches[0]; ty = t.clientY; tx = t.clientX; pull = e.touches.length > 1 || sheetBox.scrollTop > 0 || e.target.closest('input,select,textarea') ? false : null; }, { passive: true });
    sheetBox.addEventListener('touchmove', (e) => {
      const t = e.touches[0], y = t.clientY - ty, x = t.clientX - tx;
      if (pull == null && (x || y)) pull = y > 0 && y > Math.abs(x);
      if (pull && e.cancelable) e.preventDefault();
    }, { passive: false });
    sheetBox.addEventListener('click', (e) => { if (block) { block = false; e.stopPropagation(); e.preventDefault(); } }, true);
  }
  pullDown(sheetBox, closeSheet);
  // keep the panel above the phone keyboard
  if (window.visualViewport) {
    const lift = () => { const px = `${Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop)}px`; document.querySelectorAll('.sheet').forEach((s) => { s.style.paddingBottom = s.classList.contains('open') ? px : ''; }); };
    visualViewport.addEventListener('resize', lift); visualViewport.addEventListener('scroll', lift);
  }
  $('mealList').addEventListener('click', (e) => { const r = e.target.closest('.item'); if (r && !r.dataset.gone) openSheet(r.dataset.id); });
  function removeFood(id) {
    const d = day(); const i = d.food.findIndex((f) => f.id === id);
    if (i < 0) return;
    const [f] = d.food.splice(i, 1); save(); render();
    const k = current;
    toast(`Removed ${f.cal} kcal`, () => { day(k).food.splice(i, 0, f); save(); render(); });
  }
  swipeable($('mealList'), removeFood);
  function renderExercise() {
    if (!$('exForm').classList.contains('hidden')) exEstimate(); // your weight may just have been added
    const d = peek(wday);
    $('exList').innerHTML = d.ex.map((x) => swipeWrap('li', `<div class="item swipe" data-id="${x.id}">
      <div class="grow"><div class="title">${esc(x.name)}</div><div class="sub">${x.min ? x.min + ' min · ' : ''}${x.cal} kcal burned</div></div></div>`)).join('');
  }
  swipeable($('exList'), (id) => {
    const k = wday, d = day(k); const i = d.ex.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [x] = d.ex.splice(i, 1); save(); render();
    toast(`Removed ${x.name}`, () => { day(k).ex.splice(i, 0, x); save(); render(); });
  });
  // "Add another activity": calories are worked out from the activity, minutes and your weight, and only while both are there
  let exTyped = false, exGone;
  const exFold = (open) => {
    clearTimeout(exGone); exTyped = false; $('exForm').reset(); exTips(); exEstimate();
    $('exForm').classList.toggle('hidden', !open); $('exOpen').classList.toggle('hidden', !!open);
    if (open) { $('exName').focus({ preventScroll: true }); $('exForm').scrollIntoView({ block: 'center' }); } else if ($('exForm').contains(document.activeElement)) document.activeElement.blur();
  };
  const EX = (window.EXERCISES || []).map(([names, met, near]) => { const all = names.split('|'); return { n: all[0], all: all.map((x) => x.toLowerCase()), met, near }; });
  const exMatch = () => { // the longest known name inside what was typed
    const name = $('exName').value.toLowerCase(); let hit = null, best = 0;
    EX.forEach((x) => x.all.forEach((n) => { if (n.length > best && new RegExp('(^|[^a-z])' + n + '(e?s|ing)?(?![a-z])').test(name)) { best = n.length; hit = x; } }));
    return hit;
  };
  function exTips() { // up to four names to tap while typing
    const q = $('exName').value.trim().toLowerCase(), at = (x) => Math.min(...x.all.map((n) => (n.startsWith(q) ? 0 : n.includes(` ${q}`) ? 1 : 9)));
    const list = q ? EX.filter((x) => at(x) < 9).sort((a, b) => at(a) - at(b)).slice(0, 4) : [];
    $('exTips').innerHTML = list.some((x) => x.n.toLowerCase() === q) ? '' : list.map((x) => `<button type="button">${esc(x.n)}</button>`).join('');
  }
  function exEstimate() {
    const name = $('exName').value.trim(), min = Number($('exMin').value), x = exMatch(), kg = weightOn(wday), ready = x && min > 0 && min <= 1440;
    if (!name) exTyped = false;
    if (!exTyped) $('exCal').value = ready && kg ? Math.round((x.met * kg * min) / 60) : '';
    $('exNeed').classList.toggle('hidden', !(ready && !kg));
    $('exAuto').textContent = name && min > 0 && !x ? 'Type calories' : ready && kg && x.near && !exTyped ? 'Calories (rough)' : 'Calories';
  }
  $('exTips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $('exName').value = b.textContent; exTips(); exEstimate(); $('exMin').focus(); });
  $('exNeed').addEventListener('click', (e) => { if (e.target.closest('button')) openMe(); });
  $('exOpen').addEventListener('click', () => exFold(true));
  $('exName').addEventListener('input', () => {
    exTips(); exEstimate(); clearTimeout(exGone);
    if (!$('exName').value) exGone = setTimeout(() => exFold(false), 700); // emptied and nothing typed since: fold back
  });
  $('exMin').addEventListener('input', exEstimate);
  $('exCal').addEventListener('input', () => { exTyped = $('exCal').value !== ''; if (exTyped) $('exAuto').textContent = 'Calories'; });
  $('exForm').addEventListener('keydown', (e) => { if (e.key === 'Escape') exFold(false); });
  foldOutside('exForm', () => exFold(false));

  $('exForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('exName').value.trim(), min = Number($('exMin').value) || 0, cal = Math.round(Number($('exCal').value));
    if (!name) { $('exName').focus(); return; }
    if ($('exCal').value === '' || !(cal >= 0 && cal <= 10000) || min < 0 || min > 1440) {
      const known = exMatch() && !(min > 0 && min <= 1440);
      toast(known ? 'How many minutes?' : exMatch() ? 'Add your weight, or type the calories' : 'Type the calories for this one'); $(known ? 'exMin' : 'exCal').focus(); return;
    }
    if (wday > todayKey()) { toast('That day is still to come'); return; }
    day(wday).ex.push({ id: uid(), name, min, cal });
    save(); exFold(false); render(); toast(`Added ${name}`);
  });

  // ---------- cardio: the day's distance and steps, typed by hand, kept apart from the plan ----------
  // log[date].cardio = { km, steps, kind, kg: weight at the time } (no kind = walk). It never counts towards the day's ticks or the food calories.
  // Calories = weight x km x factor. Factors come from the 2024 Adult Compendium of Physical Activities (MET / speed): walking
  // 3.8 / 5.0 km/h = 0.76, jogging 8.5 / 8.2 = 1.04, running 10.5 / 10.8 = 0.97. Jog and run are both rounded to 1.
  // Steps per mile come from height and pace (Hoeger et al. 2008, ACSM's Health & Fitness Journal): 20, 12 and 9 min a mile.
  const KINDS = {
    walk: { f: 0.75, mile: (h, sex) => (sex === 'male' ? 1916 : sex === 'female' ? 1949 : 1932) + 63.4 * 20 - 14.1 * h },
    jog: { f: 1, mile: (h) => 1084 + 143.6 * 12 - 13.5 * h },
    run: { f: 1, mile: (h) => 1084 + 143.6 * 9 - 13.5 * h },
  };
  const weightOn = (k) => { // the weight logged by that day, so old days keep their number
    const e = Object.keys(state.log).filter((d) => d <= k && state.log[d].weight).sort().pop();
    return Number(e ? state.log[e].weight : cardioOn(k).kg || (state.profile && state.profile.weight) || latestWeight()) || 0;
  };
  const stepKm = (c, p) => ((KINDS[c.kind] || KINDS.walk).mile(p.height / 2.54, p.sex) / 1.609344); // steps in one km
  function burnOn(k) { // null = nothing typed, { need } = profile detail missing, else { kcal, km }
    const c = cardioOn(k), p = state.profile || {}; if (!c.km && !c.steps) return null;
    const kg = weightOn(k), cm = Number(p.height) || 0, kind = KINDS[c.kind] || KINDS.walk;
    const need = [!kg && 'weight', !c.km && !cm && 'height'].filter(Boolean); if (need.length) return { need };
    const km = c.km || c.steps / stepKm(c, p);
    return { kcal: Math.round(kg * km * kind.f), km, kg };
  }
  const CARDIO = {
    km: { box: 'cdKm', max: 500, read: (s) => Math.round(Number(s.replace(/\s|km/gi, '').replace(',', '.')) * 100) / 100 },
    steps: { box: 'cdSteps', max: 200000, read: (s) => (/^[\d\s,.]*$/.test(s) ? Number(s.replace(/\D/g, '')) : NaN) },
  };
  const cardioOn = (k) => (state.log[k] && state.log[k].cardio) || {};
  const showNum = (n) => (n ? n.toLocaleString('en-IN') : '');
  function cardioBurn() {
    const c = cardioOn(wday), b = burnOn(wday), kind = KINDS[c.kind] ? c.kind : 'walk';
    $('cdKind').querySelectorAll('button').forEach((x) => { const on = x.dataset.kind === kind; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); x.disabled = wday > todayKey(); });
    // the one you didn't type is worked out and shown in grey in its empty box; it is never saved
    const p = state.profile || {}, per = Number(p.height) ? stepKm(c, p) : 0;
    $('cdKm').placeholder = per && c.steps ? `≈ ${showNum(Math.round((c.steps / per) * 10) / 10)}` : '0';
    $('cdSteps').placeholder = per && c.km ? `≈ ${showNum(Math.round((c.km * per) / 10) * 10)}` : '0';
    ['cdKm', 'cdSteps'].forEach((i) => $(i).classList.toggle('est', $(i).placeholder !== '0'));
    $('cdBurn').innerHTML = b && b.need
      ? `<span>To work out calories, I need your ${b.need.join(' and ')}.</span><button type="button" class="link">Add it</button>`
      : `<span>Calories burned</span><b>${b ? `${showNum(b.kcal) || 0} kcal` : '–'}</b>`;
  }
  function renderCardio() {
    const c = cardioOn(wday);
    Object.keys(CARDIO).forEach((f) => { const box = $(CARDIO[f].box); box.value = showNum(c[f]); box.disabled = wday > todayKey(); });
    cardioBurn();
  }
  function setCardio(f, n) {
    const d = day(wday), c = { ...(d.cardio || {}) };
    if (n && n !== 'walk') c[f] = n; else delete c[f];
    delete c.kg; const kg = weightOn(wday);
    if (Object.keys(c).length) d.cardio = kg ? { ...c, kg } : c; else delete d.cardio;
    save(); cardioBurn();
  }
  $('cdKind').addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (b) setCardio('kind', b.dataset.kind); });
  $('cdBurn').addEventListener('click', (e) => { if (e.target.closest('button')) openMe(); });
  Object.keys(CARDIO).forEach((f) => {
    const { box, max, read } = CARDIO[f], el = $(box); let before;
    const ok = (n) => n >= 0 && n <= max;
    el.addEventListener('focus', () => { before = cardioOn(wday)[f]; });
    el.addEventListener('input', () => { const n = read(el.value); if (ok(n)) setCardio(f, n); });
    el.addEventListener('change', () => {
      const n = read(el.value);
      if (!ok(n)) { setCardio(f, before); toast(n > max ? 'That looks too high. Check the number.' : 'Type just the number, like 5.2'); }
      el.value = showNum(cardioOn(wday)[f]);
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.blur(); });
  });

  // ---------- workout: a plan per weekday, ticks per date ----------
  // state.workout = { plans: [{ from: Monday, days }], weeks: { Monday: days }, habit }. The every-week plan that counts is the latest
  // one starting on or before that week, so past weeks keep the plan they had. weeks holds plans for one week only.
  let wday = todayKey();
  const monday = (k) => addDays(k, -((fromKey(k).getDay() + 6) % 7));
  const dow = (k) => (fromKey(k).getDay() + 6) % 7 + 1;
  const W = () => state.workout || (state.workout = { plans: [], weeks: {}, habit: null });
  const everyWeek = (w) => (state.workout ? state.workout.plans.filter((p) => p.from <= w).pop() : null) || null;
  const daysOf = (w) => (state.workout && state.workout.weeks[w]) || (everyWeek(w) || {}).days || null;
  const planOn = (k) => { const d = daysOf(monday(k)); return (d && d[dow(k)]) || { t: '', x: [] }; };
  const ticks = (k) => peek(k).wo || {};
  const doneCount = (k) => planOn(k).x.filter((e) => ticks(k)[e.id]).length;
  const hasPlan = (w) => { const d = daysOf(w); return !!d && Object.values(d).some((x) => x.x.length); };
  const onlyWeek = (w) => !!(state.workout && state.workout.weeks[w]);
  function restDay(h, k) { const s = state.workout; return !!s && s.habit === h.id && ((!!s.rested && !!s.rested[k]) || (hasPlan(monday(k)) && !planOn(k).x.length)); }
  const restsSince = (w) => { const out = []; for (let k = w, t = todayKey(); k < t; k = addDays(k, 1)) if (hasPlan(monday(k)) && !planOn(k).x.length) out.push(k); return out; };
  const copy = (x) => JSON.parse(JSON.stringify(x));
  // the days to change: this week's own plan, or the every-week plan from this week on
  function daysToEdit(w) {
    const s = W();
    if (s.weeks[w]) return [s.weeks[w]];
    let p = s.plans.find((x) => x.from === w);
    if (!p) { p = { from: w, days: copy((everyWeek(w) || { days: {} }).days) }; s.plans.push(p); s.plans.sort((a, b) => (a.from < b.from ? -1 : 1)); }
    return s.plans.filter((x) => x.from >= w).map((x) => x.days);
  }
  const some = (days) => !!days && Object.values(days).some((x) => x.x.length);
  const usual = (w) => some((everyWeek(w) || {}).days); // is there an every-week plan with something in it
  const samePlan = (a, b) => window.PLAN.toText(a) === window.PLAN.toText(b);
  // the every-week plan ends before week w; earlier weeks keep it
  function stopRepeating(w) { const s = W(); s.plans = s.plans.filter((p) => p.from < w); if (s.plans.length) s.plans.push({ from: w, days: {} }); }
  // before 29 Dec 2026, saving a repeating plan as "only this week" left it repeating as well: put that right once
  function fixOldPlans() {
    const s = W(); if (s.fixed) return; s.fixed = 1;
    Object.keys(s.weeks).sort().forEach((w) => { if (usual(w) && samePlan(s.weeks[w], everyWeek(w).days)) stopRepeating(w); });
  }
  // all ticked: the habit's box for that date fills in; no longer all ticked: it empties again, unless you tapped the box yourself
  function syncHabit(k) {
    const id = state.workout && state.workout.habit, h = state.habits.find((x) => x.id === id);
    if (!h) return false;
    const n = planOn(k).x.length, all = n > 0 && doneCount(k) === n, d = day(k);
    if (all && !d.habits[id]) { d.habits[id] = 'w'; return h; }
    if (!all && d.habits[id] === 'w') delete d.habits[id];
    return false;
  }
  // everyone has a Workout habit linked to the plan; one you made yourself (Gym, Workout...) is used instead
  function ensureHabit() {
    const s = W(); if (s.habit === '-') s.habit = null; // "None" could be picked in an earlier version
    if (state.habits.some((x) => x.id === s.habit)) return;
    let h = state.habits.find((x) => /work ?out|gym|exercise|fitness/i.test(x.name));
    if (!h && s.habit) return; // you removed it, so it stays away until you add one again
    if (!h) { h = { id: uid(), name: 'Workout', color: COLORS[state.habits.length % COLORS.length], days: Array(7).fill(true), created: todayKey() }; state.habits.push(h); }
    s.habit = h.id;
  }
  function changePlan(msg, fn) {
    const was = JSON.stringify(state.workout), k = wday, mark = peek(k).habits[(state.workout || {}).habit], hs = copy(state.habits);
    const rests = restsSince(monday(k));
    fn(); if (k <= todayKey()) syncHabit(k);
    rests.filter((x) => planOn(x).x.length || !hasPlan(monday(x))).forEach((x) => { const s = W(); (s.rested || (s.rested = {}))[x] = 1; }); // a rest day that has passed doesn't become a missed one
    save(); render();
    toast(msg, () => {
      state.workout = JSON.parse(was); if (state.habits.length > hs.length) state.habits = hs;
      const id = (state.workout || {}).habit; if (id) { if (mark) day(k).habits[id] = mark; else delete day(k).habits[id]; }
      save(); render();
    }, !msg.startsWith('Removed'));
  }
  const dayName = (d) => window.PLAN.DAYS[d - 1];
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>';

  function renderWorkout() {
    const w = monday(wday), t = todayKey(), P = window.PLAN;
    $('woWeek').innerHTML = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const k = addDays(w, i), x = planOn(k).x.length, n = doneCount(k), all = x && n === x;
      const st = all ? 'all done' : x ? `${n} of ${x} done` : 'rest';
      return `<button type="button" class="wd-btn${all ? ' done' : ''}${x ? '' : ' rest'}${k === t ? ' today' : ''}" data-day="${k}" aria-pressed="${k === wday}" aria-label="${dayName(i + 1)}, ${st}">
        <span>${WEEK[i]}</span><b>${all ? TICK : fromKey(k).getDate()}</b><i>${all || !x ? '' : `${n}/${x}`}</i></button>`;
    }).join('');
    const p = planOn(wday), n = doneCount(wday), future = wday > t, any = hasPlan(w);
    const label = wday === t ? 'Today' : dayName(dow(wday));
    if (!any) {
      $('woDay').innerHTML = `<div class="card form wo-empty"><h2>No workout plan ${monday(t) === w ? 'yet' : 'for this week'}</h2>
        <p class="muted small">Give each day its own exercises, then tick them off as you do them.</p>
        <button type="button" class="btn primary" data-plan="type">Type my plan</button>
        <label class="btn file-btn">Import from PDF or Excel<input type="file" data-plan-file accept=".pdf,.xlsx,.docx,.csv,.tsv,.txt"></label></div>`;
      return;
    }
    const all = p.x.length && n === p.x.length;
    $('woDay').innerHTML = `<div class="card wo">
      <div class="wo-head"><h2>${label}${p.t ? ` <span class="muted">${esc(p.t)}</span>` : ''}</h2>${p.x.length ? `<span class="wo-count${all ? ' done' : ''}">${all ? 'All done' : `${n} of ${p.x.length} done`}</span>` : ''}<button type="button" class="link" data-plan="type">Edit plan</button></div>
      <p class="muted small wo-one">${onlyWeek(w) ? 'Only for this week' : 'Repeats every week'}</p>
      ${p.x.length ? `<ul class="list" id="woList">${p.x.map((e) => { const on = !!ticks(wday)[e.id], info = P.exInfo(e);
        return swipeWrap('li', `<div class="item swipe wo-row${on ? ' on' : ''}" data-id="${e.id}">
          <button type="button" class="wo-tick" data-tick="${e.id}" aria-pressed="${on}" ${future ? 'disabled' : ''}><span class="circle">${TICK}</span><span class="grow"><span class="title">${esc(e.n)}</span>${info ? `<span class="sub">${esc(info)}</span>` : ''}</span></button>
          <button type="button" class="wo-edit" data-ex="${e.id}" aria-label="Change ${esc(e.n)}">›</button></div>`); }).join('')}</ul>` : '<p class="muted">Rest day. Nothing planned.</p>'}
      ${future && p.x.length ? '<p class="hint">You can tick these when the day comes.</p>' : ''}
      <form id="woAdd" class="row"><input id="woNew" maxlength="200" placeholder="Add, e.g. 10 push-ups 1 set" aria-label="Add an exercise to ${dayName(dow(wday))}" autocomplete="off"><button class="btn" type="submit">Add</button></form></div>`;
  }
  $('woWeek').addEventListener('click', (e) => { const b = e.target.closest('[data-day]'); if (b) { wday = b.dataset.day; render(); const n = $('woWeek').querySelector(`[data-day="${wday}"]`); if (n) n.focus({ preventScroll: true }); } });
  $('woDay').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tick) {
      const d = day(wday), id = b.dataset.tick; d.wo = { ...(d.wo || {}) };
      if (d.wo[id]) delete d.wo[id]; else { d.wo[id] = true; if (navigator.vibrate) navigator.vibrate(12); }
      const h = syncHabit(wday); save(); render();
      const n = $('woDay').querySelector(`[data-tick="${id}"]`); if (n) n.focus({ preventScroll: true });
      if (h) toast(`All done. ${h.name} is ticked for ${wday === todayKey() ? 'today' : dayName(dow(wday))}.`);
    } else if (b.dataset.ex) openEx(b.dataset.ex);
    else if (b.dataset.plan) openPlan();
  });
  $('woDay').addEventListener('submit', (e) => {
    e.preventDefault();
    const list = window.PLAN.parseLine($('woNew').value).filter((x) => x.n);
    if (!list.length) { toast('Type an exercise, like "10 push-ups"'); return; }
    const d = dow(wday), w = monday(wday);
    list.forEach((x) => { x.id = uid(); });
    changePlan(`Added ${list.length === 1 ? list[0].n : `${list.length} exercises`} to ${onlyWeek(w) ? 'this' : 'every'} ${dayName(d)}`, () => { ensureHabit(); daysToEdit(w).forEach((x) => { (x[d] = x[d] || { t: '', x: [] }).x.push(...copy(list)); }); });
    $('woNew').focus({ preventScroll: true }); // ready for the next one
  });
  swipeable($('woDay'), (id) => {
    const d = dow(wday), w = monday(wday), x = planOn(wday).x.find((e) => e.id === id); if (!x) return;
    changePlan(`Removed ${x.n} from ${onlyWeek(w) ? 'this' : 'every'} ${dayName(d)}`, () => daysToEdit(w).forEach((s) => { if (s[d]) s[d].x = s[d].x.filter((e) => e.id !== id); }));
  });
  const pickFile = async (e) => {
    const f = e.target.files && e.target.dataset.planFile != null && e.target.files[0]; if (!f) return;
    e.target.value = ''; toast(`Reading ${f.name.slice(0, 30)}…`);
    try { const r = await window.PLAN.readFile(f); $('toast').classList.remove('show'); openPlan(r, f.name); }
    catch (x) { $('toast').classList.remove('show'); openPlan({ text: '', error: x.plain || 'I could not read this file. You can type the plan instead.' }, f.name); }
  };
  ['woDay', 'wpBox'].forEach((id) => $(id).addEventListener('change', pickFile));

  // a plan for every week starts at this week and replaces later ones; keep an exercise's id so today's ticks stay
  function setPlan(w, days, scope, stop) {
    const s = W(), old = daysOf(w) || {};
    days = copy(days);
    Object.entries(days).forEach(([d, x]) => { const pool = [...((old[d] || {}).x || [])];
      x.x.forEach((e) => { if (e.id) return; const i = pool.findIndex((o) => o.n.toLowerCase() === e.n.toLowerCase()); e.id = i >= 0 ? pool.splice(i, 1)[0].id : uid(); }); });
    if (scope === 'week') { s.weeks[w] = days; if (stop) stopRepeating(w); }
    else { delete s.weeks[w]; s.plans = s.plans.filter((p) => p.from < w); s.plans.push({ from: w, days }); }
  }

  // panels: profile, the whole-week plan and one exercise
  const PANELS = [];
  function panel(id, onClose) {
    const el = $(id), box = $(id + 'Box'); let at = 0, busy = false;
    const api = {
      open(focus) { el.classList.add('open'); document.body.classList.add('sheet-open'); outside().forEach((x) => { x.inert = true; }); box.scrollTop = 0; at = Date.now(); (focus || box).focus({ preventScroll: true }); },
      async close(force) {
        if (!el.classList.contains('open') || busy) return;
        if (el.contains(document.activeElement)) document.activeElement.blur(); // lets a field being typed in save
        busy = true; const ok = force === true || !onClose || await onClose(); busy = false;
        if (!ok) return;
        el.classList.remove('open'); el.style.paddingBottom = ''; document.body.classList.remove('sheet-open'); outside().forEach((x) => { x.inert = false; });
      },
      get isOpen() { return el.classList.contains('open'); },
    };
    let down = false;
    el.addEventListener('pointerdown', (e) => { down = e.target === el; });
    el.addEventListener('click', (e) => { if (e.target === el && down && Date.now() - at > 350) api.close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && api.isOpen && $('modal').classList.contains('hidden')) { e.preventDefault(); api.close(); } });
    pullDown(box, api.close); PANELS.push(api);
    return api;
  }
  const me = panel('me');
  // change a habit's name or colour: its ticks stay, and closing the panel keeps the change
  let eh = null; // { id, color }
  const ehPanel = panel('eh', () => {
    const h = eh && state.habits.find((x) => x.id === eh.id), name = $('ehName').value.trim(), color = eh && eh.color; eh = null;
    if (!h || ((!name || name === h.name) && color === tint(h.color))) return true;
    const old = { name: h.name, color: h.color }, put = (v) => { const x = state.habits.find((y) => y.id === h.id); if (x) Object.assign(x, v); save(); render(); };
    put({ name: name || h.name, color });
    toast('Saved', () => put(old), true);
    return true;
  });
  function openEdit(id) {
    const h = state.habits.find((x) => x.id === id); if (!h) return;
    tipDone();
    eh = { id, color: tint(h.color) }; $('ehName').value = h.name; $('ehColors').innerHTML = swatches(eh.color);
    ehPanel.open();
  }
  $('ehColors').addEventListener('click', (e) => { const b = e.target.closest('[data-color]'); if (b && eh) { eh.color = b.dataset.color; $('ehColors').innerHTML = swatches(eh.color); } });
  $('ehForm').addEventListener('submit', (e) => { e.preventDefault(); ehPanel.close(); });
  const openMe = () => { fillProfile(); me.open(); };
  $('meBtn').addEventListener('click', openMe);

  let pw = null; // the plan panel: { w, scope, start: text at opening, days: chosen days when the text names none }
  const wp = panel('wp', async () => {
    if (!pw || pw.ex || $('wpText').value === pw.start) return true;
    return !!(await ask('Close without saving this plan?', 'Close'));
  });
  function openPlan(r, file) {
    const w = monday(wday), P = window.PLAN, text = r && !r.error ? r.text : hasPlan(w) ? P.toText(daysOf(w)) : '';
    const wk = r ? P.weeks(text) : [];
    pw = { w, scope: onlyWeek(w) ? 'week' : 'all', start: r && r.text ? null : text, days: [dow(wday)], weeks: wk, wi: 0, warn: (r && r.warn) || [] };
    const range = `${fromKey(w).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${fromKey(addDays(w, 6)).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
    $('wpBox').innerHTML = `<div class="grab" aria-hidden="true"></div>
      <div class="wp-top"><h2 id="wpTitle">${r && !r.error ? 'Check your plan' : 'Your week'}</h2><label class="link wp-file">Import a file<input type="file" data-plan-file accept=".pdf,.xlsx,.docx,.csv,.tsv,.txt"></label></div>
      ${r && r.error ? `<p class="wp-warn">${esc(r.error)}</p>` : r ? `<p class="muted small">Read from ${esc(file)}. Look it over, fix anything in the box, then save.</p>` : ''}
      ${pw.warn.map((x) => `<p class="wp-warn">${esc(x)}</p>`).join('')}
      ${wk.length ? `<div><p class="muted small">This file has ${wk.length} weeks. Pick one to load:</p><div class="chips" id="wpWeeks">${wk.map((x, i) => `<button type="button" data-wk="${i}" aria-pressed="${i === 0}">${esc(x.name)}</button>`).join('')}</div></div>` : ''}
      <textarea id="wpText" rows="9" spellcheck="false" aria-label="Your plan, one exercise on each line" placeholder="Monday&#10;10 push-ups 1 set&#10;10 pull-ups 1 set&#10;Jump rope 30 min&#10;&#10;Tuesday&#10;Rest&#10;&#10;Wednesday&#10;Squats 3 x 12"></textarea>
      <div id="wpSee"></div>
      <div class="seg" id="wpScope" role="group" aria-label="Which weeks"><button type="button" data-sc="all">Every week</button><button type="button" data-sc="week">Only ${esc(range)}</button></div>
      <div class="row"><button type="button" class="btn" id="wpNo">Cancel</button><button type="button" class="btn primary" id="wpYes">Save plan</button></div>
      ${!r && onlyWeek(w) && usual(w) ? '<button type="button" class="link wp-usual" id="wpUsual">Use my every-week plan this week</button>' : ''}
      ${!r && hasPlan(w) ? '<button type="button" class="link wp-usual" id="wpClear">Remove this plan</button>' : ''}`;
    $('wpText').value = wk.length ? wk[0].text.trim() : text.trim();
    if (pw.start != null) pw.start = $('wpText').value;
    seePlan(); if (!wp.isOpen) wp.open(r || text ? null : $('wpText')); else $('wpBox').scrollTop = 0;
  }
  // what the text means, shown day by day
  function readPlan() {
    const r = window.PLAN.parse($('wpText').value), named = Object.values(r.days).some((d) => d.x.length);
    if (!named && r.loose.length) { pw.days.forEach((d) => { r.days[d] = { t: '', x: copy(r.loose) }; }); return { ...r, loose: [], ask: true }; }
    return r;
  }
  function seePlan() {
    const P = window.PLAN, r = readPlan(), n = Object.values(r.days).reduce((a, d) => a + d.x.length, 0), skip = r.loose.map(P.exText).filter((x) => !/\b(plan|program(me)?|workouts?|schedule|routine|gym)\b/i.test(x)).concat(r.unused); // a title at the top needs no warning
    $('wpSee').innerHTML = `${r.ask ? `<p class="askq">Which days are these for?</p><div class="chips" id="wpDays">${P.DAYS.map((d, i) => `<button type="button" data-d="${i + 1}" aria-pressed="${pw.days.includes(i + 1)}">${d.slice(0, 3)}</button>`).join('')}</div>` : ''}
      ${n ? `<div class="see">${[1, 2, 3, 4, 5, 6, 7].map((d) => { const x = r.days[d], has = x && x.x.length, name = `<b>${P.DAYS[d - 1].slice(0, 3)}</b>`;
        return has ? `<details class="see-day" data-see="${d}"${pw.open && pw.open[d] ? ' open' : ''}><summary>${name}<span class="see-s">${esc(x.t || x.x.map((e) => e.n).join(', '))}</span><i>${x.x.length}</i></summary><div>${x.x.map((e) => { const i = P.exInfo(e); return `<span>${esc(e.n)}${i ? ` <em>${esc(i)}</em>` : ''}</span>`; }).join('')}</div></details>`
          : `<div class="see-day">${name}<em>${x && x.t ? esc(x.t) : 'Rest'}</em></div>`; }).join('')}</div>` : $('wpText').value.trim() ? '<p class="muted small">No exercises found yet. Put one on each line, like "Squats 3 x 12".</p>' : ''}
      ${skip.length ? `<p class="wp-warn">Not used: ${esc(skip.slice(0, 6).join(' · ').slice(0, 260))}${skip.length > 6 ? ` and ${skip.length - 6} more` : ''}. If one is an exercise, move it under its day.</p>` : ''}`;
    $('wpScope').querySelectorAll('button').forEach((b) => { const on = b.dataset.sc === pw.scope; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('wpYes').disabled = !n;
  }
  function openEx(id) {
    const x = planOn(wday).x.find((e) => e.id === id); if (!x) return;
    const w = monday(wday), d = dow(wday), F = [['n', 'Exercise', 'text', x.n], ['s', 'Sets', 'numeric', x.s], ['r', 'Reps', 'text', x.r], ['d', 'Time', 'text', x.d], ['w', 'Weight', 'text', x.w]];
    pw = { ex: id, w, d };
    const f = ([k, l, mode, v]) => `<label class="field"><span>${l}</span><input data-f="${k}" inputmode="${mode}" maxlength="${k === 'n' ? 60 : 12}" value="${esc(v == null ? '' : v)}" autocomplete="off" ${k === 'd' ? 'placeholder="30 min"' : k === 'w' ? 'placeholder="20 kg"' : ''}></label>`;
    $('wpBox').innerHTML = `<div class="grab" aria-hidden="true"></div><h2 id="wpTitle">${esc(x.n)}</h2>
      <form class="form" id="exEdit">${f(F[0])}<div class="row">${f(F[1])}${f(F[2])}</div><div class="row">${f(F[3])}${f(F[4])}</div>
      <p class="muted small">This changes ${onlyWeek(w) ? `${dayName(d)} in this week only` : `every ${dayName(d)}`}.</p>
      <div class="row"><button type="button" class="btn" id="wpNo">Cancel</button><button type="submit" class="btn primary">Save</button></div></form>`;
    wp.open();
  }
  $('wpBox').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = {}; $('wpBox').querySelectorAll('[data-f]').forEach((i) => { v[i.dataset.f] = i.value.trim(); });
    if (!v.n) { toast('Give the exercise a name'); return; }
    const { ex: id, w, d } = pw, sets = parseInt(v.s, 10);
    const unit = (t, u) => (/^\d+([.,]\d+)?$/.test(t) ? `${t} ${u}` : t);
    changePlan('Saved', () => daysToEdit(w).forEach((s) => { const x = ((s[d] || {}).x || []).find((y) => y.id === id); if (!x) return;
      x.n = v.n; [['s', sets > 0 ? sets : null], ['r', v.r], ['d', unit(v.d, 'min')], ['w', unit(v.w, 'kg')]].forEach(([k, val]) => { if (val) x[k] = val; else delete x[k]; }); }));
    wp.close(true);
  });
  $('wpBox').addEventListener('input', (e) => { if (e.target.id === 'wpText') seePlan(); });
  $('wpBox').addEventListener('toggle', (e) => { if (e.target.dataset.see) (pw.open = pw.open || {})[e.target.dataset.see] = e.target.open; }, true);
  $('wpBox').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'wpNo') wp.close(pw.ex ? true : undefined);
    else if (b.id === 'wpClear') {
      const { w } = pw; let a = 'alt';
      if (!onlyWeek(w)) a = await ask('This plan repeats every week. Remove it from where?', 'This week and later', 'Only this week');
      else if (!(await ask('Remove the plan for this week?', 'Remove'))) return;
      if (!a) return;
      changePlan('Plan removed', () => { const s = W(); if (a === 'alt') s.weeks[w] = {}; else { delete s.weeks[w]; stopRepeating(w); } if (!usual(w)) delete s.weeks[w]; });
      wp.close(true);
    }
    else if (b.id === 'wpUsual') { const { w } = pw; changePlan('Back to your usual plan', () => { delete W().weeks[w]; }); wp.close(true); }
    else if (b.dataset.sc) { pw.scope = b.dataset.sc; seePlan(); }
    else if (b.dataset.d) { const d = +b.dataset.d; pw.days = pw.days.includes(d) ? pw.days.filter((x) => x !== d) : [...pw.days, d]; seePlan(); const n = $('wpBox').querySelector(`[data-d="${d}"]`); if (n) n.focus({ preventScroll: true }); }
    else if (b.dataset.wk) { pw.wi = +b.dataset.wk; $('wpText').value = pw.weeks[pw.wi].text.trim(); $('wpWeeks').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); seePlan(); }
    else if (b.id === 'wpYes') {
      const r = readPlan(), days = {}; for (let d = 1; d <= 7; d++) days[d] = r.days[d] || { t: '', x: [] };
      const { w, scope } = pw;
      if (scope === 'all' && Object.keys(W().weeks).some((x) => x > w) && !(await ask('Some later weeks have their own plan. They keep it. Save this for all other weeks?', 'Save'))) return;
      // "only this week" must not go on repeating: the same plan stops, and for a different one you choose what the other weeks get
      let stop = false;
      if (scope === 'week' && usual(w) && !onlyWeek(w)) {
        stop = samePlan(days, everyWeek(w).days);
        if (!stop) { const a = await ask('This plan is for this week only. What should the weeks after it have?', 'Nothing', 'My every-week plan'); if (!a) return; stop = a !== 'alt'; }
      }
      changePlan(scope === 'all' ? 'Plan saved for every week' : 'Plan saved for this week only', () => { ensureHabit(); setPlan(w, days, scope, stop); });
      wp.close(true);
    }
  });

  // ---------- profile (round button at the top) and goal ----------
  function fillProfile() {
    const p = state.profile || {};
    $('pName').value = p.name || ''; $('pDob').value = p.dob || ''; $('pDob').max = todayKey();
    $('pSex').value = p.sex || ''; $('pHeight').value = p.height || ''; $('pWeight').value = p.weight || '';
    renderMe();
  }
  function renderMe() {
    const p = state.profile || {}, name = (p.name || '').trim();
    const pic = name ? esc(name.split(/\s+/).map((w) => [...w][0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase())
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c1-3.6 3.700-5 7-5s6 1.400 7 5"/></svg>';
    $('meBtn').innerHTML = pic; $('mePic').innerHTML = pic;
    $('meTitle').textContent = name || 'Your profile';
    const a = ageOf(p); $('pAgeNote').textContent = p.dob && a >= 0 ? `(${a} years)` : p.age ? `(age ${p.age} saved)` : '';
    const m = missing(p), c = calc(p);
    $('meNote').textContent = c ? `Your day: ${c.goal.toLocaleString()} kcal and about ${c.protein} g protein. Change the goal in Goals.`
      : p.dob && a < 13 ? 'The calorie goal works from age 13.' : `To work out your calorie goal, add: ${m.join(', ')}.`;
  }
  // theme: the choice itself is kept and applied by the small script at the top of index.html
  function renderLook() {
    document.querySelectorAll('[data-look-pick]').forEach((b) => { const on = b.dataset.lookPick === theme.pick; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('lookNote').textContent = theme.pick === 'system' ? 'Follows your phone or computer.' : 'Always ' + theme.pick + ' on this device.';
  }
  $('lookSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-look-pick]'); if (b) theme.set(b.dataset.lookPick); });
  window.addEventListener('themechange', () => { renderLook(); if (wt.isOpen) drawWeight(); }); // the chart is a picture, so draw it again
  renderLook();
  // every field saves by itself
  $('profileForm').addEventListener('change', (e) => {
    const t = e.target, p = { ...(state.profile || {}) }, num = (el) => { const v = Number(el.value); return el.value && v >= +el.min && v <= +el.max ? v : null; };
    if (t.id === 'pName') p.name = t.value.trim();
    else if (t.id === 'pDob') { if (t.value && (t.value > todayKey() || t.value < t.min)) { toast('Check the date of birth'); return; } p.dob = t.value || null; }
    else if (t.id === 'pSex') p.sex = t.value;
    else {
      const k = t.id === 'pHeight' ? 'height' : 'weight', v = num(t);
      if (t.value && v == null) { toast(`${k === 'height' ? 'Height' : 'Weight'} should be ${t.min} to ${t.max} ${k === 'height' ? 'cm' : 'kg'}`); t.value = p[k] || ''; return; }
      p[k] = v;
      if (k === 'weight' && v) day(todayKey()).weight = v; // also a point on the weight chart
    }
    state.profile = goalMoved(state.profile || {}, p); save(); renderMe(); render();
  });
  $('profileForm').addEventListener('submit', (e) => { e.preventDefault(); me.close(); });

  // ---------- goals: a target weight and a pace give the daily calories; everything saves by itself ----------
  const setGoal = (x) => { state.profile = goalMoved(state.profile || {}, { ...(state.profile || {}), ...x }); save(); renderMe(); renderGoals(); };

  // ---------- weight check: does the real weight follow the goal? It only suggests, and works with a weight a week ----------
  const CHECK = { back: 35, min: 3, span: 14, fresh: 10, quiet: 14 }; // days to look back, weights needed, days between first and last, newest at most this old, days silent after "Not now"
  const daysApart = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 864e5);
  // a changed goal starts the check afresh, or it would judge the new goal by old weights
  function goalMoved(a, b) {
    const way = (p) => (p.weight ? aim(p).way : ''), key = (p) => [p.target, p.speed, p.level, p.keepLevel, p.override, way(p)].map((v) => v || '').join();
    if (a.weight && key(a) !== key(b)) { b.since = todayKey(); delete b.quiet; if (b.nudge === a.nudge) delete b.nudge; }
    return b;
  }
  function weightCheck(p, r) {
    const t = todayKey(), first = [addDays(t, -CHECK.back), p.since || ''].sort().pop();
    const data = weights().filter((d) => d.k >= first && d.k <= t).map((d) => ({ x: daysApart(first, d.k), v: d.v, k: d.k }));
    if (data.length < CHECK.min) return null;
    const span = data[data.length - 1].x - data[0].x;
    if (span < CHECK.span || daysApart(data[data.length - 1].k, t) > CHECK.fresh) return null;
    // a straight line through all of them, so one odd day doesn't decide
    const mx = sum(data, 'x') / data.length, mv = sum(data, 'v') / data.length;
    const slope = data.reduce((s, d) => s + (d.x - mx) * (d.v - mv), 0) / data.reduce((s, d) => s + (d.x - mx) ** 2, 0);
    const moved = slope * span, week = slope * 7, { way, speed, x } = r.way, big = Math.max(1, p.weight * 0.015);
    let step = 0, why = '';
    const gone = Math.abs(moved) < 0.3 ? 'has stayed about the same' : `has gone ${moved > 0 ? 'up' : 'down'} about ${showNum(Math.round(Math.abs(moved) * 10) / 10)} kg`;
    if (way === 'keep') { if (Math.abs(moved) >= big) { step = moved > 0 ? -1 : 1; why = 'but you want to keep it steady'; } }
    else {
      const s = way === 'gain' ? 1 : -1, on = moved * s, fast = p.weight * (speed === 'extreme' ? 0.015 : 0.01);
      if (on <= 0 || (span >= 21 && on < 0.3)) { step = s; why = `but you want to ${way}`; }
      else if (week * s > fast && on >= 2) { step = -s; why = 'which is faster than planned'; }
    }
    if (!step) return null;
    const text = `Your weight ${gone} in ${Math.round(span / 7)} weeks, ${why}.`;
    const lean = p.weight / (p.height / 100) ** 2 < 18.5 || ageOf(p) < 18; // no cuts for someone underweight or under 18
    if (step < 0 && lean) return null;
    const one = p.weight * FX.poundsPerKg, lim = way === 'keep' ? [11, 17] : way === 'gain' ? [14, 21] : [speed === 'extreme' ? 7 : 10, 14];
    const next = p.override ? Math.round((r.goal + step * one) / 10) * 10 : Math.round(one * (x + step)), kcal = Math.max(r.floor, next);
    if ((!p.override && (x + step < lim[0] || x + step > lim[1])) || kcal === r.goal || (step < 0 && kcal > r.goal)) return { text: `${text} I won't suggest going ${step < 0 ? 'lower' : 'higher'} than this. Check that all your food is logged, or ask a doctor.` };
    return { text: `${text} Try ${showNum(kcal)} kcal a day instead of ${showNum(r.goal)}.`, kcal, set: p.override ? { override: kcal } : { nudge: { way, n: r.way.nudge + step } } };
  }
  let ownOpen = false;
  const WHY = { // what the chosen speed means, shown under the buttons
    lose: { moderate: 'Slow and steady, easiest to keep up. A higher level means less food and faster loss.', extreme: 'Fast but hard on the body, so ask a doctor first. A higher level cuts even more food.' },
    gain: { moderate: 'Slow and steady. A higher level means more food and faster gain.', extreme: 'Faster than Moderate. A higher level means even more food and faster gain.' },
  };
  const logBtn = (done) => { const b = $('weightForm').querySelector('button'); b.textContent = done ? '✓' : 'Log'; b.setAttribute('aria-label', done ? 'Logged' : 'Log this weight'); };
  function renderGoals() {
    const p = state.profile || {}, r = calc(p), w = p.weight;
    const fill = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v || ''; };
    fill('pTarget', p.target); fill('pOverride', p.override); fillWeight();
    $('gNow').textContent = w ? `, now ${w} kg` : '';
    $('gOwnBox').classList.toggle('hidden', !ownOpen); $('gOwn').textContent = p.override ? 'Change my calories' : 'Set calories myself'; $('gOwn').setAttribute('aria-expanded', ownOpen);
    if (!r) {
      const a = ageOf(p), m = missing(p);
      $('goalResult').innerHTML = p.dob && a < 13 ? '<p class="muted small">The calorie goal works from age 13.</p>'
        : `<p class="muted small">To work out your calories I still need your ${m.join(', ').replace(/, ([^,]*)$/, ' and $1')}.</p><button type="button" class="btn" id="goalMe">Open profile</button>`;
      return;
    }
    const { hold, speed, level, young } = r.way;
    const seg = (key, list, now) => `<div class="seg" role="group" aria-label="${key === 'speed' ? 'How strong' : 'Level'}">${list.map(([v, t, off]) => `<button type="button" data-${key}="${v}" class="${v === now ? 'on' : ''}" aria-pressed="${v === now}" ${off ? 'disabled' : ''}>${t}</button>`).join('')}</div>`;
    const pick = p.override ? '' : hold
      ? `<p class="g-way">Keep my weight. How active is your day?</p><div class="g-act" role="group" aria-label="How active is your day?">${[['Mostly sitting', 'Desk work or study, little exercise'], ['Somewhat active', 'On your feet, or exercise 3 days a week'], ['Very active', 'Physical work, or hard exercise most days']].map(([t, s], i) => `<button type="button" data-level="${i + 1}" class="${level === i + 1 ? 'on' : ''}" aria-pressed="${level === i + 1}"><b>${t}</b><span>${s}</span></button>`).join('')}</div>`
      : `<p class="g-way">${r.way.dir > 0 ? 'Gain weight' : 'Lose weight'}</p>
      ${seg('speed', [['moderate', 'Moderate'], ['extreme', 'Extreme', young]], speed)}${seg('level', [[1, 'Level 1'], [2, 'Level 2'], [3, 'Level 3']], level)}<p class="muted small">${WHY[r.way.way][speed]}</p>`;
    const tip = p.quiet && daysApart(p.quiet, todayKey()) < CHECK.quiet ? null : weightCheck(p, r);
    const notes = [], { dir, reached, thin } = r.way, bmi = (kg) => kg / (p.height / 100) ** 2, adult = ageOf(p) >= 18;
    const line = reached ? "You're at your target. These calories keep you there." : !p.target && !p.override ? 'Type a target weight to gain or lose.' : '';
    const floor = r.floor;
    if (thin) notes.push('Your weight is already below the healthy range for your height, so these calories keep it steady instead.');
    if (r.floored) notes.push(`This level works out to ${showNum(r.raw)} kcal, which is too low to be safe, so it stops at ${showNum(floor)}.`);
    if (p.override && p.override < floor) notes.push(`Your own number is under ${showNum(floor)} kcal, which is too low for most people.`);
    if (!adult && dir < 0) notes.push("You're under 18, so please talk to a doctor or a parent before losing weight.");
    if (adult && p.target && !reached && !thin) {
      const lo = Math.ceil(18.5 * (p.height / 100) ** 2), hi = Math.floor(24.9 * (p.height / 100) ** 2);
      if (bmi(p.target) < 18.5 || (bmi(p.target) >= 25 && dir > 0)) notes.push(`A healthy weight for your height is about ${lo} to ${hi} kg.`);
    }
    $('goalResult').innerHTML = `${pick}<div class="g-tiles"><div><b>${r.goal.toLocaleString('en-IN')}</b><span>kcal a day${p.override ? ', set by you' : r.way.nudge ? ', adjusted to your weight' : ''}</span></div><div><b>${r.protein} g</b><span>protein a day</span></div></div>
      ${tip ? `<div class="g-tip"><p>${tip.text}</p><div class="row"><button type="button" class="btn" data-tip="no">${tip.set ? 'Not now' : 'OK'}</button>${tip.set ? `<button type="button" class="btn primary" data-tip="yes">Use ${showNum(tip.kcal)}</button>` : ''}</div></div>` : ''}${line ? `<p class="muted small">${line}</p>` : ''}${notes.map((n) => `<p class="muted small">${n}</p>`).join('')}`;
  }
  const inRange = (el) => { const v = Number(el.value); return el.value !== '' && v >= +el.min && v <= +el.max ? Math.round(v * 10) / 10 : null; };
  $('pTarget').addEventListener('input', () => {
    const p = state.profile || {}, v = inRange($('pTarget')); if (v == null && $('pTarget').value) return; // still typing
    setGoal(v == null ? { target: null } : { target: v, goal: p.weight ? Math.sign(v - p.weight) : 0 });
  });
  $('pTarget').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('pTarget').blur(); });
  $('pTarget').addEventListener('change', () => { if ($('pTarget').value && inRange($('pTarget')) == null) toast('Target weight should be 30 to 300 kg'); $('pTarget').value = (state.profile || {}).target || ''; });
  const own = (open) => { ownOpen = open; renderGoals(); if (open) $('pOverride').focus(); };
  $('gOwn').addEventListener('click', () => own(!ownOpen));
  $('pOverride').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { $('pOverride').blur(); own(false); } });
  $('pOverride').addEventListener('change', () => {
    const v = inRange($('pOverride')); if ($('pOverride').value && v == null) { toast('Calories should be 800 to 8,000'); $('pOverride').value = (state.profile || {}).override || ''; return; }
    setGoal({ override: v ? Math.round(v) : null });
  });
  foldOutside('gOwnBox', () => { if (ownOpen) own(false); });
  $('goalResult').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'goalMe') { openMe(); return; }
    if (b.dataset.tip) {
      const was = { ...state.profile }, tip = weightCheck(was, calc(was)), back = () => { state.profile = was; save(); renderMe(); renderGoals(); };
      if (b.dataset.tip === 'yes' && tip && tip.set) { setGoal({ ...tip.set, since: todayKey() }); toast(`Now ${showNum(tip.kcal)} kcal a day`, back); }
      else { setGoal({ quiet: todayKey() }); }
      return;
    }
    const { speed, level } = b.dataset;
    if (speed) setGoal({ speed, level: 1 }); else if (level) setGoal(aim(state.profile).hold ? { keepLevel: +level } : { level: +level });
    const n = $('goalResult').querySelector(speed ? `[data-speed="${speed}"]` : `[data-level="${level}"]`); if (n) n.focus({ preventScroll: true });
  });
  // the weight row is for today, or for an earlier day picked from the list
  let wKey = null; // null = today
  const dayText = (k) => (k === todayKey() ? 'Today' : k === addDays(todayKey(), -1) ? 'Yesterday' : fromKey(k).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }));
  function fillWeight() {
    const t = todayKey(), k = wKey || t, v = peek(k).weight;
    $('wDay').innerHTML = Array.from({ length: 31 }, (_, i) => addDays(t, -i)).map((d) => `<option value="${d}">${dayText(d)}${peek(d).weight ? ` · ${peek(d).weight} kg` : ''}</option>`).join('');
    $('wDay').value = k; $('wDayText').textContent = dayText(k);
    if (document.activeElement !== $('wValue')) $('wValue').value = v || '';
    $('wValue').placeholder = (state.profile || {}).weight || '0'; logBtn(!!v);
  }
  $('wDay').addEventListener('change', () => { wKey = $('wDay').value === todayKey() ? null : $('wDay').value; $('wValue').blur(); fillWeight(); $('wValue').focus(); });
  $('weightForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = inRange($('wValue')), k = wKey || todayKey(); if (v == null) { toast('Type the weight in kg, 30 to 300'); $('wValue').focus(); return; }
    day(k).weight = v; $('wValue').blur(); wKey = null;
    setGoal({ weight: latestWeight() }); fillProfile(); // the newest day's weight is the one that counts
    toast(`${v} kg logged for ${k >= addDays(todayKey(), -1) ? dayText(k).toLowerCase() : dayText(k)}`);
  });
  $('wValue').addEventListener('input', () => logBtn(Number($('wValue').value) === peek(wKey || todayKey()).weight));

  // ---------- monthly overview: days done in a row join into one ribbon of colour ----------
  // Colours are --m1a to --m12c in style.css. A day is 'on', 'rest' (planned rest, keeps a ribbon going), 'off' (missed),
  // 'open' (today, not done yet) or '' (still to come, or before you started).
  const ov = panel('ov'), ALL = '@all', FOOD = '@food', NEAR = 0.05; // the calorie goal counts as hit within 5%
  const nearOn = (k) => (k < '2027-01-02' ? 0.1 : NEAR); // it was 10% until then: days already in someone's streak stay there
  let ovAt = month, ovWho = ALL, ovYr = 0, ovList = [], ovFirst = '', ovSeen = {}, ovFood = null, goalOn = () => 0; // goalOn(k): the calorie goal that counted on a day
  function ovLoad() {
    const t = todayKey(), keys = Object.keys(state.log).filter((k) => k <= t).sort();
    ovList = state.habits.map((h) => {
      const tick = keys.find((k) => isDone(h, k)), from = [h.created, tick].filter(Boolean).sort()[0] || t;
      return { id: h.id, name: h.name, from, at: (k) => (isDone(h, k) ? 'on' : restDay(h, k) ? 'rest' : 'off') };
    });
    const ate = keys.filter((k) => (state.log[k].food || []).length), set = ate.filter((k) => state.log[k].goal), now = goalCals();
    goalOn = (k) => (k === t && now) || (state.log[k] || {}).goal || (state.log[set.filter((x) => x < k).pop() || set.find((x) => x > k)] || {}).goal || now;
    ovFood = { id: FOOD, name: 'Food', from: ate[0] || t, at: (k) => { const e = sum(peek(k).food || [], 'cal'), g = goalOn(k); return e > 0 && Math.abs(e - g) <= g * nearOn(k) ? 'on' : 'off'; } };
    // food is no habit: it only matters here for someone who picked it for their streak
    const foodToo = ate.length && (now || set.length) && picks().some((p) => p.ids.includes(FOOD));
    ovFirst = [...ovList, ...(foodToo ? [ovFood] : [])].map((h) => h.from).sort()[0] || t; ovSeen = {};
  }
  function ovDay(k) {
    const t = todayKey();
    if (k > t || k < ovFirst) return '';
    if (ovSeen[k] != null) return ovSeen[k];
    return (ovSeen[k] = ovWho === ALL && picksNow().length ? streakDay(k) : dayState(k, ovList.filter((h) => ovWho === ALL || h.id === ovWho)));
  }
  function dayState(k, list) {
    const t = todayKey(), due = list.filter((h) => h.from <= k).map((h) => h.at(k));
    return !due.length ? '' : due.includes('off') ? (k === t ? 'open' : 'off') : due.includes('on') ? 'on' : 'rest';
  }
  // a month's days; a rest day is part of a ribbon only between days that are done
  function ovMonth(m) {
    const [y, mo] = m.split('-').map(Number), n = new Date(y, mo, 0).getDate(), s = Array.from({ length: n }, (_, i) => ovDay(`${m}-${pad(i + 1)}`));
    const side = (i, by) => { let k = addDays(`${m}-${pad(i + 1)}`, by); while (ovDay(k) === 'rest') k = addDays(k, by); return ovDay(k); };
    const full = s.includes('on') && s.every((x) => x === 'on' || x === 'rest');
    return { mo, n, s, full, lead: (new Date(y, mo - 1, 1).getDay() + 6) % 7, link: s.map((x, i) => x === 'on' || (x === 'rest' && (full || (side(i, -1) === 'on' && ['on', 'open', ''].includes(side(i, 1)))))) };
  }
  function ovDraw(m, big) {
    const { mo, n, s, full, lead, link } = ovMonth(m), P = 48, R = 20.5, X = 32, Y = 40, id = `ov${big ? 'B' : m}`, t = todayKey();
    const pos = (i) => [X + ((lead + i) % 7) * P, Y + Math.floor((lead + i) / 7) * P, (lead + i) % 7], h = Y + (Math.ceil((lead + n) / 7) - 1) * P + 26;
    const f = `fill="url(#${id}g)"`, wide = (i) => s[i] === 'on' || full, late = link.filter(Boolean).length * 22;
    const cls = (c, ms) => (big ? ` class="${c}" style="animation-delay:${ms}ms"` : '');
    let shape = '', top = '', c = 0, ink = '';
    for (let i = 0; i < n; i++) {
      const [x, y, col] = pos(i), k = `${m}-${pad(i + 1)}`; ink = '';
      if (link[i]) {
        const ms = c++ * 22, joined = col && i && link[i - 1];
        if (joined && wide(i) && wide(i - 1)) shape += `<rect${cls('fade', ms)} x="${x - P}" y="${y - R}" width="${P}" height="${2 * R}" ${f}/>`;
        else if (joined) shape += `<rect${cls('fade', ms)} x="${x - P}" y="${y - 12}" width="${P}" height="24" ${f}/>`;
        ink = ` style="animation-delay:${ms}ms"`; // the date turns white as the colour reaches it
        shape += `<circle${cls('pop', ms)} cx="${x}" cy="${y}" r="${wide(i) ? R : 12}" ${f}/>`;
        if (full && i >= 7) shape += `<rect${cls('fade', late + 150)} x="${col && i > 7 ? x - P : x - R}" y="${y - P}" width="${col && i > 7 ? P + R : 2 * R}" height="${P}" ${f}/>`;
      } else top += `<circle class="hole${k > t ? ' later-h' : ''}" cx="${x}" cy="${y}" r="${big ? R : 8}"/>`;
      if (big) top += `<text class="${link[i] ? 'on' : k > t ? 'later' : ''}"${ink} x="${x}" y="${y + 5}">${i + 1}</text>${k === t ? `<circle class="today" cx="${x}" cy="${y}" r="${R + 2.4}"/>` : ''}`;
    }
    const stops = ['a', 'b', 'c'].map((l, i) => `<stop offset="${i / 2}" style="stop-color:var(--m${mo}${l})"/>`).join('');
    const shine = big && full ? `<clipPath id="${id}c">${shape.replace(/ (class|style)="[^"]*"/g, '')}</clipPath><linearGradient id="${id}w"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` : '';
    return `<svg viewBox="${big ? `0 0 352 ${h}` : '8 16 336 268'}"${big ? ` role="img" aria-label="${esc(ovSay(m))}"` : ' class="mini" aria-hidden="true"'}><defs><linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="10" y1="20" x2="330" y2="${h}">${stops}</linearGradient>${big ? `<filter id="${id}b" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="${full ? 15 : 9}"/></filter>` : ''}${shine}</defs>${
      big ? WEEK.map((w, i) => `<text class="wd" x="${X + i * P}" y="10">${w}</text>`).join('') + `<g class="glow${full ? ' full' : ''}" filter="url(#${id}b)">${shape}</g>` : ''}<g>${shape}</g>${
      shine ? `<g clip-path="url(#${id}c)"><g transform="skewX(-18)"><rect class="shine" style="animation-delay:${late + 450}ms" x="0" y="-20" width="150" height="${h + 50}" fill="url(#${id}w)"/></g></g>` : ''}${top}</svg>`;
  }
  const ovCount = (m) => ovMonth(m).s.filter((x) => x === 'on').length, dayN = (n) => `${n} day${n === 1 ? '' : 's'}`;
  function ovText(m) {
    const { s, full } = ovMonth(m), t = todayKey();
    if (full) return 'Perfect month';
    if (m === monthOf(t)) { // the run going on now, also when it began in an earlier month
      let n = 0, k = t; if (ovDay(k) === 'open') k = addDays(k, -1);
      for (; ['on', 'rest'].includes(ovDay(k)); k = addDays(k, -1)) if (ovDay(k) === 'on') n++;
      if (n > 1) return `${n} days in a row`;
    }
    let run = 0, top = 0; s.forEach((x) => { if (x === 'on') top = Math.max(top, ++run); else if (x !== 'rest') run = 0; });
    return top ? `Best run ${dayN(top)}` : '';
  }
  const ovName = (m, o) => fromKey(m + '-01').toLocaleDateString(undefined, o);
  const ovSay = (m) => `${ovName(m, { month: 'long', year: 'numeric' })}: ${dayN(ovCount(m))} done. ${ovText(m)}`;
  const monthTitle = (m) => `${ovName(m, { month: 'long' })}${m.slice(0, 4) === todayKey().slice(0, 4) ? '' : ` <small>${m.slice(0, 4)}</small>`}`;
  const backTo = (first) => [monthOf(first), addMonths(monthOf(todayKey()), -12)].sort()[0]; // how far back the overviews go: a year, or to the first day logged
  function ovBig() {
    const now = monthOf(todayKey());
    $('ovTitle').innerHTML = monthTitle(ovAt); $('ovBack').disabled = ovAt <= backTo(ovFirst); $('ovFwd').disabled = ovAt >= now;
    $('ovLine').textContent = ovText(ovAt); $('ovLine').classList.toggle('full', ovMonth(ovAt).full);
    $('ovMonth').innerHTML = ovDraw(ovAt, true);
    $('ovYear').querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', b.dataset.m === ovAt));
  }
  function ovSmall() {
    const now = monthOf(todayKey());
    $('ovY').textContent = ovYr;
    $('ovPrev').disabled = ovYr <= +ovFirst.slice(0, 4); $('ovNext').disabled = ovYr >= +now.slice(0, 4);
    ['ovPrev', 'ovNext'].forEach((i) => $(i).classList.toggle('hidden', $('ovPrev').disabled && $('ovNext').disabled)); // only one year so far
    $('ovYear').innerHTML = Array.from({ length: 12 }, (_, i) => `${ovYr}-${pad(i + 1)}`).map((m) => `<button type="button" data-m="${m}"${m > now ? ' disabled' : ''} aria-label="${esc(ovSay(m))}">${ovDraw(m)}${ovName(m, { month: 'short' })}</button>`).join('');
  }
  function ovPicked() {
    ovSeen = {};
    $('ovPick').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.h === ovWho));
    $('ovNote').textContent = ovWho === ALL && picksNow().length ? 'A day fills when everything in your streak is done.' : ovWho === ALL && ovList.length > 1 ? 'A day fills when everything due is done.' : '';
    ovSmall(); ovBig();
  }
  $('ovBtn').addEventListener('click', () => {
    ovLoad(); ovAt = monthOf(todayKey()); ovYr = +ovAt.slice(0, 4);
    if (!ovList.some((h) => h.id === ovWho)) ovWho = ALL;
    $('ovPick').classList.toggle('hidden', ovList.length + (picksNow().includes(FOOD) ? 1 : 0) < 2);
    $('ovPick').innerHTML = [{ id: ALL, name: picksNow().length ? 'My streak' : 'All' }, ...ovList].map((h) => `<button type="button" data-h="${esc(h.id)}">${esc(h.name)}</button>`).join('');
    ovPicked(); ov.open();
  });
  $('ovDone').addEventListener('click', () => ov.close());
  $('ovPick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.dataset.h !== ovWho) { ovWho = b.dataset.h; ovPicked(); } });
  $('ovYear').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { ovAt = b.dataset.m; ovBig(); $('ovBox').scrollTo({ top: 0, behavior: 'smooth' }); } });
  [['ovPrev', -1], ['ovNext', 1]].forEach(([i, by]) => $(i).addEventListener('click', () => {
    ovYr += by; const now = monthOf(todayKey()); ovAt = `${ovYr}-12` > now ? now : `${ovYr}-12`; ovSmall(); ovBig();
  }));

  [['ovBack', -1], ['ovFwd', 1]].forEach(([i, by]) => $(i).addEventListener('click', () => {
    ovAt = addMonths(ovAt, by); const y = +ovAt.slice(0, 4); if (y !== ovYr) { ovYr = y; ovSmall(); }
    ovBig(); if ($(i).disabled) $('ovBox').focus({ preventScroll: true });
  }));

  // ---------- calorie record: a month where each day fills like a glass towards its goal ----------
  const fo = panel('fo'), kc = (n) => Math.round(n).toLocaleString();
  let foAt = '', foDay = null; // the month on show and the day opened below it
  const foSum = (k) => sum(peek(k).food || [], 'cal');
  // on, lo or hi against that day's goal (within 5% is on), today too as you log; '' without a goal
  function foState(k, v) { const g = goalOn(k); return !g ? '' : Math.abs(v - g) <= g * NEAR ? 'on' : v > g ? 'hi' : 'lo'; }
  const foDays = (m) => Array.from({ length: new Date(+m.slice(0, 4), +m.slice(5), 0).getDate() }, (_, i) => `${m}-${pad(i + 1)}`);
  const foLast = (m) => foDays(m).filter((k) => k <= todayKey() && foSum(k) > 0).pop() || null;
  function foDraw() {
    ovLoad();
    const t = todayKey(), days = foDays(foAt), past = days.filter((k) => k < t && foSum(k) > 0), goal = days.some((k) => foSum(k) > 0 && goalOn(k)), top = Math.max(1, ...days.map(foSum));
    const first = Object.keys(state.log).filter((k) => (state.log[k].food || []).length).sort()[0] || t;
    $('foTitle').innerHTML = monthTitle(foAt);
    $('foPrev').disabled = foAt <= backTo(first); $('foNext').disabled = foAt >= monthOf(t);
    $('foAvg').innerHTML = past.length ? `<b>${kc(past.reduce((a, k) => a + foSum(k), 0) / past.length)}</b> kcal a day on average, from ${past.length === 1 ? '1 full day' : `${past.length} full days`}` : days.some((k) => foSum(k) > 0) ? 'Your average shows from tomorrow, once a full day is done.' : 'No food logged this month.';
    $('foGrid').innerHTML = WEEK.map((d) => `<span>${d}</span>`).join('') + '<i></i>'.repeat((fromKey(days[0]).getDay() + 6) % 7) + days.map((k) => {
      const v = foSum(k), g = goalOn(k), st = v ? foState(k, v) : '', say = { on: 'on goal', lo: 'under goal', hi: 'over goal' }[st];
      return `<button type="button" data-k="${k}" class="${st}${k === t ? ' today' : ''}" aria-pressed="${k === foDay}"${k > t ? ' disabled' : ''} aria-label="${fromKey(k).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}${k > t ? '' : v ? `, ${kc(v)} kcal${say ? ', ' + say : ''}` : ', nothing logged'}"><u style="height:${v ? Math.max(6, Math.min(100, (v / (g || top)) * 100)) : 0}%"></u><b>${+k.slice(8)}</b><small>${v ? kc(v) : k > t ? '' : '–'}</small></button>`;
    }).join('');
    $('foKey').classList.toggle('hidden', !goal); $('foNoGoal').classList.toggle('hidden', goal || !!goalCals());
    foInfo();
  }
  function foInfo() {
    const box = $('foInfo'), k = foDay, t = todayKey(); box.classList.toggle('hidden', !k); if (!k) return;
    const food = peek(k).food || [], v = foSum(k), g = goalOn(k), st = foState(k, v), p = Math.round(sum(food, 'prot')), off = Math.abs(v - g);
    const line = !v ? 'This day is left out of the average.' : !g ? '' : k === t && v < g ? `${kc(g - v)} left of ${kc(g)}` : st === 'on' ? `On goal (${kc(g)})` : `${kc(off)} ${v > g ? 'over' : 'under'} your goal of ${kc(g)}`;
    box.innerHTML = `<p>${k === t ? 'Today so far' : fromKey(k).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p><strong>${v ? `${kc(v)} kcal` : 'Nothing logged'}</strong><p>${[line, p ? `${p} g protein` : ''].filter(Boolean).join(' · ')}</p>`
      + ['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((m) => { const l = food.filter((f) => f.meal === m); return l.length ? `<div class="fo-meal"><span><b>${m}</b><small>${esc(l.map((f) => shortName(f.name.split(' · ')[0])).join(', '))}</small></span><b>${kc(sum(l, 'cal'))}</b></div>` : ''; }).join('')
      + `<button type="button" class="btn" id="foGo">${food.length ? 'Open this day to change it' : 'Add food for this day'}</button>`;
  }
  $('foBtn').addEventListener('click', () => { foAt = monthOf(current); foDay = current; foDraw(); fo.open(); });
  [['foPrev', -1], ['foNext', 1]].forEach(([i, by]) => $(i).addEventListener('click', () => { foAt = addMonths(foAt, by); foDay = foLast(foAt); foDraw(); if ($(i).disabled) $('foBox').focus({ preventScroll: true }); }));
  $('foGrid').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    foDay = b.dataset.k; $('foGrid').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    foInfo(); $('foInfo').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  $('foInfo').addEventListener('click', async (e) => { if (!e.target.closest('#foGo')) return; const k = foDay; await fo.close(); goDay(k); window.scrollTo(0, 0); });
  $('foDone').addEventListener('click', () => fo.close());
  $('foSet').addEventListener('click', async () => { await fo.close(); show('goals'); });

  // ---------- daily streak: picked activities, all done = the day counts ----------
  // state.streak = { picks: [{ from: date, ids }], shown: the day the celebration was last seen }. A new choice counts from that day on, so older days keep the
  // choice they had; the first choice also counts for the days before it. Days are worked out from the ticks, never stored.
  const real = (ids) => ids.filter((id) => id === FOOD || state.habits.some((h) => h.id === id));
  const picks = () => (state.streak && state.streak.picks) || [];
  const picksOn = (k) => { const p = picks(); return p.length ? real((p.filter((x) => x.from <= k).pop() || p[0]).ids) : []; };
  const picksNow = () => picksOn(todayKey());
  function streakDay(k) { // needs ovLoad() first
    const ids = picksOn(k), foodFrom = (picks().find((x) => x.ids.includes(FOOD)) || {}).from;
    return dayState(k, [...ovList, { ...ovFood, from: [ovFood.from, foodFrom].filter(Boolean).sort()[0] }].filter((h) => ids.includes(h.id)));
  }
  function streakNow() {
    let k = todayKey(), n = 0; if (streakDay(k) === 'open') k = addDays(k, -1);
    for (let s; k >= ovFirst && ['on', 'rest'].includes(s = streakDay(k)); k = addDays(k, -1)) if (s === 'on') n++;
    return n;
  }
  function streakBest() {
    let run = 0, top = 0;
    for (let k = ovFirst, t = todayKey(); k <= t; k = addDays(k, 1)) { const s = streakDay(k); if (s === 'on') top = Math.max(top, ++run); else if (s === 'off' || !s) run = 0; }
    return top;
  }
  function renderStreak() {
    const on = picksNow().length > 0;
    $('stBtn').classList.toggle('hidden', !on); document.querySelector('.hab-sum').classList.toggle('hidden', on); $('stSet').classList.toggle('hidden', !state.habits.length);
    if (!on) return;
    ovLoad();
    const t = todayKey(), n = streakNow(), ids = picksNow(), due = [...ovList, ovFood].filter((h) => ids.includes(h.id)).map((h) => h.at(t)).filter((x) => x !== 'rest');
    const done = due.filter((x) => x === 'on').length;
    $('stNum').textContent = n; $('stWord').textContent = 'day streak';
    $('stToday').textContent = !due.length ? 'Rest day today' : done === due.length ? 'Done for today' : `${done} of ${due.length} done today`;
  }
  // this week as one ribbon; with ms, the days fill one after another and today comes last
  function weekDraw(id, ms) {
    const t = todayKey(), a = monday(t), P = 48, R = 20.5, days = WEEK.map((_, i) => addDays(a, i)), s = days.map((k) => (k > t ? '' : streakDay(k)));
    const side = (i, by) => { let k = addDays(days[i], by); while (k <= t && k >= ovFirst && streakDay(k) === 'rest') k = addDays(k, by); return k > t ? '' : streakDay(k); };
    const link = s.map((x, i) => x === 'on' || (x === 'rest' && side(i, -1) === 'on' && side(i, 1) !== 'off')), full = s.every((x) => x === 'on' || x === 'rest') && s.includes('on');
    let shape = '', top = '', c = 0;
    days.forEach((k, i) => {
      const x = 32 + i * P, y = 42, w = s[i] === 'on', wait = ms == null ? 0 : k === t ? ms + 650 : ms + c * 70, st = ms == null ? '' : ` style="animation-delay:${wait}ms"`, an = (n) => (ms == null ? '' : ` class="${n}"${st}`);
      if (link[i]) {
        c++; const thin = !w || s[i - 1] !== 'on';
        if (i && link[i - 1]) shape += `<rect${an('fade')} x="${x - P}" y="${y - (thin ? 12 : R)}" width="${P}" height="${thin ? 24 : 2 * R}" fill="url(#${id}g)"/>`;
        shape += `<circle${an('pop')} cx="${x}" cy="${y}" r="${w ? R : 12}" fill="url(#${id}g)"/>`;
      } else top += `<circle class="hole${k > t ? ' later-h' : ''}" cx="${x}" cy="${y}" r="${R}"/>`;
      top += `<text class="wd" x="${x}" y="11">${WEEK[i]}</text><text class="${link[i] ? 'on' : k > t ? 'later' : ''}"${link[i] ? st : ''} x="${x}" y="${y + 5}">${fromKey(k).getDate()}</text>${k === t ? `<circle class="today" cx="${x}" cy="${y}" r="${R + 2.4}"/>` : ''}`;
    });
    const mo = +t.slice(5, 7), shine = full && ms != null;
    return `<svg class="ribbon" viewBox="0 0 352 70" role="img" aria-label="This week: ${dayN(s.filter((x) => x === 'on').length)} done"><defs><linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="10" y1="20" x2="342" y2="64">${['a', 'b', 'c'].map((l, i) => `<stop offset="${i / 2}" style="stop-color:var(--m${mo}${l})"/>`).join('')}</linearGradient><filter id="${id}b" x="-25%" y="-90%" width="150%" height="280%"><feGaussianBlur stdDeviation="9"/></filter>${shine ? `<clipPath id="${id}c">${shape.replace(/ (class|style)="[^"]*"/g, '')}</clipPath><linearGradient id="${id}w"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` : ''}</defs><g class="glow" filter="url(#${id}b)">${shape}</g><g>${shape}</g>${shine ? `<g clip-path="url(#${id}c)"><rect class="shine" style="animation-delay:${ms + 1200}ms" x="0" y="0" width="120" height="70" fill="url(#${id}w)"/></g>` : ''}${top}</svg>`;
  }

  // the panel: first time everything is ticked and nothing starts until the button; after that each tap saves
  const st = panel('st'); let stIds = [];
  function renderPicks() {
    const live = picksNow().length > 0; ovLoad();
    const best = live ? streakBest() : 0;
    $('stTitle').innerHTML = live ? `${dayN(streakNow()).replace(' days', ' day')} streak${best > 1 ? ` <small>Longest ${best}</small>` : ''}` : 'Your daily streak';
    $('stWeek').innerHTML = live ? weekDraw('stw') : ''; $('stWeek').classList.toggle('hidden', !live);
    const goal = goalCals();
    $('stList').innerHTML = [...state.habits.map((h) => ({ id: h.id, name: h.name })), { id: FOOD, name: 'Food', sub: goal ? `Optional. Counts when you eat within 5% of ${showNum(goal)} kcal` : 'Set a calorie goal in Goals first', no: !goal && !stIds.includes(FOOD) }]
      .map((x) => { const on = stIds.includes(x.id); return `<button type="button" role="checkbox" aria-checked="${on}" data-id="${esc(x.id)}" class="${on ? 'on' : ''}"${x.no ? ' disabled' : ''}><span class="circle">${TICK}</span><span class="grow"><b>${esc(x.name)}</b>${x.sub ? `<small>${x.sub}</small>` : ''}</span></button>`; }).join('');
    $('stDone').textContent = live ? 'Done' : 'Start my streak'; $('stDone').disabled = !stIds.length; $('stOff').classList.toggle('hidden', !live);
  }
  function keepPicks() {
    const t = todayKey(), s = state.streak || (state.streak = { picks: [] }), last = s.picks[s.picks.length - 1];
    if (last && (last.from === t || s.picks.length === 1 && !real(last.ids).length)) last.ids = [...stIds]; else s.picks.push({ from: t, ids: [...stIds] });
    save(); render();
  }
  const openStreak = () => { stIds = picksNow().length ? picksNow() : state.habits.map((h) => h.id); renderPicks(); st.open(); };
  $('stBtn').addEventListener('click', openStreak); $('stSet').addEventListener('click', openStreak);
  $('stList').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const id = b.dataset.id, live = picksNow().length > 0, has = stIds.includes(id);
    if (has && live && stIds.length === 1) { toast('Keep at least one'); return; }
    stIds = has ? stIds.filter((x) => x !== id) : [...stIds, id];
    if (live) keepPicks();
    renderPicks(); [...$('stList').children].find((x) => x.dataset.id === id).focus({ preventScroll: true });
  });
  $('stDone').addEventListener('click', () => { if (!picksNow().length) keepPicks(); st.close(); });
  $('stOff').addEventListener('click', () => {
    const was = state.streak; state.streak = null; save(); render(); st.close();
    toast('Streak turned off', () => { state.streak = was; save(); render(); });
  });

  // the celebration: every time the day goes from unfinished to finished, as soon as no panel, question or Undo is on the screen.
  // streak.shown is the day it was really seen; opening a day again (an untick) clears it, so finishing once more brings it back
  let cheerTimer = null, seenTimer = null;
  function cheerReady() {
    const s = state.streak, t = todayKey(); if (!s || s.shown !== t || isShown('cheer')) return;
    ovLoad(); if (!picksNow().length || streakDay(t) !== 'on') s.shown = null;
  }
  function cheerSeen() { clearTimeout(seenTimer); if (state.streak && state.streak.shown !== todayKey()) { state.streak.shown = todayKey(); save(); } }
  function cheerSoon() { clearTimeout(cheerTimer); cheerTimer = setTimeout(cheerCheck, 450); }
  function cheerCheck() {
    const t = todayKey(); if (!picksNow().length || state.streak.shown === t || document.hidden || isShown('cheer')) return;
    ovLoad(); if (streakDay(t) !== 'on') return;
    if (document.body.classList.contains('sheet-open') || !$('modal').classList.contains('hidden') || $('toast').matches('.show.has-undo')) { cheerSoon(); return; }
    cheer();
  }
  let cheerAt = 0, cheerFrom = null;
  function cheer() {
    const n = streakNow(), top = streakBest(), mo = +todayKey().slice(5, 7), el = $('cheer');
    clearTimeout(seenTimer); seenTimer = setTimeout(() => { if (!document.hidden && isShown('cheer')) cheerSeen(); }, 2500); // closed or hidden before that: it comes again
    ['a', 'b', 'c'].forEach((l) => el.style.setProperty('--' + l, `var(--m${mo}${l})`));
    $('chOld').textContent = n - 1; $('chNew').textContent = n; el.classList.toggle('long', n > 999);
    $('chSay').innerHTML = `<span class="sr">${n} </span>${n === 1 ? 'day done' : 'days in a row'}`;
    $('chNote').textContent = n === 1 ? 'Your streak starts today.' : n % 365 === 0 ? `${n / 365 === 1 ? 'A whole year' : n / 365 + ' whole years'}.` : n % 7 === 0 && n < 50 ? (n === 7 ? 'A full week.' : `${n / 7} full weeks.`) : n % 50 === 0 ? 'What a run.' : n === top ? 'Your longest so far.' : 'Everything done for today.';
    $('chWeek').innerHTML = weekDraw('chw', 500);
    cheerFrom = document.activeElement; if (cheerFrom && cheerFrom.blur) cheerFrom.blur(); // puts the keyboard away
    [...document.body.children].forEach((x) => { if (x !== el && x.tagName !== 'SCRIPT') x.inert = true; });
    $('toast').classList.remove('show'); el.classList.remove('hidden'); document.body.classList.add('cheering'); cheerAt = Date.now();
    $('chGo').focus({ preventScroll: true });
    if (navigator.vibrate) setTimeout(() => navigator.vibrate([15, 60, 30]), 1150);
  }
  function cheerEnd() {
    if ($('cheer').classList.contains('hidden') || Date.now() - cheerAt < 700) return;
    cheerSeen();
    $('cheer').classList.add('hidden'); document.body.classList.remove('cheering');
    [...document.body.children].forEach((x) => { x.inert = false; });
    render();
  }
  $('chGo').addEventListener('click', cheerEnd);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cheerEnd(); });

  // weight trend panel: chart, and each logged weight can be corrected
  const wt = panel('wt'); let wtDays = 31;
  function renderTrend() {
    $('wtRange').querySelectorAll('button').forEach((b) => { const on = +b.dataset.days === wtDays; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    const all = weights().reverse(), p = state.profile || {};
    $('wtNote').textContent = `With ${CHECK.min} or more weights over at least 2 weeks${p.since && p.since > addDays(todayKey(), -CHECK.span) ? `, counted from ${dayText(p.since).replace('Today', 'today').replace('Yesterday', 'yesterday')} when your goal changed` : ''}, Goals checks if your calories suit you. Once a week is enough.`;
    $('wtList').innerHTML = all.length ? all.slice(0, 120).map(({ k, v }) => `<label class="wt-row"><span>${fromKey(k).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: k.slice(0, 4) === todayKey().slice(0, 4) ? undefined : 'numeric' })}</span><input data-k="${k}" type="number" inputmode="decimal" min="30" max="300" step="0.1" value="${v}"><span>kg</span></label>`).join('') : '';
    drawWeight();
  }
  const newWeight = () => { const v = latestWeight(); if (v) setGoal({ weight: v }); else { save(); renderGoals(); } fillProfile(); renderTrend(); };
  $('gTrend').addEventListener('click', () => { wt.open(); renderTrend(); });
  $('wtDone').addEventListener('click', () => wt.close());
  $('wtRange').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { wtDays = +b.dataset.days; renderTrend(); } });
  $('wtList').addEventListener('change', (e) => {
    const k = e.target.dataset.k, was = state.log[k].weight, v = inRange(e.target);
    if (e.target.value && v == null) { toast('Weight should be 30 to 300 kg'); e.target.value = was; return; }
    if (v) state.log[k].weight = v; else { delete state.log[k].weight; toast('Weight removed', () => { state.log[k].weight = was; newWeight(); }); }
    newWeight();
  });
  function weights() {
    return Object.keys(state.log).filter((k) => state.log[k].weight).sort().map((k) => ({ k, v: state.log[k].weight }));
  }
  function latestWeight() { const w = weights(); return w.length ? w[w.length - 1].v : null; }

  // ---------- charts (plain canvas) ----------
  function setupCanvas(c) {
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth || 300, h = 160;
    c.width = w * dpr; c.height = h * dpr;
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement);
    return { ctx, w, h, accent: cs.getPropertyValue('--accent').trim(), muted: cs.getPropertyValue('--muted').trim(), line: cs.getPropertyValue('--line').trim(), warn: cs.getPropertyValue('--warn').trim() };
  }
  function drawWeight() {
    const c = $('weightChart');
    if (!c.offsetParent) return;
    const { ctx, w, h, accent, muted, line } = setupCanvas(c);
    const from = wtDays ? addDays(todayKey(), -wtDays) : '', data = weights().filter((d) => d.k >= from);
    const target = state.profile && state.profile.target;
    ctx.font = '12px system-ui'; ctx.fillStyle = muted;
    if (data.length < 2) {
      ctx.fillText('Log your weight on two or more days to see a line.', 8, h / 2);
      $('weightSummary').textContent = '';
      return;
    }
    const vals = data.map((d) => d.v).concat(target ? [target] : []);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 2) { lo -= 1; hi += 1; }
    const pl = 36, pr = 8, pt = 10, pb = 20;
    const at = (k) => fromKey(k).getTime(), t0 = at(data[0].k), span = at(data[data.length - 1].k) - t0;
    const x = (i) => pl + ((at(data[i].k) - t0) / span) * (w - pl - pr);
    const y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (h - pt - pb);
    ctx.strokeStyle = line; ctx.lineWidth = 1;
    [lo, (lo + hi) / 2, hi].forEach((v) => {
      ctx.beginPath(); ctx.moveTo(pl, y(v)); ctx.lineTo(w - pr, y(v)); ctx.stroke();
      ctx.fillText(v.toFixed(1), 2, y(v) + 4);
    });
    if (target) {
      ctx.setLineDash([4, 4]); ctx.strokeStyle = muted;
      ctx.beginPath(); ctx.moveTo(pl, y(target)); ctx.lineTo(w - pr, y(target)); ctx.stroke();
      ctx.setLineDash([]); ctx.fillText('target', w - pr - 40, y(target) - 4);
    }
    ctx.strokeStyle = accent; ctx.lineWidth = 2.5; ctx.beginPath();
    data.forEach((d, i) => (i ? ctx.lineTo(x(i), y(d.v)) : ctx.moveTo(x(i), y(d.v))));
    ctx.stroke();
    ctx.fillStyle = accent;
    data.forEach((d, i) => { ctx.beginPath(); ctx.arc(x(i), y(d.v), 3, 0, 7); ctx.fill(); });
    ctx.fillStyle = muted;
    ctx.fillText(fromKey(data[0].k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), pl, h - 4);
    const lastLbl = fromKey(data[data.length - 1].k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    ctx.fillText(lastLbl, w - pr - ctx.measureText(lastLbl).width, h - 4);
    const diff = data[data.length - 1].v - data[0].v;
    $('weightSummary').textContent = `Latest ${data[data.length - 1].v} kg · ${diff > 0 ? '+' : ''}${diff.toFixed(1)} kg since ${fromKey(data[0].k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  }
  // ---------- backup ----------
  $('exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `streak-backup-${todayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('copyBtn').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(state)); toast('Backup copied. Paste it into a note to keep it.'); }
    catch { toast('Copy was blocked by this browser'); }
  });
  $('importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.habits) || typeof data.log !== 'object') throw new Error('bad');
      if (!(await ask('Replace all current data with this backup?', 'Replace'))) { e.target.value = ''; return; }
      state = Object.assign(blank(), data);
      foodIndex = null;
      ensureHabit(); fixOldPlans(); save(); fillProfile(); render(); toast('Backup restored');
    } catch { toast('That file is not a valid backup'); }
    e.target.value = '';
  });
  $('resetBtn').addEventListener('click', () => {
    ask('Erase all habits, food logs and goals on this device? This cannot be undone.', 'Erase').then((ok) => {
      if (ok) { state = blank(); save(); theme.set('system'); location.reload(); }
    });
  });

  // ---------- render ----------
  function render() {
    renderHeader();
    if (view === 'habits') renderHabits();
    if (view === 'food') { renderCalories(); renderFood(); }
    if (view === 'workout') { renderWorkout(); renderCardio(); renderExercise(); }
    if (view === 'goals') renderGoals();
  }

  // roll over to the new day if the app stays open past midnight
  let lastToday = todayKey();
  function newDay() {
    const t = todayKey(); if (t === lastToday) return;
    if (current === lastToday) current = t; if (wday === lastToday) wday = t; if (month === monthOf(lastToday)) month = monthOf(t);
    lastToday = t; render();
  }
  // the app open twice (a browser tab and the home screen): take over what the other copy saved, so neither wipes the other's ticks
  function catchUp() {
    let now; try { now = localStorage.getItem(KEY); } catch { return; }
    if (now === saved) return;
    try { state = Object.assign(blank(), JSON.parse(now) || {}); } catch { return; }
    saved = now; foodIndex = null;
    if (undoAll) { undoAll = null; $('toast').classList.remove('show', 'has-undo'); } // an old Undo would bring back the older data
    if (ed) { if (edFood()) refreshSheet(); else closeSheet(); }
    if (me.isOpen) fillProfile();
    if (fo.isOpen) foDraw();
    render();
  }
  const awake = () => { if (document.hidden) return; catchUp(); newDay(); if (view === 'food' && mealNow() !== mealFor) { mealClock(); renderMealSeg(); } };
  setInterval(awake, 60000);
  document.addEventListener('visibilitychange', () => { awake(); cheerSoon(); });
  ['focus', 'pageshow'].forEach((e) => window.addEventListener(e, awake));
  document.addEventListener('pointerdown', awake, true); // a tap right after waking the phone already counts for the new day
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) catchUp(); });

  // the phone's Back button closes what is open on top, instead of leaving the app: one extra step in the history while something is open
  const isShown = (id) => !$(id).classList.contains('hidden');
  const onTop = () => isShown('modal') || isShown('cheer') || !!document.querySelector('.sheet.open');
  let step = !!(history.state && history.state.streakOpen), leaving = false;
  function backStep() {
    if (leaving) return;
    try {
      if (onTop() && !step) { history.pushState({ streakOpen: 1 }, ''); step = true; }
      else if (!onTop() && step) { step = false; leaving = true; history.back(); }
    } catch { /* not allowed in some previews */ }
  }
  window.addEventListener('popstate', () => {
    if (leaving) { leaving = false; backStep(); return; }
    step = false;
    if (isShown('modal')) $('modalNo').click();
    else if (isShown('cheer')) cheerEnd();
    else if (ed) closeSheet();
    else { const p = PANELS.find((x) => x.isOpen); if (p) p.close(); }
    setTimeout(backStep, 0);
  });
  const watchOpen = new MutationObserver(() => setTimeout(backStep, 0));
  [...document.querySelectorAll('.sheet'), $('modal'), $('cheer')].forEach((el) => watchOpen.observe(el, { attributes: true, attributeFilter: ['class'] }));
  window.addEventListener('resize', () => { if (wt.isOpen) drawWeight(); });

  ensureHabit(); fixOldPlans(); save();
  fillProfile();
  render();

  // a new version of the app: looked for on opening and on coming back to it, then the page refreshes by itself once nothing is being typed or open
  try {
    const back = JSON.parse(sessionStorage.getItem('streak-back')); sessionStorage.removeItem('streak-back');
    if (back && Date.now() - back.at < 20000) { if (back.current <= todayKey()) current = back.current; if (back.view !== 'habits') show(back.view); else render(); window.scrollTo(0, back.y); }
  } catch { /* blocked */ }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const sw = navigator.serviceWorker;
    let first = !sw.controller, fresh = false, touched = 0, typed = 0, looked = Date.now(), timer;
    ['pointerdown', 'pointerup', 'keydown', 'scroll'].forEach((n) => document.addEventListener(n, () => { touched = Date.now(); }, { capture: true, passive: true }));
    document.addEventListener('input', () => { typed = Date.now(); }, true);
    const busy = () => {
      const a = document.activeElement, now = Date.now();
      return onTop() || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) || preview.length || now - typed < 120000 || (touched && now - touched < 4000)
        || $('toast').classList.contains('show') || ['foodText', 'habitName', 'exName', 'exMin', 'exCal', 'woNew'].some((id) => $(id) && $(id).value.trim());
    };
    const renew = () => {
      clearTimeout(timer); if (!fresh) return;
      if (busy()) { timer = setTimeout(renew, 1500); return; }
      fresh = false;
      try { sessionStorage.setItem('streak-back', JSON.stringify({ at: Date.now(), view, current, y: window.scrollY })); } catch { /* blocked */ }
      location.reload();
    };
    sw.addEventListener('controllerchange', () => { if (first) { first = false; return; } fresh = true; renew(); });
    sw.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      const look = () => { if (document.hidden || Date.now() - looked < 20000) return; looked = Date.now(); reg.update().catch(() => {}); };
      document.addEventListener('visibilitychange', look); window.addEventListener('pageshow', look); setInterval(look, 15 * 60000);
    }).catch(() => {});
  }
})();
