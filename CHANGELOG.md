# Changelog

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
