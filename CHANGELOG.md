# Changelog

## 5.3.0 (4 Dec 2026)

Study is out of Dinacharya. It is tracked in the CoreBTR Timetable app; this journal is only for what you are doing and not doing.

- Front page: the study prompts ("What did you study, and for how long?", "Total study today?") and the **Studied** starter word are gone.
- Home: the study timer ("Start a sitting") is gone; Right now keeps the urge wave, water and write a line.
- The Study page is gone: 12 pages in the night check-in, 12 tiles on Home, no study painting, quotes or open question.
- Score: deep work (25) and focus depth (10) no longer count. The other 65 raw points are scaled to 100, so a day is still scored out of 100. Every day is re-scored on the new scale, old days included, so scores before 5.3.0 are not comparable.
- Also removed because they only existed for study: the study and phone-during-study flags, the Study in detail card, study in the 7-day comparison, the Study trend and the study column in history (now screen time), the study questions and pages metrics, the deep-work target in Settings, the deep-work line in the 2-minute day, and the "best deep-work day" back-of-card line.
- The 24-hour ledger keeps its row, now named "Study (tracked in CoreBTR)", typed by hand and no longer filled from the app, so study hours are not counted as lost.
- Old days keep their study data in the stored entry and on Drive; the app just no longer shows or scores it. The Apps Script bridge is unchanged (its Study hours and Focus columns stay blank for new days).
- tools/test.py: checks that no timer, Studied starter or Study tile exists, that no `study` data is written, and the 12-page flow.

## 5.1.0 (4 Dec 2026)

What the notes left out stays in front of you, so telling everything becomes a habit.

- Front page: above the blank box, the three things the last analysed day's notes left out ("Left out on Thu 3 Dec. Tell me today:"), each with a short hint of what to write. Tap one and its label is typed for you. Once a note of today names the topic it is ticked and struck through. Topics only: nothing you wrote is ever shown there.
- They come from a new analysis card, `#MISSED IN THE NOTES` (three bullets, `Topic: what to write`), written by the nightly task. No card, or an analysis older than two days, shows nothing.
- Nightly task now also organises the day outside the app: a master log (tab `Log`, one row per fact), a date index (tab `Day index`) and one day file per day in Drive. New analysis cards `YOUR THINKING` and `IDEAS`. See README, "Claude's filing".
- tools/test.py covers the strip (three shown, tick on naming, tap types the label).

## 5.0.0 (4 Dec 2026)

Ready to go: open, write, close. Filling forms with the phone in the hand was costing more than it gave.

- The app opens on one blank box. Write in your own words, tap Keep. The note is saved with its time, sent to Drive at once and removed from the screen. Starter words (Water, Studied, Did not, Ate, Urge ...) type the label for you. The mic keeps listening until tapped again. Undo for 8 seconds.
- A thread of beads lights one bead per note: it shows how many, never what. A changing question sits above the box.
- Privacy: nothing written is shown on the front page. Home, the pages, reports, reviews, settings and the list of today's notes are behind a 4-digit PIN (chosen on first use, changed in Settings). Leaving the app keeps the text in the box and, after 20 seconds, closes the door. Forgot the PIN: open your own bridge link and tap Link.
- Claude fills the day. The nightly task files the notes into the data model and returns it as an `@@DAY {json}` line at the end of column E. The app fills only blank fields, marks the day done, lays the stone and builds the report and the reviews from it. No bridge redeploy.
- Nightly task rewritten: runs at 4:07 am IST (after the 4 am day change), analyses any closed day with notes, adds a NOT WRITTEN card for topics the notes never mentioned.
- Home has a Today's notes card (with delete) and a button back to the front page. The Day Report shows the notes of the day.
- tools/test.py covers the front page, the PIN, the note reaching Drive and the fill-blank merge.

## 4.0.0 (4 Dec 2026)

- Claude's analysis now reads topic by topic instead of as one long block. Column C of the Analysis tab uses a small format
  (`#TITLE|bad|ok|good`, `Label | you | aim | status` table rows, `- ` bullets, `> Fix:` lines) and the app draws each topic
  as its own card: icon, status pill, a You / Aim table, bullets and a fix callout. Order: Verdict, In your own words, Sleep,
  Study / work, Phone, Food and body, Mood and people, Character and goals, Plan, Money, Repeats, What went wrong,
  What went right, How to improve, The one thing, Question.
- Motion: cards rise in one after another (60 ms apart, capped at 0.6 s), table rows slide in, the day-score ring fills.
  Ease-out curves; no motion on phones set to reduce motion. Each card folds with a tap.
