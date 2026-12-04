/* utils.js — 日期、格式化、通用小工具 */
(function () {
  'use strict';
  var App = window.App;
  var C = App.config;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function toISO(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  function parseISO(iso) {
    var p = String(iso).split('-');
    return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
  }

  function addDays(iso, n) {
    var d = parseISO(iso);
    d.setDate(d.getDate() + n);
    return toISO(d);
  }

  // b - a 的整天数（用 UTC 避免夏令时）
  function diffDays(aISO, bISO) {
    var a = parseISO(aISO), b = parseISO(bISO);
    var ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    var ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((ub - ua) / 86400000);
  }

  function todayISO() { return toISO(new Date()); }

  function weekdayCN(iso) { return C.WEEKDAY_CN[parseISO(iso).getDay()]; }

  function dayNumber(iso) { return diffDays(C.START_DATE, iso) + 1; }

  function inPlan(iso) { var n = dayNumber(iso); return n >= 1 && n <= C.TOTAL_DAYS; }

  function isHigh(iso) { var n = dayNumber(iso); return n >= 1 && n <= C.TOTAL_DAYS && n % 4 === 0; }

  function dayType(iso) { return isHigh(iso) ? 'high' : 'low'; }

  function round2(n) { return Math.round(n * 100) / 100; }

  function num(n) {
    if (n == null || !isFinite(n)) return '0';
    return String(round2(n));
  }

  function money(n) {
    if (n == null || !isFinite(n)) return '—';
    return '¥' + num(n);
  }

  function moneyOrDash(n) { return (n == null || !isFinite(n) || n <= 0) ? '—' : money(n); }

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  // 移动平均，窗口 window；返回与输入等长数组
  function movingAvg(values, window) {
    var out = [];
    for (var i = 0; i < values.length; i++) {
      var start = Math.max(0, i - window + 1);
      var sum = 0, cnt = 0;
      for (var j = start; j <= i; j++) {
        if (values[j] != null && isFinite(values[j])) { sum += values[j]; cnt++; }
      }
      out.push(cnt ? sum / cnt : null);
    }
    return out;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  App.utils = {
    pad2: pad2, toISO: toISO, parseISO: parseISO, addDays: addDays, diffDays: diffDays,
    todayISO: todayISO, weekdayCN: weekdayCN, dayNumber: dayNumber, inPlan: inPlan,
    isHigh: isHigh, dayType: dayType, round2: round2, num: num, money: money,
    moneyOrDash: moneyOrDash, clamp: clamp, movingAvg: movingAvg, esc: esc
  };
})();
