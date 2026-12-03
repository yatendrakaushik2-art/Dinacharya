/*
 * Dinacharya 1.0.0: a daily journal.
 *
 * Sections
 *   1. Content you may want to change: chapters and questions, time categories, Gita lines, swaps.
 *   2. Storage: entries live on the phone (localStorage) and are copied to Google Drive.
 *   3. Drive sync: talks to the Apps Script web app in apps-script/Code.gs.
 *   4. Day report: score, where time went, right and wrong, the swap, 7-day comparison.
 *   5. Screens: home, morning, chapter, report, history, settings.
 *   6. Small UI helpers and start-up.
 *
 * Data model: see README.md, "Data model".
 */
'use strict';

/* ========== 1. Content ========== */

const VERSION = '1.0.1';

const FACES = [['😞', 'Very low'], ['🙁', 'Low'], ['😐', 'Okay'], ['🙂', 'Good'], ['😄', 'Great']];

// Hours: where the day went. Colours are fixed so the pie reads the same every day.
const HOURS = [
  ['study', 'Study', '#c8642d'],
  ['sleep', 'Sleep', '#6b7fa8'],
  ['phone', 'Phone, random', '#b9473a'],
  ['food', 'Food and bath', '#d9a441'],
  ['family', 'Family and talk', '#7aa86b'],
  ['prayer', 'Prayer', '#9b6bb0'],
  ['exercise', 'Exercise', '#3f8a5a'],
  ['outside', 'Outside, travel', '#4f9db0'],
  ['work', 'Work, chores', '#8a8982'],
  ['other', 'Other', '#c9c6bb'],
];

const MEALS = [['breakfast', 'Morning'], ['lunch', 'Afternoon'], ['snack', 'Evening'], ['dinner', 'Dinner']];
const MEAL_KIND = ['Home', 'Outside', 'Junk', 'Skipped'];

const hasJunk = (e) => MEALS.some(([k]) => get(e, 'body.meals.' + k + '.kind') === 'Junk');
const exercised = (e) => { const x = get(e, 'body.exercise') || []; return x.length && !x.includes('None'); };

// The night check-in. Each chapter is one screen. Field types are drawn in section 5 (FIELD).
const CHAPTERS = [
  { id: 'mood', title: 'How are you feeling?', sub: 'Right now. No right answer.', fields: [
    { k: 'mood.feel', t: 'faces' },
    { k: 'mood.word', t: 'chips', one: true, label: 'One word for it', opts: ['Calm', 'Happy', 'Motivated', 'Grateful', 'Tired', 'Anxious', 'Bored', 'Irritated', 'Low', 'Restless'] },
    { k: 'mood.ache', t: 'chips', label: 'Any body ache right now?', none: 'None', opts: ['None', 'Head', 'Neck', 'Back', 'Shoulders', 'Legs', 'Eyes', 'Stomach'] },
  ] },
  { id: 'time', title: 'How the day went', sub: 'From waking up to now.', fields: [
    { k: 'time.wake', t: 'time', label: 'Woke up at' },
    { k: 'time.afterWake', t: 'chips', label: 'First things after waking', opts: ['Phone', 'Water', 'Prayer', 'Bath', 'Study', 'Walk', 'Tea or coffee', 'Slept again'] },
    { k: 'time.energy', t: 'energy4', label: 'Energy through the day', hint: 'low bar = felt tired' },
    { k: 'time.nap', t: 'chips', one: true, label: 'Afternoon sleep', opts: ['No', 'Under 30 min', '30 to 60 min', 'Over 1 hour'] },
    { k: 'time.otherSleep', t: 'chips', one: true, label: 'Slept at any other time?', opts: ['No', 'Morning', 'Evening', 'Late night'] },
    { k: 'time.outside', t: 'chips', one: true, label: 'Went outside today?', opts: ['Yes', 'No'] },
    { k: 'time.hours', t: 'hours', label: 'Where did the hours go?', hint: 'rough is fine' },
  ] },
  { id: 'body', title: 'Body and food', fields: [
    { k: 'body.meals', t: 'meals', label: 'What did you eat?' },
    { k: 'body.junkWhat', t: 'text', label: 'What junk was it?', show: hasJunk, ph: 'e.g. samosa, cold drink' },
    { k: 'body.junkFeel', t: 'chips', one: true, label: 'How did you feel after?', show: hasJunk, opts: ['Felt guilty', 'It was fine', 'Worth it'] },
    { k: 'body.water', t: 'count', label: 'Water', unit: 'glasses', step: 1 },
    { k: 'body.coffee', t: 'count', label: 'Coffee or tea', unit: 'cups', step: 1 },
    { k: 'body.bath', t: 'chips', label: 'Bath', none: 'No bath', opts: ['Morning', 'Afternoon', 'Evening', 'No bath'] },
    { k: 'body.exercise', t: 'chips', label: 'Exercise', none: 'None', opts: ['None', 'Walk', 'Gym', 'Home workout', 'Yoga', 'Sport'] },
    { k: 'body.exMin', t: 'count', label: 'Exercise time', unit: 'min', step: 10, show: exercised },
    { k: 'body.routine', t: 'chips', one: true, label: 'Did your full routine?', show: exercised, opts: ['Yes', 'Part of it', 'No'] },
    { k: 'body.weight', t: 'num', label: 'Weight today', unit: 'kg' },
  ] },
  { id: 'study', title: 'Study', fields: [
    { k: 'study.rows', t: 'studyrows', label: 'What did you study?' },
    { k: 'study.hours', t: 'count', label: 'Focused study', unit: 'h', step: 0.5 },
    { k: 'study.focus', t: 'dots', label: 'How deep was the focus?', hint: '1 shallow, 5 deep' },
  ] },
  { id: 'phone', title: 'Phone', sub: 'Open Digital Wellbeing for the real numbers.', fields: [
    { k: 'phone.screen', t: 'count', label: 'Total screen time', unit: 'h', step: 0.5 },
    { k: 'phone.youtube', t: 'count', label: 'YouTube, random videos', unit: 'min', step: 15 },
    { k: 'phone.insta', t: 'chips', one: true, label: 'Instagram', opts: ['Not installed', 'Reinstalled it', 'Deleted it again'] },
    { k: 'phone.newApp', t: 'text', label: 'Downloaded a useless app?', ph: 'Name it, or leave blank' },
    { k: 'phone.updates', t: 'count', label: 'Checking news and updates', unit: 'min', step: 5 },
    { k: 'phone.talked', t: 'people', label: 'Talked to, on call or WhatsApp' },
  ] },
  { id: 'reflect', title: 'Look back', sub: 'Good things first.', fields: [
    { k: 'reflect.good', t: 'good3', label: 'Three good things, and why they happened' },
    { k: 'reflect.proud', t: 'text', label: 'What are you proud of today?', mic: true },
    { k: 'reflect.wasted', t: 'text', label: 'Where did time slip away?', mic: true },
    { k: 'reflect.wastedMin', t: 'count', label: 'About how long?', unit: 'min', step: 15 },
    { k: 'reflect.change', t: 'text', label: 'One thing to change', mic: true },
    { k: 'reflect.guard', t: 'text', label: 'So it does not happen again', ph: 'If I ..., then I will ...', mic: true },
    { k: 'reflect.prayer', t: 'chips', label: 'Prayer', none: 'Not today', opts: ['Morning', 'Evening', 'Night', 'Not today'] },
  ] },
  { id: 'tomorrow', title: 'Tomorrow', sub: 'Plans with a time and a place get done far more often.', fields: [
    { k: 'tomorrow.goals', t: 'goals' },
    { k: 'tomorrow.obstacle', t: 'text', label: 'What could stop you?', ph: 'e.g. phone after lunch' },
    { k: 'tomorrow.plan', t: 'text', label: 'If it happens, then I will', ph: 'e.g. put the phone in the other room' },
  ] },
];

