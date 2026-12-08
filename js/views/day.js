/* views/day.js — 今日 / 某一天清单：吃、补剂、练、称重 + 合计 */
(function () {
  'use strict';
  var App = window.App;
  var C = App.config, U = App.utils, S = App.store, D = App.domain, UI = App.ui;

  function mdLabel(iso) {
    var d = U.parseISO(iso);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function macroLine(m) {
    return '<div class="macro-line">' +
      '<span><i class="macro-dot carb"></i>碳水 <b>' + m.carb + 'g</b></span>' +
      '<span><i class="macro-dot protein"></i>蛋白 <b>' + m.protein + 'g</b></span>' +
      '<span><i class="macro-dot fat"></i>脂肪 <b>' + m.fat + 'g</b></span>' +
      '</div>';
  }

  // 3 低 1 高的四拍节律，标出本轮所处位置。
  function rhythmStrip(dayNumber) {
    var pos = (dayNumber - 1) % 4;
    var beats = ['低', '低', '低', '高'].map(function (lb, i) {
      return '<span class="beat ' + (i === 3 ? 'high' : 'low') + (i === pos ? ' current' : '') + '">' + lb + '</span>';
    }).join('');
    var spoken = '3 低 1 高循环：本轮第 ' + (pos + 1) + ' 天为' + (pos === 3 ? '高碳日' : '低碳日');
    return '<div class="rhythm" role="img" aria-label="' + spoken + '">' + beats + '</div>';
  }

  // 低碳 / 高碳 切换：按天覆盖，已吃过的按原餐单快照保留。
  function typeSwitch(dateISO, cur) {
    return '<div class="type-switch" role="group" aria-label="这一天按哪种餐单">' +
      '<button class="seg' + (cur === 'low' ? ' on' : '') + '" data-daytype="low" aria-pressed="' + (cur === 'low') + '">低碳</button>' +
      '<button class="seg' + (cur === 'high' ? ' on' : '') + '" data-daytype="high" aria-pressed="' + (cur === 'high') + '">高碳</button>' +
      '</div>';
  }

  function render(container, dateISO, opts) {
    opts = opts || {};
    var y = window.scrollY;
    var meta = D.dayMeta(dateISO);
    var html = '';

    if (opts.showBack) {
      html += '<button class="btn btn-ghost back" data-action="back">‹ 返回</button>';
    }

    // ---------- 头部 ----------
    html += '<div class="day-head">' +
      '<div class="day-top">' +
        '<div class="day-title-group">' +
          '<h1 class="day-date">' + mdLabel(dateISO) + ' <span>' + meta.weekday + '</span></h1>' +
          '<div class="day-sub">' + (meta.inPlan ? ('第 ' + meta.dayNumber + ' 天 · 共 ' + U.planDays() + ' 天') : '不在这次计划内') + '</div>' +
        '</div>' +
        (meta.inPlan ? typeSwitch(dateISO, meta.type) : '') +
      '</div>';

    if (meta.inPlan) {
      var comp = D.completionOf(dateISO);
      html += meta.overridden
        ? '<div class="rhythm-note">这天已改为' + meta.typeLabel + '（原计划第 ' + meta.dayNumber + ' 天）</div>'
        : rhythmStrip(meta.dayNumber);
      var pct = Math.round(comp.ratio * 100);
      html += '<div class="day-macros">' +
        '<div class="energy-label">当日能量目标</div>' +
        '<div class="big-kcal">' + meta.macros.kcal + '<span>kcal</span></div>' + macroLine(meta.macros) +
      '</div>' +
      '<div class="cost-line"><span>当日预计花费</span><b>' + U.money(D.dayPlannedCost(dateISO)) + '</b>' +
        (function () { var a = D.dayActualCost(dateISO); return a > 0 ? ('<span class="actual-cost">已完成 ' + U.money(a) + '</span>') : ''; })() +
      '</div>' +
      '<div class="progress"><div class="progress-bar"><i style="width:' + pct + '%"></i></div>' +
        '<span class="progress-txt"><b>' + pct + '%</b> · ' + comp.done + '/' + comp.total + ' 项</span></div>';
    }
    html += '</div>';

    if (!meta.inPlan) {
      html += '<div class="card center muted">' +
        (meta.dayNumber < 1
          ? ('计划将于 ' + U.planStart() + ' 开始，还有 ' + (1 - meta.dayNumber) + ' 天。')
          : '这次计划已于 ' + U.planEnd() + ' 结束，辛苦啦！') +
        '</div>';
      container.innerHTML = html;
      bindNav(container, opts);
      window.scrollTo(0, y);
      return;
    }

    // ---------- 吃 ----------
    html += '<div class="card">' + UI.sectionTitle('meal', '今日饮食', '按时用餐，轻松打卡');
    D.mealRowModel(dateISO).forEach(function (row) {
      html += mealRow(dateISO, row);
    });
    html += '</div>';

    // ---------- 补剂 ----------
    html += '<div class="card">' + UI.sectionTitle('supplement', '营养补剂', '每日补充');
    C.supplements.forEach(function (t) {
      html += suppRow(dateISO, t);
    });
    html += '<div class="hint">' + C.proteinTimingNote + '</div>';
    html += '</div>';

    // ---------- 训练 ----------
    html += trainingCard(dateISO);

    // ---------- 称重 ----------
    html += weighCard(dateISO);

    // ---------- 合计 ----------
    html += '<div class="card macros-card">' +
      '<div>当日合计：<b>' + meta.macros.kcal + ' kcal</b></div>' + macroLine(meta.macros) +
      (meta.type === 'low'
        ? '<div class="fineprint">低碳日约 ' + meta.macros.kcal + ' kcal 低于基础代谢约 ' + meta.macros.bmr + ' kcal，属刻意控碳；别额外超标，补剂照吃。</div>'
        : '') +
      '</div>';

    // ---------- 每日总结 ----------
    html += journalCard(dateISO);

    // ---------- 清空本日打卡 ----------
    html += clearDayCard(dateISO);

    container.innerHTML = html;
    bind(container, dateISO, opts);
    window.scrollTo(0, y);
  }

  function mealRow(dateISO, row) {
    var t = row.def;
    var checked = S.isChecked(dateISO, row.taskId);
    var inherited = checked && row.plan !== row.curType;

    if (t.info) {
      return '<div class="task task-info">' +
        '<div class="task-main">' +
          '<div class="task-time">' + t.time + '</div>' +
          '<div class="task-title">' + U.esc(t.title) + '</div>' +
          '<div class="task-amt">' + U.esc(t.amount) + '</div>' +
        '</div></div>';
    }
    var cost = D.taskCost(dateISO, t);
    var html = '<div class="task' + (checked ? ' done' : '') + '">' +
      '<label class="task-label">' +
        '<input type="checkbox" class="chk" data-task="' + row.taskId + '"' + (checked ? ' checked' : '') + '>' +
        '<div class="task-main">' +
          '<div class="task-time">' + t.time + '</div>' +
          '<div class="task-title">' + U.esc(t.title) +
            (t.kcal ? '<span class="kcal">' + t.kcal + ' kcal</span>' : '') + '</div>' +
          '<div class="task-amt">' + U.esc(t.amount) + '</div>' +
          (cost > 0 ? '<div class="task-cost">约 ' + U.money(cost) + '</div>' : '') +
          (t.proteinScoop ? '<div class="task-note">一天只扣 1 勺蛋白粉 + 1 份肌酸（与练后是同一份）</div>' : '') +
          (inherited ? '<div class="task-note">按原' + (row.plan === 'high' ? '高碳' : '低碳') + '日餐单记录，已吃不重复扣</div>' : '') +
        '</div>' +
      '</label>';
    if (t.riceChoice) {
      var cur = D.riceChoiceFor(dateISO);
      html += '<div class="rice-choice" role="group" aria-label="米饭量">' +
        '<span aria-hidden="true">米饭</span>' +
        '<button class="seg' + (cur === 2.5 ? ' on' : '') + '" data-rice="2.5" aria-pressed="' + (cur === 2.5) + '">2.5 两</button>' +
        '<button class="seg' + (cur === 3 ? ' on' : '') + '" data-rice="3" aria-pressed="' + (cur === 3) + '">3 两</button>' +
        '</div>';
    }
    html += '</div>';
    return html;
  }

  function suppRow(dateISO, t) {
    var checked = S.isChecked(dateISO, t.id);
    var cost = 0;
    for (var id in (t.deduct || {})) { var p = D.priceOf(id); if (p) cost += p * t.deduct[id]; }
    return '<div class="task' + (checked ? ' done' : '') + '">' +
      '<label class="task-label">' +
        '<input type="checkbox" class="chk" data-task="' + t.id + '"' + (checked ? ' checked' : '') + '>' +
        '<div class="task-main">' +
          '<div class="task-time">' + t.time + '</div>' +
          '<div class="task-title">' + U.esc(t.title) + '</div>' +
          (t.note ? '<div class="task-note">' + U.esc(t.note) + '</div>' : '') +
          (cost > 0 ? '<div class="task-cost">约 ' + U.money(cost) + '</div>' : '') +
        '</div>' +
      '</label></div>';
  }

  function trainingCard(dateISO) {
    var tr = D.trainingForDate(dateISO);
    var checked = S.isChecked(dateISO, 'train');
    var html = '<div class="card">' + UI.sectionTitle('training', '今日训练', '循序渐进') +
      '<div class="train-head"><b>' + tr.title + '</b>' +
      '<span class="muted">第 ' + tr.week + ' 周 · ' + U.weekdayCN(dateISO) + '</span></div>';

    if (tr.rest) {
      html += '<p class="muted">' + (tr.custom || '今天休息') + '</p>';
    } else {
      if (tr.custom) html += '<p class="train-custom">' + U.esc(tr.custom) + '</p>';
      html += '<ul class="ex-list">';
      tr.exercises.forEach(function (ex) {
        html += '<li class="' + (ex.gated ? 'gated' : '') + '">' +
          '<div class="ex-name">' + U.esc(ex.name) + '</div>' +
          '<div class="ex-detail">' + U.esc(ex.sets) + (ex.rest ? ' · ' + U.esc(ex.rest) : '') + '</div>' +
          (ex.gateNote ? '<div class="gate">' + U.esc(ex.gateNote) + (ex.gated ? '（本周暂不做）' : '') + '</div>' : '') +
          '</li>';
      });
      html += '</ul>';
    }

    html += '<details class="safety"><summary>' + UI.icon('shield') + '安全规则<span>点击查看</span></summary><ul>' +
      C.safetyRules.map(function (r) { return '<li>' + U.esc(r) + '</li>'; }).join('') +
      '</ul></details>';

    html += '<label class="task-label train-done">' +
      '<input type="checkbox" class="chk" data-task="train"' + (checked ? ' checked' : '') + '>' +
      '<div class="task-main"><div class="task-title">' + (tr.rest ? '今天休息（打卡）' : '完成训练') + '</div></div>' +
      '</label>';

    html += '</div>';
    return html;
  }

  function weighCard(dateISO) {
    var state = S.get();
    var unit = state.weightUnit === 'kg' ? 'kg' : '斤';
    var rec = state.weights[dateISO];
    var shownVal = '';
    if (rec && rec.jin != null) {
      shownVal = unit === 'kg' ? U.round2(rec.jin / 2) : U.round2(rec.jin);
    }
    var html = '<div class="card">' + UI.sectionTitle('weight', '身体记录', '晨起空腹测量') +
      '<div class="fineprint">早晨起床、上完厕所、空腹、穿最少衣服、同一个秤。</div>' +
      '<div class="unit-toggle" role="group" aria-label="体重单位">单位：' +
        '<button class="seg' + (unit === '斤' ? ' on' : '') + '" data-unit="jin" aria-pressed="' + (unit === '斤') + '">斤</button>' +
        '<button class="seg' + (unit === 'kg' ? ' on' : '') + '" data-unit="kg" aria-pressed="' + (unit === 'kg') + '">kg</button>' +
      '</div>' +
      '<div class="weigh-row">' +
        '<input type="number" step="0.1" id="weight-input" class="input" placeholder="体重（' + unit + '）" value="' + shownVal + '">' +
        '<input type="number" step="0.1" id="waist-input" class="input" placeholder="腰围 cm（可选）" value="' + (rec && rec.waist != null ? rec.waist : '') + '">' +
      '</div>' +
      '<button class="btn btn-primary" data-action="save-weight">保存体重</button>' +
      (rec ? '<div class="task-cost">' + (unit === 'kg' ? U.round2(rec.jin / 2) + ' kg（' + U.round2(rec.jin) + ' 斤）' : U.round2(rec.jin) + ' 斤') + ' 已记录</div>' : '') +
      '<div class="chart-wrap">' + weightChart(dateISO, unit) + '</div>' +
      '</div>';
    return html;
  }

  function weightChart(dateISO, unit) {
    var state = S.get();
    var pts = [];
    Object.keys(state.weights).sort().forEach(function (d) {
      var r = state.weights[d];
      if (r && r.jin != null) {
        var v = unit === 'kg' ? r.jin / 2 : r.jin;
        pts.push({ date: d, v: v });
      }
    });
    if (pts.length === 0) return '<div class="muted small">还没有体重记录，输入后这里出现 7 日平均曲线。</div>';
    var vals = pts.map(function (p) { return p.v; });
    var avg = U.movingAvg(vals, 7);

    var W = 320, H = 150, padX = 28, padTop = 14, padBot = 22;
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    if (min === max) { min -= 1; max += 1; }
    var range = max - min;
    var n = pts.length;
    function x(i) { return padX + (n === 1 ? (W - padX * 2) / 2 : (i * (W - padX * 2) / (n - 1))); }
    function yy(v) { return padTop + (1 - (v - min) / range) * (H - padTop - padBot); }
    function poly(arr) {
      var parts = [];
      for (var i = 0; i < arr.length; i++) {
        if (arr[i] == null) continue;
        parts.push((parts.length ? 'L' : 'M') + x(i).toFixed(1) + ' ' + yy(arr[i]).toFixed(1));
      }
      return parts.join(' ');
    }
    var dotHtml = '';
    for (var i = 0; i < n; i++) {
      dotHtml += '<circle cx="' + x(i).toFixed(1) + '" cy="' + yy(vals[i]).toFixed(1) + '" r="2.4" fill="#3a7afe"/>';
    }
    return '<div class="legend"><span><i class="dot"></i>每日</span><span><i class="line"></i>7 日均线</span></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart">' +
      '<text x="2" y="' + (padTop + 4) + '" class="axis">' + U.round2(max) + '</text>' +
      '<text x="2" y="' + (H - padBot + 4) + '" class="axis">' + U.round2(min) + '</text>' +
      '<path d="' + poly(avg) + '" fill="none" stroke="#f0a600" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="' + poly(vals) + '" fill="none" stroke="#3a7afe" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.6"/>' +
      dotHtml +
      '</svg>';
  }

  function journalCard(dateISO) {
    var text = S.get().journals[dateISO] || '';
    return '<div class="card">' + UI.sectionTitle('note', '每日总结', '写点感受') +
      '<textarea id="journal-input" class="input journal-input" rows="4" placeholder="今天吃得怎么样？训练累不累？有没有什么想记下来的……">' + U.esc(text) + '</textarea>' +
      '<div class="fineprint">只存在本机。写几天后可在「设置」里导出总结，发给智能体查看分析。</div>' +
      '</div>';
  }

  function clearDayCard(dateISO) {
    var d = S.get().checkins[dateISO];
    var done = d ? Object.keys(d).length : 0;
    if (!done) return '';
    return '<div class="card">' + UI.sectionTitle('history', '清空本日打卡', '共 ' + done + ' 项已打卡') +
      '<div class="fineprint">只清空这一天的饮食、补剂、训练打卡，库存扣减会自动恢复。体重、每日总结、低碳/高碳设置和账本记录都会保留。</div>' +
      '<button class="btn btn-danger wide" data-action="clear-day">清空 ' + mdLabel(dateISO) + ' 的打卡</button>' +
      '</div>';
  }

  function bindNav(container, opts) {
    var back = container.querySelector('[data-action="back"]');
    if (back && opts.onBack) back.addEventListener('click', opts.onBack);
  }

  function bind(container, dateISO, opts) {
    bindNav(container, opts);

    // 打卡
    container.querySelectorAll('input.chk[data-task]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var taskId = cb.getAttribute('data-task');
        var isMeal = taskId.indexOf('meal_') === 0;
        if (cb.checked) {
          warnIfShort(dateISO, taskId);
          if (isMeal) {
            // 记录这次打卡用的是哪套餐单，之后改日类型也不会算错
            var st = S.get();
            if (!st.checkinPlan[dateISO]) st.checkinPlan[dateISO] = {};
            st.checkinPlan[dateISO][taskId] = D.mealTaskPlan(dateISO, taskId);
          }
          S.setChecked(dateISO, taskId, true);
        } else {
          if (isMeal) {
            var st2 = S.get();
            if (st2.checkinPlan[dateISO]) {
              delete st2.checkinPlan[dateISO][taskId];
              if (Object.keys(st2.checkinPlan[dateISO]).length === 0) delete st2.checkinPlan[dateISO];
            }
          }
          S.setChecked(dateISO, taskId, false);
        }
        render(container, dateISO, opts);
        if (App.refreshChrome) App.refreshChrome();
      });
    });

    // 低碳 / 高碳 切换
    container.querySelectorAll('[data-daytype]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var target = btn.getAttribute('data-daytype');
        if (target === D.dayType(dateISO)) return;
        UI.confirm('改为' + (target === 'high' ? '高碳' : '低碳') + '日？',
          '这一天的餐单、热量和预计花费会切换。已经打勾吃过的东西按原餐单保留记录，不会重复扣库存。',
          function () {
            var st = S.get();
            // 切换前给现有打卡补上快照（含旧版本没有快照的数据）
            if (!st.checkinPlan[dateISO]) st.checkinPlan[dateISO] = {};
            D.mealRowModel(dateISO).forEach(function (row) {
              if (S.isChecked(dateISO, row.taskId)) st.checkinPlan[dateISO][row.taskId] = row.plan;
            });
            if (target === D.naturalType(dateISO)) delete st.dayOverrides[dateISO];
            else st.dayOverrides[dateISO] = target;
            S.save();
            render(container, dateISO, opts);
            if (App.refreshChrome) App.refreshChrome();
          }, '切换');
      });
    });

    // 米饭量切换
    container.querySelectorAll('[data-rice]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        S.get().riceChoices[dateISO] = parseFloat(btn.getAttribute('data-rice'));
        S.save();
        render(container, dateISO, opts);
        if (App.refreshChrome) App.refreshChrome();
      });
    });

    // 单位切换
    container.querySelectorAll('[data-unit]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        S.get().weightUnit = btn.getAttribute('data-unit');
        S.save();
        render(container, dateISO, opts);
      });
    });

    // 清空本日打卡
    var clearBtn = container.querySelector('[data-action="clear-day"]');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        UI.confirm('清空 ' + mdLabel(dateISO) + ' 的打卡？',
          '会取消这一天所有打勾的饮食、补剂和训练，按打卡扣掉的库存会自动恢复。体重、每日总结、低碳/高碳设置和账本记录不受影响。',
          function () {
            S.clearDayCheckins(dateISO);
            render(container, dateISO, opts);
            if (App.refreshChrome) App.refreshChrome();
            UI.toast('已清空打卡，库存已恢复');
          }, '清空打卡');
      });
    }

    // 保存体重
    var saveBtn = container.querySelector('[data-action="save-weight"]');
    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        var wi = container.querySelector('#weight-input');
        var wa = container.querySelector('#waist-input');
        var val = parseFloat(wi.value);
        if (isNaN(val) || val <= 0) { UI.toast('请输入有效体重'); return; }
        var unit = S.get().weightUnit;
        var jin = unit === 'kg' ? val * 2 : val;
        var waist = parseFloat(wa.value);
        S.get().weights[dateISO] = { jin: U.round2(jin), waist: isNaN(waist) ? null : waist };
        S.save();
        UI.toast('已记录 ' + U.round2(val) + ' ' + (unit === 'kg' ? 'kg' : '斤'));
        render(container, dateISO, opts);
        if (App.refreshChrome) App.refreshChrome();
      });
    }

    // 每日总结（直接保存，不重渲染）
    var journal = container.querySelector('#journal-input');
    if (journal) {
      journal.addEventListener('input', function () {
        var v = journal.value;
        if (v.trim()) S.get().journals[dateISO] = v;
        else delete S.get().journals[dateISO];
        S.save();
      });
    }
  }

  function warnIfShort(dateISO, taskId) {
    var entries = D.consumptionEntries(dateISO).filter(function (e) { return e.taskId === taskId; });
    var short = [];
    entries.forEach(function (e) {
      var item = C.items[e.itemId];
      if (item.trackStock === false) return;
      if (D.stockShown(e.itemId) < e.qty) short.push(item.name);
    });
    short = short.filter(function (v, i, a) { return a.indexOf(v) === i; });
    if (short.length) UI.toast('库存不足：' + short.join('、') + '，记得补货');
  }

  App.views = App.views || {};
  App.views.day = { render: render, mdLabel: mdLabel };
})();
