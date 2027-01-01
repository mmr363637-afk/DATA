#!/usr/bin/env python3
"""Phase 8 — View sweep: load every route, check console errors, null renders,
and visible content. Requires dev server on :8899."""
from playwright.sync_api import sync_playwright
import os

CHROME = '/opt/playwright/browsers/chromium-1247/chrome-linux64/chrome'
LAUNCH_KW = {'args': ['--no-sandbox']}
BASE_URL = os.environ.get('BASE_URL', 'http://127.0.0.1:8899')
if os.path.exists(CHROME):
    LAUNCH_KW['executable_path'] = CHROME

ROUTES = [
    'home', 'pretest', 'path', 'anatomy', 'physiology', 'conduction', 'lab', 'leads',
    'monitor', 'angio', 'library', 'compare', 'cases', 'workup', 'patient', 'calc',
    'quiz', 'interpret', 'drills', 'review', 'auscultation', 'exam', 'about',
]

ok, bad = [], []
def chk(name, cond, info=''):
    (ok if cond else bad).append(f"{'✔' if cond else '✘'} {name}{' — ' + info if info else ''}")

with sync_playwright() as p:
    browser = p.chromium.launch(**LAUNCH_KW)
    context = browser.new_context(viewport={'width': 1280, 'height': 900})
    page = context.new_page()
    for r in ROUTES:
        errors = []
        def on_console(m, errors=errors):
            if m.type == 'error': errors.append(m.text)
        def on_pageerror(e, errors=errors):
            errors.append(str(e))
        page.on('console', on_console)
        page.on('pageerror', on_pageerror)
        page.goto(f'{BASE_URL}/#/{r}', wait_until='networkidle')
        page.wait_for_timeout(800)
        body = page.eval_on_selector('body', 'e => e.innerText || ""')
        has_content = len(body.strip()) > 50
        root_children = page.eval_on_selector('#app, main, [data-view]', 'e => e ? e.children.length : 0')
        chk(f'route {r}: renders content', has_content, f'{len(body.strip())} chars')
        chk(f'route {r}: DOM populated', root_children > 0, f'{root_children} children')
        chk(f'route {r}: no console errors', len(errors) == 0, '; '.join(errors[:2]))
        page.remove_listener('console', on_console)
        page.remove_listener('pageerror', on_pageerror)

    # anatomy spots
    page.goto(f'{BASE_URL}/#/anatomy', wait_until='networkidle')
    page.wait_for_timeout(800)
    spots = page.eval_on_selector_all('.anno-spot', 'els => els.length')
    chk('anatomy: spot overlays present', spots > 0, f'{spots} spots')

    # library count
    page.goto(f'{BASE_URL}/#/library', wait_until='networkidle')
    page.wait_for_timeout(700)
    lib = page.eval_on_selector('body', 'e => e.innerText || ""')
    chk('library: shows patterns', 'الگو' in lib)

    # cases bank
    page.goto(f'{BASE_URL}/#/cases', wait_until='networkidle')
    page.wait_for_timeout(700)
    cs = page.eval_on_selector('body', 'e => e.innerText || ""')
    chk('cases: bank visible', 'کیس' in cs or 'بانک' in cs)

    browser.close()

print(f"\n{'=' * 60}")
print(f"PASS: {len(ok)}  |  FAIL: {len(bad)}")
if bad:
    print('\n--- FAILURES ---')
    for b in bad:
        print(' ' + b)
    exit(1)
else:
    print('\n✅ All view checks passed.')
