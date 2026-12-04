"""
Headless test for Dinacharya, in light and dark.

Seeds three earlier days written by 1.x, then lives one day: sets the compass, runs the study timer, rides out an urge
to scroll, logs a spend from Home, and goes through all thirteen pages of the night check-in against a fake Drive
bridge, with awkward real numbers (7 min of prayer, 8 h 38 min of screen, 1 h 40 min of study). It checks the saved
entry, the report and the new stone, the next morning, the review, and a 2-minute day. Screenshots go to tools/shots/.

    python3 -m http.server 8765 &      # from the repo root
    python3 tools/test.py
"""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAKE = 'https://script.google.com/macros/s/TEST/exec'
OUT = os.path.join(os.path.dirname(__file__), 'shots')
os.makedirs(OUT, exist_ok=True)
saved = []

# Three finished days written by version 1.x: half-hour steps, old keys. They must still read and score.
OLD = {d: {'date': d, 'v': 1, 'updatedAt': 1, 'syncedAt': 1, 'step': 7, 'done': True, 'mood': {'feel': 3},
           'time': {'nap': 'Over 1 hour', 'outside': 'No', 'hours': {'study': 2.5, 'phone': 6}},
           'study': {'hours': 2.5, 'focus': 2, 'rows': [{'subject': 'Medicine', 'amount': '1 chapter'}]},
           'phone': {'screen': 7.5, 'youtube': 90, 'talked': ['Mummy']}, 'body': {'water': 3},
           'reflect': {'change': 'No phone before 9 am'}}
       for d in ('2026-11-30', '2026-12-01', '2026-12-02')}


def bridge(route):
    body = json.loads(route.request.post_data or '{}')
    a = body.get('action')
    if a == 'save':
        saved.append(body['entry'])
        res = {'ok': True, 'date': body['entry']['date']}
    elif a == 'analysis':
        res = {'ok': True, 'rows': [{'date': '2026-12-03', 'text': open(os.path.join(os.path.dirname(__file__), 'sample_analysis.txt')).read(),
                                     'swap': 'Instead of YouTube after lunch, take a 20-minute nap with an alarm.',
                                     'weekly': 'WEEK REVIEW (27 Nov to 3 Dec): screen time over the limit on 4 of 4 days.'},
                                    {'date': '2026-12-01', 'text': '', 'swap': '', 'weekly': '- Made-up pattern line.\n@@DAY ' + json.dumps({'date': 'x', 'done': False, 'body': {'water': 6, 'exercise': ['Walk']}, 'mood': {'word': 'Calm'}})}]}
    elif a == 'all':
        res = {'ok': True, 'entries': saved}
    else:
        res = {'ok': True, 'days': len(saved)}
    route.fulfill(status=200, content_type='application/json', body=json.dumps(res))


def tap(page, sel):
    """Click with the target scrolled to mid-screen, clear of the fixed button bar."""
    loc = page.locator(sel).first
    loc.evaluate("e => e.scrollIntoView({block: 'center'})")
    loc.click()


def enter(page):
    """From the front page, go through the PIN door (sets 1234 the first time)."""
    tap(page, '.door')
    for _ in range(2 if 'Choose a 4-digit PIN' in page.content() else 1):
        for k in '1234':
            page.click(f'[data-k="{k}"]')
        page.wait_for_timeout(200)
    page.wait_for_selector('.top [data-go="settings"], [data-morning], h1')


def dur(page, scope, h, m):
    page.fill(f'{scope} [data-h]', str(h)); page.fill(f'{scope} [data-m]', str(m))


