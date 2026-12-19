/*!
 * 월급계산소 — 대출 이자 · 월 상환액 계산기
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인)
 *  - 원리금균등: 매월 같은 금액(원리금) 납부. 월 이율 r = 연이율/12, n개월
 *      A = P × r × (1+r)^n ÷ ((1+r)^n − 1)   (r = 0이면 P ÷ n)
 *  - 원금균등: 매월 같은 원금(P ÷ n) + 남은 원금 × 월 이율
 *  - 만기일시: 매월 이자만(P × r) 납부하고 만기에 원금 전액 상환
 *  - 거치기간(개월): 원리금균등·원금균등에서 거치기간 동안 이자만 납부
 *  - 금리 변동, 중도상환수수료, 인지세, 근저당 설정비 등은 반영하지 않음
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LoanCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var METHODS = {
    equalPayment: '원리금균등',
    equalPrincipal: '원금균등',
    bullet: '만기일시'
  };

  function clampNum(n, min, max) {
    n = Number(n);
    if (!isFinite(n)) n = 0;
    return Math.min(max, Math.max(min, n));
  }

  function amortize(principal, annualRate, months, graceMonths, method) {
    principal = Math.max(0, Number(principal) || 0);
    annualRate = clampNum(annualRate, 0, 100);
    months = Math.max(1, Math.floor(clampNum(months, 1, 600)));
    graceMonths = Math.floor(clampNum(graceMonths, 0, months - 1));
    if (method !== 'equalPrincipal' && method !== 'bullet') method = 'equalPayment';
    if (method === 'bullet') graceMonths = 0;

    var r = annualRate / 100 / 12;
    var repayMonths = months - graceMonths;
    var rows = [];
    var balance = principal;
    var totalInterest = 0;
    var totalPrincipal = 0;
    var levelPayment = 0;

    if (method === 'equalPayment') {
      if (repayMonths > 0) {
        if (r === 0) levelPayment = principal / repayMonths;
        else {
          var pow = Math.pow(1 + r, repayMonths);
          levelPayment = principal * r * pow / (pow - 1);
        }
      }
    }
    var fixedPrincipal = method === 'equalPrincipal' ? principal / repayMonths : 0;

    for (var m = 1; m <= months; m++) {
      var interest = 0, principalPaid = 0;
      if (method === 'bullet') {
        interest = balance * r;
        principalPaid = (m === months) ? balance : 0;
      } else if (m <= graceMonths) {
        interest = balance * r;
        principalPaid = 0;
      } else if (method === 'equalPayment') {
        interest = balance * r;
        if (m === months) principalPaid = balance;
        else principalPaid = Math.min(balance, levelPayment - interest);
        if (principalPaid < 0) principalPaid = 0;
      } else { // equalPrincipal
        interest = balance * r;
        principalPaid = (m === months) ? balance : Math.min(balance, fixedPrincipal);
      }
      var payment = principalPaid + interest;
      balance = Math.max(0, balance - principalPaid);
      if (Math.abs(balance) < 0.000001) balance = 0;
      totalInterest += interest;
      totalPrincipal += principalPaid;
      rows.push({
        month: m,
        payment: payment,
        principalPaid: principalPaid,
        interest: interest,
        balance: balance
      });
    }

    // 연차별 요약
    var yearly = [];
    for (var i = 0; i < rows.length; i += 12) {
      var slice = rows.slice(i, i + 12);
      var yPrin = 0, yInt = 0;
      for (var k = 0; k < slice.length; k++) { yPrin += slice[k].principalPaid; yInt += slice[k].interest; }
      yearly.push({
        year: Math.floor(i / 12) + 1,
        principalPaid: yPrin,
        interest: yInt,
        payment: yPrin + yInt,
        balance: slice[slice.length - 1].balance
      });
    }

    return {
      method: method,
      methodName: METHODS[method],
      principal: principal,
      annualRate: annualRate,
      months: months,
      graceMonths: graceMonths,
      monthlyRate: r,
      levelPayment: levelPayment,
      firstPayment: rows[0].payment,
      lastPayment: rows[rows.length - 1].payment,
      firstMonthInterest: rows[0].interest,
      totalPrincipal: totalPrincipal,
      totalInterest: totalInterest,
      totalPayment: totalPrincipal + totalInterest,
      rows: rows,
      yearly: yearly
    };
  }

  function calcLoan(opts) {
    opts = opts || {};
    var principal = Math.max(0, Math.floor(Number(opts.principal) || 0));
    var annualRate = clampNum(opts.annualRate, 0, 100);
    var months = Math.max(1, Math.floor(clampNum(opts.months, 1, 600)));
    var graceMonths = Math.floor(clampNum(opts.graceMonths, 0, 599));
    var method = opts.method || 'equalPayment';
    var result = amortize(principal, annualRate, months, graceMonths, method);
    var compare = {
      equalPayment: amortize(principal, annualRate, months, graceMonths, 'equalPayment'),
      equalPrincipal: amortize(principal, annualRate, months, graceMonths, 'equalPrincipal'),
      bullet: amortize(principal, annualRate, months, graceMonths, 'bullet')
    };
    result.compare = compare;
    return result;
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

  var state = { amount: 300000000, rate: 4.5, term: 20, termUnit: 'year', grace: 0, method: 'equalPayment' };
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  function won(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
  function fitNumber(el) { if (el) el.classList.toggle('is-compact', el.textContent.trim().length >= 12); }

  function finish() {
    return { METHODS: METHODS, calcLoan: calcLoan, amortize: amortize, fmtKorean: fmtKorean };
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

  function totalMonths() {
    var t = Math.max(1, Math.floor(state.term || 0));
    return state.termUnit === 'year' ? t * 12 : t;
  }

  var lastResult = null;

  function render() {
    var months = totalMonths();
    var grace = Math.min(state.grace, months - 1);
    var r = calcLoan({ principal: state.amount, annualRate: state.rate, months: months, graceMonths: grace, method: state.method });
    lastResult = r;

    var set = function (id, text) { var el = $(id); if (el) el.textContent = text; };
    var bigLabel = state.method === 'equalPayment' ? '월 상환액' : (state.method === 'equalPrincipal' ? '첫 달 상환액' : '월 이자 (만기 원금 별도)');
    set('#lnResLabel', bigLabel + ' (' + r.methodName + ')');
    var big = state.method === 'equalPayment' ? r.levelPayment : r.firstPayment;
    if (state.method === 'bullet') big = r.rows[0].payment;
    var payEl = $('#lnPayment'); if (payEl) { payEl.textContent = won(big); fitNumber(payEl); }
    set('#lnMethodPill', r.methodName);
    set('#lnFirst', won(r.firstPayment) + '원');
    set('#lnLast', won(r.lastPayment) + '원');
    set('#lnTotalInterest', won(r.totalInterest) + '원');
    set('#lnTotalPayment', won(r.totalPayment) + '원');
    set('#lnPrincipal', won(r.principal) + '원');
    var graceHint = $('#lnGraceHint');
    if (graceHint) {
      graceHint.textContent = state.method === 'bullet'
        ? '만기일시는 전 기간 이자만 납부하므로 거치기간이 적용되지 않아요'
        : (grace > 0 ? '처음 ' + grace + '개월은 이자 ' + won(r.firstMonthInterest) + '원만 납부해요' : '거치기간 없음 · 첫 달부터 원금을 갚아요');
    }
    var termHint = $('#lnTermHint');
    if (termHint) termHint.textContent = '총 ' + months + '개월 (' + (Math.round(months / 12 * 10) / 10) + '년)' + (grace > 0 && state.method !== 'bullet' ? ' · 거치 ' + grace + '개월' : '');

    var list = $('#lnBreakdownList');
    if (list) {
      list.innerHTML =
        bkRow('dot-nps', '대출 원금', '대출금액', r.principal) +
        bkRow('dot-health', '총 이자', '연 ' + r.annualRate + '% · ' + r.months + '개월' + (r.graceMonths > 0 ? ' (거치 ' + r.graceMonths + '개월)' : ''), r.totalInterest) +
        bkRow('dot-emp', '총 상환액', '원금 + 총 이자', r.totalPayment) +
        bkRow('dot-tax', '첫 달 상환액', r.graceMonths > 0 && state.method !== 'bullet' ? '거치기간 이자만' : (r.methodName + ' 첫 회차'), r.firstPayment) +
        bkRow('dot-net', '마지막 달 상환액', r.methodName === 'bullet' ? '이자 + 원금 전액' : (r.methodName + ' 마지막 회차'), r.lastPayment);
    }

    // 3종 비교표
    var cmp = $('#lnCompareBody');
    if (cmp) {
      var order = ['equalPayment', 'equalPrincipal', 'bullet'];
      cmp.innerHTML = order.map(function (key) {
        var c = r.compare[key];
        var on = key === r.method ? ' class="is-current"' : '';
        var firstCol = key === 'equalPayment' ? won(c.levelPayment) : won(c.firstPayment);
        return '<tr' + on + '><td><strong>' + METHODS[key] + '</strong></td><td>' + firstCol + '</td><td>' + won(c.lastPayment) + '</td><td>' + won(c.totalInterest) + '</td><td>' + won(c.totalPayment) + '</td></tr>';
      }).join('');
    }

    // 연차별 스케줄
    var sch = $('#lnScheduleBody');
    if (sch) {
      sch.innerHTML = r.yearly.map(function (y) {
        return '<tr><td>' + y.year + '년차</td><td>' + won(y.principalPaid) + '</td><td>' + won(y.interest) + '</td><td>' + won(y.payment) + '</td><td>' + won(y.balance) + '</td></tr>';
      }).join('');
    }

    // 칩/입력 동기화
    $$('#lnAmountChips [data-amount]').forEach(function (b) {
      var on = Number(b.getAttribute('data-amount')) === state.amount;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#lnRateChips [data-rate]').forEach(function (b) {
      var on = Math.abs(Number(b.getAttribute('data-rate')) - state.rate) < 1e-9;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#lnMethod [data-method]').forEach(function (b) {
      var on = b.getAttribute('data-method') === state.method;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var amtEl = $('#lnAmount'); if (amtEl && document.activeElement !== amtEl) amtEl.value = won(state.amount);
    var rateEl = $('#lnRate'); if (rateEl && document.activeElement !== rateEl) rateEl.value = String(state.rate);
    var termEl = $('#lnTerm'); if (termEl && document.activeElement !== termEl) termEl.value = String(state.term);
    var unitEl = $('#lnTermUnit'); if (unitEl) unitEl.value = state.termUnit;
    var graceEl = $('#lnGrace'); if (graceEl && document.activeElement !== graceEl) graceEl.value = String(state.grace);
  }

  function summary() {
    var r = lastResult; if (!r) return '';
    var big = state.method === 'equalPayment' ? r.levelPayment : r.firstPayment;
    return '[대출 이자 계산] ' + r.methodName + ' · 대출금 ' + won(r.principal) + '원 · 연 ' + r.annualRate + '% · ' + r.months + '개월' + (r.graceMonths ? ' (거치 ' + r.graceMonths + '개월)' : '') + '\n'
      + '월 상환액 ' + won(big) + '원 · 첫 달 ' + won(r.firstPayment) + '원 · 마지막 달 ' + won(r.lastPayment) + '원\n'
      + '총 이자 ' + won(r.totalInterest) + '원 · 총 상환액 ' + won(r.totalPayment) + '원';
  }

  function init() {
    var amtEl = $('#lnAmount');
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
    var amtChips = $('#lnAmountChips');
    if (amtChips) amtChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-amount]'); if (!b) return;
      state.amount = Number(b.getAttribute('data-amount'));
      if (amtEl) amtEl.value = won(state.amount);
      render();
    });
    var rateEl = $('#lnRate');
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
    var rateChips = $('#lnRateChips');
    if (rateChips) rateChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-rate]'); if (!b) return;
      state.rate = Number(b.getAttribute('data-rate'));
      if (rateEl) rateEl.value = String(state.rate);
      render();
    });
    var termEl = $('#lnTerm');
    if (termEl) {
      termEl.value = String(state.term);
      termEl.addEventListener('input', function () {
        var d = termEl.value.replace(/[^0-9]/g, '').slice(0, 3);
        state.term = d ? Number(d) : 0;
        render();
      });
      termEl.addEventListener('blur', function () { if (!state.term) { state.term = 1; termEl.value = '1'; render(); } });
    }
    var unitEl = $('#lnTermUnit');
    if (unitEl) {
      unitEl.value = state.termUnit;
      unitEl.addEventListener('change', function () { state.termUnit = unitEl.value === 'month' ? 'month' : 'year'; render(); });
    }
    var graceEl = $('#lnGrace');
    if (graceEl) {
      graceEl.value = String(state.grace);
      graceEl.addEventListener('input', function () {
        var d = graceEl.value.replace(/[^0-9]/g, '').slice(0, 3);
        state.grace = d ? Number(d) : 0;
        render();
      });
      graceEl.addEventListener('blur', function () { if (!state.grace) { state.grace = 0; graceEl.value = '0'; render(); } });
    }
    var methodEl = $('#lnMethod');
    if (methodEl) methodEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-method]'); if (!b) return;
      state.method = b.getAttribute('data-method');
      render();
    });
    var copyBtn = $('#lnCopyBtn');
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
