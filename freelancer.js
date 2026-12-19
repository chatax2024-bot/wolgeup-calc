/*!
 * 월급계산소 — 프리랜서 3.3% 실수령액 · 종합소득세 환급 계산기 (2026)
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인)
 *  - 3.3% 원천징수: 소득세 3%(소득세법 §127·§129) + 지방소득세 0.3%(지방세법 §103의13, 소득세의 10%)
 *  - 단순경비율: 국세청고시 제2026-14호(2025년 귀속 경비율, 2026.3.30. 고시)
 *    · 인적용역(업종코드 940***)은 2025년 귀속 수입금액 4천만원 이하 기본율, 초과분은 초과율
 *  - 기본공제: 본인·부양가족 1명당 150만원 / 표준세액공제 7만원
 *  - 종합소득세 기본세율: 소득세법 §55 (6%~45%, 8단계) + 개인지방소득세 10%
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FreelancerCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RATES = {
    year: 2026,
    incomeTaxRate: 0.03,
    localTaxRate: 0.003,
    localTaxOnIncome: 0.1,
    basicDeductionPerPerson: 1500000,
    standardTaxCredit: 70000,
    maxDependents: 10,
    excessThreshold: 40000000 // 인적용역(940***) 단순경비율 기본율 적용 한도(2025년 귀속)
  };

  /* 종합소득세 기본세율 (소득세법 제55조) */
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

  /* 2025년 귀속 단순경비율 — 국세청고시 제2026-14호(2026.3.30) 대표 업종 */
  var INDUSTRIES = [
    { key: 'it', name: 'IT·개발', label: '소프트웨어프리랜서', code: '940926', rate: 64.4, excess: 50.2, personal: true },
    { key: 'design', name: '디자인', label: '시각디자인', code: '749910', rate: 78.8, excess: null, personal: false },
    { key: 'writer', name: '작가·번역', label: '작가', code: '940100', rate: 58.7, excess: 42.2, personal: true },
    { key: 'lecturer', name: '강사·과외', label: '학원강사·과외교습자', code: '940903', rate: 61.7, excess: 46.4, personal: true },
    { key: 'delivery', name: '배달·퀵', label: '퀵서비스배달원', code: '940918', rate: 79.4, excess: 71.2, personal: true },
    { key: 'other', name: '기타 자영업', label: '기타자영업', code: '940909', rate: 64.1, excess: 49.7, personal: true }
  ];

  function floor10(n) { return Math.floor((Number(n) || 0) / 10) * 10; }
  function clampAmount(n) {
    n = Math.floor(Number(n) || 0);
    return Math.min(2000000000, Math.max(0, n));
  }

  function findIndustry(key) {
    for (var i = 0; i < INDUSTRIES.length; i++) if (INDUSTRIES[i].key === key) return INDUSTRIES[i];
    return INDUSTRIES[0];
  }

  function bracketFor(taxBase) {
    for (var i = 0; i < BRACKETS.length; i++) if (taxBase <= BRACKETS[i].upTo) return BRACKETS[i];
    return BRACKETS[BRACKETS.length - 1];
  }

  /* 3.3% 원천징수 (소득세 3% + 지방소득세 0.3%) */
  function withholding(gross) {
    gross = clampAmount(gross);
    var incomeTax = floor10(gross * RATES.incomeTaxRate);
    var localTax = floor10(incomeTax * RATES.localTaxOnIncome);
    var total = incomeTax + localTax;
    return { gross: gross, incomeTax: incomeTax, localTax: localTax, total: total, net: gross - total };
  }

  /* 실수령액 → 세전 금액 역산 (10원 단위로 보정) */
  function grossFromNet(net) {
    net = clampAmount(net);
    if (net === 0) return 0;
    var base = Math.round((net / (1 - RATES.incomeTaxRate - RATES.localTaxRate)) / 10) * 10;
    var best = base, bestDiff = Math.abs(withholding(base).net - net);
    for (var d = -40; d <= 40; d++) {
      var cand = base + d * 10;
      if (cand < 0) continue;
      var diff = Math.abs(withholding(cand).net - net);
      if (diff < bestDiff) { best = cand; bestDiff = diff; }
    }
    return best;
  }

  function expenseFor(income, industry) {
    income = clampAmount(income);
    var rate = industry.rate;
    var expense;
    if (industry.personal && industry.excess != null && income > RATES.excessThreshold) {
      expense = RATES.excessThreshold * rate / 100 + (income - RATES.excessThreshold) * industry.excess / 100;
    } else {
      expense = income * rate / 100;
    }
    return Math.floor(expense);
  }

  /* 연간 종합소득세 정산 시뮬레이션 */
  function calcAnnual(opts) {
    opts = opts || {};
    var income = clampAmount(opts.income);
    var industry = typeof opts.industry === 'string' ? findIndustry(opts.industry) : (opts.industry || INDUSTRIES[0]);
    var dependents = Math.min(RATES.maxDependents, Math.max(1, Math.floor(Number(opts.dependents) || 1)));
    var useStandardCredit = opts.standardCredit !== false;

    var expense = expenseFor(income, industry);
    var businessIncome = Math.max(0, income - expense);
    var basicDeduction = Math.min(businessIncome, dependents * RATES.basicDeductionPerPerson);
    var taxBase = Math.max(0, businessIncome - basicDeduction);
    var bracket = bracketFor(taxBase);
    var computedTax = taxBase > 0 ? Math.max(0, Math.floor(taxBase * bracket.rate - bracket.deduction)) : 0;
    var standardCredit = useStandardCredit ? Math.min(RATES.standardTaxCredit, computedTax) : 0;
    var determinedTax = computedTax - standardCredit; // 국세 결정세액
    var localIncomeTax = floor10(determinedTax * RATES.localTaxOnIncome);
    var totalDeterminedTax = determinedTax + localIncomeTax;
    var paid = withholding(income); // 기납부세액(3.3% 원천징수)
    var diff = paid.total - totalDeterminedTax; // >0 환급, <0 추가납부

    return {
      income: income,
      industry: industry,
      dependents: dependents,
      expenseRate: industry.rate,
      expense: expense,
      businessIncome: businessIncome,
      basicDeduction: basicDeduction,
      taxBase: taxBase,
      bracket: bracket,
      computedTax: computedTax,
      standardCredit: standardCredit,
      determinedTax: determinedTax,
      localIncomeTax: localIncomeTax,
      totalDeterminedTax: totalDeterminedTax,
      withheld: paid,
      diff: diff,
      isRefund: diff > 0,
      isDue: diff < 0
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

  var DEFAULT_STATE = { mode: 'gross', amount: 3300000, income: 40000000, industry: 'it', dependents: 1, standardCredit: true };
  var state = Object.assign({}, DEFAULT_STATE);
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  function won(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }

  function finish() {
    return {
      RATES: RATES,
      BRACKETS: BRACKETS,
      INDUSTRIES: INDUSTRIES,
      floor10: floor10,
      withholding: withholding,
      grossFromNet: grossFromNet,
      expenseFor: expenseFor,
      bracketFor: bracketFor,
      calcAnnual: calcAnnual,
      findIndustry: findIndustry,
      fmtKorean: fmtKorean
    };
  }

  function setNumInput(el, v) { if (el) el.value = won(v); }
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

  function syncMode() {
    $$('#flModeSwitch [data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === state.mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var isNet = state.mode === 'net';
    var label = $('#flAmountLabel'), unit = $('#flAmountUnit');
    if (label) label.innerHTML = isNet ? '실수령액 <small>통장에 들어온 금액</small>' : '세전 계약금액 <small>총 지급액</small>';
    if (unit) unit.textContent = isNet ? '실수령액' : '세전 금액';
    var rl = $('#flResLabel'); if (rl) rl.textContent = isNet ? '3.3% 역산 세전 금액' : '3.3% 공제 후 실수령액';
    $$('#flQuickChips [data-amount]').forEach(function (b) {
      var on = Number(b.getAttribute('data-amount')) === state.amount;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function renderWithholding() {
    syncMode();
    var r, mainValue;
    if (state.mode === 'net') {
      r = withholding(grossFromNet(state.amount));
      mainValue = r.gross;
    } else {
      r = withholding(state.amount);
      mainValue = r.net;
    }
    var netEl = $('#flNet'); if (netEl) { netEl.textContent = won(mainValue); fitNumber(netEl); }
    var grossEl = $('#flGross'); if (grossEl) grossEl.textContent = won(r.gross) + '원';
    var whEl = $('#flWithholding'); if (whEl) whEl.textContent = won(r.total) + '원';
    var agEl = $('#flAnnualGross'); if (agEl) agEl.textContent = won(r.gross * 12) + '원';
    var hint = $('#flAmountHint');
    if (hint) {
      hint.textContent = state.mode === 'net'
        ? '실수령 ' + won(r.net) + '원 → 세전 ' + won(r.gross) + '원 (원천징수 ' + won(r.total) + '원)'
        : '세전 ' + fmtKorean(r.gross) + ' → 실수령 ' + won(r.net) + '원 (원천징수 ' + won(r.total) + '원)';
    }
    var list = $('#flBreakdownList');
    if (list) {
      list.innerHTML =
        bkRow('dot-tax', '소득세 (3%)', '세전 금액 × 3%', r.incomeTax) +
        bkRow('dot-local', '지방소득세 (0.3%)', '소득세 × 10%', r.localTax) +
        bkRow('dot-emp', '원천징수 합계 (3.3%)', '소득세 + 지방소득세', r.total) +
        bkRow('dot-net', '실수령액', '세전 금액 − 원천징수 합계', r.net);
    }
  }

  function syncIndustry() {
    $$('#flIndustryChips [data-industry]').forEach(function (b) {
      var on = b.getAttribute('data-industry') === state.industry;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var ind = findIndustry(state.industry);
    var hint = $('#flIndustryHint');
    if (hint) {
      hint.textContent = ind.label + ' · 업종코드 ' + ind.code + ' · 단순경비율 ' + ind.rate + '%'
        + (ind.excess != null ? ' (연 4,000만원 초과분 ' + ind.excess + '%)' : '')
        + (ind.personal ? ' · 인적용역' : ' · 서비스업');
    }
  }

  function renderAnnual() {
    syncIndustry();
    var a = calcAnnual({ income: state.income, industry: state.industry, dependents: state.dependents, standardCredit: state.standardCredit });
    var absDiff = Math.abs(a.diff);
    var labelEl = $('#flAnnualLabel'), pill = $('#flAnnualPill'), diffEl = $('#flAnnualDiff');
    if (diffEl) { diffEl.textContent = won(absDiff); fitNumber(diffEl); }
    if (labelEl) labelEl.textContent = a.diff > 0 ? '예상 환급액' : (a.diff < 0 ? '예상 추가납부액' : '환급·추가납부 차액');
    if (pill) pill.textContent = a.diff > 0 ? '환급' : (a.diff < 0 ? '추가납부' : '차액 없음');

    var set = function (id, text) { var el = $(id); if (el) el.textContent = text; };
    set('#flAnnualWithheld', won(a.withheld.total) + '원');
    set('#flAnnualDetermined', won(a.totalDeterminedTax) + '원');
    set('#flAnnualBusinessIncome', won(a.businessIncome) + '원');
    set('#flAnnualTaxBase', won(a.taxBase) + '원');
    set('#flAnnualRate', a.taxBase > 0 ? Math.round(a.bracket.rate * 100) + '% 구간' : '세액 없음');
    set('#flDepValue', state.dependents + '명');

    var list = $('#flAnnualBreakdown');
    if (list) {
      var excessNote = (a.industry.personal && a.industry.excess != null && a.income > RATES.excessThreshold)
        ? '4천만원 이하 ' + a.industry.rate + '% + 초과분 ' + a.industry.excess + '%'
        : '수입 × ' + a.industry.rate + '% (' + a.industry.label + ')';
      list.innerHTML =
        bkRow('dot-nps', '연간 총수입 (세전)', '3.3% 원천징수 기준', a.income) +
        bkRow('dot-health', '필요경비 (단순경비율)', excessNote, a.expense, 'minus') +
        bkRow('dot-nps', '사업소득금액', '수입 − 필요경비', a.businessIncome) +
        bkRow('dot-health', '기본공제', '본인 포함 ' + a.dependents + '명 × 150만원', a.basicDeduction, 'minus') +
        bkRow('dot-emp', '과세표준', '사업소득금액 − 기본공제', a.taxBase) +
        bkRow('dot-tax', '산출세액', a.taxBase > 0 ? ('과세표준 × ' + Math.round(a.bracket.rate * 100) + '% − 누진공제 ' + won(a.bracket.deduction) + '원') : '과세표준 0원', a.computedTax) +
        bkRow('dot-health', '표준세액공제', '산출세액에서 공제 (최대 7만원)', a.standardCredit, 'minus') +
        bkRow('dot-tax', '결정세액 (국세)', '산출세액 − 세액공제', a.determinedTax) +
        bkRow('dot-local', '개인지방소득세', '결정세액 × 10%', a.localIncomeTax) +
        bkRow('dot-emp', '총 결정세액', '국세 + 지방소득세', a.totalDeterminedTax) +
        bkRow('dot-nps', '기납부세액 (3.3%)', '연간 총수입 × 3.3%', a.withheld.total, 'minus') +
        bkRow('dot-net', a.diff >= 0 ? '환급 예상액' : '추가납부 예상액', '기납부세액 − 총 결정세액', absDiff);
    }
  }

  function summary() {
    if (state.mode === 'net') {
      var rn = withholding(grossFromNet(state.amount));
      return '[2026 프리랜서 3.3%] 실수령 ' + won(rn.net) + '원 → 세전 ' + won(rn.gross) + '원\n'
        + '소득세(3%) ' + won(rn.incomeTax) + '원 · 지방소득세(0.3%) ' + won(rn.localTax) + '원 · 원천징수 ' + won(rn.total) + '원';
    }
    var r = withholding(state.amount);
    return '[2026 프리랜서 3.3%] 세전 ' + won(r.gross) + '원 → 실수령 ' + won(r.net) + '원\n'
      + '소득세(3%) ' + won(r.incomeTax) + '원 · 지방소득세(0.3%) ' + won(r.localTax) + '원 · 원천징수 ' + won(r.total) + '원';
  }

  function init() {
    setNumInput($('#flAmountInput'), state.amount);
    setNumInput($('#flAnnualIncome'), state.income);

    $$('#flModeSwitch [data-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        var mode = b.getAttribute('data-mode');
        if (mode === state.mode) return;
        state.mode = mode;
        setNumInput($('#flAmountInput'), state.amount);
        renderWithholding();
      });
    });

    var amtEl = $('#flAmountInput');
    bindAmount(amtEl, 12, function (num) { state.amount = num; renderWithholding(); });
    if (amtEl) amtEl.addEventListener('blur', function () { if (!amtEl.value) { amtEl.value = '0'; } });

    var chips = $('#flQuickChips');
    if (chips) chips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-amount]'); if (!b) return;
      state.amount = Number(b.getAttribute('data-amount'));
      setNumInput(amtEl, state.amount); renderWithholding();
    });

    var copyBtn = $('#flCopyBtn');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      copyText(summary() + '\n' + location.href).then(function () { toast('결과를 복사했어요'); })
        .catch(function () { toast('복사가 안 됐어요. 결과를 길게 눌러 복사해 주세요'); });
    });
    var shareBtn = $('#flShareBtn');
    if (shareBtn) shareBtn.addEventListener('click', function () {
      var data = { title: '프리랜서 3.3% 실수령액 계산기 — 월급계산소', text: summary(), url: location.href };
      if (navigator.share) navigator.share(data).catch(function () {});
      else copyText(location.href).then(function () { toast('링크를 복사했어요'); }).catch(function () {});
    });

    var incomeEl = $('#flAnnualIncome');
    bindAmount(incomeEl, 11, function (num) { state.income = num; renderAnnual(); });
    if (incomeEl) incomeEl.addEventListener('blur', function () { if (!incomeEl.value) incomeEl.value = '0'; });

    var indChips = $('#flIndustryChips');
    if (indChips) indChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-industry]'); if (!b) return;
      state.industry = b.getAttribute('data-industry'); renderAnnual();
    });

    var depMinus = $('#flDepMinus'), depPlus = $('#flDepPlus');
    if (depMinus) depMinus.addEventListener('click', function () { state.dependents = Math.max(1, state.dependents - 1); renderAnnual(); });
    if (depPlus) depPlus.addEventListener('click', function () { state.dependents = Math.min(RATES.maxDependents, state.dependents + 1); renderAnnual(); });

    var std = $('#flStdCredit');
    if (std) std.addEventListener('change', function () { state.standardCredit = std.checked; renderAnnual(); });

    renderWithholding();
    renderAnnual();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return finish();
});
