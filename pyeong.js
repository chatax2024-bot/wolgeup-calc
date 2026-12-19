/*!
 * 월급계산소 — 평수 ↔ 제곱미터(㎡) 면적 · 단위 환산기 (14호)
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인)
 *  - 1평 = 6자 × 6자 = (6 × 10/33 m)² = 400/121㎡ ≈ 3.305785㎡
 *  - 1㎡ = 121/400평 = 0.3025평 (정확)
 *  - 가로 × 세로 길이(m) → 면적(㎡) = 가로 × 세로, 평 = ㎡ × 0.3025
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PyeongCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SQM_PER_PYEONG = 400 / 121;   // 3.3057851239669422
  var PYEONG_PER_SQM = 0.3025;      // 121 / 400 (정확)

  function pyeongToSqm(p) { return (Number(p) || 0) * SQM_PER_PYEONG; }
  function sqmToPyeong(m) { return (Number(m) || 0) * PYEONG_PER_SQM; }

  function calcRect(width, height, unit) {
    var w = Number(width), h = Number(height);
    if (!isFinite(w)) w = 0;
    if (!isFinite(h)) h = 0;
    var div = unit === 'cm' ? 100 : 1;
    var widthM = w / div, heightM = h / div;
    var sqm = widthM * heightM;
    return {
      width: w, height: h, unit: unit === 'cm' ? 'cm' : 'm',
      widthM: widthM, heightM: heightM,
      sqm: sqm,
      pyeong: sqmToPyeong(sqm)
    };
  }

  function round2(n) { return Math.round(((Number(n) || 0) + 1e-9) * 100) / 100; }

  function fmtArea(n) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    var r = Math.round((Number(n) + 1e-9) * 100) / 100;
    return r.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  }

  function fmtPlain(n) {
    if (n === null || n === undefined || !isFinite(n)) return '';
    var r = Math.round(Number(n) * 10000) / 10000;
    return String(r);
  }

  var SQM_QUICK = [59, 74, 84, 99, 101, 114, 130];
  var PYEONG_QUICK = [10, 15, 20, 25, 30, 34, 40];

  /* ── 브라우저 UI ─────────────────────────────────────────────────────────── */
  if (typeof document === 'undefined') return finish();

  var state = {
    source: 'pyeong',
    pyeong: 25,
    sqm: pyeongToSqm(25),
    width: 5,
    height: 4,
    unit: 'm'
  };

  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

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
    var s = String(v == null ? '' : v).replace(/[^0-9.]/g, '');
    var parts = s.split('.');
    if (parts.length > 2) s = parts[0] + '.' + parts.slice(1).join('');
    return s === '' || s === '.' ? 0 : Number(s);
  }

  var lastSummary = '';
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }

  function render() {
    var r = calcRect(state.width, state.height, state.unit);
    var pyEl = $('#pyPyeong'), sqmEl = $('#pySqm');
    if (pyEl && document.activeElement !== pyEl) pyEl.value = fmtArea(state.pyeong);
    if (sqmEl && document.activeElement !== sqmEl) sqmEl.value = fmtArea(state.sqm);

    var big = $('#pyBig');
    if (state.source === 'pyeong') {
      setText('#pyResLabel', '평 → 제곱미터(㎡)');
      setText('#pyPill', '1평 = 3.305785㎡');
      if (big) { big.textContent = fmtArea(state.sqm); fitNumber(big); }
      setText('#pyBigUnit', '㎡');
    } else {
      setText('#pyResLabel', '제곱미터(㎡) → 평');
      setText('#pyPill', '1㎡ = 0.3025평');
      if (big) { big.textContent = fmtArea(state.pyeong); fitNumber(big); }
      setText('#pyBigUnit', '평');
    }

    setText('#pyQ1Label', '평'); setText('#pyQ1', fmtArea(state.pyeong) + '평');
    setText('#pyQ2Label', '제곱미터(㎡)'); setText('#pyQ2', fmtArea(state.sqm) + '㎡');
    setText('#pyQ3Label', '가로×세로 면적'); setText('#pyQ3', fmtArea(r.pyeong) + '평');

    setText('#pySum1Label', '가로×세로 면적'); setText('#pySum1', fmtArea(r.sqm) + '㎡');
    setText('#pySum2Label', '평수'); setText('#pySum2', fmtArea(r.pyeong) + '평');
    setText('#pyRectSqm', fmtArea(r.sqm) + '㎡');
    setText('#pyRectPyeong', fmtArea(r.pyeong) + '평');
    setText('#pyWidthUnit', r.unit);
    setText('#pyHeightUnit', r.unit);
    var rectHint = $('#pyRectHint');
    if (rectHint) rectHint.textContent = fmtArea(r.widthM) + 'm × ' + fmtArea(r.heightM) + 'm = ' + fmtArea(r.sqm) + '㎡ · ' + fmtArea(r.pyeong) + '평';

    var list = $('#pyBreakdownList');
    if (list) {
      var pyeongRow = bkRow('dot-nps', '평 → ㎡', fmtArea(state.pyeong) + '평 × 3.305785', fmtArea(state.sqm) + '<small>㎡</small>');
      var sqmRow = bkRow('dot-net', '㎡ → 평', fmtArea(state.sqm) + '㎡ × 0.3025', fmtArea(state.pyeong) + '<small>평</small>');
      var rectRow = bkRow('dot-health', '가로 × 세로', fmtArea(r.widthM) + 'm × ' + fmtArea(r.heightM) + 'm = ' + fmtArea(r.sqm) + '㎡', fmtArea(r.pyeong) + '<small>평</small>');
      var baseRow = bkRow('dot-emp', '환산 기준', '1평 = 400/121㎡ ≈ 3.305785㎡ · 1㎡ = 0.3025평', '1<small>평</small> = 3.305785<small>㎡</small>');
      list.innerHTML = pyeongRow + sqmRow + rectRow + baseRow;
    }
    $$('#pyPyeongChips [data-p]').forEach(function (b) {
      var on = Number(b.getAttribute('data-p')) === state.pyeong;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('#pySqmChips [data-m2]').forEach(function (b) {
      var on = Math.abs(Number(b.getAttribute('data-m2')) - state.sqm) < 0.01;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    // 참고 표 본문
    var t1 = $('#pySqmTableBody');
    if (t1) t1.innerHTML = SQM_QUICK.map(function (m) {
      return '<tr><td>' + m + '㎡</td><td><strong>' + fmtArea(sqmToPyeong(m)) + '평</strong></td><td>' + m + ' × 0.3025</td></tr>';
    }).join('');
    var t2 = $('#pyPyeongTableBody');
    if (t2) t2.innerHTML = PYEONG_QUICK.map(function (p) {
      return '<tr><td>' + p + '평</td><td><strong>' + fmtArea(pyeongToSqm(p)) + '㎡</strong></td><td>' + p + ' × 3.305785</td></tr>';
    }).join('');

    lastSummary = '[평수 환산] ' + fmtArea(state.pyeong) + '평 = ' + fmtArea(state.sqm) + '㎡ · 가로×세로 ' + fmtArea(r.sqm) + '㎡ = ' + fmtArea(r.pyeong) + '평';
  }

  function init() {
    var pyEl = $('#pyPyeong'), sqmEl = $('#pySqm');
    if (pyEl) {
      pyEl.value = fmtArea(state.pyeong);
      pyEl.addEventListener('input', function () {
        state.pyeong = parseNum(pyEl.value);
        state.sqm = pyeongToSqm(state.pyeong);
        state.source = 'pyeong';
        render();
      });
    }
    if (sqmEl) {
      sqmEl.value = fmtArea(state.sqm);
      sqmEl.addEventListener('input', function () {
        state.sqm = parseNum(sqmEl.value);
        state.pyeong = sqmToPyeong(state.sqm);
        state.source = 'sqm';
        render();
      });
    }
    var pChips = $('#pyPyeongChips');
    if (pChips) pChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-p]'); if (!b) return;
      state.pyeong = Number(b.getAttribute('data-p'));
      state.sqm = pyeongToSqm(state.pyeong);
      state.source = 'pyeong';
      render();
    });
    var mChips = $('#pySqmChips');
    if (mChips) mChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-m2]'); if (!b) return;
      state.sqm = Number(b.getAttribute('data-m2'));
      state.pyeong = sqmToPyeong(state.sqm);
      state.source = 'sqm';
      render();
    });
    var wEl = $('#pyWidth'), hEl = $('#pyHeight'), uEl = $('#pyUnit');
    if (wEl) wEl.addEventListener('input', function () { state.width = parseNum(wEl.value); render(); });
    if (hEl) hEl.addEventListener('input', function () { state.height = parseNum(hEl.value); render(); });
    if (uEl) {
      uEl.value = state.unit;
      uEl.addEventListener('change', function () { state.unit = uEl.value === 'cm' ? 'cm' : 'm'; render(); });
    }
    var copyBtn = $('#pyCopyBtn');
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
      SQM_PER_PYEONG: SQM_PER_PYEONG,
      PYEONG_PER_SQM: PYEONG_PER_SQM,
      pyeongToSqm: pyeongToSqm,
      sqmToPyeong: sqmToPyeong,
      calcRect: calcRect,
      round2: round2,
      fmtArea: fmtArea
    };
  }
});
