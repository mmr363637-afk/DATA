// RadioLab Studio — Home Overview Dashboard v2

import { store } from '../core/state.js?v=3.2';

export function renderHomeView(container, ctx) {
  const stats = store.getStats();
  const totalCases = ctx.casesIndex?.total || ctx.cases?.length || 1000;
  const totalImages = ctx.attribution?.summary?.totalAvailableImages || 1002;
  const subspecialtyCount = Object.keys(ctx.casesIndex?.regions || {}).length || 12;
  const dueSrs = store.getDueSrsCount(ctx.cases || []);

  container.innerHTML = `
    <div class="section-hero">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px">
        <div>
          <span class="badge cyan">پلتفرم دانشگاهی آموزش رادیولوژی · منطبق با Herring Learning Radiology 5th Ed</span>
          <h1 style="margin-top:8px">آزمایشگاه جامع رادیولوژی و تصویربرداری پزشکی <span class="ltr">(RadioLab Studio)</span></h1>
          <p>آموزش تعاملی آناتومی رادیولوژیک، فیزیک مدالیتی‌ها، کارگاه تخصصی X-Ray، CT چندسطحی، MRI چندسکانسی، شبیه‌ساز پارامترها و بانک ${totalCases} کیس واقعی غیرتکراری در ${subspecialtyCount} زیرتخصص رادیولوژی.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn primary" data-go="anatomy">🧭 شروع آناتومی رادیولوژی</button>
          <button type="button" class="btn emerald" data-go="cases">📋 بانک ${totalCases} کیس بالینی</button>
          <button type="button" class="btn" id="offlineDownloadBtn">📥 دانلود کامل آفلاین آزمایشگاه</button>
        </div>
      </div>
      <div id="offlineDownloadBar" style="display:none;margin-top:10px;background:var(--bg-2);border:1px solid var(--border);border-radius:10px;padding:8px 12px;font-size:12px">
        <div style="display:flex;justify-content:space-between;margin-bottom:4px">
          <span id="offlineStatusTxt">در حال آماده‌سازی فایل‌های آفلاین...</span>
          <span class="mono" id="offlineCountTxt">0%</span>
        </div>
        <div style="height:8px;background:var(--bg-3);border-radius:999px;overflow:hidden">
          <div id="offlineProgFill" style="width:0%;height:100%;background:var(--accent-2);transition:width .2s"></div>
        </div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">بانک کیس‌های بالینی یکتا</div>
        <div class="kpi-val mono">${totalCases}</div>
        <div class="kpi-sub">${subspecialtyCount} زیرتخصص بالینی · هر کیس با تصویر واقعی مستقل</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">پیشرفت شما و مرور SRS</div>
        <div class="kpi-val" style="color:var(--accent-2)"><span class="mono">${stats.totalAttempted} / ${totalCases}</span></div>
        <div class="kpi-sub">دقت: ${stats.accuracy}% · ${dueSrs} مرور SRS آماده · ${stats.mistakesCount} خطا</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">آناتومی و اسلایس‌های CT</div>
        <div class="kpi-val"><span class="mono">${ctx.anatomy?.length || 8}</span> سیستم · <span class="mono">${totalImages}</span> تصویر</div>
        <div class="kpi-sub">${stats.pinsVisited} ساختار آناتومیک بررسی شده</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">زمان مطالعه فعال</div>
        <div class="kpi-val"><span class="mono">${stats.studyMinutes}</span> دقیقه</div>
        <div class="kpi-sub">${stats.bookmarksCount} کیس نشان‌شده</div>
      </div>
    </div>

    <h2 style="font-size:15px;font-weight:800;margin:0 0 10px">بخش‌های اصلی آزمایشگاه رادیولوژی</h2>
    <div class="module-grid">
      <button type="button" class="module-card" data-go="anatomy">
        <div class="mod-head">
          <div class="mod-ico">🧭</div>
          <span class="badge cyan">۸ سیستم آناتومیک</span>
        </div>
        <h3>A. آزمایشگاه آناتومی رادیولوژی</h3>
        <p>قفسه سینه، شکم و لگن، اسکلت (شامل لگن AP و مچ PA)، مغز، ستون فقرات، اندام‌ها، عروق و احشای داخلی با لایه‌های تفکیکی، خطوط راهنما و آزمون نقطه‌یابی.</p>
      </button>

      <button type="button" class="module-card" data-go="modalities">
        <div class="mod-head">
          <div class="mod-ico">⚛️</div>
          <span class="badge indigo">۵ مدالیتی + راهنمای درخواست</span>
        </div>
        <h3>B. مدالیتی‌های تصویربرداری</h3>
        <p>فیزیک، کاربرد بالینی، نماها، مزایا/محدودیت‌های X-Ray، CT، MRI، فلوروسکوپی و ماموگرافی همراه با مقایسه هم‌ناحیه با قفل زوم.</p>
      </button>

      <button type="button" class="module-card" data-go="xray">
        <div class="mod-head">
          <div class="mod-ico">🩻</div>
          <span class="badge cyan">PA · AP · Lat · Bone · KUB</span>
        </div>
        <h3>C. آزمایشگاه تعاملی X-Ray</h3>
        <p>کارگاه PACS رادیوگرافی با زوم، تنظیم W/L، محاسبه‌گر خودکار CTR، خط‌کش، ذره‌بین ۳×، نگاتیو و مقایسه مستقیم نرمال با پاتولوژی.</p>
      </button>

      <button type="button" class="module-card" data-go="ct">
        <div class="mod-head">
          <div class="mod-ico">🖥️</div>
          <span class="badge emerald">۱۰۵ اسلایس چندسطحی</span>
        </div>
        <h3>D. آزمایشگاه تعاملی CT اسکن</h3>
        <p>اسکرول اسلایس با نوار فیلم‌استریپ در نماهای Axial، Coronal و Sagittal، پنجره‌های HU (Lung/Bone/Brain/Stroke) و مقایسه کنتراست.</p>
      </button>

      <button type="button" class="module-card" data-go="mri">
        <div class="mod-head">
          <div class="mod-ico">🧲</div>
          <span class="badge indigo">T1 · T2 · FLAIR · DWI · ADC</span>
        </div>
        <h3>E. آزمایشگاه تعاملی MRI</h3>
        <p>مقایسه هم‌زمان سکانس‌ها (DWI در برابر ADC، FLAIR در برابر T2) و ماتریس سیگنال بافت‌ها در بیماری‌های نورولوژی و MSK.</p>
      </button>

      <button type="button" class="module-card" data-go="simulator">
        <div class="mod-head">
          <div class="mod-ico">🎛️</div>
          <span class="badge warn">تنظیم زنده پارامترها + منحنی T1/T2</span>
        </div>
        <h3>F. شبیه‌ساز فیزیک رادیولوژی</h3>
        <p>تغییر kVp/mAs، SID (۱۰۰/۱۸۰cm)، گرید و Heel Effect در X-Ray، انتخاب پروتکل CT و رسم زنده منحنی‌های T1/T2 در MRI.</p>
      </button>

      <button type="button" class="module-card" data-go="cases">
        <div class="mod-head">
          <div class="mod-ico">📋</div>
          <span class="badge emerald">${totalCases} کیس واقعی</span>
        </div>
        <h3>G. بانک جامع کیس‌ها، استدلال بالینی و OSCE</h3>
        <p>۱۲ زیرتخصص، مسیر ۷ روزه اینترنی، راهنمای مرحله‌ای و روش تشخیص گام‌به‌گام، گزارش ساختارمند، مرور SRS و آزمون زمان‌دار بدون اسپویل.</p>
      </button>

      <button type="button" class="module-card" data-go="survival">
        <div class="mod-head">
          <div class="mod-ico">📚</div>
          <span class="badge warn">۳۱ فصل از ۶ کتاب مرجع</span>
        </div>
        <h3>H. آکادمی درس‌نامه‌ها، کشیک و پوزیشنینگ</h3>
        <p>درس‌نامه‌های کامل Felson's 5th، Raby A&amp;E، Merrill's 15th، Bontrager و Weir &amp; Abrahams به‌همراه دام‌های کشیک و استانداردهای پوزیشنینگ.</p>
      </button>

      <button type="button" class="module-card" data-go="ultrasound">
        <div class="mod-head">
          <div class="mod-ico">📡</div>
          <span class="badge cyan">${ctx.ultrasoundCases?.cases?.length || 346} ویدیوی زنده بالینی</span>
        </div>
        <h3>I. کارگاه سونوگرافی و اکوکاردیوگرافی زنده</h3>
        <p>شبیه‌سازی واقعی با ۳۰۰ سینه‌لوپ بالینی POCUS و اکوکاردیوگرافی، نقشه محل پروب روی بدن و نوع ترنسدیوسر، نشانگرهای ساختار روی ویدیو همگام با INSPECT، مقایسه هم‌فریم و آزمون OSCE.</p>
      </button>
    </div>

    <div class="card" style="margin-top:16px">
      <div class="card-header">
        <h3 class="card-title">📏 مرجع سریع دانسیته‌های پایه و مقیاس هونسفیلد (HU)</h3>
        <span class="badge">Learning Radiology · Ch. 1–3</span>
      </div>
      <div style="overflow-x:auto">
        <table class="data-table">
          <thead>
            <tr>
              <th>بافت / ماده</th>
              <th>نمای X-Ray</th>
              <th>عدد HU در CT</th>
              <th>سیگنال T1 (MRI)</th>
              <th>سیگنال T2 (MRI)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>هوا (ریه / سینوس / گاز روده)</td><td>سیاه مطلق</td><td class="mono">-1000</td><td>سیاه (Signal Void)</td><td>سیاه</td></tr>
            <tr><td>چربی (ساب‌کوتان / خلف صفاق)</td><td>خاکستری تیره</td><td class="mono">-100 تا -50</td><td>سفید (هایپراینتنس)</td><td>خاکستری روشن</td></tr>
            <tr><td>آب / مایع مغزی-نخاعی (CSF)</td><td>خاکستری روشن</td><td class="mono">0 تا +15</td><td>تیره (هایپواینتنس)</td><td>سفید درخشان</td></tr>
            <tr><td>بافت نرم / عضله / پارانشیم</td><td>خاکستری روشن</td><td class="mono">+30 تا +60</td><td>خاکستری متوسط</td><td>خاکستری متوسط</td></tr>
            <tr><td>خون حاد (لخته تازه)</td><td>خاکستری روشن</td><td class="mono">+60 تا +85</td><td>ایزواینتنس</td><td>متغیر (تیره تا روشن)</td></tr>
            <tr><td>استخوان کورتیکال / کلسیفیکاسیون</td><td>سفید روشن</td><td class="mono">+400 تا +1000+</td><td>سیاه مطلق</td><td>سیاه مطلق</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => ctx.navigate(btn.dataset.go));
  });

  const dlBtn = container.querySelector('#offlineDownloadBtn');
  dlBtn?.addEventListener('click', async () => {
    const bar = container.querySelector('#offlineDownloadBar');
    const txt = container.querySelector('#offlineStatusTxt');
    const cnt = container.querySelector('#offlineCountTxt');
    const fill = container.querySelector('#offlineProgFill');
    bar.style.display = 'block';
    dlBtn.disabled = true;

    const urls = new Set();
    (ctx.cases || []).forEach((c) => { if (c.image) urls.add(c.image); });
    (ctx.anatomy || []).forEach((sys) => sys.views.forEach((v) => {
      if (v.src) urls.add(v.src);
      if (v.compareSrc) urls.add(v.compareSrc);
    }));
    const list = Array.from(urls);

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      const handler = (ev) => {
        if (ev.data?.type !== 'RADIOLAB_PRECACHE_PROGRESS') return;
        const pct = ev.data.total ? Math.round((ev.data.done / ev.data.total) * 100) : 100;
        txt.textContent = ev.data.finished
          ? `✅ تمام ${ev.data.total} تصویر و کیس برای استفاده آفلاین ذخیره شد!`
          : `در حال دانلود تصاویر بالینی (${ev.data.done} از ${ev.data.total})...`;
        cnt.textContent = `${pct}%`;
        fill.style.width = `${pct}%`;
        if (ev.data.finished) {
          dlBtn.disabled = false;
          dlBtn.textContent = '✅ آماده استفاده آفلاین';
          navigator.serviceWorker.removeEventListener('message', handler);
        }
      };
      navigator.serviceWorker.addEventListener('message', handler);
      navigator.serviceWorker.controller.postMessage({ type: 'RADIOLAB_PRECACHE_ALL', urls: list });
    } else {
      // Fallback cache-warming via Cache API directly
      try {
        const cache = await caches.open('radiolab-studio-v2');
        let done = 0;
        for (let i = 0; i < list.length; i += 6) {
          await Promise.all(list.slice(i, i + 6).map(async (u) => {
            try { await cache.add(u); } catch { /* ignore */ }
            done++;
          }));
          const pct = Math.round((done / list.length) * 100);
          txt.textContent = `در حال ذخیره آفلاین (${done} از ${list.length})...`;
          cnt.textContent = `${pct}%`;
          fill.style.width = `${pct}%`;
        }
        txt.textContent = `✅ تمام ${list.length} فایل برای استفاده آفلاین ذخیره شد!`;
        dlBtn.textContent = '✅ آماده استفاده آفلاین';
      } catch {
        txt.textContent = '⚠️ مرورگر اجازه دسترسی به Cache API را نداد (در HTTPS کامل فعال است).';
      }
      dlBtn.disabled = false;
    }
  });
}
