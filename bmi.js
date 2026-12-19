/*!
 * 월급계산소 — BMI 비만도 · 기초대사량(BMR) · 일일 권장 칼로리 계산기 (11호)
 * 100% 클라이언트 사이드. 입력값은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인)
 *  - BMI = 체중(kg) ÷ 신장(m)²
 *  - 대한비만학회 「비만 진료지침 2022」 (WHO 아시아-태평양 기준)
 *      저체중 <18.5 / 정상 18.5~22.9 / 비만전단계(과체중) 23~24.9
 *      1단계 비만 25~29.9 / 2단계 비만 30~34.9 / 3단계 비만(고도비만) ≥35
 *  - 표준체중(변형 Broca) = (신장cm − 100) × 0.9
 *  - 기초대사량 Mifflin-St Jeor: 남 10W+6.25H−5A+5 / 여 10W+6.25H−5A−161
 *  - 일일 권장 칼로리 = BMR × 활동량 계수 (감량 −500 / 유지 / 증량 +300 kcal)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BmiCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ACTIVITY = [
    { key: 'sedentary', label: '거의 운동 안 함 (좌식 생활)', factor: 1.2 },
    { key: 'light', label: '가벼운 활동 (주 1~3회 운동)', factor: 1.375 },
    { key: 'moderate', label: '보통 활동 (주 3~5회 운동)', factor: 1.55 },
    { key: 'active', label: '활동적 (주 6~7회 운동)', factor: 1.725 },
    { key: 'very', label: '매우 활동적 (매일 강한 운동·육체노동)', factor: 1.9 }
  ];

  var CATEGORIES = [
    { key: 'under', label: '저체중', range: '18.5 미만', note: '체중이 정상 범위보다 낮아요' },
    { key: 'normal', label: '정상', range: '18.5 ~ 22.9', note: '정상 체중 범위예요' },
    { key: 'over', label: '비만전단계(과체중)', range: '23 ~ 24.9', note: '체중 관리가 필요한 단계예요' },
    { key: 'obese1', label: '1단계 비만', range: '25 ~ 29.9', note: '비만 1단계예요' },
    { key: 'obese2', label: '2단계 비만', range: '30 ~ 34.9', note: '비만 2단계예요' },
    { key: 'obese3', label: '3단계 비만(고도비만)', range: '35 이상', note: '고도비만 단계예요' }
  ];

  function round1(n) { return Math.round((Number(n) || 0) * 10) / 10; }

  function activityInfo(key) {
    for (var i = 0; i < ACTIVITY.length; i++) if (ACTIVITY[i].key === key) return ACTIVITY[i];
    return ACTIVITY[1];
  }

  function classify(bmi) {
    if (bmi < 18.5) return CATEGORIES[0];
    if (bmi < 23) return CATEGORIES[1];
    if (bmi < 25) return CATEGORIES[2];
    if (bmi < 30) return CATEGORIES[3];
    if (bmi < 35) return CATEGORIES[4];
    return CATEGORIES[5];
  }

  function calcBmi(opts) {
    opts = opts || {};
    var gender = opts.gender === 'female' ? 'female' : 'male';
    var heightCm = Number(opts.heightCm);
    var weightKg = Number(opts.weightKg);
    var age = Number(opts.age);
    if (!isFinite(age) || age <= 0) age = 30;
    age = Math.min(120, Math.max(1, Math.round(age)));
    var act = activityInfo(opts.activity);

    if (!isFinite(heightCm) || !isFinite(weightKg) || heightCm < 50 || heightCm > 260 || weightKg < 10 || weightKg > 500) {
      return null;
    }

    var m = heightCm / 100;
    var bmiRaw = weightKg / (m * m);
    var bmi = round1(bmiRaw);
    var cat = classify(bmi);

    var standardWeight = round1((heightCm - 100) * 0.9);
    var standardPercent = standardWeight > 0 ? round1((weightKg / standardWeight) * 100) : null;
    var healthyMin = round1(18.5 * m * m);
    var healthyMax = round1(22.9 * m * m);
    var bmi22Weight = round1(22 * m * m);

    var bmrRaw = 10 * weightKg + 6.25 * heightCm - 5 * age + (gender === 'male' ? 5 : -161);
    var bmr = Math.round(bmrRaw);
    var tdee = Math.round(bmrRaw * act.factor);
    var dietCalories = tdee - 500;
    var maintainCalories = tdee;
    var gainCalories = tdee + 300;

    var warnings = [];
    if (age < 19) warnings.push('소아·청소년(만 19세 미만)은 성인 기준 BMI·BMR과 판정이 달라요. 소아청소년 성장도표 기준을 확인하세요.');
    if (act.factor >= 1.725) warnings.push('활동량이 높게 입력되면 권장 칼로리도 함께 높아져요.');

    return {
      gender: gender,
      heightCm: heightCm,
      weightKg: weightKg,
      age: age,
      activity: act.key,
      activityLabel: act.label,
      activityFactor: act.factor,
      bmiRaw: Math.round(bmiRaw * 100) / 100,
      bmi: bmi,
      category: cat.key,
      categoryLabel: cat.label,
      categoryRange: cat.range,
      categoryNote: cat.note,
      standardWeight: standardWeight,
      standardPercent: standardPercent,
      healthyMin: healthyMin,
      healthyMax: healthyMax,
      bmi22Weight: bmi22Weight,
      bmrRaw: Math.round(bmrRaw * 10) / 10,
      bmr: bmr,
      tdee: tdee,
      dietCalories: dietCalories,
      maintainCalories: maintainCalories,
      gainCalories: gainCalories,
      warnings: warnings
    };
  }

  /* ── 브라우저 UI ─────────────────────────────────────────────────────────── */
  if (typeof document === 'undefined') return finish();

  var state = { gender: 'male', heightCm: 170, weightKg: 65, age: 30, activity: 'light' };
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  function num(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
  function fix1(n) { return (Math.round(Number(n) * 10) / 10).toFixed(1); }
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

  function parseNum(v) {
    var s = String(v == null ? '' : v).replace(/[^0-9.]/g, '');
    var parts = s.split('.');
    if (parts.length > 2) s = parts[0] + '.' + parts.slice(1).join('');
    return s === '' || s === '.' ? NaN : Number(s);
  }

  function render() {
    var r = calcBmi(state);
    lastResult = r;
    var set = function (id, text) { var el = $(id); if (el) el.textContent = text; };

    $$('#bmGender [data-gender]').forEach(function (b) {
      var on = b.getAttribute('data-gender') === state.gender;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    if (!r) {
      set('#bmBig', '—'); set('#bmPill', '입력 확인'); set('#bmCategory', '—');
      set('#bmStandard', '—'); set('#bmPercent', '—'); set('#bmHealthy', '—');
      set('#bmBmr', '—'); set('#bmTdee', '—');
      var list0 = $('#bmBreakdownList'); if (list0) list0.innerHTML = '';
      return;
    }

    var bigEl = $('#bmBig'); if (bigEl) { bigEl.textContent = fix1(r.bmi); fitNumber(bigEl); }
    set('#bmPill', r.categoryLabel);
    set('#bmCategory', r.categoryLabel);
    set('#bmCategoryNote', r.categoryNote + ' · BMI ' + fix1(r.bmi) + ' (' + r.categoryRange + ')');
    set('#bmStandard', fix1(r.standardWeight) + 'kg');
    set('#bmPercent', fix1(r.standardPercent) + '%');
    set('#bmHealthy', fix1(r.healthyMin) + ' ~ ' + fix1(r.healthyMax) + 'kg');
    set('#bmBmr', num(r.bmr) + ' kcal');
    set('#bmTdee', num(r.tdee) + ' kcal');

    var list = $('#bmBreakdownList');
    if (list) {
      list.innerHTML =
        bkRow('dot-nps', '표준체중 (변형 Broca)', '(' + r.heightCm + ' − 100) × 0.9', fix1(r.standardWeight) + '<small>kg</small>') +
        bkRow('dot-health', '비만도', '현재 체중 ÷ 표준체중 × 100', fix1(r.standardPercent) + '<small>%</small>') +
        bkRow('dot-net', '정상 체중 범위', 'BMI 18.5 ~ 22.9 → ' + fix1(r.healthyMin) + ' ~ ' + fix1(r.healthyMax) + 'kg', fix1(r.bmi22Weight) + '<small>kg (BMI 22)</small>') +
        bkRow('dot-emp', '기초대사량 (BMR)', 'Mifflin-St Jeor · ' + (r.gender === 'male' ? '남성' : '여성') + ' · ' + r.age + '세', num(r.bmr) + '<small>kcal</small>') +
        bkRow('dot-nps', '활동량 계수', r.activityLabel, '× ' + r.activityFactor) +
        bkRow('dot-net', '일일 유지 칼로리 (TDEE)', 'BMR × 활동량 계수', num(r.tdee) + '<small>kcal</small>') +
        bkRow('dot-emp', '다이어트 권장 칼로리', '유지 칼로리 − 500 kcal', num(r.dietCalories) + '<small>kcal</small>') +
        bkRow('dot-health', '증량 권장 칼로리', '유지 칼로리 + 300 kcal', num(r.gainCalories) + '<small>kcal</small>');
    }
    var warn = $('#bmWarn'); if (warn) warn.textContent = r.warnings.length ? r.warnings.join(' ') : '';
    var hint = $('#bmActivityHint'); if (hint) hint.textContent = '활동량 계수 ×' + r.activityFactor + ' · 유지 ' + num(r.tdee) + ' kcal';
    var ageHint = $('#bmAgeHint'); if (ageHint) ageHint.textContent = r.gender === 'male' ? '남성: 10W + 6.25H − 5A + 5' : '여성: 10W + 6.25H − 5A − 161';
  }

  function summary() {
    var r = lastResult; if (!r) return '';
    return '[BMI 비만도] ' + fix1(r.bmi) + ' kg/m² · ' + r.categoryLabel + ' · 표준체중 ' + fix1(r.standardWeight)
      + 'kg · BMR ' + num(r.bmr) + ' kcal · 유지 ' + num(r.tdee) + ' kcal · 감량 ' + num(r.dietCalories) + ' kcal';
  }

  function init() {
    var genderEl = $('#bmGender');
    if (genderEl) genderEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-gender]'); if (!b) return;
      state.gender = b.getAttribute('data-gender');
      render();
    });
    var bindNum = function (id, key, hintId) {
      var el = $(id); if (!el) return;
      el.addEventListener('input', function () {
        var cleaned = el.value.replace(/[^0-9.]/g, '');
        if (cleaned !== el.value) el.value = cleaned;
        state[key] = parseNum(el.value);
        render();
      });
      if (hintId) el.addEventListener('focus', function () {});
    };
    bindNum('#bmHeight', 'heightCm');
    bindNum('#bmWeight', 'weightKg');
    bindNum('#bmAge', 'age');

    var sel = $('#bmActivity');
    if (sel) {
      sel.value = state.activity;
      sel.addEventListener('change', function () { state.activity = sel.value; render(); });
    }
    var copyBtn = $('#bmCopyBtn');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      copyText(summary() + '\n' + location.href).then(function () { toast('결과를 복사했어요'); })
        .catch(function () { toast('복사가 안 됐어요. 결과를 길게 눌러 복사해 주세요'); });
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return finish();

  function finish() {
    return {
      ACTIVITY: ACTIVITY,
      CATEGORIES: CATEGORIES,
      calcBmi: calcBmi,
      classify: classify,
      round1: round1
    };
  }
});
