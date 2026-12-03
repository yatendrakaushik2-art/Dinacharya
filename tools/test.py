"""
Headless test for Dinacharya, in light and dark.

Runs the whole night check-in with a fake Drive bridge, then opens the next morning and checks
that the plan and Claude's analysis appear. Screenshots go to tools/shots/.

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


def bridge(route):
    body = json.loads(route.request.post_data or '{}')
    a = body.get('action')
    if a == 'save':
        saved.append(body['entry'])
        res = {'ok': True, 'date': body['entry']['date']}
    elif a == 'analysis':
        res = {'ok': True, 'rows': [{'date': '2026-12-03', 'text': 'Study was strong in the morning and fell away after lunch.',
                                     'swap': 'Instead of YouTube after lunch, take a 20-minute nap with an alarm.', 'weekly': ''}]}
    elif a == 'all':
        res = {'ok': True, 'entries': saved}
    else:
        res = {'ok': True, 'days': len(saved)}
    route.fulfill(status=200, content_type='application/json', body=json.dumps(res))


def run(scheme):
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, color_scheme=scheme, device_scale_factor=2)
        ctx.route(FAKE, bridge)
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        page.clock.install(time='2026-12-03T21:30:00+05:30')
        page.goto(BASE)
        page.evaluate("localStorage.clear(); localStorage.setItem('dina.settings', JSON.stringify({driveUrl: '%s'}))" % FAKE)
        page.reload()
        page.screenshot(path=f'{OUT}/{scheme}-1-home.png', full_page=True)
        page.click('[data-start]')
        # 1 mood
        page.click('.face[data-v="4"]'); page.click('text=Motivated'); page.click('.chip:has-text("Back")')
        page.screenshot(path=f'{OUT}/{scheme}-2-mood.png', full_page=True)
        page.click('[data-next]')
        # 2 time
        page.fill('input[type=time]', '06:40'); page.click('text=Phone'); page.click('[data-p="m"][data-v="4"]'); page.click('[data-p="a"][data-v="2"]')
        page.click('text=30 to 60 min'); page.click('.chip:has-text("Yes")')
        for _ in range(12): page.click('[data-k="study"] [data-d="1"]')
        for _ in range(4): page.click('[data-k="phone"] [data-d="1"]')
        page.screenshot(path=f'{OUT}/{scheme}-3-time.png', full_page=True)
        page.click('[data-next]')
        # 3 body
        page.click('[data-m="breakfast"] >> text=Home'); page.click('[data-m="snack"] >> text=Junk')
        page.fill('textarea', 'samosa'); page.click('text=Felt guilty')
        for _ in range(5): page.click('.q:has-text("Water") [data-d="1"]')
        page.click('.chip:has-text("Walk")'); page.fill('input[type=number]', '94.2')
        page.screenshot(path=f'{OUT}/{scheme}-4-body.png', full_page=True)
        page.click('[data-next]')
        # 4 study
        page.fill('[data-f="subject"]', 'Pharmacology'); page.fill('[data-f="amount"]', '2 chapters')
        for _ in range(11): page.click('.q:has-text("Focused study") [data-d="1"]')
        page.click('.dot[data-v="4"]')
        page.click('[data-next]')
        # 5 phone
        for _ in range(6): page.click('.q:has-text("Total screen") [data-d="1"]')
        for _ in range(3): page.click('.q:has-text("YouTube") [data-d="1"]')
        page.click('text=Not installed'); page.click('text=Mummy')
        page.screenshot(path=f'{OUT}/{scheme}-5-phone.png', full_page=True)
        page.click('[data-next]')
        # 6 reflect
        page.fill('[data-g="0"] [data-f="what"]', 'Finished two chapters'); page.fill('[data-g="0"] [data-f="why"]', 'Started at 7 sharp')
        page.click('.chip:has-text("Morning")')
        page.click('[data-next]')
        # 7 tomorrow
        page.fill('[data-g="0"] [data-f="what"]', 'start Microbiology chapter 3'); page.fill('[data-g="0"] [data-f="when"]', '07:00'); page.fill('[data-g="0"] [data-f="where"]', 'my room')
        page.fill('.q:has-text("What could stop") textarea', 'phone after lunch'); page.fill('.q:has-text("If it happens") textarea', 'phone goes to the other room')
        page.screenshot(path=f'{OUT}/{scheme}-6-tomorrow.png', full_page=True)
        page.click('[data-next]')
        page.wait_for_timeout(500)
        page.screenshot(path=f'{OUT}/{scheme}-7-report.png', full_page=True)
        score = page.text_content('.ring text')
        # next morning
        page.clock.set_system_time('2026-12-04T07:15:00+05:30')
        page.reload(); page.wait_for_timeout(500)
        page.screenshot(path=f'{OUT}/{scheme}-8-morning.png', full_page=True)
        assert 'start Microbiology chapter 3' in page.content(), 'plan missing in morning'
        assert 'At 07:00 in my room' in page.content(), 'if-then line missing'
        assert 'fell away after lunch' in page.content(), 'Claude analysis missing'
        page.click('.face[data-f="4"]'); page.click('[data-go-day]'); page.wait_for_timeout(300)
        page.click('[data-tick="0"]')
        page.screenshot(path=f'{OUT}/{scheme}-9-home-day.png', full_page=True)
        page.click('[data-go="history"]'); page.screenshot(path=f'{OUT}/{scheme}-10-history.png', full_page=True)
        page.goto(BASE); page.click('[data-go="settings"]'); page.screenshot(path=f'{OUT}/{scheme}-11-settings.png', full_page=True)
        b.close()
    return errors, score


if __name__ == '__main__':
    ok = True
    for s in ('light', 'dark'):
        errs, score = run(s)
        print(s, 'score', score, 'saves', len(saved), 'errors', errs)
        ok = ok and not errs and len(saved) > 0
    sys.exit(0 if ok else 1)
