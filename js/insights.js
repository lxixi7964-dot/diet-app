/* 现金收支与复盘均为只读投影。采购只存 purchases，消耗估价不产生第二次支出。 */
(function (A) {
  'use strict';
  const { utils: U, store: S, config: C, templates: T } = A;
  const fen = n => Math.round(n * 100);
  const sum = values => {
    const recorded = values.filter(v => v != null);
    return recorded.length ? U.round2(recorded.reduce((a, b) => a + b, 0)) : null;
  };
  const mean = values => {
    const recorded = values.filter(v => v != null);
    return recorded.length ? U.round2(sum(recorded) / recorded.length) : null;
  };
  const label = (n, unit = '') => n == null ? '未记录' : U.num(n) + unit;
  const categoryName = id => S.get().categories.find(c => c.id === id)?.name || '其他';

  function entries() {
    const s = S.get();
    const purchases = s.purchases.map((p, i) => ({
      kind: 'purchase', category: 'cat0', amount: p.totalPrice > 0 ? p.totalPrice : null,
      date: p.date, item: p, index: i
    }));
    const ids = new Set(s.purchases.map(p => p.id));
    const ordinary = s.money.map((m, index) => ({ ...m, item: m, index }))
      .filter(m => !(m.purchaseId && ids.has(m.purchaseId)));
    return [...purchases, ...ordinary].sort((a, b) =>
      b.date.localeCompare(a.date) || (b.item.createdAt || 0) - (a.item.createdAt || 0));
  }

  function totals(list) {
    const groups = new Map();
    let expense = null, income = null, shopping = null, missing = 0;
    for (const row of list) {
      if (row.kind === 'income') {
        income = (income || 0) + fen(row.amount);
        continue;
      }
      const group = groups.get(row.category) || { category: row.category, amount: null, missing: 0 };
      if (row.amount == null) {
        missing++;
        group.missing++;
      } else {
        const cents = fen(row.amount);
        expense = (expense || 0) + cents;
        if (row.kind === 'purchase') shopping = (shopping || 0) + cents;
        group.amount = (group.amount || 0) + cents;
      }
      groups.set(row.category, group);
    }
    const yuan = cents => cents == null ? null : cents / 100;
    const categories = [...groups.values()].map(g => ({ ...g, amount: yuan(g.amount) }))
      .sort((a, b) => b.amount - a.amount);
    return { expense: yuan(expense), income: yuan(income), shopping: yuan(shopping), missing, categories };
  }

  function budget(d, total) {
    const s = S.get(), start = U.weekStart(d);
    const limit = s.budgets[start] ?? s.weeklyBudget;
    const balance = limit == null ? null : (fen(limit) - fen(total.expense ?? 0)) / 100;
    return { start, limit, balance };
  }

  function expenseText(total) {
    const { expense, missing } = total;
    if (expense == null) return missing ? '金额未填写' : '未记录';
    return U.amount(expense) + (missing ? '（另有 ' + missing + ' 笔未填写）' : '');
  }

  function study(events) {
    const learning = events.filter(e => e.track);
    const actual = learning.filter(e => e.status === 'done' || e.spent != null);
    const done = actual.filter(e => e.status === 'done').length;
    const minutes = sum(actual.map(e => e.spent));
    return { minutes, done, actual, planned: learning.length };
  }

  function facts(d, rows = entries()) {
    const s = S.get();
    const events = s.days[d]?.events || [];
    const health = s.health[d] || {};
    const meals = A.domain.mealRowModel(d).filter(r =>
      !r.def.info && !r.def.proteinScoop && S.isChecked(d, r.taskId));
    const checks = Object.keys(s.checkins[d] || {}).filter(id => S.isChecked(d, id));
    const training = S.isChecked(d, 'train') ? s.trainingActual[d] : null;
    const info = s.reflections[d] || {};
    const wallet = rows.filter(row => row.date === d);
    const diary = s.journals[d] || '';
    const weight = s.weights[d];
    const hasHealth = Boolean(checks.length || Object.keys(health).length || weight);
    const hasData = Boolean(hasHealth || wallet.length || diary || Object.keys(info).length ||
      events.some(e => e.status !== 'pending' || e.note || e.spent != null));
    return { date: d, study: study(events), health, training, meals: meals.length, checks: checks.length,
      hasHealth, hasData, weight, diary, info, totals: totals(wallet),
      done: events.filter(e => e.status === 'done').length };
  }

  function report(d, unit) {
    const dates = U.period(d, unit);
    const rows = entries().filter(r => dates.includes(r.date));
    const days = dates.map(date => facts(date, rows));
    const healthDays = days.filter(day => day.hasHealth);
    const trainingDays = days.filter(day => (day.training && !day.training.rest) || day.health.trainingMinutes > 0);
    const actual = days.flatMap(day => day.study.actual);
    return {
      days, dates, totals: totals(rows), recorded: days.filter(day => day.hasData).length,
      minutes: sum(days.map(day => day.study.minutes)), studyCount: actual.length,
      healthDays: healthDays.length || null, trainingDays: trainingDays.length || null,
      trainingMinutes: sum(days.map(day => day.health.trainingMinutes)),
      sleep: mean(days.map(day => day.health.sleep)), phone: mean(days.map(day => day.info.phone)),
      tracks: Object.entries(T.tracks).map(([id, name]) => {
        const tasks = actual.filter(e => id === e.track);
        return { id, name, count: tasks.length, minutes: sum(tasks.map(e => e.spent)) };
      })
    };
  }

  function studyText(x) {
    const out = [];
    if (x.done) out.push('完成 ' + x.done + ' 项');
    if (x.minutes != null) out.push(label(x.minutes, ' 分钟'));
    else if (x.done) out.push('用时未记录');
    return out.join('，') || '未记录';
  }

  function healthText(x) {
    const out = [];
    if (x.meals) out.push('饮食 ' + x.meals + ' 餐');
    if (x.health.food) out.push('有饮食备注');
    if (x.training) out.push(x.training.rest ? '休息' : '训练 · ' + x.training.title);
    else if (x.health.training) out.push('有训练备注');
    if (x.health.trainingMinutes != null) out.push('运动 ' + label(x.health.trainingMinutes, ' 分钟'));
    if (x.weight?.jin) out.push('体重 ' + U.num(x.weight.jin / 2) + ' kg');
    if (x.weight?.waist) out.push('腰围 ' + U.num(x.weight.waist) + ' cm');
    if (!out.length && x.checks) out.push('已打卡 ' + x.checks + ' 项');
    return out.join('，') || '未记录';
  }

  // Markdown 日记与导入的字符串作为纯文本输出，防止在阅读器里生成 HTML 或远程图片。
  function plain(text, md) {
    return md ? String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/([\\`*_[\]{}()#+.!|~-])/g, '\\$1').replace(/\r?\n/g, '\n  ') : String(text);
  }

  function dayLines(x, privacy = {}, md = false) {
    const out = [
      '学习　' + studyText(x.study),
      '健康　' + plain(healthText(x), md),
      '休息　睡眠 ' + label(x.health.sleep, ' 小时') + '，手机使用 ' + label(x.info.phone, ' 分钟'),
      '收支　支出 ' + expenseText(x.totals) + '，收入 ' + (x.totals.income == null ? '未记录' : U.amount(x.totals.income))
    ];
    const tracks = Object.keys(T.tracks).filter(id => x.study.actual.some(e => e.track === id));
    if (tracks.length) out.splice(1, 0, '轨道　' + tracks.map(id => {
      const tasks = x.study.actual.filter(e => e.track === id);
      const minutes = sum(tasks.map(e => e.spent));
      return T.tracks[id].split(' · ')[0] + ' ' + (minutes == null ? '用时未记录' : label(minutes, ' 分钟'));
    }).join('，'));
    if (privacy.mood && x.health.mood) out.push('心情　' + plain(x.health.mood, md));
    if (privacy.diary) {
      if (x.diary) out.push('日记　' + plain(x.diary, md));
      if (x.info.next) out.push('明日重点　' + plain(x.info.next, md));
    }
    return out;
  }

  function reviewText(d, unit, privacy = {}, markdown = false) {
    const r = report(d, unit);
    const title = { day: '每日复盘', week: '每周复盘', month: '每月复盘' }[unit];
    const range = unit === 'day' ? d + ' ' + U.weekdayCN(d) : r.dates[0] + ' 至 ' + r.dates.at(-1);
    const out = [(markdown ? '# ' : '') + title + ' · ' + range];
    if (unit !== 'day') {
      out.push('', '有记录 ' + r.recorded + ' 天，未记录的日期不计入平均值。',
        '学习 ' + label(r.minutes, ' 分钟') + '，健康记录 ' + label(r.healthDays, ' 天') +
        '，日均睡眠 ' + label(r.sleep, ' 小时') + '，支出 ' + expenseText(r.totals) +
        '，收入 ' + (r.totals.income == null ? '未记录' : U.amount(r.totals.income)));
      for (const t of r.tracks) {
        if (t.count) out.push(t.name + ' · ' + t.count + ' 项有记录，用时 ' + label(t.minutes, ' 分钟'));
      }
    }
    // 复制时保持简短，逐日明细留在 Markdown。私人内容仅在主动选择后附加。
    if (unit !== 'day' && !markdown) {
      for (const x of r.days) {
        const extra = [];
        if (privacy.mood && x.health.mood) extra.push('心情　' + x.health.mood);
        if (privacy.diary && x.diary) extra.push('日记　' + x.diary);
        if (privacy.diary && x.info.next) extra.push('明日重点　' + x.info.next);
        if (extra.length) out.push('', x.date, ...extra);
      }
      return out.join('\n');
    }
    for (const x of r.days) {
      if (unit !== 'day') out.push('', (markdown ? '## ' : '') + x.date + ' ' + U.weekdayCN(x.date));
      if (!x.hasData && unit !== 'day') { out.push('未记录'); continue; }
      out.push(...dayLines(x, privacy, markdown).map(line => (markdown ? '- ' : '') + line));
    }
    return out.join('\n');
  }

  A.insights = { entries, categoryName, totals, budget, expenseText, study, studyText, healthText,
    facts, report, label, sum, mean, dayLines, reviewText, plain };
})(window.App);
