/*!
 * 월급계산소 — 2026 증여세 간편 계산기
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인, 상속세 및 증여세법 시행 2026. 1. 2.)
 *  - 증여재산공제(§53, 10년 합산): 배우자 6억 / 직계존속→성인 5천만·미성년 2천만 / 직계비속 5천만 / 기타친족 1천만
 *  - 혼인·출산 증여재산공제(§53의2): 직계존속으로부터 혼인일 전후 2년·출생(입양)일부터 2년 이내 1억원 추가(합쳐 1억)
 *  - 10년 내 동일인 증여재산가액 합계가 1천만원 이상이면 합산(§47②)
 *  - 과세표준 = 과세가액 − 공제, 50만원 미만은 과세최저한으로 과세하지 않음(§55②)
 *  - 세율(§56, §26 준용): 10% ~ 50% 누진 / 기한 내 신고 시 산출세액의 3% 신고세액공제(§69)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GiftTaxCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RATES = {
    year: 2026,
    minTaxBase: 500000,          // 과세최저한: 과세표준 50만원 미만은 과세하지 않음
    filingCreditRate: 0.03,      // 신고세액공제 3% (법 제67조·제68조 신고기한 내 신고)
    marriageBirthDeduction: 100000000,
    aggregationMin: 10000000     // 10년 내 동일인 증여재산가액 합계 1천만원 이상이면 합산
  };

  var RELATIONS = {
    'spouse': { key: 'spouse', label: '배우자', deduction: 600000000, allowMarriage: false },
    'parent-adult': { key: 'parent-adult', label: '직계존속 → 성인 자녀', deduction: 50000000, allowMarriage: true },
    'parent-minor': { key: 'parent-minor', label: '직계존속 → 미성년 자녀', deduction: 20000000, allowMarriage: true },
    'child-parent': { key: 'child-parent', label: '직계비속 → 직계존속', deduction: 50000000, allowMarriage: false },
    'relative': { key: 'relative', label: '기타 친족 (4촌 이내 혈족·3촌 이내 인척)', deduction: 10000000, allowMarriage: false },
    'other': { key: 'other', label: '기타 (공제 없음)', deduction: 0, allowMarriage: false }
  };

  /* 증여세 세율 (상속세 및 증여세법 §56 → §26 준용) */
  var BRACKETS = [
    { upTo: 100000000, rate: 0.10, deduction: 0 },
    { upTo: 500000000, rate: 0.20, deduction: 10000000 },
    { upTo: 1000000000, rate: 0.30, deduction: 60000000 },
    { upTo: 3000000000, rate: 0.40, deduction: 160000000 },
    { upTo: Infinity, rate: 0.50, deduction: 460000000 }
  ];

  function clampAmount(n) {
    n = Math.floor(Number(n) || 0);
    return Math.min(10000000000, Math.max(0, n)); // 최대 100억원
  }
  function findRelation(key) { return RELATIONS[key] || RELATIONS['parent-adult']; }
  function bracketFor(taxBase) {
    for (var i = 0; i < BRACKETS.length; i++) if (taxBase <= BRACKETS[i].upTo) return BRACKETS[i];
    return BRACKETS[BRACKETS.length - 1];
  }

  /* 간편 증여세 계산
   * priorGift: 10년 내 동일인으로부터 증여받은 재산가액 합계.
   *   - 1천만원 이상이면 과세가액에 합산
   *   - 이전 증여에 기본공제를 먼저 쓴 것으로 보고 잔여 한도만 공제 (기납부세액공제·감정평가수수료는 미반영)
   */
  function calcGiftTax(opts) {
    opts = opts || {};
    var giftAmount = clampAmount(opts.giftAmount);
    var relation = typeof opts.relation === 'object' && opts.relation ? opts.relation : findRelation(opts.relation);
    var priorGift = clampAmount(opts.priorGift);
    var marriage = !!opts.marriage && relation.allowMarriage;
    var filingCredit = opts.filingCredit !== false;

    var aggregated = priorGift >= RATES.aggregationMin ? priorGift : 0;
    var taxableValue = giftAmount + aggregated;

    var baseUsed = Math.min(relation.deduction, priorGift);
    var remainingBase = Math.max(0, relation.deduction - baseUsed);
    var remainingMarriage = marriage ? RATES.marriageBirthDeduction : 0;

    var baseDeduction = Math.min(taxableValue, remainingBase);
    var marriageDeduction = Math.min(taxableValue - baseDeduction, remainingMarriage);
    var deduction = baseDeduction + marriageDeduction;

    var taxBaseRaw = Math.max(0, taxableValue - deduction);
    var minTaxApplied = taxBaseRaw > 0 && taxBaseRaw < RATES.minTaxBase;
    var taxable = minTaxApplied ? 0 : taxBaseRaw;
    var bracket = bracketFor(taxBaseRaw);
    var computedTax = taxable > 0 ? Math.max(0, Math.floor(taxable * bracket.rate - bracket.deduction)) : 0;
    var filingDiscount = filingCredit ? Math.floor(computedTax * RATES.filingCreditRate) : 0;
    var taxDue = computedTax - filingDiscount;

    return {
      giftAmount: giftAmount,
      relationKey: relation.key,
      relation: relation,
      priorGift: priorGift,
      aggregated: aggregated,
      taxableValue: taxableValue,
      marriage: marriage,
      filingCredit: filingCredit,
      baseLimit: relation.deduction,
      baseUsed: baseUsed,
      remainingBase: remainingBase,
      remainingMarriage: remainingMarriage,
      baseDeduction: baseDeduction,
      marriageDeduction: marriageDeduction,
      deduction: deduction,
      taxBaseRaw: taxBaseRaw,
      minTaxApplied: minTaxApplied,
      taxable: taxable,
      bracket: bracket,
      computedTax: computedTax,
      filingDiscount: filingDiscount,
      taxDue: taxDue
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

  var DEFAULT_STATE = { amount: 100000000, relation: 'parent-adult', prior: 0, marriage: false, filingCredit: true };
  var state = Object.assign({}, DEFAULT_STATE);
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  function won(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }

  function finish() {
    return {
      RATES: RATES,
      RELATIONS: RELATIONS,
      BRACKETS: BRACKETS,
      findRelation: findRelation,
      bracketFor: bracketFor,
      calcGiftTax: calcGiftTax,
      fmtKorean: fmtKorean
    };
  }

  function bindAmount(el, maxLen, onChange) {
    if (!el) return;
    el.addEventListener('input', function () {
      var digits = el.value.replace(/[^0-9]/g, '').slice(0, maxLen);
      var num = digits ? Number(digits) : 0;
      el.value = digits ? won(num) : '';
      onChange(num);
    });
    el.addEventListener('blur', function () { if (!el.value) el.value = '0'; });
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

  function syncMarriageToggle() {
    var rel = findRelation(state.relation);
    var cb = $('#gtMarriage'), row = $('#gtMarriageRow');
    if (!rel.allowMarriage) { state.marriage = false; if (cb) cb.checked = false; }
    if (cb) cb.disabled = !rel.allowMarriage;
    if (row) row.classList.toggle('is-disabled', !rel.allowMarriage);
  }

  function render() {
    syncMarriageToggle();
    var rel = findRelation(state.relation);
    var a = calcGiftTax({ giftAmount: state.amount, relation: rel, priorGift: state.prior, marriage: state.marriage, filingCredit: state.filingCredit });
    lastResult = a;

    var dueEl = $('#gtTaxDue');
    if (dueEl) { dueEl.textContent = won(a.taxDue); fitNumber(dueEl); }
    var pill = $('#gtPill');
    if (pill) {
      if (a.taxDue === 0) pill.textContent = a.minTaxApplied ? '과세최저한(50만원 미만) · 세금 없음' : '공제 한도 이내 · 낼 세금 없음';
      else pill.textContent = a.filingCredit ? '기한 내 신고 3% 공제 반영' : '신고세액공제 미반영';
      pill.classList.toggle('result-pill--warn', false);
    }
    var set = function (id, text) { var el = $(id); if (el) el.textContent = text; };
    set('#gtTaxBase', won(a.taxBaseRaw) + '원');
    set('#gtDeduction', won(a.deduction) + '원');
    set('#gtRateLabel', a.taxBaseRaw > 0 ? Math.round(a.bracket.rate * 100) + '%' : '—');
    set('#gtComputedTax', won(a.computedTax) + '원');
    set('#gtFilingDiscount', won(a.filingDiscount) + '원');

    var hint = $('#gtRelationHint');
    if (hint) {
      var parts = [rel.label, rel.deduction > 0 ? '10년 합산 공제 ' + fmtKorean(rel.deduction) : '증여재산공제 없음'];
      if (a.marriage) parts.push('혼인·출산 공제 1억원 추가');
      if (a.priorGift > 0) parts.push('이전 증여로 기본공제 ' + won(a.baseUsed) + '원 사용 가정');
      hint.textContent = parts.join(' · ');
    }
    var mHint = $('#gtMarriageHint');
    if (mHint) mHint.textContent = rel.allowMarriage ? '혼인신고일 전후 2년·출생(입양)일부터 2년 이내 1억원 추가 (기본공제와 별도, 평생 1억)' : '직계존속이 자녀에게 증여할 때만 적용할 수 있어요';

    var list = $('#gtBreakdownList');
    if (list) {
      var rows = '';
      rows += bkRow('dot-nps', '증여재산가액', '이번에 증여받는 재산의 시가', a.giftAmount);
      rows += bkRow('dot-nps', '10년 내 동일인 합산 증여액', a.priorGift >= RATES.aggregationMin ? '1천만원 이상 → 과세가액에 합산' : (a.priorGift > 0 ? '1천만원 미만 → 합산 제외' : '없음'), a.aggregated);
      rows += bkRow('dot-emp', '증여세 과세가액', '증여재산가액 + 합산 증여액', a.taxableValue);
      rows += bkRow('dot-health', '증여재산공제 (관계별)', rel.label + ' · 잔여 한도 ' + won(a.remainingBase) + '원', a.baseDeduction, 'minus');
      if (a.marriage) rows += bkRow('dot-health', '혼인·출산 증여재산공제', '직계존속 증여 · 1억원 한도', a.marriageDeduction, 'minus');
      rows += bkRow('dot-emp', '과세표준', a.minTaxApplied ? '과세가액 − 공제 · 50만원 미만(과세최저한)' : '과세가액 − 공제', a.taxBaseRaw);
      rows += bkRow('dot-tax', '산출세액', a.taxBaseRaw > 0 ? ('과세표준 × ' + Math.round(a.bracket.rate * 100) + '% − 누진공제 ' + won(a.bracket.deduction) + '원') : '과세표준 0원', a.computedTax);
      rows += bkRow('dot-health', '신고세액공제 (3%)', a.filingCredit ? '신고기한 내 신고 시 산출세액 × 3%' : '미적용', a.filingDiscount, 'minus');
      rows += bkRow('dot-net', '납부할 세액', '산출세액 − 신고세액공제', a.taxDue);
      list.innerHTML = rows;
    }
  }

  function summary() {
    var a = lastResult; if (!a) return '';
    return '[2026 증여세 간편 계산]\n'
      + '증여재산가액 ' + won(a.giftAmount) + '원 · ' + a.relation.label + '\n'
      + '공제 ' + won(a.deduction) + '원 · 과세표준 ' + won(a.taxBaseRaw) + '원\n'
      + '납부할 증여세 ' + won(a.taxDue) + '원' + (a.filingCredit && a.computedTax > 0 ? ' (신고세액공제 3% 반영)' : '');
  }

  function init() {
    var amtEl = $('#gtAmount');
    if (amtEl) { amtEl.value = won(state.amount); bindAmount(amtEl, 11, function (n) { state.amount = n; render(); }); }
    var priorEl = $('#gtPrior');
    if (priorEl) { priorEl.value = won(state.prior); bindAmount(priorEl, 11, function (n) { state.prior = n; render(); }); }

    var chips = $('#gtQuickChips');
    if (chips) chips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-amount]'); if (!b) return;
      state.amount = Number(b.getAttribute('data-amount'));
      if (amtEl) amtEl.value = won(state.amount);
      $$('#gtQuickChips [data-amount]').forEach(function (x) {
        var on = Number(x.getAttribute('data-amount')) === state.amount;
        x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      render();
    });

    var relSel = $('#gtRelation');
    if (relSel) {
      relSel.value = state.relation;
      relSel.addEventListener('change', function () { state.relation = relSel.value; render(); });
    }
    var mCb = $('#gtMarriage');
    if (mCb) mCb.addEventListener('change', function () { state.marriage = mCb.checked; render(); });
    var fCb = $('#gtFilingCredit');
    if (fCb) { fCb.checked = state.filingCredit; fCb.addEventListener('change', function () { state.filingCredit = fCb.checked; render(); }); }

    var copyBtn = $('#gtCopyBtn');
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
