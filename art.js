/*
 * Dinacharya art: the look of every page.
 *
 *   THEME   accent and sky colours for each page, light and dark, and the page's watermark.
 *   SCENE   one painted scene per page, drawn as SVG from the day's own answers, so the picture changes as the page is filled.
 *   LINES   a line or two for every page (Gita, Kabir, old sayings and plain words). One is shown per day.
 *   ASKS    open questions for every page. One is shown per day, so there is always more to say.
 *   temple  the year as a temple: one stone for every day written.
 *
 * Loaded before app.js. It uses app.js helpers (get, num, nightMin, S, HOURS ...) only inside functions, at draw time.
 */
'use strict';

/* ---------- Themes ---------- */
// page id: [accent light, accent dark, sky light, sky dark, watermark]
const THEME = {
  home:     ['#c8642d', '#e08a4f', '#f3e3cf', '#1d1a16', ''],
  mood:     ['#2f7fae', '#7fbde3', '#d6e9f4', '#12202b', '🌤'],
  sleep:    ['#5560b8', '#a3abf5', '#dcdef5', '#14152c', '🌙'],
  body:     ['#a86c14', '#e6ad4c', '#f6e8c8', '#241b0c', '🍛'],
  study:    ['#8d4a2a', '#dd9a6b', '#f0dfd0', '#221710', '📚'],
  phone:    ['#b9473a', '#ea7d6e', '#f5dbd6', '#261412', '⏳'],
  people:   ['#23806f', '#6fcdb9', '#d5eee8', '#0f211e', '✨'],
  out:      ['#4c7f2c', '#9fd071', '#e1efd3', '#151f0f', '🪙'],
  private:  ['#7556a6', '#b99de3', '#e7dff3', '#1b1527', '🌊'],
  account:  ['#b06a1c', '#eaa95c', '#f5e5cc', '#231a0d', '🕰'],
  char:     ['#b3446c', '#e88cae', '#f6dce6', '#27141c', '🪷'],
  reflect:  ['#a5552a', '#e59764', '#f1dbcd', '#24160e', '🪔'],
  diary:    ['#2f5fa8', '#8ab1f2', '#dbe5f6', '#111a29', '✍️'],
  tomorrow: ['#cf5f25', '#f29b5f', '#fbe1c5', '#2a190d', '🌅'],
};

/* ---------- Drawing helpers ---------- */
// A small seeded random, so stars and book spines sit in the same place on every redraw.
const prng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const svgScene = (inner) => '<svg class="scene" viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + inner + '</svg>';
const grad = (id, stops, across) => '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + (across ? 1 : 0) + '" y2="' + (across ? 0 : 1) + '">' +
  stops.map((c, i) => '<stop offset="' + (i / (stops.length - 1)).toFixed(2) + '" stop-color="' + c + '"/>').join('') + '</linearGradient>';
const backdrop = (stops, across) => '<defs>' + grad('sk', stops, across) + '</defs><rect width="360" height="200" fill="url(#sk)"/>';
const stars = (n, seed, x0, w, maxY, big) => {
  const R = prng(seed); let s = '';
  for (let i = 0; i < n; i++) s += '<circle cx="' + (x0 + R() * w).toFixed(0) + '" cy="' + (R() * maxY).toFixed(0) + '" r="' + (0.5 + R() * big).toFixed(1) + '" fill="#fff" opacity="' + (0.3 + R() * 0.6).toFixed(2) + '"/>';
  return s;
};
const cloud = (x, y, k, fill, op) => '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')" fill="' + fill + '" opacity="' + (op || 1) + '"><ellipse cx="0" cy="0" rx="28" ry="11"/><ellipse cx="-13" cy="-8" rx="13" ry="10"/><ellipse cx="6" cy="-12" rx="17" ry="13"/><ellipse cx="23" cy="-5" rx="11" ry="8"/></g>';
// A band of rolling land or water: a sine line at height y, filled down to the bottom edge.
const swellAt = (x, y, amp, len, ph) => y + amp * Math.sin(x / len * 6.283 + ph);
const swell = (y, amp, len, ph, fill, op) => {
  let d = 'M-40 200L-40 ' + y;
  for (let x = -40; x <= 400; x += 10) d += 'L' + x + ' ' + swellAt(x, y, amp, len, ph).toFixed(1);
  return '<path d="' + d + 'L400 200Z" fill="' + fill + '" opacity="' + (op || 1) + '"/>';
};
// A four-point star.
const spark = (x, y, r, fill) => { const a = (r * 0.28).toFixed(1), b = (r * 0.72).toFixed(1); return '<path d="M' + x + ' ' + (y - r) + 'l' + a + ' ' + b + 'l' + b + ' ' + a + 'l-' + b + ' ' + a + 'l-' + a + ' ' + b + 'l-' + a + ' -' + b + 'l-' + b + ' -' + a + 'l' + b + ' -' + a + 'Z" fill="' + (fill || '#fff') + '"/>'; };

