# Dinacharya

A daily journal for the phone. In the morning it greets you with last night's plan. At night it walks you through the day in seven short chapters, most of them one tap per question, and ends with a Day Report. Every finished day is copied to Google Drive, and Claude reads it each night and writes a deeper analysis that appears on the next morning's screen.

Live: https://yatendrakaushik2-art.github.io/dinacharya/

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
| Home | Any other time | Today's plan with tick boxes, Claude's note, this week as seven lamps (lit when the day was journaled), the Gita line, the journal button |
| Night check-in | Evening | Seven chapters: Mood, How the day went, Body and food, Study, Phone, Look back, Tomorrow |
| Day Report | After the last chapter | Score out of 100, where the time went (pie), what went right, what went wrong, one "do this instead", today against the last 7 days, Claude's analysis when it arrives |
| Your days | Book icon | Trends for score, study, screen time, weight and mood over 30 days, and every past day |
| Settings | Gear icon | Drive link, targets (study hours, screen limit, water), name, voice-typing language, backup file |

The journal day starts at 4 am, so writing after midnight still counts for the day you lived.

### The questions

| Chapter | Questions |
| --- | --- |
| Mood | Feeling (5 faces), one word, body ache |
| How the day went | Wake time, first things after waking, energy in the morning, afternoon, evening and night (low means tired), afternoon sleep, other sleep, went outside, hours by category |
| Body and food | Four meals (home, outside, junk, skipped, with what), the junk and how you felt after, water, coffee or tea, bath, exercise, minutes, full routine, weight |
| Study | Subject, source and amount (add rows), focused hours, focus depth |
| Phone | Screen time, random YouTube, Instagram, new useless app, news and updates, whom you talked to |
| Look back | Three good things with why, proud of, where time slipped, how long, one change, if-then guard, prayer |
| Tomorrow | Three goals, each with time and place (the app writes the if-then line), the likely obstacle and the plan for it |

Text answers have a microphone button for voice typing in English or Hindi (Chrome on Android).

## Why it is built this way

Each design choice comes from research on journaling and habits:

- **If-then plans for tomorrow.** Plans that state when, where and how ("At 07:00 in my room, I will start Microbiology") roughly double follow-through compared with plain goals. Meta-analysis of 94 studies: d = 0.65 (Gollwitzer and Sheeran, 2006). The morning screen shows these lines.
- **Obstacle and plan (WOOP, mental contrasting).** Naming the likely obstacle and the response in advance.
- **Three good things, with the cause.** Gratitude and positive writing gave the most consistent wellbeing gains in a 2025 systematic review (Hoult et al., PLOS One). The Look back chapter asks for good things before the wasted time, so the journal does not become a list of faults.
- **Energy per part of the day.** After a few weeks the trend shows your best study hours.
- **A forgiving streak.** A week counts when 4 of its 7 days are journaled. Daily streaks that reset to zero after one miss make people quit.
- **One tap where possible.** Chips, steppers and dots for about 80% of the questions keep the check-in near 5 minutes.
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
4. **Day report.** `report(entry)` returns the score, right and wrong lists, swaps, hours and the 7-day comparison. It is pure, so history and the Drive row use the same numbers.
5. **Screens.** One function per screen. `FIELD` holds the field types: faces, chips, count, num, time, text, dots, energy4, hours, meals, studyrows, people, good3, goals.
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

A Claude scheduled task runs every night at 3:37 am IST. It reads the `Days` tab, and for each day without an `Analysis` row it writes: a short analysis (where the time went, what went right and wrong, how to improve), one "do this instead of that" swap, and the pattern across the last 7 days. The app pulls these rows on open and shows them on the morning screen and in that day's report. You can also ask Claude in chat at any time: "analyse my Dinacharya journal".

## Data model

One entry per day, keyed by `YYYY-MM-DD`:

```js
{
  date, v: 1, updatedAt, syncedAt, step, done, score,
  morning:  { feel: 1-5, energy: 1-5, at },
  plan:     [{ what, line, done }],  planGuard,          // copied from yesterday's tomorrow
  mood:     { feel: 1-5, word, ache: [] },
  time:     { wake: 'HH:MM', afterWake: [], energy: { m, a, e, n }, nap, otherSleep, outside, hours: { study, sleep, phone, ... } },
  body:     { meals: { breakfast|lunch|snack|dinner: { kind, what } }, junkWhat, junkFeel, water, coffee, bath: [], exercise: [], exMin, routine, weight },
  study:    { rows: [{ subject, source, amount }], hours, focus },
  phone:    { screen, youtube, insta, newApp, updates, talked: [] },
  reflect:  { good: [{ what, why }], proud, wasted, wastedMin, change, guard, prayer: [] },
  tomorrow: { goals: [{ what, when, where }], obstacle, plan }
}
```

## Day score

Out of 100: study hours against target 25, screen time within limit 15, focus depth 10, exercise 10, no junk 10, water against target 10, no long daytime sleep 5, went outside 5, prayer 5, no time-wasting app 5. Targets are in Settings. The score is a mirror, not a grade: the trend matters more than one day.

## Running and testing locally

```
python3 -m http.server 8765
pip install playwright && python3 -m playwright install chromium
python3 tools/test.py
```

The test fills the whole check-in against a fake Drive bridge, opens the next morning, and checks that the plan, the if-then line and Claude's note appear. It fails on any console error. Screenshots go to `tools/shots/` (git-ignored).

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
