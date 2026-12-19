/*!
 * 월급계산소 — 2026 시급 · 주휴수당 · 연차수당 계산기
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인)
 *  - 2026년 최저임금: 시급 10,320원 / 월 환산액 2,156,880원(주 40시간, 월 209시간 기준)
 *    [고용노동부고시 제2025-47호, 2025.8.5. 고시, 2026.1.1.~12.31. 적용]
 *  - 주휴수당: 4주 평균 주 소정근로시간 15시간 이상이면 지급 [근로기준법 §55]
 *    · 주휴수당 = 1일 소정근로시간(최대 8시간) × 시급 = (주 소정근로시간 ÷ 40) × 8 × 시급 (주 40시간 초과는 8시간 상한)
 *  - 월 환산: 주 40시간 근무 시 (40 + 8) × 365/12/7 ≒ 209시간 (고용노동부 월 환산 기준시간 수)
 *  - 연차수당: 미사용 연차일수 × 1일 통상임금 (간이: 시급 × 1일 소정근로시간)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AllowanceCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RATES = {
    year: 2026,
    minHourly: 10320,
    minMonthly: 2156880,
    monthlyStandardHours: 209,
    holidayThreshold: 15,     // 주 소정근로시간 15시간 이상
    fullWeekHours: 40,
    holidayMaxHours: 8,       // 주휴일 1일 소정근로시간 상한
    weeksPerMonth: 365 / 12 / 7
  };

  function clampNum(n, min, max) {
    n = Number(n);
    if (!isFinite(n)) n = 0;
    return Math.min(max, Math.max(min, n));
  }

  function calcAllowance(opts) {
    opts = opts || {};
    var hourly = Math.floor(clampNum(opts.hourlyWage, 0, 10000000));
    var dailyHours = clampNum(opts.dailyHours == null ? 8 : opts.dailyHours, 1, 12);
    var weeklyHours = clampNum(opts.weeklyHours == null ? 40 : opts.weeklyHours, 0, 168);
    var unusedLeaveDays = clampNum(opts.unusedLeaveDays, 0, 60);

    var meetsMinWage = hourly >= RATES.minHourly;
    var shortfallPerHour = Math.max(0, RATES.minHourly - hourly);
    var shortfallMonthly = Math.max(0, RATES.minMonthly - hourly * RATES.monthlyStandardHours);

    var holidayEligible = weeklyHours >= RATES.holidayThreshold;
    var holidayHours = holidayEligible ? Math.min(RATES.holidayMaxHours, weeklyHours * RATES.holidayMaxHours / RATES.fullWeekHours) : 0;
    var holidayPay = Math.floor(hourly * holidayHours);
    var weeklyBasePay = Math.floor(hourly * weeklyHours);
    var weeklyPay = weeklyBasePay + holidayPay;

    var isStandard = Math.abs(weeklyHours - RATES.fullWeekHours) < 1e-9;
    var monthlyHoursExact = (weeklyHours + holidayHours) * RATES.weeksPerMonth;
    var monthlyHours = isStandard ? RATES.monthlyStandardHours : Math.round(monthlyHoursExact * 10) / 10;
    var monthlyPay = isStandard ? Math.floor(hourly * RATES.monthlyStandardHours) : Math.floor(hourly * monthlyHoursExact);

    var dailyPay = Math.floor(hourly * dailyHours);
    var dailyOrdinaryWage = dailyPay; // 1일 통상임금(간이: 시급 × 1일 소정근로시간)
    var leavePay = dailyOrdinaryWage * unusedLeaveDays;

    return {
      hourlyWage: hourly,
      dailyHours: dailyHours,
      weeklyHours: weeklyHours,
      unusedLeaveDays: unusedLeaveDays,
      meetsMinWage: meetsMinWage,
      shortfallPerHour: shortfallPerHour,
      shortfallMonthly: shortfallMonthly,
      holidayEligible: holidayEligible,
      holidayHours: holidayHours,
      holidayPay: holidayPay,
      weeklyBasePay: weeklyBasePay,
      weeklyPay: weeklyPay,
      isStandard: isStandard,
      monthlyHours: monthlyHours,
      monthlyPay: monthlyPay,
      dailyPay: dailyPay,
      dailyOrdinaryWage: dailyOrdinaryWage,
      leavePay: leavePay
    };
  }

  function fmtKorean(n) {
    n = Math.round(Number(n) || 0);
    var eok = Math.floor(n / 100000000);
    var man = Math.floor((n % 100000000) / 10000);
    if (eok > 0) return eok.toLocaleString('ko-KR') + '억' + (man > 0 ? ' ' + man.toLocaleString('ko-KR') + '만' : '') + '원';
    if (n >= 10000) {
      var m = Math.floor(n / 10000), r = n % 10000;
      return m.toLocaleString('ko-KR') + '만' + (r > 0 ? ' ' + r.toLocaleString('ko-KR') : '') + '원';
    }
    return n.toLocaleString('ko-KR') + '원';
  }

  /* ── 브라우저 UI ─────────────────────────────────────────────────────────── */
  if (typeof document === 'undefined') return finish();

  var DEFAULT_STATE = { wage: 10320, dailyHours: 8, weeklyHours: 40, leaveDays: 5 };
  var state = Object.assign({}, DEFAULT_STATE);
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  function won(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }

  function finish() {
    return {
      RATES: RATES,
      calcAllowance: calcAllowance,
      fmtKorean: fmtKorean
    };
  }

  function bkRow(dot, name, note, amount, signed) {
    var amt = (signed === 'minus' ? '−' : '') + won(amount) + '<small>원</small>';
    return '<li class="bk-row"><span class="bk-dot ' + dot + '"></span>'
      + '<div class="bk-main"><span class="bk-name">' + name + '</span>'
      + (note ? '<span class="bk-note">' + note + '</span>' : '') + '</div>'
      + '<span class="bk-amt">' + amt + '</span></li>';
  }
  function toast(msg) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg; t.classList.add('is-show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('is-show'); }, 1900);
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.top = '-9999px'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.focus(); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error('copy failed'));
      } catch (e) { reject(e); }
    });
  }
  function fitNumber(el) { if (el) el.classList.toggle('is-compact', el.textContent.trim().length >= 12); }

  var lastResult = null;

  function bindWage(el) {
    if (!el) return;
    el.addEventListener('input', function () {
      var digits = el.value.replace(/[^0-9]/g, '').slice(0, 8);
      var num = digits ? Number(digits) : 0;
      el.value = digits ? won(num) : '';
      state.wage = num;
      render();
    });
    el.addEventListener('blur', function () { if (!el.value) el.value = '0'; });
  }

  function render() {
    var r = calcAllowance({ hourlyWage: state.wage, dailyHours: state.dailyHours, weeklyHours: state.weeklyHours, unusedLeaveDays: state.leaveDays });
    lastResult = r;

    var mEl = $('#alMonthly');
    if (mEl) { mEl.textContent = won(r.monthlyPay); fitNumber(mEl); }
    var pill = $('#alMinPill');
    if (pill) {
      pill.textContent = r.meetsMinWage ? '2026 최저임금 이상' : '2026 최저임금 미달';
      pill.classList.toggle('result-pill--warn', !r.meetsMinWage);
    }
    var set = function (id, text) { var el = $(id); if (el) el.textContent = text; };
    set('#alWeeklyPay', won(r.weeklyPay) + '원');
    set('#alHolidayPay', won(r.holidayPay) + '원');
    set('#alLeavePay', won(r.leavePay) + '원');
    set('#alMonthlyHours', r.monthlyHours + '시간');
    set('#alMonthlyFormula', won(r.hourlyWage) + '원 × ' + r.monthlyHours + '시간');

    var wHint = $('#alWageHint');
    if (wHint) {
      wHint.textContent = r.meetsMinWage
        ? '2026년 최저임금 10,320원 이상이에요' + (r.hourlyWage > RATES.minHourly ? ' (' + won(r.hourlyWage - RATES.minHourly) + '원 높음)' : ' (최저임금과 같음)')
        : '2026년 최저임금 10,320원보다 ' + won(r.shortfallPerHour) + '원 낮아요 · 월 209시간 기준 ' + won(r.shortfallMonthly) + '원 부족';
    }
    var wHint2 = $('#alWeekHint');
    if (wHint2) {
      wHint2.textContent = r.holidayEligible
        ? '주 15시간 이상 → 주휴수당 지급 대상 (주휴 ' + (Math.round(r.holidayHours * 100) / 100) + '시간분)'
        : '주 15시간 미만 → 주휴수당 없음';
    }
    $$('#alWageChips [data-wage]').forEach(function (b) {
      var on = Number(b.getAttribute('data-wage')) === r.hourlyWage;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#alLeaveChips [data-days]').forEach(function (b) {
      var on = Number(b.getAttribute('data-days')) === r.unusedLeaveDays;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var weekEl = $('#alWeekHours'); if (weekEl && document.activeElement !== weekEl) weekEl.value = String(state.weeklyHours);
    var leaveEl = $('#alLeaveDays'); if (leaveEl && document.activeElement !== leaveEl) leaveEl.value = String(state.leaveDays);
    var wageEl = $('#alWage'); if (wageEl && document.activeElement !== wageEl) wageEl.value = won(state.wage);

    var list = $('#alBreakdownList');
    if (list) {
      list.innerHTML =
        bkRow('dot-nps', '시급', r.meetsMinWage ? '2026 최저임금 이상' : '2026 최저임금 10,320원 미달', r.hourlyWage) +
        bkRow('dot-nps', '일급', '시급 × 1일 ' + r.dailyHours + '시간', r.dailyPay) +
        bkRow('dot-health', '주 소정근로 급여', '시급 × 주 ' + r.weeklyHours + '시간', r.weeklyBasePay) +
        bkRow('dot-health', '주휴수당', r.holidayEligible ? '주휴 ' + (Math.round(r.holidayHours * 100) / 100) + '시간 × 시급 (주 15시간 이상)' : '주 15시간 미만 → 0원', r.holidayPay) +
        bkRow('dot-emp', '주급 합계', '주 소정근로 급여 + 주휴수당', r.weeklyPay) +
        bkRow('dot-nps', '월 환산 시간', r.isStandard ? '주 40시간 기준 월 209시간 (주휴 8시간 포함)' : '주 ' + r.weeklyHours + '시간 + 주휴 ' + (Math.round(r.holidayHours * 100) / 100) + '시간 → 월 환산', r.monthlyHours) +
        bkRow('dot-net', '월 환산급여', '시급 × 월 환산 ' + r.monthlyHours + '시간', r.monthlyPay) +
        bkRow('dot-health', '1일 통상임금 (연차)', '시급 × 1일 ' + r.dailyHours + '시간', r.dailyOrdinaryWage) +
        bkRow('dot-tax', '미사용 연차수당', '1일 통상임금 × 미사용 ' + r.unusedLeaveDays + '일', r.leavePay);
    }
  }

  function summary() {
    var r = lastResult; if (!r) return '';
    return '[2026 시급·주휴·연차수당] 시급 ' + won(r.hourlyWage) + '원 · 주 ' + r.weeklyHours + '시간\n'
      + '주휴수당 ' + won(r.holidayPay) + '원 · 주급 ' + won(r.weeklyPay) + '원 · 월 환산급여 ' + won(r.monthlyPay) + '원 (' + r.monthlyHours + '시간)\n'
      + '미사용 연차수당(' + r.unusedLeaveDays + '일) ' + won(r.leavePay) + '원';
  }

  function init() {
    var wageEl = $('#alWage');
    if (wageEl) { wageEl.value = won(state.wage); bindWage(wageEl); }
    var chips = $('#alWageChips');
    if (chips) chips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-wage]'); if (!b) return;
      state.wage = Number(b.getAttribute('data-wage'));
      if (wageEl) wageEl.value = won(state.wage);
      render();
    });

    var dayEl = $('#alDayHours');
    if (dayEl) {
      dayEl.value = String(state.dailyHours);
      dayEl.addEventListener('change', function () { state.dailyHours = Number(dayEl.value) || 8; render(); });
    }
    var weekEl = $('#alWeekHours');
    if (weekEl) {
      weekEl.value = String(state.weeklyHours);
      weekEl.addEventListener('input', function () {
        var d = weekEl.value.replace(/[^0-9.]/g, '').slice(0, 4);
        var num = Number(d);
        if (!d || !isFinite(num)) num = 0;
        state.weeklyHours = num;
        render();
      });
    }
    var leaveEl = $('#alLeaveDays');
    if (leaveEl) {
      leaveEl.value = String(state.leaveDays);
      leaveEl.addEventListener('input', function () {
        var d = leaveEl.value.replace(/[^0-9]/g, '').slice(0, 2);
        state.leaveDays = d ? Number(d) : 0;
        render();
      });
    }
    var leaveChips = $('#alLeaveChips');
    if (leaveChips) leaveChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-days]'); if (!b) return;
      state.leaveDays = Number(b.getAttribute('data-days'));
      if (leaveEl) leaveEl.value = String(state.leaveDays);
      render();
    });

    var copyBtn = $('#alCopyBtn');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      copyText(summary() + '\n' + location.href).then(function () { toast('결과를 복사했어요'); })
        .catch(function () { toast('복사가 안 됐어요. 결과를 길게 눌러 복사해 주세요'); });
    });

    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return finish();
});