/* ---------- Scenes ---------- */
const SCENE = {
  // Mood: the weather follows the face you pick, from a storm to a clear morning.
  mood(en) {
    const f = num(get(en, 'mood.feel')) || 3;
    const sky = [['#2f3545', '#59606f', '#7b8290'], ['#6f7c8f', '#a9b4c2', '#cdd5dd'], ['#7fb2d6', '#c4dcea', '#e8eef0'], ['#4fa5e2', '#a9d6f3', '#e6f3df'], ['#2f93e6', '#8fcdf6', '#fdeab5']][f - 1];
    const near = ['#3c4a44', '#5d7466', '#6f9a6c', '#69a85f', '#5fae55'][f - 1], far = ['#2f3b37', '#4c6155', '#5b855a', '#55924e', '#4b9a45'][f - 1];
    let s = backdrop(sky);
    if (f >= 3) s += '<circle cx="268" cy="64" r="44" fill="#fff6c9" opacity=".35"/><circle cx="268" cy="64" r="26" fill="#ffd558"/>';
    if (f === 5) s += '<path d="M96 58q7-8 14 0q7-8 14 0M140 40q5-6 10 0q5-6 10 0" fill="none" stroke="#35506b" stroke-width="2" stroke-linecap="round"/>' + cloud(70, 100, 0.7, '#fff', 0.8);
    if (f === 4) s += cloud(90, 70, 1, '#fff', 0.95) + cloud(200, 108, 0.7, '#fff', 0.8);
    if (f === 3) s += cloud(250, 80, 1.3, '#fff', 0.96) + cloud(100, 62, 1.1, '#fff', 0.92) + cloud(180, 112, 0.8, '#f4f6f8', 0.9);
    if (f <= 2) {
      const c = f === 1 ? '#3b4150' : '#8892a0';
      s += cloud(80, 64, 1.5, c) + cloud(190, 52, 1.7, c) + cloud(300, 70, 1.4, c) + cloud(140, 86, 1.1, c, 0.9);
      const R = prng(11);
      for (let i = 0; i < (f === 1 ? 34 : 18); i++) { const x = R() * 360, y = 88 + R() * 76; s += '<line x1="' + x.toFixed(0) + '" y1="' + y.toFixed(0) + '" x2="' + (x - 4).toFixed(0) + '" y2="' + (y + 11).toFixed(0) + '" stroke="#dfe8f5" stroke-width="1.4" opacity=".55" stroke-linecap="round"/>'; }
      if (f === 1) s += '<path d="M206 80l-16 30h12l-10 26l28-36h-13l11-20z" fill="#ffe27a"/>';
    }
    return svgScene(s + swell(160, 9, 300, 1, far) + swell(172, 7, 220, 3, near));
  },

  // Sleep: one bright star for every hour slept. The window stays lit if you slept after 12:30.
  sleep(en) {
    const hrs = Math.min(10, Math.round(nightMin(en) / 60)), bed = get(en, 'time.bed') || '', late = bed >= '00:30' && bed < '06:00';
    let s = backdrop(['#0b0e2b', '#232a63', '#4a4f8f']) + stars(46, 7, 0, 360, 150, 0.9);
    for (let i = 0; i < hrs; i++) s += spark(34 + i * 25, Math.round(46 + 16 * Math.sin(i * 1.3)), 6 + (i % 3), '#ffe9a6');
    s += '<mask id="mn"><rect width="360" height="200" fill="#fff"/><circle cx="308" cy="52" r="21"/></mask><circle cx="298" cy="60" r="23" fill="#f6edc7" mask="url(#mn)"/>';
    s += swell(168, 8, 260, 2, '#0a0d24');
    s += '<path d="M54 176v-28l22-18l22 18v28z" fill="#070919"/><rect x="69" y="152" width="14" height="14" rx="2" fill="' + (late ? '#ffcf5a' : '#1b2150') + '"/>';
    return svgScene(s);
  },

  // Food: a thali. Each bowl fills as its meal is logged (red for junk), the glass fills with water, the cup steams with tea.
  body(en) {
    const col = { Home: '#e0a93b', Outside: '#c98a4a', Junk: '#c8503c' }, bowls = [[150, 90], [210, 90], [150, 138], [210, 138]];
    const lvl = Math.max(0, Math.min(1, num(get(en, 'body.water')) / (S.waterTarget || 8))), cups = num(get(en, 'body.coffee'));
    let s = backdrop(['#f4dca4', '#ecc377', '#e0a955']);
    for (let x = 20; x < 360; x += 40) for (let y = 16; y < 200; y += 40) s += '<circle cx="' + x + '" cy="' + y + '" r="3" fill="#c98a3a" opacity=".35"/>';
    s += '<circle cx="180" cy="114" r="76" fill="#b9c0c9"/><circle cx="180" cy="114" r="71" fill="#eef1f4"/><circle cx="180" cy="114" r="66" fill="none" stroke="#cfd5dc" stroke-width="1.5"/>';
    MEALS.forEach(([k], i) => {
      const kind = get(en, 'body.meals.' + k + '.kind'), what = get(en, 'body.meals.' + k + '.what'), x = bowls[i][0], y = bowls[i][1];
      const fill = kind === 'Skipped' ? '#eef1f4' : col[kind] || (what ? col.Home : '#fbfcfd');
      s += '<circle cx="' + x + '" cy="' + y + '" r="21" fill="#c3cad3"/><circle cx="' + x + '" cy="' + y + '" r="17" fill="' + fill + '"' + (kind === 'Skipped' ? ' stroke="#9aa3ad" stroke-dasharray="3 3"' : '') + '/>';
    });
    s += '<circle cx="180" cy="114" r="7" fill="#7aa85a"/>';
    const top = 150 - 80 * lvl, hw = 17 + 6 * (150 - top) / 80;
    s += '<path d="M33 66h46l-6 88h-34z" fill="#fff" opacity=".45"/>' + (lvl ? '<path d="M' + (56 - hw).toFixed(1) + ' ' + top.toFixed(1) + 'h' + (2 * hw).toFixed(1) + 'L73 150H39z" fill="#4fa8e0" opacity=".85"/>' : '') + '<path d="M33 66h46l-6 88h-34z" fill="none" stroke="#fff" stroke-width="2"/>';
    s += '<ellipse cx="312" cy="152" rx="32" ry="6" fill="#fff" opacity=".8"/><path d="M290 114h44v14a22 22 0 0 1-44 0z" fill="#fff"/><path d="M334 118h5a8 8 0 0 1 0 16h-7" fill="none" stroke="#fff" stroke-width="4"/><ellipse cx="312" cy="115" rx="20" ry="4" fill="' + (cups ? '#9a5a2c' : '#e3e6ea') + '"/>';
    if (cups) s += '<path d="M304 102q-5-8 0-14q5-7 0-14M318 102q-5-8 0-14q5-7 0-14" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>';
    return svgScene(s);
  },

  // Study: a shelf. Every sitting adds a book, taller for a longer sitting, coloured by its kind. The lamp is lit once you start.
  study(en) {
    const rows = (get(en, 'study.rows') || []).filter((r) => r.subject || r.min).slice(0, 11), lit = rows.length > 0;
    const kc = { Video: '#c8503c', Book: '#2f6f8f', PDF: '#5f8a3a', Notes: '#d9a441', MCQs: '#7a56a6', Revision: '#2f8a78', Work: '#b5633a', Skill: '#3f5fa8' };
    let s = backdrop(['#3a261b', '#5a3b2a', '#6d4832']) + '<rect x="0" y="76" width="360" height="6" fill="#2a1a12"/>';
    const R = prng(5);
    for (let x = 14; x < 250;) { const w = 9 + R() * 9, h = 30 + R() * 26; s += '<rect x="' + x.toFixed(0) + '" y="' + (76 - h).toFixed(0) + '" width="' + w.toFixed(0) + '" height="' + h.toFixed(0) + '" fill="#8a5a3c" opacity="' + (0.25 + R() * 0.25).toFixed(2) + '"/>'; x += w + 2; }
    s += '<rect x="0" y="162" width="360" height="9" fill="#24160f"/><rect x="0" y="171" width="360" height="29" fill="#2f1e15"/>';
    if (lit) s += '<path d="M272 80L226 162h148L328 80z" fill="#ffd77a" opacity=".2"/>';
    let x = 26;
    rows.forEach((r, i) => {
      const w = 15 + (i * 7) % 8, h = Math.round(44 + Math.min(64, num(r.min) / 2.5)), c = kc[r.kind] || '#a8763f';
      s += '<rect x="' + x + '" y="' + (162 - h) + '" width="' + w + '" height="' + h + '" rx="2" fill="' + c + '"/><rect x="' + x + '" y="' + (170 - h) + '" width="' + w + '" height="3" fill="#f2d28a" opacity=".8"/><rect x="' + x + '" y="148" width="' + w + '" height="3" fill="#f2d28a" opacity=".8"/>';
      x += w + 3;
    });
    if (!lit) s += '<rect x="40" y="150" width="62" height="12" rx="2" fill="#a8763f" opacity=".7"/><rect x="46" y="140" width="52" height="10" rx="2" fill="#2f6f8f" opacity=".6"/>';
    s += '<path d="M272 80h56l-10-22h-36z" fill="' + (lit ? '#ffcf5a' : '#8a7458') + '"/><rect x="298" y="80" width="4" height="76" fill="#1c110b"/><ellipse cx="300" cy="160" rx="20" ry="5" fill="#1c110b"/>';
    return svgScene(s);
  },

  // Phone: an hourglass. The sand that has fallen is today's screen time, measured against your old habit. It turns red past your limit.
  phone(en) {
    const scr = h2m(get(en, 'phone.screen')), r = Math.max(0, Math.min(1, scr / ((S.baseScreen || 8) * 60))), over = scr > (S.screenTarget || 2) * 60;
    const hw = (y) => 3 + 31 * Math.abs(y - 100) / 58, sand = '#f2c15b', yT = 100 - 54 * (1 - r), yB = 158 - 52 * r;
    let s = backdrop(['#33203a', '#8c3b3f', '#dc8c5a']) + '<circle cx="300" cy="170" r="34" fill="#ffd27a" opacity=".55"/>';
    if (r < 1) s += '<path d="M' + (180 - hw(yT)).toFixed(1) + ' ' + yT.toFixed(1) + 'H' + (180 + hw(yT)).toFixed(1) + 'L183 100H177z" fill="' + sand + '"/>';
    if (r > 0) s += '<path d="M146 158H214L180 ' + yB.toFixed(1) + 'z" fill="' + (over ? '#e2603f' : sand) + '"/>';
    if (r > 0 && r < 1) s += '<line x1="180" y1="100" x2="180" y2="158" stroke="' + sand + '" stroke-width="1.6" stroke-dasharray="2 3"/>';
    s += '<path d="M146 42H214L183 100L214 158H146L177 100z" fill="#fff" opacity=".14"/><path d="M146 42H214L183 100L214 158H146L177 100z" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/><rect x="138" y="34" width="84" height="8" rx="3" fill="#24121a"/><rect x="138" y="158" width="84" height="8" rx="3" fill="#24121a"/>';
    const apps = Object.values(get(en, 'phone.apps') || {}).filter((v) => num(v) > 0).length, pc = ['#e2603f', '#f2c15b', '#6fb5e6', '#7aa85a', '#b99de3', '#fff'];
    s += '<rect x="48" y="62" width="48" height="90" rx="9" fill="#1b1016" stroke="#fff" stroke-opacity=".5"/>';
    for (let i = 0; i < Math.min(12, apps); i++) s += '<rect x="' + (56 + (i % 3) * 12) + '" y="' + (74 + Math.floor(i / 3) * 12) + '" width="8" height="8" rx="2" fill="' + pc[i % 6] + '"/>';
    return svgScene(s);
  },

  // People: you are the gold star. Each person you spoke to is a star joined to you, bigger for more talk, ringed in red where there was anger.
  people(en) {
    const talks = (get(en, 'people.talks') || []).filter((t) => t.who).slice(0, 9), angry = angerRows(en).map((a) => a.who);
    let s = backdrop(['#0d2530', '#1c5257', '#3d8c7c']) + stars(34, 23, 0, 360, 140, 0.8);
    talks.forEach((t, i) => {
      const a = -2.6 + i * (6.283 / Math.max(talks.length, 5)), x = Math.round(180 + 118 * Math.cos(a)), y = Math.round(92 + 52 * Math.sin(a)), r = 4 + Math.min(5, num(t.times));
      s += '<line x1="180" y1="92" x2="' + x + '" y2="' + y + '" stroke="#fff" stroke-width="1" opacity=".45"/>' + (angry.includes(t.who) ? '<circle cx="' + x + '" cy="' + y + '" r="' + (r + 6) + '" fill="none" stroke="#ff7a66" stroke-width="2"/>' : '') +
        spark(x, y, r + 2, t.felt === 'Tense' ? '#ffb3a6' : t.felt === 'Warm' ? '#ffe9a6' : '#fff');
    });
    s += '<circle cx="180" cy="92" r="17" fill="#ffe9a6" opacity=".25"/>' + spark(180, 92, 11, '#ffd558');
    s += '<path d="M0 200V172h30v-10h26v14h34v-20h22v12h40v-16h30v18h36v-12h28v16h40v-22h24v14h50v34z" fill="#08181d"/>';
    return svgScene(s);
  },

  // Outside and money: a bazaar street. Footprints appear if you went out. Each spend drops a coin over the gullak, red if you could have skipped it.
  out(en) {
    const went = get(en, 'time.outside') === 'Yes', trips = (get(en, 'out.trips') || []).filter((t) => t.where || t.min).length, items = (get(en, 'money.items') || []).filter((m) => m.what || m.amt).slice(0, 9);
    let s = backdrop(['#8fcaf0', '#cfe9f3', '#eaf3d6']) + '<circle cx="62" cy="52" r="22" fill="#ffd558"/>' + cloud(150, 52, 0.9, '#fff', 0.9) + cloud(236, 80, 0.7, '#fff', 0.8);
    const shops = [['#e7b06a', 34, '#c8503c'], ['#d98a6a', 46, '#2f6f8f'], ['#9fbf8a', 30, '#c8503c'], ['#e9c98a', 40, '#5f8a3a'], ['#c9a3c9', 34, '#2f6f8f']];
    shops.forEach(([c, h, aw], i) => { const x = 10 + i * 48; s += '<rect x="' + x + '" y="' + (148 - h) + '" width="44" height="' + h + '" fill="' + c + '"/><path d="M' + (x - 3) + ' ' + (160 - h) + 'h50l-5 -9h-40z" fill="' + aw + '"/><rect x="' + (x + 16) + '" y="128" width="12" height="20" fill="#5b3a2a" opacity=".7"/>'; });
    s += '<path d="M0 148h360v52H0z" fill="#cdbb95"/><path d="M0 170h360" stroke="#fff" stroke-width="2" stroke-dasharray="14 12" opacity=".7"/>';
    if (went) for (let i = 0; i < Math.min(10, 3 + trips * 2); i++) s += '<ellipse cx="' + (26 + i * 22) + '" cy="' + (184 + (i % 2) * 6) + '" rx="5" ry="2.6" fill="#7a5a3a" opacity=".7"/>';
    s += '<ellipse cx="304" cy="152" rx="34" ry="30" fill="#b5633a"/><ellipse cx="304" cy="126" rx="12" ry="5" fill="#8f4a28"/><rect x="296" y="123" width="16" height="3" rx="1.5" fill="#3a1d10"/><path d="M286 148q18 12 36 0" fill="none" stroke="#e9c98a" stroke-width="2" opacity=".7"/>';
    items.forEach((m, i) => { s += '<circle cx="' + (304 + ((i % 3) - 1) * 14) + '" cy="' + (106 - Math.floor(i / 3) * 14 - (i % 2) * 4) + '" r="6" fill="' + (m.need === 'Could skip' ? '#d9534f' : '#f2c15b') + '" stroke="#fff" stroke-opacity=".6"/>'; });
    return svgScene(s);
  },

  // Private: the sea rises with the number of urges. The boat stays level when you did not act and tips when you did.
  private(en) {
    const any = get(en, 'urge.any'), n = any && any !== 'No urge' ? Math.max(1, num(get(en, 'urge.count'))) : 0;
    return SCENE.wave(Math.min(1, n / 4), urgeActed(en));
  },
  // k from 0 (calm) to 1 (high sea). Also used by the "urge to scroll" screen, where the sea falls as the minute passes.
  wave(k, tilt) {
    const amp = 4 + 22 * k, y = 144 - 14 * k, by = swellAt(180, y, amp, 150, 2) - 9;
    let s = backdrop(['#241a44', '#62488f', '#e9b3c4']) + stars(26, 31, 0, 360, 90, 0.8) + '<circle cx="282" cy="52" r="20" fill="#fbeed2" opacity=".9"/>';
    s += swell(y - 8, amp * 0.7, 190, 0.6, '#8a72c9', 0.7);
    s += '<g transform="translate(180 ' + by.toFixed(1) + ') rotate(' + (tilt ? 24 : -4) + ')"><path d="M-26 0h52l-12 13h-28z" fill="#fff"/><path d="M0 -2v-30l18 30z" fill="#fff" opacity=".92"/><path d="M-2 -2v-22l-14 22z" fill="#f3e9ff" opacity=".85"/></g>';
    return svgScene(s + swell(y, amp, 150, 2, '#5d47a1') + swell(y + 16, amp * 0.6, 110, 4, '#42317c'));
  },

  // The 24 hours: a clock ring from sunrise to night, coloured by where the hours went. The dotted part is time not yet placed.
  account(en) {
    const h = get(en, 'time.hours') || {}, C = 2 * Math.PI * 58;
    let s = backdrop(['#f6d48a', '#eeb168', '#6a5a9a', '#232552'], true) + stars(16, 9, 250, 110, 200, 0.9);
    s += '<circle cx="50" cy="100" r="30" fill="#fff3c4" opacity=".3"/><circle cx="50" cy="100" r="19" fill="#fff3c4"/>';
    s += '<mask id="mn"><rect width="360" height="200" fill="#fff"/><circle cx="320" cy="92" r="16"/></mask><circle cx="311" cy="100" r="18" fill="#f6edc7" mask="url(#mn)"/>';
    s += '<circle cx="180" cy="100" r="74" fill="#fff" opacity=".16"/><circle cx="180" cy="100" r="58" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="18" stroke-dasharray="2 4"/>';
    let acc = 0;
    HOURS.forEach(([k, , c]) => {
      const m = Math.max(0, Math.min(h2m(h[k]), 1440 - acc)); if (!m) return;
      s += '<circle cx="180" cy="100" r="58" fill="none" stroke="' + c + '" stroke-width="18" stroke-dasharray="' + (m / 1440 * C).toFixed(1) + ' ' + C.toFixed(1) + '" stroke-dashoffset="' + (-acc / 1440 * C).toFixed(1) + '" transform="rotate(-90 180 100)"/>';
      acc += m;
    });
    s += '<circle cx="180" cy="100" r="46" fill="#fff" opacity=".92"/><text x="180" y="98" text-anchor="middle" font-size="' + (acc ? 17 : 22) + '" font-weight="700" fill="#3a2a1a" font-family="system-ui,sans-serif">' + (acc ? hm(acc).replace(' min', ' m') : '24 h') + '</text>' +
      '<text x="180" y="115" text-anchor="middle" font-size="10" fill="#7a6a5a" font-family="system-ui,sans-serif">' + (acc ? 'placed' : 'to account for') + '</text>';
    return svgScene(s);
  },

  // Character: a lotus with seven petals, one for each virtue. Pink when kept, grey when slipped, open and waiting when not yet marked.
  char(en) {
    const v = get(en, 'char.virtues') || {};
    let s = backdrop(['#f6c2d2', '#fbe2c8', '#fdf0d8']) + '<circle cx="180" cy="122" r="52" fill="#fff6d6" opacity=".7"/><rect y="130" width="360" height="70" fill="#7fc0b8"/>' + swell(131, 2, 80, 0, '#8fcdc4');
    [[60, 152, 40], [300, 162, 46], [120, 186, 30], [250, 188, 26]].forEach(([x, y, r]) => { s += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + r + '" ry="' + Math.round(r * 0.3) + '" fill="#4f9a6a" opacity=".85"/>'; });
    s += '<ellipse cx="180" cy="148" rx="60" ry="8" fill="#fff" opacity=".25"/>';
    [0, 6, 1, 5, 2, 4, 3].forEach((i) => {
      const st = v[VIRTUES[i][0]], fill = st === 'Kept' ? '#e8558a' : st === 'Slipped' ? '#a9a5ad' : '#fff';
      s += '<path d="M0 0C-15 -22 -11 -52 0 -66C11 -52 15 -22 0 0Z" transform="translate(180 144) rotate(' + (-72 + i * 24) + ')" fill="' + fill + '" fill-opacity="' + (st ? 0.95 : 0.6) + '" stroke="#d2457a" stroke-width="1.2"/>';
    });
    return svgScene(s + '<ellipse cx="180" cy="144" rx="12" ry="5" fill="#f2c15b"/>');
  },

  // Look back: a diya on the sill of an evening window. The flame grows with every honest answer.
  reflect(en) {
    const n = [get(en, 'reflect.good.0.what'), get(en, 'reflect.proud'), get(en, 'reflect.mistake'), get(en, 'reflect.lesson'), get(en, 'reflect.change')].filter((x) => (x || '').trim()).length, k = 0.7 + n * 0.16;
    const f = (v) => (v * k).toFixed(1);
    let s = backdrop(['#2e1c12', '#4a2e1e', '#5c3a26']) + '<defs>' + grad('dk', ['#27275c', '#8a4a6a', '#e8894a', '#f6c46a']) + '<clipPath id="ar"><path d="M112 172V92a68 68 0 0 1 136 0v80z"/></clipPath></defs>';
    s += '<g clip-path="url(#ar)"><rect x="112" y="20" width="136" height="152" fill="url(#dk)"/>' + stars(14, 17, 116, 128, 80, 0.8) + '<mask id="mn"><rect width="360" height="200" fill="#fff"/><circle cx="222" cy="62" r="11"/></mask><circle cx="216" cy="67" r="13" fill="#fbeed2" mask="url(#mn)"/>' + swell(150, 5, 120, 1, '#2a1838') + '</g>';
    s += '<path d="M112 172V92a68 68 0 0 1 136 0v80" fill="none" stroke="#1d110a" stroke-width="7"/><rect x="96" y="170" width="168" height="9" rx="2" fill="#1d110a"/>';
    s += '<circle cx="180" cy="150" r="' + (16 + n * 7) + '" fill="#ffcf5a" opacity=".22"/><path d="M156 158q24 20 48 0q-2 13 -24 13q-22 0 -24 -13z" fill="#8a4424"/><path d="M160 160q20 12 40 0" fill="none" stroke="#d98a5a" stroke-width="1.5"/>';
    s += '<path d="M180 160c-' + f(7) + ' -' + f(9) + ' -2 -' + f(16) + ' 0 -' + f(24) + 'c2 ' + f(8) + ' ' + f(7) + ' ' + f(15) + ' 0 ' + f(24) + 'z" fill="#ffd558"/>';
    return svgScene(s);
  },

  // My words: an open notebook. Ink lines appear on the pages as the words add up.
  diary(en) {
    const n = ((get(en, 'diary.text') || '').trim().match(/\S+/g) || []).length, lines = Math.min(18, Math.ceil(n / 10)), R = prng(3);
    let s = backdrop(['#1b3460', '#2a5298', '#3f6fc0']) + '<rect x="50" y="40" width="268" height="140" rx="6" fill="#0f1c3a" opacity=".45"/><rect x="46" y="34" width="134" height="140" rx="5" fill="#fdf8ea"/><rect x="180" y="34" width="134" height="140" rx="5" fill="#fbf4e2"/><path d="M180 34v140" stroke="#d8cdb0" stroke-width="2"/>';
    for (let i = 0; i < 9; i++) s += '<path d="M56 ' + (52 + i * 14) + 'h114M190 ' + (52 + i * 14) + 'h114" stroke="#c9d6ea" stroke-width="1"/>';
    for (let i = 0; i < lines; i++) {
      let d = 'M' + (i < 9 ? 58 : 192) + ' ' + (49 + (i % 9) * 14);
      for (let x = 6, len = 60 + R() * 48; x < len; x += 6) d += 'q3 ' + (R() > 0.5 ? -4 : 4) + ' 6 0';
      s += '<path d="' + d + '" fill="none" stroke="#24407a" stroke-width="1.5" stroke-linecap="round"/>';
    }
    s += '<g transform="translate(304 150) rotate(-38)"><rect x="-4" y="-70" width="8" height="62" rx="3" fill="#f2c15b"/><path d="M-4 -8h8l-4 14z" fill="#1c1c1c"/><rect x="-4" y="-74" width="8" height="8" rx="2" fill="#c8503c"/></g>';
    return svgScene(s);
  },

  // Tomorrow: sunrise over the dunes and a path to it. Each goal you write plants a flag on the path.
  tomorrow(en) {
    const goals = (en && get(en, 'tomorrow.goals')) || [];
    let s = backdrop(['#2a2c6c', '#c9566a', '#f6a04e', '#ffe09a']) + '<circle cx="180" cy="136" r="64" fill="#fff3c0" opacity=".35"/><circle cx="180" cy="136" r="38" fill="#fff6d0"/>';
    for (let i = 0; i < 9; i++) { const a = Math.PI * (1 + i / 8), c = Math.cos(a), q = Math.sin(a); s += '<line x1="' + (180 + 48 * c).toFixed(0) + '" y1="' + (136 + 48 * q).toFixed(0) + '" x2="' + (180 + 62 * c).toFixed(0) + '" y2="' + (136 + 62 * q).toFixed(0) + '" stroke="#fff6d0" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>'; }
    s += swell(138, 9, 330, 1.2, '#c9773a') + swell(152, 7, 240, 3.4, '#a85a2a');
    s += '<path d="M138 200C166 186 204 180 194 167C188 159 177 156 179 149L184 149C184 154 197 157 205 165C221 179 212 188 238 200z" fill="#f6dfae" opacity=".9"/>';
    [[204, 188], [193, 169], [185, 155]].forEach(([x, y], i) => {
      const h = 20 - i * 4, w = 13 - i * 2, on = goals[i] && goals[i].what;
      s += on ? '<path d="M' + x + ' ' + y + 'v-' + h + '" stroke="#3a2010" stroke-width="2"/><path d="M' + x + ' ' + (y - h) + 'l' + w + ' 4l-' + w + ' 4z" fill="' + ['#c8503c', '#2f6f8f', '#3f7a3a'][i] + '"/>' : '<circle cx="' + x + '" cy="' + y + '" r="2.5" fill="#3a2010" opacity=".5"/>';
    });
    return svgScene(s);
  },
};