// One line from the Bhagavad Gita each morning, chosen by the date.
const GITA = [
  ['2.47', 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन', 'Your right is to the work alone, never to its fruits.'],
  ['6.5', 'उद्धरेदात्मनात्मानं नात्मानमवसादयेत्', 'Lift yourself by your own effort. Do not let yourself sink.'],
  ['6.17', 'युक्ताहारविहारस्य युक्तचेष्टस्य कर्मसु', 'Balance in food, in rest and in effort at work ends sorrow.'],
  ['2.50', 'योगः कर्मसु कौशलम्', 'Yoga is skill in action.'],
  ['6.26', 'यतो यतो निश्चरति मनश्चञ्चलमस्थिरम्', 'Wherever the restless mind wanders, bring it back.'],
  ['2.48', 'योगस्थः कुरु कर्माणि सङ्गं त्यक्त्वा धनञ्जय', 'Steady in yourself, do your work without clinging to the result.'],
  ['6.6', 'बन्धुरात्मात्मनस्तस्य येनात्मैवात्मना जितः', 'To one who has mastered himself, the self is a friend.'],
  ['3.8', 'नियतं कुरु कर्म त्वं कर्म ज्यायो ह्यकर्मणः', 'Do your duty. Action is better than inaction.'],
];

/* ========== 2. Storage ========== */

const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Could not save on this phone'); } },
};
const DEFAULTS = { name: 'Dr. Yatendra', driveUrl: '', studyTarget: 8, screenTarget: 2, waterTarget: 8, lang: 'en-IN', people: ['Wife', 'Mummy', 'Papa', 'Friend'] };
let S = Object.assign({}, DEFAULTS, LS.get('dina.settings', {}));
let E = LS.get('dina.entries', {});          // { 'YYYY-MM-DD': entry }
let A = LS.get('dina.analysis', {});         // { 'YYYY-MM-DD': {text, swap, weekly} } from Claude via Drive

const saveSettings = () => LS.set('dina.settings', S);
const saveEntries = () => LS.set('dina.entries', E);

// The journal day starts at 4 am, so writing after midnight still counts for the day you lived.
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => ymd(new Date(Date.now() - 4 * 3600e3));
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const nice = (s, o) => new Date(s + 'T12:00:00').toLocaleDateString('en-IN', o || { weekday: 'long', day: 'numeric', month: 'long' });

function entry(date) {
  if (!E[date]) E[date] = { date, v: 1, updatedAt: 0, step: 0, done: false };
  return E[date];
}
function get(o, path) { return path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o); }
function set(o, path, val) {
  const ks = path.split('.'); let cur = o;
  ks.slice(0, -1).forEach((k) => { if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = {}; cur = cur[k]; });
  cur[ks[ks.length - 1]] = val;
}
let saveTimer = 0;
function touch(e) {
  e.updatedAt = Date.now();
  saveEntries();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => syncOne(e.date), 4000);
}

