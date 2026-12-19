/*!
 * 월급계산소 — 부가가치세(VAT) 10% 간편 계산기
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인)
 *  - 부가가치세법 제30조: 세율 10%
 *  - 공급가액 → 부가세 = 공급가액 × 10%, 합계(공급대가) = 공급가액 + 부가세
 *  - 합계금액(부가세 포함) → 공급가액 = 합계 ÷ 1.1, 부가세 = 합계 − 공급가액
 *  - 원 단위 반올림. 일반과세자·세금계산서 기준이며, 간이과세자는 별도 과세표준·부가가치율 적용.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VatCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_RATE = 0.1;

  function calcVat(opts) {
    opts = opts || {};
    var rate = opts.rate == null ? DEFAULT_RATE : Math.min(1, Math.max(0, Number(opts.rate) || 0));
    var amount = Math.max(0, Math.round(Number(opts.amount) || 0));
    var mode = opts.mode === 'reverse' ? 'reverse' : 'add';
    var supply, vat, total;
    if (mode === 'add') {
      supply = amount;
      vat = Math.round(supply * rate);
      total = supply + vat;
    } else {
      total = amount;
      supply = Math.round(total / (1 + rate));
      vat = total - supply;
    }
    return { mode: mode, rate: rate, amount: amount, supply: supply, vat: vat, total: total };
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

  var state = { mode: 'add', amount: 1000000 };
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  function won(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
  function fitNumber(el) { if (el) el.classList.toggle('is-compact', el.textContent.trim().length >= 12); }

  function finish() {
    return { DEFAULT_RATE: DEFAULT_RATE, calcVat: calcVat, fmtKorean: fmtKorean };
  }

  function bkRow(dot, name, note, amount) {
    return '<li class="bk-row"><span class="bk-dot ' + dot + '"></span>'
      + '<div class="bk-main"><span class="bk-name">' + name + '</span>'
      + (note ? '<span class="bk-note">' + note + '</span>' : '') + '</div>'
      + '<span class="bk-amt">' + won(amount) + '<small>원</small></span></li>';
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

  function render() {
    var r = calcVat({ mode: state.mode, amount: state.amount });
    lastResult = r;
    var set = function (id, text) { var el = $(id); if (el) el.textContent = text; };
    var bigVal = state.mode === 'add' ? r.total : r.supply;
    set('#vtResLabel', state.mode === 'add' ? '합계금액 (공급대가 · 부가세 포함)' : '공급가액 (부가세 제외)');
    var bigEl = $('#vtBig'); if (bigEl) { bigEl.textContent = won(bigVal); fitNumber(bigEl); }
    set('#vtPill', '부가세 10%');
    set('#vtSupply', won(r.supply) + '원');
    set('#vtVat', won(r.vat) + '원');
    set('#vtTotal', won(r.total) + '원');
    set('#vtSupply2', won(r.supply) + '원');
    set('#vtRatePill', state.mode === 'add' ? '공급가액 → 부가세 더하기' : '합계금액 → 부가세 역산');
    set('#vtAmountLabel', state.mode === 'add' ? '공급가액 (부가세 별도)' : '합계금액 (부가세 포함)');
    set('#vtAmountHint', state.mode === 'add' ? '세금계산서의 공급가액을 넣으면 부가세와 합계를 계산해요' : '카드매출·영수증의 부가세 포함 금액을 넣으면 공급가액과 부가세를 역산해요');

    $$('#vtMode [data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === state.mode;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#vtAmountChips [data-amount]').forEach(function (b) {
      var on = Number(b.getAttribute('data-amount')) === state.amount;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var amtEl = $('#vtAmount'); if (amtEl && document.activeElement !== amtEl) amtEl.value = won(state.amount);

    var list = $('#vtBreakdownList');
    if (list) {
      list.innerHTML =
        bkRow('dot-nps', '공급가액', '부가세 제외 금액', r.supply) +
        bkRow('dot-tax', '부가가치세', '공급가액 × 10%', r.vat) +
        bkRow('dot-net', '합계금액 (공급대가)', '공급가액 + 부가세', r.total);
    }

    // 참고 표 (공급가액 기준)
    var tbody = $('#vtTableBody');
    if (tbody) {
      tbody.innerHTML = [1000000, 5000000, 10000000, 50000000, 100000000].map(function (s) {
        var x = calcVat({ mode: 'add', amount: s });
        return '<tr><td>' + won(s) + '원</td><td>' + won(x.vat) + '원</td><td><strong>' + won(x.total) + '원</strong></td></tr>';
      }).join('');
    }
  }

  function summary() {
    var r = lastResult; if (!r) return '';
    return '[부가가치세 10%] 공급가액 ' + won(r.supply) + '원 · 부가세 ' + won(r.vat) + '원 · 합계 ' + won(r.total) + '원';
  }

  function init() {
    var amtEl = $('#vtAmount');
    if (amtEl) {
      amtEl.value = won(state.amount);
      amtEl.addEventListener('input', function () {
        var d = amtEl.value.replace(/[^0-9]/g, '').slice(0, 13);
        state.amount = d ? Number(d) : 0;
        amtEl.value = d ? won(state.amount) : '';
        render();
      });
      amtEl.addEventListener('blur', function () { if (!amtEl.value) amtEl.value = '0'; });
    }
    var modeEl = $('#vtMode');
    if (modeEl) modeEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-mode]'); if (!b) return;
      state.mode = b.getAttribute('data-mode');
      render();
    });
    var chips = $('#vtAmountChips');
    if (chips) chips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-amount]'); if (!b) return;
      state.amount = Number(b.getAttribute('data-amount'));
      if (amtEl) amtEl.value = won(state.amount);
      render();
    });
    var copyBtn = $('#vtCopyBtn');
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
