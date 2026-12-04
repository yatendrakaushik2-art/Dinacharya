/*
 * Dinacharya 5.1.0: a daily journal.
 *
 * Since 5.0 the app opens on one blank page (Write). Notes typed there are kept with the time and hidden at once.
 * Everything else sits behind a PIN. At night Claude turns the notes into the full day (see README, "Quick notes").
 *
 * The look of every page (scene, colours, lines, questions, the temple) is in art.js, loaded before this file.
 *
 * Sections
 *   1. Content you may want to change: chapters and questions, time categories, virtues, life areas, swaps.
 *   2. Storage: entries live on the phone (localStorage) and are copied to Google Drive.
 *   3. Drive sync: talks to the Apps Script web app in apps-script/Code.gs.
 *   4. Day report: score, where time went, right and wrong, the swap, repeats, and the week, month and year review.
 *   5. Screens: home, morning, chapter, report, history and review, settings, compass, urge to scroll, the 2-minute day.
 *   6. Small UI helpers and start-up.
 *
 * Data model: see README.md, "Data model".
 */
'use strict';

/* ========== 1. Content ========== */

const VERSION = '5.1.0';

const FACES = [['😞', 'Very low'], ['🙁', 'Low'], ['😐', 'Okay'], ['🙂', 'Good'], ['😄', 'Great']];

// Hours: where the day went. Colours are fixed so the pie reads the same every day.
const HOURS = [
  ['study', 'Study', '#c8642d'],
  ['sleep', 'Sleep', '#6b7fa8'],
  ['phone', 'Phone, random', '#b9473a'],
  ['watch', 'Movies, series, reels', '#a2526b'],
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

// Naming a feeling in two taps: the family first, then the exact word.
const CORE = {
  Happy: ['Joyful', 'Proud', 'Grateful', 'Hopeful', 'Motivated', 'Content'],
  Calm: ['Peaceful', 'Relieved', 'Focused', 'Steady'],
  Sad: ['Low', 'Lonely', 'Hurt', 'Disappointed', 'Missing someone', 'Hopeless'],
  Angry: ['Irritated', 'Frustrated', 'Resentful', 'Jealous', 'Bitter'],
  Afraid: ['Anxious', 'Worried', 'Insecure', 'Overwhelmed', 'Restless'],
  Ashamed: ['Guilty', 'Embarrassed', 'Regretful', 'Small'],
  Tired: ['Drained', 'Bored', 'Sleepy', 'Numb', 'Lazy'],
};
// The seven the Character page asks about every night: key, name, what keeping it looks like.
const VIRTUES = [
  ['truth', 'Truthful', 'No lie, no excuse'],
  ['patience', 'Patient', 'No anger, no harsh word'],
  ['discipline', 'Disciplined', 'Did what I had planned'],
  ['kind', 'Kind', 'Helped someone or spoke gently'],
  ['family', 'There for family', 'Gave them time and full attention'],
  ['control', 'Self-controlled', 'Eyes, tongue and phone'],
  ['grateful', 'Grateful', 'Noticed what I already have'],
];
// Life areas for the compass (S.goals) and for "which goal did today move". Key, name, sign, what to write.
const AREAS = [
  ['career', 'Career', '🩺', 'The work I want to be doing'],
  ['health', 'Health', '💪', 'The body and energy I want'],
  ['family', 'Family', '🏡', 'What my family should be able to say about me'],
  ['character', 'Character', '🪷', 'The kind of person I am becoming'],
  ['money', 'Money', '🪙', 'Enough for what, and by when'],
  ['spirit', 'Spirit', '🪔', 'My prayer and my peace'],
];
const TRIGGERS = ['Bored', 'Tired', 'After a meal', 'In bed', 'Avoiding a hard task', 'Lonely', 'A notification', 'Just habit'];
const WHYNOT = ['Phone', 'Tired', 'Plan was too big', 'Forgot', 'Something came up', 'Did not feel like it'];

/* Small readers over an entry. Every duration in the app is typed as hours and minutes.
   Keys that existed in 1.x keep their unit (study.hours, phone.screen and time.hours.* are decimal hours;
   the rest are minutes), so the Drive sheet columns and old days keep working. */
const num = (x) => (typeof x === 'number' && !isNaN(x) ? x : 0);
const hm = (min) => { min = Math.round(num(min)); const h = Math.floor(min / 60), m = min % 60; return ((h ? h + ' h ' : '') + (m || !h ? m + ' min' : '')).trim(); };
const h2m = (h) => Math.round(num(h) * 60);
const m2h = (m) => Math.round(num(m) / 60 * 1000) / 1000;
const diffMin = (from, to) => {
  if (!from || !to) return 0;
  const t = (x) => +x.slice(0, 2) * 60 + +x.slice(3, 5);
  return (t(to) - t(from) + 1440) % 1440;
};
const nightMin = (e) => diffMin(get(e, 'time.bed'), get(e, 'time.wake'));
const napsMin = (e) => (get(e, 'time.naps') || []).reduce((a, r) => a + diffMin(r.from, r.to), 0);
const mealJunk = (e) => MEALS.some(([k]) => get(e, 'body.meals.' + k + '.kind') === 'Junk');
const hasJunk = (e) => mealJunk(e) || (get(e, 'body.bites') || []).some((b) => b.what && b.kind && b.kind !== 'Home');
const exercised = (e) => { const x = get(e, 'body.exercise') || []; return x.length && !x.includes('None'); };
const prayed = (e) => (get(e, 'reflect.prayer') || []).filter((x) => x !== 'Not today').length > 0;
const studyTot = (e) => (get(e, 'study.rows') || []).reduce((a, r) => ({ min: a.min + num(r.min), pages: a.pages + num(r.pages), qs: a.qs + num(r.qs), correct: a.correct + num(r.correct), video: a.video + (r.kind === 'Video' ? num(r.min) : 0) }), { min: 0, pages: 0, qs: 0, correct: 0, video: 0 });
const moneyTot = (e) => (get(e, 'money.items') || []).reduce((a, r) => ({ all: a.all + num(r.amt), skip: a.skip + (r.need === 'Could skip' ? num(r.amt) : 0) }), { all: 0, skip: 0 });
const angerRows = (e) => (get(e, 'anger.any') === 'Yes' ? (get(e, 'anger.rows') || []).filter((r) => r.who || r.trigger || r.times) : []);
const urgeActed = (e) => get(e, 'urge.any') === 'Acted on it';
const lieMin = (e) => { const m = diffMin(get(e, 'time.wake'), get(e, 'time.outBed')); return m <= 360 ? m : 0; };
const sunday = (e) => new Date(e.date + 'T12:00:00').getDay() === 0;
const hhmm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
const pulls = (e) => (get(e, 'phone.urges') || []).filter((u) => u.did);
const rode = (e) => pulls(e).filter((u) => u.did === 'Rode it out').length;
const notesOf = (e) => ((e && e.notes) || []).filter((n) => n && n.text);
const words = (e) => ((get(e, 'diary.text') || '') + ' ' + notesOf(e).map((n) => n.text).join(' ')).trim().split(/\s+/).filter(Boolean).length;
// Has this answer anything in it? Empty rows, empty goal cards and zero counters do not count.
const filled = (v) => v != null && v !== '' && v !== 0 && v !== false && (typeof v !== 'object' || Object.values(v).some(filled));

// The night check-in. Each chapter is one page with its own scene, colours, line and question (art.js).
// Field types are drawn in section 5 (FIELD). Every chapter can also be opened alone from Home ("Today's pages").
const CHAPTERS = [
  { id: 'mood', em: '🌤', short: 'Mood', title: 'How are you feeling?', sub: 'Right now. No right answer.', fields: [
    { k: 'mood.feel', t: 'faces' },
    { k: 'mood.word', t: 'wheel', label: 'Name the feeling', hint: 'the family first, then the exact word' },
    { k: 'mood.ache', t: 'chips', label: 'Any body ache right now?', none: 'None', opts: ['None', 'Head', 'Neck', 'Back', 'Shoulders', 'Legs', 'Eyes', 'Stomach'] },
    { k: 'mood.stress', t: 'dots', label: 'Stress today', hint: '1 none, 5 very high' },
    { k: 'mood.stressWhy', t: 'text', label: 'What caused the stress?', show: (e) => num(get(e, 'mood.stress')) >= 3 },
  ] },
  { id: 'sleep', em: '🌙', short: 'Sleep', title: 'Sleep and waking', sub: 'Last night, and any sleep in the day.', fields: [
    { k: 'time.lastPhone', t: 'time', label: 'Put the phone down at' },
    { k: 'time.bed', t: 'time', label: 'Slept last night at', redraw: true },
    { k: 'time.latency', t: 'dur', label: 'Took how long to fall asleep' },
    { k: 'time.wakeups', t: 'count', label: 'Woke up in between', unit: 'times', step: 1 },
    { k: 'time.wake', t: 'time', label: 'Woke up at', redraw: true },
    { k: 'time.outBed', t: 'time', label: 'Got out of bed at', redraw: true },
    { t: 'info', text: (e) => [nightMin(e) && 'Night sleep: ' + hm(nightMin(e)), lieMin(e) >= 10 && 'Lay in bed after waking: ' + hm(lieMin(e))].filter(Boolean).join('. ') },
    { k: 'time.sleepQ', t: 'dots', label: 'How was the sleep?', hint: '1 poor, 5 deep' },
    { k: 'time.sleepBad', t: 'chips', label: 'What spoiled it?', none: 'Nothing', show: (e) => { const q = num(get(e, 'time.sleepQ')); return q > 0 && q <= 3; },
      opts: ['Nothing', 'Phone in bed', 'Slept late', 'Woke in between', 'Heavy dinner', 'Tea or coffee late', 'Thoughts', 'Noise'] },
    { k: 'time.naps', t: 'rows', label: 'Sleep during the day', hint: 'each time, from when to when', add: 'Add a sleep', cols: [
      { f: 'part', t: 'one', opts: ['Morning', 'Afternoon', 'Evening'] },
      { f: 'from', t: 'time', label: 'From', half: true }, { f: 'to', t: 'time', label: 'To', half: true },
    ], sum: (rows) => { const m = rows.reduce((a, r) => a + diffMin(r.from, r.to), 0); return m ? 'Day sleep: ' + hm(m) : ''; } },
    { k: 'time.firstPhone', t: 'time', label: 'First picked up the phone at' },
    { k: 'time.afterWake', t: 'chips', label: 'First things after waking', opts: ['Phone', 'Water', 'Prayer', 'Bath', 'Study', 'Walk', 'Tea or coffee', 'Slept again'] },
    { k: 'time.energy', t: 'energy4', label: 'Energy through the day', hint: 'low bar = felt tired' },
  ] },
  { id: 'body', em: '🍛', short: 'Food', title: 'Body and food', fields: [
    { k: 'body.meals', t: 'meals', label: 'What did you eat?', hint: 'what and how much' },
    { k: 'body.bites', t: 'rows', label: 'Anything in between?', hint: 'biscuits, namkeen, sweets, cold drinks', add: 'Add an item', cols: [
      { f: 'what', t: 'text', ph: 'What, by name: Parle-G, bhujia', half: true }, { f: 'qty', t: 'text', ph: 'How much: 4 biscuits', half: true },
      { f: 'at', t: 'time', label: 'Around', half: true }, { f: 'kind', t: 'one', label: 'From', opts: ['Home', 'Packet', 'Outside', 'Ordered'] },
    ] },
    { k: 'body.junkWhat', t: 'text', label: 'What junk was it?', show: mealJunk, ph: 'e.g. samosa, cold drink' },
    { k: 'body.junkFeel', t: 'chips', one: true, label: 'How did you feel after the junk?', show: hasJunk, opts: ['Felt guilty', 'It was fine', 'Worth it'] },
    { k: 'body.water', t: 'count', label: 'Water', unit: 'glasses', step: 1 },
    { k: 'body.coffee', t: 'count', label: 'Coffee or tea', unit: 'cups', step: 1 },
    { k: 'body.lastTea', t: 'time', label: 'Last tea or coffee at' },
    { k: 'body.bath', t: 'chips', label: 'Bath', none: 'No bath', opts: ['Morning', 'Afternoon', 'Evening', 'No bath'] },
    { k: 'body.bathMin', t: 'dur', label: 'Bath took', show: (e) => { const b = get(e, 'body.bath') || []; return b.length && !b.includes('No bath'); } },
    { k: 'body.exercise', t: 'chips', label: 'Exercise', none: 'None', opts: ['None', 'Walk', 'Gym', 'Home workout', 'Yoga', 'Sport'] },
    { k: 'body.exWhat', t: 'text', label: 'What exactly did you do?', show: exercised, ph: 'In your words: 20 push-ups, 2 km walk ...' },
    { k: 'body.exMin', t: 'dur', label: 'Exercise time', show: exercised },
    { k: 'body.routine', t: 'chips', one: true, label: 'Did your full routine?', show: exercised, opts: ['Yes', 'Part of it', 'No'] },
    { k: 'body.sun', t: 'dur', label: 'Sunlight and open air' },
    { k: 'body.weight', t: 'num', label: 'Weight today', unit: 'kg' },
  ] },
  { id: 'study', em: '📚', short: 'Study', title: 'Study and deep work', sub: 'One card for each sitting. Study, work or a skill: whatever moves your goals.', fields: [
    { k: 'study.rows', t: 'rows', start: true, label: 'What did you work on?', add: 'Add another', cols: [
      { f: 'subject', t: 'text', ph: 'Subject and topic, e.g. Pharmacology, ANS' },
      { f: 'kind', t: 'one', opts: ['Video', 'Book', 'PDF', 'Notes', 'MCQs', 'Revision', 'Work', 'Skill'] },
      { f: 'source', t: 'text', ph: 'From: which book, PDF, video or app' },
      { f: 'min', t: 'dur', label: 'Time spent' },
      { f: 'pages', t: 'num', label: 'Pages done', ph: '0', half: true }, { f: 'qs', t: 'num', label: 'Questions done', ph: '0', half: true },
      { f: 'correct', t: 'num', label: 'Correct', ph: '0', half: true }, { f: 'at', t: 'time', label: 'Started at', half: true },
      { f: 'errors', t: 'many', label: 'The wrong answers were mostly', opts: ['Did not know', 'Forgot', 'Misread', 'Silly mistake'] },
      { f: 'weak', t: 'text', ph: 'Weakest topic in this sitting' },
      { f: 'place', t: 'one', label: 'Where', opts: ['Desk', 'Bed', 'Library', 'Elsewhere'] },
      { f: 'phoneAt', t: 'one', label: 'The phone was', opts: ['In another room', 'On the desk', 'In my hand'] },
      { f: 'amount', t: 'text', ph: 'Anything else: chapters, video name' },
    ], sum: (rows, en) => {
      const t = studyTot(en);
      if (t.min) { set(en, 'study.hours', m2h(t.min)); setDurDom('study.hours', t.min); }
      return [t.min && 'Adds up to ' + hm(t.min), t.pages && t.pages + ' pages', t.qs && t.qs + ' questions' + (t.correct ? ' (' + Math.round(t.correct / t.qs * 100) + '% correct)' : '')].filter(Boolean).join(', ');
    } },
    { k: 'study.hours', t: 'dur', as: 'h', label: 'Deep work, total', hint: 'filled from the cards, or type it' },
    { k: 'study.focus', t: 'dots', label: 'How deep was the focus?', hint: '1 shallow, 5 deep' },
    { k: 'study.picks', t: 'count', label: 'Picked up the phone while working', unit: 'times', step: 1 },
    { k: 'study.other', t: 'text', label: 'Anything else you did for your goals' },
  ] },
  { id: 'phone', em: '⏳', short: 'Phone', title: 'Phone', sub: 'Open Digital Wellbeing and copy the real numbers.', fields: [
    { k: 'phone.screen', t: 'dur', as: 'h', label: 'Total screen time' },
    { k: 'phone.unlocks', t: 'count', label: 'Unlocks', unit: 'times', step: 10 },
    { k: 'phone.apps', t: 'apps', label: 'Time on each app' },
    { k: 'phone.watchMin', t: 'dur', label: 'Movies, series, reels, shorts' },
    { k: 'phone.watchWhat', t: 'text', label: 'What did you watch?', ph: 'Name it. Leave blank if nothing.' },
    { k: 'phone.updates', t: 'dur', label: 'Checking news and updates' },
    { k: 'phone.urges', t: 'rows', label: 'Each pull to scroll', hint: 'the wave button on Home adds these as they happen', add: 'Add a pull', cols: [
      { f: 'at', t: 'time', label: 'Around', half: true }, { f: 'app', t: 'text', ph: 'Which app', list: 'apps', half: true },
      { f: 'trigger', t: 'many', label: 'What was going on', opts: TRIGGERS },
      { f: 'did', t: 'one', opts: ['Rode it out', 'Opened it'] },
      { f: 'min', t: 'dur', label: 'If opened, time lost' },
    ], sum: (rows) => { const d = rows.filter((r) => r.did); return d.length ? 'Rode out ' + d.filter((r) => r.did === 'Rode it out').length + ' of ' + d.length : ''; } },
    { k: 'phone.insta', t: 'chips', one: true, label: 'Instagram', opts: ['Not installed', 'Reinstalled it', 'Deleted it again'] },
    { k: 'phone.newApp', t: 'text', label: 'Downloaded a useless app?', ph: 'Name it, or leave blank' },
  ] },
  { id: 'people', em: '✨', short: 'People', title: 'People and temper', fields: [
    { k: 'people.talks', t: 'rows', label: 'Who did you talk to?', hint: 'tap a name, then how many times', quick: () => S.people, quickKey: 'who', add: 'Add a person', cols: [
      { f: 'who', t: 'text', ph: 'Name', list: 'people', half: true }, { f: 'times', t: 'num', ph: 'How many times', half: true },
      { f: 'how', t: 'many', opts: ['Call', 'In person', 'Chat'] },
      { f: 'felt', t: 'one', label: 'How was it', opts: ['Warm', 'Normal', 'Tense'] },
      { f: 'min', t: 'dur', label: 'About how long in all' },
    ] },
    { k: 'people.family', t: 'dur', label: 'Time with family, phone away' },
    { k: 'anger.any', t: 'chips', one: true, label: 'Did you get angry or shout at anyone?', opts: ['No', 'Yes'] },
    { k: 'anger.rows', t: 'rows', start: true, show: (e) => get(e, 'anger.any') === 'Yes', label: 'Each time, honestly', add: 'Add another time', cols: [
      { f: 'who', t: 'text', ph: 'With whom', list: 'people', half: true }, { f: 'times', t: 'num', ph: 'Shouted how many times', half: true },
      { f: 'how', t: 'one', opts: ['On phone', 'Face to face', 'On chat'] },
      { f: 'trigger', t: 'long', label: 'What happened just before?', ph: 'The exact moment' },
      { f: 'state', t: 'many', label: 'What were you already feeling?', opts: ['Stressed', 'Tired', 'Hungry', 'Sleepy', 'Guilty about study', 'Interrupted', 'Not listened to', 'No real reason'] },
      { f: 'fair', t: 'one', label: 'Was the anger fair to that person?', opts: ['Yes', 'Partly', 'No'] },
      { f: 'next', t: 'long', label: 'What should you have done?', ph: 'Next time I will ...' },
    ] },
  ] },
  { id: 'out', em: '🪙', short: 'Outside, money', title: 'Outside and money', fields: [
    { k: 'time.outside', t: 'chips', one: true, label: 'Went outside today?', opts: ['Yes', 'No'] },
    { k: 'out.trips', t: 'rows', start: true, show: (e) => get(e, 'time.outside') === 'Yes', label: 'Each outing', add: 'Add another outing', cols: [
      { f: 'where', t: 'text', ph: 'Where', half: true }, { f: 'with', t: 'text', ph: 'With whom', list: 'people', half: true },
      { f: 'did', t: 'text', ph: 'What did you do there' },
      { f: 'ate', t: 'text', ph: 'Ate or ordered there: what, how much' },
      { f: 'min', t: 'dur', label: 'Time away' },
    ] },
    { k: 'money.items', t: 'rows', label: 'Money spent today', hint: 'shops, online orders, food: every rupee', add: 'Add a spend', cols: [
      { f: 'what', t: 'text', ph: 'On what, from where', half: true }, { f: 'amt', t: 'num', ph: '₹ amount', half: true },
      { f: 'kind', t: 'one', opts: ['Food', 'Online order', 'Travel', 'Study', 'Home', 'Other'] },
      { f: 'need', t: 'one', label: 'Honestly', opts: ['Needed', 'Could skip'] },
    ], sum: (rows) => { const t = rows.reduce((a, r) => a + num(r.amt), 0); return t ? 'Spent ₹' + t : ''; } },
  ] },
  { id: 'private', em: '🌊', short: 'Private', title: 'Private', sub: 'Plain facts. This is a habit loop to understand, not a sin to hide.', fields: [
    { k: 'urge.any', t: 'chips', one: true, label: 'Sexual urge today (thoughts, pictures, porn, masturbation)', opts: ['No urge', 'Urge, did not act', 'Acted on it'] },
    { k: 'urge.count', t: 'count', label: 'How many times did the urge come?', unit: 'times', step: 1, show: (e) => (get(e, 'urge.any') || 'No urge') !== 'No urge' },
    { k: 'urge.what', t: 'chips', label: 'What happened', show: urgeActed, opts: ['Nude pictures', 'Porn', 'Masturbation'] },
    { k: 'urge.times', t: 'count', label: 'Masturbated', unit: 'times', step: 1, show: (e) => urgeActed(e) && (get(e, 'urge.what') || []).includes('Masturbation') },
    { k: 'urge.min', t: 'dur', label: 'Time it took in all', show: urgeActed },
    { k: 'urge.when', t: 'chips', label: 'When', show: (e) => (get(e, 'urge.any') || 'No urge') !== 'No urge', opts: ['Morning', 'Afternoon', 'Evening', 'Late night'] },
    { k: 'urge.before', t: 'chips', label: 'What was going on just before?', show: (e) => (get(e, 'urge.any') || 'No urge') !== 'No urge',
      opts: ['Bored', 'Alone in the room', 'In bed with the phone', 'After reels or Instagram', 'Stressed', 'Tired', 'Avoiding study', 'Could not sleep'] },
    { k: 'urge.after', t: 'chips', one: true, label: 'How did you feel after?', show: urgeActed, opts: ['Fine', 'Guilty', 'Drained', 'Lost study time'] },
    { k: 'urge.next', t: 'text', label: 'Next time the urge comes, I will', show: (e) => (get(e, 'urge.any') || 'No urge') !== 'No urge', ph: 'e.g. leave the room, phone stays on the table' },
  ] },
  { id: 'account', em: '🕰', short: '24 hours', title: 'The 24 hours', sub: 'Account for the whole day. What you cannot place is what you lost.', fields: [
    { k: 'reflect.prayer', t: 'chips', label: 'Prayer', none: 'Not today', opts: ['Morning', 'Evening', 'Night', 'Not today'] },
    { k: 'reflect.prayerMin', t: 'dur', label: 'Prayer time, exact', show: prayed },
    { k: 'reflect.prayerTimes', t: 'count', label: 'How many times', unit: 'times', step: 1, show: prayed },
    { k: 'time.hours', t: 'hours', label: 'Where did the hours go?', hint: 'exact hours and minutes' },
  ] },
  { id: 'char', em: '🪷', short: 'Character', title: 'The person you are becoming', sub: 'Not what you got done. Who you were while doing it.', fields: [
    { k: 'char.virtues', t: 'virtues', label: 'Today, was I' },
    { k: 'char.focus', t: 'chips', one: true, sticky: true, label: 'The one I am working on this week', opts: VIRTUES.map((v) => v[1]) },
    { k: 'char.deed', t: 'text', label: 'One good thing I did for someone today', ph: 'Small counts. Leave blank if none.' },
    { k: 'char.hurt', t: 'text', label: 'Did I hurt, ignore or lie to anyone?', ph: 'Who, and how I will set it right' },
    { k: 'char.goals', t: 'chips', label: 'Which of my goals did today move forward?', none: 'None today', opts: () => AREAS.map((a) => a[1]).concat('None today') },
    { k: 'char.align', t: 'dots', label: 'Did I live today like the person I want to be?', hint: '1 not at all, 5 fully' },
    { k: 'char.naikanWho', t: 'text', label: 'Sunday. Think of one person in your life. Who?', show: sunday },
    { k: 'char.naikanGot', t: 'text', label: 'What did I receive from them this week?', show: sunday },
    { k: 'char.naikanGave', t: 'text', label: 'What did I give them?', show: sunday },
    { k: 'char.naikanTrouble', t: 'text', label: 'What trouble did I cause them?', show: sunday },
  ] },
  { id: 'reflect', em: '🪔', short: 'Look back', title: 'Look back', sub: 'Good things first. Then the truth.', fields: [
    { k: 'reflect.kept', t: 'kept' },
    { t: 'planCheck' },
    { k: 'reflect.good', t: 'good3', label: 'Three good things, and why they happened' },
    { k: 'reflect.proud', t: 'text', label: 'What are you proud of today?' },
    { k: 'reflect.mistake', t: 'text', label: 'Biggest mistake today, in one line' },
    { k: 'reflect.repeat', t: 'chips', one: true, label: 'Is it a new mistake?', opts: ['New', 'Same as yesterday', 'Same for weeks'] },
    { k: 'reflect.wasted', t: 'text', label: 'Where did time slip away?' },
    { k: 'reflect.wastedMin', t: 'dur', label: 'About how long?' },
    { k: 'reflect.lesson', t: 'text', label: 'What did today teach you?' },
    { k: 'reflect.friend', t: 'text', label: 'If a friend had lived this same day, what would you tell him?', hint: 'now say it to yourself' },
    { k: 'reflect.change', t: 'text', label: 'One thing to change tomorrow' },
    { k: 'reflect.guard', t: 'text', label: 'So it does not happen again', ph: 'If I ..., then I will ...' },
  ] },
  { id: 'diary', em: '✍️', short: 'My words', title: 'In my own words', sub: 'What happened, what you did, what you did not, what you feel. Any language. Type or speak.', fields: [
    { k: 'diary.text', t: 'diary' },
  ] },
  { id: 'tomorrow', em: '🌅', short: 'Tomorrow', title: 'Tomorrow', sub: 'Plans with a time and a place get done far more often.', fields: [
    { k: 'tomorrow.goals', t: 'goals' },
    { k: 'tomorrow.wake', t: 'time', label: 'I will wake up at' },
    { k: 'tomorrow.sleepBy', t: 'time', label: 'Phone away and lights out by' },
    { k: 'tomorrow.obstacle', t: 'text', label: 'What could stop you?', ph: 'e.g. phone after lunch' },
    { k: 'tomorrow.plan', t: 'text', label: 'If it happens, then I will', ph: 'e.g. put the phone in the other room' },
  ] },
];
const chIndex = (id) => CHAPTERS.findIndex((c) => c.id === id);
// Has this page anything written on it today? Drives the ticks on Home.
const has = (en, c) => c.fields.some((f) => f.k && !f.sticky && filled(get(en, f.k))) || filled(get(en, 'ask.' + c.id + '.a'));

// Ledger rows that can be filled from answers given in other chapters.
const AUTO = {
  study: (e) => h2m(get(e, 'study.hours')),
  sleep: (e) => nightMin(e) + napsMin(e),
  watch: (e) => num(get(e, 'phone.watchMin')),
  prayer: (e) => num(get(e, 'reflect.prayerMin')),
  exercise: (e) => num(get(e, 'body.exMin')),
  outside: (e) => (get(e, 'out.trips') || []).reduce((a, r) => a + num(r.min), 0),
};

// Ready-to-eat swaps for the day report, matched on what was typed in the food chapter.
const FOOD_SWAPS = [
  [/biscuit|cookie|rusk|parle|good ?day|bourbon|oreo/i, 'Biscuits: keep roasted chana or makhana in that jar instead.'],
  [/namkeen|bhujia|chips|kurkure|mixture|lays/i, 'Namkeen or chips: roasted peanuts, makhana or bhuna chana.'],
  [/cold ?drink|coke|pepsi|soda|juice|frooti|thums/i, 'Cold drink or packet juice: nimbu pani without sugar, or chaas.'],
  [/samosa|kachori|pakod|pakora|bhatur|tikki|vada/i, 'Fried snack: sprouts or boiled chana chaat, or a besan chilla.'],
  [/sweet|mithai|gulab|jalebi|barfi|chocolate|ice ?cream|cake|pastry|laddu/i, 'Sweets: one fruit with a few nuts, or dahi.'],
  [/maggi|noodle|pizza|burger|momo|chowmein|pasta|fries/i, 'Fast food: poha, upma, or eggs with a roti take the same ten minutes.'],
  [/paratha|puri|poori/i, 'Paratha or puri: plain roti with the same sabzi, and dahi.'],
];

// Names for the mistakes the report can flag. Used to count repeats across days, weeks and months.
const MISTAKE = {
  study: 'Study under target', focus: 'Shallow focus', screen: 'Screen time over limit', youtube: 'Random YouTube', watch: 'Movies, series, reels',
  app: 'One app ate over 90 min', exercise: 'No exercise', junk: 'Junk food', water: 'Low water', nap: 'Long daytime sleep', sleep: 'Short or poor night sleep',
  late: 'Slept after 12:30', outside: 'Stayed indoors', prayer: 'No prayer', apps: 'Time-wasting app installed', wakephone: 'Phone first after waking',
  picks: 'Phone during study', anger: 'Lost temper', spend: 'Avoidable spending', urge: 'Acted on the urge', gap: 'Hours not accounted for',
  plan: 'Plan not kept', kept: 'Promised change not made', char: 'Slipped on character', pull: 'Gave in to the pull to scroll',
};

/* ========== 2. Storage ========== */

const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Could not save on this phone'); } },
};
// baseScreen: screen time before the journal, in hours. "Hours won back" is measured against it.
// goals: the compass, { career: { goal, why, step }, ... }. letter: the letter to yourself a year from now.
const DEFAULTS = { name: 'Dr. Yatendra', driveUrl: '', studyTarget: 8, screenTarget: 2, waterTarget: 8, baseScreen: 8, lang: 'en-IN', people: ['Wife', 'Mummy', 'Papa', 'Friend'],
  apps: ['YouTube', 'Instagram', 'Telegram', 'WhatsApp', 'Chrome', 'Claude', 'ChatGPT'], goals: {}, letter: '' };
