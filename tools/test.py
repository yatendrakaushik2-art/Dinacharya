"""
Headless test for Dinacharya, in light and dark.

Seeds three earlier days, logs one thing from Home during the day, runs the whole night check-in with a fake
Drive bridge using awkward real numbers (7 min of prayer, 8 h 38 min of screen, 1 h 40 min of study), then
checks the saved entry, the report, the next morning and the week review. Screenshots go to tools/shots/.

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
        res = {'ok': True, 'rows': [{'date': '2026-12-03', 'text': 'Study was strong in the morning and fell away after lunch.',
                                     'swap': 'Instead of YouTube after lunch, take a 20-minute nap with an alarm.',
                                     'weekly': 'WEEK REVIEW (27 Nov to 3 Dec): screen time over the limit on 4 of 4 days.'}]}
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


def dur(page, scope, h, m):
    page.fill(f'{scope} [data-h]', str(h)); page.fill(f'{scope} [data-m]', str(m))


def run(scheme):
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, color_scheme=scheme, device_scale_factor=2)
        ctx.route(FAKE, bridge)
        page = ctx.new_page(); page.set_default_timeout(6000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        page.clock.install(time='2026-12-03T15:30:00+05:30')
        page.goto(BASE)
        page.evaluate("([u, old]) => { localStorage.clear(); localStorage.setItem('dina.settings', JSON.stringify({driveUrl: u})); localStorage.setItem('dina.entries', JSON.stringify(old)); }", [FAKE, OLD])
        page.reload()
        page.screenshot(path=f'{OUT}/{scheme}-01-home.png', full_page=True)
        # log one thing in the afternoon, straight from Home
        tap(page, '[data-quick="6"]')
        tap(page, 'text=Add a spend'); page.fill('[data-c="what"]', 'Zomato, burger'); page.fill('[data-c="amt"]', '249')
        tap(page, '.rowcard >> text=Online order'); tap(page, '.rowcard >> text=Could skip')
        page.screenshot(path=f'{OUT}/{scheme}-02-quick-money.png', full_page=True)
        tap(page, '.nav [data-home]')
        page.clock.set_system_time('2026-12-03T21:30:00+05:30'); page.reload()
        tap(page, '[data-start]')
        # 1 mood
        tap(page, '.face[data-v="4"]'); tap(page, 'text=Motivated'); tap(page, '.chip:has-text("Back")')
        tap(page, '.q:has-text("Stress") .dot[data-v="4"]'); page.fill('.q:has-text("What caused") textarea', 'exam is 10 days away')
        tap(page, '[data-next]')
        # 2 sleep
        page.fill('.q:has-text("Slept last night") input', '01:10'); page.fill('.q:has-text("Woke up at") input', '08:05')
        assert 'Night sleep: 6 h 55 min' in page.content(), 'night sleep not computed'
        tap(page, '.q:has-text("How was the sleep") .dot[data-v="3"]'); tap(page, 'text=Phone in bed')
        tap(page, 'text=Add a sleep'); tap(page, '.rowcard >> text=Afternoon'); page.fill('[data-c="from"]', '14:10'); page.fill('[data-c="to"]', '15:25')
        tap(page, '.chip:has-text("Phone") >> nth=-1'); tap(page, '[data-p="m"][data-v="4"]')
        page.screenshot(path=f'{OUT}/{scheme}-03-sleep.png', full_page=True)
        tap(page, '[data-next]')
        # 3 body
        tap(page, '[data-m="breakfast"] >> text=Home'); page.fill('[data-m="breakfast"] [data-f="what"]', 'paratha'); page.fill('[data-m="breakfast"] [data-f="qty"]', '2')
        tap(page, 'text=Add an item'); page.fill('.rowcard [data-c="what"]', 'Parle-G biscuit'); page.fill('.rowcard [data-c="qty"]', '6'); tap(page, '.rowcard >> text=Packet')
        page.fill('.q:has-text("Water") .stepper input', '5')
        tap(page, '.q:has-text("Bath") .chip:has-text("Morning")'); dur(page, '.q:has-text("Bath took")', 0, 10)
        tap(page, '.chip:has-text("Walk")'); dur(page, '.q:has-text("Exercise time")', 0, 25)
        page.fill('.q:has-text("Weight") input', '94.2')
        page.screenshot(path=f'{OUT}/{scheme}-04-body.png', full_page=True)
        tap(page, '[data-next]')
        # 4 study: 1 h 40 min
        page.fill('[data-c="subject"]', 'Pharmacology, ANS'); tap(page, '.rowcard >> text=Video'); page.fill('[data-c="source"]', 'BTR video 4')
        dur(page, '.rowcard [data-dur="min"]', 1, 40); page.fill('[data-c="pages"]', '22'); page.fill('[data-c="qs"]', '40'); page.fill('[data-c="correct"]', '29')
        tap(page, '.dot[data-v="3"]'); page.fill('.q:has-text("Picked up") .stepper input', '4')
        page.screenshot(path=f'{OUT}/{scheme}-05-study.png', full_page=True)
        assert page.input_value('[data-durkey="study.hours"] [data-h]') == '1' and page.input_value('[data-durkey="study.hours"] [data-m]') == '40', 'study total not filled from cards'
        tap(page, '[data-next]')
        # 5 phone: 8 h 38 min, Telegram 46 min
        dur(page, '.q:has-text("Total screen")', 8, 38)
        dur(page, '[data-app="Telegram"]', 0, 46); dur(page, '[data-app="Instagram"]', 2, 5); dur(page, '[data-app="YouTube"]', 1, 12)
        dur(page, '.q:has-text("Movies, series")', 2, 30); page.fill('.q:has-text("What did you watch") textarea', 'a web series')
        page.screenshot(path=f'{OUT}/{scheme}-06-phone.png', full_page=True)
        tap(page, '[data-next]')
        # 6 people and temper
        tap(page, '[data-quick="Mummy"]'); page.fill('.rowcard [data-c="times"]', '3')
        tap(page, '.q:has-text("angry") .chip:has-text("Yes")')
        page.fill('.q:has-text("Each time") [data-c="who"]', 'Papa'); tap(page, 'text=Face to face'); page.fill('.q:has-text("Each time") [data-long="trigger"] textarea', 'He asked how much I studied')
        tap(page, 'text=Guilty about study')
        page.screenshot(path=f'{OUT}/{scheme}-07-people.png', full_page=True)
        tap(page, '[data-next]')
        # 7 outside and money (the afternoon spend is already here)
        assert page.input_value('[data-c="amt"]') == '249', 'quick-logged spend lost'
        tap(page, '.q:has-text("Went outside") .chip:has-text("No")')
        tap(page, '[data-next]')
        # 8 private
        tap(page, 'text=Acted on it'); tap(page, '.chip:has-text("Porn")'); tap(page, 'text=In bed with the phone'); dur(page, '.q:has-text("Time it took")', 0, 35)
        page.screenshot(path=f'{OUT}/{scheme}-08-private.png', full_page=True)
        tap(page, '[data-next]')
        # 9 the 24 hours: 7 minutes of prayer
        tap(page, '.chip:has-text("Morning")'); dur(page, '.q:has-text("Prayer time")', 0, 7)
        tap(page, '[data-refill]')
        assert page.input_value('[data-k="prayer"] [data-m]') == '7', 'prayer minutes not carried to the ledger'
        assert page.input_value('[data-k="study"] [data-h]') == '1' and page.input_value('[data-k="study"] [data-m]') == '40'
        dur(page, '[data-k="phone"]', 5, 0)
        page.screenshot(path=f'{OUT}/{scheme}-09-account.png', full_page=True)
        tap(page, '[data-next]')
        # 10 look back
        assert 'No phone before 9 am' in page.content(), "yesterday's promised change not shown"
        tap(page, '.q:has-text("Did you?") .chip:has-text("No")')
        page.fill('[data-g="0"] [data-f="what"]', 'Finished the ANS video'); page.fill('.q:has-text("Biggest mistake") textarea', 'Series after lunch')
        page.screenshot(path=f'{OUT}/{scheme}-10-lookback.png', full_page=True)
        tap(page, '[data-next]')
        # 11 tomorrow
        page.fill('[data-g="0"] [data-f="what"]', 'start Microbiology chapter 3'); page.fill('[data-g="0"] [data-f="when"]', '07:00'); page.fill('[data-g="0"] [data-f="where"]', 'my room')
        tap(page, '[data-next]')
        page.wait_for_timeout(600)
        page.screenshot(path=f'{OUT}/{scheme}-11-report.png', full_page=True)
        score = page.text_content('.ring text')
        html = page.content()
        for want in ('8 h 38 min', '1 h 40 min', 'Telegram', '46 min', 'You are repeating these', 'Screen time over limit', 'Biscuits:', '₹249', 'Papa', 'Acted on the urge', 'Not accounted for'):
            assert want in html, f'report is missing: {want}'
        e = saved[-1]
        assert e['done'] and abs(e['phone']['screen'] - 8.633) < 0.001 and abs(e['study']['hours'] - 1.667) < 0.001, 'exact hours not saved'
        assert e['phone']['apps']['Telegram'] == 46 and e['phone']['youtube'] == 72 and e['reflect']['prayerMin'] == 7 and abs(e['time']['hours']['prayer'] - 0.117) < 0.001
        assert e['people']['talks'][0] == {'who': 'Mummy', 'times': 3} and e['anger']['rows'][0]['who'] == 'Papa' and e['urge']['min'] == 35 and e['body']['bathMin'] == 10
        # next morning
        page.clock.set_system_time('2026-12-04T07:15:00+05:30')
        page.reload(); page.wait_for_timeout(500)
        page.screenshot(path=f'{OUT}/{scheme}-12-morning.png', full_page=True)
        assert 'start Microbiology chapter 3' in page.content(), 'plan missing in morning'
        assert 'At 07:00 in my room' in page.content(), 'if-then line missing'
        assert 'fell away after lunch' in page.content(), 'Claude analysis missing'
        tap(page, '.face[data-f="4"]'); tap(page, '[data-go-day]'); page.wait_for_timeout(300)
        tap(page, '[data-tick="0"]')
        tap(page, '[data-go="history"]'); page.wait_for_timeout(200)
        page.screenshot(path=f'{OUT}/{scheme}-13-review-week.png', full_page=True)
        html = page.content()
        for want in ('Mistakes you keep making', 'WEEK REVIEW', 'Phone by app, total', 'Urge acted days'):
            assert want in html, f'review is missing: {want}'
        tap(page, '[data-p="30"]'); tap(page, '[data-p="365"]')
        tap(page, '[data-report="2026-12-01"]'); page.wait_for_timeout(200)
        assert '2 h 30 min' in page.content(), 'a 1.x day does not read'
        page.goto(BASE); tap(page, '[data-go="settings"]'); page.fill('[data-t="studyTarget"] input', '9'); page.screenshot(path=f'{OUT}/{scheme}-14-settings.png', full_page=True)
        b.close()
    return errors, score


if __name__ == '__main__':
    ok = True
    for s in ('light', 'dark'):
        errs, score = run(s)
        print(s, 'score', score, 'saves', len(saved), 'errors', errs)
        ok = ok and not errs and len(saved) > 0
    sys.exit(0 if ok else 1)