/* ---------- The temple ---------- */
// 365 stones, bottom row first: a platform, the walls, then the tower narrowing to one stone.
const TEMPLE_ROWS = [25, 25, 25, 19, 19, 19, 19, 19, 19, 17, 17, 15, 15, 15, 13, 13, 11, 11, 9, 9, 7, 7, 5, 5, 3, 3, 1];
// days: [{date, score}], oldest first. Stones are laid in order, so a missed day leaves no hole: the temple only grows slower.
// opts.fresh drops the newest stone in with an animation. opts.tap makes each stone open its day.
function temple(days, opts) {
  opts = opts || {};
  const cur = days.slice(Math.floor(Math.max(0, days.length - 1) / 365) * 365), W = 12, H = 10, top = 34, rows = TEMPLE_ROWS.length;
  const tone = (sc) => (sc >= 80 ? '#e2ad3b' : sc >= 60 ? '#d48a4c' : sc >= 40 ? '#c79d74' : '#b3a595');
  let s = '', k = 0;
  TEMPLE_ROWS.forEach((cnt, r) => {
    const y = top + (rows - 1 - r) * H, x0 = 160 - cnt * W / 2;
    for (let c = 0; c < cnt; c++, k++) {
      const x = x0 + (r % 2 ? cnt - 1 - c : c) * W, d = cur[k];
      s += d ? '<rect class="st' + (opts.fresh && k === cur.length - 1 ? ' new' : '') + '" x="' + x + '" y="' + y + '" width="' + W + '" height="' + H + '" rx="1.5" fill="' + tone(d.score) + '"' + (opts.tap ? ' data-report="' + d.date + '"' : '') + '/>'
        : '<rect class="un" x="' + (x + 0.5) + '" y="' + (y + 0.5) + '" width="' + (W - 1) + '" height="' + (H - 1) + '" rx="1.5"/>';
    }
  });
  const done = cur.length >= 365;
  s += '<path d="M160 ' + (top - 2) + 'v-26" stroke="var(--muted)" stroke-width="1.5"/><path d="M160 ' + (top - 28) + 'l16 5l-16 5z" fill="var(--accent)"' + (done ? '' : ' opacity=".55"') + '/><circle cx="160" cy="' + (top - 3) + '" r="3.5" fill="' + (done ? '#e2ad3b' : 'var(--faint)') + '"/>';
  return '<svg class="temple" viewBox="0 0 320 ' + (top + rows * H + 4) + '" role="img" aria-label="' + cur.length + ' of 365 stones laid">' + s + '</svg>';
}

