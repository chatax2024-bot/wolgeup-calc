/*!
 * 월급계산소 — 퍼센트(%) · 할인율 · 증감률 계산기 (13호)
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 4가지 모드
 *  1) of       : A의 B%는 얼마?  → A × B ÷ 100
 *  2) ratio    : A는 B의 몇 %?   → A ÷ B × 100
 *  3) change   : A → B 증감률     → (B − A) ÷ |A| × 100
 *  4) discount : 정가 A에서 B% 할인 → 할인액 A × B ÷ 100, 최종가 A − 할인액
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PercentCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MODES = ['of', 'ratio', 'change', 'discount'];

  function calcPercent(opts) {
    opts = opts || {};
    var mode = MODES.indexOf(opts.mode) >= 0 ? opts.mode : 'of';
    var a = Number(opts.a);
    var b = Number(opts.b);
    if (!isFinite(a)) a = 0;
    if (!isFinite(b)) b = 0;

    if (mode === 'of') {
      var value = a * b / 100;
      return { mode: mode, a: a, b: b, value: value, result: value };
    }
    if (mode === 'ratio') {
      var rate = b === 0 ? null : (a / b) * 100;
      return { mode: mode, a: a, b: b, rate: rate, result: rate };
    }
    if (mode === 'change') {
      var diff = b - a;
      var changeRate = a === 0 ? null : ((b - a) / Math.abs(a)) * 100;
      var direction = diff > 0 ? 'up' : (diff < 0 ? 'down' : 'same');
      return { mode: mode, a: a, b: b, diff: diff, rate: changeRate, direction: direction, result: changeRate };
    }
    var discount = a * b / 100;
    var finalPrice = a - discount;
    return { mode: mode, a: a, b: b, discount: discount, final: finalPrice, rate: b, result: finalPrice };
  }

  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  function fmtNum(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    var r = Math.round(Number(n) * 100) / 100;
    return r.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  }

  function fmtSigned(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    var r = Math.round(Number(n) * 100) / 100;
    var s = Math.abs(r).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
    if (r > 0) return '+' + s;
    if (r < 0) return '−' + s;
    return '0';
  }

  /* ── 브라우저 UI ─────────────────────────────────────────────────────────── */
  if (typeof document === 'undefined') return finish();

  var DEFAULTS = {
    of: { a: 200000, b: 15 },
    ratio: { a: 30000, b: 200000 },
    change: { a: 100000, b: 125000 },
    discount: { a: 100000, b: 20 }
  };
  var META = {
    of: { aLabel: '기준값 A', aUnit: '원', bLabel: '퍼센트 B', bUnit: '%', hint: '기준값 A의 B%만큼이 얼마인지 계산해요', bChips: true },
    ratio: { aLabel: '비교하는 값 A', aUnit: '원', bLabel: '기준이 되는 값 B', bUnit: '원', hint: 'A가 B의 몇 퍼센트인지 계산해요', bChips: false },
    change: { aLabel: '이전 값 A', aUnit: '원', bLabel: '이후 값 B', bUnit: '원', hint: '이전 값에서 이후 값으로 늘었는지 줄었는지 계산해요', bChips: false },
    discount: { aLabel: '정가 (원가) A', aUnit: '원', bLabel: '할인율 B', bUnit: '%', hint: '정가에서 할인율을 뺀 최종 결제 금액을 계산해요', bChips: true }
  };

  var state = { mode: 'of', a: DEFAULTS.of.a, b: DEFAULTS.of.b, saved: {} };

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

  function parseNum(v) {
    var s = String(v == null ? '' : v).replace(/[^0-9.\-]/g, '');
    if (s === '' || s === '-' || s === '.') return 0;
    var n = Number(s);
    return isFinite(n) ? n : 0;
  }

  var lastSummary = '';
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }

  function render() {
    var meta = META[state.mode];

    $$('#pcMode [data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === state.mode;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    setText('#pcALabel', meta.aLabel);
    setText('#pcBLabel', meta.bLabel);
    setText('#pcAUnit', meta.aUnit);
    setText('#pcBUnit', meta.bUnit);
    setText('#pcHint', meta.hint);

    var aEl = $('#pcA'), bEl = $('#pcB');
    if (aEl && document.activeElement !== aEl) aEl.value = String(state.a);
    if (bEl && document.activeElement !== bEl) bEl.value = String(state.b);

    var chipsWrap = $('#pcChips');
    if (chipsWrap) {
      chipsWrap.hidden = !meta.bChips;
      $$('[data-b]', chipsWrap).forEach(function (btn) {
        var on = Number(btn.getAttribute('data-b')) === state.b;
        btn.classList.toggle('is-active', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }

    var r = calcPercent({ mode: state.mode, a: state.a, b: state.b });
    var bigEl = $('#pcBig');
    var list = $('#pcBreakdownList');
    var bigText = '—', bigUnit = '원', resLabel = '', pill = '';
    var q1 = '', q2 = '', q3 = '', q1l = '', q2l = '', q3l = '';
    var rows = '';

    if (state.mode === 'of') {
      resLabel = 'A의 B%는 얼마?'; pill = fmtNum(r.b) + '% × A'; bigText = fmtNum(r.value); bigUnit = '원';
      q1l = '계산식'; q1 = won(r.a) + ' × ' + fmtNum(r.b) + '%';
      q2l = '기준값 A'; q2 = won(r.a) + '원';
      q3l = '퍼센트 B'; q3 = fmtNum(r.b) + '%';
      rows = bkRow('dot-nps', '기준값 A', 'B%를 구할 기준 금액', won(r.a) + '<small>원</small>') +
        bkRow('dot-emp', '퍼센트 B', '기준값에 곱할 비율', fmtNum(r.b) + '<small>%</small>') +
        bkRow('dot-net', '결과', 'A × B ÷ 100', fmtNum(r.value) + '<small>원</small>');
      lastSummary = '[퍼센트] ' + won(r.a) + '원의 ' + fmtNum(r.b) + '% = ' + fmtNum(r.value) + '원';
    } else if (state.mode === 'ratio') {
      resLabel = 'A는 B의 몇 %?'; pill = '비율 계산'; bigText = fmtNum(r.rate); bigUnit = '%';
      q1l = '비교하는 값 A'; q1 = won(r.a) + '원';
      q2l = '기준이 되는 값 B'; q2 = won(r.b) + '원';
      q3l = 'B를 100%로 보면'; q3 = '100%';
      rows = bkRow('dot-nps', '비교하는 값 A', '몇 %인지 구할 값', won(r.a) + '<small>원</small>') +
        bkRow('dot-emp', '기준이 되는 값 B', '100%로 보는 기준', won(r.b) + '<small>원</small>') +
        bkRow('dot-net', '비율', r.rate === null ? 'B가 0이라 계산할 수 없어요' : 'A ÷ B × 100', fmtNum(r.rate) + '<small>%</small>');
      lastSummary = '[퍼센트] ' + won(r.a) + '원은 ' + won(r.b) + '원의 ' + fmtNum(r.rate) + '%';
    } else if (state.mode === 'change') {
      var dirLabel = r.rate === null ? '계산 불가' : (r.direction === 'up' ? '증가' : (r.direction === 'down' ? '감소' : '변동 없음'));
      resLabel = 'A → B 증감률'; pill = dirLabel;
      bigText = r.rate === null ? '—' : fmtNum(Math.abs(r.rate)); bigUnit = r.rate === null ? '' : '%';
      q1l = '증감액'; q1 = fmtSigned(r.diff) + '원';
      q2l = '이전 값 A'; q2 = won(r.a) + '원';
      q3l = '이후 값 B'; q3 = won(r.b) + '원';
      rows = bkRow('dot-nps', '이전 값 A', '변경 전 금액', won(r.a) + '<small>원</small>') +
        bkRow('dot-emp', '이후 값 B', '변경 후 금액', won(r.b) + '<small>원</small>') +
        bkRow('dot-health', '증감액', 'B − A', fmtSigned(r.diff) + '<small>원</small>') +
        bkRow('dot-net', '증감률', r.rate === null ? 'A가 0이라 계산할 수 없어요' : '(B − A) ÷ |A| × 100', (r.rate === null ? '—' : fmtSigned(r.rate) + '<small>%</small>'));
      lastSummary = '[증감률] ' + won(r.a) + '원 → ' + won(r.b) + '원 = ' + fmtSigned(r.rate) + '% (' + dirLabel + ')';
    } else {
      resLabel = '할인 후 최종 가격'; pill = fmtNum(r.b) + '% 할인'; bigText = fmtNum(r.final); bigUnit = '원';
      q1l = '할인 금액'; q1 = won(r.discount) + '원';
      q2l = '정가'; q2 = won(r.a) + '원';
      q3l = '할인율'; q3 = fmtNum(r.b) + '%';
      rows = bkRow('dot-nps', '정가 (원가)', '할인 전 금액', won(r.a) + '<small>원</small>') +
        bkRow('dot-emp', '할인율', '정가에서 빼는 비율', fmtNum(r.b) + '<small>%</small>') +
        bkRow('dot-tax', '할인 금액', '정가 × 할인율 ÷ 100', won(r.discount) + '<small>원</small>') +
        bkRow('dot-net', '최종 가격', '정가 − 할인 금액', fmtNum(r.final) + '<small>원</small>');
      lastSummary = '[할인] 정가 ' + won(r.a) + '원에서 ' + fmtNum(r.b) + '% 할인 → ' + fmtNum(r.final) + '원 (할인 ' + won(r.discount) + '원)';
    }

    setText('#pcResLabel', resLabel);
    setText('#pcPill', pill);
    if (bigEl) { bigEl.textContent = bigText; fitNumber(bigEl); }
    setText('#pcBigUnit', bigUnit);
    setText('#pcQ1Label', q1l); setText('#pcQ1', q1);
    setText('#pcQ2Label', q2l); setText('#pcQ2', q2);
    setText('#pcQ3Label', q3l); setText('#pcQ3', q3);
    if (list) list.innerHTML = rows;
  }

  function loadMode(mode) {
    if (MODES.indexOf(mode) < 0) return;
    state.saved[state.mode] = { a: state.a, b: state.b };
    state.mode = mode;
    var v = state.saved[mode] || DEFAULTS[mode];
    state.a = v.a; state.b = v.b;
    render();
  }

  function init() {
    var modeEl = $('#pcMode');
    if (modeEl) modeEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-mode]'); if (!b) return;
      loadMode(b.getAttribute('data-mode'));
    });
    var aEl = $('#pcA'), bEl = $('#pcB');
    if (aEl) aEl.addEventListener('input', function () { state.a = parseNum(aEl.value); render(); });
    if (bEl) bEl.addEventListener('input', function () { state.b = parseNum(bEl.value); render(); });
    var chips = $('#pcChips');
    if (chips) chips.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-b]'); if (!btn) return;
      state.b = Number(btn.getAttribute('data-b'));
      if (bEl) bEl.value = String(state.b);
      render();
    });
    var copyBtn = $('#pcCopyBtn');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      copyText(lastSummary + '\n' + location.href).then(function () { toast('결과를 복사했어요'); })
        .catch(function () { toast('복사가 안 됐어요. 결과를 길게 눌러 복사해 주세요'); });
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return finish();

  function finish() {
    return {
      MODES: MODES,
      calcPercent: calcPercent,
      round2: round2,
      fmtNum: fmtNum,
      fmtSigned: fmtSigned
    };
  }
});
