/*
 * Dinacharya 2.0.0: a daily journal.
 *
 * Sections
 *   1. Content you may want to change: chapters and questions, time categories, Gita lines, swaps.
 *   2. Storage: entries live on the phone (localStorage) and are copied to Google Drive.
 *   3. Drive sync: talks to the Apps Script web app in apps-script/Code.gs.
 *   4. Day report: score, where time went, right and wrong, the swap, repeats, and the week, month and year review.
 *   5. Screens: home, morning, chapter, report, history and review, settings.
 *   6. Small UI helpers and start-up.
 *
 * Data model: see README.md, "Data model".
 */
'use strict';

/* ========== 1. Content ========== */

const VERSION = '2.0.0';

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

// The night check-in. Each chapter is one screen. Field types are drawn in section 5 (FIELD).
// Every chapter can also be opened on its own from Home ("Log as the day goes").
const CHAPTERS = [
  { id: 'mood', short: 'Mood', title: 'How are you feeling?', sub: 'Right now. No right answer.', fields: [
    { k: 'mood.feel', t: 'faces' },
    { k: 'mood.word', t: 'chips', one: true, label: 'One word for it', opts: ['Calm', 'Happy', 'Motivated', 'Grateful', 'Tired', 'Anxious', 'Bored', 'Irritated', 'Low', 'Restless'] },
    { k: 'mood.ache', t: 'chips', label: 'Any body ache right now?', none: 'None', opts: ['None', 'Head', 'Neck', 'Back', 'Shoulders', 'Legs', 'Eyes', 'Stomach'] },
    { k: 'mood.stress', t: 'dots', label: 'Stress today', hint: '1 none, 5 very high' },
    { k: 'mood.stressWhy', t: 'text', label: 'What caused the stress?', show: (e) => num(get(e, 'mood.stress')) >= 3 },
  ] },
  { id: 'sleep', short: 'Sleep', title: 'Sleep and waking', sub: 'Last night, and any sleep in the day.', fields: [
    { k: 'time.bed', t: 'time', label: 'Slept last night at', redraw: true },
    { k: 'time.wake', t: 'time', label: 'Woke up at', redraw: true },
    { t: 'info', text: (e) => (nightMin(e) ? 'Night sleep: ' + hm(nightMin(e)) : '') },
    { k: 'time.sleepQ', t: 'dots', label: 'How was the sleep?', hint: '1 poor, 5 deep' },
    { k: 'time.sleepBad', t: 'chips', label: 'What spoiled it?', none: 'Nothing', show: (e) => { const q = num(get(e, 'time.sleepQ')); return q > 0 && q <= 3; },
      opts: ['Nothing', 'Phone in bed', 'Slept late', 'Woke in between', 'Heavy dinner', 'Tea or coffee late', 'Thoughts', 'Noise'] },
    { k: 'time.naps', t: 'rows', label: 'Sleep during the day', hint: 'each time, from when to when', add: 'Add a sleep', cols: [
      { f: 'part', t: 'one', opts: ['Morning', 'Afternoon', 'Evening'] },
      { f: 'from', t: 'time', label: 'From', half: true }, { f: 'to', t: 'time', label: 'To', half: true },
    ], sum: (rows) => { const m = rows.reduce((a, r) => a + diffMin(r.from, r.to), 0); return m ? 'Day sleep: ' + hm(m) : ''; } },
    { k: 'time.afterWake', t: 'chips', label: 'First things after waking', opts: ['Phone', 'Water', 'Prayer', 'Bath', 'Study', 'Walk', 'Tea or coffee', 'Slept again'] },
    { k: 'time.energy', t: 'energy4', label: 'Energy through the day', hint: 'low bar = felt tired' },
  ] },
  { id: 'body', short: 'Food', title: 'Body and food', fields: [
    { k: 'body.meals', t: 'meals', label: 'What did you eat?', hint: 'what and how much' },
    { k: 'body.bites', t: 'rows', label: 'Anything in between?', hint: 'biscuits, namkeen, sweets, cold drinks', add: 'Add an item', cols: [
      { f: 'what', t: 'text', ph: 'What, by name: Parle-G, bhujia', half: true }, { f: 'qty', t: 'text', ph: 'How much: 4 biscuits', half: true },
      { f: 'at', t: 'time', label: 'Around', half: true }, { f: 'kind', t: 'one', label: 'From', opts: ['Home', 'Packet', 'Outside', 'Ordered'] },
    ] },
    { k: 'body.junkWhat', t: 'text', label: 'What junk was it?', show: mealJunk, ph: 'e.g. samosa, cold drink' },
    { k: 'body.junkFeel', t: 'chips', one: true, label: 'How did you feel after the junk?', show: hasJunk, opts: ['Felt guilty', 'It was fine', 'Worth it'] },
    { k: 'body.water', t: 'count', label: 'Water', unit: 'glasses', step: 1 },
    { k: 'body.coffee', t: 'count', label: 'Coffee or tea', unit: 'cups', step: 1 },
    { k: 'body.bath', t: 'chips', label: 'Bath', none: 'No bath', opts: ['Morning', 'Afternoon', 'Evening', 'No bath'] },
    { k: 'body.bathMin', t: 'dur', label: 'Bath took', show: (e) => { const b = get(e, 'body.bath') || []; return b.length && !b.includes('No bath'); } },
    { k: 'body.exercise', t: 'chips', label: 'Exercise', none: 'None', opts: ['None', 'Walk', 'Gym', 'Home workout', 'Yoga', 'Sport'] },
    { k: 'body.exWhat', t: 'text', label: 'What exactly did you do?', show: exercised, ph: 'In your words: 20 push-ups, 2 km walk ...' },
    { k: 'body.exMin', t: 'dur', label: 'Exercise time', show: exercised },
    { k: 'body.routine', t: 'chips', one: true, label: 'Did your full routine?', show: exercised, opts: ['Yes', 'Part of it', 'No'] },
    { k: 'body.weight', t: 'num', label: 'Weight today', unit: 'kg' },
  ] },
  { id: 'study', short: 'Study', title: 'Study', sub: 'One card for each sitting or subject.', fields: [
    { k: 'study.rows', t: 'rows', start: true, label: 'What did you study?', add: 'Add another', cols: [
      { f: 'subject', t: 'text', ph: 'Subject and topic, e.g. Pharmacology, ANS' },
      { f: 'kind', t: 'one', opts: ['Video', 'Book', 'PDF', 'Notes', 'MCQs', 'Revision'] },
      { f: 'source', t: 'text', ph: 'From: which book, PDF, video or app' },
      { f: 'min', t: 'dur', label: 'Time spent' },
      { f: 'pages', t: 'num', label: 'Pages done', ph: '0', half: true }, { f: 'qs', t: 'num', label: 'Questions done', ph: '0', half: true },
      { f: 'correct', t: 'num', label: 'Correct', ph: '0', half: true },
      { f: 'amount', t: 'text', ph: 'Anything else: chapters, video name' },
    ], sum: (rows, en) => {
      const t = studyTot(en);
      if (t.min) { set(en, 'study.hours', m2h(t.min)); setDurDom('study.hours', t.min); }
      return [t.min && 'Adds up to ' + hm(t.min), t.pages && t.pages + ' pages', t.qs && t.qs + ' questions' + (t.correct ? ' (' + Math.round(t.correct / t.qs * 100) + '% correct)' : '')].filter(Boolean).join(', ');
    } },
    { k: 'study.hours', t: 'dur', as: 'h', label: 'Focused study, total', hint: 'filled from the cards, or type it' },
    { k: 'study.focus', t: 'dots', label: 'How deep was the focus?', hint: '1 shallow, 5 deep' },
    { k: 'study.picks', t: 'count', label: 'Picked up the phone while studying', unit: 'times', step: 1 },
    { k: 'study.other', t: 'text', label: 'Anything else you did for study' },
  ] },
  { id: 'phone', short: 'Phone', title: 'Phone', sub: 'Open Digital Wellbeing and copy the real numbers.', fields: [
    { k: 'phone.screen', t: 'dur', as: 'h', label: 'Total screen time' },
    { k: 'phone.unlocks', t: 'count', label: 'Unlocks', unit: 'times', step: 10 },
    { k: 'phone.apps', t: 'apps', label: 'Time on each app' },
    { k: 'phone.watchMin', t: 'dur', label: 'Movies, series, reels, shorts' },
    { k: 'phone.watchWhat', t: 'text', label: 'What did you watch?', ph: 'Name it. Leave blank if nothing.' },
    { k: 'phone.updates', t: 'dur', label: 'Checking news and updates' },
    { k: 'phone.insta', t: 'chips', one: true, label: 'Instagram', opts: ['Not installed', 'Reinstalled it', 'Deleted it again'] },
    { k: 'phone.newApp', t: 'text', label: 'Downloaded a useless app?', ph: 'Name it, or leave blank' },
  ] },
  { id: 'people', short: 'People', title: 'People and temper', fields: [
    { k: 'people.talks', t: 'rows', label: 'Who did you talk to?', hint: 'tap a name, then how many times', quick: () => S.people, quickKey: 'who', add: 'Add a person', cols: [
      { f: 'who', t: 'text', ph: 'Name', list: 'people', half: true }, { f: 'times', t: 'num', ph: 'How many times', half: true },
      { f: 'how', t: 'many', opts: ['Call', 'In person', 'Chat'] },
      { f: 'min', t: 'dur', label: 'About how long in all' },
    ] },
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
  { id: 'out', short: 'Outside, money', title: 'Outside and money', fields: [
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
  { id: 'private', short: 'Private', title: 'Private', sub: 'Plain facts. This is a habit loop to understand, not a sin to hide.', fields: [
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
  { id: 'account', short: '24 hours', title: 'The 24 hours', sub: 'Account for the whole day. What you cannot place is what you lost.', fields: [
    { k: 'reflect.prayer', t: 'chips', label: 'Prayer', none: 'Not today', opts: ['Morning', 'Evening', 'Night', 'Not today'] },
    { k: 'reflect.prayerMin', t: 'dur', label: 'Prayer time, exact', show: prayed },
    { k: 'reflect.prayerTimes', t: 'count', label: 'How many times', unit: 'times', step: 1, show: prayed },
    { k: 'time.hours', t: 'hours', label: 'Where did the hours go?', hint: 'exact hours and minutes' },
  ] },
  { id: 'reflect', short: 'Look back', title: 'Look back', sub: 'Good things first. Then the truth.', fields: [
    { k: 'reflect.kept', t: 'kept' },
    { k: 'reflect.good', t: 'good3', label: 'Three good things, and why they happened' },
    { k: 'reflect.proud', t: 'text', label: 'What are you proud of today?' },
    { k: 'reflect.mistake', t: 'text', label: 'Biggest mistake today, in one line' },
    { k: 'reflect.repeat', t: 'chips', one: true, label: 'Is it a new mistake?', opts: ['New', 'Same as yesterday', 'Same for weeks'] },
    { k: 'reflect.wasted', t: 'text', label: 'Where did time slip away?' },
    { k: 'reflect.wastedMin', t: 'dur', label: 'About how long?' },
    { k: 'reflect.change', t: 'text', label: 'One thing to change tomorrow' },
    { k: 'reflect.guard', t: 'text', label: 'So it does not happen again', ph: 'If I ..., then I will ...' },
  ] },
  { id: 'tomorrow', short: 'Tomorrow', title: 'Tomorrow', sub: 'Plans with a time and a place get done far more often.', fields: [
    { k: 'tomorrow.goals', t: 'goals' },
    { k: 'tomorrow.obstacle', t: 'text', label: 'What could stop you?', ph: 'e.g. phone after lunch' },
    { k: 'tomorrow.plan', t: 'text', label: 'If it happens, then I will', ph: 'e.g. put the phone in the other room' },
  ] },
];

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
  plan: 'Plan not kept', kept: 'Promised change not made',
};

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
const DEFAULTS = { name: 'Dr. Yatendra', driveUrl: '', studyTarget: 8, screenTarget: 2, waterTarget: 8, lang: 'en-IN', people: ['Wife', 'Mummy', 'Papa', 'Friend'],
  apps: ['YouTube', 'Instagram', 'Telegram', 'WhatsApp', 'Chrome', 'Claude', 'ChatGPT'] };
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
    await api('save', { entry: Object.assign({}, e, { score: core(e).score }) });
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
    const j = await api('analysis', { since: addDays(today(), -45) });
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
    'Studied ' + hm(stMin) + ' with focus', stMin ? 'Only ' + hm(stMin) + ' of focused study. Target is ' + S.studyTarget + ' h.' : 'Zero focused study. The day gave you nothing for the exam.',
    'Start the first study block within 30 minutes of waking, before the phone.');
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
];
const DAYCOUNTS = [['Exercise days', exercised, 1], ['Junk days', hasJunk, -1], ['Angry days', (e) => angerRows(e).length > 0, -1], ['Urge acted days', urgeActed, -1]];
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
    '<div class="card"><h2 style="margin:0 0 4px">Log as the day goes</h2><p class="muted small" style="margin:0 0 10px">Enter it when it happens. Memory at night is a poor witness.</p><div class="chips">' +
    CHAPTERS.slice(0, -2).map((c, i) => '<button class="chip" data-quick="' + i + '">' + esc(c.short) + '</button>').join('') + '</div></div>' +
    '<div class="card"><div class="spread"><h2 style="margin:0">This week</h2><span class="muted small">' + weekStreak() + '</span></div>' + weekRow(d) + '</div>' +
    '<div class="card"><p class="verse" lang="sa">' + esc(g[1]) + '</p><p class="muted small">' + esc(g[2]) + ' (Gita ' + g[0] + ')</p></div>' +
    '<p class="muted small" id="sync">' + esc(S.driveUrl ? syncState : 'Drive not linked yet. Settings, Link Google Drive.') + '</p>' +
    '<div class="nav"><div class="in" style="grid-template-columns:1fr">' +
    (en.done ? '<button class="btn ghost" data-report="' + d + '">See today\'s report</button>'
      : '<button class="btn" data-start>' + (started ? 'Continue tonight\'s journal' : 'Write tonight\'s journal') + '</button>') + '</div></div>';
  el.querySelectorAll('[data-tick]').forEach((b) => b.onclick = () => { const p = plan[+b.dataset.tick]; p.done = !p.done; touch(en); render(); });
  el.querySelectorAll('[data-quick]').forEach((b) => b.onclick = () => go({ name: 'chapter', i: +b.dataset.quick, date: d, quick: true }));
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
// Opened from the journal button it is one step of the night check-in. Opened from "Log as the day goes"
// (view.quick) it is a single screen that saves and returns home without moving the check-in forward.
function Chapter(el) {
  const d = view.date || today(), en = entry(d), i = view.i || 0, ch = CHAPTERS[i], quick = !!view.quick;
  const p = i / (CHAPTERS.length - 1);
  sky(0.15 + p * 0.85);
  el.innerHTML =
    '<div class="top"><button class="icon" data-home aria-label="Close">' + ICON.back + '</button><span class="muted small">' + (quick ? 'Saved as you type' : (i + 1) + ' of ' + CHAPTERS.length) + '</span></div>' +
    arc(0.1 + p * 0.85) +
    '<h1>' + esc(ch.title) + '</h1>' + (ch.sub ? '<p class="muted">' + esc(ch.sub) + '</p>' : '') +
    '<datalist id="dl-people">' + S.people.map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
    '<div id="fields"></div>' +
    '<div class="nav"><div class="in"' + (quick ? ' style="grid-template-columns:1fr"' : '') + '>' +
    (quick ? '<button class="btn" data-home>Done</button>'
      : '<button class="btn ghost" data-prev>' + (i ? 'Back' : 'Home') + '</button><button class="btn" data-next>' + (i === CHAPTERS.length - 1 ? 'Finish the day' : 'Next') + '</button>') + '</div></div>';
  const box = el.querySelector('#fields');
  const draw = () => {
    const y = scrollY;
    box.innerHTML = '';
    ch.fields.forEach((f) => { if (f.show && !f.show(en)) return; const q = document.createElement('div'); q.className = 'q'; FIELD[f.t](q, f, en, draw); box.appendChild(q); });
    scrollTo(0, y);
  };
  draw();
  el.querySelectorAll('[data-home]').forEach((b) => b.onclick = () => go({ name: 'home', skipMorning: true }));
  if (quick) return;
  el.querySelector('[data-prev]').onclick = () => i ? go({ name: 'chapter', i: i - 1, date: d }) : go({ name: 'home', skipMorning: true });
  el.querySelector('[data-next]').onclick = () => {
    en.step = Math.max(en.step || 0, i + 1);
    if (i === CHAPTERS.length - 1) { en.done = true; touch(en); syncOne(d); go({ name: 'report', date: d, fresh: true }); }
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
  const verdict = r.score >= 80 ? 'A strong day. Do it again tomorrow.' : r.score >= 60 ? 'A passable day. The leaks below are costing you marks.' : r.score >= 40 ? 'A weak day. You know exactly where it went.' : 'A wasted day. Read every line below and fix the first one tomorrow.';
  const st = studyTot(en), money = moneyTot(en);
  const apps = Object.entries(get(en, 'phone.apps') || {}).filter((x) => num(x[1]) > 0).sort((a, b) => b[1] - a[1]);
  const appMax = apps.length ? apps[0][1] : 1;
  const rowsOf = (list) => '<div class="kv">' + list.filter((x) => x[1]).map((x) => '<span class="muted">' + esc(x[0]) + '</span><span>' + esc(x[1]) + '</span>').join('') + '</div>';
  const studyRows = (get(en, 'study.rows') || []).filter((x) => x.subject || x.min);
  const ang = angerRows(en);
  el.innerHTML =
    '<div class="top"><button class="icon" data-home aria-label="Home">' + ICON.back + '</button><span class="muted small">' + esc(nice(d)) + '</span></div>' +
    '<h1>' + (view.fresh ? 'Day complete' : 'Day report') + '</h1>' +
    '<div class="card score">' + ring + '<div><p style="font-weight:600">' + verdict + '</p>' +
    (r.plan[1] ? '<p class="muted small">Plan: ' + r.plan[0] + ' of ' + r.plan[1] + ' goals done</p>' : '') +
    '<p class="muted small">Mood ' + (get(en, 'mood.feel') ? FACES[get(en, 'mood.feel') - 1][0] : '–') + ' ' + esc(get(en, 'mood.word') || '') + '</p></div></div>' +
    (r.repeat.length ? '<h2>You are repeating these</h2><div class="card"><ul class="list bad">' + r.repeat.map(([n, c, of]) => '<li>' + esc(n) + ': ' + c + ' of the last ' + of + ' days</li>').join('') + '</ul><p class="muted small">Same mistake, same result. Pick one and end it tomorrow.</p></div>' : '') +
    (tot ? '<h2>Where your time went</h2><div class="card"><div class="donut">' + donut + '<div class="legend">' + r.hours.slice().sort((a, b) => b[1] - a[1]).map(([n, v, c]) => '<span><i class="sw" style="background:' + c + '"></i>' + esc(n) + ': ' + hm(h2m(v)) + '</span>').join('') + '</div></div>' +
      (r.gap ? '<p class="small down" style="margin-top:10px">Not accounted for: ' + hm(r.gap) + '</p>' : '') + '</div>' : '') +
    (r.wrong.length ? '<h2>What went wrong</h2><div class="card"><ul class="list bad">' + r.wrong.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
    (r.right.length ? '<h2>What you did right</h2><div class="card"><ul class="list good">' + r.right.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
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
}

/* ---- History, trends and the week, month and year review ---- */
function History(el) {
  sky(0.5);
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
  el.querySelectorAll('[data-t]').forEach((w) => { bindStepper(w, () => S[w.dataset.t], (v) => { S[w.dataset.t] = v; saveSettings(); }, w.dataset.t === 'studyTarget' || w.dataset.t === 'screenTarget' ? 0.5 : 1); });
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