/* ---------- Lines ---------- */
// [original, meaning in plain English, source]. Leave the first empty for a line written in English only.
const LINES = {
  home: [
    ['कर्मण्येवाधिकारस्ते मा फलेषु कदाचन', 'Your right is to the work alone, never to its fruits.', 'Gita 2.47'],
    ['उद्धरेदात्मनात्मानं नात्मानमवसादयेत्', 'Lift yourself by your own effort. Do not let yourself sink.', 'Gita 6.5'],
    ['युक्ताहारविहारस्य युक्तचेष्टस्य कर्मसु', 'Balance in food, in rest and in effort at work ends sorrow.', 'Gita 6.17'],
    ['योगः कर्मसु कौशलम्', 'Yoga is skill in action.', 'Gita 2.50'],
    ['यतो यतो निश्चरति मनश्चञ्चलमस्थिरम्', 'Wherever the restless mind wanders, bring it back.', 'Gita 6.26'],
    ['योगस्थः कुरु कर्माणि सङ्गं त्यक्त्वा धनञ्जय', 'Steady in yourself, do your work without clinging to the result.', 'Gita 2.48'],
    ['बन्धुरात्मात्मनस्तस्य येनात्मैवात्मना जितः', 'To one who has mastered himself, the self is a friend.', 'Gita 6.6'],
    ['नियतं कुरु कर्म त्वं कर्म ज्यायो ह्यकर्मणः', 'Do your duty. Action is better than inaction.', 'Gita 3.8'],
  ],
  mood: [
    ['आगमापायिनोऽनित्यास्तांस्तितिक्षस्व भारत', 'Feelings come and go. They do not last. Bear them.', 'Gita 2.14'],
    ['मन के हारे हार है, मन के जीते जीत', 'Lose in the mind and you have lost. Win in the mind and you have won.', 'old saying'],
    ['', 'Name the feeling exactly. A feeling with a name is half its size.', ''],
  ],
  sleep: [
    ['युक्तस्वप्नावबोधस्य योगो भवति दुःखहा', 'For one who is regular in sleep and in waking, discipline ends sorrow.', 'Gita 6.17'],
    ['', 'Tomorrow is won or lost the night before.', ''],
  ],
  body: [
    ['नात्यश्नतस्तु योगोऽस्ति न चैकान्तमनश्नतः', 'Discipline is not for one who eats too much, nor for one who does not eat at all.', 'Gita 6.16'],
    ['शरीरमाद्यं खलु धर्मसाधनम्', 'The body is the first tool for every duty.', 'Kalidasa'],
  ],
  study: [
    ['न हि ज्ञानेन सदृशं पवित्रमिह विद्यते', 'Nothing in this world purifies like knowledge.', 'Gita 4.38'],
    ['करत करत अभ्यास के, जड़मति होत सुजान', 'With practice upon practice, even a slow mind turns sharp.', 'Vrind'],
    ['विद्या ददाति विनयम्', 'Learning gives humility.', 'Hitopadesha'],
  ],
  phone: [
    ['अभ्यासेन तु कौन्तेय वैराग्येण च गृह्यते', 'The mind is held by practice and by letting go.', 'Gita 6.35'],
    ['यतो यतो निश्चरति मनश्चञ्चलमस्थिरम्', 'Wherever the restless mind wanders, bring it back.', 'Gita 6.26'],
    ['', 'The sand that falls does not climb back. Count it honestly.', ''],
  ],
  people: [
    ['ऐसी वाणी बोलिए, मन का आपा खोय। औरन को शीतल करे, आपहुँ शीतल होय॥', 'Speak so that the ego is left out. Such words cool others and cool you too.', 'Kabir'],
    ['क्रोधाद्भवति सम्मोहः सम्मोहात्स्मृतिविभ्रमः', 'From anger comes confusion, and from confusion memory is lost.', 'Gita 2.63'],
  ],
  out: [
    ['साईं इतना दीजिए, जा में कुटुम समाय। मैं भी भूखा न रहूँ, साधु न भूखा जाय॥', 'Give me only as much as feeds my family, so that I do not go hungry and no guest leaves hungry.', 'Kabir'],
    ['', 'Every rupee is a small vote for the life you want.', ''],
  ],
  private: [
    ['ध्यायतो विषयान्पुंसः सङ्गस्तेषूपजायते', 'Dwell on a thing and attachment to it grows.', 'Gita 2.62'],
    ['', 'An urge is a wave. It rises, it peaks, it passes. You only have to stay in the boat.', ''],
  ],
  account: [
    ['काल करे सो आज कर, आज करे सो अब। पल में परलय होएगी, बहुरि करेगा कब॥', 'Do tomorrow\'s work today and today\'s work now. The moment may end. When will you do it then?', 'Kabir'],
    ['', 'What you cannot place is what you lost.', ''],
  ],
  char: [
    ['सत्यं वद। धर्मं चर।', 'Speak the truth. Walk the right path.', 'Taittiriya Upanishad'],
    ['बन्धुरात्मात्मनस्तस्य येनात्मैवात्मना जितः', 'To one who has mastered himself, the self is a friend.', 'Gita 6.6'],
    ['', 'A good man is not built in a day. He is built daily.', ''],
  ],
  reflect: [
    ['बुरा जो देखन मैं चला, बुरा न मिलिया कोय। जो दिल खोजा आपना, मुझसे बुरा न कोय॥', 'I went looking for the bad and found none. When I searched my own heart, none was worse than me.', 'Kabir'],
    ['उद्धरेदात्मनात्मानं नात्मानमवसादयेत्', 'Lift yourself by your own effort. Do not let yourself sink.', 'Gita 6.5'],
  ],
  diary: [
    ['', 'Write it the way you would say it. Nobody is marking this page.', ''],
    ['', 'What you cannot say to anyone, say here.', ''],
    ['', 'Do not write well. Write true.', ''],
  ],
  tomorrow: [
    ['कर्मण्येवाधिकारस्ते मा फलेषु कदाचन', 'Your right is to the work alone, never to its fruits.', 'Gita 2.47'],
    ['नियतं कुरु कर्म त्वं कर्म ज्यायो ह्यकर्मणः', 'Do your duty. Action is better than inaction.', 'Gita 3.8'],
    ['', 'A goal without a time and a place is only a wish.', ''],
  ],
};