/* ========== 3. Drive sync ========== */
// Every call is a POST of plain text to the Apps Script web app, which avoids a CORS preflight.
async function api(action, body) {
  if (!S.driveUrl) throw new Error('No Drive link');
  const r = await fetch(S.driveUrl, { method: 'POST', body: JSON.stringify(Object.assign({ action }, body || {})), headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || 'Drive said no');
  return j;
}
async function syncOne(date) {
  const e = E[date];
  if (!S.driveUrl || !e || !e.updatedAt || e.syncedAt === e.updatedAt) return;   // never send an untouched (empty) day
  try {
    const sent = e.updatedAt;
    await api('save', { entry: Object.assign({}, e, { score: report(e).score }) });
    e.syncedAt = sent; saveEntries(); setSyncState('Saved to Drive');
  } catch (err) { setSyncState('Drive not reached, will retry'); }
}
async function syncAll() {
  for (const d of Object.keys(E)) await syncOne(d);
  return pullAnalysis();
}
async function pullAnalysis() {
  if (!S.driveUrl) return false;
  try {
    const j = await api('analysis', { since: addDays(today(), -14) });
    const before = JSON.stringify(A);
    (j.rows || []).forEach((r) => { A[r.date] = { text: r.text, swap: r.swap, weekly: r.weekly }; });
    LS.set('dina.analysis', A);
    return JSON.stringify(A) !== before;
  } catch (err) { return false; /* offline: keep what we have */ }
}
async function restoreFromDrive() {
  try {
    const j = await api('all');
    let n = 0;
    (j.entries || []).forEach((x) => { if (!E[x.date] || (x.updatedAt || 0) > (E[x.date].updatedAt || 0)) { E[x.date] = x; x.syncedAt = x.updatedAt; n++; } });
    saveEntries(); toast(n ? 'Restored ' + n + ' days from Drive' : 'Phone already has everything on Drive');
  } catch (err) { toast('Could not reach Drive: ' + err.message); }
}
let syncState = '';
function setSyncState(s) { syncState = s; const el = document.getElementById('sync'); if (el) el.textContent = s; }

/* ========== 4. Day report ========== */

const num = (x) => (typeof x === 'number' && !isNaN(x) ? x : 0);
const energyAvg = (e) => { const v = Object.values(get(e, 'time.energy') || {}).filter(Boolean); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };

// Score out of 100. Weights: study 25, phone 15, focus 10, exercise 10, food 10, water 10, sleep 5, outside 5, prayer 5, apps 5.
function report(e) {
  const r = { right: [], wrong: [], swaps: [], score: 0 };
  const add = (pts, ok, good, bad, swap) => { r.score += pts; if (ok && good) r.right.push(good); if (!ok && bad) { r.wrong.push(bad); if (swap) r.swaps.push(swap); } };
  const st = num(get(e, 'study.hours')), scr = num(get(e, 'phone.screen')), yt = num(get(e, 'phone.youtube'));
  const water = num(get(e, 'body.water')), focus = num(get(e, 'study.focus'));
  const nap = get(e, 'time.nap'), other = get(e, 'time.otherSleep');
  const insta = get(e, 'phone.insta'), app = (get(e, 'phone.newApp') || '').trim();
  const after = get(e, 'time.afterWake') || [];

  add(25 * Math.min(st / S.studyTarget, 1), st >= S.studyTarget * 0.75,
    'Studied ' + st + ' h with focus', st ? 'Only ' + st + ' h of focused study (target ' + S.studyTarget + ')' : 'No focused study logged',
    'Start the first study block within 30 minutes of waking, before the phone.');
  add(10 * focus / 5, focus >= 4, 'Deep focus (' + focus + '/5)', focus ? 'Focus was shallow (' + focus + '/5)' : '',
    'Study in 50-minute blocks with the phone in another room; use Dhyan for the timer.');
  const phonePts = scr <= S.screenTarget ? 15 : Math.max(0, 15 - (scr - S.screenTarget) * 5);
  add(phonePts, scr <= S.screenTarget, 'Screen time kept to ' + scr + ' h', 'Screen time ' + scr + ' h (target ' + S.screenTarget + ')',
    'Set a 30-minute daily limit for YouTube in Digital Wellbeing.');
  if (yt >= 30) { r.wrong.push(yt + ' min of random YouTube'); r.swaps.push('When you want a break, walk for 10 minutes instead of opening YouTube.'); }
  add(exercised(e) ? 10 : 0, exercised(e), 'Exercised' + (get(e, 'body.exMin') ? ' for ' + get(e, 'body.exMin') + ' min' : ''), 'No exercise',
    'Fix exercise to a time: a 20-minute walk right after evening tea.');
  const junk = hasJunk(e);
  add(junk ? 0 : 10, !junk, 'No junk food', 'Junk food: ' + (get(e, 'body.junkWhat') || 'yes'),
    'Keep roasted chana or fruit at your desk for the craving hour.');
  add(10 * Math.min(water / S.waterTarget, 1), water >= S.waterTarget, water + ' glasses of water', 'Only ' + water + ' glasses of water',
    'Fill a 1-litre bottle on waking and finish it by lunch.');
  const napOk = (!nap || nap === 'No' || nap === 'Under 30 min') && (!other || other === 'No');
  add(napOk ? 5 : 0, napOk, 'No long daytime sleep', 'Daytime sleep: ' + [nap !== 'No' && nap, other !== 'No' && other].filter(Boolean).join(', '),
    'If sleepy after lunch, set a 20-minute alarm for a power nap, then splash water and start study.');
  const out = get(e, 'time.outside') === 'Yes';
  add(out ? 5 : 0, out, 'Went outside', 'Did not go outside', 'Step out for 10 minutes of daylight in the morning.');
  const pr = (get(e, 'reflect.prayer') || []).filter((x) => x !== 'Not today').length > 0;
  add(pr ? 5 : 0, pr, 'Prayed', 'No prayer today', '');
  const appsOk = insta !== 'Reinstalled it' && !app;
  add(appsOk ? 5 : 0, appsOk, 'No time-wasting app installed', [insta === 'Reinstalled it' && 'Reinstalled Instagram', app && 'Installed ' + app].filter(Boolean).join(', '),
    'Delete it tonight. When your hand reaches for it, open Dinacharya and read your plan instead.');
  if (after[0] === 'Phone') { r.wrong.push('Phone was the first thing after waking'); r.swaps.unshift('Keep the phone outside the bedroom; water and prayer first.'); }
  r.score = Math.round(r.score);

  // Where the time went
  const h = get(e, 'time.hours') || {};
  r.hours = HOURS.map(([k, n, c]) => [n, num(h[k]), c]).filter((x) => x[1] > 0);
  r.biggest = r.hours.slice().sort((a, b) => b[1] - a[1])[0];

  // Plan for today, from last night
  const plan = get(e, 'plan') || [];
  r.plan = [plan.filter((p) => p.done).length, plan.length];

  // Compared with the 7 days before
  const prev = [];
  for (let i = 1; i <= 7; i++) { const p = E[addDays(e.date, -i)]; if (p && p.done) prev.push(p); }
  const avg = (f) => (prev.length ? prev.reduce((a, p) => a + num(f(p)), 0) / prev.length : null);
  r.cmp = prev.length ? [
    ['Study (h)', st, avg((p) => get(p, 'study.hours')), 1],
    ['Screen (h)', scr, avg((p) => get(p, 'phone.screen')), -1],
    ['Mood (1-5)', num(get(e, 'mood.feel')), avg((p) => get(p, 'mood.feel')), 1],
    ['Score', r.score, avg((p) => report(p).score), 1],
  ] : [];
  r.swap = r.swaps[0] || 'Keep the same plan tomorrow. Repeat what worked.';
  return r;
}

/* ========== 5. Screens ========== */

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5"/><path d="M8 7h8M8 11h6"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
};
const FLAME = '<svg class="flame" viewBox="0 0 22 30"><path d="M11 1c1 5 7 8 7 15a7 7 0 0 1-14 0c0-4 2-6 3-8 1 3 2 4 3 4-1-4 0-8 1-11z"/></svg>';

let view = { name: 'home' };
function go(v, replace) {
  view = v;
  try { history[replace ? 'replaceState' : 'pushState'](v, ''); } catch (e) { /* file:// in tests */ }
  render();
}
addEventListener('popstate', (ev) => { view = ev.state || { name: 'home' }; render(); });

// Sky: the tint and the sun's place follow the hour on home, and the chapter in the check-in.
function sky(p) {
  const dark = matchMedia('(prefers-color-scheme:dark)').matches;
  const light = ['#f6e6cf', '#f9ecd6', '#eef1ea', '#e9eef4', '#ece6f1', '#e6e4ef', '#dfe1ea', '#e4e2e8'];
  const night = ['#241d16', '#221c15', '#1b1d19', '#181b1f', '#1c1820', '#191823', '#141620', '#16151c'];
  const pal = dark ? night : light;
  document.documentElement.style.setProperty('--sky', pal[Math.max(0, Math.min(pal.length - 1, Math.round(p * (pal.length - 1))))]);
}
function arc(p) {
  const t = Math.PI * (1 - p), cx = 160 + 140 * Math.cos(t), cy = 60 - 50 * Math.sin(t);
  return '<svg class="arc" viewBox="0 0 320 64" preserveAspectRatio="none" aria-hidden="true"><path d="M20 60 A140 50 0 0 1 300 60"/>' +
    '<circle class="glow" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="13"/><circle class="sun" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="6"/></svg>';
}
function greeting() {
  const h = new Date().getHours();
  if (h >= 4 && h < 12) return 'Suprabhat';
  if (h < 17) return 'Namaste';
  if (h < 21) return 'Shubh sandhya';
  return 'Shubh ratri';
}

function render() {
  const el = $('#app');
  el.innerHTML = '';
  el.className = 'fade';
  const r = { home: Home, morning: Morning, chapter: Chapter, report: Report, history: History, settings: Settings }[view.name] || Home;
  r(el);
  void el.offsetWidth;
  scrollTo(0, 0);
}

