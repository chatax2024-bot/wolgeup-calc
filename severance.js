/*!
 * 월급계산소 — 2026 퇴직금 · 실업급여 계산기
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인)
 *  - 퇴직금: 1일 평균임금 × 30일 × (총 재직일수 ÷ 365) [근로자퇴직급여보장법 §4·§8]
 *  - 평균임금: 퇴직일 전 3개월(역에 의한 계산, 초일 불산입 → 89~92일) 임금총액 ÷ 그 기간의 총일수
 *    · 상여금·연차수당은 최근 1년 지급액의 3/12을 3개월 임금총액에 포함 [근로기준법 시행령 §2]
 *  - 퇴직소득세: 소득세법 §48·§55 — 근속연수공제 → 환산급여 → 환산급여공제 → 기본세율 ÷12×근속연수 + 지방소득세 10%
 *  - 2026년 구직급여(실업급여): 1일 상한 68,100원(기초일액 상한 113,500원×60%), 하한 66,048원(최저임금 10,320원×80%×8시간)
 *    · 상한: 고용보험법 시행령 §68 (2025.12.23. 개정, 2026.1.1. 이후 이직자)
 *    · 하한·소정급여일수: 고용노동부 「2026년 고용보험 안내」(2026.2 기준)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SeveranceCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RATES = {
    year: 2026,
    minHourly: 10320,              // 2026년 최저임금 (고용노동부고시 제2025-47호)
    benefitRate: 0.6,              // 구직급여 = 평균임금의 60%
    wageBaseCap: 113500,           // 급여기초임금일액 상한 (2026.1.1. 이후 이직자)
    benefitDailyCap: 68100,        // 2026년 구직급여 1일 상한액
    benefitDailyFloor: 66048,      // 2026년 구직급여 1일 하한액 (8시간 기준)
    localTaxRate: 0.1,
    severanceDaysPerYear: 30,
    minServiceDays: 365
  };

  /* 퇴직소득세 환산산출세액에 적용하는 기본세율 (소득세법 제55조) */
  var BRACKETS = [
    { upTo: 14000000, rate: 0.06, deduction: 0 },
    { upTo: 50000000, rate: 0.15, deduction: 1260000 },
    { upTo: 88000000, rate: 0.24, deduction: 5760000 },
    { upTo: 150000000, rate: 0.35, deduction: 15440000 },
    { upTo: 300000000, rate: 0.38, deduction: 19940000 },
    { upTo: 500000000, rate: 0.40, deduction: 25940000 },
    { upTo: 1000000000, rate: 0.42, deduction: 35940000 },
    { upTo: Infinity, rate: 0.45, deduction: 65940000 }
  ];

  /* 소정급여일수 [1년 미만, 1~3년, 3~5년, 5~10년, 10년 이상] */
  var BENEFIT_DAYS = {
    under50: [120, 150, 180, 210, 240],
    senior: [120, 180, 210, 240, 270] // 50세 이상 또는 장애인
  };
  var INSURED_BRACKETS = [
    { underYears: 1, index: 0 },
    { underYears: 3, index: 1 },
    { underYears: 5, index: 2 },
    { underYears: 10, index: 3 },
    { underYears: Infinity, index: 4 }
  ];

  var DAY_MS = 86400000;

  function parseDate(str) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || '').trim());
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var t = Date.UTC(y, mo - 1, d);
    var dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return t;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(t) {
    var d = new Date(t);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  function daysBetween(a, b) { return Math.round((b - a) / DAY_MS); }
  function addMonthsUtc(t, months) {
    var d = new Date(t);
    var y = d.getUTCFullYear(), m = d.getUTCMonth() + months, day = d.getUTCDate();
    var lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return Date.UTC(y, m, Math.min(day, lastDay));
  }

  /* 평균임금 산정기간: 퇴직일 전날부터 달력상 역으로 3개월 (초일 불산입) */
  function avgPeriod(retireStr) {
    var rt = parseDate(retireStr);
    if (rt == null) return null;
    var start = addMonthsUtc(rt, -3);
    var end = rt - DAY_MS;
    return { start: fmtDate(start), end: fmtDate(end), days: daysBetween(start, end) + 1 };
  }

  /* 계속근로기간: 재직일수 = 퇴사일 − 입사일 (퇴직일은 계속근로연수에 포함하지 않음) */
  function servicePeriod(joinStr, retireStr) {
    var jt = parseDate(joinStr), rt = parseDate(retireStr);
    if (jt == null || rt == null) return null;
    var raw = daysBetween(jt, rt);
    var days = Math.max(0, raw);
    return {
      rawDays: raw,
      days: days,
      years: Math.round((days / 365) * 100) / 100,
      eligible: days >= RATES.minServiceDays,
      invalidOrder: raw < 0
    };
  }

  function serviceDeductionFor(years) {
    if (years <= 5) return years * 1000000;
    if (years <= 10) return 5000000 + (years - 5) * 2000000;
    if (years <= 20) return 15000000 + (years - 10) * 2500000;
    return 40000000 + (years - 20) * 3000000;
  }

  function hwanDeductionFor(hwan) {
    if (hwan <= 8000000) return hwan;
    if (hwan <= 70000000) return 8000000 + Math.floor((hwan - 8000000) * 0.6);
    if (hwan <= 100000000) return 45200000 + Math.floor((hwan - 70000000) * 0.55);
    if (hwan <= 300000000) return 61700000 + Math.floor((hwan - 100000000) * 0.45);
    return 151700000 + Math.floor((hwan - 300000000) * 0.35);
  }

  function bracketFor(amount) {
    for (var i = 0; i < BRACKETS.length; i++) if (amount <= BRACKETS[i].upTo) return BRACKETS[i];
    return BRACKETS[BRACKETS.length - 1];
  }

  /* 퇴직소득세 간이 계산 (2020년 이후 퇴직자 개정 규정) */
  function calcSeveranceTax(opts) {
    opts = opts || {};
    var pay = Math.max(0, Math.floor(Number(opts.severance) || 0));
    var rawYears = Number(opts.serviceYears);
    var years = (isFinite(rawYears) && rawYears > 0) ? Math.max(1, Math.ceil(rawYears - 1e-9)) : 1;
    var serviceDeduction = Math.min(pay, serviceDeductionFor(years));
    var afterService = Math.max(0, pay - serviceDeduction);
    var hwan = years > 0 ? Math.floor(afterService / years * 12) : 0;
    var hwanDeduction = Math.min(hwan, hwanDeductionFor(hwan));
    var taxBase = Math.max(0, hwan - hwanDeduction);
    var bracket = bracketFor(taxBase);
    var hwanComputed = taxBase > 0 ? Math.max(0, Math.floor(taxBase * bracket.rate - bracket.deduction)) : 0;
    var computedTax = years > 0 ? Math.floor(hwanComputed / 12 * years) : 0;
    var localTax = Math.floor(computedTax * RATES.localTaxRate);
    var totalTax = computedTax + localTax;
    return {
      years: years,
      serviceDeduction: serviceDeduction,
      afterService: afterService,
      hwan: hwan,
      hwanDeduction: hwanDeduction,
      taxBase: taxBase,
      bracket: bracket,
      hwanComputed: hwanComputed,
      computedTax: computedTax,
      localTax: localTax,
      totalTax: totalTax,
      net: pay - totalTax
    };
  }

  function calcSeverance(opts) {
    opts = opts || {};
    var svc = servicePeriod(opts.joinDate, opts.retireDate);
    var period = avgPeriod(opts.retireDate);
    if (!svc || !period) return null;
    var pay3 = Math.max(0, Math.floor(Number(opts.last3MonthsPay) || 0));
    var bonus = Math.max(0, Math.floor(Number(opts.annualBonus) || 0));
    var leavePay = Math.max(0, Math.floor(Number(opts.annualLeavePay) || 0));
    var bonus3 = Math.floor(bonus * 3 / 12);
    var leave3 = Math.floor(leavePay * 3 / 12);
    var wageTotal = pay3 + bonus3 + leave3;
    var dailyAvg = period.days > 0 ? Math.floor(wageTotal / period.days) : 0;
    var severance = svc.days > 0 ? Math.floor(dailyAvg * RATES.severanceDaysPerYear * svc.days / 365) : 0;
    var serviceYearsForTax = svc.days > 0 ? Math.max(1, svc.days / 365) : 1;
    var tax = calcSeveranceTax({ severance: severance, serviceYears: serviceYearsForTax });
    return {
      service: svc,
      period: period,
      pay3: pay3,
      bonus: bonus,
      leavePay: leavePay,
      bonus3: bonus3,
      leave3: leave3,
      wageTotal: wageTotal,
      dailyAvg: dailyAvg,
      severance: severance,
      tax: tax,
      net: severance - tax.totalTax
    };
  }

  function insuredIndex(insuredYears) {
    var y = Math.max(0, Number(insuredYears) || 0);
    for (var i = 0; i < INSURED_BRACKETS.length; i++) if (y < INSURED_BRACKETS[i].underYears) return INSURED_BRACKETS[i].index;
    return 4;
  }

  /* 2026년 구직급여(실업급여) 간이 계산 (1일 소정근로시간 8시간 기준) */
  function calcUnemployment(opts) {
    opts = opts || {};
    var dailyAvg = Math.max(0, Number(opts.dailyAvg) || 0);
    var age = Math.max(0, Number(opts.age) || 0);
    var insuredYears = Math.max(0, Number(opts.insuredYears) || 0);
    var disabled = !!opts.disabled;
    var senior = age >= 50 || disabled;
    var idx = insuredIndex(insuredYears);
    var days = (senior ? BENEFIT_DAYS.senior : BENEFIT_DAYS.under50)[idx];
    var raw = Math.floor(Math.min(dailyAvg, RATES.wageBaseCap) * RATES.benefitRate);
    var daily = 0, capped = 'none';
    if (dailyAvg > 0) {
      if (raw >= RATES.benefitDailyCap) { daily = RATES.benefitDailyCap; capped = 'max'; }
      else if (raw < RATES.benefitDailyFloor) { daily = RATES.benefitDailyFloor; capped = 'min'; }
      else daily = raw;
    }
    return {
      daily: daily,
      days: days,
      total: daily * days,
      capped: capped,
      senior: senior,
      bracketIndex: idx,
      raw: raw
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

  var DEFAULT_STATE = {
    joinDate: '2022-01-01', retireDate: '2026-12-31',
    last3MonthsPay: 9000000, annualBonus: 0, annualLeavePay: 0,
    age: 35, insuredYears: 4, disabled: false
  };
  var state = Object.assign({}, DEFAULT_STATE);
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  function won(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }

  function finish() {
    return {
      RATES: RATES,
      BRACKETS: BRACKETS,
      BENEFIT_DAYS: BENEFIT_DAYS,
      parseDate: parseDate,
      fmtDate: fmtDate,
      daysBetween: daysBetween,
      avgPeriod: avgPeriod,
      servicePeriod: servicePeriod,
      serviceDeductionFor: serviceDeductionFor,
      hwanDeductionFor: hwanDeductionFor,
      calcSeveranceTax: calcSeveranceTax,
      calcSeverance: calcSeverance,
      insuredIndex: insuredIndex,
      calcUnemployment: calcUnemployment,
      fmtKorean: fmtKorean
    };
  }

  function parseDigits(str) { var d = String(str || '').replace(/[^0-9]/g, ''); return d ? Number(d) : 0; }
  function bindAmount(el, maxLen, onChange) {
    if (!el) return;
    el.addEventListener('input', function () {
      var digits = el.value.replace(/[^0-9]/g, '').slice(0, maxLen);
      var num = digits ? Number(digits) : 0;
      el.value = digits ? won(num) : '';
      onChange(num);
    });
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

  var lastResult = null, lastUnemp = null;

  function render() {
    var res = calcSeverance({
      joinDate: state.joinDate, retireDate: state.retireDate,
      last3MonthsPay: state.last3MonthsPay, annualBonus: state.annualBonus, annualLeavePay: state.annualLeavePay
    });
    if (!res) return;
    lastResult = res;

    var sHint = $('#svServiceHint');
    if (sHint) {
      if (res.service.invalidOrder) {
        sHint.textContent = '퇴사일이 입사일보다 빠르거나 같아요. 날짜를 다시 확인해 주세요.';
      } else if (res.service.eligible) {
        sHint.textContent = '총 재직일수 ' + won(res.service.days) + '일 (약 ' + res.service.years.toFixed(1) + '년) · 365일 이상 → 법정 퇴직금 지급 대상';
      } else {
        sHint.textContent = '총 재직일수 ' + won(res.service.days) + '일 · 365일 미만은 계속근로 1년 미만으로 법정 퇴직금 지급 대상이 아니에요 (아래는 참고용 추정)';
      }
    }
    var pHint = $('#svAvgPeriodHint');
    if (pHint) {
      pHint.textContent = '평균임금 산정기간 ' + res.period.start + ' ~ ' + res.period.end + ' (' + res.period.days + '일) · 상여·연차수당은 최근 1년 지급액의 3/12 반영';
    }

    var sevEl = $('#svSeverance');
    if (sevEl) { sevEl.textContent = won(res.severance); fitNumber(sevEl); }
    var pill = $('#svEligibilityPill');
    if (pill) {
      pill.textContent = res.service.eligible ? '1년 이상 · 지급 대상' : '1년 미만 · 지급 대상 아님';
      pill.classList.toggle('result-pill--warn', !res.service.eligible);
    }
    var set = function (id, text) { var el = $(id); if (el) el.textContent = text; };
    set('#svDailyAvg', won(res.dailyAvg) + '원');
    set('#svDays', won(res.service.days) + '일');
    set('#svYears', res.service.years.toFixed(1) + '년');
    set('#svSeveranceTax', won(res.tax.totalTax) + '원');
    set('#svSeveranceNet', won(res.net) + '원');

    var list = $('#svBreakdownList');
    if (list) {
      var t = res.tax;
      list.innerHTML =
        bkRow('dot-nps', '최근 3개월 급여', '기본급·수당 등 (상여 제외)', res.pay3) +
        bkRow('dot-nps', '상여금 3개월분', '최근 1년 상여금 ' + won(res.bonus) + '원 × 3/12', res.bonus3) +
        bkRow('dot-nps', '연차수당 3개월분', '최근 1년 연차수당 ' + won(res.leavePay) + '원 × 3/12', res.leave3) +
        bkRow('dot-health', '1일 평균임금', '임금총액 ' + won(res.wageTotal) + '원 ÷ ' + res.period.days + '일', res.dailyAvg) +
        bkRow('dot-net', '예상 퇴직금 (세전)', '1일 평균임금 × 30일 × ' + won(res.service.days) + '일 ÷ 365', res.severance) +
        bkRow('dot-health', '근속연수공제', '근속연수 ' + t.years + '년 기준', t.serviceDeduction, 'minus') +
        bkRow('dot-health', '환산급여', '(퇴직금 − 근속연수공제) × 12 ÷ ' + t.years + '년', t.hwan) +
        bkRow('dot-health', '환산급여공제', '환산급여 ' + won(t.hwan) + '원 구간 공제', t.hwanDeduction, 'minus') +
        bkRow('dot-emp', '퇴직소득 과세표준', '환산급여 − 환산급여공제', t.taxBase) +
        bkRow('dot-tax', '퇴직소득세 (국세)', '환산산출세액 ' + won(t.hwanComputed) + '원 ÷ 12 × ' + t.years + '년', t.computedTax) +
        bkRow('dot-local', '개인지방소득세', '퇴직소득세 × 10%', t.localTax) +
        bkRow('dot-net', '실수령 퇴직금', '퇴직금 − 퇴직소득세(국세+지방세)', res.net);
    }

    var unemp = calcUnemployment({
      dailyAvg: res.dailyAvg, age: state.age, insuredYears: state.insuredYears, disabled: state.disabled
    });
    lastUnemp = unemp;
    var uEl = $('#svUnempTotal');
    if (uEl) { uEl.textContent = won(unemp.total); fitNumber(uEl); }
    set('#svUnempDaily', won(unemp.daily) + '원');
    set('#svUnempDays', unemp.days + '일');
    set('#svUnempMonths', '약 ' + (Math.round(unemp.days / 30 * 10) / 10) + '개월');
    var uPill = $('#svUnempPill');
    if (uPill) uPill.textContent = won(unemp.daily) + '원 × ' + unemp.days + '일';
    var uNote = $('#svUnempNote');
    if (uNote) {
      var capText = unemp.capped === 'max' ? '상한액 68,100원 적용' : (unemp.capped === 'min' ? '하한액 66,048원 적용' : '평균임금의 60% 적용');
      uNote.textContent = '1일 구직급여 = 퇴직 전 평균임금의 60% (기초일액 상한 113,500원 · 1일 상한 68,100원 / 하한 66,048원) → ' + capText
        + '. ' + (unemp.senior ? '50세 이상 또는 장애인' : '50세 미만') + ' · 고용보험 가입기간 기준 소정급여일수 ' + unemp.days + '일. '
        + '비자발적 퇴사이고 이직 전 18개월간 피보험단위기간 180일 이상 등 수급 요건을 충족해야 받을 수 있어요.';
    }
  }

  function summary() {
    if (!lastResult) return '';
    var r = lastResult, u = lastUnemp;
    return '[2026 퇴직금·실업급여]\n'
      + '예상 퇴직금 ' + won(r.severance) + '원 (1일 평균임금 ' + won(r.dailyAvg) + '원 · 재직 ' + won(r.service.days) + '일)\n'
      + '퇴직소득세 ' + won(r.tax.totalTax) + '원 → 실수령 ' + won(r.net) + '원\n'
      + (u ? '예상 실업급여 ' + won(u.total) + '원 (1일 ' + won(u.daily) + '원 × ' + u.days + '일)' : '');
  }

  function init() {
    var joinEl = $('#svJoinDate'), retireEl = $('#svRetireDate');
    if (joinEl) joinEl.value = state.joinDate;
    if (retireEl) retireEl.value = state.retireDate;
    if (joinEl) joinEl.addEventListener('change', function () { state.joinDate = joinEl.value; render(); });
    if (retireEl) retireEl.addEventListener('change', function () { state.retireDate = retireEl.value; render(); });

    var payEl = $('#svPay3'), bonusEl = $('#svBonus'), leaveEl = $('#svLeavePay');
    if (payEl) payEl.value = won(state.last3MonthsPay);
    if (bonusEl) bonusEl.value = won(state.annualBonus);
    if (leaveEl) leaveEl.value = won(state.annualLeavePay);
    bindAmount(payEl, 10, function (n) { state.last3MonthsPay = n; render(); });
    bindAmount(bonusEl, 10, function (n) { state.annualBonus = n; render(); });
    bindAmount(leaveEl, 10, function (n) { state.annualLeavePay = n; render(); });
    [payEl, bonusEl, leaveEl].forEach(function (el) {
      if (el) el.addEventListener('blur', function () { if (!el.value) el.value = '0'; });
    });

    var ageEl = $('#svAge');
    if (ageEl) {
      ageEl.value = String(state.age);
      ageEl.addEventListener('input', function () {
        var d = ageEl.value.replace(/[^0-9]/g, '').slice(0, 3);
        ageEl.value = d;
        state.age = d ? Number(d) : 0;
        render();
      });
    }
    var insuredEl = $('#svInsured');
    if (insuredEl) {
      insuredEl.value = String(state.insuredYears);
      insuredEl.addEventListener('change', function () { state.insuredYears = Number(insuredEl.value); render(); });
    }
    var disEl = $('#svDisabled');
    if (disEl) disEl.addEventListener('change', function () { state.disabled = disEl.checked; render(); });

    var copyBtn = $('#svCopyBtn');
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
