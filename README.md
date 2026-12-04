# Dinacharya

A daily journal for the phone, built to be kept for years. **Since 5.0 it opens on one blank box**: write what is happening in your own words, tap Keep, close. The note is stored with its time and leaves the screen. Everything else is behind a PIN, and each night Claude files the notes into the pages of the day and writes the analysis.

Behind the PIN is the full journal: Every page is its own painting that changes as you fill it. In the morning it greets you with last night's plan. Through the day you log things as they happen: a study timer, a one-minute wave for the urge to scroll, a glass of water, a line in your own words. At night it walks you through the day in thirteen pages and ends with a strict Day Report. Every finished day lays one stone of a 365-stone temple. Every day is copied to Google Drive, and Claude reads it each night and writes a deeper analysis for the next morning.

Live: https://yatendrakaushik2-art.github.io/Dinacharya/

Single-page web app. Installs to the home screen, works offline, no accounts, no ads, no tracking. Data stays on the phone and in your own Google Drive.

## Contents

1. [What it does](#what-it-does)
2. [Why it is built this way](#why-it-is-built-this-way)
3. [Quick notes](#quick-notes)
4. [Project layout](#project-layout)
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
| **Write (front page)** | Every time the app opens | The date and time, the sun on its arc, one changing question, a blank box, starter words (Water, Studied, Did not, Ate, Urge ...) that type a label for you, the mic, **Keep**, and a thread of beads that lights one bead per note. No note, number or report is ever shown here |
| PIN | Lock icon on the front page | A 4-digit PIN, chosen on first use. Everything below is behind it. The door closes when you go back to the front page or leave the app for 20 seconds |
| Morning | First open between 4 am and noon | Sunrise with a flag for each goal set last night, one line, how you feel (face and energy), "what will test you today", last night's plan with its if-then lines and planned wake time, Claude's note on yesterday |
| Home | Any other time | The temple and how many stones are laid, today's plan with tick boxes, **Right now** (study timer, urge to scroll, glass of water, write a line), Claude's note, **Today's pages** (one tile per page, ticked once touched), one goal from the compass with its "why", this week as seven lamps, the line of the day |
| Night check-in | Evening | Thirteen pages, listed below |
| 2-minute day | Button on Home | Mood, sleep times, deep work, screen time, the free page and one goal for tomorrow. It still lays a stone |
| Urge to scroll | Wave button on Home | A 60-second countdown with a breathing cue while the sea in the picture falls, which app is pulling, what is going on, then "It passed" or "I opened it". Saved to the Phone page |
| Day Report | After the last page | The new stone dropping into the temple and a card to turn (a true fact about the day, or a line), score out of 100, the mistakes you are repeating, where the time went and the hours not accounted for, what went wrong, what went right, character, your own words, one "do this instead", study in detail, phone by app, food swaps, money, temper, today against the last 7 days, Claude's analysis when it arrives |
| Your days | Book icon | The full temple (tap a stone to open its day), days written of the last 28, hours won back from the screen, week, month and year review against the period before, the mistakes you keep making with counts, phone by app, Claude's reviews, 30-day trends, every past day |
| Compass | Compass icon | Six life areas (career, health, family, character, money, spirit), each with a goal, why it matters and this month's next step, and a letter to yourself a year from now |
| Settings | Gear icon | Compass, **Change the PIN**, **Start today again** (wipes today's entry on the phone and Drive), Drive link, targets (deep work, screen limit, water, old screen time), name, voice-typing language, backup file |

The journal day starts at 4 am, so writing after midnight still counts for the day you lived.

### The pages

Each page has its own scene, colours, watermark, a line (Gita, Kabir, old sayings or plain words, a different one each day) and one open question that changes daily ("Another" steps to the next). The scene is drawn from the answers, so it changes as the page is filled.

| Page | The scene | Questions |
| --- | --- | --- |
| Mood | The weather follows the face: storm to clear sky | Feeling (5 faces), the feeling named in two taps (family, then exact word), body ache, stress 1 to 5 and its cause |
| Sleep and waking | One bright star per hour slept; the window stays lit if you slept after 12:30 | Phone put down at, slept at, time to fall asleep, times woken, woke at, out of bed at (night sleep and time lying in bed are worked out), quality and what spoiled it, each daytime sleep, first phone pick-up, first things after waking, energy in four parts of the day |
| Body and food | A thali: each bowl fills with its meal (red for junk), the glass fills with water, the cup steams | Four meals (kind, what, how much), everything in between (name, quantity, time, source), junk and the feeling after, water, tea or coffee and the last cup's time, bath, exercise in your own words, sunlight, weight |
| Study and deep work | A shelf: each sitting adds a book, taller for longer, coloured by kind; the lamp lights once you start | One card per sitting: subject, kind (video, book, PDF, notes, MCQs, revision, work, skill), source, time, pages, questions, correct, start time, what the wrong answers mostly were, weakest topic, where you sat, where the phone was. Total, focus depth, phone pick-ups |
| Phone | An hourglass: fallen sand is today's screen time against your old habit, red past your limit | Total screen time, unlocks, time on each app, movies and reels with what was watched, news checking, each pull to scroll (time, app, trigger, rode it out or opened it, minutes lost), Instagram status, new useless app |
| People and temper | You are the gold star; each person is a star joined to you, ringed red where there was anger | Each person talked to, how many times, how, how it felt, how long. Time with family with the phone away. Each time you got angry: with whom, the trigger, what you were already feeling, whether it was fair, what you should have done |
| Outside and money | A bazaar street: footprints if you went out, a coin over the gullak for each spend (red if avoidable) | Each outing, every spend (what, amount, kind, needed or could skip) |
| Private | A boat on the sea: the sea rises with the urges, the boat tips if you acted | Sexual urge: none, came and passed, or acted on. Count, what happened, time taken, when, what came just before, the feeling after, the plan for next time |
| The 24 hours | A clock ring coloured by where the hours went | Prayer (when, exact minutes, times), then the whole day by category. Rows that other pages answer are filled in. Shows what is not accounted for |
| Character | A lotus with seven petals: pink when kept, grey when slipped | Seven virtues, each kept or slipped (truthful, patient, disciplined, kind, there for family, self-controlled, grateful), the one you are working on this week, a good deed, anyone hurt or lied to and how to set it right, which goals the day moved, whether you lived as the person you want to be. On Sundays, three questions about one person: what I received, what I gave, what trouble I caused |
| Look back | A diya on an evening window sill: the flame grows with each honest answer | Whether you made yesterday's promised change, today's plan goal by goal (done, partly, missed, and what got in the way), three good things with why, proud of, biggest mistake and whether it repeats, where time slipped, what the day taught you, what you would tell a friend who lived this day, one change, if-then guard |
| In my own words | An open notebook that fills with ink as the words add up | One ruled page. Starter lines, a time stamp, and a mic that keeps listening in English or Hindi until tapped again. Claude reads this page first and checks it against the numbers |
| Tomorrow | Sunrise and a path, with a flag for each goal written | Three goals with time and place (the app writes the if-then line), wake-up time, lights-out time, the likely obstacle and the plan for it |

Every page can be opened alone from Home during the day. It saves as you type and does not move the night check-in forward.

Text answers have a microphone button for voice typing in English or Hindi (Chrome on Android).

## Why it is built this way

Each choice comes from research on self-monitoring, habits and journaling. Version 3 followed a literature review made for this app.

- **Short enough to survive a bad day.** Most journaling and tracking apps are abandoned within two weeks, mostly from burden. The 2-minute day and the logging during the day exist so that the worst day still gets a page. "Never miss twice" matters more than a perfect entry.
- **A count that cannot be broken.** A broken streak shown on screen makes people quit sooner than no streak at all (Silverman and Barasch, 2023). The temple only ever grows: a missed day leaves no hole, it only builds slower. Home shows "written N of the last 28 days" instead of a chain.
- **If-then plans for tomorrow.** Plans that state when, where and how roughly double follow-through (Gollwitzer and Sheeran, 2006, d = 0.65 across 94 tests). The morning screen shows these lines, and Look back checks each one with a reason for every miss.
- **Catch the urge, not just the damage.** "Seven hours wasted" cannot be fixed. "It starts in bed after lunch when I am avoiding a hard chapter" can. The wave screen logs the app, the trigger and the outcome at the moment of the pull, and a pause before opening an app is itself one of the few things shown to cut openings (Grüning et al., 2023).
- **Output, not hours.** Practice testing and spaced revision are the two study techniques rated high-utility (Dunlosky et al., 2013). Study cards ask for questions, accuracy and what kind of mistakes, not only time and pages.
- **Name the feeling exactly.** People who label emotions precisely act on them less destructively (Kashdan et al., 2015). Mood is two taps: the family, then the word.
- **Real numbers for the phone.** Estimated screen time is rarely close to the logged figure (Parry et al., 2021), so the Phone page asks for Digital Wellbeing's numbers.
- **Strict about facts, kind to the person.** Self-compassion after failure increases the effort to improve (Breines and Chen, 2012). The report names behaviour with numbers and never the person, and Look back asks what you would tell a friend.
- **The page changes, so it is not a form.** Scenes drawn from the day's answers, a different line and question each day, and a card to turn at the end with something true about the day. The reward always points at real behaviour, never at the app.
- **Character and direction, not only productivity.** Franklin's daily virtue chart, Seneca's evening questions and Naikan's three questions are the oldest working versions of this journal. The Character page and the compass keep the days pointed at who you want to be, beyond any one exam.
- **Free writing as the catch-all.** A form only finds what it asks about. The free page takes everything else, in any language, and Claude reads it against the structured answers.
- **Exact numbers, typed.** Durations are two boxes, hours and minutes. Counters can be typed.
- **Account for all 24 hours.** A time audit works only when the gap is visible.

## Project layout

```
index.html              markup shell and all CSS (light and dark follow the phone)
art.js                  the look of every page: themes, scenes, lines, questions, the temple
app.js                  the app, in six numbered sections
sw.js                   service worker (offline, network-first)
manifest.webmanifest    install details
icon.svg, icon-*.png    app icon
apps-script/Code.gs     the Google Drive bridge (Apps Script web app)
tools/test.py           headless end-to-end test, light and dark
CHANGELOG.md            release notes
```

`art.js`:

- `THEME`: per page, accent and sky colour in light and dark, and the watermark. `paint(id)` in `app.js` puts them on `:root`, and every control on the page takes its colour from there.
- `SCENE`: one function per page that returns an SVG drawn from the entry. The open page repaints its scene after every change (`liveScene`). To restyle a page, edit its function only.
- `LINES` and `ASKS`: the lines and the open questions, per page. Add to a list and it joins the rotation.
- `temple(days, opts)`: 365 stones in 27 rows. Stones are laid in order, coloured by the day's score.

`app.js` sections:

1. **Content.** `CHAPTERS` (every question), `HOURS`, `MEALS`, `CORE` (feeling words), `VIRTUES`, `AREAS` (compass). To add, remove or reword a question, edit `CHAPTERS` only. Each field has a key `k` (where the answer is stored), a type `t`, a label, and optionally `opts`, `unit`, `step` or `show` (a condition).
2. **Storage.** `localStorage` keys `dina.entries`, `dina.settings` (includes the compass), `dina.analysis`, `dina.timer`.
3. **Drive sync.** `api(action, body)` posts plain text to the Apps Script URL (no CORS preflight). Saves are debounced 4 s after each change, and sent at once when the day is finished. Unsent days retry on every open and when the phone comes online. The compass is sent inside each saved day.
4. **Day report.** `core(entry)` returns the score, the right and wrong lists, swaps, mistake keys and the time ledger for one day. It never reads another day, so it is safe to call for hundreds of days. `report(entry)` adds what needs other days: the 7-day comparison, the repeats, the food swaps and planned against actual waking. `period(end, n)` sums any n days for the review.
5. **Screens.** One function per screen. `FIELD` holds the field types: faces, wheel, chips, count, num, time, dur, info, text, dots, energy4, hours, meals, rows (a list of cards built from a column spec), apps, kept, planCheck, good3, virtues, ask, diary, goals. A new list question is one `rows` entry in `CHAPTERS` with its `cols`; no new code.
6. **Helpers and start-up,** including one-tap Drive linking through `#connect=<url>`.

## Quick notes

The 4.x journal asked for 15 to 20 minutes of forms a night. That is time with the phone in the hand, which is how the scrolling starts. 5.0 moves the form-filling to Claude.

1. **Write.** `Write()` in app.js. The box autosaves as a draft (`dina.draft`). **Keep** calls `keepNote()`, which appends `{ t, at, text }` to `entry.notes` for the journal day and sends the day to Drive at once (with `keepalive`, so it survives closing the app). Leaving the app also keeps whatever is in the box, so nothing is left on screen.
2. **Hide.** `render()` sends every screen except Write through `Lock()` until the PIN is entered. The PIN is stored as a short hash in settings. It is a curtain against someone picking up the phone, not encryption: the data in `localStorage` is plain.
3. **Fill.** The nightly task reads the notes and writes, besides the analysis, the day as structured data: one last line in column E of the `Analysis` tab, `@@DAY {json}`, in the shape of the [data model](#data-model). `pullAnalysis()` cuts that line off (`splitFilled()`), and `fillDay()` merges it into the day with `mergeBlank()`: only blank fields are filled, so anything typed into a page by hand wins. The day is then marked `filled` and `done`, lays its stone, gets a Day Report and counts in the week, month and year review. The filled day is sent back to the `Days` tab.

Rules for the filled day: only what the notes say, never a guess; a topic not mentioned stays blank.

4. **Remind (5.1).** The analysis carries a card `#MISSED IN THE NOTES` with three bullets, `Topic: what to write`: the three most useful things the day's notes left out. `missedOf()` reads that card from the newest analysis (at most two days old) and `paintMissed()` draws it above the box on the front page. Tapping a topic types its label; a topic is ticked once any note of today names it. Only topic names are shown, never note text, so the front page stays safe to open in front of anyone.

**Forgot the PIN:** open your own bridge /exec link and tap **Link Dinacharya to Drive**. A link equal to the one already saved on the phone clears the PIN.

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
Claude scheduled task, nightly: reads Days (notes and pages), writes Analysis (cards, reviews, the filled day)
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

The bridge has not changed since 1.0. Everything added later travels in the `Full entry (JSON)` column and the per-day file, so no redeploy is needed for version 3, 4 or 5. The filled day comes back inside column E, which the bridge already returns.

## Claude's nightly analysis

A Claude scheduled task runs every night at 4:07 am IST, just after the journal day closes. It reads the `Days` tab and its own earlier rows in `Analysis`. For each closed day that has notes (or a finished check-in) and no row yet, it first files the notes into the data model (the `@@DAY` line, see [Quick notes](#quick-notes)), then reads the notes and the free page, then the structured answers, and writes as a strict coach: where the time went with the real numbers, what the free page says that the form missed and where the two disagree, every mistake and whether it is a repeat, the triggers behind the pulls to scroll, character and which compass goals moved, food, sleep, temper, money, and the changes for tomorrow with one question to think about. Column D holds the single "instead of X, do Y". Column E holds the 7-day pattern, plus a `WEEK REVIEW` every Monday, a `MONTH REVIEW` on the 1st and a `YEAR REVIEW` on 1 January, each against the period before. Column F is the mistake ledger: each repeated mistake with its running count and whether yesterday's instruction was followed. The app pulls these rows on open and shows them on the morning screen and in that day's report.

### Analysis format (column C, since 4.0)

Column C is written in topics so it reads point by point, never as a paragraph. The app parses it into animated cards:

```
#SLEEP|bad                                   topic card; status bad | ok | good colours its edge and pill
Bed | 00:40 | 23:30 | bad                    table row: label | you | aim | status
- Tea at 18:00 kept sleep away for 40 min.   bullet
> Fix: If it is 16:00, then no more tea.     fix callout
```

Topics in order: VERDICT, IN YOUR OWN WORDS, YOUR THINKING, IDEAS, MISSED IN THE NOTES, SLEEP, STUDY / WORK, PHONE, FOOD & BODY, MOOD & PEOPLE, CHARACTER & GOALS, PLAN, YESTERDAY'S INSTRUCTION, MONEY, PRIVATE, REPEATS, WHAT WENT WRONG, WHAT WENT RIGHT, HOW TO IMPROVE, THE ONE THING, QUESTION FOR YOU. Home and the morning screen show only VERDICT and THE ONE THING with a button to the full report. Rows without `#` lines fall back to plain text. Parser: `parseAnalysis()` in app.js; styles `.an`, `.atab`, `.ring` in index.html. Motion follows common UI guidance: ease-out entrances, stagger capped near 0.6 s, none under reduce-motion. You can also ask Claude in chat at any time: "analyse my Dinacharya journal".

### Claude's filing (outside the app)

Since 4 Dec 2026 the same nightly task also organises each day so that any later question can be answered from the right place. None of this is read by the app; it is for Claude in chat.

| Where | What | Use |
|---|---|---|
| Tab `Log` | The master log. One row per single fact: Date, Time, Category, Item, Number, Unit, His words, About, Status | Topic questions: ideas, thoughts, a person, what was watched |
| Tab `Day index` | One row per day: weekday, notes count, the day in one line, topics present, water, study min, watching min, sleep h, ideas and people, day file ID | Weekly totals and finding a date |
| Drive folder `Day Files` | One Google Doc per day: raw notes, numbers, thoughts, ideas, people, personal info, plans, the analysis | Reading one past day in full |

Categories in `Log`: Water, Tea/Coffee, Food, Sleep, Study, Watching, Phone, Exercise, Bath, Prayer, Weight, Health, Mood, Thought, Urge, Doing now, Plan, People, About a person, Personal info, Idea: poster, Idea: app, Idea: other, Money, Outing, Private, Other. Water rows hold the glasses added by that note, so a day's rows sum to its total. Rows are only ever appended.

## Data model

One entry per day, keyed by `YYYY-MM-DD`:

```js
{
  date, v: 2, updatedAt, syncedAt, step, done, short, score,
  compass:  { career|health|family|character|money|spirit: { goal, why, step }, letter },   // added on save, from Settings
  morning:  { feel: 1-5, energy: 1-5, test, at },
  plan:     [{ what, line, done, state: 'Done'|'Partly'|'Missed', why }],  planGuard,       // copied from yesterday's tomorrow
  mood:     { feel: 1-5, core, word, ache: [], stress: 1-5, stressWhy },
  time:     { lastPhone, bed, latency, wakeups, wake, outBed, sleepQ: 1-5, sleepBad: [], naps: [{ part, from, to }], firstPhone, afterWake: [],
              energy: { m, a, e, n }, outside, hours: { study, sleep, phone, watch, food, family, prayer, exercise, outside, work, other } },
  body:     { meals: { breakfast|lunch|snack|dinner: { kind, what, qty } }, bites: [{ what, qty, at, kind }], junkWhat, junkFeel,
              water, coffee, lastTea, bath: [], bathMin, exercise: [], exWhat, exMin, routine, sun, weight },
  study:    { rows: [{ subject, kind, source, min, pages, qs, correct, at, errors: [], weak, place, phoneAt, amount }], hours, focus, picks, other },
  phone:    { screen, unlocks, apps: { YouTube: min, ... }, youtube, watchMin, watchWhat, updates,
              urges: [{ at, app, trigger: [], did: 'Rode it out'|'Opened it', min }], insta, newApp },
  people:   { talks: [{ who, times, how: [], felt, min }], family },
  anger:    { any, rows: [{ who, times, how, trigger, state: [], fair, next }] },
  out:      { trips: [{ where, with, did, ate, min }] },
  money:    { items: [{ what, amt, kind, need }] },
  urge:     { any, count, what: [], times, min, when: [], before: [], after, next },
  char:     { virtues: { truth|patience|discipline|kind|family|control|grateful: 'Kept'|'Slipped' }, focus, deed, hurt, goals: [], align: 1-5,
              naikanWho, naikanGot, naikanGave, naikanTrouble },
  reflect:  { kept, good: [{ what, why }], proud, mistake, repeat, wasted, wastedMin, lesson, friend, change, guard, prayer: [], prayerMin, prayerTimes },
  notes:    [{ t, at: 'HH:MM', text }],  filled, filledSig,                              // quick notes from the front page; filled = Claude filed them
  diary:    { text },
  ask:      { <page id>: { q, a } },                                                        // the day's open question and its answer
  tomorrow: { goals: [{ what, when, where }], wake, sleepBy, obstacle, plan }
}
```

Units. `study.hours`, `phone.screen` and `time.hours.*` are decimal hours to three places (8 h 38 min is 8.633), as in version 1, so the Drive sheet columns and the Apps Script bridge did not change. Every other duration is whole minutes. Clock times are `HH:MM`. `phone.youtube` mirrors `phone.apps.YouTube` for the sheet column. `short: true` marks a 2-minute day. Days written in 1.x and 2.x still read and score.

## Day score

Out of 100: deep work against target 25, screen time within limit 15, focus depth 10, exercise 10, no junk 10, water against target 10, no daytime sleep over 30 minutes 5, went outside 5, prayer 5, no time-wasting app 5. Targets are in Settings. The weights have not changed since 1.0, so scores compare across versions. A 2-minute day scores only what it has.

Flags carry no points but are named, counted and compared: random YouTube over 30 min, watching over 1 h, one app over 90 min, phone first after waking, night sleep under 6 h or rated 2 or less, slept after 12:30, phone picked up 3 or more times during study, lost temper, avoidable spending, acted on the urge, promised change not made, under half the plan done, 2 h or more of the day not accounted for, any virtue marked slipped, gave in to the pull to scroll 3 or more times.

The stone a day lays is gold at 80 or more, then sandstone, pale sandstone and grey as the score falls.

## Running and testing locally

```
python3 -m http.server 8765
pip install playwright && python3 -m playwright install chromium
python3 tools/test.py
```

The test seeds three days written by 1.x, then lives a day: sets the compass, runs the study timer for 25 minutes, rides out an urge to scroll, logs a spend from Home, and fills all thirteen pages against a fake Drive bridge with awkward numbers (7 min of prayer, 8 h 38 min of screen, 1 h 40 min of study, 46 min of Telegram). It checks the saved entry, the report and the new stone, the next morning, the plan check, the review, and a 2-minute day. It fails on any console error. Screenshots go to `tools/shots/` (git-ignored).

## Releasing

1. Bump `VERSION` in `app.js`, the `?v=` on `art.js` and `app.js` in `index.html` and in `sw.js`, and `SHELL` in `sw.js`.
2. Add a CHANGELOG entry. Run the test.
3. Push to `main` and to `gh-pages`. **The live site is served from `gh-pages`.** A change only on `main` never goes live.
4. On the phone, wait about 2 minutes, close the app fully and reopen it.

## Backup and restore

Four layers:

1. On the phone, in `localStorage`.
2. In Drive, one sheet row per day. Google Sheets keeps version history (File > Version history).
3. In Drive, one JSON file per day. Drive keeps earlier versions, and a deleted file stays in Drive's Trash for 30 days.
4. Settings > Download backup, which saves one JSON file with everything, the compass included.

**Restore from Drive** merges the sheet and the files and keeps the newer copy of each day, so a day survives if either the row or the file is deleted. It also brings back the compass if the phone has none.

## Known limits

- The PIN hides the journal from someone holding the phone. It does not encrypt anything; a person with developer tools or your Drive can still read it.
- A day written only as notes has no report until Claude has filed it (the next morning). Notes kept after 4:07 am analysis has run for that day are saved but not analysed.
- Claude files only what the notes say. If you never mention water or screen time, those stay blank and score nothing.
- Voice typing needs Chrome on Android and an internet connection. Long dictation on the free page stops by itself after a pause on some phones; tap the mic again.
- No push reminders. Set a daily phone alarm for your journaling time.
- Screen time is typed from Digital Wellbeing. A web app cannot read it by itself.
- The study timer measures from start to stop. It does not know if you left the desk.
- Claude's analysis arrives the next morning, not the moment you finish. The built-in Day Report is instant.
- The full check-in takes 15 to 20 minutes if nothing was logged during the day. Log as the day goes, or use the 2-minute day.
- The Private page and the free page are saved to your Drive sheet like every other page, because Claude's analysis reads them. Anyone who can open that sheet can read them.
- The Drive sheet's readable columns are the 1.x ones. Everything new is in the `Full entry (JSON)` column.
