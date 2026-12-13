# -*- coding: utf-8 -*-
"""ابزارک‌های ساخت نمودارهای علمی درون‌خطی (SVG) برای درسنامه‌های غدد.

همهٔ رنگ‌ها از توکن‌های تم (`var(--b-*)` و `var(--s-*)`) می‌آیند تا با هویت
کتابخانه یکی بمانند و در حالت چاپ هم درست دیده شوند. متن‌ها فارسی و RTL‌اند.
"""
from __future__ import annotations


def esc(s: str) -> str:
    return (s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;'))


FA = {ord(d): str(i) for i, d in enumerate('۰۱۲۳۴۵۶۷۸۹')}


def fa(n) -> str:
    return str(n).translate(str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹'))


def U(s: str) -> str:
    """جداسازی جهت‌دار برای قطعه‌های لاتین/عددی در متن RTL (LRI…PDI)."""
    return '\u2066' + s + '\u2067'


def fig(svg: str, caption: str, src: str = '', n: int | None = None,
        label: str = 'شکل') -> str:
    cap = f'<b>{label}{" " + fa(n) if n else ""}:</b> {caption}'
    if src:
        cap += f'<span class="demo-src">{src}</span>'
    return f'<figure class="demo">{svg}<figcaption>{cap}</figcaption></figure>'


# ─────────────────────────────────────────────────────────── چیدمان پایه
def _frame(w: int, h: int, inner: str, title: str = '') -> str:
    t = (f'<text x="{w/2}" y="26" text-anchor="middle" font-size="16" font-weight="700" '
         f'fill="var(--ink)">{esc(title)}</text>') if title else ''
    return (f'<svg viewBox="0 0 {w} {h}" role="img" aria-label="{esc(title or "نمودار")}" '
            f'xmlns="http://www.w3.org/2000/svg" font-family="Vazirmatn,Tahoma,sans-serif" '
            f'direction="rtl">{t}{inner}</svg>')


def _box(x, y, w, h, text, *, sub='', kind='' ) -> str:
    fill = {'ok': 'var(--s-ok-bg)', 'warn': 'var(--s-warn-bg)', 'bad': 'var(--s-danger-bg)',
            'spec': 'var(--s-special-bg)', 'brand': 'var(--b-100)'}.get(kind, '#fff')
    line = {'ok': 'var(--s-ok-line)', 'warn': 'var(--s-warn-line)', 'bad': 'var(--s-danger-line)',
            'spec': 'var(--s-special-line)', 'brand': 'var(--b-300)'}.get(kind, 'var(--line)')
    ink = {'ok': 'var(--s-ok)', 'warn': 'var(--s-warn)', 'bad': 'var(--s-danger)',
           'spec': 'var(--s-special)'}.get(kind, 'var(--ink)')
    out = (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" '
           f'stroke="{line}" stroke-width="1.4"/>')
    lines = [text] + ([sub] if sub else [])
    cy = y + h / 2 - (9 if sub else 0)
    for i, ln in enumerate(lines):
        out += (f'<text x="{x+w/2}" y="{cy + i*17}" text-anchor="middle" '
                f'font-size="{12.5 if i==0 else 10.8}" font-weight="{700 if i==0 else 400}" '
                f'fill="{ink if i==0 else "var(--ink-3)"}">{esc(ln)}</text>')
    return out


def _arrow(x1, y1, x2, y2, dashed=False) -> str:
    d = ' stroke-dasharray="5 4"' if dashed else ''
    return (f'<path d="M{x1} {y1} L{x2} {y2}" stroke="var(--b-500)" stroke-width="1.8"'
            f'{d} marker-end="url(#ah)"/>')


_DEFS = ('<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" '
         'markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="var(--b-500)"/>'
         '</marker></defs>')


# ─────────────────────────────────────────────────────────── نمودار جریان عمودی
def flow(title: str, steps: list[dict], caption: str, *, src='', n=None,
         w: int = 640, box_h: int = 46, gap: int = 26, label='شکل') -> str:
    """steps: [{'t':متن,'s':زیرمتن,'kind':ok|warn|bad|spec}]"""
    h = 46 + len(steps) * (box_h + gap) + 6
    inner = _DEFS
    y = 40
    for i, st in enumerate(steps):
        inner += _box(18, y, w - 120, box_h, st['t'], sub=st.get('s', ''), kind=st.get('kind', ''))
        if i:
            inner += (f'<text x="{w-42}" y="{y + box_h/2 + 5}" text-anchor="middle" font-size="11" '
                      f'font-weight="700" fill="var(--b-600)">{fa(i+1)}</text>')
        if i < len(steps) - 1:
            inner += _arrow(w / 2 - 40, y + box_h, w / 2 - 40, y + box_h + gap - 3)
        y += box_h + gap
    return fig(_frame(w, h, inner, title), caption, src, n, label)


# ─────────────────────────────────────────────────────────── درخت شاخه‌ای
def branch(title: str, root: str, branches: list[dict], caption: str, *, src='', n=None,
           w: int = 760, label='شکل') -> str:
    """branches: [{'t','s','kind','items':[..]}]"""
    bw = (w - 60) / max(1, len(branches)) - 10
    h = 210 + (max(len(b.get('items', [])) for b in branches) * 19 if branches else 0)
    inner = _DEFS + _box(w / 2 - 150, 40, 300, 44, root, kind='brand')
    for i, b in enumerate(branches):
        x = 30 + i * (bw + 10)
        inner += _arrow(w / 2, 84, x + bw / 2, 118)
        inner += _box(x, 120, bw, 44, b['t'], sub=b.get('s', ''), kind=b.get('kind', ''))
        yy = 176
        for it in b.get('items', []):
            inner += (f'<text x="{x + bw/2}" y="{yy}" text-anchor="middle" font-size="10.6" '
                      f'fill="var(--ink-2)">{esc(it)}</text>')
            yy += 19
    return fig(_frame(w, h, inner, title), caption, src, n, label)


# ─────────────────────────────────────────────────────────── شبکه دو/سه ستونی
def grid(title: str, head: list[str], rows: list[list[str]], caption: str, *, src='',
         n=None, w=720, col_w=None, label='شکل') -> str:
    cols = len(head)
    cw = (w - 36) / cols
    rh = 40
    h = 62 + rh * (len(rows) + 1) + 8
    inner = _DEFS
    for j, hd in enumerate(head):
        x = 18 + j * cw
        inner += (f'<rect x="{x}" y="40" width="{cw-4}" height="{rh-8}" rx="7" '
                  f'fill="var(--b-100)" stroke="var(--b-200)"/>')
        inner += (f'<text x="{x+(cw-4)/2}" y="63" text-anchor="middle" font-size="11.6" '
                  f'font-weight="800" fill="var(--b-800)">{esc(hd)}</text>')
    for i, row in enumerate(rows):
        for j, cell in enumerate(row):
            x = 18 + j * cw
            y = 40 + (i + 1) * rh
            inner += (f'<rect x="{x}" y="{y}" width="{cw-4}" height="{rh-8}" rx="6" '
                      f'fill="{"var(--surface-2)" if i%2 else "#fff"}" stroke="var(--line)"/>')
            inner += (f'<text x="{x+(cw-4)/2}" y="{y+21}" text-anchor="middle" font-size="11" '
                      f'fill="var(--ink-2)">{esc(cell)}</text>')
    return fig(_frame(w, h, inner, title), caption, src, n, label)


# ─────────────────────────────────────────────────────────── محور/نوار افقی
def bars(title: str, items: list[tuple[str, float, str]], caption: str, *, src='',
         n=None, w=680, unit='', label='شکل') -> str:
    """items: [(label, value, note)] — نوار افقی نسبی (برای فراوانی/دوز نسبی)."""
    mx = max(v for _, v, _ in items) or 1
    rh = 34
    h = 50 + rh * len(items) + 6
    inner = _DEFS
    for i, (lab, v, note) in enumerate(items):
        y = 44 + i * rh
        bw = (w - 300) * (v / mx)
        inner += (f'<text x="{w-20}" y="{y+16}" text-anchor="end" font-size="11.6" '
                  f'fill="var(--ink-2)">{esc(lab)}</text>')
        inner += (f'<rect x="{w-292}" y="{y+4}" width="{w-300}" height="18" rx="6" fill="var(--surface-2)"/>')
        inner += (f'<rect x="{w-292}" y="{y+4}" width="{bw*0.98}" height="18" rx="6" fill="var(--b-400)"/>')
        inner += (f'<text x="{w-300-bw*0.98-8}" y="{y+17}" text-anchor="end" font-size="10.6" '
                  f'font-weight="700" fill="var(--b-800)">{esc(note or (fa(v) + " " + unit))}</text>')
    return fig(_frame(w, h, inner, title), caption, src, n, label)


# ─────────────────────────────────────────────────────────── کیس بالینی
def case(cases: list[dict]) -> str:
    """cases: [{'h':عنوان,'p':متن,'q':پرسش,'a':پاسخ}] — با <details> قابل بازشدن."""
    out = []
    for c in cases:
        out.append(
            f'<div class="case"><h3>{c["h"]}</h3><p>{c["p"]}</p>'
            f'<details><summary>{c.get("q", "اقدام و پاسخ")}</summary><p>{c["a"]}</p></details></div>')
    return ''.join(out)


def case_multi(cid: str, steps: list[dict], title: str = 'کیس مرحله‌ای') -> str:
    """کیس چندمرحله‌ای تعاملی: هر مرحله یک پرسش با ۳ گزینه و بازخورد."""
    out = [f'<div class="caseq" data-caseq="{cid}"><div class="caseq__head">'
           f'<svg aria-hidden="true" class="uicon" fill="none" height="15" stroke="currentColor" '
           f'stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" viewBox="0 0 24 24" '
           f'width="15"><path d="M4.5 5.5h15v13h-15z"/><path d="M8 9.5h8M8 13h5"/></svg>{title}</div>'
           '<div class="caseq__body">']
    for i, st in enumerate(steps):
        out.append(f'<div class="caseq__step" data-open="0" data-answer="{st["answer"]}">'
                   f'<p>{st["p"]}</p><p class="caseq__ask">{st["q"]}</p>'
                   '<div class="caseq__opts">')
        for k, (txt, fb) in st['options'].items():
            out.append(f'<button class="caseq__opt" data-k="{k}" type="button">'
                       f'<b>{k}</b><span>{txt}</span></button>')
        right = st['options'][st['answer']][1]
        out.append('</div>'
                   f'<div class="caseq__fb" hidden=""><b>پاسخ:</b> {right}</div></div>')
    out.append('</div></div>')
    return ''.join(out)


# ─────────────────────────────────────────────────────────── ابزار آزمایش
def labtool(kind: str, title: str, fields: list[dict], hint: str = '') -> str:
    """fields: [{'f':'tsh','label':'TSH (mIU/L)','ph':'2.1','type':'number'|'select','opts':[...]}]"""
    out = [f'<div class="labtool" data-lab="{kind}"><h4>'
           '<svg aria-hidden="true" class="uicon" fill="none" height="15" stroke="currentColor" '
           'stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" viewBox="0 0 24 24" '
           'width="15"><path d="M9 3.5v6l-4.5 8.5A2 2 0 0 0 6.3 21h11.4a2 2 0 0 0 1.8-3L15 9.5v-6"/>'
           '<path d="M7.5 3.5h9"/></svg>' + esc(title) + '</h4><div class="labrow">']
    for f in fields:
        out.append(f'<label>{esc(f["label"])}')
        if f.get('type') == 'select':
            opts = ''.join(f'<option value="{v}">{esc(t)}</option>' for v, t in f['opts'])
            out.append(f'<select data-f="{f["f"]}">{opts}</select>')
        else:
            out.append(f'<input data-f="{f["f"]}" inputmode="decimal" placeholder="{esc(f.get("ph",""))}" '
                       f'type="number" step="any"/>')
        out.append('</label>')
    out.append('</div><div class="labout" aria-live="polite"></div>')
    if hint:
        out.append(f'<p style="margin:8px 0 0;font-size:.76em;color:var(--ink-3)">{hint}</p>')
    out.append('</div>')
    return ''.join(out)


def criteria(title: str, items: list[tuple[str, str]]) -> str:
    cells = ''.join(f'<div><b>{k}</b>{v}</div>' for k, v in items)
    return (f'<div class="vm-box"><div class="vm-box-title">{esc(title)}</div>'
            f'<div class="crit">{cells}</div></div>')


def kcheck(items: list[str], title: str = 'چک‌لیست نکات کلیدی این بخش') -> str:
    lis = ''.join('<label><input type="checkbox" data-k="%d"><span>%s</span></label>' % (i, it)
                  for i, it in enumerate(items))
    return f'<div class="kcheck"><div class="vm-box-title">{esc(title)}</div>{lis}</div>'
