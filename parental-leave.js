/*!
 * 월급계산소 — 2026 육아휴직 급여 · 6+6 부모육아휴직제 계산기 (15호)
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인) — 「고용보험법 시행령」 제95조·제95조의3 (2026. 9. 18. 시행)
 *  - 일반 육아휴직 급여
 *      1~3개월: 월 통상임금 100%, 상한 월 250만원
 *      4~6개월: 월 통상임금 100%, 상한 월 200만원
 *      7개월~ : 월 통상임금 80%,  상한 월 160만원
 *      모든 기간 하한 월 70만원 (산정액이 70만원보다 적으면 70만원)
 *  - 6+6 부모육아휴직제(부모함께 육아휴직제, 제95조의3)
 *      자녀 생후 18개월 이내, 부모 모두 육아휴직 → 부모 각각 첫 6개월 통상임금 100%
 *      월별 상한: 1·2개월 250만 / 3개월 300만 / 4개월 350만 / 5개월 400만 / 6개월 450만원
 *      부모가 각각 사용한 개월 중 짧은 쪽까지 적용, 하한 월 70만원
 *  - 한부모 육아휴직 특례: 1~3개월 상한 월 300만원, 4~6개월 200만원, 7개월~ 80%·160만원, 하한 70만원
 *  - 2025. 1. 1.부터 사후지급금 폐지 → 휴직 기간 중 전액 지급 (제95조 제4항 삭제)
 *  - 세전 금액 기준. 1개월 미만 기간은 휴직 일수에 비례해 계산(제95조 제3항).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ParentalLeaveCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FLOOR = 700000;
  var CAP_FIRST3 = 2500000;
  var CAP_NEXT3 = 2000000;
  var CAP_AFTER = 1600000;
  var SINGLE_FIRST3 = 3000000;
  var BOTH_CAPS = [2500000, 2500000, 3000000, 3500000, 4000000, 4500000];
  var GENERAL_CAPS_1_6 = [2500000, 2500000, 2500000, 2000000, 2000000, 2000000];

  var MODES = ['normal', 'both', 'single'];

  function monthRule(month, mode, sharedMonths) {
    if (month <= 6) {
      if (mode === 'both' && month <= sharedMonths) {
        return { rate: 1, cap: BOTH_CAPS[month - 1], label: '6+6 상한 ' + (BOTH_CAPS[month - 1] / 10000) + '만원', special: true };
      }
      if (mode === 'single' && month <= 3) {
        return { rate: 1, cap: SINGLE_FIRST3, label: '한부모 상한 300만원', special: true };
      }
      var cap = GENERAL_CAPS_1_6[month - 1];
      return { rate: 1, cap: cap, label: '통상임금 100% · 상한 ' + (cap / 10000) + '만원', special: false };
    }
    return { rate: 0.8, cap: CAP_AFTER, label: '통상임금 80% · 상한 160만원', special: false };
  }

  function calcParentalLeave(opts) {
    opts = opts || {};
    var mode = MODES.indexOf(opts.mode) >= 0 ? opts.mode : 'normal';
    var wage = Number(opts.monthlyWage);
    if (!isFinite(wage) || wage < 0) wage = 0;
    wage = Math.round(wage);
    var months = Math.round(Number(opts.months));
    if (!isFinite(months)) months = 12;
    months = Math.min(18, Math.max(1, months));
    var sharedRaw = opts.sharedMonths == null ? 6 : Math.round(Number(opts.sharedMonths));
    if (!isFinite(sharedRaw)) sharedRaw = 6;
    var sharedMonths = mode === 'both' ? Math.min(6, months, Math.max(0, sharedRaw)) : 0;

    var rows = [];
    var total = 0, first3 = 0, next3 = 0, after = 0, maxMonth = 0;
    for (var m = 1; m <= months; m++) {
      var rule = monthRule(m, mode, sharedMonths);
      var raw = wage * rule.rate;
      var capped = Math.min(rule.cap, raw);
      var floorApplied = capped < FLOOR;
      var amount = Math.round(Math.max(FLOOR, capped));
      rows.push({
        month: m,
        rate: rule.rate,
        cap: rule.cap,
        raw: Math.round(raw),
        amount: amount,
        floorApplied: floorApplied,
        special: rule.special,
        label: rule.label
      });
      total += amount;
      if (m <= 3) first3 += amount;
      else if (m <= 6) next3 += amount;
      else after += amount;
      if (amount > maxMonth) maxMonth = amount;
    }

    return {
      mode: mode,
      monthlyWage: wage,
      months: months,
      sharedMonths: sharedMonths,
      rows: rows,
      total: total,
      average: Math.round(total / months),
      firstMonth: rows[0].amount,
      maxMonth: maxMonth,
      first3Total: first3,
      next3Total: next3,
      afterTotal: after,
      bothApplied: mode === 'both' && sharedMonths > 0,
      floor: FLOOR
    };
  }

  function fmtMan(n) {
    var v = Math.round(Number(n) || 0);
    if (v >= 100000000) {
      var eok = Math.floor(v / 100000000);
      var man = Math.round((v % 100000000) / 10000);
      return eok + '억' + (man > 0 ? ' ' + man.toLocaleString('ko-KR') + '만' : '');
    }
    return Math.round(v / 10000).toLocaleString('ko-KR') + '만';
  }

  /* ── 브라우저 UI ─────────────────────────────────────────────────────────── */
  if (typeof document === 'undefined') return finish();

  var state = { mode: 'normal', monthlyWage: 3000000, months: 12, sharedMonths: 6 };
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  function won(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
  function fitNumber(el) { if (el) el.classList.toggle('is-compact', el.textContent.trim().length >= 12); }
  function bkRow(dot, name, note, amount) {
    return '<li class="bk-row"><span class="bk-dot ' + dot + '"></span>'
      + '<div class="bk-main"><span class="bk-name">' + name + '</span>'
      + (note ? '<span class="bk-note">' + note + '</span>' : '') + '</div>'
      + '<span class="bk-amt">' + amount + '</span></li>';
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

  var lastResult = null;
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }

  function modePill(mode) {
    if (mode === 'both') return '6+6 부모육아휴직제';
    if (mode === 'single') return '한부모 특례';
    return '일반 육아휴직';
  }

  function render() {
    $$('#plMode [data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === state.mode;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    var wageEl = $('#plWage');
    if (wageEl && document.activeElement !== wageEl) wageEl.value = won(state.monthlyWage);

    var effShared = Math.min(6, state.months, state.sharedMonths);
    setText('#plMonthsValue', state.months + '개월');
    setText('#plSharedValue', effShared + '개월');
    var sharedField = $('#plSharedField');
    if (sharedField) sharedField.classList.toggle('is-disabled', state.mode !== 'both');
    ['#plSharedMinus', '#plSharedPlus'].forEach(function (id) {
      var b = $(id); if (b) b.disabled = state.mode !== 'both';
    });
    var sharedHint = $('#plSharedHint');
    if (sharedHint) {
      sharedHint.textContent = state.mode === 'both'
        ? '부모가 각각 사용한 개월 중 짧은 쪽 — 이 개월까지 6+6 상한(250→450만원)을 적용해요'
        : '6+6 부모육아휴직제를 선택하면 적용돼요';
    }
    var modeHint = $('#plModeHint');
    if (modeHint) {
      modeHint.textContent = state.mode === 'both'
        ? '자녀 생후 18개월 이내 · 부모 모두 육아휴직 시 부모 각각 첫 6개월에 적용 (부모 각각 한도)'
        : (state.mode === 'single'
          ? '한부모가족지원법상 한부모 근로자는 첫 3개월 상한이 월 300만원으로 높아요'
          : '1~3개월 250만 · 4~6개월 200만 · 7개월~ 160만원 (통상임금 100%→80%), 하한 월 70만원');
    }
    $$('#plWageChips [data-wage]').forEach(function (b) {
      var on = Number(b.getAttribute('data-wage')) === state.monthlyWage;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    var r = calcParentalLeave({
      monthlyWage: state.monthlyWage,
      months: state.months,
      mode: state.mode,
      sharedMonths: state.sharedMonths
    });
    lastResult = r;

    setText('#plResLabel', '총 예상 수령액 (세전)');
    setText('#plPill', modePill(state.mode));
    var bigEl = $('#plTotal'); if (bigEl) { bigEl.textContent = won(r.total); fitNumber(bigEl); }
    setText('#plFirst', won(r.firstMonth) + '원');
    setText('#plMax', won(r.maxMonth) + '원');
    setText('#plAvg', won(r.average) + '원');
    setText('#plSum1Label', '첫 3개월 합계'); setText('#plSum1', won(r.first3Total) + '원');
    setText('#plSum2Label', '7개월 이후 합계'); setText('#plSum2', r.months > 6 ? won(r.afterTotal) + '원' : '해당 없음');
    setText('#plWageOut', won(r.monthlyWage) + '원');

    var list = $('#plBreakdownList');
    if (list) {
      list.innerHTML = r.rows.map(function (row) {
        var dot = row.special ? 'dot-net' : (row.month > 6 ? 'dot-emp' : 'dot-nps');
        var note = (row.rate === 1 ? '통상임금 100%' : '통상임금 80%')
          + (row.special ? ' · ' + row.label : ' · 상한 ' + fmtMan(row.cap) + '원')
          + (row.floorApplied ? ' · 하한 70만원 적용' : '');
        return bkRow(dot, row.month + '개월차', note, won(row.amount) + '<small>원</small>');
      }).join('');
    }
  }

  function parseWon(v) {
    var d = String(v == null ? '' : v).replace(/[^0-9]/g, '').slice(0, 12);
    return d ? Number(d) : 0;
  }

  function init() {
    var modeEl = $('#plMode');
    if (modeEl) modeEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-mode]'); if (!b) return;
      state.mode = b.getAttribute('data-mode');
      render();
    });
    var wageEl = $('#plWage');
    if (wageEl) {
      wageEl.value = won(state.monthlyWage);
      wageEl.addEventListener('input', function () {
        var n = parseWon(wageEl.value);
        state.monthlyWage = n;
        wageEl.value = n ? won(n) : '';
        render();
      });
      wageEl.addEventListener('blur', function () { if (!wageEl.value) wageEl.value = '0'; });
    }
    var wageChips = $('#plWageChips');
    if (wageChips) wageChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-wage]'); if (!b) return;
      state.monthlyWage = Number(b.getAttribute('data-wage'));
      if (wageEl) wageEl.value = won(state.monthlyWage);
      render();
    });
    var mMinus = $('#plMonthsMinus'), mPlus = $('#plMonthsPlus');
    if (mMinus) mMinus.addEventListener('click', function () {
      if (state.months > 1) { state.months--; render(); }
    });
    if (mPlus) mPlus.addEventListener('click', function () {
      if (state.months < 18) { state.months++; render(); }
    });
    var sMinus = $('#plSharedMinus'), sPlus = $('#plSharedPlus');
    if (sMinus) sMinus.addEventListener('click', function () {
      if (state.mode !== 'both') return;
      var eff = Math.min(6, state.months, state.sharedMonths);
      if (eff > 0) { state.sharedMonths = eff - 1; render(); }
    });
    if (sPlus) sPlus.addEventListener('click', function () {
      if (state.mode !== 'both') return;
      var eff = Math.min(6, state.months, state.sharedMonths);
      var max = Math.min(6, state.months);
      if (eff < max) { state.sharedMonths = eff + 1; render(); }
    });
    var copyBtn = $('#plCopyBtn');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      var r = lastResult;
      var text = '[2026 육아휴직 급여] ' + modePill(state.mode) + ' · 월 통상임금 ' + won(r.monthlyWage) + '원 · '
        + r.months + '개월 → 총 ' + won(r.total) + '원 (월 평균 ' + won(r.average) + '원, 첫 달 ' + won(r.firstMonth) + '원)';
      copyText(text + '\n' + location.href).then(function () { toast('결과를 복사했어요'); })
        .catch(function () { toast('복사가 안 됐어요. 결과를 길게 눌러 복사해 주세요'); });
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return finish();

  function finish() {
    return {
      FLOOR: FLOOR,
      BOTH_CAPS: BOTH_CAPS,
      GENERAL_CAPS_1_6: GENERAL_CAPS_1_6,
      CAP_FIRST3: CAP_FIRST3,
      CAP_NEXT3: CAP_NEXT3,
      CAP_AFTER: CAP_AFTER,
      SINGLE_FIRST3: SINGLE_FIRST3,
      MODES: MODES,
      monthRule: monthRule,
      calcParentalLeave: calcParentalLeave,
      fmtMan: fmtMan
    };
  }
});
