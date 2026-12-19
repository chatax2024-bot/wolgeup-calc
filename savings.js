/*!
 * 월급계산소 — 예금 · 적금 만기 이자 계산기
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인)
 *  - 정기예금 단리: 원금 × 연이율 × 개월 ÷ 12
 *  - 정기예금 월복리: 원금 × ((1 + 연이율/12)^개월 − 1)
 *  - 정기적금 단리(매월 초 납입): 월 납입액 × (연이율/12) × 개월 × (개월+1) ÷ 2
 *  - 정기적금 월복리(매월 초 납입): 월 납입액 × (1+r) × ((1+r)^개월 − 1) ÷ r,  원리금 − 총 납입액
 *  - 과세: 일반과세 15.4%(소득세 14% + 지방소득세 1.4%),
 *          세금우대 9.5%(소득세 9% + 농어촌특별세 0.5%, 2014년까지 가입분 등),
 *          비과세 0%(비과세종합저축 등 요건 충족)
 *  - 이자·세금은 원 단위 반올림. 은행은 실제 예치일수(365일) 기준이라 1~2일 차이가 날 수 있음.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SavingsCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TAX = {
    general: { rate: 0.154, name: '일반과세 15.4%', income: 0.14, local: 0.014 },
    preferred: { rate: 0.095, name: '세금우대 9.5%', income: 0.09, local: 0.005 },
    exempt: { rate: 0, name: '비과세 0%', income: 0, local: 0 }
  };

  function clampNum(n, min, max) {
    n = Number(n);
    if (!isFinite(n)) n = 0;
    return Math.min(max, Math.max(min, n));
  }

  function calcSavings(opts) {
    opts = opts || {};
    var mode = opts.mode === 'installment' ? 'installment' : 'deposit';
    var amount = Math.max(0, Math.floor(Number(opts.amount) || 0));
    var annualRate = clampNum(opts.annualRate, 0, 100);
    var months = Math.max(1, Math.floor(clampNum(opts.months, 1, 600)));
    var compound = !!opts.compound;
    var taxType = TAX[opts.taxType] ? opts.taxType : 'general';

    var r = annualRate / 100 / 12;
    var principalTotal, grossInterest;
    if (mode === 'deposit') {
      principalTotal = amount;
      grossInterest = compound
        ? amount * (Math.pow(1 + r, months) - 1)
        : amount * annualRate / 100 * months / 12;
    } else {
      principalTotal = amount * months;
      if (compound) {
        grossInterest = r === 0 ? 0 : amount * (1 + r) * (Math.pow(1 + r, months) - 1) / r - principalTotal;
      } else {
        grossInterest = amount * r * months * (months + 1) / 2;
      }
    }
    grossInterest = Math.round(grossInterest);

    var t = TAX[taxType];
    var tax = Math.round(grossInterest * t.rate);
    var incomeTax = Math.round(grossInterest * t.income);
    var localTax = tax - incomeTax;
    if (localTax < 0) localTax = 0;
    var netInterest = grossInterest - tax;
    var maturity = principalTotal + netInterest;
    var effectiveRate = principalTotal > 0 ? (netInterest / principalTotal) * (12 / months) * 100 : 0;

    return {
      mode: mode,
      amount: amount,
      annualRate: annualRate,
      months: months,
      compound: compound,
      taxType: taxType,
      taxName: t.name,
      taxRate: t.rate,
      principalTotal: principalTotal,
      grossInterest: grossInterest,
      incomeTax: incomeTax,
      localTax: localTax,
      tax: tax,
      netInterest: netInterest,
      maturity: maturity,
      effectiveRate: effectiveRate
    };
  }

  function fmtKorean(n) {
    n = Math.round(Number(n) || 0);
    var eok = Math.floor(n / 100000000);
    var man = Math.floor((n % 100000000) / 10000);
    if (eok > 0) return eok.toLocaleString('ko-KR') + '억' + (man > 0 ? ' ' + man.toLocaleString('ko-KR') + '만' : '') + '원';
    if (n >= 10000) {
      var m = Math.floor(n / 10000), rr = n % 10000;
      return m.toLocaleString('ko-KR') + '만' + (rr > 0 ? ' ' + rr.toLocaleString('ko-KR') : '') + '원';
    }
    return n.toLocaleString('ko-KR') + '원';
  }

  /* ── 브라우저 UI ─────────────────────────────────────────────────────────── */
  if (typeof document === 'undefined') return finish();

  var state = { mode: 'deposit', amount: 10000000, rate: 3.5, months: 12, compound: false, taxType: 'general' };
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  function won(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
  function fitNumber(el) { if (el) el.classList.toggle('is-compact', el.textContent.trim().length >= 12); }

  function finish() {
    return { TAX: TAX, calcSavings: calcSavings, fmtKorean: fmtKorean };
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

  var lastResult = null;

  function amountLabel() { return state.mode === 'deposit' ? '예치금 (목돈)' : '월 납입액'; }
  function amountUnitTag() { return state.mode === 'deposit' ? '원 / 1회 예치' : '원 / 매월'; }
  function amountChipValues() { return state.mode === 'deposit' ? [1000000, 5000000, 10000000, 30000000, 50000000] : [300000, 500000, 1000000, 2000000, 3000000]; }

  function render() {
    var r = calcSavings({ mode: state.mode, amount: state.amount, annualRate: state.rate, months: state.months, compound: state.compound, taxType: state.taxType });
    lastResult = r;
    var set = function (id, text) { var el = $(id); if (el) el.textContent = text; };

    set('#svResLabel', (state.mode === 'deposit' ? '만기 수령액' : '만기 수령액 (총 납입 ' + won(r.principalTotal) + '원)'));
    var matEl = $('#svMaturity'); if (matEl) { matEl.textContent = won(r.maturity); fitNumber(matEl); }
    set('#svTaxPill', r.taxName);
    var pill = $('#svTaxPill'); if (pill) pill.classList.toggle('result-pill--warn', state.taxType === 'general');
    set('#svGross', won(r.grossInterest) + '원');
    set('#svTaxAmt', won(r.tax) + '원');
    set('#svNetInterest', won(r.netInterest) + '원');
    set('#svPrincipal', won(r.principalTotal) + '원');
    set('#svGross2', won(r.grossInterest) + '원');

    // 라벨/칩 갱신
    set('#svAmountLabel', amountLabel());
    set('#svAmountTag', amountUnitTag());
    var chips = $('#svAmountChips');
    if (chips) {
      var vals = amountChipValues();
      chips.innerHTML = vals.map(function (v) {
        var label = v >= 100000000 ? (v / 100000000) + '억원' : (v >= 10000 ? (v / 10000).toLocaleString('ko-KR') + '만원' : won(v) + '원');
        if (v < 10000000 && v >= 10000) label = (v / 10000).toLocaleString('ko-KR') + '만원';
        var on = v === state.amount;
        return '<button type="button" data-amount="' + v + '"' + (on ? ' class="is-active" aria-pressed="true"' : ' aria-pressed="false"') + '>' + label + '</button>';
      }).join('');
    }
    $$('#svTermChips [data-months]').forEach(function (b) {
      var on = Number(b.getAttribute('data-months')) === state.months;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#svRateChips [data-rate]').forEach(function (b) {
      var on = Math.abs(Number(b.getAttribute('data-rate')) - state.rate) < 1e-9;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#svMode [data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === state.mode;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#svCompound [data-compound]').forEach(function (b) {
      var on = (b.getAttribute('data-compound') === '1') === state.compound;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#svTax [data-tax]').forEach(function (b) {
      var on = b.getAttribute('data-tax') === state.taxType;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var amtEl = $('#svAmount'); if (amtEl && document.activeElement !== amtEl) amtEl.value = won(state.amount);
    var rateEl = $('#svRate'); if (rateEl && document.activeElement !== rateEl) rateEl.value = String(state.rate);
    var monEl = $('#svMonths'); if (monEl && document.activeElement !== monEl) monEl.value = String(state.months);

    // 세율별 비교 안내
    var cmp = $('#svCompare');
    if (cmp) {
      var parts = ['general', 'preferred', 'exempt'].map(function (key) {
        var x = calcSavings({ mode: state.mode, amount: state.amount, annualRate: state.rate, months: state.months, compound: state.compound, taxType: key });
        return (key === state.taxType ? '<strong>' : '') + TAX[key].name + ' ' + won(x.maturity) + '원' + (key === state.taxType ? '</strong>' : '');
      });
      cmp.innerHTML = '같은 조건 세율별 만기 수령액 — ' + parts.join(' · ');
    }

    var list = $('#svBreakdownList');
    if (list) {
      list.innerHTML =
        bkRow('dot-nps', state.mode === 'deposit' ? '예치 원금' : '총 납입 원금', state.mode === 'deposit' ? '목돈 1회 예치' : won(r.amount) + '원 × ' + r.months + '개월', r.principalTotal) +
        bkRow('dot-health', '세전 이자', (r.compound ? '월복리' : '단리') + ' · 연 ' + r.annualRate + '% · ' + r.months + '개월', r.grossInterest) +
        bkRow('dot-tax', '이자 소득세', r.taxType === 'exempt' ? '비과세' : (r.taxType === 'general' ? '이자 × 14%' : '이자 × 9%'), r.incomeTax, 'minus') +
        bkRow('dot-tax', r.taxType === 'preferred' ? '농어촌특별세' : '지방소득세', r.taxType === 'exempt' ? '비과세' : (r.taxType === 'general' ? '소득세 × 10% (1.4%)' : '이자 × 0.5%'), r.localTax, 'minus') +
        bkRow('dot-emp', '이자 세금 합계', r.taxName, r.tax, 'minus') +
        bkRow('dot-net', '세후 이자', '세전 이자 − 세금', r.netInterest) +
        bkRow('dot-net', '만기 수령액', '원금 + 세후 이자', r.maturity);
    }
  }

  function summary() {
    var r = lastResult; if (!r) return '';
    return '[예금·적금 이자] ' + (r.mode === 'deposit' ? '정기예금' : '정기적금') + ' · ' + (r.mode === 'deposit' ? '예치금 ' + won(r.amount) + '원' : '월 ' + won(r.amount) + '원 × ' + r.months + '개월') + ' · 연 ' + r.annualRate + '% · ' + (r.compound ? '월복리' : '단리') + ' · ' + r.taxName + '\n'
      + '원금 합계 ' + won(r.principalTotal) + '원 · 세전 이자 ' + won(r.grossInterest) + '원 · 세금 ' + won(r.tax) + '원\n'
      + '세후 이자 ' + won(r.netInterest) + '원 · 만기 수령액 ' + won(r.maturity) + '원';
  }

  function init() {
    var amtEl = $('#svAmount');
    if (amtEl) {
      amtEl.value = won(state.amount);
      amtEl.addEventListener('input', function () {
        var d = amtEl.value.replace(/[^0-9]/g, '').slice(0, 12);
        state.amount = d ? Number(d) : 0;
        amtEl.value = d ? won(state.amount) : '';
        render();
      });
      amtEl.addEventListener('blur', function () { if (!amtEl.value) amtEl.value = '0'; });
    }
    var chips = $('#svAmountChips');
    if (chips) chips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-amount]'); if (!b) return;
      state.amount = Number(b.getAttribute('data-amount'));
      if (amtEl) amtEl.value = won(state.amount);
      render();
    });
    var modeEl = $('#svMode');
    if (modeEl) modeEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-mode]'); if (!b) return;
      var next = b.getAttribute('data-mode');
      if (next === state.mode) return;
      state.mode = next;
      if (next === 'deposit') { state.amount = 10000000; state.months = 12; }
      else { state.amount = 500000; state.months = 12; }
      render();
    });
    var rateEl = $('#svRate');
    if (rateEl) {
      rateEl.value = String(state.rate);
      rateEl.addEventListener('input', function () {
        var d = rateEl.value.replace(/[^0-9.]/g, '').slice(0, 5);
        var num = Number(d);
        if (!isFinite(num)) num = 0;
        state.rate = Math.min(100, Math.max(0, num));
        render();
      });
    }
    var rateChips = $('#svRateChips');
    if (rateChips) rateChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-rate]'); if (!b) return;
      state.rate = Number(b.getAttribute('data-rate'));
      if (rateEl) rateEl.value = String(state.rate);
      render();
    });
    var monEl = $('#svMonths');
    if (monEl) {
      monEl.value = String(state.months);
      monEl.addEventListener('input', function () {
        var d = monEl.value.replace(/[^0-9]/g, '').slice(0, 3);
        state.months = d ? Number(d) : 0;
        render();
      });
      monEl.addEventListener('blur', function () { if (!state.months) { state.months = 1; monEl.value = '1'; render(); } });
    }
    var termChips = $('#svTermChips');
    if (termChips) termChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-months]'); if (!b) return;
      state.months = Number(b.getAttribute('data-months'));
      if (monEl) monEl.value = String(state.months);
      render();
    });
    var compEl = $('#svCompound');
    if (compEl) compEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-compound]'); if (!b) return;
      state.compound = b.getAttribute('data-compound') === '1';
      render();
    });
    var taxEl = $('#svTax');
    if (taxEl) taxEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-tax]'); if (!b) return;
      state.taxType = b.getAttribute('data-tax');
      render();
    });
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