let S = Object.assign({}, DEFAULTS, LS.get('dina.settings', {}));
S.goals = Object.assign({}, S.goals);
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
  if (!E[date]) E[date] = { date, v: 2, updatedAt: 0, step: 0, done: false };
  return E[date];
}
function get(o, path) { return path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o); }
function set(o, path, val) {
  const ks = path.split('.'); let cur = o;
  ks.slice(0, -1).forEach((k) => { if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = {}; cur = cur[k]; });
  cur[ks[ks.length - 1]] = val;
}
let saveTimer = 0;
let afterTouch = null;   // set by the open page to repaint its scene after every change
function touch(e) {
  e.updatedAt = Date.now();
  saveEntries();
  if (afterTouch) afterTouch();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => syncOne(e.date), 4000);
}

/* ========== 3. Drive sync ========== */
// Every call is a POST of plain text to the Apps Script web app, which avoids a CORS preflight.
async function api(action, body) {
  if (!S.driveUrl) throw new Error('No Drive link');
  const text = JSON.stringify(Object.assign({ action }, body || {}));
  // keepalive lets a save finish even if the app is closed right after a note is kept (browsers allow it up to 64 KB)
  const r = await fetch(S.driveUrl, { method: 'POST', body: text, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, keepalive: action === 'save' && text.length < 60000 });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || 'Drive said no');
  return j;
}
async function syncOne(date) {
  const e = E[date];
  if (!S.driveUrl || !e || !e.updatedAt || e.syncedAt === e.updatedAt) return;   // never send an untouched (empty) day
  try {
    const sent = e.updatedAt;
    await api('save', { entry: Object.assign({}, e, { score: core(e).score, compass: compassOut() }) });
    e.syncedAt = sent; saveEntries(); setSyncState('Saved to Drive');
  } catch (err) { setSyncState('Drive not reached, will retry'); }
}
// The compass travels with every saved day, so Claude can hold the day against the goals, and a restore brings it back.
function compassOut() {
  const o = {};
  AREAS.forEach(([k]) => { if ((S.goals[k] || {}).goal) o[k] = S.goals[k]; });
  if (S.letter) o.letter = S.letter;
  return Object.keys(o).length ? o : undefined;
}
async function syncAll() {
  for (const d of Object.keys(E)) await syncOne(d);
  const fresh = await pullAnalysis();
  for (const d of Object.keys(E)) await syncOne(d);   // days Claude just filled go back to Drive complete
  return fresh;
}
async function pullAnalysis() {
  if (!S.driveUrl) return false;
  try {
    const j = await api('analysis', { since: addDays(today(), -45) });
    const before = JSON.stringify(A);
    let filledAny = false;
    (j.rows || []).forEach((r) => {
      const [weekly, day] = splitFilled(r.weekly);
      A[r.date] = { text: r.text, swap: r.swap, weekly };
      if (day && fillDay(r.date, day)) filledAny = true;
    });
    if (filledAny) saveEntries();
    LS.set('dina.analysis', A);
    return JSON.stringify(A) !== before;
  } catch (err) { return false; /* offline: keep what we have */ }
}
// Claude's filled day rides at the end of the Analysis tab's column E as one line: "@@DAY {json}" (no bridge change needed).
function splitFilled(weekly) {
  const w = weekly || '', at = w.lastIndexOf('@@DAY');
  if (at < 0) return [w, null];
  let day = null;
  try { day = JSON.parse(w.slice(at + 5).trim()); } catch (e) { /* a broken line fills nothing */ }
  return [w.slice(0, at).trim(), day && typeof day === 'object' ? day : null];
}
const KEEP_OWN = ['date', 'v', 'updatedAt', 'syncedAt', 'step', 'done', 'notes', 'compass', 'score', 'short', 'filled', 'filledSig'];
// Fill only what is blank: anything he entered himself always wins over what Claude read from the notes.
function mergeBlank(to, from, top) {
  Object.keys(from).forEach((k) => {
    if (top && KEEP_OWN.includes(k)) return;
    const v = from[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) { if (!to[k] || typeof to[k] !== 'object' || Array.isArray(to[k])) to[k] = {}; mergeBlank(to[k], v); }
    else if (!filled(to[k]) && filled(v)) to[k] = v;
  });
}
function fillDay(date, day) {
  const sig = String(JSON.stringify(day).length), e = entry(date);
  if (e.filledSig === sig) return false;
  mergeBlank(e, day, true);
  e.filled = true; e.filledSig = sig; e.done = true; e.updatedAt = Date.now();
  return true;
}
// Quick notes: the front page. Each note is kept with its time and never shown there again.
function keepNote(text) {
  text = (text || '').trim();
  if (!text) return null;
  const en = entry(today()), n = { t: Date.now(), at: hhmm(new Date()), text };
  (en.notes = en.notes || []).push(n);
  touch(en); clearTimeout(saveTimer); syncOne(en.date);
  return n;
}
const pinHash = (p) => { let h = 5381; for (const c of 'dina:' + p) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); };
async function restoreFromDrive() {
  try {
    const j = await api('all');
    let n = 0;
    (j.entries || []).forEach((x) => { if (!E[x.date] || (x.updatedAt || 0) > (E[x.date].updatedAt || 0)) { E[x.date] = x; x.syncedAt = x.updatedAt; n++; } });
    const c = (j.entries || []).map((x) => x.compass).filter(Boolean).pop();
    if (c && !Object.keys(S.goals).length) { AREAS.forEach(([k]) => { if (c[k]) S.goals[k] = c[k]; }); if (c.letter && !S.letter) S.letter = c.letter; saveSettings(); }
    saveEntries(); toast(n ? 'Restored ' + n + ' days from Drive' : 'Phone already has everything on Drive');
  } catch (err) { toast('Could not reach Drive: ' + err.message); }
}
let syncState = '';
function setSyncState(s) { syncState = s; const el = document.getElementById('sync'); if (el) el.textContent = s; }

