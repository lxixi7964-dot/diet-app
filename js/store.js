/* store.js — localStorage 持久化、默认状态、导出/导入/重置 */
(function () {
  'use strict';
  var App = window.App;
  var C = App.config;
  var KEY = C.STORAGE_KEY;

  function defaultThresholds() {
    var t = {};
    C.itemsOrder.forEach(function (id) { t[id] = C.items[id].threshold; });
    return t;
  }

  function defaultStock() {
    var s = {};
    C.itemsOrder.forEach(function (id) { s[id] = 0; });
    return s;
  }

  function defaults() {
    return {
      version: 1,
      stockModel: 1,          // 默认触发一次迁移；完成后为 3=按日期累计的盘点锚点
      onboarded: false,
      startDate: C.START_DATE,  // 计划第 1 天（可在设置里改）
      totalDays: C.TOTAL_DAYS,  // 计划天数（可在设置里改）
      weightUnit: 'jin',
      targetWeight: '',
      thresholds: defaultThresholds(),
      stockAnchor: {},        // {itemId: {date, qty}} 盘点锚点：某天开始时的真实库存
      initialStock: defaultStock(),   // 旧字段，仅迁移用，不再参与计算
      manualDelta: defaultStock(),    // 旧字段，仅迁移用，不再参与计算
      checkins: {},           // {date: {taskId: 时间戳}} 打卡
      weights: {},
      riceChoices: {},
      dayOverrides: {},       // {date: 'low'|'high'} 手动调整的日类型
      checkinPlan: {},        // {date: {taskId: 'low'|'high'}} 打卡时的餐单快照
      purchases: [],
      shoppingNotes: {},
      journals: {}
    };
  }

  // 合并缺省字段，保证老数据不炸
  function normalize(obj) {
    var base = defaults();
    if (!obj || typeof obj !== 'object') return base;
    var out = {};
    for (var k in base) if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
    for (var k2 in obj) if (Object.prototype.hasOwnProperty.call(obj, k2)) out[k2] = obj[k2];

    // 确保每个物品都有阈值 / 库存字段
    C.itemsOrder.forEach(function (id) {
      if (out.thresholds[id] == null) out.thresholds[id] = C.items[id].threshold;
      if (out.initialStock[id] == null) out.initialStock[id] = 0;
      if (out.manualDelta[id] == null) out.manualDelta[id] = 0;
    });
    if (!Array.isArray(out.purchases)) out.purchases = [];
    if (typeof out.startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(out.startDate)) out.startDate = C.START_DATE;
    if (!isFinite(out.totalDays) || out.totalDays < 1 || out.totalDays > 365) out.totalDays = C.TOTAL_DAYS;
    out.totalDays = Math.floor(out.totalDays);
    if (typeof out.checkins !== 'object' || !out.checkins) out.checkins = {};
    if (typeof out.weights !== 'object' || !out.weights) out.weights = {};
    if (typeof out.riceChoices !== 'object' || !out.riceChoices) out.riceChoices = {};
    if (typeof out.dayOverrides !== 'object' || !out.dayOverrides) out.dayOverrides = {};
    if (typeof out.checkinPlan !== 'object' || !out.checkinPlan) out.checkinPlan = {};
    if (typeof out.stockAnchor !== 'object' || !out.stockAnchor) out.stockAnchor = {};
    if (typeof out.shoppingNotes !== 'object' || !out.shoppingNotes) out.shoppingNotes = {};
    if (typeof out.journals !== 'object' || !out.journals) out.journals = {};

    // 老购买记录补齐 baseQty / createdAt，避免库存算漏
    out.purchases.forEach(function (p) {
      var item = C.items[p.itemId];
      var factor = p.factor || (item && item.factor) || 1;
      if (p.baseQty == null || !isFinite(p.baseQty)) p.baseQty = (p.totalQty || 0) * factor;
      if (p.createdAt == null) p.createdAt = 0;
      if ((p.unitPrice == null || !isFinite(p.unitPrice)) && p.totalPrice > 0 && p.baseQty > 0) {
        p.unitPrice = Math.round((p.totalPrice / p.baseQty) * 100) / 100;
      }
    });
    return out;
  }

  var state = null;

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (raw) {
      try { state = normalize(JSON.parse(raw)); }
      catch (e2) { state = defaults(); }
    } else {
      state = defaults();
    }
    return state;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
    catch (e) { return false; }
  }

  function get() { if (!state) load(); return state; }

  // 打卡状态读取/写入。值为打卡时间戳（老数据为 true）。
  function isChecked(dateISO, taskId) {
    var d = state.checkins[dateISO];
    return !!(d && d[taskId]);
  }

  function checkedAt(dateISO, taskId) {
    var d = state.checkins[dateISO];
    var v = d && d[taskId];
    return typeof v === 'number' ? v : 0;
  }

  function setChecked(dateISO, taskId, val) {
    if (!state.checkins[dateISO]) state.checkins[dateISO] = {};
    if (val) state.checkins[dateISO][taskId] = Date.now();
    else delete state.checkins[dateISO][taskId];
    // 顺带清理空对象，保持整洁
    if (Object.keys(state.checkins[dateISO]).length === 0) delete state.checkins[dateISO];
    save();
  }

  // 清空某天的全部打卡（饮食/补剂/训练）与餐单快照；体重、总结、碳日设置、账本不动。
  function clearDayCheckins(dateISO) {
    delete state.checkins[dateISO];
    delete state.checkinPlan[dateISO];
    save();
  }

  function exportJSON() {
    return JSON.stringify(state, null, 2);
  }

  function importJSON(text) {
    var obj;
    try { obj = JSON.parse(text); }
    catch (e) { return { ok: false, error: '文件不是有效的 JSON。' }; }
    if (!obj || typeof obj !== 'object' || (!('checkins' in obj) && !('purchases' in obj) && !('initialStock' in obj))) {
      return { ok: false, error: '这不是本 App 导出的备份文件。' };
    }
    state = normalize(obj);
    save();
    return { ok: true };
  }

  function resetAll() {
    state = defaults();
    save();
    return state;
  }

  function uid() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  App.store = {
    defaults: defaults, normalize: normalize, load: load, save: save, get: get,
    isChecked: isChecked, checkedAt: checkedAt, setChecked: setChecked,
    clearDayCheckins: clearDayCheckins,
    exportJSON: exportJSON, importJSON: importJSON, resetAll: resetAll, uid: uid
  };
})();