/* ---- Home ---- */
function Home(el) {
  const d = today(), e = E[d], hour = new Date().getHours();
  // First open of the morning: greet with last night's plan.
  if (hour >= 4 && hour < 12 && !(e && e.morning) && !view.skipMorning) return Morning(el);
  const dayP = Math.max(0, Math.min(1, (hour - 5) / 17));
  sky(dayP);
  carryPlan(d);
  const en = entry(d);
  const plan = en.plan || [];
  const g = GITA[Math.floor(new Date(d).getTime() / 864e5) % GITA.length];
  const started = en.step > 0 && !en.done;
  el.innerHTML =
    '<div class="top"><span class="muted small">' + esc(nice(d)) + '</span><span class="row">' +
    '<button class="icon" data-go="history" aria-label="History">' + ICON.book + '</button>' +
    '<button class="icon" data-go="settings" aria-label="Settings">' + ICON.gear + '</button></span></div>' +
    arc(dayP) +
    '<h1>' + greeting() + ', ' + esc(S.name) + '</h1>' +
    (en.morning ? '<p class="muted">You started the day feeling ' + esc(FACES[en.morning.feel - 1][1].toLowerCase()) + '.</p>' : '') +
    '<div class="card plan"><div class="spread"><h2 style="margin:0">Today\'s plan</h2><span class="muted small">' + plan.filter((p) => p.done).length + ' of ' + plan.length + ' done</span></div>' +
    (plan.length ? '<ul>' + plan.map((p, i) => '<li><button class="tick' + (p.done ? ' on' : '') + '" data-tick="' + i + '" aria-label="Done">' + (p.done ? '✓' : '') + '</button><div><div class="' + (p.done ? 'done-t' : '') + '">' + esc(p.what) + '</div>' + (p.line ? '<div class="muted small">' + esc(p.line) + '</div>' : '') + '</div></li>').join('') + '</ul>'
      : '<p class="muted small">Tonight\'s journal ends with tomorrow\'s plan. It shows up here next morning.</p>') + '</div>' +
    claudeCard(addDays(d, -1), 'Claude on yesterday') +
    '<div class="card"><div class="spread"><h2 style="margin:0">This week</h2><span class="muted small">' + weekStreak() + '</span></div>' + weekRow(d) + '</div>' +
    '<div class="card"><p class="verse" lang="sa">' + esc(g[1]) + '</p><p class="muted small">' + esc(g[2]) + ' (Gita ' + g[0] + ')</p></div>' +
    '<p class="muted small" id="sync">' + esc(S.driveUrl ? syncState : 'Drive not linked yet. Settings, Link Google Drive.') + '</p>' +
    '<div class="nav"><div class="in" style="grid-template-columns:1fr">' +
    (en.done ? '<button class="btn ghost" data-report="' + d + '">See today\'s report</button>'
      : '<button class="btn" data-start>' + (started ? 'Continue tonight\'s journal' : 'Write tonight\'s journal') + '</button>') + '</div></div>';
  el.querySelectorAll('[data-tick]').forEach((b) => b.onclick = () => { const p = plan[+b.dataset.tick]; p.done = !p.done; touch(en); render(); });
  bindCommon(el);
}
function carryPlan(d) {
  const y = E[addDays(d, -1)], en = entry(d);
  if (en.plan || !y || !get(y, 'tomorrow.goals')) return;
  en.plan = (y.tomorrow.goals || []).filter((g) => g && g.what).map((g) => ({ what: g.what, line: ifThen(g), done: false }));
  if (y.tomorrow.obstacle && y.tomorrow.plan) en.planGuard = 'If ' + y.tomorrow.obstacle + ', then ' + y.tomorrow.plan + '.';
  saveEntries();
}
// "At 07:00 in my room, I will start Pharmacology." An if-then plan built from the goal's time and place.
const ifThen = (g) => {
  if (!g || !g.what || !(g.when || g.where)) return '';
  return [g.when && 'At ' + g.when, g.where && (g.when ? 'in ' : 'In ') + g.where].filter(Boolean).join(' ') + ', I will ' + g.what + '.';
};
function weekRow(d) {
  const dt = new Date(d + 'T12:00:00'), dow = (dt.getDay() + 6) % 7;
  let s = '<div class="week">';
  for (let i = 0; i < 7; i++) {
    const day = addDays(d, i - dow), e = E[day];
    const lit = e && e.done;
    s += '<div class="day">' + FLAME.replace('class="flame"', 'class="flame' + (lit ? ' lit' : '') + (day === d ? ' today' : '') + '"') + 'MTWTFSS'[i] + '</div>';
  }
  return s + '</div>';
}
// A week counts when at least 4 of its days are journaled, so one missed day never breaks the chain.
function weekStreak() {
  let n = 0, d = today();
  const dow = (new Date(d + 'T12:00:00').getDay() + 6) % 7;
  let monday = addDays(d, -dow);
  const count = (m) => [0, 1, 2, 3, 4, 5, 6].filter((i) => E[addDays(m, i)] && E[addDays(m, i)].done).length;
  if (count(monday) >= 4) n++;
  monday = addDays(monday, -7);
  while (count(monday) >= 4) { n++; monday = addDays(monday, -7); }
  return n ? n + (n === 1 ? ' good week' : ' good weeks in a row') : '4 days makes a good week';
}
function claudeCard(date, title) {
  const a = A[date];
  if (!a || !a.text) return '';
  return '<div class="card"><h2 style="margin:0 0 6px">' + title + '</h2><p class="claude">' + esc(a.text) + '</p>' +
    (a.swap ? '<div class="swap">' + esc(a.swap) + '</div>' : '') + (a.weekly ? '<p class="muted small claude">' + esc(a.weekly) + '</p>' : '') + '</div>';
}