/* ========== 4. Day report ========== */

// core(e): score, right, wrong, swaps and mistake keys for one day. Pure and cheap: it never looks at other days,
// so history, the review and the Drive row can call it for hundreds of days.
// Score out of 100. Weights: study 25, phone 15, focus 10, exercise 10, food 10, water 10, day sleep 5, outside 5, prayer 5, apps 5.
function core(e) {
  const r = { right: [], wrong: [], swaps: [], keys: [], score: 0 };
  const flag = (key, bad, swap, first) => { r.wrong.push(bad); r.keys.push(key); if (swap) r.swaps[first ? 'unshift' : 'push'](swap); };
  const add = (key, pts, ok, good, bad, swap) => { r.score += pts; if (ok && good) r.right.push(good); if (!ok && bad) flag(key, bad, swap); };
  const stMin = h2m(get(e, 'study.hours')), st = stMin / 60, scrMin = h2m(get(e, 'phone.screen')), scr = scrMin / 60;
  const apps = get(e, 'phone.apps') || {}, yt = num(apps.YouTube != null ? apps.YouTube : get(e, 'phone.youtube'));
  const water = num(get(e, 'body.water')), focus = num(get(e, 'study.focus'));
  const nap = get(e, 'time.nap'), other = get(e, 'time.otherSleep'), naps = napsMin(e);
  const insta = get(e, 'phone.insta'), app = (get(e, 'phone.newApp') || '').trim();
  const after = get(e, 'time.afterWake') || [];

  add('study', 25 * Math.min(st / S.studyTarget, 1), st >= S.studyTarget * 0.75,
    hm(stMin) + ' of deep work', stMin ? 'Only ' + hm(stMin) + ' of deep work. Target is ' + S.studyTarget + ' h.' : 'Zero deep work. Nothing moved toward your goals today.',
    'Start the first block within 30 minutes of waking, before the phone.');
  add('focus', 10 * focus / 5, focus >= 4, 'Deep focus (' + focus + '/5)', focus ? 'Focus was shallow (' + focus + '/5)' : '',
    'Study in 50-minute blocks with the phone in another room; use Dhyan for the timer.');
  const phonePts = scr <= S.screenTarget ? 15 : Math.max(0, 15 - (scr - S.screenTarget) * 5);
  add('screen', phonePts, scr <= S.screenTarget, 'Screen time kept to ' + hm(scrMin), 'Screen time ' + hm(scrMin) + ' against a limit of ' + S.screenTarget + ' h. That is ' + hm(scrMin - S.screenTarget * 60) + ' taken from study.',
    'Set app timers in Digital Wellbeing tonight, starting with your biggest app.');
  if (yt >= 30) flag('youtube', hm(yt) + ' of random YouTube', 'When you want a break, walk for 10 minutes instead of opening YouTube.');
  const watch = num(get(e, 'phone.watchMin'));
  if (watch >= 60) flag('watch', hm(watch) + ' on movies, series or reels' + (get(e, 'phone.watchWhat') ? ' (' + get(e, 'phone.watchWhat') + ')' : ''), 'Entertainment only after the study target is done, and with a timer set before you press play.');
  const big = Object.entries(apps).filter(([n]) => n !== 'YouTube').sort((x, y) => num(y[1]) - num(x[1]))[0];
  if (big && num(big[1]) >= 90) flag('app', big[0] + ' took ' + hm(big[1]), 'Put a ' + Math.round(num(big[1]) / 2 / 5) * 5 + '-minute daily timer on ' + big[0] + '.');
  add('exercise', exercised(e) ? 10 : 0, exercised(e), 'Exercised' + (get(e, 'body.exMin') ? ' for ' + hm(get(e, 'body.exMin')) : ''), 'No exercise',
    'Fix exercise to a time: a 20-minute walk right after evening tea.');
  const junk = hasJunk(e);
  const junkNames = [get(e, 'body.junkWhat')].concat((get(e, 'body.bites') || []).filter((b) => b.what && b.kind && b.kind !== 'Home').map((b) => b.what + (b.qty ? ' (' + b.qty + ')' : ''))).filter(Boolean).join(', ');
  add('junk', junk ? 0 : 10, !junk, 'No junk food', 'Junk food: ' + (junkNames || 'yes'), 'Keep roasted chana or fruit at your desk for the craving hour.');
  add('water', 10 * Math.min(water / S.waterTarget, 1), water >= S.waterTarget, water + ' glasses of water', 'Only ' + water + ' glasses of water',
    'Fill a 1-litre bottle on waking and finish it by lunch.');
  const napOk = naps <= 30 && (!nap || nap === 'No' || nap === 'Under 30 min') && (!other || other === 'No');
  add('nap', napOk ? 5 : 0, napOk, 'No long daytime sleep', 'Daytime sleep: ' + (naps ? hm(naps) : [nap !== 'No' && nap, other !== 'No' && other].filter(Boolean).join(', ')),
    'If sleepy after lunch, set a 20-minute alarm for a power nap, then splash water and start study.');
  const out = get(e, 'time.outside') === 'Yes';
  add('outside', out ? 5 : 0, out, 'Went outside', 'Did not go outside', 'Step out for 10 minutes of daylight in the morning.');
  add('prayer', prayed(e) ? 5 : 0, prayed(e), 'Prayed' + (get(e, 'reflect.prayerMin') ? ' for ' + hm(get(e, 'reflect.prayerMin')) : ''), 'No prayer today', '');
  const appsOk = insta !== 'Reinstalled it' && !app;
  add('apps', appsOk ? 5 : 0, appsOk, 'No time-wasting app installed', [insta === 'Reinstalled it' && 'Reinstalled Instagram', app && 'Installed ' + app].filter(Boolean).join(', '),
    'Delete it tonight. When your hand reaches for it, open Dinacharya and read your plan instead.');
  r.score = Math.round(r.score);

  // Flags that carry no points but are named, counted and compared.
  if (after[0] === 'Phone') flag('wakephone', 'Phone was the first thing after waking', 'Keep the phone outside the bedroom; water and prayer first.', true);
  const night = nightMin(e), bed = get(e, 'time.bed'), sq = num(get(e, 'time.sleepQ'));
  if ((night && night < 360) || (sq && sq <= 2)) flag('sleep', night && night < 360 ? 'Only ' + hm(night) + ' of night sleep' : 'Poor night sleep (' + sq + '/5)', 'Lights out and phone away 7 hours before your wake time.');
  if (bed && bed >= '00:30' && bed < '06:00') flag('late', 'Slept at ' + bed, 'Phone on the charger outside the room by 11:15, lights out by 11:30.');
  const picks = num(get(e, 'study.picks'));
  if (picks >= 3) flag('picks', 'Picked up the phone ' + picks + ' times while studying', 'Phone in another room for every study block. Not on the desk, not face down.');
  const ang = angerRows(e);
  if (ang.length) flag('anger', 'Lost your temper ' + (ang.reduce((a, x) => a + Math.max(1, num(x.times)), 0)) + ' time(s)' + (ang.some((x) => x.who) ? ', with ' + ang.map((x) => x.who).filter(Boolean).join(', ') : ''),
    'When the heat rises, leave the room for two minutes before you answer.');
  const money = moneyTot(e);
  if (money.skip > 0) flag('spend', '₹' + money.skip + ' spent on things you yourself marked avoidable', 'Wait 24 hours before any order that is not a need.');
  if (urgeActed(e)) {
    const bf = get(e, 'urge.before') || [];
    flag('urge', 'Acted on the urge' + (get(e, 'urge.min') ? ', ' + hm(get(e, 'urge.min')) + ' gone' : '') + (bf.length ? '. It started when: ' + bf.join(', ').toLowerCase() : ''),
      bf.includes('In bed with the phone') || bf.includes('Could not sleep') ? 'The phone sleeps outside the bedroom from tonight.' : 'When the urge comes, stand up and leave the room for five minutes. It passes.');
  } else if (get(e, 'urge.any') === 'Urge, did not act') r.right.push('The urge came and you did not act on it');
  if (get(e, 'reflect.kept') === 'No') flag('kept', 'You did not make the change you promised yesterday', '', false);
  if (get(e, 'reflect.kept') === 'Yes') r.right.push('Made the change you promised yesterday');
  const plan = get(e, 'plan') || [];
  r.plan = [plan.filter((p) => p.done).length, plan.length];
  if (r.plan[1] && r.plan[0] / r.plan[1] < 0.5) flag('plan', 'Plan: only ' + r.plan[0] + ' of ' + r.plan[1] + ' goals done', '');

  // Character and the pull to scroll
  const vir = get(e, 'char.virtues') || {}, keptV = VIRTUES.filter(([k]) => vir[k] === 'Kept').map((v) => v[1]), slipV = VIRTUES.filter(([k]) => vir[k] === 'Slipped').map((v) => v[1]);
  if (keptV.length) r.right.push('Stayed ' + keptV.join(', ').toLowerCase());
  if (slipV.length) flag('char', 'Slipped on being ' + slipV.join(', ').toLowerCase(), 'Decide tonight the exact moment tomorrow when being ' + slipV[0].toLowerCase() + ' will be tested, and what you will do then.');
  if ((get(e, 'char.deed') || '').trim()) r.right.push('A good deed: ' + get(e, 'char.deed').trim());
  const rd = rode(e), gave = pulls(e).length - rd;
  if (rd) r.right.push('Rode out ' + rd + ' pull' + (rd > 1 ? 's' : '') + ' to scroll');
  if (gave >= 3) flag('pull', 'Gave in to the pull to scroll ' + gave + ' times', 'Use the wave button on Home the moment the pull comes. One minute, then decide.');

  // Where the time went
  const h = get(e, 'time.hours') || {};
  r.hours = HOURS.map(([k, n, c]) => [n, num(h[k]), c]).filter((x) => x[1] > 0);
  r.ledger = h2m(r.hours.reduce((a, x) => a + x[1], 0));
  r.gap = r.ledger >= 600 ? Math.max(0, 1440 - r.ledger) : 0;
  if (r.gap >= 120) flag('gap', hm(r.gap) + ' of the day you cannot account for', 'Log as the day goes: open Dinacharya after each block and enter it.');
  r.swap = r.swaps[0] || 'Keep the same plan tomorrow. Repeat what worked.';
  return r;
}

// report(e): core plus everything that needs other days: the 7-day comparison and the repeats.
function report(e) {
  const r = core(e);
  const prev = [];
  for (let i = 1; i <= 7; i++) { const p = E[addDays(e.date, -i)]; if (p && p.done) prev.push(p); }
  const avg = (f) => (prev.length ? prev.reduce((a, p) => a + num(f(p)), 0) / prev.length : null);
  r.cmp = prev.length ? [
    ['Study', h2m(get(e, 'study.hours')), avg((p) => h2m(get(p, 'study.hours'))), 1, hm],
    ['Screen', h2m(get(e, 'phone.screen')), avg((p) => h2m(get(p, 'phone.screen'))), -1, hm],
    ['Mood (1-5)', num(get(e, 'mood.feel')), avg((p) => get(p, 'mood.feel')), 1, fmtNum],
    ['Score', r.score, avg((p) => core(p).score), 1, fmtNum],
  ] : [];
  // A mistake made today that was also made on at least 2 of the 7 days before.
  const seen = {};
  prev.forEach((p) => core(p).keys.forEach((k) => { seen[k] = (seen[k] || 0) + 1; }));
  r.repeat = r.keys.filter((k) => seen[k] >= 2).map((k) => [MISTAKE[k] || k, seen[k] + 1, prev.length + 1]);
  // Food swaps from what was typed
  const eaten = MEALS.map(([k]) => get(e, 'body.meals.' + k + '.what') || '').concat((get(e, 'body.bites') || []).map((b) => b.what || ''), get(e, 'body.junkWhat') || '').join(' | ');
  r.food = FOOD_SWAPS.filter(([re]) => re.test(eaten)).map((x) => x[1]).slice(0, 3);
  // Waking, planned (last night's Tomorrow page) against actual.
  const y = E[addDays(e.date, -1)], pw = y && get(y, 'tomorrow.wake'), aw = get(e, 'time.wake');
  if (pw && aw) {
    const late = (diffMin(pw, aw) + 720) % 1440 - 720;
    if (late > 20) r.wrong.push('Woke at ' + aw + '. You had planned ' + pw + '.'); else if (late > -120) r.right.push('Woke when you said you would (' + aw + ')');
  }
  return r;
}

// period(end, n): the n days ending on `end`, summed for the week, month and year review.
const METRICS = [
  ['Day score', (e) => core(e).score, 1, (v) => fmtNum(v)],
  ['Study a day', (e) => h2m(get(e, 'study.hours')), 1, hm],
  ['Screen a day', (e) => h2m(get(e, 'phone.screen')), -1, hm],
  ['Movies, reels a day', (e) => num(get(e, 'phone.watchMin')), -1, hm],
  ['Night sleep', nightMin, 0, hm, true],
  ['Day sleep', napsMin, -1, hm],
  ['Questions a day', (e) => studyTot(e).qs, 1, (v) => fmtNum(v)],
  ['Pages a day', (e) => studyTot(e).pages, 1, (v) => fmtNum(v)],
  ['Spent a day', (e) => moneyTot(e).all, -1, (v) => '₹' + Math.round(v)],
  ['Mood', (e) => num(get(e, 'mood.feel')), 1, (v) => fmtNum(v), true],
  ['Words in your own page', words, 1, (v) => fmtNum(v), true],
];
const DAYCOUNTS = [['Exercise days', exercised, 1], ['Junk days', hasJunk, -1], ['Angry days', (e) => angerRows(e).length > 0, -1], ['Urge acted days', urgeActed, -1],
  ['Days a goal moved', (e) => (get(e, 'char.goals') || []).some((x) => x !== 'None today'), 1], ['Good deed days', (e) => !!(get(e, 'char.deed') || '').trim(), 1]];
function period(end, n) {
  const ds = [];
  for (let i = n - 1; i >= 0; i--) { const e = E[addDays(end, -i)]; if (e && e.done) ds.push(e); }
  const p = { n: ds.length, vals: [], counts: [], keys: {}, apps: {} };
  METRICS.forEach(([, f, , , skip0]) => { const v = ds.map((e) => num(f(e))).filter((x) => !skip0 || x > 0); p.vals.push(v.length ? v.reduce((a, b) => a + b, 0) / v.length : null); });
  DAYCOUNTS.forEach(([, f]) => p.counts.push(ds.filter((e) => f(e)).length));
  ds.forEach((e) => {
    core(e).keys.forEach((k) => { p.keys[k] = (p.keys[k] || 0) + 1; });
    Object.entries(get(e, 'phone.apps') || {}).forEach(([k, v]) => { if (num(v)) p.apps[k] = (p.apps[k] || 0) + num(v); });
  });
  return p;
}

/* ========== 5. Screens ========== */

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5"/><path d="M8 7h8M8 11h6"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
};
const FLAME = '<svg class="flame" viewBox="0 0 22 30"><path d="M11 1c1 5 7 8 7 15a7 7 0 0 1-14 0c0-4 2-6 3-8 1 3 2 4 3 4-1-4 0-8 1-11z"/></svg>';

let view = { name: 'home' };
let tick = 0;   // the one running interval (study timer on Home, the countdown on the wave screen)
function go(v, replace) {
  view = v;
  try { history[replace ? 'replaceState' : 'pushState'](v, ''); } catch (e) { /* file:// in tests */ }
  render();
}
addEventListener('popstate', (ev) => { view = ev.state || { name: 'write' }; render(); });
// "Read the full analysis" on Home and the morning screen opens that day's report.
document.addEventListener('click', (ev) => { const b = ev.target.closest && ev.target.closest('[data-full]'); if (b) go({ name: 'report', date: b.dataset.full }); });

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

// paint: each page's colours and watermark (THEME in art.js). Home, report and history then set their own sky with sky().
const dark = () => matchMedia('(prefers-color-scheme:dark)').matches;
function paint(id) {
  const t = THEME[id] || THEME.home, st = document.documentElement.style, wm = $('#wm');
  st.setProperty('--accent', t[dark() ? 1 : 0]); st.setProperty('--sky', t[dark() ? 3 : 2]);
  if (wm) wm.textContent = t[4];
}
const dayNo = (d) => Math.floor(new Date(d + 'T12:00:00').getTime() / 864e5);
const lineFor = (id, d) => { const L = LINES[id] || LINES.home; return L[dayNo(d) % L.length]; };
const lineHtml = (l) => '<div class="line">' + (l[0] ? '<p class="sa" lang="hi">' + esc(l[0]) + '</p>' : '') + '<p class="' + (l[0] ? 'muted small' : 'sa') + '">' + esc(l[1]) + (l[2] ? ' (' + esc(l[2]) + ')' : '') + '</p></div>';
const heroHtml = (scene, left, right) => '<div class="hero" id="hero">' + scene + '<div class="top">' + (left || '<span></span>') + (right ? '<span class="pill">' + esc(right) + '</span>' : '') + '</div></div>';
const backBtn = (label) => '<button class="icon" data-home aria-label="' + (label || 'Home') + '">' + ICON.back + '</button>';
const buzz = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) { /* no motor */ } };

function render() {
  const el = $('#app');
  clearInterval(tick); afterTouch = null;
  el.innerHTML = '';
  el.className = 'fade';
  if (view.name === 'write') unlocked = false;          // stepping back to the front page closes the door
  else if (!unlocked) return Lock(el);                   // everything but the front page needs the PIN
  const r = { write: Write, home: Home, morning: Morning, chapter: Chapter, report: Report, history: History, settings: Settings, compass: Compass, surf: Surf, short: Short }[view.name] || Home;
  r(el);
  void el.offsetWidth;
  scrollTo(0, 0);
}

