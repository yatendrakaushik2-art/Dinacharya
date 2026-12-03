# Dinacharya

A daily journal for the phone. In the morning it greets you with last night's plan. Through the day you log things as they happen. At night it walks you through the day in eleven chapters and ends with a strict Day Report. Every duration is typed as exact hours and minutes. Every finished day is copied to Google Drive, and Claude reads it each night and writes a deeper analysis that appears on the next morning's screen.

Live: https://yatendrakaushik2-art.github.io/Dinacharya/

Single-page web app. Installs to the home screen, works offline, no accounts, no ads, no tracking. Data stays on the phone and in your own Google Drive.

## Contents

1. [What it does](#what-it-does)
2. [Why it is built this way](#why-it-is-built-this-way)
3. [Project layout](#project-layout)
4. [Architecture](#architecture)
5. [Google Drive set-up](#google-drive-set-up)
6. [Claude's nightly analysis](#claudes-nightly-analysis)
7. [Data model](#data-model)
8. [Day score](#day-score)
9. [Running and testing locally](#running-and-testing-locally)
10. [Releasing](#releasing)
11. [Backup and restore](#backup-and-restore)
12. [Known limits](#known-limits)

## What it does

| Screen | When | What is on it |
| --- | --- | --- |
| Morning | First open between 4 am and noon | Greeting, one Gita line, how you feel (face and energy), last night's plan with its if-then lines, Claude's note on yesterday |
| Home | Any other time | Today's plan with tick boxes, Claude's note, **Log as the day goes** (one chip per chapter), this week as seven lamps, the Gita line, the journal button |
| Night check-in | Evening | Eleven chapters, listed below |
| Day Report | After the last chapter | Score out of 100, the mistakes you are repeating, where the time went (pie) and the hours you cannot account for, what went wrong, what went right, one "do this instead", study in detail, phone by app, food swaps, money, temper, today against the last 7 days, Claude's analysis when it arrives |
| Your days | Book icon | Week, month and year review against the period before; the mistakes you keep making with counts; phone by app; Claude's reviews; 30-day trends; every past day |
| Settings | Gear icon | Drive link, targets (study hours, screen limit, water), name, voice-typing language, backup file |

The journal day starts at 4 am, so writing after midnight still counts for the day you lived.

### The questions

| Chapter | Questions |
| --- | --- |
| Mood | Feeling (5 faces), one word, body ache, stress 1 to 5 and its cause |
| Sleep and waking | Slept at, woke at (night sleep is worked out), sleep quality and what spoiled it, each daytime sleep with from and to, first things after waking, energy in four parts of the day |
| Body and food | Four meals (kind, what, how much), everything eaten in between (name, quantity, time, source), junk and the feeling after, water, coffee or tea, bath and its minutes, exercise in your own words with its time, weight |
| Study | One card per sitting: subject and topic, kind (video, book, PDF, notes, MCQs, revision), source, time, pages, questions, correct. Total focused time (summed from the cards), focus depth, phone pick-ups during study |
| Phone | Total screen time, unlocks, time on each app (YouTube, Instagram, Telegram, WhatsApp, Chrome, Claude, ChatGPT, plus any you add), movies, series and reels with what was watched, news checking, Instagram status, new useless app |
| People and temper | Each person talked to, how many times, how, how long. Each time you got angry: with whom, how many times, on phone or face to face, what happened just before, what you were already feeling, whether it was fair, what you should have done |
| Outside and money | Each outing (where, with whom, what, what was eaten, time away). Every spend (what, amount, kind, needed or could skip) |
| Private | Sexual urge: none, came and passed, or acted on. Count, what happened, time taken, when, what was going on just before, the feeling after, the plan for next time |
| The 24 hours | Prayer (when, exact minutes, how many times), then the full day by category in hours and minutes. Study, sleep, prayer, exercise, outings and watching are filled from the other chapters. The screen shows what is not accounted for |
| Look back | Whether you made the change you promised yesterday, three good things with why, proud of, biggest mistake and whether it is a repeat, where time slipped and how long, one change, if-then guard |
| Tomorrow | Three goals, each with time and place (the app writes the if-then line), the likely obstacle and the plan for it |

Every chapter except the last two can be opened alone from Home during the day. It saves as you type and does not move the night check-in forward.

Text answers have a microphone button for voice typing in English or Hindi (Chrome on Android).

## Why it is built this way

Each design choice comes from research on journaling and habits:

- **If-then plans for tomorrow.** Plans that state when, where and how ("At 07:00 in my room, I will start Microbiology") roughly double follow-through compared with plain goals. Meta-analysis of 94 studies: d = 0.65 (Gollwitzer and Sheeran, 2006). The morning screen shows these lines.
- **Obstacle and plan (WOOP, mental contrasting).** Naming the likely obstacle and the response in advance.
- **Three good things, with the cause.** Gratitude and positive writing gave the most consistent wellbeing gains in a 2025 systematic review (Hoult et al., PLOS One). The Look back chapter asks for good things before the wasted time, so the journal does not become a list of faults.
- **Energy per part of the day.** After a few weeks the trend shows your best study hours.
- **A forgiving streak.** A week counts when 4 of its 7 days are journaled. Daily streaks that reset to zero after one miss make people quit.
- **Exact numbers, typed.** Durations are two boxes, hours and minutes. Counters have + and − and can also be typed. Version 1 used half-hour steps, which could not hold 7 minutes of prayer or 8 h 38 min of screen time.
- **Log when it happens.** Self-monitoring is one of the most replicated behaviour-change techniques, and it is more accurate the closer the record is to the event. Home has one chip per chapter for that.
- **Account for all 24 hours.** A time audit only works when the gap is visible, so the ledger shows the minutes that were not placed anywhere.
- **Trigger, state, response, next time.** The temper and urge questions follow the CBT self-monitoring record (antecedent, behaviour, consequence): what happened just before, what you were already feeling, what you did, what you will do next time. The aim is to find the pattern, not to punish.
- **Repeats are named.** Every flagged mistake has a key (`MISTAKE` in `app.js`). The report lists the ones made on 3 or more of the last 8 days, and the review counts them per week, month and year against the period before.
- **Real numbers for the phone.** The Phone chapter asks you to read screen time from Digital Wellbeing instead of guessing.

## Project layout

```
index.html              markup shell and all CSS (light and dark follow the phone)
app.js                  the whole app, in six numbered sections
sw.js                   service worker (offline, network-first)
manifest.webmanifest    install details
icon.svg, icon-*.png    app icon
apps-script/Code.gs     the Google Drive bridge (Apps Script web app)
tools/test.py           headless end-to-end test, light and dark
CHANGELOG.md            release notes
```

`app.js` sections:

1. **Content.** `CHAPTERS` (every question), `HOURS`, `MEALS`, `GITA`. To add, remove or reword a question, edit `CHAPTERS` only. Each field has a key `k` (where the answer is stored), a type `t`, a label, and optionally `opts`, `unit`, `step` or `show` (a condition).
2. **Storage.** `localStorage` keys `dina.entries`, `dina.settings`, `dina.analysis`.
3. **Drive sync.** `api(action, body)` posts plain text to the Apps Script URL (no CORS preflight). Saves are debounced 4 s after each change, and sent at once when the day is finished. Unsent days retry on every open and when the phone comes online.
4. **Day report.** `core(entry)` returns the score, the right and wrong lists, swaps, mistake keys and the time ledger for one day. It never reads another day, so it is safe to call for hundreds of days. `report(entry)` adds what needs other days: the 7-day comparison, the repeats and the food swaps. `period(end, n)` sums any n days for the review.
5. **Screens.** One function per screen. `FIELD` holds the field types: faces, chips, count, num, time, dur (hours and minutes), info, text, dots, energy4, hours, meals, rows (a list of cards built from a column spec), apps, kept, good3, goals. A new list question is one `rows` entry in `CHAPTERS` with its `cols`; no new code.
6. **Helpers and start-up,** including one-tap Drive linking through `#connect=<url>`.

## Architecture

```
Phone (Dinacharya, localStorage)
   │  POST text/plain JSON: save, all, analysis, ping
   ▼
Apps Script web app (apps-script/Code.gs, runs as you)
   ├── Sheet "Dinacharya Journal Data"
   │     Days      one row per day, readable columns + full entry JSON
   │     Analysis  one row per day, written by Claude
   └── Folder App Backups/Dinacharya/Days/<date>.json   one file per day
                    ▲
Claude scheduled task, nightly: reads Days, writes Analysis
```

## Google Drive set-up

Already created in Drive:

- Folder **App Backups / Dinacharya**
- Sheet **Dinacharya Journal Data** with the tabs `Days` and `Analysis`

Once, on a computer or in Chrome's desktop mode:

1. Go to script.google.com, tap **New project**, name it "Dinacharya Drive Bridge", and replace everything in `Code.gs` with [apps-script/Code.gs](apps-script/Code.gs) (the sheet and folder IDs are already filled in). Save.
2. **Deploy > New deployment**. Type: **Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy and allow access when Google asks.
3. Open the **/exec** URL on your phone and tap **Link Dinacharya to Drive**. Or paste the URL into Settings > Drive link and tap **Check link**.

The /exec URL is the only key to your journal. Keep it private. If it ever leaks, create a new deployment and archive the old one.

## Claude's nightly analysis

A Claude scheduled task runs every night at 3:37 am IST. It reads the `Days` tab and its own earlier rows in `Analysis`, and for each finished day without a row it writes, as a strict coach: where the time went with the real numbers, every mistake and whether it is a repeat of one it already called out, what to eat instead, the money and temper findings, and the one change for tomorrow. Column D holds the single "instead of X, do Y". Column E holds the 7-day pattern, plus a `WEEK REVIEW` every Monday, a `MONTH REVIEW` on the 1st and a `YEAR REVIEW` on 1 January, each against the period before. Column F is the mistake ledger: each repeated mistake with its running count and whether yesterday's instruction was followed. The app pulls these rows on open and shows them on the morning screen and in that day's report. You can also ask Claude in chat at any time: "analyse my Dinacharya journal".

## Data model

One entry per day, keyed by `YYYY-MM-DD`:

```js
{
  date, v: 2, updatedAt, syncedAt, step, done, score,
  morning:  { feel: 1-5, energy: 1-5, at },
  plan:     [{ what, line, done }],  planGuard,          // copied from yesterday's tomorrow
  mood:     { feel: 1-5, word, ache: [], stress: 1-5, stressWhy },
  time:     { bed: 'HH:MM', wake: 'HH:MM', sleepQ: 1-5, sleepBad: [], naps: [{ part, from, to }], afterWake: [],
              energy: { m, a, e, n }, outside, hours: { study, sleep, phone, watch, food, family, prayer, exercise, outside, work, other } },
  body:     { meals: { breakfast|lunch|snack|dinner: { kind, what, qty } }, bites: [{ what, qty, at, kind }], junkWhat, junkFeel,
              water, coffee, bath: [], bathMin, exercise: [], exWhat, exMin, routine, weight },
  study:    { rows: [{ subject, kind, source, min, pages, qs, correct, amount }], hours, focus, picks, other },
  phone:    { screen, unlocks, apps: { YouTube: min, ... }, youtube, watchMin, watchWhat, updates, insta, newApp },
  people:   { talks: [{ who, times, how: [], min }] },
  anger:    { any, rows: [{ who, times, how, trigger, state: [], fair, next }] },
  out:      { trips: [{ where, with, did, ate, min }] },
  money:    { items: [{ what, amt, kind, need }] },
  urge:     { any, count, what: [], times, min, when: [], before: [], after, next },
  reflect:  { kept, good: [{ what, why }], proud, mistake, repeat, wasted, wastedMin, change, guard, prayer: [], prayerMin, prayerTimes },
  tomorrow: { goals: [{ what, when, where }], obstacle, plan }
}
```

Units. `study.hours`, `phone.screen` and `time.hours.*` are decimal hours to three places (8 h 38 min is 8.633), as in version 1, so the Drive sheet columns and the Apps Script bridge did not change. Every other duration is whole minutes. `phone.youtube` mirrors `phone.apps.YouTube` for the sheet column. Days written in 1.x (`time.nap`, `time.otherSleep`, `phone.talked`) still read and score.

## Day score

Out of 100: study time against target 25, screen time within limit 15, focus depth 10, exercise 10, no junk 10, water against target 10, no daytime sleep over 30 minutes 5, went outside 5, prayer 5, no time-wasting app 5. Targets are in Settings.

Flags carry no points but are named, counted and compared: random YouTube over 30 min, watching over 1 h, one app over 90 min, phone first after waking, night sleep under 6 h or rated 2 or less, slept after 12:30, phone picked up 3 or more times during study, lost temper, avoidable spending, acted on the urge, promised change not made, under half the plan done, 2 h or more of the day not accounted for.

## Running and testing locally

```
python3 -m http.server 8765
pip install playwright && python3 -m playwright install chromium
python3 tools/test.py
```

The test seeds three days written by 1.x, logs a spend from Home in the afternoon, fills the whole check-in against a fake Drive bridge with awkward numbers (7 min of prayer, 8 h 38 min of screen, 1 h 40 min of study, 46 min of Telegram), and checks the saved entry, the report, the next morning and the week review. It fails on any console error. Screenshots go to `tools/shots/` (git-ignored).

## Releasing

1. Bump `VERSION` in `app.js`, the `?v=` on `app.js` in `index.html` and in `sw.js`, and `SHELL` in `sw.js`.
2. Add a CHANGELOG entry. Run the test.
3. Push to `main` and to `gh-pages`. **The live site is served from `gh-pages`.** A change only on `main` never goes live.
4. On the phone, wait about 2 minutes, close the app fully and reopen it.

## Backup and restore

Four layers:

1. On the phone, in `localStorage`.
2. In Drive, one sheet row per day. Google Sheets keeps version history (File > Version history).
3. In Drive, one JSON file per day. Drive keeps earlier versions, and a deleted file stays in Drive's Trash for 30 days.
4. Settings > Download backup, which saves one JSON file with everything.

**Restore from Drive** merges the sheet and the files and keeps the newer copy of each day, so a day survives if either the row or the file is deleted.

## Known limits

- Voice typing needs Chrome on Android and an internet connection.
- No push reminders. Set a daily phone alarm for your journaling time.
- Claude's analysis arrives the next morning, not the moment you finish. The built-in Day Report is instant.
- The full check-in takes 12 to 15 minutes if nothing was logged during the day. Log as the day goes and the night part is short.
- The Private chapter is saved to your Drive sheet like every other chapter, because Claude's analysis reads it. Anyone who can open that sheet can read it.
- The Drive sheet's readable columns are the 1.x ones. Everything new is in the `Full entry (JSON)` column.
