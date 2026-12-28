/* 全年可浏览的本地月历。标记计划和真实记录，不把缺少打卡当作失败。 */
(function (A) {
  'use strict';
  const { utils: U, domain: D, ui: UI, insights: I, store: S } = A;
  const { button, link, heading, to } = UI;
  function render(d) {
    const today = U.todayISO(), first = U.monthStart(d);
    const days = U.period(d, 'month'), start = U.diffDays(U.weekStart(first), first);
    const rows = I.entries();
    const cells = days.map(date => {
      const active = U.inPlan(date) || S.get().dayOverrides[date];
      const kind = active ? D.dayType(date) : '';
      const adjusted = !!S.get().dayOverrides[date];
      const facts = I.facts(date, rows);
      const label = date + ' ' + U.weekdayCN(date) + (kind ? (kind === 'high' ? ' 高碳' : ' 低碳') : '') +
        (adjusted ? ' 已手动调整' : '') + (facts.hasData ? ' 有记录' : '');
      return `<a class="cal-cell ${date === today ? 'current' : ''} ${date === d ? 'selected' : ''}"
        href="${to('today', date)}" aria-label="${label}" ${date === today ? 'aria-current="date"' : ''}>
        <b>${+date.slice(8)}</b>
        <span class="${kind}">${kind ? (kind === 'high' ? '高' : '低') : ''}${adjusted ? ' · 改' : ''}</span>
        ${facts.hasData ? '<i></i>' : ''}
      </a>`;
    }).join('');
    const meta = D.dayMeta(d), progress = D.completionOf(d);
    return `${UI.lead('日历', null, button('now', '回到今天', 'today'))}
      <div class="columns">
        <section class="panel calendar">
          <div class="split">
            ${button('month', '上个月', 'left', 'plain only', { n: -1 })}
            ${button('choose-date', d.slice(0, 4) + ' 年 ' + +d.slice(5, 7) + ' 月', 'calendar', 'plain')}
            ${button('month', '下个月', 'right', 'plain only', { n: 1 })}
          </div>
          <div class="cal-grid">${[...'一二三四五六日'].map(t => `<small>${t}</small>`).join('')}
            ${'<span></span>'.repeat(start)}${cells}</div>
          <p class="hint">圆点表示有实际记录。高 / 低是饮食计划，「改」表示手动调整。点任意日期进入当天。</p>
        </section>
        <section class="panel">
          ${heading('calendar', U.md(d) + ' · ' + U.weekdayCN(d))}
          <p>${A.templates.modes[A.plans.view(d).mode]}模式 · ${meta.inPlan || S.get().dayOverrides[d] ? meta.typeLabel : '饮食周期外'}</p>
          ${meta.inPlan ? `<p class="hint">饮食与训练已记录 ${progress.done} / ${progress.total} 项</p>` : ''}
          <div class="stack compact">
            ${link('today', d, '查看日程', 'clock', 'primary wide')}
            ${link('health', d, '饮食与训练', 'health', 'soft wide')}
            ${link('review', d, '查看复盘', 'review', 'soft wide')}
          </div>
        </section>
      </div>`;
  }
  A.actions.month = (b, d) => A.go('calendar', U.monthStart(d, +b.dataset.n));
  A.views.calendar = { render };
})(window.App);
