/*!
 * 월급계산소 — D-day · 날짜 계산 · 만 나이 계산기 (12호)
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인)
 *  - 날짜는 UTC 자정 기준으로 계산해 서머타임·시간대 오차 없이 일수를 셈
 *  - D-day: 목표일까지 남은 일수(당일 D-Day 0, 지난 날 D+N)
 *  - 기념일: 시작일을 1일째로 보고 100·200·300·500·1,000일 = 시작일 + (N−1)일
 *  - 만 나이: 「행정기본법」 제7조의2 · 「민법」 제158조 (만 나이 통일법, 2023. 6. 28. 시행)
 *      만 나이 = 기준 연도 − 출생 연도 (기준일 생일 전이면 −1)
 *      연 나이 = 기준 연도 − 출생 연도 (병역법 등 일부 법률에서 사용)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DdayCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAY_MS = 86400000;
  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  var ANNIV_DAYS = [100, 200, 300, 500, 1000];
  var ANNIV_YEARS = [1, 2];

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function parseYmd(str) {
    if (str instanceof Date) {
      return { y: str.getUTCFullYear(), m: str.getUTCMonth() + 1, d: str.getUTCDate() };
    }
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(str || '').trim());
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return { y: y, m: mo, d: d };
  }

  function toUtcMs(str) {
    var p = parseYmd(str);
    if (!p) return null;
    return Date.UTC(p.y, p.m - 1, p.d);
  }

  function formatYmd(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

  function addDays(str, n) {
    var ms = toUtcMs(str);
    if (ms === null) return null;
    return formatYmd(ms + Math.round(Number(n) || 0) * DAY_MS);
  }

  function addYears(str, n) {
    var p = parseYmd(str);
    if (!p) return null;
    var y = p.y + Math.round(Number(n) || 0);
    var d = Math.min(p.d, daysInMonth(y, p.m));
    return y + '-' + pad2(p.m) + '-' + pad2(d);
  }

  function weekdayKo(str) {
    var ms = toUtcMs(str);
    if (ms === null) return '';
    return WEEKDAYS[new Date(ms).getUTCDay()];
  }

  function daysBetween(fromStr, toStr) {
    var a = toUtcMs(fromStr), b = toUtcMs(toStr);
    if (a === null || b === null) return null;
    return Math.round((b - a) / DAY_MS);
  }

  function dLabel(days) {
    if (days === null || days === undefined) return '';
    if (days > 0) return 'D-' + days;
    if (days < 0) return 'D+' + (-days);
    return 'D-Day';
  }

  function calcDday(baseDate, targetDate) {
    var diff = daysBetween(baseDate, targetDate);
    if (diff === null) return null;
    var abs = Math.abs(diff);
    var weeks = Math.floor(abs / 7);
    var rem = abs % 7;
    return {
      baseDate: baseDate,
      targetDate: targetDate,
      days: diff,
      absDays: abs,
      label: dLabel(diff),
      status: diff > 0 ? 'upcoming' : (diff < 0 ? 'past' : 'today'),
      weeks: weeks,
      remainderDays: rem,
      baseWeekday: weekdayKo(baseDate),
      targetWeekday: weekdayKo(targetDate)
    };
  }

  function calcAnniversaries(opts) {
    opts = opts || {};
    var startDate = opts.startDate;
    var baseDate = opts.baseDate;
    if (toUtcMs(startDate) === null || toUtcMs(baseDate) === null) return null;
    var dayNums = opts.days || ANNIV_DAYS;
    var yearNums = opts.years || ANNIV_YEARS;

    var items = [];
    for (var i = 0; i < dayNums.length; i++) {
      var n = dayNums[i];
      var date = addDays(startDate, n - 1);
      var diff = daysBetween(baseDate, date);
      items.push({
        key: 'd' + n,
        kind: 'day',
        name: n.toLocaleString('ko-KR') + '일',
        date: date,
        weekday: weekdayKo(date),
        daysFromBase: diff,
        dlabel: dLabel(diff),
        passed: diff < 0
      });
    }
    for (var j = 0; j < yearNums.length; j++) {
      var yy = yearNums[j];
      var ydate = addYears(startDate, yy);
      var ydiff = daysBetween(baseDate, ydate);
      items.push({
        key: 'y' + yy,
        kind: 'year',
        name: yy + '주년',
        date: ydate,
        weekday: weekdayKo(ydate),
        daysFromBase: ydiff,
        dlabel: dLabel(ydiff),
        passed: ydiff < 0
      });
    }
    items.sort(function (a, b) {
      if (a.date === b.date) return 0;
      return a.date < b.date ? -1 : 1;
    });

    var next = null;
    for (var k = 0; k < items.length; k++) {
      if (items[k].daysFromBase >= 0) { next = items[k]; break; }
    }
    var elapsed = daysBetween(startDate, baseDate);
    return {
      startDate: startDate,
      baseDate: baseDate,
      startWeekday: weekdayKo(startDate),
      baseWeekday: weekdayKo(baseDate),
      elapsedDays: elapsed,
      dayCount: elapsed + 1,
      items: items,
      next: next
    };
  }

  function nextBirthdayInfo(birth, baseStr) {
    var base = parseYmd(baseStr);
    if (!base || !birth) return null;
    var y = base.y;
    var d = Math.min(birth.d, daysInMonth(y, birth.m));
    var cand = y + '-' + pad2(birth.m) + '-' + pad2(d);
    if (daysBetween(baseStr, cand) < 0) {
      y = base.y + 1;
      d = Math.min(birth.d, daysInMonth(y, birth.m));
      cand = y + '-' + pad2(birth.m) + '-' + pad2(d);
    }
    return {
      date: cand,
      weekday: weekdayKo(cand),
      daysToBirthday: daysBetween(baseStr, cand)
    };
  }

  function calcAge(birthDate, baseDate) {
    var birth = parseYmd(birthDate);
    var base = parseYmd(baseDate);
    if (!birth || !base) return null;
    if (daysBetween(birthDate, baseDate) < 0) return null;

    var passedThisYear = base.m > birth.m || (base.m === birth.m && base.d >= birth.d);
    var manAge = base.y - birth.y - (passedThisYear ? 0 : 1);
    var yearAge = base.y - birth.y;
    var countingAge = base.y - birth.y + 1;
    var nb = nextBirthdayInfo(birth, baseDate);

    return {
      birthDate: birthDate,
      baseDate: baseDate,
      age: manAge,
      yearAge: yearAge,
      countingAge: countingAge,
      passedThisYear: passedThisYear,
      birthWeekday: weekdayKo(birthDate),
      baseWeekday: weekdayKo(baseDate),
      nextBirthday: nb.date,
      nextBirthdayWeekday: nb.weekday,
      daysToBirthday: nb.daysToBirthday
    };
  }

  function todayStr(dateObj) {
    var now = dateObj || new Date();
    return now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate());
  }

  /* ── 브라우저 UI ─────────────────────────────────────────────────────────── */
  if (typeof document === 'undefined') return finish();

  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  var today = todayStr();
  var state = {
    mode: 'dday',
    baseDate: today,
    targetDate: addDays(today, 100),
    startDate: today,
    birthDate: '1990-02-12'
  };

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
  function fitNumber(el) { if (el) el.classList.toggle('is-compact', el.textContent.trim().length >= 12); }

  var lastSummary = '';

  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }

  function render() {
    $$('#ddMode [data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === state.mode;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var panels = { dday: '#ddPanelDday', anniv: '#ddPanelAnniv', age: '#ddPanelAge' };
    Object.keys(panels).forEach(function (k) {
      var p = $(panels[k]); if (p) p.hidden = (k !== state.mode);
    });

    var baseEl = $('#ddBase'); if (baseEl && document.activeElement !== baseEl) baseEl.value = state.baseDate;

    var bigEl = $('#ddBig');
    var list = $('#ddBreakdownList');
    var newSummary = '';

    if (state.mode === 'dday') {
      var r = calcDday(state.baseDate, state.targetDate);
      if (!r) {
        setText('#ddResLabel', '목표일까지 남은 일수'); setText('#ddPill', '—'); setText('#ddBig', '—'); setText('#ddBigUnit', '일');
        setText('#ddQ1Label', '목표일'); setText('#ddQ1', '—');
        setText('#ddQ2Label', '기준일'); setText('#ddQ2', '—');
        setText('#ddQ3Label', 'D-day 표시'); setText('#ddQ3', '—');
        setText('#ddSum1Label', '주/일'); setText('#ddSum1', '—');
        setText('#ddSum2Label', '총 일수'); setText('#ddSum2', '—');
        if (list) list.innerHTML = '';
        return;
      }
      setText('#ddResLabel', '목표일까지 남은 일수');
      setText('#ddPill', r.label);
      if (bigEl) { bigEl.textContent = String(r.absDays); fitNumber(bigEl); }
      setText('#ddBigUnit', r.status === 'today' ? '일 (오늘 · D-Day)' : (r.status === 'upcoming' ? '일 남음' : '일 지남'));
      setText('#ddQ1Label', '목표일');
      setText('#ddQ1', r.targetDate + ' (' + r.targetWeekday + ')');
      setText('#ddQ2Label', '기준일');
      setText('#ddQ2', r.baseDate + ' (' + r.baseWeekday + ')');
      setText('#ddQ3Label', 'D-day 표시');
      setText('#ddQ3', r.label);
      setText('#ddSum1Label', '주/일로 보면');
      setText('#ddSum1', r.weeks + '주 ' + r.remainderDays + '일');
      setText('#ddSum2Label', '총 일수');
      setText('#ddSum2', r.absDays + '일');
      if (list) {
        list.innerHTML =
          bkRow('dot-nps', '기준일', r.baseDate, r.baseWeekday + '요일') +
          bkRow('dot-net', '목표일', r.targetDate, r.targetWeekday + '요일') +
          bkRow('dot-emp', r.status === 'past' ? '지난 일수' : '남은 일수', '목표일 − 기준일', r.absDays + '<small>일</small>') +
          bkRow('dot-health', '주·일 환산', r.absDays + '일 = ' + r.weeks + '주 ' + r.remainderDays + '일', r.weeks + '<small>주</small> ' + r.remainderDays + '<small>일</small>') +
          bkRow('dot-tax', 'D-day 표시', r.status === 'past' ? '목표일이 지났어요' : (r.status === 'today' ? '오늘이 목표일이에요' : '목표일이 남았어요'), r.label);
      }
      newSummary = '[D-day] ' + r.baseDate + ' → ' + r.targetDate + ' · ' + r.label + ' (' + r.absDays + '일 ' + (r.status === 'past' ? '지남' : (r.status === 'today' ? '오늘' : '남음')) + ')';
    } else if (state.mode === 'anniv') {
      var a = calcAnniversaries({ startDate: state.startDate, baseDate: state.baseDate });
      if (!a) {
        setText('#ddResLabel', '다음 기념일까지'); setText('#ddPill', '—'); setText('#ddBig', '—'); setText('#ddBigUnit', '일');
        setText('#ddQ1Label', '다음 기념일'); setText('#ddQ1', '—');
        setText('#ddQ2Label', '기준일'); setText('#ddQ2', '—');
        setText('#ddQ3Label', '시작일'); setText('#ddQ3', '—');
        setText('#ddSum1Label', '시작일부터'); setText('#ddSum1', '—');
        setText('#ddSum2Label', '1,000일'); setText('#ddSum2', '—');
        if (list) list.innerHTML = '';
        return;
      }
      var next = a.next;
      var last = a.items[a.items.length - 1];
      if (next) {
        setText('#ddResLabel', '다음 기념일까지');
        setText('#ddPill', next.name);
        if (bigEl) { bigEl.textContent = String(next.daysFromBase); fitNumber(bigEl); }
        setText('#ddBigUnit', next.daysFromBase === 0 ? '일 (오늘 · ' + next.name + ')' : '일 남음');
        setText('#ddQ1Label', '다음 기념일 (' + next.name + ')');
        setText('#ddQ1', next.date + ' (' + next.weekday + ')');
      } else {
        setText('#ddResLabel', '마지막 기념일로부터');
        setText('#ddPill', last.name);
        if (bigEl) { bigEl.textContent = String(Math.abs(last.daysFromBase)); fitNumber(bigEl); }
        setText('#ddBigUnit', '일 지남');
        setText('#ddQ1Label', '마지막 기념일 (' + last.name + ')');
        setText('#ddQ1', last.date + ' (' + last.weekday + ')');
      }
      setText('#ddQ2Label', '기준일');
      setText('#ddQ2', a.baseDate + ' (' + a.baseWeekday + ')');
      setText('#ddQ3Label', '시작일');
      setText('#ddQ3', a.startDate + ' (' + a.startWeekday + ')');
      setText('#ddSum1Label', '시작일부터');
      setText('#ddSum1', a.dayCount.toLocaleString('ko-KR') + '일째');
      var d1000 = a.items.filter(function (it) { return it.key === 'd1000'; })[0];
      setText('#ddSum2Label', '1,000일');
      setText('#ddSum2', d1000 ? d1000.date + ' (' + d1000.dlabel + ')' : '—');
      if (list) {
        list.innerHTML = a.items.map(function (it) {
          var isNext = next && it.key === next.key;
          return bkRow(isNext ? 'dot-net' : (it.passed ? 'dot-nps' : 'dot-emp'),
            it.name + (isNext ? ' <small>다음 기념일</small>' : ''),
            it.date + ' (' + it.weekday + ')' + (it.kind === 'day' ? ' · 시작일 포함 ' + it.name.replace('일', '일째') : ''),
            it.dlabel);
        }).join('');
      }
      newSummary = '[기념일] 시작일 ' + a.startDate + ' · ' + (next ? next.name + ' ' + next.date + ' (' + next.dlabel + ')' : last.name + '부터 ' + Math.abs(last.daysFromBase) + '일 지남');
    } else {
      var g = calcAge(state.birthDate, state.baseDate);
      if (!g) {
        setText('#ddResLabel', '만 나이 (법정 기준)'); setText('#ddPill', '입력 확인'); setText('#ddBig', '—'); setText('#ddBigUnit', '세');
        setText('#ddQ1Label', '만 나이'); setText('#ddQ1', '—');
        setText('#ddQ2Label', '연 나이'); setText('#ddQ2', '—');
        setText('#ddQ3Label', '세는나이 (참고)'); setText('#ddQ3', '—');
        setText('#ddSum1Label', '생년월일'); setText('#ddSum1', '—');
        setText('#ddSum2Label', '다음 생일'); setText('#ddSum2', '—');
        if (list) list.innerHTML = '';
        return;
      }
      setText('#ddResLabel', '만 나이 (법정 기준)');
      setText('#ddPill', '만 나이 통일법');
      if (bigEl) { bigEl.textContent = String(g.age); fitNumber(bigEl); }
      setText('#ddBigUnit', '세');
      setText('#ddQ1Label', '만 나이');
      setText('#ddQ1', g.age + '세');
      setText('#ddQ2Label', '연 나이');
      setText('#ddQ2', g.yearAge + '세');
      setText('#ddQ3Label', '세는나이 (참고)');
      setText('#ddQ3', g.countingAge + '세');
      setText('#ddSum1Label', '생년월일');
      setText('#ddSum1', g.birthDate + ' (' + g.birthWeekday + ')');
      setText('#ddSum2Label', '다음 생일');
      setText('#ddSum2', g.nextBirthday + ' (' + g.nextBirthdayWeekday + ')');
      if (list) {
        list.innerHTML =
          bkRow('dot-net', '만 나이', '기준일 ' + g.baseDate + ' · 올해 생일 ' + (g.passedThisYear ? '지남' : '전'), g.age + '<small>세</small>') +
          bkRow('dot-nps', '연 나이', g.baseDate.slice(0, 4) + ' − ' + g.birthDate.slice(0, 4) + ' (생일 무관)', g.yearAge + '<small>세</small>') +
          bkRow('dot-health', '세는나이 (참고)', '2023. 6. 28.부터 법적 사용 폐지', g.countingAge + '<small>세</small>') +
          bkRow('dot-emp', '다음 생일', g.nextBirthday + ' (' + g.nextBirthdayWeekday + ')', g.daysToBirthday === 0 ? '오늘 (D-Day)' : 'D-' + g.daysToBirthday) +
          bkRow('dot-tax', '생일까지 남은 일수', '기준일 ' + g.baseDate + '부터', g.daysToBirthday + '<small>일</small>');
      }
      newSummary = '[만 나이] ' + g.birthDate + '생 · 기준일 ' + g.baseDate + ' → 만 ' + g.age + '세 (연 나이 ' + g.yearAge + '세, 세는나이 ' + g.countingAge + '세)';
    }
    lastSummary = newSummary;
  }

  function init() {
    var baseEl = $('#ddBase');
    if (baseEl) {
      baseEl.value = state.baseDate;
      baseEl.addEventListener('change', function () {
        if (parseYmd(baseEl.value)) { state.baseDate = baseEl.value; render(); }
      });
    }
    var targetEl = $('#ddTarget');
    if (targetEl) {
      targetEl.value = state.targetDate;
      targetEl.addEventListener('change', function () {
        if (parseYmd(targetEl.value)) { state.targetDate = targetEl.value; render(); }
      });
    }
    var startEl = $('#ddStart');
    if (startEl) {
      startEl.value = state.startDate;
      startEl.addEventListener('change', function () {
        if (parseYmd(startEl.value)) { state.startDate = startEl.value; render(); }
      });
    }
    var birthEl = $('#ddBirth');
    if (birthEl) {
      birthEl.value = state.birthDate;
      birthEl.addEventListener('change', function () {
        if (parseYmd(birthEl.value)) { state.birthDate = birthEl.value; render(); }
      });
    }
    var modeEl = $('#ddMode');
    if (modeEl) modeEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-mode]'); if (!b) return;
      state.mode = b.getAttribute('data-mode');
      render();
    });
    var chips = $('#ddQuickChips');
    if (chips) chips.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-days]'); if (!b) return;
      var n = Number(b.getAttribute('data-days'));
      state.targetDate = addDays(state.baseDate, n);
      if (targetEl) targetEl.value = state.targetDate;
      render();
    });
    var copyBtn = $('#ddCopyBtn');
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
      WEEKDAYS: WEEKDAYS,
      ANNIV_DAYS: ANNIV_DAYS,
      parseYmd: parseYmd,
      addDays: addDays,
      addYears: addYears,
      daysBetween: daysBetween,
      weekdayKo: weekdayKo,
      dLabel: dLabel,
      calcDday: calcDday,
      calcAnniversaries: calcAnniversaries,
      calcAge: calcAge,
      todayStr: todayStr
    };
  }
});
