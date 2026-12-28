/* 复盘生成完全在浏览器内执行。每次切换日期/页面都会取消私人内容的导出授权。 */
(function (A) {
  'use strict';
  const { store: S, utils: U, ui: UI, insights: I } = A;
  const { esc } = U;
  const { button, link, icon, heading, segment, check, form, number, area, commit } = UI;
  const periods = { day: '日复盘', week: '周趋势', month: '月趋势' };
  const measures = { study: '学习', health: '健康', sleep: '睡眠', expense: '支出' };
  let unit = 'day', metric = 'study';

  function daily(x) {
    const rows = [
      ['study', '学习', I.studyText(x.study)],
      ['health', '健康', I.healthText(x)],
      ['moon', '休息', '睡眠 ' + I.label(x.health.sleep, ' 小时') + ' · 手机 ' + I.label(x.info.phone, ' 分钟')],
      ['ledger', '支出', I.expenseText(x.totals)],
      ['receipt', '收入', x.totals.income == null ? '未记录' : U.amount(x.totals.income)]
    ];
    return `<section class="panel">
      ${heading('today', U.md(x.date) + ' 的记录')}
      <dl class="fact-list">${rows.map(([ic, title, value]) =>
        `<div><dt>${icon(ic)}${title}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
      ${x.study.actual.length ? `<details data-state="study-details"><summary>学习明细 · ${x.study.actual.length} 项 ${icon('down')}</summary>
        ${x.study.actual.map(e => `<div class="item"><b>${esc(e.title)}</b>
          <small>${A.templates.tracks[e.track]} · ${I.label(e.spent, ' 分钟')}</small></div>`).join('')}
      </details>` : ''}
      ${x.health.mood || x.health.hunger ? `<p class="hint">心情　${esc(x.health.mood || '未记录')}　饥饿感　${esc(x.health.hunger || '未记录')}</p>` : ''}
    </section>`;
  }

  function journal(x) {
    return `<section class="panel">
      ${heading('note', '每日复盘', button('write-review', x.diary || x.info.next ? '编辑' : '写几句', 'edit', 'text mini'))}
      ${x.diary ? `<p class="note">${esc(x.diary)}</p>` : '<p class="hint">今天有什么值得记住？哪怕只有一句话。</p>'}
      ${x.info.next ? `<p class="note"><b>明日重点</b>　${esc(x.info.next)}</p>` : ''}
      <small class="private">${icon('privacy')}私人日记和心情仅存本机</small>
    </section>`;
  }

  function trend(r, d) {
    const values = r.days.map(x => ({
      study: x.study.minutes, sleep: x.health.sleep, expense: x.totals.expense,
      health: x.hasHealth ? 1 : null
    })[metric]);
    const max = Math.max(1, ...values);
    const format = v => v == null ? '未记录' : metric === 'health' ? '有记录' : metric === 'expense' ?
      U.amount(v) : I.label(v, metric === 'sleep' ? ' 小时' : ' 分钟');
    const n = values.filter(v => v != null).length;
    const shortList = unit === 'week';
    const bars = values.map((v, i) => {
      const date = r.dates[i];
      const label = shortList ? U.weekdayCN(date).slice(1) : i === 0 || (i + 1) % 5 === 0 ? i + 1 : '';
      const title = date + ' · ' + format(v);
      return `<div class="bar" role="img" aria-label="${esc(title)}" title="${esc(title)}">
        ${v == null ? '<span class="missing">–</span>' :
          `<i style="height:${Math.max(2, 96 * v / max)}%"></i>`}<small>${label}</small></div>`;
    }).join('');
    return `<section class="panel">
      ${heading('review', unit === 'week' ? '一周趋势' : '月度趋势')}
      ${segment('趋势指标', measures, metric, 'metric')}
      <div class="chart-key"><span>${measures[metric]} · ${n} 天有记录</span><span>– 未记录</span></div>
      <div class="bars ${unit}">${bars}</div>
      <p class="hint">${metric === 'health' ? '有任一健康记录即标记。' :
        metric === 'expense' ? '仅计算已填金额，缺价见每日明细。' : '未记录的日期不计入均值。'}点下方日期可查看当日详情。</p>
      <div class="trend-list">
      ${r.days.map((x, i) => {
        const txt = metric === 'expense' ? I.expenseText(x.totals) :
          metric === 'study' ? I.studyText(x.study) : format(values[i]);
        return `<button class="split item" data-act="review-date" data-date="${x.date}">
          <span>${U.shortDate(x.date)}　${U.weekdayCN(x.date)}</span>
          <span>${esc(txt)}${icon('right')}</span></button>`;
      }).join('')}</div>
    </section>`;
  }

  function aggregate(r) {
    const rows = [
      ['实际学习', I.label(r.minutes, ' 分钟')],
      ['健康记录', I.label(r.healthDays, ' 天')],
      ['完成训练', I.label(r.trainingDays, ' 天')],
      ['运动用时', I.label(r.trainingMinutes, ' 分钟')],
      ['平均睡眠', I.label(r.sleep, ' 小时')],
      ['日均手机使用', I.label(r.phone, ' 分钟')],
      ['支出', I.expenseText(r.totals)],
      ['收入', r.totals.income == null ? '未记录' : U.amount(r.totals.income)]
    ];
    return `<section class="panel">
      ${heading('calendar', '已记录 ' + r.recorded + ' / ' + r.days.length + ' 天')}
      <dl class="fact-list">${rows.map(([title, text]) =>
        `<div><dt>${title}</dt><dd>${text}</dd></div>`).join('')}</dl>
      <details data-state="track-stats"><summary>各轨道实际用时 ${icon('down')}</summary>
        ${r.tracks.map(t => `<p class="split"><span>${t.name}</span><span>${I.label(t.minutes, ' 分钟')}</span></p>`).join('')}
      </details>
    </section>`;
  }

  function exportsPanel() {
    return `<section class="panel">
      ${heading('backup', '生成复盘')}
      <p class="hint">只使用已记录的数据。私人内容默认不包含在复制文本与 Markdown 中。</p>
      <div class="privacy-options">${check('mood', '包含心情')}${check('diary', '包含日记与明日重点')}</div>
      ${button('copy-review', '生成并复制复盘', 'copy', 'primary wide')}
      <div class="actions">${button('preview-review', '预览文本', 'note', 'soft')}
        ${button('export-review', '导出 Markdown', 'backup', 'soft')}</div></section>`;
  }

  function render(d) {
    const r = I.report(d, unit), x = r.days[0];
    const dateNav = unit === 'day' ? UI.dateNav(d) : `<div class="date-nav surface">
      ${button('period-shift', '上一期', 'left', 'plain only', { n: -1 })}
      ${button('choose-date', unit === 'month' ? d.slice(0, 4) + ' 年 ' + +d.slice(5, 7) + ' 月' :
        U.rangeLabel(r.dates[0], r.dates.at(-1)), 'calendar', 'plain')}
      ${button('period-shift', '下一期', 'right', 'plain only', { n: 1 })}</div>`;
    return `${UI.lead('复盘', null, link('calendar', d, '日历', 'calendar'))}
      ${dateNav}${segment('复盘周期', periods, unit, 'period')}
      <div class="columns">
        <div class="stack">${unit === 'day' ? daily(x) : trend(r, d)}</div>
        <div class="stack">${unit === 'day' ? journal(x) : aggregate(r)}${exportsPanel()}</div>
      </div>`;
  }

  function privacy() {
    return { mood: document.querySelector('#view [name=mood]').checked,
      diary: document.querySelector('#view [name=diary]').checked };
  }
  function preview(text, fallback = false) {
    form({ title: fallback ? '请手动复制' : '复盘文本',
      body: `${fallback ? '<p>浏览器未允许自动复制，请选中下方文字自行复制。</p>' : ''}
        <textarea aria-label="复盘文本" readonly rows="12">${esc(text)}</textarea>`,
      mount(el) { if (fallback) requestAnimationFrame(() => el.querySelector('textarea').select()); },
      cancel: '关闭' });
  }
  function reset() { unit = 'day'; metric = 'study'; }

  Object.assign(A.actions, {
    period(b) { unit = b.dataset.value; A.redraw(); },
    metric(b) { metric = b.dataset.value; A.redraw(); },
    'review-date'(b) { unit = 'day'; A.go('review', b.dataset.date); },
    'period-shift'(b, d) {
      const direction = +b.dataset.n;
      A.go('review', unit === 'week' ? U.addDays(d, direction * 7) : U.monthStart(d, direction));
    },
    'write-review'(_, d) {
      const s = S.get();
      form({ title: U.md(d) + ' 的复盘', body: area('diary', '私人日记 · 可选', s.journals[d], 5,
        '今天有哪些收获？还有什么想调整？') +
        area('next', '明日重点 · 可选', s.reflections[d]?.next, 2) +
        number('phone', '手机使用分钟 · 可选', s.reflections[d]?.phone),
        save(f) {
          commit(state => {
            if (f.diary.trim()) state.journals[d] = f.diary;
            else delete state.journals[d];
            if (f.next.trim() || f.phone !== '') state.reflections[d] = { next: f.next, phone: UI.value(f.phone) };
            else delete state.reflections[d];
          }, '已在本机保存复盘');
        } });
    },
    'preview-review': (_, d) => preview(I.reviewText(d, unit, privacy())),
    async 'copy-review'(_, d) {
      const text = I.reviewText(d, unit, privacy());
      try { await navigator.clipboard.writeText(text); UI.toast('复盘已复制'); }
      catch { preview(text, true); }
    },
    'export-review'(_, d) {
      UI.download(I.reviewText(d, unit, privacy(), true),
        'daily-rhythm-' + unit + '-' + U.period(d, unit)[0] + '.md', 'text/markdown');
      UI.toast('已生成 Markdown 文件');
    }
  });
  A.views.review = { render, reset };
})(window.App);
