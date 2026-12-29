/* 今日与学习共用的日程编辑器。 */
(function (A) {
  'use strict';
  const { store: S, plans: P, templates: T, utils: U, ui: UI } = A;
  const { esc } = U;
  const { button, icon, field, area, number, select, value, form, commit } = UI;

  function taskRow(e, d, layout = 'list') {
    const done = e.status === 'done', postponed = e.status === 'deferred';
    const simple = layout === 'focus';
    const parts = [];
    if (layout === 'log') parts.push(e.date);
    if (e.track && !simple && layout !== 'log') parts.push(T.tracks[e.track].split(' · ')[0]);
    if (e.kind === 'lab' && !simple) parts.push('实验');
    if (!simple && e.minutes && !done) parts.push('计划 ' + e.minutes + ' 分钟');
    if (!simple && e.spent != null) parts.push('实际 ' + e.spent + ' 分钟');
    if (e.status === 'skipped') parts.push('已跳过');
    if (postponed) parts.push('延至 ' + U.shortDate(e.movedTo));
    if (done && !simple) parts.push(e.spent == null ? '已完成 · 用时未填' : '已完成');
    if (e.from && !simple) parts.push('从 ' + U.shortDate(e.from) + ' 延期');
    const attrs = { id: e.id, date: d };
    const mark = postponed ?
      UI.link('today', e.movedTo, '查看延期当天', 'arrow', 'plain only') :
      `<button type="button" class="tick" data-act="toggle-event" ${UI.data(attrs)}
       role="checkbox" aria-checked="${done}" aria-label="${esc(e.title)}"><span>${icon('check')}</span></button>`;
    if (layout === 'timeline') {
      const when = e.time || '随时';
      const status = postponed ? '延至 ' + U.shortDate(e.movedTo) : e.status === 'skipped' ? '已跳过' :
        e.spent != null ? '实际 ' + e.spent + ' 分钟' : '';
      return `<div class="task-row timeline ${e.status}">${mark}
        <button type="button" class="row-text" data-act="edit-event" ${UI.data(attrs)}>
          <time>${esc(when)}</time><span class="row-title">${esc(e.title)}
          ${status ? `<small>${esc(status)}</small>` : ''}</span>
        </button></div>`;
    }
    return `<div class="task-row ${layout} ${e.status}">
      ${mark}
      <button type="button" class="row-text" data-act="edit-event" ${UI.data(attrs)}>
        <span class="row-title">${esc(e.title)}</span>
        ${parts.length ? `<small>${esc(parts.join(' · '))}</small>` : ''}
        ${!simple && e.note ? `<small class="note">${esc(e.note)}</small>` : ''}</button>
      ${simple ? '' : button('edit-event', '编辑' + e.title, 'more', 'only plain', attrs)}
    </div>`;
  }

  function goalOptions(track, id) {
    const list = S.get().goals.filter(g => g.track === track).map(g => [g.id, g.name]);
    return UI.options([['', '暂不关联'], ...list], id);
  }

  function editor(d, id, position, track = '', kind = 'topic') {
    const day = P.view(d);
    const e = id ? P.event(d, id) :
      { title: '', time: '', track, kind, status: 'pending', note: '' };
    if (!e) throw Error('找不到此项，请刷新后重试。');
    if (e.status === 'deferred') {
      form({ title: '已延期', body: `<p>${esc(e.title)} · 已移至 ${esc(e.movedTo)}</p>
        <p>原日实际用时　${e.spent == null ? '未记录' : e.spent + ' 分钟'}</p>
        <p class="note">${esc(e.note)}</p>${UI.link('today', e.movedTo, '前往新日期', 'arrow', 'primary wide')}`, cancel: '返回' });
      return;
    }
    const focus = position ?? (id ? day.focus.indexOf(id) : -1);
    const states = { pending: '待完成', done: '已完成', skipped: '已跳过' };
    const body = `
      ${field('title', '主题或任务', e.title, 'text', 'autofocus required placeholder="想做什么？"')}
      ${id && e.status === 'pending' ? `<div class="actions">${button('defer-event', '延期', 'clock', 'soft', {date:d,id})}
        ${button('skip-event', '跳过', 'skip', 'soft', {date:d,id})}</div>` : ''}
      <div class="pair">${field('date', '日期', d, 'date', 'required')}${field('time', '时间 · 可留空', e.time, 'time')}</div>
      <div class="pair">${select('track', '所属轨道', { '': '日常安排', ...T.tracks }, e.track)}
        ${select('kind', '类型', { topic: '一般任务 / 知识点', lab: '实验任务' }, e.kind)}</div>
      <p data-boundary class="hint">${T.boundaries}</p>
      <label class="field" data-goal><span>关联阶段目标</span><select name="goalId"></select></label>
      <div class="pair">${number('minutes', '计划分钟 · 可选', e.minutes)}
        ${number('spent', '实际分钟 · 可选', e.spent)}</div>
      <div class="pair">${select('status', '状态', states, e.status)}
        ${select('focus', '设为重点', [['-1', '仅时间表'], ['0', '第一项'], ['1', '第二项'], ['2', '第三项']], focus)}</div>
      ${area('note', '笔记 · 仅在本机保存', e.note, 2)}
      <p class="hint">调整重点只更换展示位置，原任务仍留在时间表。延期会把已记用时与笔记留在原日。</p>`;
    const attrs = { date: d, id };
    const tools = id ? button('delete-event', '删除', 'trash', 'plain red', attrs) : '';

    form({ title: id ? '编辑任务' : track ? '添加学习记录' : focus >= 0 ? '添加重点' : '添加日程',
      body, tools, mount(el) {
        function update() {
          const selected = el.elements.track.value;
          el.querySelector('[data-boundary]').hidden = selected !== 'pte';
          el.querySelector('[data-goal]').hidden = !selected;
          el.elements.goalId.innerHTML = goalOptions(selected, e.goalId);
        }
        el.elements.track.onchange = update;
        update();
      },
      save(f) {
        const title = UI.required(f.title);
        commit(() => P.saveEvent(d, f.date, { id, title, time: f.time, minutes: value(f.minutes),
          spent: value(f.spent), note: f.note, kind: f.kind, track: f.track,
          goalId: f.goalId, status: f.status }, Number(f.focus)), '已保存到 ' + U.md(f.date));
        if (A.route().page === 'study' && f.track) A.views.study.selectTrack(f.track);
        if (f.date !== d || A.route().date !== d) A.go(A.route().page, f.date);
        else if (A.route().page === 'study') A.redraw();
      }
    });
  }

  Object.assign(A.actions, {
    'add-event': (b, d) => editor(d, '', b.dataset.pos == null ? -1 : +b.dataset.pos, b.dataset.track, b.dataset.kind),
    'edit-event': b => editor(b.dataset.date, b.dataset.id),
    'toggle-event'(b) {
      const { date, id } = b.dataset;
      commit(() => P.toggle(date, id), '');
    },
    'skip-event'(b) {
      const { date, id } = b.dataset;
      commit(() => P.saveEvent(date, date, { id, status: 'skipped' }), '已跳过，随时可以再安排');
      UI.close();
    },
    'defer-event'(b) {
      const { date, id } = b.dataset;
      form({ title: '延期到哪天', body: field('date', '新日期', U.addDays(date, 1), 'date', 'required') +
        '<p class="hint">将原任务的计划移至新日期，不复制实际记录。</p>',
        submit: '确认延期', save(f) { commit(() => P.defer(date, id, f.date), '已延期至 ' + U.md(f.date)); } });
    },
    'delete-event'(b) {
      const { date, id } = b.dataset;
      UI.confirm('删除此任务？', '该日的任务、实际用时与笔记将一起删除。其他日期与模板不变。',
        () => commit(() => P.remove(date, id), '已删除'), '删除', true);
    }
  });
  A.tasks = { taskRow, editor };
})(window.App);