- Home and the morning screen show only the Verdict and The one thing, with a button to the full analysis.
- Old free-text analysis rows still show as before.
- Nightly task prompt rewritten to this format (Opus 5.5, medium effort). 3 Dec analysis rewritten in it.
- tools/test.py checks the compact and full analysis (sample in tools/sample_analysis.txt).

## 3.0.1 (3 Dec 2026)

- Settings > Today > Start today again: wipes today's entry on the phone and on Drive (two taps), so the day can be filled from the start. Earlier days are not touched.

## 3.0.0 (3 Dec 2026)

Every page a painting, a temple that grows a stone a day, and a page for your own words.

- Art: each of the thirteen pages has its own scene, colours, watermark and line. The scene is drawn from the day's answers and changes as the page is filled (weather for mood, stars for sleep, a thali, a bookshelf, an hourglass, a constellation of people, a bazaar and gullak, a boat on the sea, a 24-hour ring, a lotus, a diya, a notebook, a sunrise). All of it lives in the new `art.js`.
- The temple: every finished day lays one stone, coloured by its score. 365 stones build it. A missed day leaves no hole. Home shows days written of the last 28 and the hours won back from the screen.
- New page, In my own words: one ruled page for anything, in any language, with starter lines, a time stamp and a mic that keeps listening. Claude reads it first and checks it against the numbers.
- New page, Character: seven virtues kept or slipped, the one for this week, a good deed, anyone hurt, which goals the day moved, and three Sunday questions about one person.
- The compass: goals for career, health, family, character, money and spirit, each with its why and next step, and a letter to yourself. One goal shows on Home each day. It is sent to Drive with every day.
- Right now, on Home: a study timer that adds the sitting to the Study page, a one-minute wave for the urge to scroll (app, trigger, rode it out or opened it), a glass of water, write a line.
- The 2-minute day: mood, sleep, deep work, screen time, the free page and one goal. It lays a stone.
- One open question on every page, different each day, saved with its answer.
- Day complete: the new stone drops in and there is a card to turn.
- Mood: the feeling named in two taps. Sleep: phone down, time to fall asleep, times woken, out of bed, first phone pick-up. Study: start time, kind of mistakes, weakest topic, where you sat, where the phone was. People: how each talk felt, time with family. Body: sunlight, last cup. Look back: the plan checked goal by goal with what got in the way, what the day taught you, what you would tell a friend. Tomorrow: wake-up and lights-out times, checked next day. Morning: what will test you today.
- Wording no longer assumes an exam: study is "deep work" toward your goals.
- Data: old days still read and score. The Apps Script bridge is unchanged; no redeploy needed.

## 2.0.0 (3 Dec 2026)

Exact numbers and a full account of the day.

- Every duration is typed as hours and minutes (prayer 7 min, screen 8 h 38 min, study 1 h 40 min). Counters can be typed as well as stepped.
- Phone: time on each app, unlocks, movies, series and reels.
- Sleep: slept at, woke at, sleep quality, each daytime sleep from and to.
- Food: quantity for each meal, and every in-between item by name and quantity.
- Study: one card per sitting with kind, source, time, pages, questions and correct. The total is summed from the cards.
- New chapters: People and temper, Outside and money, Private, The 24 hours (with the minutes not accounted for).
- Look back asks whether yesterday's promised change was made.
- Home: Log as the day goes, one chip per chapter.
- Day Report is stricter and names repeated mistakes, with study, phone, food, money and temper detail.
- Your days: week, month and year review against the period before, with mistake counts.
- Fix: the report no longer recomputes earlier days recursively (it would have frozen the app after about three weeks of entries).
- Fix: the transparent strip above the bottom buttons no longer swallows taps.
- Data: old days still read. The Apps Script bridge is unchanged; no redeploy needed.

## 1.0.1 (3 Dec 2026)

- Fix: an untouched day (opened but nothing filled) was sent to Drive as a blank row.
- Fix: live link uses the repo's real name, Dinacharya (Pages links are case-sensitive).

## 1.0.0 (3 Dec 2026)

First release.

- Morning screen: greeting, Gita line, morning feeling and energy, last night's plan with if-then lines, Claude's note.
- Night check-in in seven chapters, mostly one-tap; voice typing for text answers.
- Day Report: score, time pie, right and wrong, one swap, 7-day comparison, Claude's analysis.
- History with 30-day trends; forgiving week streak (4 of 7 days).
- Google Drive sync through an Apps Script web app: sheet row plus one JSON file per day; restore from Drive; backup file.
- Nightly Claude analysis written to the Analysis tab.
