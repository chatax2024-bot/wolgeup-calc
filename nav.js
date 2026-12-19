/*!
 * 월급계산소 — 공용 상단 네비게이션 보조 스크립트
 * 모바일(가로 스크롤 칩 바)에서 현재 페이지 칩이 보이도록 가운데로 맞춘다.
 */
(function () {
  'use strict';
  function centerActive() {
    var nav = document.querySelector('.site-nav');
    if (!nav) return;
    var active = nav.querySelector('a.is-active');
    if (!active) return;
    if (nav.scrollWidth <= nav.clientWidth + 1) return;
    var navRect = nav.getBoundingClientRect();
    var actRect = active.getBoundingClientRect();
    var target = nav.scrollLeft + (actRect.left - navRect.left) - (nav.clientWidth - actRect.width) / 2;
    var max = nav.scrollWidth - nav.clientWidth;
    nav.scrollLeft = Math.max(0, Math.min(max, target));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', centerActive);
  else centerActive();
  window.addEventListener('resize', centerActive);
})();