/* ---- Write: the front page. One blank box. Nothing written is ever shown here. ---- */
let unlocked = false;
const NUDGE = {
  am: ['When did you sleep, and when did you wake?', 'How do you feel this morning?', 'What is the first thing you did today?'],
  day: ['What is happening right now?', 'What did you just do?', 'What did you not do?', 'What is on your mind?', 'How many glasses of water so far?', 'What did you study, and for how long?', 'Any urge? Rode it out or gave in?', 'Whom did you talk to?', 'What did you eat?', 'How are you feeling, in one line?'],
  pm: ['How did the day go?', 'What did you not do today?', 'What will you do first tomorrow?', 'Total study today? Total screen time?'],
};
const STARTERS = ['Water', 'Studied', 'Did not', 'Ate', 'Urge', 'Feeling', 'Slept', 'Woke', 'Talked to', 'Phone', 'Exercise', 'Prayer', 'Spent', 'Angry', 'Tomorrow'];
let nudgeNo = Math.floor(Math.random() * 97);
function nudge() {
  const h = new Date().getHours(), L = h >= 4 && h < 10 ? NUDGE.am.concat(NUDGE.day) : h >= 21 || h < 4 ? NUDGE.pm.concat(NUDGE.day) : NUDGE.day;
  return L[nudgeNo % L.length];
}
// 5.1: the three things the last analysed day's notes left out, kept in front of him while he writes.
// Claude writes them as the card "#MISSED IN THE NOTES" (three bullets, "Topic: what to write"). Topics only, never his words.
function missedOf() {
  const d = Object.keys(A).sort().pop();
  if (!d || d < addDays(today(), -2)) return null;
  const sec = (parseAnalysis(A[d].text) || []).find((x) => /^missed/i.test(x.title));
  if (!sec) return null;
  const items = sec.items.filter((x) => x.b).slice(0, 3).map((x) => { const i = x.b.indexOf(':'); return i > 0 ? { k: x.b.slice(0, i).trim(), say: x.b.slice(i + 1).trim() } : { k: x.b.trim(), say: '' }; });
  return items.length ? { date: d, items } : null;
}
// A topic counts as told once any of today's notes names it (tapping it types the label, so this is one tap and a number).
function paintMissed() {
  const box = document.querySelector('#missed'), ta = document.querySelector('#note');
  if (!box || !ta) return;
  const m = missedOf();
  if (!m) { box.innerHTML = ''; return; }
  const said = notesOf(E[today()]).map((n) => n.text.toLowerCase()).join('\n');
  const left = m.items.filter((x) => !said.includes(x.k.toLowerCase())).length;
  box.innerHTML = '<p class="muted small">' + (left ? 'Left out on ' + esc(nice(m.date, { weekday: 'short', day: 'numeric', month: 'short' })) + '. Tell me today:' : 'All three told today. Keep going.') + '</p>' +
    m.items.map((x) => { const ok = said.includes(x.k.toLowerCase()); return '<button data-m="' + esc(x.k) + '"' + (ok ? ' class="told"' : '') + '><i>' + (ok ? '✓' : '') + '</i><b>' + esc(x.k) + '</b><span>' + esc(x.say) + '</span></button>'; }).join('');
  box.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => {
    ta.value += (ta.value && !/\n$/.test(ta.value) ? '\n' : '') + b.dataset.m + ': ';
    LS.set('dina.draft', ta.value); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  });
}
// The day's thread of beads: one lights for every note kept. It shows how many, never what.
function beads(n) {
  const total = Math.max(27, Math.ceil(n / 27) * 27), w = 320, per = 27, rows = total / per;
  let out = '<svg class="mala" viewBox="0 0 ' + w + ' ' + (rows * 16) + '" aria-hidden="true">';
  for (let r = 0; r < rows; r++) {
    out += '<path d="M8 ' + (r * 16 + 8) + ' H' + (w - 8) + '"/>';
    for (let i = 0; i < per; i++) { const k = r * per + i; out += '<circle class="' + (k < n ? 'lit' : '') + (k === n - 1 ? ' new' : '') + '" cx="' + (10 + i * (w - 20) / (per - 1)).toFixed(1) + '" cy="' + (r * 16 + 8) + '" r="' + (k < n ? 4.2 : 2.6) + '"/>'; }
  }
  return out + '</svg>';
}
function commitDraft() {
  const ta = document.querySelector('#note'), text = ta ? ta.value : LS.get('dina.draft', '');
  const n = keepNote(text);
  LS.set('dina.draft', '');
  if (ta) ta.value = '';
  return n;
}
function Write(el) {
  const d = today(), hour = new Date().getHours(), dayP = Math.max(0, Math.min(1, (hour - 5) / 17));
  paint('home'); sky(dayP);
  const wm = $('#wm'); if (wm) wm.textContent = '';
  const count = () => notesOf(E[today()]).length;
  const fresh = Object.keys(A).sort().pop(), unseen = fresh && S.seen !== fresh;
  const voice = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
  el.className = 'fade write';
  el.innerHTML =
    '<div class="top"><span class="muted small">' + esc(nice(d, { weekday: 'long', day: 'numeric', month: 'short' })) + ' · <span id="now">' + hhmm(new Date()) + '</span></span>' +
    '<button class="icon door' + (unseen ? ' dot1' : '') + '" data-go="home" aria-label="Open the journal">' + ICON.lock + '</button></div>' +
    arc(dayP) +
    '<h1 class="ask" id="ask">' + esc(nudge()) + '</h1>' +
    '<div class="missed" id="missed"></div>' +
    '<div class="pad" id="padbox"><textarea id="note" placeholder="Write it your way. Any language. I will file it tonight." autocomplete="off">' + esc(LS.get('dina.draft', '')) + '</textarea></div>' +
    '<div class="starts" id="starts">' + STARTERS.map((w) => '<button data-w="' + esc(w) + '">' + esc(w) + '</button>').join('') + '</div>' +
    '<div class="keeprow">' + (voice ? '<button class="micb" id="micb" aria-label="Speak">' + ICON.mic + '</button>' : '') + '<button class="btn" id="keep">Keep</button></div>' +
    '<div class="thread"><div id="beads">' + beads(count()) + '</div><p class="muted small" id="kept">' + keptLine(count()) + '</p></div>';
  const ta = el.querySelector('#note'), keep = el.querySelector('#keep'), kept = el.querySelector('#kept');
  ta.oninput = () => LS.set('dina.draft', ta.value);
  const after = (n) => {
    nudgeNo++; el.querySelector('#ask').textContent = nudge(); paintMissed();
    el.querySelector('#beads').innerHTML = beads(count());
    kept.innerHTML = n ? 'Kept at ' + n.at + '. <button class="link" id="undo" style="padding:0">Undo</button>' : keptLine(count());
    const u = el.querySelector('#undo');
    if (u) {
      u.onclick = () => { const en = entry(today()); en.notes = notesOf(en).filter((x) => x.t !== n.t); touch(en); ta.value = n.text; LS.set('dina.draft', n.text); after(null); ta.focus(); };
      setTimeout(() => { if (u.isConnected) kept.textContent = keptLine(count()); }, 8000);
    }
  };
  keep.onclick = () => {
    if (!ta.value.trim()) { ta.focus(); return; }
    const box = el.querySelector('#padbox');
    box.classList.add('away'); buzz(18);
    setTimeout(() => { const n = commitDraft(); box.classList.remove('away'); after(n); ta.focus(); }, 260);
  };
  el.querySelectorAll('[data-w]').forEach((b) => b.onclick = () => {
    ta.value += (ta.value && !/\n$/.test(ta.value) ? '\n' : '') + b.dataset.w + ': ';
    LS.set('dina.draft', ta.value); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  });
  const mic = el.querySelector('#micb');
  if (mic) {
    let rec = null;
    const off = () => { mic.classList.remove('live'); rec = null; };
    mic.onclick = () => {
      if (rec) { rec.stop(); return; }
      const R = window.SpeechRecognition || window.webkitSpeechRecognition;
      rec = new R(); rec.lang = S.lang; rec.interimResults = false; rec.continuous = true;
      mic.classList.add('live');
      rec.onresult = (ev) => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) ta.value += (!ta.value || /\s$/.test(ta.value) ? '' : ' ') + ev.results[i][0].transcript.trim();
        LS.set('dina.draft', ta.value);
      };
      rec.onend = off;
      rec.onerror = () => { off(); toast('Voice not available right now'); };
      try { rec.start(); } catch (e) { off(); }
    };
  }
  tick = setInterval(() => { const t = $('#now'); if (t) t.textContent = hhmm(new Date()); }, 20000);
  bindCommon(el);
  paintMissed();
  try { ta.focus({ preventScroll: true }); } catch (e) { /* no focus without a tap on some phones */ }
}
const keptLine = (n) => (n ? n + (n === 1 ? ' note' : ' notes') + ' kept today. ' : '') + (S.driveUrl ? 'Claude files the day tonight.' : 'Saved on this phone.');

/* ---- Lock: the door between the front page and everything else ---- */
function Lock(el) {
  paint('home'); sky(0.9);
  const setting = !S.pin;
  let first = '', typed = '';
  el.className = 'fade lock';
  const head = () => (setting ? (first ? 'Type it once more' : 'Choose a 4-digit PIN') : 'Enter your PIN');
  el.innerHTML =
    '<div class="top"><button class="icon" data-front aria-label="Back">' + ICON.back + '</button><span></span></div>' +
    '<div class="lockin"><div class="lk">' + ICON.lock + '</div><h1 id="lh">' + head() + '</h1>' +
    '<p class="muted small" id="ls">' + (setting ? 'It keeps the journal, the reports and your notes behind the front page.' : 'The journal is behind this.') + '</p>' +
    '<div class="pins" id="pins"><i></i><i></i><i></i><i></i></div>' +
    '<div class="keys">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((k) => (k === '' ? '<span></span>' : '<button data-k="' + k + '">' + k + '</button>')).join('') + '</div>' +
    (setting ? '' : '<button class="link small" id="forgot">Forgot the PIN?</button>') + '</div>';
  const draw = () => el.querySelectorAll('#pins i').forEach((x, i) => x.classList.toggle('on', i < typed.length));
  const wrong = (msg) => { typed = ''; draw(); const p = el.querySelector('#pins'); p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake'); el.querySelector('#ls').textContent = msg; buzz(60); };
  const open = () => { unlocked = true; buzz(20); render(); };
  el.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => {
    if (b.dataset.k === '⌫') typed = typed.slice(0, -1); else if (typed.length < 4) typed += b.dataset.k;
    draw(); buzz(8);
    if (typed.length < 4) return;
    setTimeout(() => {
      if (setting) {
        if (!first) { first = typed; typed = ''; draw(); el.querySelector('#lh').textContent = head(); return; }
        if (typed !== first) { first = ''; el.querySelector('#lh').textContent = head(); return wrong('The two did not match. Start again.'); }
        S.pin = pinHash(typed); saveSettings(); toast('PIN set'); return open();
      }
      if (pinHash(typed) === S.pin) return open();
      wrong('Wrong PIN.');
    }, 120);
  });
  el.querySelector('[data-front]').onclick = () => go({ name: 'write' }, true);
  const f = el.querySelector('#forgot');
  if (f) f.onclick = () => { el.querySelector('#ls').textContent = S.driveUrl ? 'Open your Drive bridge link (the /exec link saved in your Drive record) in Chrome and tap "Link Dinacharya to Drive". That clears the PIN.' : 'No Drive link on this phone, so the PIN cannot be cleared from outside.'; };
}

