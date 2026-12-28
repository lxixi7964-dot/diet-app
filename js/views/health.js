/* 健康 · 饮食遵循原四天循环，训练按星期，实际执行与二者分开。 */
(function (A) {
  'use strict';
  const { config: C, domain: D, utils: U, ui: UI, store: S, insights: I } = A;
  const { esc } = U;
  const { button, link, icon, heading, lead, select, number, form, area, value, commit } = UI;
  const dietLabels = { low: '低碳', high: '高碳' };

  function costText(x) {
    if (x.total == null) return x.missing ? '单价未填写' : '未记录';
    return '约 ' + U.amount(x.total) + (x.missing ? '（部分单价未填写）' : '');
  }

  function checkButton(d, id, name) {
    const done = S.isChecked(d, id);
    return `<button type="button" class="tick" role="checkbox" aria-checked="${done}"
      aria-label="${esc(name)}" data-act="check-health" data-task="${esc(id)}"><span>${icon('check')}</span></button>`;
  }

  function mealRow(d, row) {
    const t = row.def, id = t.id;
    const done = S.isChecked(d, id);
    const actual = S.get().mealActual[d]?.[id];
    const inherited = done && row.plan && row.plan !== row.curType;
    const usage = actual && Object.entries(actual.qty).map(([key, n]) =>
      C.items[key].name + ' ' + U.num(n) + ' ' + C.items[key].unit).join('、');
    if (t.info) return `<div class="info-row">
      <small>${esc(t.time)} · 原餐单说明，无需打卡</small>
      <span>${esc(t.title)} · ${esc(t.amount)}</span></div>`;
    const label = t.time + ' · ' + t.title;
    return `<div class="food-row ${done ? 'checked' : ''}">
      ${checkButton(d, id, label)}
      <div class="row-body">
        <small>${esc(t.time)}${t.kcal ? ' · ' + t.kcal + ' kcal' : ''}${done ? ' · 已记录' : ''}</small>
        <b>${esc(t.title)}</b>${t.amount ? `<p>${esc(t.amount)}</p>` : ''}
        ${inherited ? `<p class="em">已按原${dietLabels[row.plan]}餐单记录</p>` : ''}
        ${actual ? `<p class="em note">实际用量　${esc(usage)}${actual.note ? ' · ' + esc(actual.note) : ''}</p>` : ''}
        <small>${costText(D.costs(d, done, t))}</small>
      </div>
      ${row.plan ? button('actual-meal', '记录' + t.time + '实际用量', 'edit', 'plain only', { task: id }) : ''}
    </div>`;
  }

  function meals(d, meta) {
    const active = meta.inPlan || S.get().dayOverrides[d];
    const all = D.mealRowModel(d);
    const rows = all.filter(r => !r.def.proteinScoop && (active || S.isChecked(d, r.taskId)));
    const protein = all.find(r => r.def.proteinScoop);
    const m = meta.macros;
    const plan = meta.inPlan ? '周期第 ' + meta.dayNumber + ' / ' + U.planDays() + ' 天' : '饮食周期外';
    const food = S.get().health[d]?.food;
    const segments = ['低', '低', '低', '高'].map((t, i) =>
      `<span class="${(meta.dayNumber - 1) % 4 === i ? 'active' : ''}">${t}</span>`).join('');
    return `<section class="panel">
      ${heading('meal', active ? meta.typeLabel : '饮食', button('diet-plan', '调整餐单', 'edit', 'text mini'))}
      <div class="split">
        <small>${plan}${S.get().dayOverrides[d] ? ' · 单日调整' + (meta.inPlan ? '（原' + dietLabels[D.naturalType(d)] + '）' : '') : ''}</small>
        ${meta.inPlan ? `<div class="beats" aria-label="原定三低一高循环">${segments}</div>` : ''}
      </div>
      ${active ? `<div class="nutrition">
        <small>原计划估算</small><strong>${m.kcal} <small>kcal</small></strong>
        <p>碳水 ${m.carb} g　蛋白 ${m.protein} g　脂肪 ${m.fat} g</p>
        <small>仅为原计划估算，不代表实际摄入或医疗建议。</small>
      </div>` : `<p class="hint">饮食周期为 ${U.planStart()} 至 ${U.planEnd()}。可单独选择这天的餐单，或直接记录实际饮食。</p>`}
      ${rows.length ? '<p class="hint">勾选按所示用量扣库存，点笔形图标可改实际用量。</p>' : ''}
      ${rows.map(r => mealRow(d, r)).join('')}
      ${food ? `<p class="note">${esc(food)}</p>` : ''}
      ${button('record-food', food ? '编辑饮食备注' : '记录饮食变化', 'note', 'soft wide')}
      <details data-state="cost"><summary>饮食与补剂成本估算 ${icon('down')}</summary>
        ${active ? `<p>原计划　${costText(D.costs(d, false))}</p>` : ''}
        <p>已记录　${costText(D.costs(d, true))}</p>
        <p class="hint">按最近已知单价估算，不重复记入支出。未填单价的物品不计入估算。</p>
      </details>
    </section>
    <section class="panel">
      <details data-state="supplements" ${S.get().supplementReminders ? 'open' : ''}>
        <summary><span class="h2">${icon('supplement')}补剂记录</span><span class="counter">可选 ${icon('down')}</span></summary>
        <p class="hint">仅记录实际使用。蛋白粉和肌酸只记一份，关闭提醒后仍可查阅或补记。</p>
        ${protein ? mealRow(d, protein) : ''}
        ${D.supplementRows(d).map(t => mealRow(d, { def: t })).join('')}
        ${button('supplements', S.get().supplementReminders ? '关闭补剂提醒' : '开启补剂提醒', 'bell', 'text wide')}
      </details>
    </section>`;
  }

  function training(d) {
    const tr = D.trainingForDate(d), s = S.get(), actual = s.trainingActual[d];
    const h = s.health[d] || {};
    const adjusted = s.trainingPlan[d] != null;
    return `<section class="panel">
      ${heading('training', '训练计划', button('training-plan', '单日调整', 'edit', 'text mini'))}
      <div class="split"><h3>${tr.title}</h3><small>${adjusted ? '已改用' : ''}${C.WEEKDAY_CN[tr.weekday]}安排 · 第 ${tr.week} 周</small></div>
      ${tr.custom ? `<p>${esc(tr.custom)}</p>` : ''}
      ${tr.exercises.length ? `<details data-state="exercises" open>
        <summary>动作清单 · ${tr.exercises.length} 项 ${icon('down')}</summary>
        <ul class="exercises">${tr.exercises.map(ex => `<li>
          <b>${esc(ex.name)}</b><p>${esc(ex.sets)}${ex.rest ? ' · ' + esc(ex.rest) : ''}</p>
          ${ex.gateNote ? `<p class="warning">${esc(ex.gateNote)}${ex.gated ? '（本周暂不做）' : ''}</p>` : ''}
        </li>`).join('')}</ul>
      </details>` : ''}
      <details class="safety" data-state="safety"><summary><span>${icon('shield')}原计划安全规则</span>${icon('down')}</summary>
        <ul>${C.safetyRules.map(rule => `<li>${esc(rule)}</li>`).join('')}</ul>
      </details>
      <div class="food-row">
        ${checkButton(d, 'train', actual ? '取消训练或休息记录' : tr.rest ? '记录休息' : '完成训练')}
        <div class="row-body"><b>${actual ? '已记录 · ' + esc(actual.title) : tr.rest ? '记录休息' : '完成训练'}</b>
          ${actual && actual.title !== tr.title ? '<small>保留了调整前的打卡</small>' : ''}
          ${h.trainingMinutes != null ? `<p>实际 ${h.trainingMinutes} 分钟</p>` : ''}
          ${h.training ? `<p class="note">${esc(h.training)}</p>` : ''}</div>
      </div>
      ${button('train-log', '记录实际训练', 'edit', 'soft wide')}
    </section>`;
  }

  // 7 日均线按真实日历窗口计算，缺测不作为 0，横轴保留真实间隔。
  function weightChart(unit) {
    const weights = S.get().weights;
    const dates = Object.keys(weights).filter(d => weights[d].jin != null).sort();
    if (!dates.length) return '<p class="hint">体重记录可选。有记录后会显示 7 日均线。</p>';
    const values = dates.map(d => weights[d].jin / (unit === 'kg' ? 2 : 1));
    const low = Math.min(...values), high = Math.max(...values);
    const span = U.diffDays(dates[0], dates.at(-1));
    const x = i => span ? 9 + 302 * U.diffDays(dates[0], dates[i]) / span : 160;
    const y = v => high === low ? 55 : 97 - 88 * (v - low) / (high - low);
    const points = values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3"/>`);
    const avg = values.map((v, i) => {
      let start = i;
      while (start && U.diffDays(dates[start - 1], dates[i]) < 7) start--;
      const gap = i && U.diffDays(dates[i - 1], dates[i]) > 7;
      return (i && !gap ? 'L' : 'M') + x(i) + ' ' + y(I.mean(values.slice(start, i + 1)));
    });
    return `<figure class="weight-chart">
      <figcaption>体重 · ${U.num(low)} 至 ${U.num(high)} ${unit}　<small>曲线为 7 日均值</small></figcaption>
      <svg viewBox="0 0 320 108" aria-hidden="true"><path d="${avg.join(' ')}"/>${points.join('')}</svg>
      <div class="split"><small>${dates[0]}</small><small>${dates.at(-1)}</small></div>
      <details data-state="weights"><summary>历史体重 · ${dates.length} 条 ${icon('down')}</summary>
        ${dates.map((date, i) => `<a class="split item" href="${UI.to('health', date)}">${date}<b>${U.num(values[i])} ${unit}</b></a>`).reverse().join('')}
      </details></figure>`;
  }

  function wellness(d) {
    const s = S.get(), h = s.health[d] || {};
    const unit = s.weightUnit === 'kg' ? 'kg' : '斤';
    const w = s.weights[d];
    return `<section class="panel">
      ${heading('moon', '休息与感受', button('wellness', '记录', 'edit', 'text mini'))}
      <dl class="key-values">
        <div><dt>睡眠</dt><dd>${I.label(h.sleep, ' 小时')}</dd></div>
        <div><dt>心情</dt><dd>${esc(h.mood || '未记录')}</dd></div>
        <div><dt>饥饿感</dt><dd>${esc(h.hunger || '未记录')}</dd></div>
      </dl>
    </section>
    <section class="panel">
      ${heading('weight', '身体记录', button('weight', '记录', 'edit', 'text mini'))}
      <div class="split">
        <span>${w?.jin ? U.num(w.jin / (unit === 'kg' ? 2 : 1)) + ' ' + unit : '体重未记录'}${w?.waist ? ' · 腰围 ' + U.num(w.waist) + ' cm' : ''}</span>
        ${UI.segment('体重单位', { jin: '斤', kg: 'kg' }, s.weightUnit, 'weight-unit')}
      </div>
      ${s.targetWeight ? `<p class="hint">目标体重　${U.num(s.targetWeight / (unit === 'kg' ? 2 : 1))} ${unit}</p>` : ''}
      ${weightChart(unit)}
    </section>`;
  }

  function render(d) {
    const meta = D.dayMeta(d), s = S.get();
    const low = s.onboarded ? D.lowStockItems().length : 0;
    return `${lead('健康', d, link('inventory', d, '库存' + (low ? ' · ' + low + ' 待买' : ''), 'inventory', 'primary'))}
      <div class="subnav">${button('wellness', '记睡眠', 'moon') + button('train-log', '记训练', 'training') +
        button('record-food', '记饮食', 'meal')}</div>
      <p class="context">饮食按 3 低 1 高循环，训练按星期安排。两套计划独立，可分别调整这一天。</p>
      <div class="columns"><div class="stack">${meals(d, meta)}</div>
        <div class="stack">${training(d)}${wellness(d)}</div></div>
      ${Object.keys(s.checkins[d] || {}).length ? button('clear-day', '清空这天的健康打卡', 'undo', 'plain red wide') : ''}`;
  }

  function updateHealth(d, patch) {
    const health = S.get().health;
    const next = { ...health[d], ...patch };
    for (const k of Object.keys(next)) if (next[k] == null || next[k] === '') delete next[k];
    if (Object.keys(next).length) health[d] = next;
    else delete health[d];
  }

  function checkTask(d, id) {
    const current = S.isChecked(d, id);
    const short = !current && d <= U.todayISO() ? D.consumptionEntries(d).filter(e =>
      e.taskId === id && C.items[e.itemId].trackStock !== false && D.stockShown(e.itemId) < e.qty) : [];
    const save = () => commit(() => D.setChecked(d, id, !current),
      current ? '已取消打卡' : short.length ? '已记录，库存不足 · ' + short.map(e => C.items[e.itemId].name).join('、') : '已记录');
    if (current && S.get().mealActual[d]?.[id]) {
      UI.confirm('取消这餐打卡？', '此餐的实际用量与备注也会删除，库存将按盘点日期重新计算。', save, '取消打卡', true);
    } else save();
  }

  function actualMeal(d, id) {
    const row = D.mealRowModel(d).find(r => r.taskId === id);
    const actual = S.get().mealActual[d]?.[id];
    const quantities = D.actualDeduct(d, row.def);
    form({ title: row.def.time + '实际用量', body:
      `<p>原${dietLabels[row.plan]}餐单 · ${esc(row.def.amount)}</p>
       <p class="hint">按实际用量扣库存。没有使用的物品填 0，替换食物可记在备注里。</p>
       ${Object.entries(quantities).map(([key, amount]) => number(key,
         C.items[key].name + '（' + C.items[key].unit + '）', amount, 100000, 'any', 0, true)).join('')}
       ${area('note', '这餐有什么变化', actual?.note, 2)}`, submit: '保存并打卡',
      save(f) {
        const qty = Object.fromEntries(Object.keys(quantities).map(key => [key, Number(f[key])]));
        commit(s => {
          D.setChecked(d, id, true);
          (s.mealActual[d] ||= {})[id] = { qty, note: f.note };
        }, '已按实际用量记录');
      } });
  }

  Object.assign(A.actions, {
    'check-health': (b, d) => checkTask(d, b.dataset.task),
    'actual-meal': (b, d) => actualMeal(d, b.dataset.task),
    'diet-plan'(_, d) {
      const fallback = U.inPlan(d) ? '跟随循环 · ' + dietLabels[D.naturalType(d)] : '周期外 · 无默认餐单';
      form({ title: '调整单日餐单', body: select('type', U.md(d) + ' 的餐单',
        { '': fallback, ...dietLabels }, S.get().dayOverrides[d] || '') +
        '<p class="hint">已打卡的每一餐保留原餐单与用量。训练安排和其他日期不变。</p>',
        save(f) { commit(s => { if (f.type) s.dayOverrides[d] = f.type; else delete s.dayOverrides[d]; }, '已调整餐单'); } });
    },
    'training-plan'(_, d) {
      const list = [['', '跟随星期 · ' + C.schedule[U.parseISO(d).getDay()].title],
        ...Object.entries(C.schedule).map(([i, x]) => [i, C.WEEKDAY_CN[i] + ' · ' + x.title])];
      form({ title: '调整单日训练', body: select('plan', U.md(d) + ' 的安排', list, S.get().trainingPlan[d] ?? '') +
        '<p class="hint">已完成的训练仍按当时记录显示，不改变饮食循环。</p>',
        save(f) { commit(s => { if (f.plan !== '') s.trainingPlan[d] = +f.plan; else delete s.trainingPlan[d]; }); } });
    },
    'record-food'(_, d) {
      form({ title: '饮食变化', body: area('food', U.md(d) + ' 实际饮食', S.get().health[d]?.food, 4,
        '例如换了菜、加了餐，或记录身体感受') + '<p class="hint">备注不会扣库存，食材用量可在每餐旁编辑。</p>',
        save(f) { commit(() => updateHealth(d, { food: f.food })); } });
    },
    'train-log'(_, d) {
      const h = S.get().health[d] || {};
      const name = S.get().trainingActual[d]?.title || D.trainingForDate(d).title;
      form({ title: '实际训练', body: number('minutes', '运动分钟 · 可选', h.trainingMinutes) +
        area('training', '实际做了什么', h.training, 3, '动作、组数或休息情况') +
        UI.check('train', '记录已执行 · ' + name, S.isChecked(d, 'train')),
        save(f) {
          commit(() => {
            updateHealth(d, { training: f.training, trainingMinutes: value(f.minutes) });
            D.setChecked(d, 'train', !!f.train);
          });
        } });
    },
    wellness(_, d) {
      const h = S.get().health[d] || {};
      const choices = arr => [['', '未记录'], ...arr.map(t => [t, t])];
      form({ title: '休息与感受', body: number('sleep', '睡眠小时 · 可选', h.sleep, 24, 'any') +
        select('mood', '心情', choices(['愉快', '平静', '一般', '低落', '焦虑', '疲惫']), h.mood) +
        select('hunger', '饥饿感', choices(['不饿', '轻微', '适中', '明显', '强烈']), h.hunger) +
        '<p class="hint">心情只保存在本机，默认不含在复盘导出中。</p>',
        save(f) { commit(() => updateHealth(d, { ...f, sleep: value(f.sleep) })); } });
    },
    'weight-unit': b => commit(s => { s.weightUnit = b.dataset.value; }, ''),
    weight(_, d) {
      const s = S.get(), w = s.weights[d], kg = s.weightUnit === 'kg';
      form({ title: '身体记录', body: number('weight', '体重（' + (kg ? 'kg' : '斤') + '）',
        w?.jin ? U.round2(w.jin / (kg ? 2 : 1)) : '', 2000, 'any', 0.01) +
        number('waist', '腰围（cm）', w?.waist, 1000, 'any', 0.01) +
        '<p class="hint">体重和腰围均可选，不计入打卡进度。</p>',
        save(f) {
          if (!f.weight && !f.waist) throw Error('请至少填写一项，或点取消返回。');
          commit(state => {
            state.weights[d] = { ...w, jin: f.weight ? U.round2(+f.weight * (kg ? 2 : 1)) : null, waist: value(f.waist) };
          });
        } });
    },
    supplements: () => commit(s => { s.supplementReminders = !s.supplementReminders; }, '已更新补剂提醒'),
    'clear-day': (_, d) => UI.confirm('清空 ' + d + ' 的健康打卡？',
      '取消饮食、补剂和训练打卡，移除单餐用量与对应备注，按盘点日期重算库存。保留身体记录、每日感受、日记和账本。',
      () => commit(() => D.clearDay(d), '已清空这天的打卡'), '清空打卡', true)
  });
  A.views.health = { render };
})(window.App);
