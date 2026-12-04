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
      onboarded: false,
      weightUnit: 'jin',
      targetWeight: '',
      thresholds: defaultThresholds(),
      initialStock: defaultStock(),
      manualDelta: defaultStock(),
      checkins: {},
      weights: {},
      riceChoices: {},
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
    if (typeof out.checkins !== 'object' || !out.checkins) out.checkins = {};
    if (typeof out.weights !== 'object' || !out.weights) out.weights = {};
    if (typeof out.riceChoices !== 'object' || !out.riceChoices) out.riceChoices = {};
    if (typeof out.shoppingNotes !== 'object' || !out.shoppingNotes) out.shoppingNotes = {};
    if (typeof out.journals !== 'object' || !out.journals) out.journals = {};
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

  // 打卡状态读取/写入
  function isChecked(dateISO, taskId) {
    var d = state.checkins[dateISO];
    return !!(d && d[taskId]);
  }

  function setChecked(dateISO, taskId, val) {
    if (!state.checkins[dateISO]) state.checkins[dateISO] = {};
    if (val) state.checkins[dateISO][taskId] = true;
    else delete state.checkins[dateISO][taskId];
    // 顺带清理空对象，保持整洁
    if (Object.keys(state.checkins[dateISO]).length === 0) delete state.checkins[dateISO];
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
    isChecked: isChecked, setChecked: setChecked,
    exportJSON: exportJSON, importJSON: importJSON, resetAll: resetAll, uid: uid
  };
})();