/* ---- Home ---- */
// Every finished day is one stone of the temple, oldest first.
const laid = () => Object.keys(E).filter((d) => E[d].done).sort().map((d) => ({ date: d, score: core(E[d]).score }));
// Minutes kept away from the screen on the given days, against the old habit (Settings: my old screen time).
const wonBack = (days) => days.reduce((a, d) => { const m = h2m(get(E[d], 'phone.screen')); return a + (m ? Math.max(0, S.baseScreen * 60 - m) : 0); }, 0);
const recent = (n) => { const out = []; for (let i = 0; i < n; i++) { const d = addDays(today(), -i); if (E[d] && E[d].done) out.push(d); } return out; };
function whyCard(d) {
  const open = '<button class="card" data-go="compass" style="display:block;width:100%;text-align:left">';
  const have = AREAS.filter(([k]) => (S.goals[k] || {}).goal);
  if (!have.length) return open + '<h2 style="margin:0 0 4px">🧭 What is all this for?</h2><p class="muted small" style="margin:0">Write your goals once: career, health, family, character. On the hard days this card answers "why".</p></button>';
  const a = have[dayNo(d) % have.length], g = S.goals[a[0]];
  return open + '<span class="muted small">' + a[2] + ' ' + a[1] + '. Why you are doing this.</span><p style="font-weight:600;margin:4px 0 2px">' + esc(g.goal) + '</p>' + (g.why ? '<p class="muted small" style="margin:0">' + esc(g.why) + '</p>' : '') + '</button>';
}
// Study timer. Start it when you sit down; stopping it adds a card to the Study page with the minutes filled in.
let T = LS.get('dina.timer', null);
const clock = () => { const s = Math.max(0, Math.floor((Date.now() - T.start) / 1000)), p = (n) => String(n).padStart(2, '0'); return Math.floor(s / 3600) + ':' + p(Math.floor(s / 60) % 60) + ':' + p(s % 60); };
function timerToggle() {
  if (!T) { T = { start: Date.now() }; LS.set('dina.timer', T); buzz(); render(); return; }
  const min = Math.max(1, Math.round((Date.now() - T.start) / 60000)), en = entry(today());
  const rows = (get(en, 'study.rows') || []).filter(filled);
  rows.push({ min, at: hhmm(new Date(T.start)) });
  set(en, 'study.rows', rows); set(en, 'study.hours', m2h(studyTot(en).min));
  T = null; try { localStorage.removeItem('dina.timer'); } catch (e) { /* private mode */ }
  touch(en); buzz(30);
  go({ name: 'chapter', i: chIndex('study'), date: today(), quick: true });
  toast(hm(min) + ' logged. Now add what you worked on.');
}
function Home(el) {
  const d = today(), e = E[d], hour = new Date().getHours();
  // First open of the morning: greet with last night's plan.
  if (hour >= 4 && hour < 12 && !(e && e.morning) && !view.skipMorning) return Morning(el);
  const dayP = Math.max(0, Math.min(1, (hour - 5) / 17));
  paint('home'); sky(dayP);
  carryPlan(d);
  const en = entry(d), plan = en.plan || [], stones = laid(), inTemple = stones.length ? ((stones.length - 1) % 365) + 1 : 0;
  const started = en.step > 0 && !en.done, touched = CHAPTERS.filter((c) => has(en, c)).length, won = wonBack(recent(28)), dia = chIndex('diary');
  if (S.seen !== Object.keys(A).sort().pop()) { S.seen = Object.keys(A).sort().pop(); saveSettings(); }
  const tile = (c, i) => '<button class="tile' + (has(en, c) ? ' has' : '') + (i === dia ? ' wide' : '') + '" data-quick="' + i + '" style="--tc:' + THEME[c.id][dark() ? 1 : 0] + '"><span class="em">' + c.em + '</span>' + (i === dia ? 'In my own words: write or speak freely' : esc(c.short)) + '</button>';
  el.innerHTML =
    '<div class="top"><span class="muted small">' + esc(nice(d)) + '</span><span class="row" style="gap:2px">' +
    '<button class="icon" data-go="write" aria-label="Front page" style="font-size:20px">✍️</button>' +
    '<button class="icon" data-go="compass" aria-label="Compass" style="font-size:20px">🧭</button>' +
    '<button class="icon" data-go="history" aria-label="History">' + ICON.book + '</button>' +
    '<button class="icon" data-go="settings" aria-label="Settings">' + ICON.gear + '</button></span></div>' +
    arc(dayP) +
    '<h1>' + greeting() + ', ' + esc(S.name) + '</h1>' +
    (en.morning ? '<p class="muted">You started the day feeling ' + esc(FACES[en.morning.feel - 1][1].toLowerCase()) + '.' + (en.morning.test ? ' Today\'s test: ' + esc(en.morning.test) + '.' : '') + '</p>' : '') +
    notesCard(en, true) +
    '<button class="card build" data-go="history">' + temple(stones) + '<span><b>' + (inTemple ? inTemple + (inTemple === 1 ? ' stone laid' : ' stones laid') : 'Lay the first stone tonight') + '</b>' +
    '<span class="muted small">Every day you write lays one stone. 365 of them build the temple.</span>' +
    '<span class="muted small">Written ' + recent(28).length + ' of the last 28 days.' + (won ? ' ' + hm(won) + ' won back from the screen.' : '') + '</span></span></button>' +
    '<div class="card plan"><div class="spread"><h2 style="margin:0">Today\'s plan</h2><span class="muted small">' + plan.filter((p) => p.done).length + ' of ' + plan.length + ' done</span></div>' +
    (plan.length ? '<ul>' + plan.map((p, i) => '<li><button class="tick' + (p.done ? ' on' : '') + '" data-tick="' + i + '" aria-label="Done">' + (p.done ? '✓' : '') + '</button><div><div class="' + (p.done ? 'done-t' : '') + '">' + esc(p.what) + '</div>' + (p.line ? '<div class="muted small">' + esc(p.line) + '</div>' : '') + '</div></li>').join('') + '</ul>'
      : '<p class="muted small">Tonight\'s journal ends with tomorrow\'s plan. It shows up here next morning.</p>') + '</div>' +
    '<div class="card"><h2 style="margin:0 0 10px">Right now</h2><div class="now">' +
    '<button class="act' + (T ? ' live' : '') + '" data-timer><span class="em">' + (T ? '⏹' : '▶️') + '</span><span><b>' + (T ? 'Stop and log' : 'Start a sitting') + '</b><span class="muted" id="tm">' + (T ? clock() : 'Study or deep work') + '</span></span></button>' +
    '<button class="act" data-go="surf"><span class="em">🌊</span><span><b>Urge to scroll</b><span class="muted">Ride it for a minute</span></span></button>' +
    '<button class="act" data-water><span class="em">💧</span><span><b>Glass of water</b><span class="muted" id="wt">' + num(get(en, 'body.water')) + ' of ' + S.waterTarget + ' today</span></span></button>' +
    '<button class="act" data-quick="' + dia + '"><span class="em">✍️</span><span><b>Write a line</b><span class="muted">' + (words(en) ? words(en) + ' words so far' : 'In my own words') + '</span></span></button>' +
    '</div></div>' +
    claudeCard(addDays(d, -1), 'Claude on yesterday', true) +
    '<div class="card"><div class="spread"><h2 style="margin:0">Today\'s pages</h2><span class="muted small">' + touched + ' of ' + CHAPTERS.length + ' touched</span></div>' +
    '<p class="muted small" style="margin:2px 0 10px">Enter it when it happens. Memory at night is a poor witness.</p><div class="tiles">' +
    CHAPTERS.map((c, i) => (i === dia ? '' : tile(c, i))).join('') + tile(CHAPTERS[dia], dia) + '</div></div>' +
    whyCard(d) +
    '<div class="card"><div class="spread"><h2 style="margin:0">This week</h2><span class="muted small">' + weekStreak() + '</span></div>' + weekRow(d) + '</div>' +
    '<div class="card">' + lineHtml(lineFor('home', d)) + '</div>' +
    '<p class="muted small" id="sync">' + esc(S.driveUrl ? syncState : 'Drive not linked yet. Settings, Link Google Drive.') + '</p>' +
    '<div class="nav"><div class="in"' + (en.done ? ' style="grid-template-columns:1fr"' : '') + '>' +
    (en.done ? '<button class="btn ghost" data-report="' + d + '">See today\'s report</button>'
      : '<button class="btn ghost" data-go="short" style="font-size:15px;padding:15px 6px">2-min day</button><button class="btn" data-start>' + (started ? 'Continue the journal' : 'Write tonight\'s journal') + '</button>') + '</div></div>';
  el.querySelectorAll('[data-delnote]').forEach((b) => b.onclick = () => {
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Delete?'; b.style.color = 'var(--bad)'; return; }
    en.notes = notesOf(en).filter((x) => String(x.t) !== b.dataset.delnote); touch(en); render();
  });
  el.querySelectorAll('[data-tick]').forEach((b) => b.onclick = () => { const p = plan[+b.dataset.tick]; p.done = !p.done; p.state = p.done ? 'Done' : undefined; touch(en); buzz(); render(); });
  el.querySelectorAll('[data-quick]').forEach((b) => b.onclick = () => go({ name: 'chapter', i: +b.dataset.quick, date: d, quick: true }));
  el.querySelector('[data-timer]').onclick = timerToggle;
  el.querySelector('[data-water]').onclick = () => { set(en, 'body.water', num(get(en, 'body.water')) + 1); touch(en); buzz(); $('#wt').textContent = get(en, 'body.water') + ' of ' + S.waterTarget + ' today'; };
  if (T) tick = setInterval(() => { const t = $('#tm'); if (t && T) t.textContent = clock(); }, 1000);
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
/* ---- Claude's analysis (4.0) ----
   Column C is written in sections so it reads as cards, not a wall of text:
     #TITLE|bad|ok|good      starts a topic card (status colours its edge)
     Label | yours | target | bad|ok|good    a table row (4th cell optional)
     - point                  a bullet
     > Fix: ...               the fix for that topic, shown as a callout
   Old free-text rows (no #) still show as before. Cards rise in one after another (stagger capped
   at about 0.6 s), table rows slide in, the score ring fills. Reduced-motion phones get no movement. */
const TOPIC_ICON = { missed: '📝', thinking: '💭', idea: '💡', verdict: '⚖️', words: '✍️', sleep: '🌙', study: '📚', work: '📚', phone: '📱', food: '🍽️', body: '🍽️', mood: '🌦️', people: '👥', temper: '🔥', character: '🪷', goals: '🧭', money: '💰', private: '🔒', wrong: '✗', right: '✓', improve: '🛠️', one: '🎯', question: '❓', pattern: '📈' };
function topicIcon(t) { const k = Object.keys(TOPIC_ICON).find((x) => t.toLowerCase().includes(x)); return k ? TOPIC_ICON[k] : '•'; }
function parseAnalysis(text) {
  if (!/^#/m.test(text || '')) return null;
  const out = []; let cur = null;
  String(text).split('\n').forEach((raw) => {
    const l = raw.trim(); if (!l) return;
    if (l[0] === '#') { const [t, st] = l.slice(1).split('|').map((x) => x.trim()); cur = { title: t, st: (st || '').toLowerCase(), rows: [], items: [] }; out.push(cur); return; }
    if (!cur) { cur = { title: 'Note', st: '', rows: [], items: [] }; out.push(cur); }
    if (l.includes(' | ')) { const c = l.split(' | ').map((x) => x.trim()); cur.rows.push(c); return; }
    if (l[0] === '>') { cur.items.push({ fix: l.replace(/^>\s*/, '') }); return; }
    cur.items.push({ b: l.replace(/^[-•]\s*/, '') });
  });
  return out;
}
function ring(score) {
  const r = 26, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, +score || 0));
  return '<svg class="ring" viewBox="0 0 64 64" style="--c:' + c.toFixed(1) + ';--o:' + (c * (1 - v / 100)).toFixed(1) + '"><circle cx="32" cy="32" r="' + r + '" class="rb"/><circle cx="32" cy="32" r="' + r + '" class="rf ' + (v >= 60 ? 'good' : v >= 35 ? 'ok' : 'bad') + '"/><text x="32" y="37" text-anchor="middle">' + v + '</text></svg>';
}
function sectionHtml(sec, i, date) {
  const delay = 'style="animation-delay:' + Math.min(i * 60, 600) + 'ms"';
  const isV = /verdict/i.test(sec.title);
  return '<details class="an ' + (sec.st || 'plain') + (isV ? ' verdict' : '') + '" open ' + delay + '><summary><span class="ti">' + topicIcon(sec.title) + '</span><span class="tt">' + esc(sec.title) + '</span>' +
    (sec.st ? '<span class="pill ' + sec.st + '">' + ({ bad: 'Needs work', ok: 'Half way', good: 'Good' }[sec.st] || esc(sec.st)) + '</span>' : '') + '</summary>' +
    (isV && E[date] && E[date].score != null ? '<div class="vrow">' + ring(E[date].score) + '<span class="muted small">Day score out of 100</span></div>' : '') +
    (sec.rows.length ? '<div class="atab"><span class="h"></span><span class="h">You</span><span class="h">Aim</span>' + sec.rows.map((r, k) =>
      '<span class="cell" style="animation-delay:' + Math.min(i * 60 + 120 + k * 50, 1100) + 'ms">' + esc(r[0]) + '</span><span class="cell you ' + (r[3] || '').toLowerCase() + '" style="animation-delay:' + Math.min(i * 60 + 120 + k * 50, 1100) + 'ms">' + esc(r[1] || '') + '</span><span class="cell muted" style="animation-delay:' + Math.min(i * 60 + 120 + k * 50, 1100) + 'ms">' + esc(r[2] || '') + '</span>').join('') + '</div>' : '') +
    (sec.items.length ? '<ul class="pts">' + sec.items.map((x) => x.fix ? '<li class="fix">' + esc(x.fix) + '</li>' : '<li>' + esc(x.b) + '</li>').join('') + '</ul>' : '') + '</details>';
}
function claudeCard(date, title, compact) {
  const a = A[date];
  if (!a || !a.text) return '';
  const secs = parseAnalysis(a.text);
  if (!secs) return '<div class="card"><h2 style="margin:0 0 6px">' + title + '</h2><p class="claude">' + esc(a.text) + '</p>' +
    (a.swap ? '<div class="swap">' + esc(a.swap) + '</div>' : '') + (a.weekly ? '<p class="muted small claude">' + esc(a.weekly) + '</p>' : '') + '</div>';
  const pick = compact ? secs.filter((x) => /verdict|one thing/i.test(x.title)) : secs;
  return '<div class="anwrap"><h2 style="margin:18px 0 6px">' + title + '</h2>' + pick.map((x, i) => sectionHtml(x, i, date)).join('') +
    (a.swap ? '<div class="card swap-card an" style="animation-delay:' + Math.min(pick.length * 60, 660) + 'ms"><b>Tomorrow, instead of that, this:</b><p>' + esc(a.swap) + '</p></div>' : '') +
    (compact ? '<button class="btn ghost" data-full="' + date + '" style="margin-top:8px">Read the full analysis, topic by topic</button>' : (a.weekly ? '<div class="card an"><b>Patterns and reviews</b><p class="small claude">' + esc(a.weekly) + '</p></div>' : '')) + '</div>';
}

/* ---- Morning ---- */
function Morning(el) {
  const d = today(); paint('tomorrow'); carryPlan(d);
  const en = entry(d), plan = en.plan || [], y = E[addDays(d, -1)], pw = y && get(y, 'tomorrow.wake');
  let feel = 0, energy = 0;
  el.innerHTML = heroHtml(SCENE.tomorrow(y)) +
    '<h1>Suprabhat, ' + esc(S.name) + '</h1><p class="muted">' + esc(nice(d)) + (pw ? '. You planned to wake at ' + esc(pw) + '.' : '') + '</p>' +
    lineHtml(lineFor('home', d)) +
    '<div class="q"><span class="label">How are you feeling this morning?</span><div class="faces">' + FACES.map((f, i) => '<button class="face" data-f="' + (i + 1) + '" aria-label="' + f[1] + '">' + f[0] + '</button>').join('') + '</div></div>' +
    '<div class="q"><span class="label">Energy</span><div class="dots">' + [1, 2, 3, 4, 5].map((n) => '<button class="dot" data-en="' + n + '">' + n + '</button>').join('') + '</div></div>' +
    '<div class="q"><label for="test">What will test you today?<span class="hint">name it now, meet it ready</span></label><input type="text" id="test" placeholder="e.g. the phone after lunch"></div>' +
    (plan.length ? '<h2>You planned for today</h2><div class="card plan"><ul>' + plan.map((p) => '<li><span class="tick"></span><div><div>' + esc(p.what) + '</div>' + (p.line ? '<div class="muted small">' + esc(p.line) + '</div>' : '') + '</div></li>').join('') + '</ul>' +
      (en.planGuard ? '<div class="swap small">' + esc(en.planGuard) + '</div>' : '') + '</div>' : '<p class="muted" style="margin-top:16px">No plan from last night. Write one tonight and it will be waiting here.</p>') +
    claudeCard(addDays(d, -1), 'Claude on yesterday', true) +
    '<div class="nav"><div class="in" style="grid-template-columns:1fr 2fr"><button class="btn ghost" data-skip>Later</button><button class="btn" data-go-day disabled>Start the day</button></div></div>';
  const ready = () => { el.querySelector('[data-go-day]').disabled = !feel; };
  el.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { feel = +b.dataset.f; el.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === b)); ready(); });
  el.querySelectorAll('[data-en]').forEach((b) => b.onclick = () => { energy = +b.dataset.en; el.querySelectorAll('[data-en]').forEach((x) => x.classList.toggle('on', +x.dataset.en <= energy)); });
  el.querySelector('[data-go-day]').onclick = () => { en.morning = { feel, energy, test: el.querySelector('#test').value.trim() || undefined, at: Date.now() }; touch(en); buzz(); go({ name: 'home' }, true); toast('Have a focused day'); };
  el.querySelector('[data-skip]').onclick = () => go({ name: 'home', skipMorning: true }, true);
}

/* ---- Chapter (night check-in) ---- */
// Draws a list of fields into box. A field that changes what should be shown calls the redraw it is given.
function drawFields(box, fields, en) {
  const draw = () => {
    const y = scrollY;
    box.innerHTML = '';
    fields.forEach((f) => { if (f.show && !f.show(en)) return; const q = document.createElement('div'); q.className = 'q'; FIELD[f.t](q, f, en, draw); box.appendChild(q); });
    scrollTo(0, y);
  };
  draw();
}
// The scene at the top of a page is redrawn from the entry after every change, so the picture follows what you enter.
const liveScene = (el, make) => { afterTouch = () => { const s = el.querySelector('#hero .scene'); if (s) s.outerHTML = make(); }; };
// Opened from the journal button it is one step of the night check-in. Opened from Home's pages or "Right now"
// (view.quick) it is a single page that saves and returns home without moving the check-in forward.
function Chapter(el) {
  const d = view.date || today(), en = entry(d), i = view.i || 0, ch = CHAPTERS[i], quick = !!view.quick;
  paint(ch.id);
  el.innerHTML = heroHtml(SCENE[ch.id](en), backBtn('Close'), quick ? 'Saved as you type' : (i + 1) + ' of ' + CHAPTERS.length) +
    '<h1>' + esc(ch.title) + '</h1>' + (ch.sub ? '<p class="muted">' + esc(ch.sub) + '</p>' : '') + lineHtml(lineFor(ch.id, d)) +
    '<datalist id="dl-people">' + S.people.map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
    '<datalist id="dl-apps">' + S.apps.map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
    '<div id="fields"></div>' +
    '<div class="nav"><div class="in"' + (quick ? ' style="grid-template-columns:1fr"' : '') + '>' +
    (quick ? '<button class="btn" data-home>Done</button>'
      : '<button class="btn ghost" data-prev>' + (i ? 'Back' : 'Home') + '</button><button class="btn" data-next>' + (i === CHAPTERS.length - 1 ? 'Finish the day' : 'Next') + '</button>') + '</div></div>';
  drawFields(el.querySelector('#fields'), ch.fields.concat(ASKS[ch.id] ? [{ t: 'ask', id: ch.id }] : []), en);
  liveScene(el, () => SCENE[ch.id](en));
  el.querySelectorAll('[data-home]').forEach((b) => b.onclick = () => go({ name: 'home', skipMorning: true }));
  if (quick) return;
  el.querySelector('[data-prev]').onclick = () => i ? go({ name: 'chapter', i: i - 1, date: d }) : go({ name: 'home', skipMorning: true });
  el.querySelector('[data-next]').onclick = () => {
    en.step = Math.max(en.step || 0, i + 1);
    if (i === CHAPTERS.length - 1) { en.done = true; en.short = false; touch(en); syncOne(d); buzz(30); go({ name: 'report', date: d, fresh: true }); }
    else { touch(en); go({ name: 'chapter', i: i + 1, date: d }); }
  };
}

