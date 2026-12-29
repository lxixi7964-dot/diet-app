/* 今天的安排与学习、复盘共用日程 id，概览只读实际记录。 */
(function (A) {
  'use strict';
  const { store: S, utils: U, ui: UI, plans: P, templates: T, insights: I, tasks: Tasks } = A;
  const { button, link, icon, heading, to } = UI;

  function hero(d, day) {
    const today = U.todayISO();
    const dates = U.period(d, 'week').map((date, i) =>
      `<a class="weekday ${date === d ? 'selected' : ''} ${date === today ? 'current' : ''}"
        href="${to('today', date)}" data-date="${date}" aria-label="${date} ${U.weekdayCN(date)}"
        ${date === d ? 'aria-current="date"' : ''}>
        <span>${'一二三四五六日'[i]}</span><b><i aria-hidden="true"></i>${+date.slice(8)}</b></a>`).join('');
    return `<div class="hero">
      <div class="day-tools">
        <h1><button type="button" data-act="choose-date" aria-label="${d}，选择日期或打开月历">
          <span>${U.md(d)}</span></button></h1>
        <div class="mode-tools"><button type="button" class="mode" data-act="mode" aria-haspopup="dialog">
          ${T.modes[day.mode]}模式${icon('down')}</button>
        ${link('settings', d, '设置', 'settings', 'only plain gear')}</div>
      </div>
      <div class="week-strip" role="group" aria-label="本周日期">${dates}</div>
      ${d !== today ? `<div class="return-day"><span>${d.slice(0,4)} 年 · ${U.weekdayCN(d)}</span>${button('now', '回到今天', 'undo', 'text mini')}</div>` : ''}
    </div>`;
  }

  function focus(d, day) {
    const tasks = day.focus.map(id => day.events.find(e => e.id === id));
    return `<section class="panel priorities">
      ${heading('', '三件要事', button('edit-focus', '编辑三件要事', 'edit', 'only plain'))}
      ${tasks.map((e, i) => e ? Tasks.taskRow(e, d, 'focus') :
        button('add-event', '添加第' + '一二三'[i] + '项重点', 'add', 'empty-focus plain', { pos: i })).join('')}
    </section>`;
  }

  function summary(d) {
    const x = I.facts(d);
    const health = x.meals ? x.meals + ' 餐' : x.training ? (x.training.rest ? '已休息' : '已训练') :
      x.hasHealth ? '已记录' : '未记录';
    const money = x.totals.expense == null ? (x.totals.missing ? '未填写' : '未记录') :
      U.money(x.totals.expense) + (x.totals.missing ? '*' : '');
    const tiles = [
      ['study', '学习', x.study.minutes != null ? x.study.minutes + ' 分钟' : x.study.done ? '完成 ' + x.study.done + ' 项' : '未记录'],
      ['health', '健康', health], ['ledger', '支出', money]
    ];
    return `<section class="panel overview">
      ${heading('', d === U.todayISO() ? '今日概览' : '当日概览',
        d === U.todayISO() ? `<a href="${to('review',d)}" class="evening-entry" hidden>${icon('moon')}回顾今天</a>` : '')}
      <div class="tiles">${tiles.map(([key, label, value]) =>
        `<a href="${to(key, d)}" class="tile ${key}"><span>${icon(key)}${label}</span>
          <strong>${U.esc(value)}</strong></a>`).join('')}</div>
      ${x.totals.missing && x.totals.expense != null ? '<small>* 另有采购金额未填写</small>' : ''}
    </section>`;
  }

  function timeline(d, day) {
    const events = P.sorted(day.events);
    return `<section class="panel schedule">
      <details data-state="timeline" open>
        <summary><span class="h2">${d === U.todayISO() ? '今日安排' : '当日安排'}</span><span class="counter"><span id="when"></span>${icon('down')}</span></summary>
        ${day.mode === 'winter' && day.index >= 0 && day.index < 35 ?
          `<p class="hint">寒假第 ${day.index + 1} 天 · ${T.weekNames[Math.floor(day.index / 7)]}</p>` : ''}
        <div class="timeline-events${d === U.todayISO() ? ' is-today' : ''}" data-agenda="${d}"><i class="now-line" hidden aria-hidden="true"></i>${events.map(e => Tasks.taskRow(e, d, 'timeline')).join('') ||
          '<p class="hint">这天还没有安排，随时可以添加。</p>'}</div>
      </details>
      <div class="actions day-add">${button('add-event', '添加日程', 'add', 'text')}
        ${button('add-money', '记一笔', 'ledger', 'text')}</div>
    </section>`;
  }

  function render(d) {
    const day = P.view(d);
    return `${hero(d, day)}
      <div class="dashboard">
        <div class="stack">${focus(d, day)}${summary(d)}</div>
        <div class="stack">${timeline(d, day)}
          <a class="quick-review" href="${to('review', d)}">
            <span><b>${d === U.todayISO() ? '回顾今天' : '回顾这一天'}</b>
            <small>${S.get().journals[d] ? '继续写复盘' : '写下收获，或生成复盘文本'}</small></span>${icon('right')}</a>
        </div>
      </div>${A.appearance.footer()}`;
  }

  A.actions['edit-focus'] = (_, d) => {
    const day = P.view(d);
    const choices = [['', '暂时留空'], ...P.sorted(day.events).map(e => [e.id, (e.time ? e.time + '　' : '') + e.title])];
    UI.form({ title: '编辑三件要事', body:
      day.focus.map((id, i) => UI.select('pin' + i, '第' + '一二三'[i] + '项', choices, id || '')).join('') +
      '<p class="hint">移出重点后仍保留在日程里。长按重点标题可拖动排序，左滑可编辑、延期或跳过。</p>',
      tools: button('add-event', '新建日程', 'add', 'text'),
      save(f) {
        const focus = [f.pin0 || null, f.pin1 || null, f.pin2 || null];
        const filled = focus.filter(Boolean);
        if (new Set(filled).size !== filled.length) throw Error('同一件事只能选一次。');
        if (filled.some(id => !P.event(d, id))) throw Error('日程已更改，请重新选择。');
        UI.commit(s => { s.days[d] = { ...P.view(d), focus }; }, '已更新三件要事');
      }
    });
  };

  A.actions.mode = (anchor, d) => {
    const info = P.modeInfo(d);
    const fallback = info.range?.mode || S.get().baseMode;
    const choices = [['', '跟随日期范围'], ...Object.entries(T.modes).map(([k, v]) => [k, v + '模式'])];
    UI.form({ anchor: anchor.matches('.mode') ? anchor : null, title: U.md(d) + '的模式', body: `<p class="hint">仅调整当天，保留手动安排和实际记录。</p>
      <fieldset class="mode-list" aria-label="当日安排">
        ${choices.map(([key, label]) => `<label class="mode-row">
          <input type="radio" name="mode" value="${key}" ${(info.override || '') === key ? 'checked' : ''}>
          <span>${label}</span>${key ? '' : `<small>${T.modes[fallback]}</small>`}${icon('check')}</label>`).join('')}
      </fieldset>
      ${link('settings', d, '编辑日期范围与模板', 'settings', 'text wide')}`,
      submit: '应用到这一天', save(f) {
        UI.commit(() => P.switchMode(d, f.mode), '已更新单日模式');
      } });
  };
  A.views.today = { render };
})(window.App);
