/* views/settings.js — 开始日期、目标、阈值、导出/导入、清空、隐私 */
(function () {
  'use strict';
  var App = window.App;
  var C = App.config, U = App.utils, S = App.store, D = App.domain, UI = App.ui;

  function render(container) {
    var state = S.get();
    var unit = state.weightUnit === 'kg' ? 'kg' : '斤';
    var targetVal = '';
    if (state.targetWeight != null && state.targetWeight !== '' && isFinite(state.targetWeight)) {
      targetVal = unit === 'kg' ? U.round2(state.targetWeight / 2) : U.round2(state.targetWeight);
    }

    var html = '<div class="day-head compact"><div class="day-top"><div class="day-title-group">' +
      '<h1 class="day-date">设置</h1><div class="day-sub">目标、提醒与数据管理</div></div></div></div>';

    // 基本信息
    html += '<div class="card">' + UI.sectionTitle('target', '目标与周期', '可自定义') +
      '<label class="field">开始日期<input type="date" id="plan-start" class="input" value="' + state.startDate + '"></label>' +
      '<label class="field">计划天数<input type="number" id="plan-days" class="input" min="1" max="365" step="1" value="' + state.totalDays + '"></label>' +
      '<div class="kv"><span>结束日期</span><b id="plan-end">' + U.planEnd() + '（第 ' + U.planDays() + ' 天）</b></div>' +
      '<button class="btn btn-primary wide" data-action="save-plan">保存计划周期</button>' +
      '<div class="fineprint">改开始日期后，3 低 1 高的节奏从新的第 1 天重新算。已打的卡按原餐单保留、库存不变；范围外的旧记录也保留，只是不在日历里显示。</div>' +
      '<label class="field">目标体重（' + unit + '）<input type="number" step="0.1" id="target-input" class="input" placeholder="可选" value="' + targetVal + '"></label>' +
      '</div>';

    // 阈值
    html += '<div class="card">' + UI.sectionTitle('bell', '提醒阈值', '低库存自动提醒') + '<div class="fineprint">剩到该数量就红色提醒并进待买清单。</div>';
    C.itemsOrder.forEach(function (id) {
      var item = C.items[id];
      if (item.disabled || item.trackStock === false) return;
      var th = state.thresholds[id];
      if (th == null) th = item.threshold;
      html += '<div class="threshold-row"><span>' + (item.emoji || '') + ' ' + U.esc(item.name) + '</span>' +
        '<input type="number" step="any" class="input tiny" data-th="' + id + '" value="' + th + '"> ' + item.unit + '</div>';
    });
    html += '</div>';

    // 库存
    html += '<div class="card">' + UI.sectionTitle('inventory', '初始库存', '校准当前余量') +
      '<button class="btn btn-ghost wide" data-action="reinit-stock">重新录入当前各物品数量</button>' +
      '<div class="fineprint">已买到的也可以直接在账本记购买，会自动加库存。</div>' +
      '</div>';

    // 备份
    html += '<div class="card">' + UI.sectionTitle('backup', '备份与恢复', '数据由你掌握') +
      '<button class="btn btn-primary wide" data-action="export">导出备份（JSON 文件）</button>' +
      '<div class="fineprint">换手机 / 重装浏览器前先导出，存网盘或微信收藏。清浏览器数据会丢记录。</div>' +
      '<label class="btn btn-ghost wide file-btn">导入恢复（选择备份文件）' +
        '<input type="file" accept="application/json,.json" id="import-file" hidden>' +
      '</label>' +
      '<button class="btn btn-danger wide" data-action="reset">清空全部数据</button>' +
      '</div>';

    // 每日总结导出
    html += '<div class="card">' + UI.sectionTitle('note', '每日总结', '导出给智能体分析') +
      '<button class="btn btn-primary wide" data-action="export-journal">导出总结（Markdown）</button>' +
      '<div class="fineprint">按日期整理你写的总结，附上当天体重和完成度，生成 .md 文件，可直接发给智能体查看分析。</div>' +
      '</div>';

    // 隐私
    html += '<div class="card privacy-card">' + UI.sectionTitle('privacy', '隐私与安全', '仅存储于此设备') +
      '<div class="muted small">· 不登录、不联网上传、无统计埋点。<br>' +
      '· 记录只存在这台手机的浏览器本地。<br>' +
      '· 别点浏览器「清除浏览数据」，否则记录会丢失。<br>' +
      '· 定期导出备份最稳妥。</div>' +
      '</div>' +
      '<div class="center muted small">饮食训练 · 本地版 v1</div>';

    container.innerHTML = html;
    bind(container);
  }

  function bind(container) {
    // 计划周期：开始日期 + 天数
    var planStartInp = container.querySelector('#plan-start');
    var planDaysInp = container.querySelector('#plan-days');
    var planEndEl = container.querySelector('#plan-end');

    function readPlan() {
      var start = planStartInp ? planStartInp.value : '';
      var days = planDaysInp ? parseInt(planDaysInp.value, 10) : NaN;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !(days >= 1 && days <= 365)) return null;
      return { start: start, days: days, end: U.addDays(start, days - 1) };
    }

    function previewPlan() {
      var p = readPlan();
      if (planEndEl) planEndEl.textContent = p ? (p.end + '（第 ' + p.days + ' 天）') : '—';
    }

    if (planStartInp) planStartInp.addEventListener('input', previewPlan);
    if (planDaysInp) planDaysInp.addEventListener('input', previewPlan);

    var savePlanBtn = container.querySelector('[data-action="save-plan"]');
    if (savePlanBtn) savePlanBtn.addEventListener('click', function () {
      var p = readPlan();
      if (!p) { UI.toast('请填有效的开始日期和 1–365 天'); return; }
      var st = S.get();
      if (p.start === st.startDate && p.days === st.totalDays) { UI.toast('计划没有变化'); return; }
      UI.confirm('更新计划周期？',
        '从 ' + p.start + ' 开始，共 ' + p.days + ' 天（到 ' + p.end + '）。3 低 1 高从第 1 天重新算；已有打卡、库存和账本都会保留。',
        function () {
          st.startDate = p.start;
          st.totalDays = p.days;
          S.save();
          render(container);
          if (App.refreshChrome) App.refreshChrome();
          UI.toast('计划已更新');
        }, '更新');
    });

    container.querySelectorAll('[data-th]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var id = inp.getAttribute('data-th');
        var v = parseFloat(inp.value);
        if (isNaN(v) || v < 0) { UI.toast('阈值无效'); inp.value = S.get().thresholds[id]; return; }
        S.get().thresholds[id] = v;
        S.save();
        if (App.refreshChrome) App.refreshChrome();
      });
    });

    var target = container.querySelector('#target-input');
    if (target) target.addEventListener('change', function () {
      var v = parseFloat(target.value);
      if (isNaN(v)) { S.get().targetWeight = ''; S.save(); return; }
      var unit = S.get().weightUnit;
      S.get().targetWeight = U.round2(unit === 'kg' ? v * 2 : v);
      S.save();
    });

    var reinit = container.querySelector('[data-action="reinit-stock"]');
    if (reinit) reinit.addEventListener('click', function () {
      if (App.startStockSetup) App.startStockSetup(function () { if (App.refreshChrome) App.refreshChrome(); });
    });

    var exp = container.querySelector('[data-action="export"]');
    if (exp) exp.addEventListener('click', doExport);

    var expJournal = container.querySelector('[data-action="export-journal"]');
    if (expJournal) expJournal.addEventListener('click', doExportJournal);

    var imp = container.querySelector('#import-file');
    if (imp) imp.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var res = S.importJSON(reader.result);
        if (res.ok) {
          UI.toast('导入成功，正在刷新');
          setTimeout(function () { location.reload(); }, 600);
        } else {
          UI.openModal({ title: '导入失败', body: '<p class="muted">' + U.esc(res.error) + '</p>', actions: [{ label: '知道了', primary: true }] });
        }
      };
      reader.readAsText(file);
    });

    var reset = container.querySelector('[data-action="reset"]');
    if (reset) reset.addEventListener('click', function () {
      UI.confirm('清空全部数据？', '这会把打卡、库存、账本、体重全部删除，且无法恢复（除非你已导出备份）。', function () {
        S.resetAll();
        UI.toast('已清空，正在刷新');
        setTimeout(function () { location.reload(); }, 500);
      }, '清空');
    });
  }

  function downloadText(text, filename, mime) {
    try {
      var blob = new Blob([text], { type: mime || 'text/plain' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      return true;
    } catch (e) {
      return false;
    }
  }

  function doExport() {
    if (downloadText(S.exportJSON(), 'diet-backup-' + U.todayISO() + '.json', 'application/json')) {
      UI.toast('已导出，请保存到网盘');
    } else {
      UI.toast('导出失败，可换浏览器试试');
    }
  }

  function doExportJournal() {
    var state = S.get();
    var journals = state.journals || {};
    var dates = Object.keys(journals).filter(function (d) {
      return String(journals[d] || '').trim();
    }).sort();
    if (!dates.length) { UI.toast('还没有写每日总结'); return; }

    var out = ['# 饮食训练 · 每日总结', '',
      '计划：' + U.planStart() + ' 至 ' + U.planEnd() + '（' + U.planDays() + ' 天，3 低 1 高）'];
    dates.forEach(function (d) {
      var meta = D.dayMeta(d);
      var head = '## ' + d + ' ' + meta.weekday;
      if (meta.inPlan) {
        head += ' · ' + meta.typeLabel + ' · 完成 ' + Math.round(D.completionOf(d).ratio * 100) + '%';
      }
      out.push('', head);

      var rec = state.weights[d];
      if (rec && rec.jin != null) {
        var line = '体重 ' + U.round2(rec.jin / 2) + ' kg（' + U.round2(rec.jin) + ' 斤）';
        if (rec.waist != null) line += '，腰围 ' + rec.waist + ' cm';
        out.push('- ' + line);
      }
      out.push('', String(journals[d]).trim());
    });

    if (downloadText(out.join('\n'), 'diet-journal-' + U.todayISO() + '.md', 'text/markdown')) {
      UI.toast('已导出总结，可发给智能体分析');
    } else {
      UI.toast('导出失败，可换浏览器试试');
    }
  }

  App.views = App.views || {};
  App.views.settings = { render: render };
})();