const label = (f) => f.label ? '<span class="label">' + esc(f.label) + (f.hint ? '<span class="hint">' + esc(f.hint) + '</span>' : '') + '</span>' : '';
function chipsHtml(opts, on) { return '<div class="chips">' + opts.map((o) => '<button class="chip' + (on(o) ? ' on' : '') + '" data-o="' + esc(o) + '">' + esc(o) + '</button>').join('') + '</div>'; }
// A stepper whose number can also be typed, so any exact count goes in.
function stepper(val, unit) {
  return '<div class="stepper"><button data-d="-1" aria-label="Less">−</button><input type="number" inputmode="decimal" value="' + fmtNum(val) + '" aria-label="' + esc(unit || 'Number') + '"><span class="u">' + esc(unit || '') + '</span><button data-d="1" aria-label="More">+</button></div>';
}
const fmtNum = (v) => (Math.round(num(v) * 10) / 10).toString();
function bindStepper(node, getV, setV, step, min) {
  const inp = node.querySelector('.stepper input');
  node.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => {
    const v = Math.max(min || 0, Math.round((num(getV()) + step * +b.dataset.d) * 10) / 10);
    setV(v); inp.value = fmtNum(v);
  });
  inp.oninput = () => { const v = parseFloat(inp.value); setV(isNaN(v) ? 0 : Math.max(min || 0, v)); };
}
// Exact time: one box for hours, one for minutes. Typing 90 in minutes becomes 1 h 30 min when you leave the box.
function durHtml(min) {
  min = Math.round(num(min));
  return '<div class="dur"><input type="number" inputmode="numeric" min="0" data-h placeholder="0" value="' + (min ? Math.floor(min / 60) : '') + '" aria-label="Hours"><span>h</span>' +
    '<input type="number" inputmode="numeric" min="0" data-m placeholder="0" value="' + (min ? min % 60 : '') + '" aria-label="Minutes"><span>min</span></div>';
}
function bindDur(node, onMin) {
  const H = node.querySelector('[data-h]'), M = node.querySelector('[data-m]');
  const read = () => Math.max(0, Math.round((parseFloat(H.value) || 0) * 60 + (parseFloat(M.value) || 0)));
  H.oninput = M.oninput = () => onMin(read());
  H.onchange = M.onchange = () => { const t = read(); H.value = t ? Math.floor(t / 60) : ''; M.value = t ? t % 60 : ''; };
}
function setDurDom(key, min) {
  const w = document.querySelector('[data-durkey="' + key + '"]');
  if (!w || w.contains(document.activeElement)) return;
  w.querySelector('[data-h]').value = min ? Math.floor(min / 60) : ''; w.querySelector('[data-m]').value = min ? min % 60 : '';
}
function textBox(f, val, ph) {
  return '<div class="tx"><textarea rows="2" placeholder="' + esc(ph || '') + '">' + esc(val || '') + '</textarea>' +
    (('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) ? '<button class="mic" aria-label="Speak">' + ICON.mic + '</button>' : '') + '</div>';
}
// long: keep listening until the mic is tapped again (the free page). Otherwise one phrase per tap.
function bindText(node, onText, long) {
  const ta = node.querySelector('textarea'), mic = node.querySelector('.mic');
  ta.oninput = () => onText(ta.value);
  if (!mic) return;
  let rec = null;
  const off = () => { mic.classList.remove('live'); rec = null; };
  mic.onclick = () => {
    if (rec) { rec.stop(); return; }
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    rec = new R(); rec.lang = S.lang; rec.interimResults = false; rec.continuous = !!long;
    mic.classList.add('live');
    rec.onresult = (ev) => {
      for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) ta.value += (!ta.value || /\s$/.test(ta.value) ? '' : ' ') + ev.results[i][0].transcript.trim();
      onText(ta.value);
    };
    rec.onend = off;
    rec.onerror = () => { off(); toast('Voice not available right now'); };
    try { rec.start(); } catch (e) { off(); }
  };
}

// Field types. Each draws itself into q and writes straight into the entry.
const FIELD = {
  faces(q, f, en, redraw) {
    q.innerHTML = '<div class="faces">' + FACES.map((x, i) => '<button class="face' + (get(en, f.k) === i + 1 ? ' on' : '') + '" data-v="' + (i + 1) + '" aria-label="' + x[1] + '">' + x[0] + '</button>').join('') + '</div>';
    q.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { set(en, f.k, +b.dataset.v); touch(en); redraw(); });
  },
  // chips: one or many. opts may be a function. sticky: starts from the last day's answer (the week's focus virtue).
  chips(q, f, en, redraw) {
    if (f.sticky && get(en, f.k) == null) { const l = lastValue(f.k, en.date); if (l != null) set(en, f.k, l); }
    const cur = get(en, f.k), opts = typeof f.opts === 'function' ? f.opts() : f.opts;
    q.innerHTML = label(f) + chipsHtml(opts, (o) => f.one ? cur === o : (cur || []).includes(o));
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
    q.innerHTML = label(f) + stepper(get(en, f.k), f.unit);
    bindStepper(q, () => get(en, f.k), (v) => { set(en, f.k, v); touch(en); }, f.step || 1);
  },
  num(q, f, en) {
    q.innerHTML = label(f) + '<div class="row"><input type="number" inputmode="decimal" step="0.1" style="max-width:140px" value="' + esc(get(en, f.k) == null ? '' : get(en, f.k)) + '"><span class="muted">' + esc(f.unit) + '</span></div>';
    const last = lastValue(f.k, en.date);
    if (last != null) q.insertAdjacentHTML('beforeend', '<p class="muted small">Last time: ' + last + ' ' + esc(f.unit) + '</p>');
    q.querySelector('input').oninput = (ev) => { const v = parseFloat(ev.target.value); set(en, f.k, isNaN(v) ? undefined : v); touch(en); };
  },
  time(q, f, en, redraw) {
    q.innerHTML = label(f) + '<input type="time" style="max-width:160px" value="' + esc(get(en, f.k) || '') + '">';
    q.querySelector('input').oninput = (ev) => { set(en, f.k, ev.target.value); touch(en); };
    if (f.redraw) q.querySelector('input').addEventListener('input', () => document.querySelectorAll('.q').forEach((n) => n.refresh && n.refresh()));
  },
  // dur: hours and minutes. Stored as minutes, or as decimal hours when f.as is 'h' (the 1.x keys).
  dur(q, f, en) {
    const cur = f.as === 'h' ? h2m(get(en, f.k)) : num(get(en, f.k));
    q.innerHTML = label(f) + '<div data-durkey="' + f.k + '">' + durHtml(cur) + '</div>';
    bindDur(q, (m) => { set(en, f.k, f.as === 'h' ? m2h(m) : m); touch(en); });
  },
  // info: one computed line (e.g. night sleep). It refreshes in place when a field marked redraw changes.
  info(q, f, en) { q.style.margin = '6px 0 0'; q.refresh = () => { q.innerHTML = '<p class="muted small" style="margin:0">' + esc(f.text(en)) + '</p>'; }; q.refresh(); },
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
  // The 24-hour account. Rows that another chapter already answers (study, sleep ...) are filled in when empty.
  hours(q, f, en, redraw) {
    if (!get(en, f.k)) set(en, f.k, {});
    const h = get(en, f.k);
    Object.keys(AUTO).forEach((k) => { if (h[k] == null && AUTO[k](en) > 0) h[k] = m2h(AUTO[k](en)); });
    const total = () => HOURS.reduce((a, [k]) => a + h2m(h[k]), 0);
    const bar = () => {
      const t = total(), left = 1440 - t;
      return '<div class="total">' + HOURS.map(([k, , c]) => '<span style="width:' + (h2m(h[k]) / 1440 * 100) + '%;background:' + c + '"></span>').join('') + '</div><p class="small ' + (left < 0 ? 'down' : 'muted') + '">' + hm(t) + ' of 24 h. ' +
        (left > 0 ? 'Not accounted for: ' + hm(left) + '.' : left < 0 ? 'That is ' + hm(-left) + ' more than a day. Check the numbers.' : 'Every minute placed.') + '</p>';
    };
    q.innerHTML = label(f) + '<div class="hours">' + HOURS.map(([k, n, c]) => '<span class="name"><i class="sw" style="background:' + c + '"></i>' + esc(n) + '</span><div data-k="' + k + '">' + durHtml(h2m(h[k])) + '</div>').join('') + '</div><div data-bar>' + bar() + '</div>' +
      '<button class="link" data-refill>Refill study, sleep, prayer and the rest from my answers</button>' +
      (get(en, 'phone.screen') ? '<p class="muted small">Your screen time today was ' + hm(h2m(get(en, 'phone.screen'))) + '. Split it honestly between study and the phone rows.</p>' : '');
    q.querySelectorAll('[data-k]').forEach((w) => bindDur(w, (m) => { h[w.dataset.k] = m2h(m); touch(en); q.querySelector('[data-bar]').innerHTML = bar(); }));
    q.querySelector('[data-refill]').onclick = () => { Object.keys(AUTO).forEach((k) => { if (AUTO[k](en) > 0) h[k] = m2h(AUTO[k](en)); }); touch(en); redraw(); };
  },
  meals(q, f, en, redraw) {
    q.innerHTML = label(f) + MEALS.map(([k, n]) => '<div class="meal" data-m="' + k + '"><span class="muted" style="padding-top:7px">' + n + '</span>' +
      chipsHtml(MEAL_KIND, (o) => get(en, 'body.meals.' + k + '.kind') === o) +
      '<input type="text" data-f="what" placeholder="What did you eat?" value="' + esc(get(en, 'body.meals.' + k + '.what') || '') + '">' +
      '<input type="text" data-f="qty" placeholder="How much: 2 roti, 1 bowl dal" value="' + esc(get(en, 'body.meals.' + k + '.qty') || '') + '"></div>').join('');
    q.querySelectorAll('[data-m]').forEach((m) => {
      const k = m.dataset.m;
      m.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => { const cur = get(en, 'body.meals.' + k + '.kind'); set(en, 'body.meals.' + k + '.kind', cur === b.dataset.o ? undefined : b.dataset.o); touch(en); redraw(); });
      m.querySelectorAll('input').forEach((inp) => inp.oninput = () => { set(en, 'body.meals.' + k + '.' + inp.dataset.f, inp.value); touch(en); });
    });
  },
  // rows: a list of cards, each with the columns in f.cols. One renderer for naps, bites, study sittings,
  // people, anger, outings and money. Column types: text, num, time, dur, long (with mic), one, many (chips).
  rows(q, f, en, redraw) {
    let rows = get(en, f.k);
    if (!rows) { rows = f.start ? [{}] : []; set(en, f.k, rows); }
    const cell = (c, r) => {
      const v = r[c.f];
      let h = '';
      if (c.t === 'text') h = '<input type="text" data-c="' + c.f + '" placeholder="' + esc(c.ph || '') + '" value="' + esc(v || '') + '"' + (c.list ? ' list="dl-' + c.list + '"' : '') + '>';
      else if (c.t === 'num') h = '<input type="number" inputmode="decimal" data-c="' + c.f + '" placeholder="' + esc(c.ph || '') + '" value="' + esc(v == null ? '' : v) + '">';
      else if (c.t === 'time') h = '<input type="time" data-c="' + c.f + '" value="' + esc(v || '') + '">';
      else if (c.t === 'dur') h = '<div data-dur="' + c.f + '">' + durHtml(v) + '</div>';
      else if (c.t === 'long') h = '<div data-long="' + c.f + '">' + textBox(c, v, c.ph) + '</div>';
      else h = '<div data-chips="' + c.f + '"' + (c.t === 'many' ? ' data-many="1"' : '') + '>' + chipsHtml(c.opts, (o) => (c.t === 'one' ? v === o : (v || []).includes(o))) + '</div>';
      return '<div class="cell' + (c.half ? ' half' : '') + '">' + (c.label ? '<span class="mini">' + esc(c.label) + '</span>' : '') + h + '</div>';
    };
    q.innerHTML = label(f) +
      (f.quick ? '<div class="chips" style="margin-bottom:10px">' + f.quick().map((n) => '<button class="chip' + (rows.some((r) => r[f.quickKey] === n) ? ' on' : '') + '" data-quick="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div>' : '') +
      rows.map((r, i) => '<div class="rowcard" data-r="' + i + '"><button class="x" data-x aria-label="Remove">×</button>' + f.cols.map((c) => cell(c, r)).join('') + '</div>').join('') +
      '<p class="muted small" data-sum></p><button class="link" data-add>+ ' + esc(f.add || 'Add') + '</button>';
    const upd = () => { q.querySelector('[data-sum]').textContent = f.sum ? f.sum(rows, en) : ''; };
    q.querySelectorAll('.rowcard').forEach((card) => {
      const r = rows[+card.dataset.r];
      card.querySelectorAll('input[data-c]').forEach((inp) => {
        const c = f.cols.find((x) => x.f === inp.dataset.c);
        inp.oninput = () => { r[c.f] = c.t === 'num' ? (inp.value === '' || isNaN(parseFloat(inp.value)) ? undefined : parseFloat(inp.value)) : inp.value; touch(en); upd(); };
        if (c.list === 'people') inp.onchange = () => { const v = inp.value.trim(); if (v && !S.people.includes(v)) { S.people.push(v); saveSettings(); } };
      });
      card.querySelectorAll('[data-dur]').forEach((w) => bindDur(w, (m) => { r[w.dataset.dur] = m; touch(en); upd(); }));
      card.querySelectorAll('[data-long]').forEach((w) => bindText(w, (v) => { r[w.dataset.long] = v; touch(en); }));
      card.querySelectorAll('[data-chips]').forEach((w) => w.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => {
        const k = w.dataset.chips, o = b.dataset.o;
        if (w.dataset.many) { const a = (r[k] || []).slice(); r[k] = a.includes(o) ? a.filter((x) => x !== o) : a.concat(o); } else r[k] = r[k] === o ? undefined : o;
        touch(en); redraw();
      }));
      card.querySelector('[data-x]').onclick = () => { rows.splice(+card.dataset.r, 1); touch(en); redraw(); };
    });
    q.querySelectorAll('[data-quick]').forEach((b) => b.onclick = () => {
      const n = b.dataset.quick, at = rows.findIndex((r) => r[f.quickKey] === n);
      if (at >= 0) rows.splice(at, 1); else rows.push({ [f.quickKey]: n, times: 1 });
      touch(en); redraw();
    });
    q.querySelector('[data-add]').onclick = () => { rows.push({}); touch(en); redraw(); };
    upd();
  },
  // apps: minutes per app, from Digital Wellbeing. The list is in Settings data (S.apps) and grows with "Add".
  apps(q, f, en, redraw) {
    if (!get(en, f.k)) set(en, f.k, {});
    const cur = get(en, f.k);
    if (cur.YouTube == null && get(en, 'phone.youtube')) cur.YouTube = get(en, 'phone.youtube');   // a day written in 1.x
    const names = S.apps.concat(Object.keys(cur).filter((n) => !S.apps.includes(n)));
    const sumText = () => {
      const t = Object.values(cur).reduce((a, b) => a + num(b), 0), scr = h2m(get(en, 'phone.screen'));
      if (!t) return 'Digital Wellbeing, Dashboard: copy each app as it is shown.';
      return 'Apps add up to ' + hm(t) + (scr ? ' of ' + hm(scr) + ' screen time.' + (t > scr ? ' More than the total: check the numbers.' : ' The other ' + hm(scr - t) + ' went where?') : '.');
    };
    q.innerHTML = label(f) + '<div class="hours">' + names.map((n) => '<span class="name">' + esc(n) + '</span><div data-app="' + esc(n) + '">' + durHtml(cur[n]) + '</div>').join('') + '</div>' +
      '<p class="muted small" data-sum>' + esc(sumText()) + '</p><div class="row" style="margin-top:8px"><input type="text" placeholder="Another app"><button class="link" data-add style="white-space:nowrap">Add</button></div>';
    q.querySelectorAll('[data-app]').forEach((w) => bindDur(w, (m) => {
      cur[w.dataset.app] = m; if (w.dataset.app === 'YouTube') set(en, 'phone.youtube', m);
      touch(en); q.querySelector('[data-sum]').textContent = sumText();
    }));
    q.querySelector('[data-add]').onclick = () => {
      const v = q.querySelector('input[type=text]').value.trim(); if (!v) return;
      if (!S.apps.includes(v)) { S.apps.push(v); saveSettings(); }
      redraw();
    };
  },
  // kept: shows what you promised last night and asks whether you did it.
  kept(q, f, en, redraw) {
    const y = E[addDays(en.date, -1)], said = y && (get(y, 'reflect.change') || '').trim(), swap = A[addDays(en.date, -1)] && A[addDays(en.date, -1)].swap;
    if (!said && !swap) { q.style.margin = '0'; return; }
    const cur = get(en, f.k);
    q.innerHTML = '<span class="label">Yesterday you were to change this</span>' + (said ? '<div class="swap">' + esc(said) + '</div>' : '') + (swap ? '<div class="swap">' + esc(swap) + '</div>' : '') +
      '<span class="mini" style="margin-top:8px">Did you?</span>' + chipsHtml(['Yes', 'Partly', 'No'], (o) => cur === o);
    q.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => { set(en, f.k, cur === b.dataset.o ? undefined : b.dataset.o); touch(en); redraw(); });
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
    q.innerHTML = g.slice(0, f.n || 3).map((x, i) => '<div class="goal" data-g="' + i + '"><div class="n">Goal ' + (i + 1) + (i === 0 ? ', the most important' : '') + '</div>' +
      '<input type="text" data-f="what" placeholder="' + ['Finish Pharmacology chapter 5', 'Walk 30 minutes', 'Sleep by 11'][i] + '" value="' + esc(x.what || '') + '">' +
      '<div class="pair"><input type="time" data-f="when" value="' + esc(x.when || '') + '"><input type="text" data-f="where" placeholder="Where" value="' + esc(x.where || '') + '"></div>' +
      '<div class="preview">' + esc(ifThen(x)) + '</div></div>').join('');
    q.querySelectorAll('[data-g] input').forEach((inp) => inp.oninput = () => {
      const box = inp.closest('[data-g]'), x = g[+box.dataset.g]; x[inp.dataset.f] = inp.value; touch(en);
      box.querySelector('.preview').textContent = ifThen(x);
    });
  },
  // wheel: the feeling in two taps. Stores the family in mood.core and the exact word in f.k.
  wheel(q, f, en, redraw) {
    const core = get(en, 'mood.core'), word = get(en, f.k);
    q.innerHTML = label(f) + '<div data-core>' + chipsHtml(Object.keys(CORE), (o) => o === core) + '</div>' +
      (core ? '<div data-word style="margin-top:10px">' + chipsHtml(CORE[core], (o) => o === word) + '</div>' : word ? '<p class="muted small">Earlier: ' + esc(word) + '</p>' : '');
    q.querySelectorAll('[data-core] [data-o]').forEach((b) => b.onclick = () => {
      const o = b.dataset.o === core ? undefined : b.dataset.o;
      set(en, 'mood.core', o); if (!o || !CORE[o].includes(word)) set(en, f.k, undefined);
      touch(en); redraw();
    });
    q.querySelectorAll('[data-word] [data-o]').forEach((b) => b.onclick = () => { set(en, f.k, word === b.dataset.o ? undefined : b.dataset.o); touch(en); redraw(); });
  },
  // virtues: each one kept or slipped. The lotus at the top of the page shows them as petals.
  virtues(q, f, en, redraw) {
    const cur = get(en, f.k) || {};
    q.innerHTML = label(f) + '<div class="card" style="margin:0">' + VIRTUES.map(([k, n, how]) => '<div class="vrow" data-v="' + k + '"><div><b>' + n + '</b><div class="muted small">' + how + '</div></div>' +
      chipsHtml(['Kept', 'Slipped'], (o) => cur[k] === o) + '</div>').join('') + '</div>';
    q.querySelectorAll('[data-v]').forEach((row) => row.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => {
      set(en, f.k + '.' + row.dataset.v, cur[row.dataset.v] === b.dataset.o ? undefined : b.dataset.o); touch(en); redraw();
    }));
  },
  // planCheck: today's plan, each goal done, partly or missed, and what got in the way.
  planCheck(q, f, en, redraw) {
    const plan = en.plan || [];
    if (!plan.length) { q.style.margin = '0'; return; }
    const state = (p) => p.state || (p.done ? 'Done' : '');
    q.innerHTML = '<span class="label">Today\'s plan, honestly</span>' + plan.map((p, i) => '<div class="goal" data-p="' + i + '"><div>' + esc(p.what) + '</div>' + (p.line ? '<div class="muted small">' + esc(p.line) + '</div>' : '') +
      '<div data-s style="margin-top:8px">' + chipsHtml(['Done', 'Partly', 'Missed'], (o) => state(p) === o) + '</div>' +
      (state(p) && state(p) !== 'Done' ? '<span class="mini" style="margin-top:10px">What got in the way?</span><div data-y>' + chipsHtml(WHYNOT, (o) => p.why === o) + '</div>' : '') + '</div>').join('');
    q.querySelectorAll('[data-p]').forEach((box) => {
      const p = plan[+box.dataset.p];
      box.querySelectorAll('[data-s] [data-o]').forEach((b) => b.onclick = () => { p.state = state(p) === b.dataset.o ? undefined : b.dataset.o; p.done = p.state === 'Done'; if (p.done) p.why = undefined; touch(en); redraw(); });
      box.querySelectorAll('[data-y] [data-o]').forEach((b) => b.onclick = () => { p.why = p.why === b.dataset.o ? undefined : b.dataset.o; touch(en); redraw(); });
    });
  },
  // ask: one open question per page per day (ASKS in art.js). The question is stored with the answer so Claude reads both.
  ask(q, f, en, redraw) {
    const pool = ASKS[f.id], cur = get(en, 'ask.' + f.id) || {};
    let at = pool.indexOf(cur.q);
    if (at < 0) at = (dayNo(en.date) + f.id.length) % pool.length;
    q.className = 'q askq';
    q.innerHTML = '<div class="spread"><span class="label" style="margin:0">One question, answered honestly</span><button class="link small" data-other>Another</button></div><p class="asktext">' + esc(pool[at]) + '</p>' + textBox(f, cur.a, 'Say more. Type or speak.');
    bindText(q, (v) => { set(en, 'ask.' + f.id, { q: pool[at], a: v }); touch(en); });
    q.querySelector('[data-other]').onclick = () => { set(en, 'ask.' + f.id, { q: pool[(at + 1) % pool.length], a: q.querySelector('textarea').value }); saveEntries(); redraw(); };
  },
  // diary: the free page. Ruled paper, starter lines, a time stamp, and a mic that keeps listening until tapped again.
  diary(q, f, en) {
    const starts = ['What I did today', 'What I did not do', 'What I feel right now', 'What happened today', 'What I am avoiding', 'What I want'];
    q.className = 'q paper' + (f.small ? ' small-paper' : '');
    q.innerHTML = (f.small ? '<span class="label">The day, in your own words</span>' : '') +
      '<div class="chips" style="margin-bottom:10px">' + starts.map((s) => '<button class="chip" data-s="' + esc(s) + '">' + esc(s) + '</button>').join('') + '<button class="chip" data-now>🕒 Time now</button></div>' +
      textBox(f, get(en, f.k), 'Start anywhere. Hindi, English or both.') +
      '<div class="spread" style="margin-top:8px"><span class="muted small" data-wc></span><span class="row small" data-lang style="gap:6px"><span class="muted">Mic hears</span>' +
      ['English', 'Hindi'].map((o) => '<button class="chip' + ((o === 'Hindi') === (S.lang === 'hi-IN') ? ' on' : '') + '" data-l="' + o + '" style="padding:5px 10px;font-size:13px">' + o + '</button>').join('') + '</span></div>';
    const ta = q.querySelector('textarea'), wc = q.querySelector('[data-wc]');
    const save = (v) => { set(en, f.k, v); touch(en); const n = words(en); wc.textContent = n ? n + (n === 1 ? ' word' : ' words') + '. Claude reads every one.' : 'Claude reads this page first.'; };
    const add = (t) => { ta.value += (ta.value && !/\n$/.test(ta.value) ? '\n\n' : '') + t; save(ta.value); ta.focus(); ta.scrollTop = ta.scrollHeight; };
    bindText(q, save, true);
    q.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => add(b.dataset.s + ':\n'));
    q.querySelector('[data-now]').onclick = () => add('[' + new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) + '] ');
    q.querySelectorAll('[data-l]').forEach((b) => b.onclick = () => { S.lang = b.dataset.l === 'Hindi' ? 'hi-IN' : 'en-IN'; saveSettings(); q.querySelectorAll('[data-l]').forEach((x) => x.classList.toggle('on', x === b)); });
    wc.textContent = words(en) ? words(en) + ' words. Claude reads every one.' : 'Claude reads this page first.';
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
  paint('home'); sky(1);
  const r = report(en);
  const C = 2 * Math.PI * 40;
  const ring = '<svg class="ring" viewBox="0 0 96 96"><circle class="bg" cx="48" cy="48" r="40"/><circle class="fg" cx="48" cy="48" r="40" stroke-dasharray="' + (C * r.score / 100).toFixed(1) + ' ' + C.toFixed(1) + '"/><text x="48" y="48">' + r.score + '</text></svg>';
  const tot = r.hours.reduce((a, x) => a + x[1], 0);
  let acc = 0;
  const donut = tot ? '<svg viewBox="0 0 42 42">' + r.hours.map(([n, v, c]) => { const s = '<circle cx="21" cy="21" r="15.9" fill="none" stroke="' + c + '" stroke-width="6" stroke-dasharray="' + (v / tot * 100).toFixed(2) + ' ' + (100 - v / tot * 100).toFixed(2) + '" stroke-dashoffset="' + (25 - acc).toFixed(2) + '"/>'; acc += v / tot * 100; return s; }).join('') + '</svg>' : '';
  const verdict = r.score >= 80 ? 'A strong day. Do it again tomorrow.' : r.score >= 60 ? 'A passable day. The leaks below add up over a year.' : r.score >= 40 ? 'A weak day. You know exactly where it went.' : 'A wasted day. Read every line below and fix the first one tomorrow.';
  const st = studyTot(en), money = moneyTot(en);
  const apps = Object.entries(get(en, 'phone.apps') || {}).filter((x) => num(x[1]) > 0).sort((a, b) => b[1] - a[1]);
  const appMax = apps.length ? apps[0][1] : 1;
  const rowsOf = (list) => '<div class="kv">' + list.filter((x) => x[1]).map((x) => '<span class="muted">' + esc(x[0]) + '</span><span>' + esc(x[1]) + '</span>').join('') + '</div>';
  const studyRows = (get(en, 'study.rows') || []).filter((x) => x.subject || x.min);
  const ang = angerRows(en);
  el.innerHTML =
    '<div class="top"><button class="icon" data-home aria-label="Home">' + ICON.back + '</button><span class="muted small">' + esc(nice(d)) + '</span></div>' +
    '<h1>' + (view.fresh ? 'Day complete' : 'Day report') + '</h1>' +
    (view.fresh ? stoneCard(d) : '') +
    (en.filled ? '<p class="muted small">Claude filled this day from your notes. Tap Edit to correct anything.</p>' : '') +
    '<div class="card score">' + ring + '<div><p style="font-weight:600">' + verdict + '</p>' +
    (r.plan[1] ? '<p class="muted small">Plan: ' + r.plan[0] + ' of ' + r.plan[1] + ' goals done</p>' : '') +
    '<p class="muted small">Mood ' + (get(en, 'mood.feel') ? FACES[get(en, 'mood.feel') - 1][0] : '–') + ' ' + esc(get(en, 'mood.word') || '') + '</p></div></div>' +
    (r.repeat.length ? '<h2>You are repeating these</h2><div class="card"><ul class="list bad">' + r.repeat.map(([n, c, of]) => '<li>' + esc(n) + ': ' + c + ' of the last ' + of + ' days</li>').join('') + '</ul><p class="muted small">Same mistake, same result. Pick one and end it tomorrow.</p></div>' : '') +
    (tot ? '<h2>Where your time went</h2><div class="card"><div class="donut">' + donut + '<div class="legend">' + r.hours.slice().sort((a, b) => b[1] - a[1]).map(([n, v, c]) => '<span><i class="sw" style="background:' + c + '"></i>' + esc(n) + ': ' + hm(h2m(v)) + '</span>').join('') + '</div></div>' +
      (r.gap ? '<p class="small down" style="margin-top:10px">Not accounted for: ' + hm(r.gap) + '</p>' : '') + '</div>' : '') +
    (r.wrong.length ? '<h2>What went wrong</h2><div class="card"><ul class="list bad">' + r.wrong.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
    (r.right.length ? '<h2>What you did right</h2><div class="card"><ul class="list good">' + r.right.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
    charCard(en, rowsOf) + notesCard(en) + wordsCard(en) +
    '<h2>Do this instead</h2><div class="card"><div class="swap">' + esc(r.swap) + '</div>' +
    (r.swaps.length > 1 ? '<p class="muted small" style="margin-top:8px">Also: ' + r.swaps.slice(1, 4).map(esc).join(' ') + '</p>' : '') + '</div>' +
    (studyRows.length || st.qs || st.pages ? '<h2>Study in detail</h2><div class="card">' + rowsOf([
      ['Focused time', hm(h2m(get(en, 'study.hours')))], ['Of that, video', st.video ? hm(st.video) : ''], ['Pages', st.pages ? String(st.pages) : ''],
      ['Questions', st.qs ? st.qs + (st.correct ? ', ' + st.correct + ' correct (' + Math.round(st.correct / st.qs * 100) + '%)' : '') : ''],
    ]) + studyRows.map((x) => '<p class="small" style="margin-top:8px"><b>' + esc(x.subject || 'Study') + '</b>' + (x.kind ? ' · ' + esc(x.kind) : '') + (x.min ? ' · ' + hm(x.min) : '') + (x.source ? '<br><span class="muted">' + esc(x.source) + '</span>' : '') + '</p>').join('') + '</div>' : '') +
    (apps.length ? '<h2>Phone by app</h2><div class="card bars">' + apps.map(([n, v]) => '<span>' + esc(n) + '</span><i><b style="width:' + Math.max(3, v / appMax * 100) + '%"></b></i><span class="muted">' + hm(v) + '</span>').join('') +
      '</div>' + (get(en, 'phone.unlocks') ? '<p class="muted small">Unlocked the phone ' + get(en, 'phone.unlocks') + ' times.</p>' : '') : '') +
    (r.food.length ? '<h2>Eat this instead</h2><div class="card"><ul class="list">' + r.food.map((x) => '<li style="padding-left:0">' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
    (money.all ? '<h2>Money</h2><div class="card">' + rowsOf([['Spent today', '₹' + money.all], ['Could have skipped', money.skip ? '₹' + money.skip : '']]) +
      (get(en, 'money.items') || []).filter((x) => x.what || x.amt).map((x) => '<p class="small" style="margin-top:6px">₹' + num(x.amt) + ' · ' + esc(x.what || '') + (x.need === 'Could skip' ? ' <span class="down">(could skip)</span>' : '') + '</p>').join('') + '</div>' : '') +
    (ang.length ? '<h2>Temper</h2><div class="card">' + ang.map((x) => '<p class="small"><b>' + esc(x.who || 'Someone') + '</b>' + (x.how ? ' · ' + esc(x.how) : '') + (x.times ? ' · ' + x.times + ' time(s)' : '') +
      (x.trigger ? '<br>Before: ' + esc(x.trigger) : '') + ((x.state || []).length ? '<br><span class="muted">You were already: ' + esc(x.state.join(', ').toLowerCase()) + '</span>' : '') +
      (x.fair ? '<br><span class="muted">Fair to them: ' + esc(x.fair.toLowerCase()) + '</span>' : '') + (x.next ? '<br>Next time: ' + esc(x.next) : '') + '</p>').join('') + '</div>' : '') +
    (r.cmp.length ? '<h2>Against your last 7 days</h2><div class="card cmp"><span class="h"></span><span class="h">Today</span><span class="h">Average</span>' +
      r.cmp.map(([n, t, a, dir, fmt]) => { const better = (t - a) * dir > 0.05, worse = (t - a) * dir < -0.05; return '<span>' + n + '</span><span class="' + (better ? 'up' : worse ? 'down' : '') + '">' + fmt(t) + (better ? ' ↑' : worse ? ' ↓' : '') + '</span><span class="muted">' + fmt(a) + '</span>'; }).join('') + '</div>' : '') +
    (A[d] ? claudeCard(d, 'Claude\'s analysis') : '<p class="muted small">' + (S.driveUrl ? 'Claude reads this tonight. The strict analysis shows here and on tomorrow\'s morning screen.' : 'Link Google Drive in Settings so Claude can analyse your days.') + '</p>') +
    '<div class="nav"><div class="in"><button class="btn ghost" data-edit>Edit</button><button class="btn" data-home2>Done</button></div></div>';
  el.querySelector('[data-home]').onclick = el.querySelector('[data-home2]').onclick = () => go({ name: 'home', skipMorning: true });
  el.querySelector('[data-edit]').onclick = () => go({ name: 'chapter', i: 0, date: d });
  const fl = el.querySelector('[data-flip]');
  if (fl) fl.onclick = () => { fl.classList.add('on'); buzz(20); };
}
// Shown once, when the day is finished: the new stone drops into the temple, and a card to turn.
function stoneCard(d) {
  const stones = laid(), n = ((stones.length - 1) % 365) + 1;
  let acc = 0, row = '';
  TEMPLE_ROWS.some((c, i) => { acc += c; if (n > acc) return false; row = acc - n ? (acc - n) + ' more to finish row ' + (i + 1) + ' of ' + TEMPLE_ROWS.length + '.' : 'Row ' + (i + 1) + ' of ' + TEMPLE_ROWS.length + ' is complete.'; return true; });
  return '<div class="card build">' + temple(stones, { fresh: true }) + '<span><b>Stone ' + n + ' is laid</b><span class="muted small">' + (E[d].short ? 'A short page still counts. ' : '') + row + '</span></span></div>' +
    '<button class="flip" data-flip><span class="in"><span class="f">Tonight\'s card. Tap to turn it.</span><span class="b"><span>' + reward(d, stones) + '</span></span></span></button>';
}
// What is on the back of the card changes from night to night: a true fact about today when there is one, else a line.
function reward(d, stones) {
  const e = E[d], pool = [], week = [1, 2, 3, 4, 5, 6, 7].map((i) => E[addDays(d, -i)]).filter((x) => x && x.done);
  const st = h2m(get(e, 'study.hours')), scr = h2m(get(e, 'phone.screen')), rd = rode(e), ago = E[addDays(d, -7)], l = lineFor(CHAPTERS[dayNo(d) % CHAPTERS.length].id, addDays(d, stones.length));
  if (week.length >= 2 && st && week.every((p) => h2m(get(p, 'study.hours')) < st)) pool.push('<b>Your best deep-work day of the week.</b><br>' + hm(st) + '. Remember what made it possible.');
  if (scr && scr < S.baseScreen * 60) pool.push('<b>' + hm(S.baseScreen * 60 - scr) + ' won back today.</b><br>Time your old habit would have taken.');
  if (rd) pool.push('<b>' + rd + (rd > 1 ? ' waves' : ' wave') + ' ridden out.</b><br>Each one makes the next one smaller.');
  if (ago && (get(ago, 'reflect.mistake') || '').trim()) pool.push('<span class="muted small">A week ago your biggest mistake was</span><br><b>' + esc(get(ago, 'reflect.mistake').trim()) + '</b><br><span class="muted small">And today?</span>');
  if (words(e) >= 80) pool.push('<b>' + words(e) + ' honest words tonight.</b><br>The page you write freely is the one that changes you.');
  pool.push('<b>' + stones.length + (stones.length === 1 ? ' day' : ' days') + ' written.</b><br>Nobody builds a temple in a day. Nobody builds one without a day.');
  pool.push((l[0] ? '<span lang="hi">' + esc(l[0]) + '</span><br>' : '') + '<span class="' + (l[0] ? 'muted small' : '') + '">' + esc(l[1]) + '</span>');
  return pool[(dayNo(d) * 7 + stones.length) % pool.length];
}
function charCard(en, rowsOf) {
  const vir = get(en, 'char.virtues') || {}, marked = VIRTUES.filter(([k]) => vir[k]), goals = (get(en, 'char.goals') || []).join(', ');
  if (!marked.length && !get(en, 'char.deed') && !get(en, 'char.hurt') && !goals) return '';
  return '<h2>Character</h2><div class="card">' + (marked.length ? '<div class="chips" style="margin-bottom:10px">' + marked.map(([k, n]) => '<span class="chip' + (vir[k] === 'Kept' ? ' on' : '') + '">' + (vir[k] === 'Kept' ? '✓ ' : '✗ ') + n + '</span>').join('') + '</div>' : '') +
    rowsOf([['Good deed', get(en, 'char.deed')], ['To set right', get(en, 'char.hurt')], ['Goals moved', goals], ['Lived as the person I want to be', get(en, 'char.align') ? get(en, 'char.align') + ' of 5' : '']]) + '</div>';
}
// The day's quick notes, with their times. Only ever drawn behind the PIN.
function notesCard(en, canDelete) {
  const ns = notesOf(en);
  if (!ns.length) return canDelete ? '<div class="card"><h2 style="margin:0 0 4px">Today\'s notes</h2><p class="muted small" style="margin:0">Nothing kept yet. The front page is the fastest way: write, Keep, close.</p></div>' : '';
  return (canDelete ? '' : '<h2>Notes of the day</h2>') + '<div class="card notes">' + (canDelete ? '<div class="spread"><h2 style="margin:0">Today\'s notes</h2><span class="muted small">' + ns.length + ' kept</span></div>' : '') +
    ns.map((n) => '<div class="note"><span class="at">' + esc(n.at || '') + '</span><p>' + esc(n.text) + '</p>' + (canDelete ? '<button class="x" data-delnote="' + n.t + '" aria-label="Delete">×</button>' : '') + '</div>').join('') +
    '<p class="muted small" style="margin:8px 0 0">' + (en.filled ? 'Claude has filed these into the pages of this day.' : 'Claude files these into the pages tonight, then writes the analysis.') + '</p></div>';
}
function wordsCard(en) {
  const t = (get(en, 'diary.text') || '').trim();
  if (!t) return '';
  return '<h2>In your own words</h2><div class="card"><p class="claude small">' + esc(t.slice(0, 420)) + (t.length > 420 ? ' ...' : '') + '</p><p class="muted small">' + words(en) + ' words. Claude reads all of it tonight and checks it against the numbers.</p></div>';
}

/* ---- History, trends and the week, month and year review ---- */
function History(el) {
  paint('home'); sky(0.5);
  const ds = Object.keys(E).filter((d) => E[d].done).sort().reverse();
  const last = ds.slice(0, 30).reverse();
  const spark = (name, f, fmt) => {
    const pts = last.map((d) => f(E[d])).map((v, i) => [i, v]).filter((x) => x[1] != null && x[1] !== 0 && !isNaN(x[1]));
    if (pts.length < 2) return '';
    const vs = pts.map((x) => x[1]), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1, n = Math.max(1, last.length - 1);
    const poly = pts.map(([i, v]) => (i / n * 300).toFixed(1) + ',' + (50 - (v - lo) / span * 44).toFixed(1)).join(' ');
    return '<div class="card"><div class="spread"><b>' + name + '</b><span class="muted small">' + fmt(vs[0]) + ' → ' + fmt(vs[vs.length - 1]) + '</span></div><svg class="spark" viewBox="0 0 300 56" preserveAspectRatio="none"><line class="base" x1="0" y1="53" x2="300" y2="53"/><polyline points="' + poly + '"/></svg></div>';
  };
  // Review: this period against the one before it.
  const n = view.p || 7, end = today(), now = period(end, n), before = period(addDays(end, -n), n);
  const arrow = (a, b, dir) => (b == null || a == null || !dir ? '' : (a - b) * dir > 0.05 ? 'up' : (a - b) * dir < -0.05 ? 'down' : '');
  const mark = (c) => (c === 'up' ? ' ↑' : c === 'down' ? ' ↓' : '');
  const review = !now.n ? '<p class="muted">No finished days in this period yet.</p>' :
    '<div class="card cmp"><span class="h">' + now.n + ' days written</span><span class="h">Now</span><span class="h">Before</span>' +
    METRICS.map(([name, , dir, fmt], i) => { const a = now.vals[i], b = before.vals[i]; if (a == null) return ''; const c = arrow(a, b, dir); return '<span>' + name + '</span><span class="' + c + '">' + fmt(a) + mark(c) + '</span><span class="muted">' + (b == null ? '–' : fmt(b)) + '</span>'; }).join('') +
    DAYCOUNTS.map(([name, , dir], i) => { const a = now.counts[i], b = before.n ? before.counts[i] : null; const c = arrow(a, b, dir); return '<span>' + name + '</span><span class="' + c + '">' + a + mark(c) + '</span><span class="muted">' + (b == null ? '–' : b) + '</span>'; }).join('') + '</div>' +
    (Object.keys(now.keys).length ? '<h2>Mistakes you keep making</h2><div class="card"><ul class="list bad">' + Object.entries(now.keys).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, c]) => {
      const was = before.keys[k] || 0;
      return '<li>' + esc(MISTAKE[k] || k) + ': ' + c + ' of ' + now.n + ' days' + (before.n ? ' <span class="' + (c < was ? 'up' : c > was ? 'down' : 'muted') + ' small">(before: ' + was + ')</span>' : '') + '</li>';
    }).join('') + '</ul></div>' : '') +
    (Object.keys(now.apps).length ? '<h2>Phone by app, total</h2><div class="card bars">' + (() => { const a = Object.entries(now.apps).sort((x, y) => y[1] - x[1]).slice(0, 8), mx = a[0][1]; return a.map(([k, v]) => '<span>' + esc(k) + '</span><i><b style="width:' + Math.max(3, v / mx * 100) + '%"></b></i><span class="muted">' + hm(v) + '</span>').join(''); })() + '</div>' : '');
  const reviews = Object.keys(A).sort().reverse().filter((d) => /REVIEW/.test(A[d].weekly || '')).slice(0, 3);
  el.innerHTML =
    '<div class="top"><button class="icon" data-home aria-label="Home">' + ICON.back + '</button><span class="muted small">' + ds.length + ' days written</span></div>' +
    '<h1>Your days</h1>' +
    '<div class="card">' + temple(laid(), { tap: true }) + '<p class="muted small" style="text-align:center;margin:6px 0 0">' + ds.length + (ds.length === 1 ? ' stone' : ' stones') + ' of 365. Gold is a day of 80 or more. Tap a stone to open its day.</p>' +
    '<p class="muted small" style="text-align:center;margin:2px 0 0">Written ' + recent(28).length + ' of the last 28 days.' + (wonBack(recent(28)) ? ' ' + hm(wonBack(recent(28))) + ' won back from the screen.' : '') + '</p></div>' +
    '<div class="chips" style="margin:12px 0 4px">' + [[7, 'Week'], [30, 'Month'], [365, 'Year']].map(([k, t]) => '<button class="chip' + (k === n ? ' on' : '') + '" data-p="' + k + '">' + t + '</button>').join('') + '</div>' +
    review +
    reviews.map((d) => '<div class="card"><h2 style="margin:0 0 6px">Claude\'s review</h2><p class="claude">' + esc(A[d].weekly) + '</p></div>').join('') +
    (ds.length >= 2 ? '<h2>Trends, 30 days</h2>' : '') +
    spark('Day score', (e) => core(e).score, fmtNum) +
    spark('Study', (e) => h2m(get(e, 'study.hours')), hm) +
    spark('Screen time', (e) => h2m(get(e, 'phone.screen')), hm) +
    spark('Night sleep', nightMin, hm) +
    spark('Weight', (e) => get(e, 'body.weight'), (v) => fmtNum(v) + ' kg') +
    spark('Mood', (e) => num(get(e, 'mood.feel')), (v) => fmtNum(v) + '/5') +
    (ds.length ? '<h2>Every day</h2><div class="card hist">' + ds.map((d) => { const e = E[d]; return '<button data-report="' + d + '"><span>' + (get(e, 'mood.feel') ? FACES[get(e, 'mood.feel') - 1][0] : '·') + '</span><span>' + esc(nice(d, { weekday: 'short', day: 'numeric', month: 'short' })) + '</span><span class="muted small">' + hm(h2m(get(e, 'study.hours'))) + ' study</span><b>' + core(e).score + '</b></button>'; }).join('') + '</div>' : '');
  bindCommon(el);
  el.querySelectorAll('[data-p]').forEach((b) => b.onclick = () => { view.p = +b.dataset.p; render(); });
  el.querySelector('[data-home]').onclick = () => go({ name: 'home', skipMorning: true });
}

