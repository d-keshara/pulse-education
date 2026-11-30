import sys, os
from playwright.sync_api import sync_playwright

BASE = os.environ.get('PULSE_URL', 'http://localhost:4317').rstrip('/')
OUT = os.path.join(os.path.dirname(__file__), 'pulse_shots')
os.makedirs(OUT, exist_ok=True)
errors = []
steps = []

def shot(page, name):
    page.screenshot(path=os.path.join(OUT, f'{name}.png'))

def step(name, ok=True, note=''):
    steps.append((name, ok, note))
    print(('OK  ' if ok else 'FAIL') + f' {name} {note}', flush=True)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1906, 'height': 790})
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    page.on('console', lambda m: m.type == 'error' and errors.append(f'console: {m.text}'))
    page.on('dialog', lambda d: d.accept())

    # public home
    page.goto(BASE + '/')
    page.wait_for_selector('.tg-c')
    step('home renders timetable', page.locator('.tg-c').count() > 5, f"{page.locator('.tg-c').count()} blocks")
    shot(page, '01-home')
    page.locator('#classes').scroll_into_view_if_needed(); shot(page, '02-home-classes')

    # apply
    page.goto(BASE + '/apply.html?class=c-phy27')
    page.wait_for_selector('.pc')
    page.fill('input[name=name]', 'Hirusha Bandara')
    page.fill('input[name=school]', 'Central College, Anuradhapura')
    page.fill('input[name=phone]', '071 234 5678')
    page.fill('input[name=gname]', 'Kumari Bandara')
    page.fill('input[name=gphone]', '077 765 4321')
    page.check('input[value=c-che27]')
    page.check('input[name=consent]')
    page.click('button[type=submit]')
    page.wait_for_selector('#done:not([hidden])')
    step('application submitted')
    shot(page, '03-apply-done')

    # dashboard via handoff (session written by apply page)
    page.goto(BASE + '/app/#/admissions')
    page.wait_for_selector('.review')
    step('admissions shows new application', page.get_by_text('Hirusha Bandara').count() > 0)
    page.get_by_text('Hirusha Bandara').first.click()
    shot(page, '04-admissions')
    page.get_by_role('button', name='Approve and admit').click()
    page.wait_for_selector('.drawer')
    step('approved -> student drawer opens')
    shot(page, '05-student-drawer')
    page.keyboard.press('Escape')

    # fees
    page.goto(BASE + '/app/#/fees')
    page.wait_for_selector('.fees-row')
    rows = page.locator('.tr.fees-row:not(.h)').count()
    step('fees table rows', rows > 50, f'{rows} rows')
    shot(page, '06-fees')
    page.locator('.tr.fees-row:not(.h) >> text=Mark paid').first.click()
    page.wait_for_selector('.modal')
    shot(page, '07-pay-dialog')
    page.locator('.modal footer .btn.fill').click()
    page.wait_for_selector('.toast >> text=Receipt')
    step('payment recorded', page.locator('.toast', has_text='Receipt').count() > 0)
    page.wait_for_timeout(300)
    page.locator('.pg-top .btn.wa').click()
    page.wait_for_selector('.modal')
    shot(page, '08-reminders')
    page.locator('.modal footer .btn.wa').click()
    page.wait_for_selector('text=WhatsApp reminders sent')
    step('reminders sent')

    for name in ['today', 'students', 'classes', 'attendance', 'exams', 'reports', 'messages', 'settings']:
        page.goto(BASE + f'/app/#/{name}')
        page.wait_for_selector('.pg')
        page.wait_for_timeout(250)
        shot(page, f'10-{name}')
        step(f'page {name}')

    # class detail
    page.goto(BASE + '/app/#/classes')
    page.locator('.class-card').first.click()
    page.wait_for_selector('.roster-row')
    shot(page, '11-class-detail'); step('class detail')

    # attendance: open register and mark by index
    page.goto(BASE + '/app/#/attendance')
    page.wait_for_selector('.pick-list button')
    page.locator('.pick-list button').first.click()
    page.get_by_role('button', name='Open register').click()
    page.wait_for_selector('.reg')
    first_idx = page.locator('.reg button small').first.inner_text().split(' ')[0]
    page.fill('.scan-in input', first_idx)
    page.keyboard.press('Enter')
    page.wait_for_selector('.scan-res')
    step('attendance by index', True, page.locator('.scan-res').inner_text().replace('\n', ' '))
    page.locator('.reg button').nth(1).click()
    page.wait_for_timeout(300)
    shot(page, '12-register')

    # exams: open pending or first exam, enter a mark, publish
    page.goto(BASE + '/app/#/exams')
    page.wait_for_selector('.exam-row')
    page.locator('.tr.exam-row:not(.h)').first.click()
    page.wait_for_selector('.mark-in')
    page.locator('.mark-in').first.fill('77')
    page.get_by_role('button', name='Save marks').click()
    page.wait_for_selector('text=Marks saved')
    shot(page, '13-marks'); step('marks saved')

    # student drawer from students page
    page.goto(BASE + '/app/#/students')
    page.locator('.tr.stu-row:not(.h)').first.click()
    page.wait_for_selector('.drawer .feegrid')
    shot(page, '14-student'); step('student drawer')
    page.keyboard.press('Escape')

    # teacher
    page.evaluate("localStorage.setItem('pulse.session', JSON.stringify({role:'teacher', teacherId:'t-phy', name:'Nuwan Karunaratne'}))")
    page.goto(BASE + '/app/#/teach'); page.reload()
    page.wait_for_selector('.class-card')
    shot(page, '15-teacher'); step('teacher home')
    for name in ['lessons', 'earnings', 'exams', 'attendance']:
        page.goto(BASE + f'/app/#/{name}'); page.wait_for_selector('.pg'); page.wait_for_timeout(200)
        step(f'teacher {name}')
    shot(page, '16-teacher-attendance')

    # login page
    page.evaluate("localStorage.removeItem('pulse.session')")
    page.goto(BASE + '/app/'); page.reload()
    page.wait_for_selector('.roles')
    shot(page, '17-login'); step('login page')

    # student portal on a phone
    m = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    mp = m.new_page()
    mp.on('pageerror', lambda e: errors.append(f'mobile pageerror: {e}'))
    mp.on('console', lambda msg: msg.type == 'error' and errors.append(f'mobile console: {msg.text}'))
    mp.goto(BASE + '/app/')
    mp.wait_for_selector('.roles')
    mp.locator('.roles > button').nth(1).click()
    mp.wait_for_selector('.pt-body')
    shot(mp, '20-portal-fees'); step('portal fees')
    has_due = mp.locator('.pt-due').count() > 0
    mp.goto(BASE + '/app/#/me/lessons'); mp.wait_for_selector('.pt-lesson'); shot(mp, '21-portal-lessons')
    step('portal lessons', True, f"{mp.locator('.pt-lesson.locked').count()} locked")
    mp.goto(BASE + '/app/#/me/results'); mp.wait_for_timeout(300); shot(mp, '22-portal-results')
    mp.goto(BASE + '/app/#/me/card'); mp.wait_for_selector('img.qr'); shot(mp, '23-portal-card'); step('portal card QR')
    if has_due:
        mp.goto(BASE + '/app/#/me/fees'); mp.wait_for_selector('.pt-btn')
        mp.click('.pt-btn'); mp.wait_for_selector('.co'); shot(mp, '24-checkout')
        mp.click('.co-pay'); mp.wait_for_selector('.pt-ok', timeout=8000)
        step('portal online payment')
        shot(mp, '25-portal-paid')
    # public pay page + receipt
    mp.goto(BASE + '/app/#/pay/PL-0005'); mp.wait_for_selector('.pp-card'); shot(mp, '26-paypage'); step('pay page')
    mp.goto(BASE + '/'); mp.wait_for_selector('.ttm-row, .ttm-none'); shot(mp, '27-home-mobile'); step('home mobile')
    mp.goto(BASE + '/apply.html'); mp.wait_for_selector('.pc'); shot(mp, '28-apply-mobile')
    # owner dashboard on phone
    mp.evaluate("localStorage.setItem('pulse.session', JSON.stringify({role:'owner', name:'Office'}))")
    mp.goto(BASE + '/app/#/fees'); mp.reload(); mp.wait_for_selector('.fees-row'); shot(mp, '29-fees-mobile'); step('fees mobile')

    # receipt
    page.evaluate("localStorage.setItem('pulse.session', JSON.stringify({role:'owner', name:'Office'}))")
    pid = page.evaluate("JSON.parse(localStorage.getItem('pulse.demo')).payments.at(-1).id")
    page.goto(BASE + f'/app/#/receipt/{pid}'); page.wait_for_selector('.receipt'); shot(page, '30-receipt'); step('receipt')

    b.close()

print('\nERRORS:' if errors else '\nNo console/page errors.')
for e in errors[:30]:
    print(' ', e)
print('FAILED STEPS:', [s for s in steps if not s[1]])
