/* views/calendar.js — 30 天月历：低碳/高碳、完成度、点开某天 */
(function () {
  'use strict';
  var App = window.App;
  var C = App.config, U = App.utils, D = App.domain;

  var DOW = ['一', '二', '三', '四', '五', '六', '日']; // 周一开头

  function render(container) {
    var start = U.parseISO(C.START_DATE);
    var end = U.parseISO(U.addDays(C.START_DATE, C.TOTAL_DAYS - 1));
    var today = U.todayISO();

    var html = '<div class="day-head compact"><div class="day-top"><div class="day-title-group"><h1 class="day-date">训练日历</h1>' +
      '<div class="day-sub">' + C.START_DATE + ' 起 · 共 ' + C.TOTAL_DAYS + ' 天</div></div></div></div>';

    var y = start.getFullYear(), m = start.getMonth();
    var endY = end.getFullYear(), endM = end.getMonth();

    while (y < endY || (y === endY && m <= endM)) {
      html += monthGrid(y, m, today);
      m++;
      if (m > 11) { m = 0; y++; }
    }

    html += '<div class="legend cal-legend">' +
      '<span><i class="tag-low"></i>低碳日</span>' +
      '<span><i class="tag-high"></i>高碳日</span>' +
      '<span><i class="tag-adj"></i>已调整</span>' +
      '<span>点某天看那天的清单</span></div>';

    container.innerHTML = html;
    bind(container);
  }

  function monthGrid(y, m, today) {
    var first = new Date(y, m, 1);
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var lead = (first.getDay() + 6) % 7; // 周一开头
    var cells = '';

    for (var i = 0; i < lead; i++) cells += '<div class="cal-cell empty"></div>';

    for (var d = 1; d <= daysInMonth; d++) {
      var iso = y + '-' + U.pad2(m + 1) + '-' + U.pad2(d);
      if (!U.inPlan(iso)) {
        cells += '<div class="cal-cell outside"><span class="cal-num">' + d + '</span></div>';
        continue;
      }
      var high = D.dayType(iso) === 'high';
      var overridden = D.isOverridden(iso);
      var comp = D.completionOf(iso);
      var pct = Math.round(comp.ratio * 100);
      var cls = 'cal-cell plan ' + (high ? 'high' : 'low');
      if (comp.ratio >= 1) cls += ' completed';
      if (iso === today) cls += ' today';
      var spoken = (m + 1) + ' 月 ' + d + ' 日，' + (high ? '高碳日' : '低碳日') +
        (overridden ? '（已手动调整）' : '') +
        '，完成 ' + pct + '%' + (comp.ratio >= 1 ? '，已全部完成' : '') + (iso === today ? '，今天' : '');
      cells += '<button class="' + cls + '" data-day="' + iso + '" aria-label="' + spoken + '">' +
        '<span class="cal-num">' + d + '</span>' +
        '<span class="cal-tag">' + (high ? '高' : '低') + '</span>' +
        '<span class="cal-prog"><i style="width:' + pct + '%"></i></span>' +
        (overridden ? '<span class="cal-adj" title="已手动调整"></span>' : '') +
        (comp.ratio >= 1 ? '<span class="cal-check">✓</span>' : '') +
        '</button>';
    }

    return '<div class="cal-month">' +
      '<div class="cal-title">' + y + ' 年 ' + (m + 1) + ' 月</div>' +
      '<div class="cal-grid cal-dow">' + DOW.map(function (x) { return '<div class="cal-dowcell">' + x + '</div>'; }).join('') + '</div>' +
      '<div class="cal-grid">' + cells + '</div></div>';
  }

  function bind(container) {
    container.querySelectorAll('button[data-day]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var iso = btn.getAttribute('data-day');
        if (App.goDay) App.goDay(iso);
      });
    });
  }

  App.views = App.views || {};
  App.views.calendar = { render: render };
})();
