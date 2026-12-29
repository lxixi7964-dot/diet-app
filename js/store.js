/* 同一 localStorage 主键。校验、迁移与导入先在内存完成，确认后才原子替换主键。 */
(function (A, localStorage) {
  'use strict';
  if (!localStorage) throw Error('未加载试用存储，已停止读取。请重新打开完整的预览文件。');
  const { config: C, utils: U, templates: T } = A;
  const KEY = C.STORAGE_KEY;
  const SCHEMA = 3;
  const BACKUP = { upgrade: KEY + '.beforeGrowth', import: KEY + '.beforeImport' };
  const items = fn => Object.fromEntries(C.itemsOrder.map(id => [id, fn(C.items[id])]));
  const owns = (o, key) => Object.prototype.hasOwnProperty.call(o, key);
  const map = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const numeric = n => typeof n === 'number' && Number.isFinite(n);
  const nonnegative = n => numeric(n) && n >= 0;
  const optionalText = v => v == null || str(v);
  const validMode = mode => str(mode) && owns(T.modes, mode);
  const str = s => typeof s === 'string';
  const idOK = id => str(id) && id.length > 0 && !['__proto__', 'constructor', 'prototype'].includes(id);
  const clock = s => s === '' || (str(s) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s));
  const duration = n => n == null || (nonnegative(n) && n <= 1440);
  const trackOK = v => str(v) && (v === '' || owns(T.tracks, v));
  const copy = obj => JSON.parse(JSON.stringify(obj));
  const uid = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const check = (ok, field) => { if (!ok) throw Error('备份中的「' + field + '」格式有误，原数据未改动。'); };
  const dateMaps = ['checkins', 'checkinPlan', 'dayOverrides', 'weights', 'riceChoices', 'journals',
    'modeOverrides', 'days', 'health', 'trainingPlan', 'trainingActual', 'mealActual', 'portionIndex', 'reflections', 'budgets'];

  function defaults() {
    return {
      version: 1, schemaVersion: SCHEMA, stockModel: 3, onboarded: false,
      startDate: C.START_DATE, totalDays: C.TOTAL_DAYS, trainingStart: C.START_DATE,
      weightUnit: 'jin', targetWeight: '', thresholds: items(item => item.threshold ?? 0),
      initialStock: items(() => 0), manualDelta: items(() => 0),
      stockAnchor: {}, stockEpoch: '1000-01-01',
      checkins: {}, checkinPlan: {}, dayOverrides: {}, weights: {}, riceChoices: {},
      purchases: [], shoppingNotes: {}, journals: {},
      ...T.defaults(),
      health: {}, trainingPlan: {}, trainingActual: {}, mealActual: {}, portionIndex: {}, portions: [], reflections: {},
      money: [], budgets: {}, weeklyBudget: null,
      categories: ['餐饮', '日用', '交通', '其他'].map((name, i) => ({ id: 'cat' + i, name })),
      theme: 'auto', supplementReminders: true
    };
  }

  function validateList(list, key, validate) {
    check(Array.isArray(list), key);
    const ids = new Set();
    for (const row of list) {
      check(map(row) && idOK(row.id) && !ids.has(row.id) && validate(row), key);
      ids.add(row.id);
    }
    return ids;
  }

  function validTask(e) {
    return str(e.title) && clock(e.time) && duration(e.minutes) && trackOK(e.track) &&
      ['lab', 'topic'].includes(e.kind);
  }

  function validateGrowth(s) {
    if (s.focusSession != null) {
      const r = s.focusSession;
      check(map(r) && idOK(r.id) && U.validDate(r.date) && str(r.track) && owns(T.tracks, r.track) &&
        (r.eventId === '' || idOK(r.eventId)) && str(r.title) && !!r.title.trim() &&
        [0,25,45,60].includes(r.goal) && Number.isSafeInteger(r.elapsed) && r.elapsed >= 0 &&
        r.elapsed <= 8640000000000000 &&
        (r.since === null || (Number.isSafeInteger(r.since) && r.since >= 0 && r.since <= 8640000000000000)), '专注计时');
    }
    check(validMode(s.baseMode) && map(s.templates), '日程');
    check(['auto', 'light', 'dark'].includes(s.theme) && typeof s.supplementReminders === 'boolean', '偏好');
    validateList(s.ranges, '日期范围', r =>
      validMode(r.mode) && U.validDate(r.from) && U.validDate(r.to) && r.from <= r.to);
    for (const mode of Object.keys(T.modes)) {
      validateList(s.templates[mode], '日程模板', e =>
        validTask(e) && (!e.slot || (str(e.slot) && owns(T.slots, e.slot))) &&
        (!e.days || (Array.isArray(e.days) && e.days.every(n => Number.isInteger(n) && n >= 0 && n <= 6))));
    }
    check(Array.isArray(s.syllabus) && s.syllabus.length === 35 && s.syllabus.every(row =>
      map(row) && Object.keys(T.slots).every(k => str(row[k]))), '35 天学习模板');
    validateList(s.goals, '学习目标', g => str(g.track) && owns(T.tracks, g.track) && str(g.name) && optionalText(g.note) &&
      typeof g.done === 'boolean' && (!g.date || U.validDate(g.date)));
    for (const mode of Object.values(s.modeOverrides)) check(validMode(mode), '单日模式');
    for (const day of Object.values(s.days)) {
      check(map(day) && validMode(day.mode) && Number.isInteger(day.index), '单日安排');
      const ids = validateList(day.events, '单日任务', e =>
        validTask(e) && duration(e.spent) && str(e.note) && optionalText(e.goalId) &&
        (!e.from || U.validDate(e.from)) &&
        ['pending', 'done', 'skipped', 'deferred'].includes(e.status) &&
        (e.status !== 'deferred' || U.validDate(e.movedTo)));
      check(Array.isArray(day.focus) && day.focus.length === 3 &&
        day.focus.every(id => id === null || ids.has(id)) &&
        new Set(day.focus.filter(Boolean)).size === day.focus.filter(Boolean).length, '三项重点');
    }
    for (const record of Object.values(s.health)) {
      check(map(record) && (record.sleep == null || (nonnegative(record.sleep) && record.sleep <= 24)) &&
        duration(record.trainingMinutes) && ['food', 'training', 'mood', 'hunger'].every(k => optionalText(record[k])), '健康');
    }
    for (const record of Object.values(s.reflections)) {
      check(map(record) && duration(record.phone) && optionalText(record.next), '复盘');
    }
    for (const day of Object.values(s.trainingPlan)) check(Number.isInteger(day) && owns(C.schedule, day), '训练安排');
    for (const tr of Object.values(s.trainingActual)) check(map(tr) && str(tr.title), '实际训练');
    check(Array.isArray(s.portions), '餐单快照');
    for (const t of s.portions) {
      check(map(t) && str(t.id) && /^(meal|sup)_[a-z0-9_]+$/.test(t.id) &&
        str(t.time) && str(t.title) && optionalText(t.amount) && (t.kcal == null || nonnegative(t.kcal)) &&
        map(t.deduct) && Object.entries(t.deduct).every(([k, n]) => owns(C.items, k) && nonnegative(n)),
        '餐单快照');
    }
    for (const day of Object.values(s.portionIndex)) {
      check(map(day) && Object.entries(day).every(([key, n]) =>
        Number.isInteger(n) && s.portions[n]?.id === key), '餐单索引');
    }
    for (const meals of Object.values(s.mealActual)) {
      check(map(meals), '实际饮食');
      for (const x of Object.values(meals)) check(map(x) && map(x.qty) && str(x.note) &&
        Object.entries(x.qty).every(([k, n]) => owns(C.items, k) && nonnegative(n)), '用量');
    }
    validateList(s.categories, '分类', c => str(c.name) && c.name.trim());
    check(s.categories.some(c => c.id === 'cat0'), '餐饮分类');
    validateList(s.money, '收支', m => U.validDate(m.date) && ['income', 'expense'].includes(m.kind) &&
      nonnegative(m.amount) && str(m.category) && str(m.note));
    check((s.weeklyBudget == null || nonnegative(s.weeklyBudget)) &&
      Object.values(s.budgets).every(nonnegative), '预算');
  }

  function normalize(obj) {
    check(map(obj) && ['checkins', 'purchases', 'initialStock'].some(k => owns(obj, k)), '文件类型');
    if (obj.schemaVersion != null && ![1, 2, SCHEMA].includes(obj.schemaVersion)) {
      throw Error('暂不支持此数据版本，请使用对应版本的应用打开。');
    }
    const s = { ...defaults(), ...copy(obj), schemaVersion: SCHEMA };
    check(U.validDate(s.startDate) && Number.isInteger(s.totalDays) && s.totalDays > 0 && s.totalDays <= 366, '饮食周期');
    s.trainingStart = obj.trainingStart ?? s.startDate;
    check(U.validDate(s.trainingStart), '训练起点');
    check(['jin', 'kg'].includes(s.weightUnit) && (s.targetWeight === '' || s.targetWeight == null ||
      (numeric(s.targetWeight) || (str(s.targetWeight) && Number.isFinite(Number(s.targetWeight))))), '体重设置');
    s.stockModel = obj.stockModel ?? (obj.stockAnchor && Object.keys(obj.stockAnchor).length ? 3 : 1);
    check([1, 2, 3].includes(s.stockModel), '库存模型');
    if (!obj.stockEpoch) s.stockEpoch = U.addDays(s.startDate, -1);
    check(U.validDate(s.stockEpoch), '库存起点');
    for (const k of dateMaps) check(map(s[k]) && Object.keys(s[k]).every(U.validDate), k);
    for (const key of ['checkins', 'checkinPlan']) {
      check(Object.values(s[key]).every(map), key);
    }
    for (const rec of Object.values(s.weights)) {
      check(map(rec) && (rec.jin == null || nonnegative(rec.jin)) &&
        (rec.waist == null || numeric(rec.waist)), '身体记录');
    }
    check(Object.values(s.journals).every(str) && map(s.shoppingNotes) && Object.values(s.shoppingNotes).every(optionalText), '日记与购物备注');
    check(map(s.stockAnchor) && Object.values(s.stockAnchor).every(a =>
      map(a) && U.validDate(a.date) && numeric(a.qty)), '库存盘点');
    for (const k of ['thresholds', 'initialStock', 'manualDelta']) {
      check(map(s[k]), k);
      for (const id of C.itemsOrder) {
        s[k][id] ??= k === 'thresholds' ? C.items[id].threshold ?? 0 : 0;
        check(numeric(s[k][id]), k);
      }
    }
    check(Array.isArray(s.purchases), '采购');
    s.purchases.forEach((p, i) => {
      check(map(p) && U.validDate(p.date) && idOK(p.itemId), '采购日期或物品');
      const item = owns(C.items, p.itemId) && C.items[p.itemId];
      const factor = p.factor || item?.factor || 1;
      check(numeric(factor) && factor > 0 && (p.totalQty == null || nonnegative(p.totalQty)), '采购数量');
      p.baseQty ??= (p.totalQty || 0) * factor;
      p.createdAt ??= 0;
      check(numeric(p.createdAt) && optionalText(p.note) && optionalText(p.place), '采购备注');
      p.id ??= 'legacy-' + i;
      check(nonnegative(p.baseQty) && (p.totalPrice == null || nonnegative(p.totalPrice)) &&
        (p.unitPrice == null || nonnegative(p.unitPrice)), '采购金额');
      if (p.unitPrice == null && p.totalPrice > 0 && p.baseQty > 0) p.unitPrice = p.totalPrice / p.baseQty;
    });
    validateGrowth(s);
    return s;
  }

  let state, original, pending, error, revision = 0;
  function get() { return state; }
  function parse(raw) {
    let data;
    try {
      data = JSON.parse(raw, (key, value) => {
        if (['__proto__', 'prototype', 'constructor'].includes(key)) throw Error();
        if (typeof value === 'number' && !Number.isFinite(value)) throw Error();
        return value;
      });
    } catch { throw Error('文件不是有效且安全的 JSON。请检查文件是否完整。'); }
    const oldState = state;
    try {
      state = normalize(data);
      // 在旧日期与原来单日覆盖仍可用时补快照，随后再折算锚点。
      A.domain.freezeHistory();
      A.domain.ensureStockMigration();
      return { state, upgrade: data.schemaVersion !== SCHEMA || data.stockModel !== 3 };
    } finally {
      state = oldState;
    }
  }

  function load() {
    pending = false;
    error = '';
    original = null;
    state = defaults();
    try {
      original = localStorage.getItem(KEY);
      if (original !== null) {
        const result = parse(original);
        state = result.state;
        pending = result.upgrade;
      }
    } catch (err) {
      error = err.name === 'SecurityError' ? '浏览器禁止本地存储，请允许存储后重试。' : err.message;
    }
    return state;
  }

  function persist(next, backup) {
    const raw = JSON.stringify(next);
    try {
      if (localStorage.getItem(KEY) !== original) {
        throw Error('记录已在另一个页面更新。请刷新后重试，避免覆盖新记录。');
      }
      if (backup && original !== null) localStorage.setItem(BACKUP[backup], original);
      // setItem 失败时原键不变，保留导入/升级前副本。
      localStorage.setItem(KEY, raw);
    } catch (err) {
      if (err.name === 'Error') throw err;
      throw Error('保存失败，原记录未被替换。请检查浏览器存储权限与剩余空间，先导出备份。');
    }
    revision++;
    original = raw;
    state = next;
    pending = false;
    error = '';
  }

  function change(fn) {
    if (pending || error) throw Error('请先完成备份与恢复。');
    // 磁盘原件已保留。只在失败时重新解析，正常打卡无需先深拷贝多年历史。
    try {
      fn(state);
      persist(state);
    } catch (err) {
      state = original === null ? defaults() : parse(original).state;
      throw err;
    }
  }

  function upgrade() { if (pending && !error) persist(state, 'upgrade'); }
  function importJSON(text) { persist(parse(text).state, 'import'); }
  function exportJSON() { return JSON.stringify(state, null, 2); }
  function backup(key) { return localStorage.getItem(BACKUP[key]); }
  function reset() { persist(defaults(), 'import'); }

  function isChecked(d, id) { return !!state.checkins[d]?.[id]; }
  function checkedAt(d, id) {
    const t = state.checkins[d]?.[id];
    return typeof t === 'number' ? t : 0;
  }

  A.store = { revision: () => revision, defaults, normalize, load, get, parse, change, upgrade, backup, importJSON, exportJSON,
    reset, uid, isChecked, checkedAt, status: () => ({ pending, error, original }), SCHEMA };
})(window.App, window.App.preview?.storage);