/* ---- Settings ---- */
function Settings(el) {
  paint('home'); sky(0.6);
  el.innerHTML =
    '<div class="top"><button class="icon" data-home aria-label="Home">' + ICON.back + '</button><span class="muted small">Dinacharya ' + VERSION + '</span></div>' +
    '<h1>Settings</h1>' +
    '<h2>Your compass</h2><div class="card"><p class="small muted">Your goals for career, health, family, character, money and spirit. They go to Drive with each day, so Claude can hold your days against them.</p><button class="btn ghost" id="compass">Open the compass</button></div>' +
    '<h2>Google Drive</h2><div class="card"><p class="small muted">Every finished day is copied to your Drive: one row in the Dinacharya Journal Data sheet and one file per day. Claude reads the sheet each night.</p>' +
    '<label class="small">Drive link (the web app URL from Apps Script)</label><input type="url" id="url" placeholder="https://script.google.com/macros/s/.../exec" value="' + esc(S.driveUrl) + '">' +
    '<div class="pair" style="margin-top:10px"><button class="btn ghost" id="test">Check link</button><button class="btn ghost" id="syncnow">Save all now</button></div>' +
    '<button class="btn ghost" id="restore" style="margin-top:8px">Restore from Drive</button></div>' +
    '<h2>Targets</h2><div class="card">' +
    '<div class="spread"><span>Deep work per day</span><div data-t="studyTarget" data-unit="h">' + stepper(S.studyTarget, 'h') + '</div></div>' +
    '<div class="spread" style="margin-top:8px"><span>Screen time limit</span><div data-t="screenTarget" data-unit="h">' + stepper(S.screenTarget, 'h') + '</div></div>' +
    '<div class="spread" style="margin-top:8px"><span>Water</span><div data-t="waterTarget" data-unit="glasses">' + stepper(S.waterTarget, 'glasses') + '</div></div>' +
    '<div class="spread" style="margin-top:8px"><span>My old screen time<span class="hint" style="display:block;margin:0">hours won back are counted from this</span></span><div data-t="baseScreen" data-unit="h">' + stepper(S.baseScreen, 'h') + '</div></div></div>' +
    '<h2>You</h2><div class="card"><label class="small">Name on the greeting</label><input type="text" id="name" value="' + esc(S.name) + '">' +
    '<p class="small" style="margin-top:12px">Voice typing language</p>' + chipsHtml(['English', 'Hindi'], (o) => (o === 'Hindi') === (S.lang === 'hi-IN')) + '</div>' +
    '<h2>Privacy</h2><div class="card"><p class="small muted">The app opens on a blank page. Notes disappear from it the moment they are kept, and everything else is behind your PIN. The door closes again when you leave the app for 20 seconds.</p><button class="btn ghost" id="newpin">Change the PIN</button></div>' +
    '<h2>Today</h2><div class="card"><p class="small muted">Wipes everything entered for today, on this phone and on Drive, so you can fill the day from the start. Earlier days are not touched.</p><button class="btn ghost" id="wipe">Start today again</button></div>' +
    '<h2>Backup file</h2><div class="card"><div class="pair"><button class="btn ghost" id="export">Download backup</button><button class="btn ghost" id="import">Load backup</button></div><input type="file" id="file" accept="application/json" hidden></div>';
  el.querySelector('[data-home]').onclick = () => go({ name: 'home', skipMorning: true });
  el.querySelector('#compass').onclick = () => go({ name: 'compass' });
  el.querySelector('#newpin').onclick = () => { delete S.pin; saveSettings(); unlocked = false; render(); };
  // Two taps, so a slip of the thumb cannot erase a day. The blank day is sent to Drive at once so both copies agree.
  const wipe = el.querySelector('#wipe');
  wipe.onclick = () => {
    if (!wipe.dataset.sure) { wipe.dataset.sure = '1'; wipe.textContent = 'Tap again to erase today'; wipe.style.color = 'var(--bad)'; return; }
    const d = today();
    E[d] = { date: d, v: 2, updatedAt: Date.now(), step: 0, done: false };
    T = null; try { localStorage.removeItem('dina.timer'); } catch (e) { /* private mode */ }
    saveEntries(); syncOne(d); buzz(30);
    go({ name: 'home', skipMorning: true }); toast('Today is blank. Start again.');
  };
  const url = el.querySelector('#url');
  url.onchange = () => { S.driveUrl = url.value.trim(); saveSettings(); };
  el.querySelector('#name').oninput = (ev) => { S.name = ev.target.value || DEFAULTS.name; saveSettings(); };
  el.querySelectorAll('[data-t]').forEach((w) => { bindStepper(w, () => S[w.dataset.t], (v) => { S[w.dataset.t] = v; saveSettings(); }, w.dataset.t === 'waterTarget' ? 1 : 0.5); });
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
      if (j.settings && j.settings.goals && !Object.keys(S.goals).length) { S.goals = j.settings.goals; S.letter = S.letter || j.settings.letter || ''; saveSettings(); }
      saveEntries(); toast('Loaded ' + n + ' days');
    } catch (e) { toast('That file is not a Dinacharya backup'); }
  };
}

