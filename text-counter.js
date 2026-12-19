/*!
 * 월급계산소 — 글자수 세기 · 바이트(Byte) 계산기
 * 100% 클라이언트 사이드. 입력한 글은 서버로 전송되지 않는다.
 *
 * 계산 기준(2026-12-20 확인)
 *  - 글자수: 유니코드 문자(코드 포인트) 기준. 공백 포함 = 모든 문자 / 공백 제외 = 공백(스페이스·줄바꿈·탭) 제외
 *  - 단어 수: 공백(스페이스·줄바꿈·탭)으로 구분한 토큰 수
 *  - 줄 수: 줄바꿈으로 나눈 줄 수 (빈 입력은 0줄)
 *  - 문장 수: 마침표·물음표·느낌표(., !, ?, 。, ！, ？)로 구분되는 비어 있지 않은 문장 수
 *  - UTF-8 바이트: TextEncoder 기준 (한글 3바이트, 영문·숫자·공백 1바이트, 이모지 4바이트)
 *  - EUC-KR 바이트: 한글·한자·전각기호 2바이트, 영문·숫자·공백·기호 1바이트, EUC-KR에 없는 문자(이모지 등)는 2바이트로 계산
 *  - 원고지: 200자 원고지 1매 기준 = 공백 포함 글자수 ÷ 200 (올림)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TextCounter = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function utf8Bytes(text) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).length;
    var bytes = 0;
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c < 0x80) bytes += 1;
      else if (c < 0x800) bytes += 2;
      else if (c >= 0xD800 && c <= 0xDBFF) { bytes += 4; i++; }
      else bytes += 3;
    }
    return bytes;
  }

  function isWideEucKr(cp) {
    return (cp >= 0xAC00 && cp <= 0xD7A3) ||   // 한글 음절
      (cp >= 0x1100 && cp <= 0x11FF) ||         // 한글 자모
      (cp >= 0x3130 && cp <= 0x318F) ||         // 호환 자모
      (cp >= 0x4E00 && cp <= 0x9FFF) ||         // 한자
      (cp >= 0x3000 && cp <= 0x303F) ||         // CJK 문장부호
      (cp >= 0xFF00 && cp <= 0xFFEF);           // 전각 영숫자·기호
  }

  function eucKrBytes(text) {
    var chars = Array.from(text);
    var bytes = 0;
    for (var i = 0; i < chars.length; i++) {
      var cp = chars[i].codePointAt(0);
      if (cp < 0x80) bytes += 1;
      else if (isWideEucKr(cp)) bytes += 2;
      else bytes += 2; // EUC-KR에 없는 문자(이모지·특수문자)는 2바이트로 참고 계산
    }
    return bytes;
  }

  function analyze(text) {
    text = text == null ? '' : String(text);
    var chars = Array.from(text);
    var charsWithSpace = chars.length;
    var charsNoSpace = chars.filter(function (ch) { return !/\s/.test(ch); }).length;
    var trimmed = text.trim();
    var words = trimmed ? trimmed.split(/\s+/).length : 0;
    var lines = text === '' ? 0 : text.split(/\r\n|\r|\n/).length;
    var sentences = text.split(/[.!?。！？]+/).map(function (s) { return s.trim(); }).filter(Boolean).length;
    var manuscript = charsWithSpace / 200;
    return {
      charsWithSpace: charsWithSpace,
      charsNoSpace: charsNoSpace,
      words: words,
      lines: lines,
      sentences: sentences,
      bytesUtf8: utf8Bytes(text),
      bytesEucKr: eucKrBytes(text),
      manuscript: manuscript,
      manuscriptPages: charsWithSpace > 0 ? Math.ceil(manuscript) : 0
    };
  }

  function tidySpaces(text) {
    return String(text == null ? '' : text)
      .replace(/[ \t\u00A0\u3000]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function removeNewlines(text) {
    return String(text == null ? '' : text)
      .replace(/\r\n|\r|\n+/g, ' ')
      .replace(/[ \t\u00A0]+/g, ' ')
      .trim();
  }

  /* ── 브라우저 UI ─────────────────────────────────────────────────────────── */
  if (typeof document === 'undefined') return finish();

  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  function won(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }

  function finish() {
    return {
      analyze: analyze,
      utf8Bytes: utf8Bytes,
      eucKrBytes: eucKrBytes,
      tidySpaces: tidySpaces,
      removeNewlines: removeNewlines
    };
  }

  function bkRow(dot, name, note, value) {
    return '<li class="bk-row"><span class="bk-dot ' + dot + '"></span>'
      + '<div class="bk-main"><span class="bk-name">' + name + '</span>'
      + (note ? '<span class="bk-note">' + note + '</span>' : '') + '</div>'
      + '<span class="bk-amt">' + value + '</span></li>';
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
    var ta = $('#tcInput');
    var text = ta ? ta.value : '';
    var r = analyze(text);
    lastResult = r;
    var set = function (id, text2) { var el = $(id); if (el) el.textContent = text2; };
    var big = $('#tcChars'); if (big) big.textContent = won(r.charsWithSpace);
    set('#tcPill', r.bytesUtf8.toLocaleString('ko-KR') + ' byte (UTF-8)');
    set('#tcCharsNoSpace', won(r.charsNoSpace) + '자');
    set('#tcWords', won(r.words) + '개');
    set('#tcLines', won(r.lines) + '줄');
    set('#tcSentences', won(r.sentences) + '개');
    set('#tcUtf8', r.bytesUtf8.toLocaleString('ko-KR') + ' byte');
    set('#tcEucKr', r.bytesEucKr.toLocaleString('ko-KR') + ' byte');
    set('#tcManuscript', r.manuscriptPages + '매');
    set('#tcManuscriptExact', (Math.round(r.manuscript * 10) / 10) + '매 (200자 기준)');

    var list = $('#tcBreakdownList');
    if (list) {
      list.innerHTML =
        bkRow('dot-nps', '공백 포함 글자수', '모든 문자(줄바꿈·공백 포함)', won(r.charsWithSpace) + '<small>자</small>') +
        bkRow('dot-nps', '공백 제외 글자수', '스페이스·줄바꿈·탭 제외', won(r.charsNoSpace) + '<small>자</small>') +
        bkRow('dot-health', '단어 수', '공백으로 구분', won(r.words) + '<small>개</small>') +
        bkRow('dot-health', '줄 수', '줄바꿈 기준', won(r.lines) + '<small>줄</small>') +
        bkRow('dot-emp', '문장 수', '마침표·물음표·느낌표 기준', won(r.sentences) + '<small>개</small>') +
        bkRow('dot-emp', 'UTF-8 바이트', '한글 3·영문 1·이모지 4바이트', r.bytesUtf8.toLocaleString('ko-KR') + '<small>byte</small>') +
        bkRow('dot-tax', 'EUC-KR 바이트', '한글 2·영문 1바이트', r.bytesEucKr.toLocaleString('ko-KR') + '<small>byte</small>') +
        bkRow('dot-net', '원고지 환산', '200자 원고지 1매 기준 (올림)', r.manuscriptPages + '<small>매</small>');
    }
  }

  function init() {
    var ta = $('#tcInput');
    if (ta) {
      ta.addEventListener('input', render);
    }
    var tidy = $('#tcTidy');
    if (tidy) tidy.addEventListener('click', function () {
      if (!ta) return;
      ta.value = tidySpaces(ta.value); render(); toast('연속 공백과 빈 줄을 정리했어요');
    });
    var nl = $('#tcNewline');
    if (nl) nl.addEventListener('click', function () {
      if (!ta) return;
      ta.value = removeNewlines(ta.value); render(); toast('줄바꿈을 공백으로 바꿨어요');
    });
    var clear = $('#tcClear');
    if (clear) clear.addEventListener('click', function () {
      if (!ta) return;
      ta.value = ''; render(); ta.focus(); toast('내용을 지웠어요');
    });
    var copyBtn = $('#tcCopy');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      if (!ta) return;
      copyText(ta.value).then(function () { toast('글을 복사했어요 (' + lastResult.charsWithSpace.toLocaleString('ko-KR') + '자)'); })
        .catch(function () { toast('복사가 안 됐어요. 글을 길게 눌러 복사해 주세요'); });
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return finish();
});
