/* 今日 · 共享本地日期、三项重点、进度和可折叠时间表。 */
(function (A) {
  'use strict';
  const { store: S, utils: U, ui: UI, plans: P, templates: T, insights: I, tasks: Tasks } = A;
  const { button, link, icon, heading, to } = UI;

  // 纯矢量远山与水面。所有颜色随主题切换，无网络图片与持续动画。
  function landscape() {
    const trees = Array.from({ length: 48 }, (_, i) => {
      const x = 490 + i * 4.65;
      const h = 3 + Math.abs(Math.cos(13 * i)) * (3 + i * .43);
      const y = 168 - Math.pow(i / 48, 1.3) * 32 + 2 * Math.cos(i * .3);
      return `M${x} ${y}l${h * .24} -${h}l${h * .24} ${h + 2}Z`;
    }).join('');
    return `<svg class="landscape" viewBox="0 0 700 235" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop stop-color="var(--zenith)"/><stop offset=".62" stop-color="var(--horizon)"/>
          <stop offset="1" stop-color="var(--water)"/>
        </linearGradient>
        <radialGradient id="halo"><stop stop-color="var(--sun)" stop-opacity=".8"/>
          <stop offset="1" stop-color="var(--sun)" stop-opacity="0"/></radialGradient>
        <linearGradient id="peaks" x1="0" y1="0" x2="0" y2="1">
          <stop stop-color="var(--ridge)"/><stop offset="1" stop-color="var(--haze)"/>
        </linearGradient>
        <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1">
          <stop stop-color="var(--horizon)"/><stop offset="1" stop-color="var(--water)"/>
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0h700v235H0z"/>
      <circle cx="548" cy="94" r="115" fill="url(#halo)"/>
      <circle cx="548" cy="94" r="33" fill="var(--sun)"/>
      <path fill="none" stroke="var(--sun)" opacity=".7" stroke-width="1.5" d="M446 80h84m-127 9h61m80 12h87M607 62h93m-60-6h32"/>
      <path fill="url(#peaks)" opacity=".56" d="M0 88l132 44 70-26 50 15 60-16 34-17 36 18 39-12 18 10 25-7 19 10 11-3 26 12 33 6 54-27 17 5 39-20 37 14v80H0z"/>
      <path fill="url(#peaks)" d="M0 140l215-9 86-16 48 18 63-21 41 9 35-7 29 14 21 4 52-13 30-8 30-19 12 3 38-21v96H0z"/>
      <path fill="var(--ridge)" opacity=".75" d="M700 103l-33 8-42 19-47 9-25 10-79 11h226z"/>
      <path fill="var(--water)" d="M0 116l210 6 37-18 30 9 26 14 53 3 42 16 46 4 73 14H0z"/>
      <path fill="url(#lake)" d="M0 158h700v77H0z"/>
      <path fill="var(--ridge)" opacity=".8" d="M0 126l85 6 60-18 58 21 81 6 62 14 60 3 50 7-124 5L0 184z"/>
      <path fill="var(--pine)" opacity=".87" d="M495 168c77-8 145-20 205-33v37l-100-2-133-1z ${trees}"/>
      <path fill="var(--pine)" opacity=".16" d="M488 170l212 1v38l-49-15-48-7-35-8z"/>
      <path fill="none" stroke="var(--sun)" stroke-linecap="round" stroke-width="1.4" opacity=".8" d="M529 161h38m-28 3h14m-17 8h23m-38 4h40m-18 5h32m-49 7h22m-15 5h43m-81 8h67"/>
      <path fill="none" stroke="var(--ridge)" opacity=".43" d="M321 174h135m-53 5h88m105 5h86m-366 7h32m20 3h77m24 16h117"/>
      <path class="birds" fill="none" stroke="var(--pine)" opacity=".8" stroke-linecap="round" stroke-width="1.65" d="M417 58q5-2 9 2 3-6 9-7m14-13q5 0 9 5 3-5 9-5m23 26q-5 0-8 4-4-4-8-3"/>
    </svg>`;
  }

  function hero(d, day) {
    const today = U.todayISO();
    const week = U.period(d, 'week');
    const days = week.map((date, i) => `<a class="weekday ${date === d ? 'selected' : ''} ${date === today ? 'current' : ''}"
      href="${to('today', date)}" aria-label="${date} ${U.weekdayCN(date)}" ${date === d ? 'aria-current="date"' : ''}>
      <span>${ '一二三四五六日'[i]}</span><b>${+date.slice(8)}</b></a>`).join('');
    return `<section class="hero">${landscape()}
      <div class="hero-copy"><div class="eyebrow">${d === today ? '今天' : d.slice(0, 4) + ' 年'}<i></i>星期${U.weekdayCN(d).slice(1)}</div>
      <h1><button type="button" data-act="choose-date">${U.md(d)}${icon('down')}</button></h1>
      <div class="row-start"><button class="mode" data-act="mode">${icon(day.mode)}${T.modes[day.mode]}模式${icon('down')}</button>
      ${d !== today ? button('now', '回今天', '', 'plain mini') : ''}</div></div>
      <div class="week-strip" aria-label="本周日期">${days}</div></section>`;
  }

  function focus(d, day) {
    const tasks = day.focus.map(id => day.events.find(e => e.id === id));
    const count = tasks.filter(e => e?.status === 'done').length;
    return `<section class="panel priorities">
      ${heading('flag', '三件要事', `<span class="count"><b>${count}</b> / 3</span>`)}
      ${tasks.map((e, i) => e ? Tasks.taskRow(e, d, 'focus') :
        button('add-event', '添加第' + '一二三'[i] + '项重点', 'add', 'empty-focus plain', { pos: i })).join('')}
    </section>`;
  }

  function summary(d, day) {
    const rows = I.entries();
    const x = I.facts(d, rows);
    const week = U.period(d, 'week');
    const totals = I.totals(rows.filter(r => week.includes(r.date)));
    const budget = I.budget(d, totals);
    const health = x.meals ? x.meals + ' 餐' : x.training ? (x.training.rest ? '已休息' : '已训练') :
      x.hasHealth ? '已记录' : (U.inPlan(d) || S.get().dayOverrides[d] ? A.domain.dayMeta(d).typeLabel : '未记录');
    const money = x.totals.expense != null ? U.money(x.totals.expense) : x.totals.missing ? '未填写' : '未记录';
    const tiles = [
      ['study', '学习', x.study.minutes != null ? x.study.minutes + ' 分钟' : x.study.done ? '完成 ' + x.study.done + ' 项' : day.events.filter(e => e.track).length + ' 项计划',
        x.study.minutes == null && !x.study.done ? '用时未记录' : '已完成 ' + x.study.done + ' 项'],
      ['health', '健康', health, x.training ? x.training.title : x.hasHealth ? '饮食与运动' : '暂未记录'],
      ['ledger', '支出', money, x.totals.missing ? '有金额待填' : budget.limit != null ?
        '周余 ' + U.money(budget.balance) + (totals.missing ? '*' : '') : '生活账本']
    ];
    return `<section class="panel overview">
      ${heading('review', d === U.todayISO() ? '今日概览' : '当日概览', button('add-money', '记一笔', 'add', 'text mini'))}
      <div class="tiles">${tiles.map(([key, label, main, note]) =>
        `<a href="${to(key, d)}" class="tile ${key}"><span>${icon(key)}${label}</span><strong>${U.esc(main)}</strong><small>${U.esc(note)}</small></a>`
      ).join('')}</div>${totals.missing && budget.limit != null ? '<small>* 周余额仅扣除已知金额</small>' : ''}</section>`;
  }

  function timeline(d, day) {
    const events = P.sorted(day.events);
    return `<section class="panel schedule">
      <details data-state="timeline" open>
        <summary><span class="h2">${icon('clock')}时间表</span><span class="counter">${events.length} 项 ${icon('down')}</span></summary>
        ${day.mode === 'winter' && day.index >= 0 && day.index < 35 ?
          `<p class="hint">寒假第 ${day.index + 1} 天 · ${T.weekNames[Math.floor(day.index / 7)]}</p>` : ''}
        ${events.map(e => Tasks.taskRow(e, d, 'timeline')).join('') || '<p class="hint">这里留给自由安排的时间。</p>'}
      </details>
      ${button('add-event', '添加日程', 'add', 'soft wide')}
    </section>`;
  }

  function render(d) {
    const day = P.view(d);
    return `${hero(d, day)}<div class="dashboard">
      <div class="stack">${focus(d, day)}${summary(d, day)}</div>
      <div class="stack">${timeline(d, day)}
      <a class="quick-review" href="${to('review', d)}">${icon('note')}
        <span><b>${d === U.todayISO() ? '回顾今天' : '回顾这一天'}</b><small>${S.get().journals[d] ? '继续写复盘' : '写下收获，或生成复盘文本'}</small></span>${icon('arrow')}</a>
      </div>
    </div>`;
  }

  A.actions.mode = (_, d) => {
    const info = P.modeInfo(d);
    const current = P.view(d).mode;
    const fallback = info.range?.mode || S.get().baseMode;
    UI.form({ title: '切换单日模式', body: `<p class="hint">${d} · 当前为${T.modes[current]}模式。
      仅替换这天未改动的示例，保留手动任务、笔记与实际记录。</p>
      ${UI.select('mode', '当日安排', { '': '跟随日期范围（' + T.modes[fallback] + '）', ...T.modes }, info.override || '')}
      ${link('settings', d, '编辑日期范围与模板', 'settings', 'text wide')}`,
      submit: '应用到这一天', save(f) {
        UI.commit(() => P.switchMode(d, f.mode), '已更新单日模式');
      } });
  };
  A.views.today = { render };
})(window.App);
