/*!
 * 월급계산소 — 주택청약 가점 계산기 (84점 만점)
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인)
 *  - 「주택공급에 관한 규칙」(국토교통부령, 2026. 6. 15. 시행) 별표 1 가점제 적용기준
 *  - ① 무주택기간 (32점): 만 30세 미만 미혼 무주택자 0점,
 *       1년 미만 2점, 1년 이상~2년 미만 4점 … 1년마다 2점씩, 15년 이상 32점
 *       (만 30세가 되는 날부터, 30세 전 혼인 시 혼인신고일부터)
 *  - ② 부양가족수 (35점): 0명 5점, 1명 10점 … 1명마다 5점씩, 6명 이상 35점 (본인 제외)
 *  - ③ 청약통장 가입기간 (17점): 6개월 미만 1점, 6개월~1년 미만 2점,
 *       1년 이상~2년 미만 3점 … 1년마다 1점씩, 15년 이상 17점
 *       배우자 통장 가입기간의 50%를 같은 표로 매겨 3점까지 합산(합계 17점 상한)
 *  - 성년 전 가입기간이 2년을 초과하면 2년만 인정(청약홈 안내)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CheongyakCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX = 84;

  function clampInt(n, min, max) {
    n = Math.floor(Number(n) || 0);
    if (!isFinite(n)) n = 0;
    return Math.min(max, Math.max(min, n));
  }

  function homelessScore(months, under30Single) {
    if (under30Single) return 0;
    months = clampInt(months, 0, 600);
    return Math.min(32, 2 + 2 * Math.floor(months / 12));
  }

  function dependentScore(count) {
    count = clampInt(count, 0, 20);
    return Math.min(35, 5 + 5 * Math.min(count, 6));
  }

  function accountBaseScore(months) {
    months = Math.max(0, Number(months) || 0);
    if (months < 6) return 1;
    if (months < 12) return 2;
    return Math.min(17, 2 + Math.floor(months / 12));
  }

  function calcScore(opts) {
    opts = opts || {};
    var under30Single = !!opts.under30Single;
    var homelessMonths = clampInt(opts.homelessMonths, 0, 600);
    var dependents = clampInt(opts.dependents, 0, 20);
    var accountMonths = clampInt(opts.accountMonths, 0, 600);
    var spouseMonths = clampInt(opts.spouseAccountMonths, 0, 600);

    var hScore = homelessScore(homelessMonths, under30Single);
    var dScore = dependentScore(dependents);
    var myAccount = accountBaseScore(accountMonths);
    var spouseRaw = spouseMonths > 0 ? accountBaseScore(Math.floor(spouseMonths / 2)) : 0;
    var spouseAdded = Math.min(3, spouseRaw);
    var aScore = Math.min(17, myAccount + spouseAdded);
    if (aScore - myAccount < spouseAdded) spouseAdded = aScore - myAccount;

    var total = hScore + dScore + aScore;
    return {
      under30Single: under30Single,
      homelessMonths: homelessMonths,
      dependents: dependents,
      accountMonths: accountMonths,
      spouseAccountMonths: spouseMonths,
      homelessScore: hScore,
      dependentScore: dScore,
      accountScore: aScore,
      myAccountScore: myAccount,
      spouseAdded: spouseAdded,
      total: total,
      max: MAX,
      remaining: MAX - total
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

  // 기본값: 만 34세 미혼 무주택 4년 2개월 · 부양가족 0명 · 통장 8년 3개월 → 25점
  var state = { under30: false, homelessY: 4, homelessM: 2, dependents: 0, accountY: 8, accountM: 3, spouseY: 0, spouseM: 0 };
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  function finish() {
    return {
      MAX: MAX,
      homelessScore: homelessScore,
      dependentScore: dependentScore,
      accountBaseScore: accountBaseScore,
      calcScore: calcScore,
      fmtKorean: fmtKorean
    };
  }

  function bkRow(dot, name, note, amount, unit) {
    var amt = (unit === '점' ? amount + '<small>점</small>' : amount);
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
  function periodText(y, m) {
    y = Number(y) || 0; m = Number(m) || 0;
    var total = y * 12 + m;
    if (total === 0) return '0개월';
    var parts = [];
    if (y > 0) parts.push(y + '년');
    if (m > 0) parts.push(m + '개월');
    return parts.join(' ') + ' (' + total + '개월)';
  }

  function render() {
    var r = calcScore({
      under30Single: state.under30,
      homelessMonths: state.homelessY * 12 + state.homelessM,
      dependents: state.dependents,
      accountMonths: state.accountY * 12 + state.accountM,
      spouseAccountMonths: state.spouseY * 12 + state.spouseM
    });
    lastResult = r;
    var set = function (id, text) { var el = $(id); if (el) el.textContent = text; };
    set('#ckTotal', String(r.total));
    set('#ckPill', '84점 만점 기준');
    set('#ckRemaining', r.remaining + '점');
    set('#ckMax', '84점');
    set('#ckHomelessScore', r.homelessScore + '점');
    set('#ckDepScore', r.dependentScore + '점');
    set('#ckAccountScore', r.accountScore + '점');
    set('#ckDepValue', r.dependents >= 6 ? '6명 이상' : r.dependents + '명');

    // 무주택 30세 미만 미혼 시 입력 비활성화
    var hy = $('#ckHomelessY'), hm = $('#ckHomelessM');
    if (hy) { hy.disabled = state.under30; if (document.activeElement !== hy) hy.value = String(state.homelessY); }
    if (hm) { hm.disabled = state.under30; if (document.activeElement !== hm) hm.value = String(state.homelessM); }
    var hHint = $('#ckHomelessHint');
    if (hHint) hHint.textContent = state.under30
      ? '만 30세 미만 미혼 무주택자는 무주택기간 점수 0점이에요'
      : '만 30세가 되는 날부터 계산해요 (30세 전 혼인 시 혼인신고일부터) · ' + periodText(state.homelessY, state.homelessM);
    var aHint = $('#ckAccountHint');
    if (aHint) aHint.textContent = '최초 가입일 기준 · ' + periodText(state.accountY, state.accountM) + ' → ' + r.myAccountScore + '점' + (r.spouseAdded ? ' + 배우자 통장 ' + r.spouseAdded + '점' : '');
    var dHint = $('#ckDepHint');
    if (dHint) dHint.textContent = '본인 제외 · 부양가족 ' + r.dependents + '명 → ' + r.dependentScore + '점';

    var ay = $('#ckAccountY'), am = $('#ckAccountM'), sy = $('#ckSpouseY'), sm = $('#ckSpouseM');
    if (ay && document.activeElement !== ay) ay.value = String(state.accountY);
    if (am && document.activeElement !== am) am.value = String(state.accountM);
    if (sy && document.activeElement !== sy) sy.value = String(state.spouseY);
    if (sm && document.activeElement !== sm) sm.value = String(state.spouseM);
    var underEl = $('#ckUnder30'); if (underEl) underEl.checked = state.under30;

    var list = $('#ckBreakdownList');
    if (list) {
      list.innerHTML =
        bkRow('dot-nps', '① 무주택기간', state.under30 ? '만 30세 미만 미혼 무주택자 → 0점' : periodText(state.homelessY, state.homelessM) + ' · 만 30세부터', r.homelessScore, '점') +
        bkRow('dot-health', '② 부양가족수', r.dependents + '명 (본인 제외) · 0명 5점부터 1명마다 +5점', r.dependentScore, '점') +
        bkRow('dot-emp', '③ 청약통장 가입기간', periodText(state.accountY, state.accountM) + ' → ' + r.myAccountScore + '점' + (r.spouseAdded ? ' + 배우자 통장 절반 ' + r.spouseAdded + '점' : '') + (r.accountScore >= 17 ? ' · 17점 상한' : ''), r.accountScore, '점') +
        bkRow('dot-net', '총 가점', '무주택 ' + r.homelessScore + ' + 부양가족 ' + r.dependentScore + ' + 통장 ' + r.accountScore + ' / 84점', r.total, '점');
    }
  }

  function summary() {
    var r = lastResult; if (!r) return '';
    return '[주택청약 가점] ' + r.total + '점 / 84점\n'
      + '무주택기간 ' + r.homelessScore + '점 · 부양가족 ' + r.dependentScore + '점 (' + r.dependents + '명) · 청약통장 ' + r.accountScore + '점';
  }

  function clampPeriod(yEl, mEl) {
    var y = yEl ? yEl.value.replace(/[^0-9]/g, '').slice(0, 2) : '0';
    var m = mEl ? mEl.value.replace(/[^0-9]/g, '').slice(0, 2) : '0';
    return { y: y ? Number(y) : 0, m: m ? Math.min(11, Number(m)) : 0 };
  }

  function init() {
    var underEl = $('#ckUnder30');
    if (underEl) underEl.addEventListener('change', function () { state.under30 = underEl.checked; render(); });

    function bindPeriod(yId, mId, onY, onM) {
      var yEl = $(yId), mEl = $(mId);
      if (yEl) yEl.addEventListener('input', function () { var p = clampPeriod(yEl, mEl); if (p.m !== Number(mEl.value)) mEl.value = String(p.m); onY(p.y); render(); });
      if (mEl) mEl.addEventListener('input', function () { var p = clampPeriod(yEl, mEl); onM(p.m); render(); });
      if (mEl) mEl.addEventListener('blur', function () { var p = clampPeriod(yEl, mEl); mEl.value = String(p.m); onM(p.m); render(); });
    }
    bindPeriod('#ckHomelessY', '#ckHomelessM', function (y) { state.homelessY = y; }, function (m) { state.homelessM = m; });
    bindPeriod('#ckAccountY', '#ckAccountM', function (y) { state.accountY = y; }, function (m) { state.accountM = m; });
    bindPeriod('#ckSpouseY', '#ckSpouseM', function (y) { state.spouseY = y; }, function (m) { state.spouseM = m; });

    var depMinus = $('#ckDepMinus'), depPlus = $('#ckDepPlus');
    if (depMinus) depMinus.addEventListener('click', function () { state.dependents = Math.max(0, state.dependents - 1); render(); });
    if (depPlus) depPlus.addEventListener('click', function () { state.dependents = Math.min(6, state.dependents + 1); render(); });

    var copyBtn = $('#ckCopyBtn');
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