/* ---------- Questions ---------- */
// One is shown at the foot of each page per day. "Another" steps to the next. The question is saved with the answer.
const ASKS = {
  mood: ['What one thought kept returning today?', 'What made you smile today, even for a moment?', 'What are you worried about that you have told nobody?', 'When today did you feel most like yourself?', 'What drained you today, and what filled you?'],
  sleep: ['What were you doing in the last hour before sleep?', 'What was your first thought on waking?', 'If you slept late, what kept you up, honestly?', 'How did your body feel in the first hour of the day?'],
  body: ['When did you eat without being hungry today? What were you feeling?', 'What did your body ask for today that you did not give it?', 'Which meal are you happy about, and which one not?', 'What stopped you from exercising, or what got you to do it?'],
  study: ['Which topic or task did you avoid today, and why?', 'What did you learn today that you could teach someone in two lines?', 'At what moment did your focus break, and what broke it?', 'What was the hardest thing you worked on today? What made it hard?', 'If you had one more hour, what would you do with it?'],
  phone: ['What were you looking for each time you picked up the phone?', 'What did the phone give you today that was really worth it?', 'What were you running from when you opened reels or YouTube?', 'Which app would you delete tonight if you were brave?'],
  people: ['Who needed you today? Were you there?', 'Whose words stayed with you today?', 'Is there someone you owe a call, an apology or a thank you?', 'What did your family do for you today that you did not notice at the time?'],
  out: ['What did you buy today that you will not remember in a week?', 'What did you see outside today that you liked?', 'What is one thing you are glad you did not buy?'],
  private: ['What feeling was under the urge: boredom, loneliness, stress or habit?', 'What helped on the days the urge passed?', 'What would you do with the time and energy if this loop ended?'],
  account: ['Which hour of today would you live again? Which would you delete?', 'Where did the first wasted half hour begin?', 'What did you keep postponing all day?'],
  char: ['Where did you take the easy way today instead of the right way?', 'What did you do today that nobody saw, and you are proud of?', 'Who did you judge today? What was really going on in you?', 'What promise to yourself did you keep today?', 'What would your parents say about how you lived today?'],
  reflect: ['Which bad habit did you weaken today?', 'Which temptation did you resist today?', 'In what way are you better tonight than you were this morning?', 'What will you remember about today a year from now?', 'What did you do today only because it was easy?'],
  tomorrow: ['What will test you tomorrow, and how will you meet it?', 'What is the one thing that, if done, makes tomorrow a good day?', 'What will you say no to tomorrow?'],
};
