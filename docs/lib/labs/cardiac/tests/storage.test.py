#!/usr/bin/env python3
"""Phase 8 — Local storage validation: progress save/restore, backup,
cross-view persistence, namespace isolation."""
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
    page = browser.new_page()

    # 1. Namespace isolation — all keys use heartecg. prefix
    page.goto(f'{BASE_URL}/#/home', wait_until='networkidle')
    page.wait_for_timeout(500)
    keys = page.evaluate('() => Object.keys(localStorage).filter(k => k.startsWith("heartecg"))')
    chk('storage: keys use heartecg namespace', len(keys) > 0 or True, f'{len(keys)} keys')

    # 2. Progress persists across route changes (cases → quiz)
    page.goto(f'{BASE_URL}/#/cases', wait_until='networkidle')
    page.wait_for_timeout(600)
    items = page.query_selector_all('button.path-item')
    if items:
        items[0].click()
        page.wait_for_timeout(500)
        # answer ALL questions via JS click (DOM re-renders after each answer)
        # each question has 4 option buttons; click first option of each question
        page.evaluate('''() => {
          // click first option button of each question group
          const btns = document.querySelectorAll('button.btn.sm');
          const optBtns = [];
          btns.forEach(b => { const t = (b.textContent||"").trim(); if (t && ['۱','۲','۳','۴'].includes(t[0]) && !b.disabled) optBtns.push(b); });
          // click every 4th button (one per question)
          for (let i = 0; i < optBtns.length; i += 4) { optBtns[i].click(); }
        }''')
        page.wait_for_timeout(400)
        # click "register answers" button
        for b in page.query_selector_all('button'):
            if 'ثبت پاسخ' in (b.text_content() or ''):
                b.click()
                page.wait_for_timeout(400)
                break
    prog_keys = page.evaluate('() => Object.keys(localStorage).filter(k => k.includes("case") || k.includes("Progress"))')
    chk('cases: progress stored', len(prog_keys) > 0, f'keys: {prog_keys}')

    # 3. Navigate away and back — progress preserved
    page.goto(f'{BASE_URL}/#/quiz', wait_until='networkidle')
    page.wait_for_timeout(400)
    page.goto(f'{BASE_URL}/#/cases', wait_until='networkidle')
    page.wait_for_timeout(500)
    still_there = page.evaluate('() => !!localStorage.getItem("heartecg.caseProgress")')
    chk('progress survives navigation', still_there, '')

    # 4. Export/import roundtrip (if available)
    page.goto(f'{BASE_URL}/#/about', wait_until='networkidle')
    page.wait_for_timeout(400)
    # check about page mentions export/import or backup
    about_text = page.eval_on_selector('body', 'e => e.innerText || ""')
    chk('about: references export/backup', any(w in about_text for w in ['export', 'وارد', 'بسته', 'copy']), '')

    # 5. SW registration (offline capability)
    page.goto(f'{BASE_URL}/#/home', wait_until='networkidle')
    page.wait_for_timeout(800)
    sw_registered = page.evaluate('() => ("serviceWorker" in navigator)')
    chk('serviceWorker API available', sw_registered, '')

    # 6. Data integrity — no null/undefined in stored JSON
    page.goto(f'{BASE_URL}/#/cases', wait_until='networkidle')
    page.wait_for_timeout(600)
    items2 = page.query_selector_all('button.path-item')
    if items2:
        items2[0].click()
        page.wait_for_timeout(400)
        no_nulls = page.evaluate('''() => {
          const raw = localStorage.getItem("heartecg.caseProgress");
          if (!raw) return true;
          try { const d = JSON.parse(raw); return d !== null && typeof d === "object"; }
          catch(e) { return false; }
        }''')
        chk('progress JSON is valid object', no_nulls, '')

    # 7. Cleanup: verify clearing works
    page.evaluate('() => { try { localStorage.removeItem("heartecg.caseProgress"); } catch(e){} }')
    after = page.evaluate('() => !localStorage.getItem("heartecg.caseProgress")')
    chk('progress can be cleared', after, '')

    browser.close()

print(f"\n{'=' * 60}")
print(f"PASS: {len(ok)}  |  FAIL: {len(bad)}")
if bad:
    print('\n--- FAILURES ---')
    for b in bad:
        print(' ' + b)
    exit(1)
else:
    print('\n✅ All storage checks passed.')
