/* 本地偏好、模式范围、可编辑模板与可回退备份。 */
(function (A) {
  'use strict';
  const { config: C, utils: U, store: S, ui: UI, templates: T, insights: I } = A;
  const { button, icon, link, heading, select, segment, number, field, form, commit, download } = UI;
  const { esc } = U;
  let editingMode = 'school';
  const today = U.todayISO;
  const backupName = name => 'daily-rhythm-' + name + '-' + today() + '.json';
  const weekdayNames = [1, 2, 3, 4, 5, 6, 0];

  function scheduleSettings(s, d) {
    const ranges = s.ranges.map(r =>
      `<div class="split item"><div><b>${T.modes[r.mode]}模式</b><small>${r.from} 至 ${r.to}</small></div>
        ${button('edit-range', '编辑' + T.modes[r.mode] + '日期范围', 'edit', 'only plain', { id: r.id })}</div>`);
    const rows = s.templates[editingMode].map(row => {
      const days = row.days?.length ? row.days.map(v => C.WEEKDAY_CN[v]).join(' ') : '每天';
      const repeat = row.slot === 'pte' ? '按学习模板安排' : days;
      return `<div class="split item">
        <div><b>${esc(row.title)}</b><small>${esc(row.time || '随时')} · ${row.minutes ? row.minutes + ' 分钟 · ' : ''}
          ${repeat}${row.track ? ' · ' + T.tracks[row.track] : ''}</small></div>
        ${button('edit-template', '编辑' + row.title, 'edit', 'only plain', { id: row.id })}</div>`;
    });
    return `<section class="panel">
        ${heading('calendar', '模式与日期', button('add-range', '加范围', 'add', 'text mini'))}
        <p class="hint">默认模式</p>
        ${segment('默认模式', T.modes, s.baseMode, 'base-mode')}
        ${ranges.join('') || '<p class="hint">尚未设置日期范围。</p>'}
        <p class="hint">范围含首尾两天。单日调整优先，重叠时列表中靠后的范围优先。已编辑过的日程保留快照。</p>
        ${button('mode', '调整 ' + U.md(d) + ' 的模式', 'edit', 'soft wide')}
      </section>
      <section class="panel">
        ${heading('clock', '日程模板', button('add-template', '加日程', 'add', 'text mini'))}
        ${segment('编辑模式模板', T.modes, editingMode, 'choose-template')}
        ${rows.join('') || UI.empty('free', '自由安排', '可以留白，也可以加上固定的日程。')}
        <p class="hint">模板仅用于生成未编辑的日程，前三项默认列为重点。任何一天都可跳过、延期或单独修改。</p>
        ${link('syllabus', d, '编辑 35 天学习模板', 'study', 'soft wide')}
      </section>`;
  }

  function backupLinks() {
    let html = '';
    try {
      for (const [key, name] of [['upgrade', '升级前原件'], ['import', '上次替换前的备份']]) {
        if (S.backup(key) !== null) {
          html += button('download-old', '下载' + name, 'backup', 'text wide', { key });
        }
      }
    } catch { /* 存储被浏览器禁用时仍显示恢复说明。 */ }
    return html;
  }

  function recovery() {
    const { error, original } = S.status();
    if (error && original === null) return `<section class="panel recovery">
      <div class="brand-icon" aria-hidden="true"></div>
      <h1>无法读取本机记录</h1>
      <p>${esc(error)}</p>
      <p class="hint">请确认浏览器允许此站点存储数据，然后重新读取。请勿清除原有站点数据。</p>
      ${button('reload', '重新读取', 'history', 'primary wide')}
    </section>`;
    return `<section class="panel recovery">
      <div class="brand-icon">${icon('logo')}</div>
      <h1>${error ? '原始记录已保留' : '先备份，再升级'}</h1>
      <p>${error ? esc(error) : '发现旧版饮食训练记录。请关闭其他旧版页面，下载原始 JSON 并妥善保管。确认升级后，V2.2 会保留一份升级前副本。'}</p>
      <p class="hint">备份包含全部私人记录。当前还没有修改原数据。</p>
      ${original !== null ? button('raw-backup', '下载原始备份', 'backup', 'soft wide') : ''}
      ${error ? button('import', '选择有效备份恢复', 'upload', 'primary wide') +
        button('reload', '重新读取', 'history', 'text wide') + backupLinks() :
        button('upgrade', '确认升级并保留原件', 'arrow', 'primary wide')}
    </section>`;
  }

  function render(d) {
    const s = S.get();
    const kg = s.weightUnit === 'kg';
    const target = s.targetWeight ? U.round2(s.targetWeight / (kg ? 2 : 1)) : '';
    return `${UI.lead('设置', null, link('today', d, '返回日程', 'left'))}
      <div class="columns">
        <div class="stack">
          <section class="panel">
            ${heading('sun', '外观')}
            ${segment('外观', { auto: '跟随系统', light: '浅色', dark: '深色' }, s.theme, 'theme')}
            ${A.appearance.settings()}
          </section>
          ${scheduleSettings(s, d)}
        </div>
        <div class="stack">
          <section class="panel">
            ${heading('backup', '备份与恢复')}
            <p class="hint">完整 JSON 包含日记、健康、账本和未结束的计时。请妥善保存。换设备或清除浏览器数据前建议先导出。</p>
            ${button('export', '导出完整 JSON', 'backup', 'primary wide')}
            ${button('import', '选择备份导入', 'upload', 'soft wide')}
            ${backupLinks()}
            ${button('journal-export', '导出全部私人日记', 'note', 'text wide')}
            <details data-state="reset"><summary>管理本机记录 ${icon('down')}</summary>
              ${button('reset', '重置本机记录', 'trash', 'plain red wide')}
            </details>
          </section>
          <section class="panel">
            ${heading('health', '饮食与身体', button('diet-cycle', '调整周期', 'edit', 'text mini'))}
            <p>${s.startDate} 至 ${U.planEnd()} · ${s.totalDays} 天</p>
            <p class="hint">只有饮食按 3 低 1 高循环，不限制其他记录。更改周期不会覆盖已用餐单。</p>
            ${button('training-start', '训练起点 · ' + s.trainingStart, 'training', 'soft wide')}
            ${button('target-weight', '目标体重 · ' + (target ? target + (kg ? ' kg' : ' 斤') : '未设置'), 'weight', 'soft wide')}
            ${button('supplements', s.supplementReminders ? '关闭补剂提醒' : '开启补剂提醒', 'bell', 'soft wide')}
            <p class="hint">仅控制健康页展开提示与补剂低库存提醒，关闭后保留所有打卡与库存。</p>
            <div class="actions">${button('thresholds', '提醒阈值', 'bell', 'soft') + button('setup-stock', '盘点库存', 'inventory', 'soft')}</div>
          </section>
          <section class="panel">
            ${heading('privacy', '设备与隐私')}
            <p>Daily Rhythm · 个人成长管理 V2.2</p>
            <p class="hint">无需账号，无统计追踪或云同步。记录与本机备份均未加密。建议在个人设备上使用并定期导出。</p>
            <p class="hint" id="offline-state">${esc(A.offlineStatus())}</p>
            ${A.canInstall() ? button('install', '安装到本机', 'add', 'soft wide') :
              '<p class="hint">可在支持安装的浏览器菜单中选择「安装应用」或「添加到主屏幕」。</p>'}
          </section>
        </div>
      </div>`;
  }

  function editRange(d, id) {
    const row = S.get().ranges.find(r => r.id === id);
    form({ title: id ? '编辑日期范围' : '添加日期范围',
      body: select('mode', '模式', T.modes, row?.mode || 'winter') +
        field('from', '开始日期', row?.from || d, 'date', 'required') +
        field('to', '结束日期（含当天）', row?.to || U.addDays(d, 34), 'date', 'required') +
        '<p class="hint">寒假从范围首日开始应用 35 天主题，之后继续使用常规时间模板。</p>',
      tools: id ? button('delete-range', '移除此范围', 'trash', 'plain red', { id }) : '',
      save(f) {
        if (f.from > f.to) throw Error('结束日期不能早于开始日期。');
        commit(s => {
          if (row) Object.assign(s.ranges.find(r => r.id === id), f);
          else s.ranges.push({ id: S.uid(), ...f });
        }, '已更新日期范围');
      } });
  }

  function editTemplate(id) {
    const list = S.get().templates[editingMode];
    const row = list.find(r => r.id === id);
    const e = row || { title: '', time: '', track: '', kind: 'topic', slot: '' };
    form({ title: T.modes[editingMode] + '日程模板',
      body: field('title', '日程名称', e.title, 'text', 'required autofocus') +
        `<div class="pair">${field('time', '时间 · 可选', e.time, 'time')}${number('minutes', '计划分钟 · 可选', e.minutes)}</div>
        ${select('track', '轨道', { '': '日常安排', ...T.tracks }, e.track)}
        ${select('kind', '类型', { topic: '一般任务 / 知识点', lab: '实验任务' }, e.kind)}
        ${editingMode === 'winter' ? select('slot', '附加 35 天学习主题', { '': '不附加', ...T.slots }, e.slot) : ''}
        <fieldset><legend>重复日期 · 不选表示每天</legend>
        <div class="day-checks">${weekdayNames.map(day =>
          UI.check('weekday', C.WEEKDAY_CN[day], e.days?.includes(day), day)).join('')}</div></fieldset>
        <p class="hint">PTE 主题只在学习模板有相应内容的日期安排，额外勾选星期会进一步筛选。${T.boundaries}</p>`,
      tools: id ? button('delete-template', '移除这项模板', 'trash', 'plain red', { id }) : '',
      save(f, el) {
        const days = new FormData(el).getAll('weekday').map(Number);
        const entry = { title: UI.required(f.title), time: f.time, minutes: UI.value(f.minutes),
          track: f.track, kind: f.kind, slot: f.slot || '', days };
        commit(s => {
          const tasks = s.templates[editingMode];
          if (row) Object.assign(tasks.find(r => r.id === id), entry);
          else tasks.push({ id: S.uid(), ...entry });
        }, '已保存模板');
      } });
  }

  function importError(err) {
    form({ title: '导入失败', body: `<p>${esc(err.message)}</p><p>未替换当前数据。</p>`, cancel: '返回' });
  }
  async function importFile(file) {
    if (!file) return;
    try {
      const raw = await file.text();
      const { state: data } = S.parse(raw);
      const replacing = S.status().original != null;
      form({ title: '确认替换本机记录？', submit: '确认导入并替换', danger: true,
        body: `<p>文件包含 ${Object.keys(data.checkins).length} 天打卡、${data.purchases.length} 笔采购、
          ${data.money.length} 笔普通收支、${Object.keys(data.journals).length} 篇日记。</p>
          ${S.get().focusSession ? '<p class="warning">当前计时也将被替换，请先确认已记录，或下载原件。</p>' : ''}
          ${data.focusSession ? '<p>备份还包含一次待处理的学习计时。</p>' : ''}
          <p>整份备份会替换当前记录，不会叠加。导入前会在本机保留当前原件，上一次替换前副本会被更新。</p>
          ${S.status().original != null ? button('raw-backup', '先下载当前原件', 'backup', 'soft wide') : ''}`,
        save() {
          S.importJSON(raw);
          A.redraw();
          UI.toast(replacing ? '导入完成，原件可从设置下载' : '导入完成');
        } });
    } catch (err) { importError(err); }
  }

  function journalExport() {
    const dates = Object.keys(S.get().journals).sort().filter(d => S.get().journals[d].trim());
    if (!dates.length) return UI.toast('还没有日记记录');
    UI.confirm('导出全部私人日记？', '会包含 ' + dates.length + ' 篇日记、对应体重与健康打卡情况。不会包括心情字段。请妥善保管。',
      () => {
        const out = ['# Daily Rhythm · 私人日记'];
        for (const d of dates) {
          const x = I.facts(d);
          out.push('', '## ' + d + ' ' + U.weekdayCN(d), I.plain(I.healthText(x), true),
            '', I.plain(x.diary, true));
        }
        download(out.join('\n'), 'daily-rhythm-journals-' + today() + '.md', 'text/markdown');
      }, '导出日记');
  }

  Object.assign(A.actions, {
    'base-mode': b => commit(s => { s.baseMode = b.dataset.value; }, '已更新默认模式'),
    'choose-template'(b) { editingMode = b.dataset.value; A.redraw(); },
    'add-range': (_, d) => editRange(d),
    'edit-range': (b, d) => editRange(d, b.dataset.id),
    'delete-range': b => UI.confirm('移除日期范围？', '已记录的任务不变，其他日期将跟随默认模式或其他范围。',
      () => commit(s => { s.ranges = s.ranges.filter(r => r.id !== b.dataset.id); }), '移除', true),
    'add-template': () => editTemplate(),
    'edit-template': b => editTemplate(b.dataset.id),
    'delete-template': b => UI.confirm('删除这项模板？', '已编辑过的日期与历史记录会保留。',
      () => commit(s => { s.templates[editingMode] = s.templates[editingMode].filter(r => r.id !== b.dataset.id); }), '删除', true),
    'diet-cycle'() {
      const s = S.get();
      form({ title: '调整饮食周期', body: field('start', '第一天', s.startDate, 'date', 'required') +
        number('days', '周期天数', s.totalDays, 366, 1, 1, true) +
        '<p data-end></p><p class="hint">原有餐单打卡按快照保留，单日覆盖继续有效，训练和成长记录独立。</p>',
        mount(el) {
          const update = () => {
            const start = el.elements.start.value, days = Number(el.elements.days.value);
            el.querySelector('[data-end]').textContent = U.validDate(start) && days >= 1 && days <= 366 ?
              '结束日期　' + U.addDays(start, days - 1) : '';
          };
          el.oninput = update;
          update();
        },
        save(f) {
          if (!U.validDate(U.addDays(f.start, +f.days - 1))) throw Error('请检查日期范围。');
          commit(state => { state.startDate = f.start; state.totalDays = +f.days; }, '已更新饮食周期');
        } });
    },
    'training-start'() {
      form({ title: '训练起点', body: field('start', '训练第一天', S.get().trainingStart, 'date', 'required') +
        '<p class="hint">训练按星期安排。起点只用于计算训练周次与原动作的阶段提示，不改变已记录的训练和饮食周期。</p>',
        save(f) { commit(s => { s.trainingStart = f.start; }, '训练起点已更新'); } });
    },
    'target-weight'() {
      const s = S.get(), kg = s.weightUnit === 'kg';
      form({ title: '目标体重', body: number('weight', '目标（' + (kg ? 'kg' : '斤') + '）· 留空取消',
        s.targetWeight ? U.round2(s.targetWeight / (kg ? 2 : 1)) : '', 2000, 'any', 0.01),
        save(f) { commit(state => { state.targetWeight = f.weight ? U.round2(+f.weight * (kg ? 2 : 1)) : ''; }); } });
    },
    export: () => download(S.exportJSON(), backupName('backup')),
    'raw-backup': () => download(S.status().original, backupName('original')),
    'download-old': b => download(S.backup(b.dataset.key), backupName(b.dataset.key)),
    'journal-export': journalExport,
    import() {
      const input = document.getElementById('import-file');
      input.value = '';
      input.onchange = () => importFile(input.files[0]);
      input.click();
    },
    upgrade() { S.upgrade(); A.redraw(); UI.toast('升级完成，已保留本机原件'); },
    reload: () => location.reload(),
    reset() {
      form({ title: '重置当前记录？', danger: true, submit: '确认重置',
        body: '<p>这会替换当前所有记录并更新上次替换前的副本。请先导出完整 JSON。升级前原件保持不变。</p>' +
          button('export', '先导出 JSON', 'backup', 'soft wide') + field('key', '输入「重置」确认', '', 'text', 'required'),
        save(f) {
          if (f.key !== '重置') throw Error('确认文字不符，记录未改动。');
          S.reset();
          A.redraw();
          UI.toast('已重置，原件可从设置下载');
        } });
    }
  });
  A.views.settings = { render, recovery };
})(window.App);
