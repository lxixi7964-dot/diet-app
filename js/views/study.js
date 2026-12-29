/* 三条轨道互相独立。学习进度来自用户实际勾选或填入的用时。 */
(function (A) {
  'use strict';
  const { store: S, plans: P, templates: T, utils: U, ui: UI, insights: I, tasks } = A;
  const { heading, lead, segment, button, link, icon, field, form, commit } = UI;
  const { esc } = U;
  let selected = 'hcip', week = 0, limit = 8;
  const tracks = { hcip: 'HCIP', pte: 'CISP-PTE', cet: 'CET-4' };

  function goals(track, list) {
    const rows = S.get().goals.filter(g => g.track === track);
    return `<section class="panel">
      ${heading('target', '阶段目标', button('add-goal', '添加目标', 'add', 'text mini'))}
      ${rows.map(g => {
        const linked = list.filter(e => e.goalId === g.id);
        const stats = linked.length ? ' · 完成 ' + linked.filter(e => e.status === 'done').length + '/' + linked.length + ' 项' : '';
        return `<div class="task-row ${g.done ? 'done' : ''}">
          <button class="tick" role="checkbox" aria-label="${esc(g.name)}" aria-checked="${g.done}" data-act="goal-done" data-id="${esc(g.id)}"><span>${icon('check')}</span></button>
          <button class="row-text" data-act="edit-goal" data-id="${esc(g.id)}">
            <span class="row-title">${esc(g.name)}</span><small>${esc((g.date || '日期自定') + stats)}</small>
            ${g.note ? `<small class="note">${esc(g.note)}</small>` : ''}</button>
          ${button('edit-goal', '编辑' + g.name, 'edit', 'plain only', { id: g.id })}
        </div>`;
      }).join('') || UI.empty('target', '给下一阶段定一个小目标')}
    </section>`;
  }

  function render(d) {
    const track = selected;
    const log = P.studyLog(track);
    const day = P.view(d);
    const events = P.sorted(day.events.filter(e => e.track === track));
    const goalsForTrack = S.get().goals.filter(g => g.track === track);
    const completed = goalsForTrack.filter(g => g.done).length;
    const done = log.filter(e => e.status === 'done').length;
    const dates = U.period(d, 'week');
    const minutes = I.sum(log.filter(e => dates.includes(e.date)).map(e => e.spent));
    const past = log.filter(e => e.date !== d);
    return `${lead('学习', d, button('add-event', '添加学习', 'add', 'primary', { track }))}
      ${segment('学习轨道', tracks, track, 'track')}
      <div class="columns">
        <div class="stack">
          <section class="panel feature">
            <div class="heading"><h2>${icon('study')}${T.tracks[track]}</h2>
              <span class="tag">阶段目标 ${completed} / ${goalsForTrack.length}</span></div>
            <div class="stat-pair">
              <div><small>本周实际用时</small><strong>${I.label(minutes, ' 分钟')}</strong></div>
              <div><small>累计完成任务</small><strong>${done} 项</strong></div>
            </div>
            <progress aria-label="阶段目标进度" max="${goalsForTrack.length || 1}" value="${completed}"></progress>
            ${A.focusUI.launch(track)}
            ${track === 'pte' ? `<p class="hint">${T.boundaries}</p>` : ''}
          </section>
          <section class="panel">${heading('clock', U.md(d) + ' 的安排',
            button('add-event', track === 'cet' ? '添练习' : '添实验', 'add', 'text mini',
              { track, kind: track === 'cet' ? 'topic' : 'lab' }))}
            ${events.map(e => tasks.taskRow(e, d)).join('') || UI.empty('study', '这天还没有学习安排',
              '随时记一次学习，实际用时可以稍后补。', button('add-event', '记一次学习', 'add', 'soft', { track }))}
            ${events.length ? '<p class="hint">勾选完成，点标题补用时和笔记。</p>' : ''}
          </section>
          ${link('syllabus', d, '编辑 35 天学习模板', 'calendar', 'surface wide')}
        </div>
        <div class="stack">
          ${goals(track, log)}
          <section class="panel">${heading('history', '其他日期', `<small>${past.length} 项</small>`)}
            ${past.slice(0, limit).map(e => tasks.taskRow(e, e.date, 'log')).join('') ||
              UI.empty('note', '暂无其他日期的记录', '你添加或修改的学习任务会出现在这里。')}
            ${past.length > limit ? button('more-study', '查看更多', 'down', 'soft wide') : ''}
          </section>
        </div>
      </div>`;
  }

  function goalForm(id) {
    const g = S.get().goals.find(row => row.id === id) || {};
    form({ title: id ? '编辑阶段目标' : '添加阶段目标',
      body: `<p class="hint">${T.tracks[selected]}</p>
        ${field('name', '目标', g.name, 'text', 'required autofocus')}
        ${field('date', '目标日期 · 可选', g.date, 'date')}
        ${UI.area('note', '进度笔记', g.note)}${UI.check('done', '已完成', g.done)}`,
      tools: id ? button('delete-goal', '删除目标', 'trash', 'plain red', { id }) : '',
      save(f) {
        const name = UI.required(f.name);
        commit(s => {
          const target = id ? s.goals.find(row => row.id === id) : { id: S.uid(), track: selected };
          Object.assign(target, { name, date: f.date, note: f.note, done: !!f.done });
          if (!id) s.goals.push(target);
        });
      } });
  }

  function renderSyllabus(d) {
    const winter = S.get().ranges.filter(r => r.mode === 'winter').at(-1);
    const start = week * 7;
    return `${lead('35 天学习模板', null, link('study', d, '返回学习', 'left'),
      winter ? '寒假示例从 ' + winter.from + ' 起' : '设置寒假日期范围后应用')}
      ${segment('学习周', { 0: '第 1 周', 1: '第 2 周', 2: '第 3 周', 3: '第 4 周', 4: '第 5 周' }, week, 'syllabus-week')}
      <section class="panel">
        ${heading('study', T.weekNames[week])}
        <p class="hint">点每一天修改主题。时间与时长在日程模板中设置。第 4 周原理、实验和英语计划时长减半。已编辑过的日期保持原样。</p>
        <div class="lesson-grid">
        ${S.get().syllabus.slice(start, start + 7).map((lesson, i) => {
          const n = start + i;
          const date = winter && U.addDays(winter.from, n);
          return `<button class="lesson" data-act="edit-lesson" data-index="${n}">
            <b>第 ${n + 1} 天 ${date && date <= winter.to ? ' · ' + U.md(date) : ''}${icon('edit')}</b>
            ${Object.entries(T.slots).map(([key, name]) => lesson[key] ?
              `<span><small>${name}</small>${esc(lesson[key])}</span>` : '').join('')}</button>`;
        }).join('')}</div>
        <p class="hint">${T.boundaries}</p>${link('settings', d, '管理日期范围与时间', 'settings', 'text')}
      </section>`;
  }

  function selectTrack(id) { selected = id; limit = 8; }
  Object.assign(A.actions, {
    track(b) { selectTrack(b.dataset.value); A.redraw(); },
    'more-study'() { limit += 10; A.redraw(); },
    'add-goal': () => goalForm(),
    'edit-goal': b => goalForm(b.dataset.id),
    'goal-done': b => commit(s => {
      const row = s.goals.find(g => g.id === b.dataset.id);
      row.done = !row.done;
    }, '已更新目标'),
    'delete-goal': b => UI.confirm('删除目标？', '关联的学习记录会保留。',
      () => commit(s => { s.goals = s.goals.filter(g => g.id !== b.dataset.id); }, '目标已删除'), '删除', true),
    'syllabus-week'(b) { week = +b.dataset.value; A.redraw(); },
    'edit-lesson'(b) {
      const n = +b.dataset.index;
      const row = S.get().syllabus[n];
      form({ title: '编辑第 ' + (n + 1) + ' 天',
        body: Object.entries(T.slots).map(([key, name]) => field(key,
          name + (key === 'pte' ? ' · 留空则不安排' : ''), row[key])).join('') +
          `<p class="hint">${T.boundaries}</p>`,
        save(f) { commit(s => { s.syllabus[n] = f; }, '已保存学习主题'); } });
    }
  });
  A.views.study = { render, selectTrack };
  A.views.syllabus = { render: renderSyllabus };
})(window.App);
