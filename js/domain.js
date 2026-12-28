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
    var start = U.planStart(), days = U.planDays();
    for (var i = 0; i < days; i++) arr.push(U.addDays(start, i));
    return arr;
  }

  // 有打卡记录的日期。库存扣减按它统计，改计划周期不会漏算历史消耗。
  function checkinDates() {
    return Object.keys(st().checkins || {}).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); });
  }

  // 这一天的实际类型：手动调整优先，否则按 3 低 1 高循环。
  function dayType(dateISO) {
    var ov = st().dayOverrides[dateISO];
    if (ov === 'low' || ov === 'high') return ov;
    return U.isHigh(dateISO) ? 'high' : 'low';
  }

  function naturalType(dateISO) { return U.isHigh(dateISO) ? 'high' : 'low'; }

  function isOverridden(dateISO) { return dayType(dateISO) !== naturalType(dateISO); }

  function dayMeta(dateISO) {
    var n = U.dayNumber(dateISO);
    var type = dayType(dateISO);
    var high = type === 'high';
    var inPlan = n >= 1 && n <= U.planDays();
    return {
      iso: dateISO,
      dayNumber: n,
      inPlan: inPlan,
      isHigh: high,
      type: type,
      typeLabel: high ? '高碳日' : '低碳日',
      overridden: isOverridden(dateISO),
      weekday: U.weekdayCN(dateISO),
      macros: high ? C.macros.high : C.macros.low,
      label: U.weekdayCN(dateISO) + ' · ' + (dateISO.slice(5).replace('-', '/'))
    };
  }

  // ---- 任务解析 ----
  function mealTasks(dateISO) {
    return C.meals[dayType(dateISO)] || [];
  }

  function mealTaskDef(planType, taskId) {
    var list = C.meals[planType] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === taskId) return list[i];
    return null;
  }

  // 某个餐任务当时按哪套餐单记账：已打勾的用快照，否则用当前类型。
  function mealTaskPlan(dateISO, taskId) {
    var cp = st().checkinPlan[dateISO];
    var v = S.isChecked(dateISO, taskId) && cp && cp[taskId];
    return (v === 'low' || v === 'high') ? v : dayType(dateISO);
  }

  // 今日餐列表：当前餐单的行；已按旧餐单打勾的行沿用原定义（继承已吃）。
  function mealRowModel(dateISO) {
    var cur = dayType(dateISO);
    var other = cur === 'high' ? 'low' : 'high';
    var ids = [];
    (C.meals[cur] || []).forEach(function (t) { ids.push(t.id); });
    (C.meals[other] || []).forEach(function (t) { if (ids.indexOf(t.id) === -1) ids.push(t.id); });
    for (const id of Object.keys(st().portionIndex[dateISO] || {})) {
      if (id.startsWith('meal_') && S.isChecked(dateISO, id) && !ids.includes(id)) ids.push(id);
    }
    return ids.map(function (id) {
      var plan = mealTaskPlan(dateISO, id);
      var def = frozenPortion(dateISO, id) || mealTaskDef(plan, id) || mealTaskDef(cur, id);
      return { taskId: id, plan: plan, def: def, curType: cur };
    });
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

  // checkinPlan 延续旧版的高/低碳类型。另存实际使用的完整条目，
  // 相同的条目只存一份，每次打卡只增加数字索引，避免多年重复复制食谱。
  function frozenPortion(d, id) {
    return S.isChecked(d, id) && st().portions[st().portionIndex[d]?.[id]];
  }

  function freezePortion(d, id) {
    if (frozenPortion(d, id)) return;
    const source = id.startsWith('meal_') ? mealTaskDef(mealTaskPlan(d, id), id) :
      C.supplements.find(t => t.id === id);
    if (!source || source.info) return;
    const s = st();
    const entry = { ...source, deduct: resolveDeduct(source, d) };
    const json = JSON.stringify(entry);
    let i = s.portions.findIndex(t => JSON.stringify(t) === json);
    if (i < 0) i = s.portions.push(entry) - 1;
    (s.portionIndex[d] ||= {})[id] = i;
  }

  function supplementRows(d) {
    const ids = new Set(C.supplements.map(t => t.id));
    for (const id of Object.keys(st().portionIndex[d] || {})) {
      if (id.startsWith('sup_') && S.isChecked(d, id)) ids.add(id);
    }
    return [...ids].map(id => frozenPortion(d, id) || C.supplements.find(t => t.id === id));
  }

  function actualDeduct(dateISO, task) {
    return st().mealActual[dateISO]?.[task.id]?.qty || resolveDeduct(task, dateISO);
  }

  function snapshotTraining(dateISO) {
    const { title, weekday, rest, week } = trainingForDate(dateISO);
    return { title, weekday, rest, week };
  }

  function freezeHistory() {
    const s = st();
    for (const d of checkinDates()) {
      for (const [id, checked] of Object.entries(s.checkins[d])) {
        if (!checked) continue;
        if (id.startsWith('meal_')) {
          const plans = s.checkinPlan[d] ||= {};
          plans[id] ??= dayType(d);
        }
        if (id === 'train') s.trainingActual[d] ??= snapshotTraining(d);
        else freezePortion(d, id);
      }
    }
  }

  // 以下写操作由 store.change 统一提交，快照和打卡始终同时生效。
  function setChecked(d, id, checked) {
    const s = st();
    if (checked) {
      if (S.isChecked(d, id)) return;
      (s.checkins[d] ||= {})[id] = Date.now();
      if (id.startsWith('meal_')) (s.checkinPlan[d] ||= {})[id] = dayType(d);
      if (id === 'train') s.trainingActual[d] = snapshotTraining(d);
      else freezePortion(d, id);
    } else {
      for (const dates of [s.checkins, s.checkinPlan, s.mealActual, s.portionIndex]) {
        if (!dates[d]) continue;
        delete dates[d][id];
        if (!Object.keys(dates[d]).length) delete dates[d];
      }
      if (id === 'train') delete s.trainingActual[d];
    }
  }

  function clearDay(d) {
    const s = st();
    for (const key of ['checkins', 'checkinPlan', 'mealActual', 'trainingActual', 'portionIndex']) delete s[key][d];
  }

  function supplementItem(id) {
    return ['protein', 'creatine', 'd3k2', 'fishoil', 'multi', 'vitA', 'vitC'].includes(id);
  }

  // 某天所有可执行的『消耗』条目（吃 + 补剂）。已按旧餐单打勾的任务沿用快照。
  function consumptionEntries(dateISO) {
    var out = [];
    mealRowModel(dateISO).forEach(function (row) {
      var t = row.def;
      if (!t || t.info || !t.deduct) return;
      var dd = actualDeduct(dateISO, t);
      for (var id in dd) out.push({ taskId: row.taskId, itemId: id, qty: dd[id], group: 'meal', plan: row.plan });
    });
    supplementRows(dateISO).forEach(function (t) {
      var dd = t.deduct || {};
      for (var id in dd) out.push({ taskId: t.id, itemId: id, qty: dd[id], group: 'sup' });
    });
    return out;
  }

  // ---- 库存（盘点锚点模型 · 按日期累计）----
  // 锚点 = 某天「开始时」的真实库存（只记日期，不记时刻）。
  // 库存 = 锚点数量 + 锚点当天起的购买 − 锚点当天起（到昨天/今天）的已打卡消耗。
  // 全部按日期累计，所以同一先打卡、后盘点、来回取消勾选都不会错扣或漏扣。
  function anchorOf(itemId) {
    var a = st().stockAnchor[itemId];
    if (a && a.date && isFinite(a.qty)) return { date: a.date, qty: a.qty };
    return { date: st().stockEpoch, qty: 0 };
  }

  function purchasedTotal(itemId) {
    var sum = 0;
    st().purchases.forEach(function (p) {
      if (p.itemId === itemId && p.date <= U.todayISO()) sum += (p.baseQty || 0);
    });
    return sum;
  }

  // 某一天记入的购买量（按购买日期，含当天）
  function purchasedOn(itemId, dateISO) {
    var sum = 0;
    st().purchases.forEach(function (p) {
      if (p.itemId === itemId && String(p.date) === dateISO) sum += (p.baseQty || 0);
    });
    return sum;
  }

  // 某一天已打卡吃掉的量（含当天，不论打卡时刻）
  function consumedOn(itemId, dateISO) {
    var sum = 0;
    consumptionEntries(dateISO).forEach(function (e) {
      if (e.itemId === itemId && S.isChecked(dateISO, e.taskId)) sum += e.qty;
    });
    return sum;
  }

  // 单次渲染仅扫描一遍历史。持久化和本地午夜都会使缓存失效。
  let cachedState, cachedRevision, cachedDate, stock;
  function stockOf(itemId) {
    const today = U.todayISO();
    if (cachedState !== st() || cachedRevision !== S.revision() || cachedDate !== today) {
      const anchors = {};
      stock = {};
      for (const id of C.itemsOrder) {
        anchors[id] = anchorOf(id);
        stock[id] = anchors[id].qty;
      }
      for (const p of st().purchases) {
        if (!Object.hasOwn(anchors, p.itemId)) continue;
        if (p.date >= anchors[p.itemId].date && p.date <= today) stock[p.itemId] += p.baseQty;
      }
      for (const date of checkinDates()) {
        if (date > today) continue;
        for (const e of consumptionEntries(date)) {
          if (date >= anchors[e.itemId].date && S.isChecked(date, e.taskId)) stock[e.itemId] -= e.qty;
        }
      }
      cachedState = st();
      cachedRevision = S.revision();
      cachedDate = today;
    }
    return U.round2(stock[itemId] || 0);
  }

  // 界面永远显示非负；欠的另给小字提示。
  function stockShown(itemId) { return Math.max(0, U.round2(stockOf(itemId))); }
  function stockOver(itemId) { return Math.max(0, U.round2(-stockOf(itemId))); }

  // 校准：qtyCurrent 是「此刻」的真实余量；内部换算成「今天开始时」的锚点基数，
  // 这样今天已打卡的消耗仍会照常扣、已记的购买仍会照常加，来回取消也能正确回滚。
  function setAnchor(itemId, qtyCurrent, dateISO) {
    var d = dateISO || U.todayISO();
    var base = (qtyCurrent || 0) - purchasedOn(itemId, d) + consumedOn(itemId, d);
    st().stockAnchor[itemId] = { date: d, qty: U.round2(base) };
  }

  // 旧算法（迁移专用）：initial + manual + 截至今天购买 − 截至今天已打卡
  function legacyStock(itemId) {
    var sum = 0;
    checkinDates().forEach(function (dateISO) {
      if (dateISO > U.todayISO()) return;
      consumptionEntries(dateISO).forEach(function (e) {
        if (e.itemId === itemId && S.isChecked(dateISO, e.taskId)) sum += e.qty;
      });
    });
    var s = st();
    return (s.initialStock[itemId] || 0) + (s.manualDelta[itemId] || 0) + purchasedTotal(itemId) - sum;
  }

  // v2（带时刻）算法，仅用于从 stockModel=2 升级到 3 时读取当时的余量。
  function stockV2(itemId) {
    var a = st().stockAnchor[itemId];
    if (!(a && a.date && isFinite(a.qty))) return legacyStock(itemId);
    var at = a.at || 0, today = U.todayISO(), sum = a.qty;
    st().purchases.forEach(function (p) {
      if (p.itemId !== itemId) return;
      var d = String(p.date || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      if (d <= today && (d > a.date || (d === a.date && (p.createdAt || 0) >= at))) sum += (p.baseQty || 0);
    });
    checkinDates().forEach(function (dateISO) {
      if (dateISO < a.date || dateISO > today) return;
      consumptionEntries(dateISO).forEach(function (e) {
        if (e.itemId !== itemId) return;
        if (!S.isChecked(dateISO, e.taskId)) return;
        if (dateISO === a.date && !(S.checkedAt(dateISO, e.taskId) >= at)) return;
        sum -= e.qty;
      });
    });
    return sum;
  }

  // 首次加载或升级时把旧库存折算成「今天开始」的盘点锚点。返回是否发生了有数据的迁移。
  function ensureStockMigration() {
    var s = st();
    if (s.stockModel === 3) return false;
    var hadData = !!s.onboarded || (s.purchases && s.purchases.length > 0) ||
      Object.keys(s.checkins || {}).length > 0;
    var today = U.todayISO();
    C.itemsOrder.forEach(function (id) {
      var item = C.items[id];
      if (item.disabled || item.trackStock === false) return;
      // 旧模型算出的「此刻」余量
      var current = (s.stockModel === 2) ? stockV2(id) : legacyStock(id);
      // 换算成「今天开始时」的基数：减去今天购买，加回今天已消耗
      var base = current - purchasedOn(id, today) + consumedOn(id, today);
      s.stockAnchor[id] = { date: today, qty: U.round2(base) };
    });
    s.stockModel = 3;
    return hadData;
  }

  // ---- 单价 ----
  function priceOf(itemId) {
    var best = null;
    st().purchases.forEach(function (p) {
      if (p.itemId !== itemId || p.date > U.todayISO() || !(p.unitPrice > 0)) return;
      if (!best || p.date >= best.date) best = p;
    });
    return best ? best.unitPrice : null;
  }

  // 原计划估算与实际使用成本分开。缺价部分不推定为 0，也不计入现金账。
  function costs(dateISO, actual, single) {
    let total = 0, known = false, missing = false;
    const tasks = single ? [single] : [...(actual ? mealRowModel(dateISO).map(r => r.def) :
      mealTasks(dateISO)), ...(actual ? supplementRows(dateISO) : C.supplements)];
    for (const task of tasks) {
      if (!task?.deduct || (actual && !S.isChecked(dateISO, task.id))) continue;
      const usage = actual ? actualDeduct(dateISO, task) : resolveDeduct(task, dateISO);
      for (const [id, qty] of Object.entries(usage)) {
        if (!qty) continue;
        const price = priceOf(id);
        if (price == null) missing = true;
        else { known = true; total += price * qty; }
      }
    }
    return { total: known ? U.round2(total) : null, missing };
  }

  // ---- 低库存提醒 ----
  function lowStockItems() {
    var out = [];
    C.itemsOrder.forEach(function (id) {
      var item = C.items[id];
      if (item.disabled || item.trackStock === false) return;
      if (supplementItem(id) && !st().supplementReminders) return;
      var stock = stockShown(id);
      var th = st().thresholds[id];
      if (th == null) th = item.threshold;
      if (stock <= th) out.push({ id: id, stock: stock, threshold: th });
    });
    return out;
  }

  // 建议采购量（覆盖约 10 天）与预估花费。factor>1 时按整个采购单位凑整（如蛋白粉按袋）。
  function suggestedPurchase(itemId) {
    var item = C.items[itemId];
    var stock = stockShown(itemId);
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
    var weekday = st().trainingPlan[dateISO] ?? d.getDay();
    var sch = C.schedule[weekday];
    // 动作周次从训练起点计算，不随饮食周期重排。
    var n = U.diffDays(st().trainingStart, dateISO) + 1;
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
      weekday: weekday,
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
    mealRowModel(dateISO).forEach(function (row) { if (row.def && !row.def.info && !row.def.proteinScoop) ids.push(row.taskId); });
    if (!trainingForDate(dateISO).rest || S.isChecked(dateISO, 'train')) ids.push('train');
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
    dayType: dayType,
    naturalType: naturalType,
    isOverridden: isOverridden,
    dayMeta: dayMeta,
    mealTasks: mealTasks,
    mealTaskDef: mealTaskDef,
    mealTaskPlan: mealTaskPlan,
    mealRowModel: mealRowModel,
    riceChoiceFor: riceChoiceFor,
    resolveDeduct: resolveDeduct,
    consumptionEntries: consumptionEntries,
    purchasedTotal: purchasedTotal,
    stockOf: stockOf,
    stockShown: stockShown,
    stockOver: stockOver,
    setAnchor: setAnchor,
    ensureStockMigration: ensureStockMigration,
    priceOf: priceOf,
    freezeHistory, setChecked, clearDay, costs, actualDeduct, supplementItem, supplementRows,
    lowStockItems: lowStockItems,
    suggestedPurchase: suggestedPurchase,
    trainingForDate: trainingForDate,
    dayChecklist: dayChecklist,
    isTaskDone: isTaskDone,
    completionOf: completionOf
  };
})();
