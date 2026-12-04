/* domain.js — 业务计算：每日任务、扣减解析、动态库存、单价、花费、低库存、训练计划 */
(function () {
  'use strict';
  var App = window.App;
  var C = App.config;
  var U = App.utils;
  var S = App.store;

  function st() { return S.get(); }

  // ---- 日期/周期 ----
  function allPlanDates() {
    var arr = [];
    for (var i = 0; i < C.TOTAL_DAYS; i++) arr.push(U.addDays(C.START_DATE, i));
    return arr;
  }

  function dayMeta(dateISO) {
    var n = U.dayNumber(dateISO);
    var high = U.isHigh(dateISO);
    var inPlan = n >= 1 && n <= C.TOTAL_DAYS;
    return {
      iso: dateISO,
      dayNumber: n,
      inPlan: inPlan,
      isHigh: high,
      type: high ? 'high' : 'low',
      typeLabel: high ? '高碳日' : '低碳日',
      weekday: U.weekdayCN(dateISO),
      macros: high ? C.macros.high : C.macros.low,
      label: U.weekdayCN(dateISO) + ' · ' + (dateISO.slice(5).replace('-', '/'))
    };
  }

  // ---- 任务解析 ----
  function mealTasks(dateISO) {
    return C.meals[U.dayType(dateISO)] || [];
  }

  function riceChoiceFor(dateISO) {
    var v = st().riceChoices[dateISO];
    return (v === 3 || v === 3.0) ? 3 : C.DEFAULT_RICE_CHOICE;
  }

  // 把 deduct 里的 RICE_CHOICE 解析成当天选择的米饭量
  function resolveDeduct(task, dateISO) {
    var out = {};
    var d = task.deduct || {};
    for (var id in d) {
      if (!Object.prototype.hasOwnProperty.call(d, id)) continue;
      var q = d[id];
      if (q === 'RICE_CHOICE') q = riceChoiceFor(dateISO);
      out[id] = q;
    }
    return out;
  }

  // 某天所有可执行的『消耗』条目（吃 + 补剂），带打勾状态
  function consumptionEntries(dateISO) {
    var out = [];
    mealTasks(dateISO).forEach(function (t) {
      if (t.info || !t.deduct) return;
      var dd = resolveDeduct(t, dateISO);
      for (var id in dd) out.push({ taskId: t.id, itemId: id, qty: dd[id], group: 'meal' });
    });
    C.supplements.forEach(function (t) {
      var dd = t.deduct || {};
      for (var id in dd) out.push({ taskId: t.id, itemId: id, qty: dd[id], group: 'sup' });
    });
    return out;
  }

  // ---- 库存（动态计算，防漂移）----
  function purchasedTotal(itemId) {
    var sum = 0;
    st().purchases.forEach(function (p) {
      if (p.itemId === itemId) sum += (p.baseQty || 0);
    });
    return sum;
  }

  function consumedTotal(itemId) {
    var sum = 0;
    allPlanDates().forEach(function (dateISO) {
      consumptionEntries(dateISO).forEach(function (e) {
        if (e.itemId !== itemId) return;
        if (S.isChecked(dateISO, e.taskId)) sum += e.qty;
      });
    });
    return sum;
  }

  function stockOf(itemId) {
    var s = st();
    return (s.initialStock[itemId] || 0) + (s.manualDelta[itemId] || 0) + purchasedTotal(itemId) - consumedTotal(itemId);
  }

  // ---- 单价 ----
  function priceOf(itemId) {
    var best = null;
    st().purchases.forEach(function (p) {
      if (p.itemId !== itemId || !p.unitPrice) return;
      if (!best || p.date >= best.date) best = p;
    });
    return best ? best.unitPrice : null;
  }

  // ---- 花费 ----
  function costOfEntries(entries) {
    var total = 0;
    entries.forEach(function (e) {
      var p = priceOf(e.itemId);
      if (p) total += p * e.qty;
    });
    return total;
  }

  function dayPlannedCost(dateISO) {
    return costOfEntries(consumptionEntries(dateISO));
  }

  function dayActualCost(dateISO) {
    var checked = consumptionEntries(dateISO).filter(function (e) {
      return S.isChecked(dateISO, e.taskId);
    });
    return costOfEntries(checked);
  }

  // 某一餐/任务的花费
  function taskCost(dateISO, task) {
    if (!task.deduct) return 0;
    var dd = resolveDeduct(task, dateISO);
    var total = 0;
    for (var id in dd) { var p = priceOf(id); if (p) total += p * dd[id]; }
    return total;
  }

  // ---- 低库存提醒 ----
  function lowStockItems() {
    var out = [];
    C.itemsOrder.forEach(function (id) {
      var item = C.items[id];
      if (item.disabled || item.trackStock === false) return;
      var stock = stockOf(id);
      var th = st().thresholds[id];
      if (th == null) th = item.threshold;
      if (stock <= th) out.push({ id: id, stock: stock, threshold: th });
    });
    return out;
  }

  // 建议采购量（覆盖约 10 天）与预估花费。factor>1 时按整个采购单位凑整（如蛋白粉按袋）。
  function suggestedPurchase(itemId) {
    var item = C.items[itemId];
    var stock = stockOf(itemId);
    var cover = Math.ceil((item.avgDaily || 0) * 10);
    var factor = item.factor || 1;
    var deficit = Math.max(0, cover - stock);
    var buyQty = Math.max(1, Math.ceil(deficit / factor));
    var qty = buyQty * factor;
    var price = priceOf(itemId);
    return { qty: qty, buyQty: buyQty, buyUnit: item.purchaseUnit, estCost: price ? price * qty : null };
  }

  // ---- 训练 ----
  function trainingForDate(dateISO) {
    var d = U.parseISO(dateISO);
    var sch = C.schedule[d.getDay()];
    var n = U.dayNumber(dateISO);
    var week = n >= 1 ? Math.ceil(n / 7) : 1;
    var exs = (sch.items || []).map(function (id) {
      var ex = C.exercises[id];
      var gated = !!(ex.weekGate && week < ex.weekGate);
      return {
        id: id, name: ex.name, sets: ex.sets, rest: ex.rest,
        gated: gated, gateNote: ex.gateNote || ''
      };
    });
    return {
      weekday: d.getDay(),
      title: sch.title,
      rest: !!sch.rest,
      cardio: !!sch.cardio,
      custom: sch.custom || '',
      week: week,
      exercises: exs
    };
  }

  // ---- 完成度 ----
  function dayChecklist(dateISO) {
    // 返回所有『可打勾任务』的 id 列表（不含 info 行），用于完成度
    var ids = [];
    mealTasks(dateISO).forEach(function (t) { if (!t.info) ids.push(t.id); });
    C.supplements.forEach(function (t) { ids.push(t.id); });
    ids.push('train');
    ids.push('weigh');
    return ids;
  }

  function isTaskDone(dateISO, taskId) {
    if (taskId === 'weigh') return !!st().weights[dateISO];
    return S.isChecked(dateISO, taskId);
  }

  function completionOf(dateISO) {
    var ids = dayChecklist(dateISO);
    var done = ids.filter(function (id) { return isTaskDone(dateISO, id); }).length;
    return { done: done, total: ids.length, ratio: ids.length ? done / ids.length : 0 };
  }

  App.domain = {
    allPlanDates: allPlanDates,
    dayMeta: dayMeta,
    mealTasks: mealTasks,
    riceChoiceFor: riceChoiceFor,
    resolveDeduct: resolveDeduct,
    consumptionEntries: consumptionEntries,
    purchasedTotal: purchasedTotal,
    consumedTotal: consumedTotal,
    stockOf: stockOf,
    priceOf: priceOf,
    dayPlannedCost: dayPlannedCost,
    dayActualCost: dayActualCost,
    taskCost: taskCost,
    lowStockItems: lowStockItems,
    suggestedPurchase: suggestedPurchase,
    trainingForDate: trainingForDate,
    dayChecklist: dayChecklist,
    isTaskDone: isTaskDone,
    completionOf: completionOf
  };
})();