/* ---- Compass: what all the effort is for ---- */
function Compass(el) {
  paint('tomorrow');
  el.innerHTML = heroHtml(SCENE.tomorrow(), backBtn(), 'Saved as you type') +
    '<h1>Your compass</h1><p class="muted">What all this effort is for. Write it once, change it as you grow. Read it on the days you do not feel like it.</p>' +
    AREAS.map(([k, n, em, ph]) => { const g = S.goals[k] || {}; return '<div class="card" data-a="' + k + '"><h2 style="margin:0 0 10px">' + em + ' ' + n + '</h2>' +
      '<span class="mini">What I want here, in one line</span><input type="text" data-f="goal" value="' + esc(g.goal || '') + '" placeholder="' + esc(ph) + '">' +
      '<span class="mini" style="margin-top:10px">Why it matters to me</span><input type="text" data-f="why" value="' + esc(g.why || '') + '">' +
      '<span class="mini" style="margin-top:10px">The next step, this month</span><input type="text" data-f="step" value="' + esc(g.step || '') + '"></div>'; }).join('') +
    '<h2>A letter to yourself, one year from today</h2><div class="q" id="letter" style="margin:0">' + textBox({}, S.letter, 'Who do you hope is reading this?') + '</div>' +
    '<div class="nav"><div class="in" style="grid-template-columns:1fr"><button class="btn" data-home>Done</button></div></div>';
  // A changed compass is sent to Drive with today's entry, if today has one.
  const changed = () => { saveSettings(); const en = E[today()]; if (en && en.updatedAt) touch(en); };
  el.querySelectorAll('[data-a] input').forEach((inp) => inp.oninput = () => { const k = inp.closest('[data-a]').dataset.a; S.goals[k] = S.goals[k] || {}; S.goals[k][inp.dataset.f] = inp.value; changed(); });
  bindText(el.querySelector('#letter'), (v) => { S.letter = v; changed(); }, true);
  el.querySelectorAll('[data-home]').forEach((b) => b.onclick = () => go({ name: 'home', skipMorning: true }));
}

/* ---- Urge to scroll: ride the wave for a minute ---- */
// The pull to open an app peaks and falls within about a minute. This screen holds you for that minute, then asks what happened.
function Surf(el) {
  paint('private');
  const d = today(), en = entry(d), st = view.st || (view.st = { t0: Date.now(), app: '', trig: [] });
  const gone = () => Math.floor((Date.now() - st.t0) / 1000), left = () => Math.max(0, 60 - gone());
  el.innerHTML = heroHtml(SCENE.wave(left() / 60), backBtn('Close'), 'Urge to scroll') +
    '<h1>Ride the wave</h1><p class="muted">The pull peaks and passes in about a minute. Do nothing. Breathe and watch it fall.</p>' +
    '<div class="count" id="cnt">' + left() + '</div><p class="breath" id="br">Breathe in</p>' +
    '<div class="q"><span class="label">What is pulling you?</span><div data-app>' + chipsHtml(S.apps.slice(0, 7), (o) => st.app === o) + '</div></div>' +
    '<div class="q"><span class="label">What is going on right now?</span><div data-trig>' + chipsHtml(TRIGGERS, (o) => st.trig.includes(o)) + '</div></div>' +
    '<div class="nav"><div class="in" style="grid-template-columns:1fr 1.4fr"><button class="btn ghost" data-did="Opened it">I opened it</button><button class="btn" data-did="Rode it out">It passed</button></div></div>';
  tick = setInterval(() => {
    const t = left(), cnt = $('#cnt');
    if (!cnt) return;
    cnt.textContent = t; $('#br').textContent = t ? (gone() % 10 < 4 ? 'Breathe in' : 'Breathe out, slowly') : 'It has passed its peak. You are still here.';
    if (gone() % 4 === 0) { const s = el.querySelector('#hero .scene'); if (s) s.outerHTML = SCENE.wave(t / 60); }
  }, 1000);
  el.querySelectorAll('[data-app] [data-o]').forEach((b) => b.onclick = () => { st.app = st.app === b.dataset.o ? '' : b.dataset.o; el.querySelectorAll('[data-app] [data-o]').forEach((x) => x.classList.toggle('on', x.dataset.o === st.app)); });
  el.querySelectorAll('[data-trig] [data-o]').forEach((b) => b.onclick = () => { const o = b.dataset.o; st.trig = st.trig.includes(o) ? st.trig.filter((x) => x !== o) : st.trig.concat(o); b.classList.toggle('on'); });
  el.querySelector('[data-home]').onclick = () => go({ name: 'home', skipMorning: true }, true);
  el.querySelectorAll('[data-did]').forEach((b) => b.onclick = () => {
    const rows = (get(en, 'phone.urges') || []).filter(filled), ok = b.dataset.did === 'Rode it out';
    rows.push({ at: hhmm(new Date()), app: st.app || undefined, trigger: st.trig.length ? st.trig : undefined, did: b.dataset.did });
    set(en, 'phone.urges', rows); touch(en); buzz(ok ? 40 : 12);
    const week = recent(7).concat(d).reduce((a, x, i, all) => (all.indexOf(x) === i ? a + rode(E[x]) : a), 0);
    go({ name: 'home', skipMorning: true }, true);
    toast(ok ? week + (week === 1 ? ' wave' : ' waves') + ' ridden this week. The next one will be smaller.' : 'Logged honestly. Set a timer before you scroll.');
  });
}

/* ---- The 2-minute day: the least that still lays a stone ---- */
const SHORT = [
  { k: 'mood.feel', t: 'faces' },
  { k: 'time.bed', t: 'time', label: 'Slept last night at' },
  { k: 'time.wake', t: 'time', label: 'Woke up at' },
  { k: 'study.hours', t: 'dur', as: 'h', label: 'Deep work today' },
  { k: 'phone.screen', t: 'dur', as: 'h', label: 'Screen time' },
  { k: 'diary.text', t: 'diary', small: true },
  { k: 'tomorrow.goals', t: 'goals', n: 1 },
];
function Short(el) {
  const d = today(), en = entry(d);
  paint('diary');
  el.innerHTML = heroHtml(SCENE.diary(en), backBtn(), 'Saved as you type') +
    '<h1>The 2-minute day</h1><p class="muted">For the days you have nothing left. A short page still lays a stone. Never miss twice.</p>' +
    '<div id="fields"></div>' +
    '<div class="nav"><div class="in" style="grid-template-columns:1fr 2fr"><button class="btn ghost" data-home>Later</button><button class="btn" data-done>Lay the stone</button></div></div>';
  drawFields(el.querySelector('#fields'), SHORT, en);
  liveScene(el, () => SCENE.diary(en));
  el.querySelectorAll('[data-home]').forEach((b) => b.onclick = () => go({ name: 'home', skipMorning: true }));
  el.querySelector('[data-done]').onclick = () => {
    if (!en.updatedAt) { toast('Write at least one thing first'); return; }
    if (!en.done) en.short = true;
    en.done = true; touch(en); syncOne(d); buzz(30);
    go({ name: 'report', date: d, fresh: true }, true);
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
  if (/^https:\/\/script\.google(usercontent)?\.com\//.test(u)) {
    // "Forgot the PIN": only his own bridge link, the one already saved here, clears it
    const cleared = S.pin && u === S.driveUrl;
    if (cleared) delete S.pin;
    S.driveUrl = u; saveSettings();
    setTimeout(() => toast(cleared ? 'PIN cleared. Choose a new one.' : 'Google Drive linked'), 300);
  }
  history.replaceState(null, '', location.pathname);
})();

go({ name: 'write' }, true);
addEventListener('online', syncAll);
syncAll().then((fresh) => {
  if (fresh && view.name === 'home' && unlocked) render();
  if (view.name === 'write') paintMissed();
  const door = document.querySelector('.door'), last = Object.keys(A).sort().pop();
  if (door && last && S.seen !== last) door.classList.add('dot1');
});
// Leaving the app keeps whatever is in the box (so nothing stays on screen), and 20 seconds away closes the door.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    if (view.name === 'write' && commitDraft()) render();
  } else if (hiddenAt && Date.now() - hiddenAt > 20000 && view.name !== 'write') { unlocked = false; go({ name: 'write' }, true); }
});