def run(scheme):
    errors = []
    n = [0]
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, color_scheme=scheme, device_scale_factor=2)
        ctx.route(FAKE, bridge)
        page = ctx.new_page(); page.set_default_timeout(6000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errors.append(m.text))

        def shot(name):
            n[0] += 1
            page.screenshot(path=f'{OUT}/{scheme}-{n[0]:02d}-{name}.png', full_page=True)

        def nxt():
            tap(page, '[data-next]')

        page.clock.install(time='2026-12-03T15:30:00+05:30')
        page.goto(BASE)
        page.evaluate("([u, old]) => { localStorage.clear(); localStorage.setItem('dina.settings', JSON.stringify({driveUrl: u})); localStorage.setItem('dina.entries', JSON.stringify(old)); }", [FAKE, OLD])
        page.reload()
        # 5.0: the app opens on one blank box. A kept note leaves the screen, lands in the day with its time, and goes to Drive.
        assert page.locator('#note').count() == 1 and page.locator('.tile').count() == 0, 'the app should open on the blank page'
        # 5.1: the three things the last analysed day left out sit above the box; naming one in a note ticks it
        page.wait_for_selector('#missed [data-m]')
        assert page.locator('#missed [data-m]').count() == 3 and page.locator('#missed .told').count() == 0, 'three missed topics should show on the front page'
        assert 'Left out on' in page.inner_text('#missed'), 'missed strip heading'
        shot('front')
        tap(page, '[data-w="Water"]'); page.type('#note', '3 glasses. Studied anatomy 40 min, then 1 h of reels')
        tap(page, '#keep'); page.wait_for_timeout(500)
        assert page.input_value('#note') == '' and 'reels' not in page.content(), 'a kept note must not stay on the front page'
        assert page.locator('.mala .lit').count() == 1, 'one bead per note'
        assert page.locator('#missed .told').count() == 1 and page.locator('#missed [data-m="Water"].told').count() == 1, 'a note naming the topic should tick it'
        tap(page, '#missed [data-m="Sleep"]')
        assert page.input_value('#note') == 'Sleep: ', 'tapping a missed topic types its label'
        page.fill('#note', '')
        page.wait_for_timeout(300)
        assert saved and saved[-1]['notes'][0]['text'].startswith('Water: 3 glasses') and saved[-1]['notes'][0]['at'] == '15:30', 'note not sent to Drive'
        shot('front-kept')
        tap(page, '.door'); shot('pin')
        page.click('[data-k="9"]'); page.click('[data-k="9"]'); page.click('[data-k="9"]'); page.click('[data-k="9"]'); page.wait_for_timeout(200)
        page.click('[data-k="1"]'); page.click('[data-k="1"]'); page.click('[data-k="1"]'); page.click('[data-k="1"]'); page.wait_for_timeout(200)
        assert 'did not match' in page.content(), 'two different PINs must not be accepted'
        tap(page, '[data-front]')
        enter(page)
        assert '1 h of reels' in page.content(), 'the note should be listed behind the PIN'
        # Claude's filled day (the @@DAY line) fills blanks only: his own water stays 3, exercise is added, the marker is not shown
        d1 = page.evaluate("() => JSON.parse(localStorage.getItem('dina.entries'))['2026-12-01']")
        assert d1['body']['water'] == 3 and d1['body']['exercise'] == ['Walk'] and d1['filled'], 'fill-blank merge wrong'
        assert '@@DAY' not in page.evaluate("() => localStorage.getItem('dina.analysis')"), 'the data line must be cut from the review text'
        assert page.locator('.temple .st').count() == 3, 'three old days should be three stones'
        assert page.locator('.tile').count() == 13, 'one tile per page'
        shot('home')

        # the compass
        tap(page, '[data-go="compass"]')
        page.fill('[data-a="career"] [data-f="goal"]', 'Be a doctor people trust'); page.fill('[data-a="career"] [data-f="why"]', 'For my family and for my patients')
        shot('compass')
        tap(page, '.nav [data-home]')
        assert 'Be a doctor people trust' in page.content(), 'the compass goal should show on Home'

        # the study timer: 25 minutes
        tap(page, '[data-timer]')
        assert 'Stop and log' in page.content()
        page.clock.fast_forward('25:00')
        tap(page, '[data-timer]')
        assert page.input_value('.rowcard [data-dur="min"] [data-m]') == '25', 'timer minutes not on the study card'
        page.fill('[data-c="subject"]', 'Anatomy revision')
        tap(page, '.nav [data-home]')

        # an urge to scroll, ridden out
        tap(page, '[data-go="surf"]')
        tap(page, '[data-app] >> text=Instagram'); tap(page, '[data-trig] >> text=Bored')
        page.clock.fast_forward('00:20'); page.wait_for_timeout(100)
        shot('wave')
        tap(page, '[data-did="Rode it out"]')
        tap(page, '[data-water]'); tap(page, '[data-water]')
        assert '2 of 8 today' in page.content(), 'water taps not counted'

        # log one spend in the afternoon, straight from Home
        tap(page, '[data-quick="6"]')
        tap(page, 'text=Add a spend'); page.fill('[data-c="what"]', 'Zomato, burger'); page.fill('[data-c="amt"]', '249')
        tap(page, '.rowcard >> text=Online order'); tap(page, '.rowcard >> text=Could skip')
        shot('quick-money')
        tap(page, '.nav [data-home]')
        assert page.locator('.tile.has').count() == 4, 'study, phone, food (water) and money pages should be ticked'

        page.clock.set_system_time('2026-12-03T21:30:00+05:30'); page.reload(); enter(page)
        tap(page, '[data-start]')
        # 1 mood: the feeling in two taps
        tap(page, '.face[data-v="4"]'); tap(page, '[data-core] >> text=Happy'); tap(page, '[data-word] >> text=Motivated'); tap(page, '.chip:has-text("Back")')
        tap(page, '.q:has-text("Stress") .dot[data-v="4"]'); page.fill('.q:has-text("What caused") textarea', 'too much left to do')
        shot('mood')
        nxt()
        # 2 sleep
        page.fill('.q:has-text("Slept last night") input', '01:10'); page.fill('.q:has-text("Woke up at") input', '08:05'); page.fill('.q:has-text("Got out of bed") input', '08:40')
        assert 'Night sleep: 6 h 55 min' in page.content(), 'night sleep not computed'
        assert 'Lay in bed after waking: 35 min' in page.content(), 'time in bed after waking not computed'
        dur(page, '.q:has-text("Took how long")', 0, 25)
        tap(page, '.q:has-text("How was the sleep") .dot[data-v="3"]'); tap(page, 'text=Phone in bed')
        tap(page, 'text=Add a sleep'); tap(page, '.rowcard >> text=Afternoon'); page.fill('[data-c="from"]', '14:10'); page.fill('[data-c="to"]', '15:25')
        tap(page, '.chip:has-text("Phone") >> nth=-1'); tap(page, '[data-p="m"][data-v="4"]')
        shot('sleep')
        nxt()
        # 3 body
        tap(page, '[data-m="breakfast"] >> text=Home'); page.fill('[data-m="breakfast"] [data-f="what"]', 'paratha'); page.fill('[data-m="breakfast"] [data-f="qty"]', '2')
        tap(page, 'text=Add an item'); page.fill('.rowcard [data-c="what"]', 'Parle-G biscuit'); page.fill('.rowcard [data-c="qty"]', '6'); tap(page, '.rowcard >> text=Packet')
        page.fill('.q:has-text("Water") .stepper input', '5')
        tap(page, '.q:has-text("Bath") .chip:has-text("Morning")'); dur(page, '.q:has-text("Bath took")', 0, 10)
        tap(page, '.chip:has-text("Walk")'); dur(page, '.q:has-text("Exercise time")', 0, 25)
        page.fill('.q:has-text("Weight") input', '94.2')
        shot('body')
        nxt()
        # 4 study: the timer's 25 min card is already there; add 1 h 40 min
        assert page.input_value('[data-c="subject"]') == 'Anatomy revision', 'the timed sitting is missing'
        tap(page, 'text=Add another')
        card = page.locator('.rowcard').nth(1)
        card.locator('[data-c="subject"]').fill('Pharmacology, ANS'); card.locator('text=Video').click(); card.locator('[data-c="source"]').fill('BTR video 4')
        card.locator('[data-dur="min"] [data-h]').fill('1'); card.locator('[data-dur="min"] [data-m]').fill('40')
        card.locator('[data-c="pages"]').fill('22'); card.locator('[data-c="qs"]').fill('40'); card.locator('[data-c="correct"]').fill('29')
        card.locator('text=Forgot').click(); page.locator('.rowcard').nth(1).locator('text=On the desk').click()
        tap(page, '.dot[data-v="3"]'); page.fill('.q:has-text("Picked up") .stepper input', '4')
        shot('study')
        assert page.input_value('[data-durkey="study.hours"] [data-h]') == '2' and page.input_value('[data-durkey="study.hours"] [data-m]') == '5', 'study total not filled from cards'
        nxt()
        # 5 phone: 8 h 38 min, Telegram 46 min; the afternoon's wave is listed
        dur(page, '.q:has-text("Total screen")', 8, 38)
        dur(page, '[data-app="Telegram"]', 0, 46); dur(page, '[data-app="Instagram"]', 2, 5); dur(page, '[data-app="YouTube"]', 1, 12)
        dur(page, '.q:has-text("Movies, series")', 2, 30); page.fill('.q:has-text("What did you watch") textarea', 'a web series')
        assert 'Rode out 1 of 1' in page.content(), 'the ridden urge is not on the Phone page'
        shot('phone')
        nxt()
        # 6 people and temper
        tap(page, '[data-quick="Mummy"]'); page.fill('.rowcard [data-c="times"]', '3')
        tap(page, '.q:has-text("angry") .chip:has-text("Yes")')
        page.fill('.q:has-text("Each time") [data-c="who"]', 'Papa'); tap(page, 'text=Face to face'); page.fill('.q:has-text("Each time") [data-long="trigger"] textarea', 'He asked how much I studied')
        tap(page, 'text=Guilty about study')
        shot('people')
        nxt()
        # 7 outside and money (the afternoon spend is already here)
        assert page.input_value('[data-c="amt"]') == '249', 'quick-logged spend lost'
        tap(page, '.q:has-text("Went outside") .chip:has-text("No")')
        shot('money')
        nxt()
        # 8 private
        tap(page, 'text=Acted on it'); tap(page, '.chip:has-text("Porn")'); tap(page, 'text=In bed with the phone'); dur(page, '.q:has-text("Time it took")', 0, 35)
        shot('private')
        nxt()
        # 9 the 24 hours: 7 minutes of prayer
        tap(page, '.chip:has-text("Morning")'); dur(page, '.q:has-text("Prayer time")', 0, 7)
        tap(page, '[data-refill]')
        assert page.input_value('[data-k="prayer"] [data-m]') == '7', 'prayer minutes not carried to the ledger'
        assert page.input_value('[data-k="study"] [data-h]') == '2' and page.input_value('[data-k="study"] [data-m]') == '5'
        dur(page, '[data-k="phone"]', 5, 0)
        shot('account')
        nxt()
        # 10 character
        tap(page, '[data-v="truth"] >> text=Kept'); tap(page, '[data-v="patience"] >> text=Slipped')
        page.fill('.q:has-text("One good thing") textarea', 'Helped Papa set up his phone')
        tap(page, '.q:has-text("Which of my goals") .chip:has-text("Career")')
        page.fill('.askq textarea', 'I skipped the hard chapter and called it revision')
        shot('character')
        nxt()
        # 11 look back
        assert 'No phone before 9 am' in page.content(), "yesterday's promised change not shown"
        tap(page, '.q:has-text("Did you?") .chip:has-text("No")')
        page.fill('[data-g="0"] [data-f="what"]', 'Finished the ANS video'); page.fill('.q:has-text("Biggest mistake") textarea', 'Series after lunch')
        page.fill('.q:has-text("teach you") textarea', 'The phone wins when it is on the desk')
        shot('lookback')
        nxt()
        # 12 in my own words
        page.fill('.paper textarea', 'Aaj subah der se utha. Padhai theek hui par lunch ke baad series dekh li.')
        tap(page, '[data-s="What I feel right now"]')
        assert 'What I feel right now:' in page.input_value('.paper textarea'), 'starter line not added'
        shot('words')
        nxt()
        # 13 tomorrow
        page.fill('[data-g="0"] [data-f="what"]', 'start Microbiology chapter 3'); page.fill('[data-g="0"] [data-f="when"]', '07:00'); page.fill('[data-g="0"] [data-f="where"]', 'my room')
        page.fill('.q:has-text("I will wake up at") input', '06:30')
        shot('tomorrow')
        nxt()
        page.wait_for_timeout(1800)
        tap(page, '[data-flip]'); page.wait_for_timeout(900)
        shot('report')
        score = page.text_content('.ring text')
        html = page.content()
        for want in ('Stone 4 is laid', '8 h 38 min', '1 h 40 min', 'Telegram', '46 min', 'You are repeating these', 'Screen time over limit', 'Biscuits:', '₹249', 'Papa', 'Acted on the urge', 'Not accounted for',
                     'Slipped on being patient', 'Stayed truthful', 'Rode out 1 pull', 'Helped Papa set up his phone', 'In your own words', 'lunch ke baad series'):
            assert want in html, f'report is missing: {want}'
        e = saved[-1]
        assert e['done'] and abs(e['phone']['screen'] - 8.633) < 0.001 and abs(e['study']['hours'] - 2.083) < 0.001, 'exact hours not saved'
        assert e['phone']['apps']['Telegram'] == 46 and e['phone']['youtube'] == 72 and e['reflect']['prayerMin'] == 7 and abs(e['time']['hours']['prayer'] - 0.117) < 0.001
        assert e['people']['talks'][0] == {'who': 'Mummy', 'times': 3} and e['anger']['rows'][0]['who'] == 'Papa' and e['urge']['min'] == 35 and e['body']['bathMin'] == 10
        assert e['study']['rows'][0]['min'] == 25 and e['study']['rows'][1]['errors'] == ['Forgot'] and e['study']['rows'][1]['phoneAt'] == 'On the desk'
        assert e['phone']['urges'][0]['did'] == 'Rode it out' and e['phone']['urges'][0]['app'] == 'Instagram' and e['phone']['urges'][0]['trigger'] == ['Bored']
        assert e['mood']['core'] == 'Happy' and e['mood']['word'] == 'Motivated' and e['time']['latency'] == 25 and e['time']['outBed'] == '08:40'
        assert e['char']['virtues'] == {'truth': 'Kept', 'patience': 'Slipped'} and e['char']['goals'] == ['Career'] and 'hard chapter' in e['ask']['char']['a'] and e['ask']['char']['q']
        assert 'series dekh li' in e['diary']['text'] and e['tomorrow']['wake'] == '06:30' and e['compass']['career']['goal'] == 'Be a doctor people trust'
        # next morning
        page.clock.set_system_time('2026-12-04T07:15:00+05:30')
        page.reload(); enter(page); page.wait_for_timeout(500)
        shot('morning')
        html = page.content()
        assert 'start Microbiology chapter 3' in html, 'plan missing in morning'
        assert 'At 07:00 in my room' in html, 'if-then line missing'
        assert 'THE ONE THING' in html and 'VERDICT' in html and 'data-full=' in html, 'Claude analysis (compact) missing'
        assert '>PHONE<' not in html, 'morning should show only the verdict and the one thing'
        tap(page, '[data-full]'); page.wait_for_timeout(1600)
        shot('analysis-full')
        h2 = page.content()
        assert '>PHONE<' in h2 and '>SLEEP<' in h2 and 'class="atab"' in h2 and 'class="ring"' in h2 and 'li class="fix"' in h2, 'full analysis cards missing'
        page.go_back(); page.wait_for_timeout(400)
        assert 'You planned to wake at 06:30' in html, 'planned wake time missing'
        tap(page, '.face[data-f="4"]'); page.fill('#test', 'the phone after lunch'); tap(page, '[data-go-day]'); page.wait_for_timeout(300)
        assert 'the phone after lunch' in page.content()
        tap(page, '[data-tick="0"]')
        # the plan is checked on the Look back page
        tap(page, f'[data-quick="10"]')
        assert "Today's plan, honestly" in page.content(), 'plan check missing on Look back'
        tap(page, '.nav [data-home]')
        tap(page, '[data-go="history"]'); page.wait_for_timeout(200)
        shot('review-week')
        html = page.content()
        for want in ('Mistakes you keep making', 'WEEK REVIEW', 'Phone by app, total', 'Urge acted days', 'Good deed days', '4 stones of 365'):
            assert want in html, f'review is missing: {want}'
        assert page.locator('.temple [data-report]').count() == 4
        tap(page, '[data-p="30"]'); tap(page, '[data-p="365"]')
        tap(page, '.hist [data-report="2026-12-01"]'); page.wait_for_timeout(200)
        assert '2 h 30 min' in page.content(), 'a 1.x day does not read'
        # a 2-minute day
        page.goto(BASE); enter(page); tap(page, '[data-go="short"]')
        tap(page, '.face[data-v="2"]'); dur(page, '.q:has-text("Deep work")', 0, 45); page.fill('.paper textarea', 'Bura din. Kuch nahi hua. Kal subah 7 baje se shuru.')
        shot('two-minute')
        tap(page, '[data-done]'); page.wait_for_timeout(1700)
        assert 'Stone 5 is laid' in page.content() and 'A short page still counts' in page.content(), 'the short day did not lay a stone'
        assert saved[-1]['date'] == '2026-12-04' and saved[-1]['short'] is True and saved[-1]['done']
        page.goto(BASE); enter(page); tap(page, '[data-go="settings"]'); page.fill('[data-t="studyTarget"] input', '9'); shot('settings')
        # start today again: two taps, and Drive gets the blank day
        tap(page, '#wipe'); assert 'Tap again to erase today' in page.content(); tap(page, '#wipe'); page.wait_for_timeout(300)
        assert saved[-1]['date'] == '2026-12-04' and not saved[-1]['done'] and 'diary' not in saved[-1], 'today was not wiped'
        assert 'Stone 5' not in page.content() and page.locator('.temple .st').count() == 4, 'the wiped day should not be a stone'
        b.close()
    return errors, score


if __name__ == '__main__':
    ok = True
    for s in ('light', 'dark'):
        errs, score = run(s)
        print(s, 'score', score, 'saves', len(saved), 'errors', errs)
        ok = ok and not errs and len(saved) > 0
    sys.exit(0 if ok else 1)
