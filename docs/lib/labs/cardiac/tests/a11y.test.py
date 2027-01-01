#!/usr/bin/env python3
"""Phase 8 — Accessibility checks: keyboard navigation, focus management,
screen-reader labels, interactive elements reachable."""
from playwright.sync_api import sync_playwright
import os

CHROME = '/opt/playwright/browsers/chromium-1247/chrome-linux64/chrome'
LAUNCH_KW = {'args': ['--no-sandbox']}
BASE_URL = os.environ.get('BASE_URL', 'http://127.0.0.1:8899')
if os.path.exists(CHROME):
    LAUNCH_KW['executable_path'] = CHROME

ok, bad = [], []
def chk(name, cond, info=''):
    (ok if cond else bad).append(f"{'✔' if cond else '✘'} {name}{' — ' + info if info else ''}")

with sync_playwright() as p:
    browser = p.chromium.launch(**LAUNCH_KW)
    page = browser.new_page(viewport={'width': 1280, 'height': 900})

    # 1. Tab navigation reaches interactive elements on each key route
    routes_to_check = ['home', 'library', 'cases', 'anatomy', 'drills', 'quiz']
    for r in routes_to_check:
        page.goto(f'{BASE_URL}/#/{r}', wait_until='networkidle')
        page.wait_for_timeout(600)
        # tab through and collect focusable elements
        focused = []
        page.keyboard.press('Tab')
        for _ in range(15):
            el = page.evaluate('() => { const a = document.activeElement; return a ? (a.tagName + (a.getAttribute("aria-label")||a.textContent||"").slice(0,30)) : null; }')
            if el:
                focused.append(el)
            page.keyboard.press('Tab')
        has_focus = len(focused) > 0
        chk(f'route {r}: keyboard focus reaches elements', has_focus, f'{len(focused)} focused')

    # 2. Interactive elements have accessible names
    page.goto(f'{BASE_URL}/#/home', wait_until='networkidle')
    page.wait_for_timeout(500)
    no_label = page.evaluate('''() => {
      const els = document.querySelectorAll('button, a[href], [role="button"], input, select, textarea');
      const bad = [];
      for (const el of els) {
        const name = el.getAttribute('aria-label') || el.getAttribute('alt') ||
                     el.textContent.trim() || el.getAttribute('title') ||
                     (el.getAttribute('aria-labelledby') ? 'labelledby' : '');
        if (!name) bad.push(el.tagName + (el.className ? '.' + el.className.split(' ').join('.') : ''));
      }
      return bad;
    }''')
    chk('home: interactive elements have accessible names', len(no_label) == 0, f'{len(no_label)} unlabeled: {no_label[:5]}')

    # 3. Images have alt text
    page.goto(f'{BASE_URL}/#/anatomy', wait_until='networkidle')
    page.wait_for_timeout(800)
    no_alt = page.evaluate('''() => {
      const imgs = document.querySelectorAll('img');
      return [...imgs].filter(i => !i.alt).map(i => i.src.split('/').pop());
    }''')
    chk('anatomy: images have alt text', len(no_alt) == 0, f'{len(no_alt)} without alt: {no_alt[:5]}')

    # 4. Document has lang attribute
    page.goto(f'{BASE_URL}/#/home', wait_until='networkidle')
    lang = page.evaluate('() => document.documentElement.lang || document.documentElement.getAttribute("lang")')
    chk('document: has lang attribute', bool(lang), f'lang={lang}')

    # 5. Skip-to-content or landmark structure
    landmarks = page.evaluate('() => { const l = document.querySelectorAll("header, nav, main, aside, footer"); return l.length; }')
    chk('home: has landmark regions', landmarks >= 2, f'{landmarks} landmarks')

    # 6. Reduced motion respected
    css = page.evaluate('() => { for (const s of document.styleSheets) { try { for (const r of s.cssRules) { if (r.cssText && r.cssText.includes("prefers-reduced-motion")) return true; } } catch(e){} } return false; }')
    chk('css: prefers-reduced-motion defined', css, '')

    browser.close()

print(f"\n{'=' * 60}")
print(f"PASS: {len(ok)}  |  FAIL: {len(bad)}")
if bad:
    print('\n--- FAILURES ---')
    for b in bad:
        print(' ' + b)
    exit(1)
else:
    print('\n✅ All a11y checks passed.')