/* ---- Morning ---- */
function Morning(el) {
  const d = today(); sky(0.05); carryPlan(d);
  const en = entry(d), plan = en.plan || [];
  const g = GITA[Math.floor(new Date(d).getTime() / 864e5) % GITA.length];
  let feel = 0, energy = 0;
  el.innerHTML = arc(0.08) +
    '<h1>Suprabhat, ' + esc(S.name) + '</h1><p class="muted">' + esc(nice(d)) + '</p>' +
    '<div class="card"><p class="verse" lang="sa">' + esc(g[1]) + '</p><p class="muted small">' + esc(g[2]) + '</p></div>' +
    '<div class="q"><span class="label">How are you feeling this morning?</span><div class="faces">' + FACES.map((f, i) => '<button class="face" data-f="' + (i + 1) + '" aria-label="' + f[1] + '">' + f[0] + '</button>').join('') + '</div></div>' +
    '<div class="q"><span class="label">Energy</span><div class="dots">' + [1, 2, 3, 4, 5].map((n) => '<button class="dot" data-en="' + n + '">' + n + '</button>').join('') + '</div></div>' +
    (plan.length ? '<h2>You planned for today</h2><div class="card plan"><ul>' + plan.map((p) => '<li><span class="tick"></span><div><div>' + esc(p.what) + '</div>' + (p.line ? '<div class="muted small">' + esc(p.line) + '</div>' : '') + '</div></li>').join('') + '</ul>' +
      (en.planGuard ? '<div class="swap small">' + esc(en.planGuard) + '</div>' : '') + '</div>' : '<p class="muted">No plan from last night. Write one tonight and it will be waiting here.</p>') +
    claudeCard(addDays(d, -1), 'Claude on yesterday') +
    '<div class="nav"><div class="in" style="grid-template-columns:1fr 2fr"><button class="btn ghost" data-skip>Later</button><button class="btn" data-go-day disabled>Start the day</button></div></div>';
  const ready = () => { el.querySelector('[data-go-day]').disabled = !feel; };
  el.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { feel = +b.dataset.f; el.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === b)); ready(); });
  el.querySelectorAll('[data-en]').forEach((b) => b.onclick = () => { energy = +b.dataset.en; el.querySelectorAll('[data-en]').forEach((x) => x.classList.toggle('on', +x.dataset.en <= energy)); });
  el.querySelector('[data-go-day]').onclick = () => { en.morning = { feel, energy, at: Date.now() }; touch(en); go({ name: 'home' }, true); toast('Have a focused day'); };
  el.querySelector('[data-skip]').onclick = () => go({ name: 'home', skipMorning: true }, true);
}

/* ---- Chapter (night check-in) ---- */
function Chapter(el) {
  const d = view.date || today(), en = entry(d), i = view.i || 0, ch = CHAPTERS[i];
  const p = i / (CHAPTERS.length - 1);
  sky(0.15 + p * 0.85);
  el.innerHTML =
    '<div class="top"><button class="icon" data-home aria-label="Close">' + ICON.back + '</button><span class="muted small">' + (i + 1) + ' of ' + CHAPTERS.length + '</span></div>' +
    arc(0.1 + p * 0.85) +
    '<h1>' + esc(ch.title) + '</h1>' + (ch.sub ? '<p class="muted">' + esc(ch.sub) + '</p>' : '') +
    '<div id="fields"></div>' +
    '<div class="nav"><div class="in"><button class="btn ghost" data-prev>' + (i ? 'Back' : 'Home') + '</button><button class="btn" data-next>' + (i === CHAPTERS.length - 1 ? 'Finish the day' : 'Next') + '</button></div></div>';
  const box = el.querySelector('#fields');
  const draw = () => {
    box.innerHTML = '';
    ch.fields.forEach((f) => { if (f.show && !f.show(en)) return; const q = document.createElement('div'); q.className = 'q'; FIELD[f.t](q, f, en, draw); box.appendChild(q); });
  };
  draw();
  el.querySelector('[data-home]').onclick = () => go({ name: 'home', skipMorning: true });
  el.querySelector('[data-prev]').onclick = () => i ? go({ name: 'chapter', i: i - 1, date: d }) : go({ name: 'home', skipMorning: true });
  el.querySelector('[data-next]').onclick = () => {
    en.step = Math.max(en.step || 0, i + 1);
    if (i === CHAPTERS.length - 1) { en.done = true; touch(en); syncOne(d); go({ name: 'report', date: d, fresh: true }); }
    else { touch(en); go({ name: 'chapter', i: i + 1, date: d }); }
  };
}

