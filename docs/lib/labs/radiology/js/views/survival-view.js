// RadioLab Studio — Section H: Textbook Academy (Felson + Raby + Merrill's + Bontrager + Weir & Abrahams),
// ER Survival Pitfalls & Radiography Positioning Lab

import { createPacsViewport } from '../core/pacs-engine.js?v=4.0';

const READ_KEY = 'radiolab_textbook_read_v1';

function loadReadSet() {
  try {
    return new Set(JSON.parse(localStorage.getItem(READ_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

function saveReadSet(s) {
  try { localStorage.setItem(READ_KEY, JSON.stringify(Array.from(s))); } catch { /* ignore */ }
}

export function renderSurvivalView(container, ctx) {
  const courses = Array.isArray(ctx.textbookCourses) ? ctx.textbookCourses : [];
  const sg = ctx.survivalGuide || { pitfalls: [], felsonAxioms: [], positioning: [] };

  let activeTab = 'courses'; // 'courses' | 'pitfalls' | 'positioning'
  let activeBookId = courses[0]?.id || 'felson';
  let activeChapIdx = 0;
  let pitRegion = 'همه';
  let posRegion = 'همه';
  let posSearch = '';
  let selectedPitIdx = 0;
  let quizChoice = null;
  const readChapters = loadReadSet();

  const pitRegions = ['همه', ...Array.from(new Set((sg.pitfalls || []).map((p) => p.region)))];
  const posRegions = ['همه', ...Array.from(new Set((sg.positioning || []).map((p) => p.region)))];
  const totalChapters = courses.reduce((acc, c) => acc + c.chapters.length, 0);

  container.innerHTML = `
    <div class="section-hero">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px">
        <div>
          <span class="badge cyan">کتابخانه آموزشی ۶ رفرنس استاندارد · Felson · Raby · Merrill's · Bontrager · Weir &amp; Abrahams</span>
          <h1 style="margin-top:6px">H. آکادمی درس‌نامه‌ها، دام‌های کشیک و پوزیشنینگ</h1>
          <p>آموزش تشریحی و گام‌به‌گام بر پایه ۶ کتاب مرجع رادیولوژی (${totalChapters} فصل کامل به‌همراه تصاویر بالینی در PACS)، مینی‌کورس دام‌های کشیک شب و مرجع استانداردهای پوزیشنینگ.</p>
        </div>
        <div class="chip-row" style="margin-top:4px">
          <button type="button" class="chip active" data-sg-tab="courses">📚 درس‌نامه‌های کتاب‌ها (${totalChapters} فصل)</button>
          <button type="button" class="chip" data-sg-tab="pitfalls">🚨 دام‌های کشیک و سیلوئت</button>
          <button type="button" class="chip emerald" data-sg-tab="positioning">📐 پوزیشنینگ و کیفیت تصویر</button>
        </div>
      </div>
    </div>

    <div id="survivalBody"></div>
  `;

  function getFilteredPitfalls() {
    return (sg.pitfalls || []).filter((p) => pitRegion === 'همه' || p.region === pitRegion);
  }

  function renderCoursesTab(body) {
    if (!courses.length) {
      body.innerHTML = '<div class="card"><p>درس‌نامه‌ها در حال بارگذاری هستند...</p></div>';
      return;
    }
    const book = courses.find((c) => c.id === activeBookId) || courses[0];
    activeBookId = book.id;
    if (activeChapIdx >= book.chapters.length) activeChapIdx = 0;
    const chap = book.chapters[activeChapIdx];
    const isRead = readChapters.has(chap.id);
    const bookReadCount = book.chapters.filter((ch) => readChapters.has(ch.id)).length;

    body.innerHTML = `
      <div class="module-grid" style="margin-bottom:14px">
        ${courses.map((b) => {
          const cnt = b.chapters.filter((x) => readChapters.has(x.id)).length;
          const isAct = b.id === book.id;
          return `
            <button type="button" class="module-card" data-book-id="${b.id}" style="${isAct ? 'border-color:var(--accent);box-shadow:var(--shadow-glow);background:var(--accent-soft)' : ''}">
              <div class="mod-head">
                <div class="mod-ico">${b.icon}</div>
                <span class="badge ${b.color || 'cyan'}">${b.badge} · ${cnt}/${b.chapters.length}</span>
              </div>
              <h3>${b.title}</h3>
              <p class="ltr" style="font-size:11px;margin-bottom:2px;color:var(--text-3)">${b.subtitle}</p>
              <p>${b.description}</p>
            </button>
          `;
        }).join('')}
      </div>

      <div class="workstation-sidebar-grid">
        <div class="card" style="padding:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <strong style="font-size:12.5px">فهرست فصل‌ها (${book.chapters.length})</strong>
            <span class="badge emerald mono">${bookReadCount}/${book.chapters.length} مطالعه</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${book.chapters.map((ch, idx) => {
              const done = readChapters.has(ch.id);
              return `
                <button type="button" class="layer-item ${idx === activeChapIdx ? 'active' : ''}" data-chap-idx="${idx}" style="flex-direction:column;align-items:flex-start;text-align:right;gap:3px">
                  <div style="display:flex;justify-content:space-between;width:100%;align-items:center">
                    <span class="badge ${idx === activeChapIdx ? 'cyan' : ''}" style="font-size:10px">${ch.num}</span>
                    ${done ? '<span style="font-size:11px;color:var(--accent-2)">✅ مطالعه‌شده</span>' : ''}
                  </div>
                  <div style="font-weight:700;font-size:12.5px;color:var(--text-0);line-height:1.45">${ch.title}</div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="workstation-grid">
          <div style="display:flex;flex-direction:column;gap:12px">
            <div class="card">
              <div class="card-header">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <span class="badge ${book.color || 'cyan'}">${chap.num}</span>
                  <span class="badge">${book.title}</span>
                </div>
                <button type="button" class="btn sm ${isRead ? 'emerald' : 'primary'}" id="toggleChapReadBtn">
                  ${isRead ? '✅ مطالعه تکمیل شد' : '☑️ علامت به عنوان مطالعه‌شده'}
                </button>
              </div>

              <h2 style="font-size:17px;font-weight:900;margin:0 0 10px;line-height:1.45">${chap.title}</h2>

              <div class="callout cyan" style="margin-bottom:14px;font-size:13px;line-height:1.7">
                <strong>🎯 خلاصه مفهومی فصل:</strong>
                <p style="margin:4px 0 0">${chap.summary}</p>
              </div>

              <div style="display:flex;flex-direction:column;gap:14px">
                ${chap.sections.map((sec) => `
                  <div style="background:var(--bg-2);border:1px solid var(--border);border-radius:12px;padding:12px 14px">
                    <h3 style="font-size:14px;font-weight:800;margin:0 0 8px;color:var(--accent)">📌 ${sec.heading}</h3>
                    <ul class="checklist">
                      ${sec.points.map((pt) => `<li><span class="chk-dot"></span><span style="line-height:1.75">${pt}</span></li>`).join('')}
                    </ul>
                  </div>
                `).join('')}
              </div>

              <div class="callout emerald" style="margin-top:14px;font-size:13px;line-height:1.7">
                <strong>💎 نکته طلایی کتاب (Clinical Pearl):</strong>
                <p style="margin:4px 0 0">${chap.pearl}</p>
              </div>

              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
                <div style="display:flex;gap:8px">
                  <button type="button" class="btn sm" id="prevChapBtn" ${activeChapIdx === 0 ? 'disabled' : ''}>← فصل قبلی</button>
                  <button type="button" class="btn sm primary" id="nextChapBtn" ${activeChapIdx >= book.chapters.length - 1 ? 'disabled' : ''}>فصل بعدی →</button>
                </div>
                ${chap.labRoute ? `<button type="button" class="btn sm emerald" id="goLabRouteBtn">🔬 ${chap.labLabel || 'تمرین عملی در آزمایشگاه'}</button>` : ''}
              </div>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:12px">
            <div id="coursePacsHost"></div>
            <div class="card" style="font-size:12px;color:var(--text-2);line-height:1.65">
              <strong>💡 روش پیشنهادی مطالعه:</strong>
              پس از خواندن نکات فصل و بررسی تصویر مرتبط در ایستگاه PACS بالا، دکمه <strong>«تمرین عملی در آزمایشگاه»</strong> را بزنید تا همان مفاهیم را روی کیس‌های واقعی و اسلایس‌های تعاملی تمرین کنید.
            </div>
          </div>
        </div>
      </div>
    `;

    createPacsViewport(body.querySelector('#coursePacsHost'), {
      title: `${chap.num} · ${chap.title}`,
      badge: 'تصویر مرجع فصل',
      src: chap.image,
    });

    body.querySelectorAll('[data-book-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeBookId = btn.dataset.bookId;
        activeChapIdx = 0;
        renderBody();
      });
    });
    body.querySelectorAll('[data-chap-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeChapIdx = Number(btn.dataset.chapIdx);
        renderBody();
      });
    });
    body.querySelector('#toggleChapReadBtn')?.addEventListener('click', () => {
      if (readChapters.has(chap.id)) readChapters.delete(chap.id);
      else readChapters.add(chap.id);
      saveReadSet(readChapters);
      renderBody();
    });
    body.querySelector('#prevChapBtn')?.addEventListener('click', () => {
      if (activeChapIdx > 0) { activeChapIdx--; renderBody(); }
    });
    body.querySelector('#nextChapBtn')?.addEventListener('click', () => {
      readChapters.add(chap.id);
      saveReadSet(readChapters);
      if (activeChapIdx < book.chapters.length - 1) { activeChapIdx++; renderBody(); }
    });
    body.querySelector('#goLabRouteBtn')?.addEventListener('click', () => {
      if (chap.labRoute) ctx.navigate(chap.labRoute);
    });
  }

  function renderBody() {
    const body = container.querySelector('#survivalBody');

    if (activeTab === 'courses') {
      renderCoursesTab(body);
      return;
    }

    if (activeTab === 'pitfalls') {
      const list = getFilteredPitfalls();
      if (selectedPitIdx >= list.length) selectedPitIdx = 0;
      const item = list[selectedPitIdx] || sg.pitfalls[0];

      body.innerHTML = `
        <div class="card" style="padding:10px 12px;margin-bottom:12px">
          <div class="chip-row">
            ${pitRegions.map((r) => `<button type="button" class="chip ${r === pitRegion ? 'active' : ''}" data-pit-reg="${r}">${r}</button>`).join('')}
          </div>
        </div>

        <div class="workstation-sidebar-grid">
          <div class="card" style="padding:10px">
            <div style="font-size:12px;font-weight:700;color:var(--text-2);margin-bottom:8px">فهرست دام‌های پرتکرار کشیک (${list.length})</div>
            <div style="display:flex;flex-direction:column;gap:6px">
              ${list.map((p, i) => `
                <button type="button" class="layer-item ${i === selectedPitIdx ? 'active' : ''}" data-pit-idx="${i}" style="flex-direction:column;align-items:flex-start;text-align:right;gap:4px">
                  <div style="font-weight:700;font-size:12.5px;color:var(--text-0)">${p.title}</div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:10.5px;color:var(--text-2)">
                    <span class="badge cyan" style="font-size:10px">${p.region}</span>
                    <span>${p.source.split('/')[0]}</span>
                  </div>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="workstation-grid">
            <div id="pitPacsHost"></div>

            <div style="display:flex;flex-direction:column;gap:12px">
              <div class="card">
                <div class="card-header" style="margin-bottom:8px">
                  <span class="badge cyan">${item.region}</span>
                  <span class="badge">${item.source}</span>
                </div>
                <h2 style="font-size:15.5px;font-weight:800;margin:0 0 8px">${item.title}</h2>

                <div class="callout danger" style="margin-bottom:10px">
                  <strong>⚠️ آسیب غالباً فراموش‌شده (Overlooked Injury):</strong>
                  <p style="margin:4px 0 0">${item.overlooked}</p>
                </div>

                <div style="font-size:12.5px;font-weight:700;margin-bottom:6px">📋 چک‌لیست کشیک (Questions to Ask):</div>
                <ul class="checklist" style="margin-bottom:10px">
                  ${item.checklist.map((c) => `<li><span class="chk-dot"></span><span>${c}</span></li>`).join('')}
                </ul>

                <div class="callout warn">
                  <strong>🪤 تله واریانت طبیعی / خطای تکنیکی:</strong>
                  <p style="margin:4px 0 0">${item.pitfallTrap}</p>
                </div>
              </div>

              <div class="card">
                <div class="card-header">
                  <h3 class="card-title">🧠 آزمونک کشیک: تله یا یافته واقعی؟</h3>
                </div>
                <p style="font-size:13px;font-weight:600;margin:0 0 8px">${item.quizQ}</p>
                <div class="quiz-options">
                  ${item.quizOpts.map((opt, idx) => {
                    let cls = 'quiz-opt';
                    if (quizChoice !== null) {
                      if (idx === item.quizAns) cls += ' correct';
                      else if (idx === quizChoice) cls += ' wrong';
                    }
                    return `<button type="button" class="${cls}" data-pit-q="${idx}">
                      <span class="opt-key">${String.fromCharCode(65 + idx)}</span>
                      <span>${opt}</span>
                    </button>`;
                  }).join('')}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="card" style="margin-top:16px">
          <div class="card-header">
            <h3 class="card-title">🫁 ماتریس قانون طلایی سیلوئت فلسون (Felson's Silhouette Sign · Ch. 6)</h3>
            <span class="badge cyan">کلید موضعی‌سازی بدون نیاز به CT</span>
          </div>
          <p style="font-size:12.5px;color:var(--text-2);margin:0 0 10px">
            هرگاه دو ساختار با دانسیته آب (مثل قلب یا دیافراگم و ریه پر از مایع/آتلکتازی) در یک صفحه آناتومیک کنار هم قرار بگیرند، مرز بین آن‌ها <strong>محو می‌شود</strong>.
          </p>
          <div style="overflow-x:auto">
            <table class="data-table">
              <thead>
                <tr>
                  <th>حاشیه محوشده در CXR</th>
                  <th>ساختار ریوی درگیر</th>
                  <th>نکته بالینی فلسون</th>
                </tr>
              </thead>
              <tbody>
                ${(sg.felsonAxioms || []).map((f) => `
                  <tr>
                    <td><strong>${f.border}</strong></td>
                    <td><span class="badge emerald">${f.structure}</span></td>
                    <td>${f.note}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      createPacsViewport(body.querySelector('#pitPacsHost'), {
        title: `${item.region} · ${item.title}`,
        badge: 'PACS کشیک',
        src: item.image,
      });

      body.querySelectorAll('[data-pit-reg]').forEach((b) => {
        b.addEventListener('click', () => {
          pitRegion = b.dataset.pitReg;
          selectedPitIdx = 0;
          quizChoice = null;
          renderBody();
        });
      });
      body.querySelectorAll('[data-pit-idx]').forEach((b) => {
        b.addEventListener('click', () => {
          selectedPitIdx = Number(b.dataset.pitIdx);
          quizChoice = null;
          renderBody();
        });
      });
      body.querySelectorAll('[data-pit-q]').forEach((b) => {
        b.addEventListener('click', () => {
          quizChoice = Number(b.dataset.pitQ);
          renderBody();
        });
      });
    } else {
      const q = posSearch.trim().toLowerCase();
      const filtered = (sg.positioning || []).filter((p) => {
        if (posRegion !== 'همه' && p.region !== posRegion) return false;
        if (q && !`${p.view} ${p.region} ${p.cr} ${p.criteria} ${p.error}`.toLowerCase().includes(q)) return false;
        return true;
      });

      body.innerHTML = `
        <div class="card" style="margin-bottom:14px">
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">
            <div class="chip-row">
              ${posRegions.map((r) => `<button type="button" class="chip emerald ${r === posRegion ? 'active' : ''}" data-pos-reg="${r}">${r}</button>`).join('')}
            </div>
            <input type="search" id="posSearchInput" value="${posSearch}" placeholder="جستجوی نما (مثلاً Grashey، Mortise، C7، Scottie)..." style="min-width:240px;padding:7px 11px;border-radius:9px;border:1px solid var(--border);background:var(--bg-2);color:var(--text-0);font-size:12.5px" />
          </div>
        </div>

        <div class="module-grid">
          ${filtered.map((p) => `
            <div class="card" style="display:flex;flex-direction:column;gap:8px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
                <span class="badge cyan">${p.region}</span>
                <div style="display:flex;gap:5px">
                  <span class="badge mono">SID: ${p.sid}</span>
                  <span class="badge mono">${p.kvp}</span>
                </div>
              </div>
              <h3 style="font-size:14.5px;font-weight:800;margin:0" class="ltr">${p.view}</h3>
              <div style="font-size:12.5px;line-height:1.65">
                <div><strong>🎯 پرتو مرکزی (CR):</strong> ${p.cr}</div>
                <div><strong>🫁 تنفس:</strong> ${p.resp}</div>
              </div>
              <div class="callout emerald" style="padding:8px 10px;font-size:12px">
                <strong>✅ معیارهای پذیرش استاندارد (Evaluation Criteria):</strong>
                <p style="margin:3px 0 0">${p.criteria}</p>
              </div>
              <div class="callout warn" style="padding:8px 10px;font-size:12px">
                <strong>⚠️ خطای رایج تکنیکی:</strong>
                <p style="margin:3px 0 0">${p.error}</p>
              </div>
            </div>
          `).join('') || '<div class="card"><p>نمایی با این عبارت یافت نشد.</p></div>'}
        </div>
      `;

      body.querySelectorAll('[data-pos-reg]').forEach((b) => {
        b.addEventListener('click', () => { posRegion = b.dataset.posReg; renderBody(); });
      });
      const inp = body.querySelector('#posSearchInput');
      inp?.addEventListener('input', (e) => {
        posSearch = e.target.value;
        const pos = inp.selectionStart;
        renderBody();
        const nextInp = body.querySelector('#posSearchInput');
        if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
      });
    }
  }

  container.querySelectorAll('[data-sg-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.sgTab;
      container.querySelectorAll('[data-sg-tab]').forEach((b) => b.classList.toggle('active', b.dataset.sgTab === activeTab));
      renderBody();
    });
  });

  renderBody();
}
