/* ============================================================================
 * views/patient.js — بیمار مجازی (Virtual Patient).
 *
 * بیمار مجازی پویای بالینی: شرح حال، علائم حیاتی، نوار ECG، اقدامات و
 * داروها با تأثیر واقعی بر وضعیت بیمار. هدف: تمرین تصمیم‌گیری بالینی.
 * ==========================================================================*/

import { h, clear, panel, faNum } from '../ui/kit.js';
import { VirtualPatient, VIRTUAL_PATIENTS } from '../core/patient.js';
import { PATTERNS } from '../data/patterns.js';
import { renderECG } from '../core/engine.js';
import { drawStrip } from '../ui/strip.js';
import { toast } from '../ui/kit.js';
import { Events } from '../core/events.js';
import { Gamify } from '../core/gamify.js';

export function mount(root) {
  let patient = null;
  let selectedId = null;

  const head = h('div.row', { style: 'margin-bottom:14px' });
  const body = h('div');
  root.append(head, body);

  function listPatients() {
    return h('div.grid.g2', {},
      VIRTUAL_PATIENTS.map((cfg) => {
        const pat = new VirtualPatient(cfg);
        return h('button.path-item', {
          style: 'text-align:right;cursor:pointer',
          onclick: () => selectPatient(cfg.id),
        },
          h('span.path-t', {}, pat.name + ' — ' + pat.chief),
          h('span.path-d', {}, `تشخیص: ${pat.dx}  ·  الگوی ECG: ${pat.ecgPattern}`)
        );
      }));
  }

  function selectPatient(id) {
    const cfg = VIRTUAL_PATIENTS.find((p) => p.id === id);
    if (!cfg) return;
    selectedId = id;
    patient = new VirtualPatient(cfg);
    render();
  }

  function render() {
    clear(head);
    clear(body);
    if (!patient) {
      head.append(
        h('div', {},
          h('div', { style: 'font-size:20px;font-weight:700' }, 'بیمار مجازی'),
          h('div.small.muted', {}, 'انتخاب بیمار، بررسی شرح حال و علائم، تجویز دارو و انجام اقدامات — با تأثیر واقعی بر وضعیت.')));
      body.append(panel('فهرست بیماران', 'برای شروع یک بیمار را انتخاب کنید', listPatients()));
      return;
    }

    const st = patient.getState();
    const cfg = VIRTUAL_PATIENTS.find((p) => p.id === selectedId);
    const pPattern = PATTERNS.find((p) => p.id === cfg.ecgPattern) || PATTERNS[0];
    const lead = 'II';

    head.append(
      h('div', {},
        h('div', { style: 'font-size:20px;font-weight:700' }, st.name),
        h('div.small.muted', {}, `${st.age} ساله · ${st.sex} · تشخیص: ${st.dx}  ·  وضعیت: ${st.status === 'stable' ? 'ثابت' : st.status === 'deteriorating' ? 'وخیم‌شود' : 'رو به بهبود'}`)),
      h('div.spacer'),
      h('span.chip.ok', {}, `${st.elapsed} ثانیه از راه‌اندازی`),
      h('button.btn.sm.ghost', { onclick: () => { patient = null; render(); } }, 'بیمار دیگر'));

    const res = renderECG({ rhythm: pPattern.rhythm, rate: pPattern.rate, morph: pPattern.morph, duration: 4200, sampleRate: 250 });
    const cv = h('canvas', { style: 'width:100%;height:110px;display:block;border-radius:8px' });
    requestAnimationFrame(() => drawStrip(cv, res, { lead, t0: 300, t1: 3900, height: 110 }));

    const vitalsBox = h('div.col', { style: 'gap:6px' },
      h('div.thr-row', {}, h('span.thr-a', {}, 'فشار خون (BP)'), h('span.thr-b', {}, st.vitals.bp + ' mmHg')),
      h('div.thr-row', {}, h('span.thr-a', {}, 'ضربان (HR)'), h('span.thr-b', {}, st.vitals.hr + ' bpm')),
      h('div.thr-row', {}, h('span.thr-a', {}, 'اکسيژن (SpO2)'), h('span.thr-b', {}, st.vitals.spo2)),
      h('div.thr-row', {}, h('span.thr-a', {}, 'دمای بدن'), h('span.thr-b', {}, st.vitals.temp + ' °C')),
      h('div.thr-row', {}, h('span.thr-a', {}, 'تنفس (RR)'), h('span.thr-b', {}, st.vitals.rr + ' / min')));

    const medsBox = h('div.col', { style: 'gap:4px' },
      st.meds.length
        ? st.meds.map((m) => h('div.thr-row', {}, h('span.thr-a', {}, m.name), h('span.thr-b', {}, m.dose || '')) )
        : h('div.small.muted', {}, 'هیچ دارویی تجویز نشده.'));

    const actions = [
      { id: 'oxygen', fa: 'اکسيژن‌رسانی', desc: 'افزایش SpO2' },
      { id: 'nitroglycerin', fa: 'نیتروگلیسیرین', desc: 'کاهش BP' },
      { id: 'aspirin', fa: 'آسپیرین', desc: 'کاهش لخته' },
      { id: 'iv_access', fa: 'ورید access', desc: 'ایجاد خط وریدی' },
      { id: 'ecg', fa: 'نوار ECG', desc: 'نویز recording' },
      { id: 'defibrillation', fa: 'ديفیبریلاسیون', desc: 'ریتم converter' },
      { id: 'cpr', fa: 'CPR', desc: 'احیای قلبی' },
      { id: 'deteriorate', fa: 'وخیم‌سازی', desc: 'وضعیت رو به وخامت' },
      { id: 'complication_shock', fa: 'شوک قلبی', desc: 'عوارض: شوک قلبی' },
      { id: 'complication_pulm', fa: 'ادم ریوی', desc: 'عوارض: ادم ریوی' },
    ];
    const actionsBox = h('div.col', { style: 'gap:6px' },
      actions.map((a) => h('button.btn.sm.ghost', {
        style: 'justify-content:flex-start;text-align:right;width:100%',
        onclick: () => {
          if (a.id === 'deteriorate') { patient.deteriorate(' کلی'); toast('وضعیت بیمار وخیم شد', 'warn'); }
          else if (a.id === 'complication_shock') { patient.complication('cardiogenic_shock'); toast('عوارض: شوک قلبی', 'warn'); }
          else if (a.id === 'complication_pulm') { patient.complication('pulmonary_edema'); toast('عوارض: ادم ریوی', 'warn'); }
          else { patient.performAction(a.id); }
          Events.log('patient_action', { action: a.id }); Gamify.addPoints(2, 'patient'); render();
        },
      }, h('span', {}, a.fa + ' — ' + a.desc) )));

    const drugs = [
      { fa: 'Metoprolol 25mg', dose: '25mg BID', hr: -15, trend: 2 },
      { fa: 'Furosemide 40mg', dose: '40mg', bp: -10, trend: 3 },
      { fa: 'Heparin (UFH)', dose: '60 IU/kg bolus', trend: 1 },
      { fa: 'Atorvastatin 40mg', dose: '40mg nightly', trend: 1 },
    ];
    const drugsBox = h('div.col', { style: 'gap:6px' },
      drugs.map((d) => h('button.btn.sm.ghost', {
        style: 'justify-content:flex-start;text-align:right;width:100%',
        onclick: () => { patient.giveDrug(d.fa, d.dose, { hr: d.hr, bp: d.bp, trend: d.trend }); Events.log('patient_drug', { drug: d.fa }); Gamify.addPoints(3, 'patient'); render(); },
      }, h('span', {}, d.fa + ' — ' + d.dose) )));

    const tlBox = h('div.col', { style: 'gap:4px' },
      st.timeline.length
        ? st.timeline.map((ev) => h('div.thr-row', {},
            h('span.thr-a', {}, ev.type === 'drug' ? 'داروی جدید' : ev.type === 'ecg' ? 'نوار ECG' : ev.type === 'defib' ? 'ديفیبریلاسیون' : ev.type === 'iv' ? 'خط وریدی' : 'اقدام'),
            h('span.thr-b', {}, ev.name || ev.action || ev.rhythm || '')
          ))
        : h('div.small.muted', {}, 'هنوز اقدامی انجام نشده.'));

    const evalData = patient.evaluate();
    const assessPanel = panel('تقییم بالینی و برنامه', 'Clinical reasoning',
      h('div.col', { style: 'gap:8px' },
        h('div.thr-row', {}, h('span.thr-a', {}, 'وضعیت'), h('span.thr-b', {}, evalData.status === 'stable' ? 'ثابت' : evalData.status === 'deteriorating' ? 'وخیم‌شود' : 'رو به بهبود')),
        h('div.thr-row', {}, h('span.thr-a', {}, 'تشخیص'), h('span.thr-b', {}, st.dx)),
        h('div.thr-row', {}, h('span.thr-a', {}, 'تقییم'), h('span.thr-b', {}, evalData.assessment)),
        h('div.thr-row', {}, h('span.thr-a', {}, 'برنامه'), h('span.thr-b', {}, evalData.plan))));

    body.append(
      h('div.grid.g-side', {},
        h('div.col', {},
          panel('نوار بیمار', `لید ${lead}  ·  ${pPattern.fa}`, cv,
            h('div.small.muted', { style: 'margin-top:6px' }, pPattern.desc)),
          h('div.grid.g2', {},
            panel('علائم حیاتی', 'نمایش لحظه‌ای', vitalsBox),
            panel('شرح اصلی', st.chief,
              h('div.col', { style: 'gap:4px;margin-top:8px' },
                st.history.map((hst) => h('div.small', { style: 'line-height:1.7' }, '• ' + hst)))))),
        h('aside.col', {},
          panel('داروهای تجویزشده', 'فعال‌سازی', medsBox),
          panel('اقدامات بالینی', 'اقدام و بازخورد', actionsBox),
          panel('تجویز دارو', 'با تأثیر واقعی', drugsBox),
          panel('تاریخ‌چین', 'رویدادها', tlBox),
          assessPanel)));
  }

  render();
  return { destroy() {} };
}