const label = (f) => f.label ? '<span class="label">' + esc(f.label) + (f.hint ? '<span class="hint">' + esc(f.hint) + '</span>' : '') + '</span>' : '';
function chipsHtml(opts, on) { return '<div class="chips">' + opts.map((o) => '<button class="chip' + (on(o) ? ' on' : '') + '" data-o="' + esc(o) + '">' + esc(o) + '</button>').join('') + '</div>'; }
function stepper(val, unit, step) {
  return '<div class="stepper"><button data-d="-1" aria-label="Less">−</button><output>' + fmtNum(val) + ' ' + esc(unit || '') + '</output><button data-d="1" aria-label="More">+</button></div>';
}
const fmtNum = (v) => (Math.round(num(v) * 10) / 10).toString();
function bindStepper(node, getV, setV, step, min) {
  node.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => {
    const v = Math.max(min || 0, Math.round((num(getV()) + step * +b.dataset.d) * 10) / 10);
    setV(v); b.parentNode.querySelector('output').textContent = fmtNum(v) + ' ' + (b.parentNode.dataset.unit || '');
  });
}
function textBox(f, val, ph) {
  return '<div class="tx"><textarea rows="2" placeholder="' + esc(ph || '') + '">' + esc(val || '') + '</textarea>' +
    (('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) ? '<button class="mic" aria-label="Speak">' + ICON.mic + '</button>' : '') + '</div>';
}
function bindText(node, onText) {
  const ta = node.querySelector('textarea'), mic = node.querySelector('.mic');
  ta.oninput = () => onText(ta.value);
  if (!mic) return;
  mic.onclick = () => {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new R(); rec.lang = S.lang; rec.interimResults = false;
    mic.classList.add('live');
    rec.onresult = (ev) => { const t = ev.results[0][0].transcript; ta.value = (ta.value ? ta.value + ' ' : '') + t; onText(ta.value); };
    rec.onend = () => mic.classList.remove('live');
    rec.onerror = () => { mic.classList.remove('live'); toast('Voice not available right now'); };
    try { rec.start(); } catch (e) { mic.classList.remove('live'); }
  };
}

// Field types. Each draws itself into q and writes straight into the entry.
const FIELD = {
  faces(q, f, en, redraw) {
    q.innerHTML = '<div class="faces">' + FACES.map((x, i) => '<button class="face' + (get(en, f.k) === i + 1 ? ' on' : '') + '" data-v="' + (i + 1) + '" aria-label="' + x[1] + '">' + x[0] + '</button>').join('') + '</div>';
    q.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { set(en, f.k, +b.dataset.v); touch(en); redraw(); });
  },
  chips(q, f, en, redraw) {
    const cur = get(en, f.k);
    q.innerHTML = label(f) + chipsHtml(f.opts, (o) => f.one ? cur === o : (cur || []).includes(o));
    q.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => {
      const o = b.dataset.o;
      if (f.one) set(en, f.k, cur === o ? undefined : o);
      else {
        let a = (get(en, f.k) || []).slice();
        a = a.includes(o) ? a.filter((x) => x !== o) : (o === f.none ? [o] : a.filter((x) => x !== f.none).concat(o));
        set(en, f.k, a);
      }
      touch(en); redraw();
    });
  },
  count(q, f, en) {
    q.innerHTML = label(f) + stepper(get(en, f.k), f.unit, f.step);
    q.querySelector('.stepper').dataset.unit = f.unit || '';
    bindStepper(q, () => get(en, f.k), (v) => { set(en, f.k, v); touch(en); }, f.step || 1);
  },
  num(q, f, en) {
    q.innerHTML = label(f) + '<div class="row"><input type="number" inputmode="decimal" step="0.1" style="max-width:140px" value="' + esc(get(en, f.k) == null ? '' : get(en, f.k)) + '"><span class="muted">' + esc(f.unit) + '</span></div>';
    const last = lastValue(f.k, en.date);
    if (last != null) q.insertAdjacentHTML('beforeend', '<p class="muted small">Last time: ' + last + ' ' + esc(f.unit) + '</p>');
    q.querySelector('input').oninput = (ev) => { const v = parseFloat(ev.target.value); set(en, f.k, isNaN(v) ? undefined : v); touch(en); };
  },
  time(q, f, en) {
    q.innerHTML = label(f) + '<input type="time" style="max-width:160px" value="' + esc(get(en, f.k) || '') + '">';
    q.querySelector('input').oninput = (ev) => { set(en, f.k, ev.target.value); touch(en); };
  },
  text(q, f, en) {
    q.innerHTML = label(f) + textBox(f, get(en, f.k), f.ph);
    bindText(q, (v) => { set(en, f.k, v); touch(en); });
  },
  dots(q, f, en, redraw) {
    const cur = num(get(en, f.k));
    q.innerHTML = label(f) + '<div class="dots">' + [1, 2, 3, 4, 5].map((n) => '<button class="dot' + (n <= cur ? ' on' : '') + '" data-v="' + n + '">' + n + '</button>').join('') + '</div>';
    q.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { set(en, f.k, +b.dataset.v); touch(en); redraw(); });
  },
  energy4(q, f, en, redraw) {
    const cur = get(en, f.k) || {};
    const parts = [['m', 'Morning'], ['a', 'Afternoon'], ['e', 'Evening'], ['n', 'Night']];
    q.innerHTML = label(f) + '<div class="e4">' + parts.map(([k, n]) => '<div><div class="part">' + n + '</div><div class="bar">' +
      [1, 2, 3, 4, 5].map((v) => '<button data-p="' + k + '" data-v="' + v + '" class="' + (v <= num(cur[k]) ? 'on' : '') + '" aria-label="' + n + ' ' + v + '"></button>').join('') + '</div></div>').join('') + '</div>';
    q.querySelectorAll('[data-p]').forEach((b) => b.onclick = () => { set(en, f.k + '.' + b.dataset.p, +b.dataset.v); touch(en); redraw(); });
  },
  hours(q, f, en) {
    const h = get(en, f.k) || {};
    const total = () => HOURS.reduce((a, [k]) => a + num(get(en, f.k + '.' + k)), 0);
    const bar = () => '<div class="total">' + HOURS.map(([k, , c]) => '<span style="width:' + (num(get(en, f.k + '.' + k)) / 24 * 100) + '%;background:' + c + '"></span>').join('') + '</div><p class="muted small" data-tot>' + fmtNum(total()) + ' of 24 hours</p>';
    q.innerHTML = label(f) + '<div class="hours">' + HOURS.map(([k, n, c]) => '<span class="name"><i class="sw" style="background:' + c + '"></i>' + esc(n) + '</span><div data-k="' + k + '">' + stepper(h[k], 'h', 0.5) + '</div>').join('') + '</div><div data-bar>' + bar() + '</div>';
    q.querySelectorAll('[data-k]').forEach((w) => {
      w.querySelector('.stepper').dataset.unit = 'h';
      bindStepper(w, () => get(en, f.k + '.' + w.dataset.k), (v) => { set(en, f.k + '.' + w.dataset.k, v); touch(en); q.querySelector('[data-bar]').innerHTML = bar(); }, 0.5);
    });
  },
  meals(q, f, en, redraw) {
    q.innerHTML = label(f) + MEALS.map(([k, n]) => '<div class="meal" data-m="' + k + '"><span class="muted" style="padding-top:7px">' + n + '</span>' +
      chipsHtml(MEAL_KIND, (o) => get(en, 'body.meals.' + k + '.kind') === o) +
      '<input type="text" placeholder="What did you eat?" value="' + esc(get(en, 'body.meals.' + k + '.what') || '') + '"></div>').join('');
    q.querySelectorAll('[data-m]').forEach((m) => {
      const k = m.dataset.m;
      m.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => { const cur = get(en, 'body.meals.' + k + '.kind'); set(en, 'body.meals.' + k + '.kind', cur === b.dataset.o ? undefined : b.dataset.o); touch(en); redraw(); });
      m.querySelector('input').oninput = (ev) => { set(en, 'body.meals.' + k + '.what', ev.target.value); touch(en); };
    });
  },
  studyrows(q, f, en, redraw) {
    const rows = get(en, f.k) || [{}];
    if (!get(en, f.k)) set(en, f.k, rows);
    q.innerHTML = label(f) + rows.map((r, i) => '<div class="sub" data-r="' + i + '"><input type="text" data-f="subject" placeholder="Subject, e.g. Pharmacology" value="' + esc(r.subject || '') + '">' +
      '<div class="pair"><input type="text" data-f="source" placeholder="From: book, video, PDF" value="' + esc(r.source || '') + '"><input type="text" data-f="amount" placeholder="How much: 2 chapters, 40 pages" value="' + esc(r.amount || '') + '"></div></div>').join('') +
      '<button class="link" data-add>+ Add another subject</button>';
    q.querySelectorAll('[data-r] input').forEach((inp) => inp.oninput = () => { rows[+inp.closest('[data-r]').dataset.r][inp.dataset.f] = inp.value; touch(en); });
    q.querySelector('[data-add]').onclick = () => { rows.push({}); touch(en); redraw(); };
  },
  people(q, f, en, redraw) {
    const cur = get(en, f.k) || [];
    q.innerHTML = label(f) + chipsHtml(S.people.concat(['No one']), (o) => cur.includes(o)) +
      '<div class="row" style="margin-top:8px"><input type="text" placeholder="Add a name"><button class="link" data-add style="white-space:nowrap">Add</button></div>';
    q.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => {
      const o = b.dataset.o; let a = cur.slice();
      a = a.includes(o) ? a.filter((x) => x !== o) : (o === 'No one' ? [o] : a.filter((x) => x !== 'No one').concat(o));
      set(en, f.k, a); touch(en); redraw();
    });
    q.querySelector('[data-add]').onclick = () => {
      const v = q.querySelector('input').value.trim(); if (!v) return;
      if (!S.people.includes(v)) { S.people.push(v); saveSettings(); }
      set(en, f.k, cur.filter((x) => x !== 'No one').concat(v)); touch(en); redraw();
    };
  },
  good3(q, f, en) {
    const g = get(en, f.k) || [{}, {}, {}];
    if (!get(en, f.k)) set(en, f.k, g);
    q.innerHTML = label(f) + g.map((x, i) => '<div class="sub" data-g="' + i + '"><input type="text" data-f="what" placeholder="' + (i + 1) + '. What went well" value="' + esc(x.what || '') + '"><input type="text" data-f="why" placeholder="Why it happened" value="' + esc(x.why || '') + '"></div>').join('');
    q.querySelectorAll('[data-g] input').forEach((inp) => inp.oninput = () => { g[+inp.closest('[data-g]').dataset.g][inp.dataset.f] = inp.value; touch(en); });
  },
  goals(q, f, en) {
    const g = get(en, f.k) || [{}, {}, {}];
    if (!get(en, f.k)) set(en, f.k, g);
    q.innerHTML = g.map((x, i) => '<div class="goal" data-g="' + i + '"><div class="n">Goal ' + (i + 1) + (i === 0 ? ', the most important' : '') + '</div>' +
      '<input type="text" data-f="what" placeholder="' + ['Finish Pharmacology chapter 5', 'Walk 30 minutes', 'Sleep by 11'][i] + '" value="' + esc(x.what || '') + '">' +
      '<div class="pair"><input type="time" data-f="when" value="' + esc(x.when || '') + '"><input type="text" data-f="where" placeholder="Where" value="' + esc(x.where || '') + '"></div>' +
      '<div class="preview">' + esc(ifThen(x)) + '</div></div>').join('');
    q.querySelectorAll('[data-g] input').forEach((inp) => inp.oninput = () => {
      const box = inp.closest('[data-g]'), x = g[+box.dataset.g]; x[inp.dataset.f] = inp.value; touch(en);
      box.querySelector('.preview').textContent = ifThen(x);
    });
  },
};
function lastValue(path, before) {
  const ds = Object.keys(E).filter((d) => d < before).sort().reverse();
  for (const d of ds) { const v = get(E[d], path); if (v != null && v !== '') return v; }
  return null;
}

