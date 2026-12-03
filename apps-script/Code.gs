/**
 * Dinacharya Drive bridge (Google Apps Script web app).
 *
 * The app on the phone POSTs plain-text JSON here. This script:
 *   save      upserts one row per day in the "Days" tab and writes Days/<date>.json in the Drive folder
 *             (Drive keeps earlier versions of each file, and a deleted file sits in Drive's Trash for 30 days)
 *   all       returns every saved day, merged from the sheet and the JSON files, for "Restore from Drive"
 *   analysis  returns Claude's rows from the "Analysis" tab since a date
 *   ping      says how many days are saved
 *
 * Deploy: Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 * The /exec URL is the only secret. Keep it on your phone; do not post it anywhere.
 */

// Your Drive sheet "Dinacharya Journal Data" and folder "App Backups/Dinacharya". Both stay private: an ID gives no access by itself.
const SHEET_ID = '1930ieaW4FwgdjTvX68WJ32lzB-z-Y7sLkkAFaXedfVo';
const FOLDER_ID = '1aG8RaVrfVuJ7HcC3lgAhvkUEE7ylT6ZC';
const APP_URL = 'https://yatendrakaushik2-art.github.io/dinacharya/';

const DAY_HEADERS = ['Date', 'Saved at', 'Mood', 'Energy (avg 1-5)', 'Study hours', 'Focus (1-5)', 'Screen time (h)',
  'YouTube (min)', 'Instagram', 'Junk food', 'Water (glasses)', 'Coffee (cups)', 'Exercise', 'Weight (kg)', 'Day score',
  'Proud of', 'Time wasted on', 'Change tomorrow', "Tomorrow's goals", 'Full entry (JSON)'];
const JSON_COL = DAY_HEADERS.length; // 1-based column of the full entry
const FACES = ['', 'Very low', 'Low', 'Okay', 'Good', 'Great'];

/** Opening the /exec link in a browser shows one button that links the app to this script. */
function doGet() {
  const url = ScriptApp.getService().getUrl();
  const link = APP_URL + '#connect=' + encodeURIComponent(url);
  return HtmlService.createHtmlOutput(
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<div style="font:17px/1.5 system-ui,sans-serif;padding:28px;max-width:460px">' +
    '<h2 style="margin:0 0 8px">Dinacharya Drive bridge is running</h2>' +
    '<p>Tap the button on the phone where Dinacharya is installed.</p>' +
    '<p><a href="' + link + '" target="_blank" style="display:inline-block;padding:14px 18px;border-radius:12px;background:#c8642d;color:#fff;text-decoration:none;font-weight:600">Link Dinacharya to Drive</a></p></div>'
  ).setTitle('Dinacharya');
}

function doPost(e) {
  let out;
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const req = JSON.parse(e.postData.contents);
    switch (req.action) {
      case 'save': out = saveDay(req.entry); break;
      case 'all': out = { ok: true, entries: allDays() }; break;
      case 'analysis': out = { ok: true, rows: analysisSince(req.since || '') }; break;
      case 'ping': out = { ok: true, days: Math.max(0, daysSheet().getLastRow() - 1) }; break;
      default: out = { ok: false, error: 'Unknown action' };
    }
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function daysSheet() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName('Days');
  if (!sh) { sh = ss.insertSheet('Days'); sh.appendRow(DAY_HEADERS); sh.setFrozenRows(1); }
  return sh;
}

function daysFolder() {
  const root = DriveApp.getFolderById(FOLDER_ID);
  const it = root.getFoldersByName('Days');
  return it.hasNext() ? it.next() : root.createFolder('Days');
}

function g(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? undefined : a[k]; }, o); }
function n(x) { return typeof x === 'number' ? x : ''; }

/** One readable row per day. The last column keeps the whole entry so nothing is lost. */
function rowFor(entry) {
  const en = g(entry, 'time.energy') || {};
  const ev = Object.keys(en).map(function (k) { return en[k]; }).filter(Boolean);
  const meals = g(entry, 'body.meals') || {};
  const junkMeals = Object.keys(meals).filter(function (k) { return meals[k] && meals[k].kind === 'Junk'; });
  const junk = junkMeals.length ? (junkMeals.join(', ') + ': ' + (g(entry, 'body.junkWhat') || '') + ' (' + (g(entry, 'body.junkFeel') || '') + ')') : 'None';
  const ex = (g(entry, 'body.exercise') || []).join(', ');
  const goals = (g(entry, 'tomorrow.goals') || []).filter(function (x) { return x && x.what; })
    .map(function (x) { return x.what + (x.when ? ' at ' + x.when : '') + (x.where ? ' in ' + x.where : ''); }).join('; ');
  const feel = g(entry, 'mood.feel');
  return [
    "'" + entry.date,
    new Date(entry.updatedAt || Date.now()),
    (feel ? FACES[feel] : '') + (g(entry, 'mood.word') ? ', ' + g(entry, 'mood.word') : ''),
    ev.length ? Math.round(ev.reduce(function (a, b) { return a + b; }, 0) / ev.length * 10) / 10 : '',
    n(g(entry, 'study.hours')), n(g(entry, 'study.focus')), n(g(entry, 'phone.screen')), n(g(entry, 'phone.youtube')),
    g(entry, 'phone.insta') || '', junk, n(g(entry, 'body.water')), n(g(entry, 'body.coffee')),
    ex + (g(entry, 'body.exMin') ? ' (' + g(entry, 'body.exMin') + ' min)' : ''),
    n(g(entry, 'body.weight')), n(entry.score),
    g(entry, 'reflect.proud') || '', g(entry, 'reflect.wasted') || '', g(entry, 'reflect.change') || '', goals,
    JSON.stringify(entry),
  ];
}

function saveDay(entry) {
  if (!entry || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) return { ok: false, error: 'Bad entry' };
  const sh = daysSheet();
  const row = rowFor(entry);
  const last = sh.getLastRow();
  let at = 0;
  if (last > 1) {
    const dates = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
    for (let i = 0; i < dates.length; i++) if (dates[i][0] === entry.date) { at = i + 2; break; }
  }
  if (at) sh.getRange(at, 1, 1, row.length).setValues([row]);
  else { sh.appendRow(row); sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).sort(1); }

  const folder = daysFolder();
  const name = entry.date + '.json';
  const files = folder.getFilesByName(name);
  const body = JSON.stringify(entry, null, 1);
  if (files.hasNext()) files.next().setContent(body); else folder.createFile(name, body, MimeType.PLAIN_TEXT);
  return { ok: true, date: entry.date };
}

/** Sheet rows plus the per-day files. The newer copy of each day wins, so a deleted row or file can still be restored. */
function allDays() {
  const byDate = {};
  const keep = function (x) { if (x && x.date && (!byDate[x.date] || (x.updatedAt || 0) > (byDate[x.date].updatedAt || 0))) byDate[x.date] = x; };
  const it = daysFolder().getFiles();
  while (it.hasNext()) { try { keep(JSON.parse(it.next().getBlob().getDataAsString())); } catch (e) {} }
  const sh = daysSheet(), last = sh.getLastRow();
  if (last > 1) sh.getRange(2, JSON_COL, last - 1, 1).getValues().forEach(function (r) { try { keep(JSON.parse(r[0])); } catch (e) {} });
  return Object.keys(byDate).sort().map(function (k) { return byDate[k]; });
}

function analysisSince(since) {
  const sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Analysis');
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 5).getDisplayValues()
    .filter(function (r) { return r[0] && r[0] >= since; })
    .map(function (r) { return { date: r[0], text: r[2], swap: r[3], weekly: r[4] }; });
}