/* ---- Report ---- */
function Report(el) {
  const d = view.date || today(), en = E[d];
  if (!en) return go({ name: 'home' }, true);
  sky(1);
  const r = report(en);
  const C = 2 * Math.PI * 40;
  const ring = '<svg class="ring" viewBox="0 0 96 96"><circle class="bg" cx="48" cy="48" r="40"/><circle class="fg" cx="48" cy="48" r="40" stroke-dasharray="' + (C * r.score / 100).toFixed(1) + ' ' + C.toFixed(1) + '"/><text x="48" y="48">' + r.score + '</text></svg>';
  const tot = r.hours.reduce((a, x) => a + x[1], 0);
  let acc = 0;
  const donut = tot ? '<svg viewBox="0 0 42 42">' + r.hours.map(([n, v, c]) => { const s = '<circle cx="21" cy="21" r="15.9" fill="none" stroke="' + c + '" stroke-width="6" stroke-dasharray="' + (v / tot * 100).toFixed(2) + ' ' + (100 - v / tot * 100).toFixed(2) + '" stroke-dashoffset="' + (25 - acc).toFixed(2) + '"/>'; acc += v / tot * 100; return s; }).join('') + '</svg>' : '';
  const verdict = r.score >= 80 ? 'A strong day.' : r.score >= 60 ? 'A decent day with room to grow.' : r.score >= 40 ? 'An uneven day. Tomorrow can be better.' : 'A hard day. One small change tomorrow is enough.';
  el.innerHTML =
    '<div class="top"><button class="icon" data-home aria-label="Home">' + ICON.back + '</button><span class="muted small">' + esc(nice(d)) + '</span></div>' +
    '<h1>' + (view.fresh ? 'Day complete' : 'Day report') + '</h1>' +
    '<div class="card score">' + ring + '<div><p style="font-weight:600">' + verdict + '</p>' +
    (r.plan[1] ? '<p class="muted small">Plan: ' + r.plan[0] + ' of ' + r.plan[1] + ' goals done</p>' : '') +
    '<p class="muted small">Mood ' + (get(en, 'mood.feel') ? FACES[get(en, 'mood.feel') - 1][0] : '–') + ' ' + esc(get(en, 'mood.word') || '') + '</p></div></div>' +
    (tot ? '<h2>Where your time went</h2><div class="card donut">' + donut + '<div class="legend">' + r.hours.sort((a, b) => b[1] - a[1]).map(([n, v, c]) => '<span><i class="sw" style="background:' + c + '"></i>' + esc(n) + ': ' + fmtNum(v) + ' h</span>').join('') + '</div></div>' : '') +
    (r.right.length ? '<h2>What you did right</h2><div class="card"><ul class="list good">' + r.right.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
    (r.wrong.length ? '<h2>What went wrong</h2><div class="card"><ul class="list bad">' + r.wrong.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
    '<h2>Do this instead</h2><div class="card"><div class="swap">' + esc(r.swap) + '</div>' +
    (r.swaps.length > 1 ? '<p class="muted small" style="margin-top:8px">Also: ' + r.swaps.slice(1, 3).map(esc).join(' ') + '</p>' : '') + '</div>' +
    (r.cmp.length ? '<h2>Against your last 7 days</h2><div class="card cmp"><span class="h"></span><span class="h">Today</span><span class="h">Average</span>' +
      r.cmp.map(([n, t, a, dir]) => { const better = (t - a) * dir > 0.05, worse = (t - a) * dir < -0.05; return '<span>' + n + '</span><span class="' + (better ? 'up' : worse ? 'down' : '') + '">' + fmtNum(t) + (better ? ' ↑' : worse ? ' ↓' : '') + '</span><span class="muted">' + fmtNum(a) + '</span>'; }).join('') + '</div>' : '') +
    (A[d] ? claudeCard(d, 'Claude\'s analysis') : '<p class="muted small">' + (S.driveUrl ? 'Claude reads this tonight. The deeper analysis shows here and on tomorrow\'s morning screen.' : 'Link Google Drive in Settings so Claude can analyse your days.') + '</p>') +
    '<div class="nav"><div class="in"><button class="btn ghost" data-edit>Edit</button><button class="btn" data-home2>Done</button></div></div>';
  el.querySelector('[data-home]').onclick = el.querySelector('[data-home2]').onclick = () => go({ name: 'home', skipMorning: true });
  el.querySelector('[data-edit]').onclick = () => go({ name: 'chapter', i: 0, date: d });
}

/* ---- History and trends ---- */
function History(el) {
  sky(0.5);
  const ds = Object.keys(E).filter((d) => E[d].done).sort().reverse();
  const last = ds.slice(0, 30).reverse();
  const spark = (name, f, unit) => {
    const pts = last.map((d) => f(E[d])).map((v, i) => [i, v]).filter((x) => x[1] != null && x[1] !== 0 && !isNaN(x[1]));
    if (pts.length < 2) return '';
    const vs = pts.map((x) => x[1]), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1, n = Math.max(1, last.length - 1);
    const poly = pts.map(([i, v]) => (i / n * 300).toFixed(1) + ',' + (50 - (v - lo) / span * 44).toFixed(1)).join(' ');
    return '<div class="card"><div class="spread"><b>' + name + '</b><span class="muted small">' + fmtNum(vs[0]) + ' → ' + fmtNum(vs[vs.length - 1]) + ' ' + unit + '</span></div><svg class="spark" viewBox="0 0 300 56" preserveAspectRatio="none"><line class="base" x1="0" y1="53" x2="300" y2="53"/><polyline points="' + poly + '"/></svg></div>';
  };
  el.innerHTML =
    '<div class="top"><button class="icon" data-home aria-label="Home">' + ICON.back + '</button><span class="muted small">' + ds.length + ' days written</span></div>' +
    '<h1>Your days</h1>' +
    (ds.length < 2 ? '<p class="muted">Trends appear after two days.</p>' : '') +
    spark('Day score', (e) => report(e).score, '') +
    spark('Study', (e) => num(get(e, 'study.hours')), 'h') +
    spark('Screen time', (e) => num(get(e, 'phone.screen')), 'h') +
    spark('Weight', (e) => get(e, 'body.weight'), 'kg') +
    spark('Mood', (e) => num(get(e, 'mood.feel')), '/5') +
    (ds.length ? '<h2>Every day</h2><div class="card hist">' + ds.map((d) => { const e = E[d]; return '<button data-report="' + d + '"><span>' + (get(e, 'mood.feel') ? FACES[get(e, 'mood.feel') - 1][0] : '·') + '</span><span>' + esc(nice(d, { weekday: 'short', day: 'numeric', month: 'short' })) + '</span><span class="muted small">' + fmtNum(get(e, 'study.hours')) + ' h study</span><b>' + report(e).score + '</b></button>'; }).join('') + '</div>' : '');
  bindCommon(el);
  el.querySelector('[data-home]').onclick = () => go({ name: 'home', skipMorning: true });
}

/* ---- Settings ---- */
function Settings(el) {
  sky(0.6);
  el.innerHTML =
    '<div class="top"><button class="icon" data-home aria-label="Home">' + ICON.back + '</button><span class="muted small">Dinacharya ' + VERSION + '</span></div>' +
    '<h1>Settings</h1>' +
    '<h2>Google Drive</h2><div class="card"><p class="small muted">Every finished day is copied to your Drive: one row in the Dinacharya Journal Data sheet and one file per day. Claude reads the sheet each night.</p>' +
    '<label class="small">Drive link (the web app URL from Apps Script)</label><input type="url" id="url" placeholder="https://script.google.com/macros/s/.../exec" value="' + esc(S.driveUrl) + '">' +
    '<div class="pair" style="margin-top:10px"><button class="btn ghost" id="test">Check link</button><button class="btn ghost" id="syncnow">Save all now</button></div>' +
    '<button class="btn ghost" id="restore" style="margin-top:8px">Restore from Drive</button></div>' +
    '<h2>Targets</h2><div class="card">' +
    '<div class="spread"><span>Study per day</span><div data-t="studyTarget" data-unit="h">' + stepper(S.studyTarget, 'h') + '</div></div>' +
    '<div class="spread" style="margin-top:8px"><span>Screen time limit</span><div data-t="screenTarget" data-unit="h">' + stepper(S.screenTarget, 'h') + '</div></div>' +
    '<div class="spread" style="margin-top:8px"><span>Water</span><div data-t="waterTarget" data-unit="glasses">' + stepper(S.waterTarget, 'glasses') + '</div></div></div>' +
    '<h2>You</h2><div class="card"><label class="small">Name on the greeting</label><input type="text" id="name" value="' + esc(S.name) + '">' +
    '<p class="small" style="margin-top:12px">Voice typing language</p>' + chipsHtml(['English', 'Hindi'], (o) => (o === 'Hindi') === (S.lang === 'hi-IN')) + '</div>' +
    '<h2>Backup file</h2><div class="card"><div class="pair"><button class="btn ghost" id="export">Download backup</button><button class="btn ghost" id="import">Load backup</button></div><input type="file" id="file" accept="application/json" hidden></div>';
  el.querySelector('[data-home]').onclick = () => go({ name: 'home', skipMorning: true });
  const url = el.querySelector('#url');
  url.onchange = () => { S.driveUrl = url.value.trim(); saveSettings(); };
  el.querySelector('#name').oninput = (ev) => { S.name = ev.target.value || DEFAULTS.name; saveSettings(); };
  el.querySelectorAll('[data-t]').forEach((w) => { w.querySelector('.stepper').dataset.unit = w.dataset.unit; bindStepper(w, () => S[w.dataset.t], (v) => { S[w.dataset.t] = v; saveSettings(); }, w.dataset.t === 'studyTarget' || w.dataset.t === 'screenTarget' ? 0.5 : 1); });
  el.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => { S.lang = b.dataset.o === 'Hindi' ? 'hi-IN' : 'en-IN'; saveSettings(); render(); });
  el.querySelector('#test').onclick = async () => { S.driveUrl = url.value.trim(); saveSettings(); try { const j = await api('ping'); toast('Linked to Drive. ' + (j.days || 0) + ' days saved there.'); } catch (e) { toast('Not linked: ' + e.message); } };
  el.querySelector('#syncnow').onclick = async () => { Object.values(E).forEach((e) => { e.syncedAt = 0; }); await syncAll(); toast(syncState || 'Done'); };
  el.querySelector('#restore').onclick = restoreFromDrive;
  el.querySelector('#export').onclick = () => {
    const blob = new Blob([JSON.stringify({ app: 'dinacharya', version: VERSION, exportedAt: new Date().toISOString(), settings: S, entries: E }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'dinacharya-backup-' + today() + '.json'; a.click();
  };
  const file = el.querySelector('#file');
  el.querySelector('#import').onclick = () => file.click();
  file.onchange = async () => {
    try {
      const j = JSON.parse(await file.files[0].text()); let n = 0;
      Object.values(j.entries || {}).forEach((x) => { if (!E[x.date] || (x.updatedAt || 0) > (E[x.date].updatedAt || 0)) { E[x.date] = x; n++; } });
      saveEntries(); toast('Loaded ' + n + ' days');
    } catch (e) { toast('That file is not a Dinacharya backup'); }
  };
}

/* ========== 6. Helpers and start-up ========== */
function bindCommon(el) {
  el.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => go({ name: b.dataset.go }));
  el.querySelectorAll('[data-report]').forEach((b) => b.onclick = () => go({ name: 'report', date: b.dataset.report }));
  const s = el.querySelector('[data-start]');
  if (s) s.onclick = () => { const en = entry(today()); go({ name: 'chapter', i: Math.min(en.step || 0, CHAPTERS.length - 1), date: today() }); };
}
let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

// One-tap linking: the Apps Script page opens the app with #connect=<web app URL>.
(function connectFromLink() {
  const m = location.hash.match(/connect=([^&]+)/);
  if (!m) return;
  const u = decodeURIComponent(m[1]);
  if (/^https:\/\/script\.google(usercontent)?\.com\//.test(u)) { S.driveUrl = u; saveSettings(); setTimeout(() => toast('Google Drive linked'), 300); }
  history.replaceState(null, '', location.pathname);
})();

go({ name: 'home' }, true);
addEventListener('online', syncAll);
syncAll().then((fresh) => { if (fresh && view.name === 'home') render(); });
