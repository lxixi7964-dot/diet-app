const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { legacy, date, key } = require('./fixture.cjs');
const fs = require('node:fs');
const path = require('node:path');

const disk = new Map();
let failKey;
global.localStorage = {
  getItem: name => disk.get(name) ?? null,
  setItem(name, raw) {
    if (failKey === name) throw new DOMException('quota', 'QuotaExceededError');
    disk.set(name, raw);
  }
};
global.window = global;
// 在独立进程使用合成数据，避免接触真实浏览器存储。
global.App = {};
for (const file of ['config', 'utils', 'templates', 'store', 'domain', 'plans', 'insights', 'agenda', 'clock', 'cash']) {
  require('../js/' + file + '.js');
}
const { config: C, store: S, utils: U, domain: D, plans: P, insights: I } = App;
U.todayISO = () => date;
beforeEach(() => {
  failKey = '';
  disk.clear();
  S.load();
});

test('production keeps the original storage key and install identity', () => {
  const get = f => fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
  assert.equal(C.STORAGE_KEY,key);
  assert.equal(JSON.parse(get('manifest.json')).id,'./');
  assert.doesNotMatch(get('index.html'),/js\/preview|data-standalone-preview|preview\./);
  assert.ok(get('js/app.js').includes("navigator.serviceWorker.register('./sw.js'"));
  assert.match(get('js/appearance.js'),/A\.config\.STORAGE_KEY/);
});

test('fresh install never writes or manufactures activity during navigation', () => {
  assert.equal(S.status().pending, false);
  assert.equal(S.get().stockModel, 3);
  assert.equal(P.view('2027-01-12').events.length, 4);
  assert.equal(I.report(date, 'week').recorded, 0);
  assert.equal(I.report(date, 'month').minutes, null);
  assert.deepEqual(S.get().days, {});
  assert.equal(disk.size, 0);
});

test('legacy v2 key preserves original bytes, unknown fields, snapshots and all supported historical collections', () => {
  const data = legacy(), raw = JSON.stringify(data, null, 2);
  disk.set(key, raw);
  S.load();
  assert.equal(S.status().pending, true);
  assert.equal(disk.get(key), raw);
  assert.throws(() => S.change(s => s.journals = {}), /备份/);
  S.upgrade();
  assert.equal(S.backup('upgrade'), raw);
  assert.equal(S.status().pending, false);
  const next = S.get();
  for (const [field, old] of Object.entries(data)) {
    if (['manualDelta', 'initialStock', 'thresholds', 'checkinPlan'].includes(field)) {
      for (const name of Object.keys(old)) assert.deepEqual(next[field][name], old[name]);
    } else assert.deepEqual(next[field], old, field);
  }
  assert.equal(next.checkinPlan['2026-12-27'].meal_lunch, 'high');
  assert.equal(next.trainingActual[date].title, '上肢 A');
  assert.equal(D.stockOf('egg'), 18);
  assert.equal(D.stockOf('milk'), 3);
  assert.equal(D.stockOf('bread'), 6);
  const output = S.exportJSON();
  for (let i = 0; i < 3; i++) {
    S.load();
    assert.equal(S.status().pending, false);
    assert.equal(S.exportJSON(), output);
    S.importJSON(output);
    assert.equal(S.exportJSON(), output);
    assert.equal(D.stockOf('egg'), 18);
    assert.equal(I.totals(I.entries()).expense, 8.2);
  }
});

test('normalization does not mutate input and is idempotent with partial historical fields', () => {
  const original = { initialStock: { egg: 9 }, purchases: [{ date, itemId: 'protein', totalQty: 2, totalPrice: 100 }] };
  const saved = structuredClone(original);
  const normalized = S.normalize(original);
  assert.deepEqual(original, saved);
  assert.deepEqual(S.normalize(normalized), normalized);
  assert.equal(normalized.purchases[0].baseQty, 120);
  assert.equal(normalized.purchases[0].createdAt, 0);
});

test('stock models 1 and 2 are converted once, without extra consumption', () => {
  for (const model of [1, 2]) {
    const data = legacy();
    data.stockModel = model;
    data.checkins[date].meal_breakfast = 11;
    data.initialStock.egg = 8;
    data.manualDelta.egg = 2;
    data.stockAnchor.egg = { date, at: 9, qty: 20 };
    S.importJSON(JSON.stringify(data));
    // v1 = 8 + 2 + 10 - 4. v2 = anchor 20 - breakfast after at. Earlier purchase already included.
    assert.equal(S.get().stockModel, 3);
    assert.equal(D.stockOf('egg'), 16);
    S.load();
    assert.equal(D.stockOf('egg'), 16);
    S.change(() => D.setChecked(date, 'meal_breakfast', false));
    assert.equal(D.stockOf('egg'), 20);
  }
});

test('corrupt source, incompatible future version and invalid import never overwrite the existing key', () => {
  const raw = '{broken';
  disk.set(key, raw);
  S.load();
  assert.ok(S.status().error);
  assert.equal(S.status().original, raw);
  assert.throws(() => S.change(() => {}));
  assert.equal(disk.get(key), raw);
  S.importJSON(JSON.stringify(legacy()));
  assert.equal(S.backup('import'), raw);
  const before = S.exportJSON();
  for (const bad of ['{', 'null', '{}', '[]', '{"checkins":{},"__proto__":{"polluted":true}}',
    '{"initialStock":[]}', '{"purchases":[{}]}', '{"checkins":{"2026-02-30":{}}}',
    '{"checkins":{},"schemaVersion":99}', '{"purchases":[],"stockModel":4}',
    '{"checkins":{},"syllabus":[]}', '{"checkins":{},"money":[{"amount":-1}]}']) {
    assert.throws(() => S.importJSON(bad), undefined, bad);
    assert.equal(S.exportJSON(), before);
    assert.deepEqual(JSON.parse(disk.get(key)), JSON.parse(before));
  }
  assert.equal({}.polluted, undefined);
});

test('quota failure at either write and concurrent tabs cannot silently lose original records', () => {
  const raw = JSON.stringify(legacy());
  disk.set(key, raw);
  S.load();
  for (const name of [key + '.beforeGrowth', key]) {
    failKey = name;
    assert.throws(S.upgrade, /保存失败/);
    assert.equal(S.status().pending, true);
    assert.equal(disk.get(key), raw);
  }
  failKey = '';
  S.upgrade();
  const before = S.exportJSON();
  failKey = key;
  assert.throws(() => S.change(s => { s.purchases = []; }), /保存失败/);
  assert.equal(S.exportJSON(), before);
  assert.throws(() => S.importJSON(JSON.stringify({ checkins: {} })), /保存失败/);
  assert.equal(S.exportJSON(), before);
  failKey = '';
  disk.set(key, 'another tab');
  assert.throws(() => S.change(s => { s.purchases = []; }), /另一个页面/);
  assert.equal(disk.get(key), 'another tab');
  assert.equal(S.exportJSON(), before);
});

test('original meal constants, independent 3+1 cycle and weekly training work across a year', () => {
  assert.deepEqual(C.meals.low.map(t => t.kcal), [615, 415, 0, 316, 112]);
  assert.deepEqual(C.meals.high.map(t => t.kcal), [400, 580, 320, 500, 112]);
  assert.deepEqual(C.meals.high.map(t => t.deduct?.kaomo), [undefined, 100, undefined, 80, undefined]);
  assert.deepEqual(U.dates(date, 8).map(D.dayType), ['low','low','low','high','low','low','low','high']);
  assert.equal(D.trainingForDate('2026-12-31').title, '上肢 B');
  assert.equal(D.trainingForDate('2027-01-01').rest, true);
  assert.equal(D.trainingForDate('2026-12-29').exercises.find(e => e.id === 'chair_squat').gated, true);
  assert.equal(D.trainingForDate('2027-01-05').exercises.find(e => e.id === 'chair_squat').gated, false);
  for (const id of ['meal_snack', 'meal_protein', 'sup_morning', 'weigh']) assert.ok(!D.dayChecklist(date).includes(id));
});

test('same-day recount, undo, actual quantities, plan switch and training change never alter past check-ins', () => {
  S.change(() => D.setAnchor('egg', 20));
  S.change(() => { D.setChecked(date, 'meal_breakfast', true); D.setChecked(date, 'train', true); });
  assert.equal(D.stockOf('egg'), 16);
  S.change(s => { s.dayOverrides[date] = 'high'; s.trainingPlan[date] = 5; s.startDate = '2027-02-01'; });
  assert.equal(D.trainingForDate(date).rest, true);
  assert.equal(S.get().trainingActual[date].title, '上肢 A');
  assert.equal(D.mealTaskPlan(date, 'meal_breakfast'), 'low');
  assert.equal(D.stockOf('egg'), 16);
  S.change(s => {
    s.mealActual[date] = { meal_breakfast: { qty: { egg: 2, milk: 0 }, note: 'TEST' } };
    D.setChecked(date, 'meal_breakfast', true);
  });
  assert.equal(D.stockOf('egg'), 18);
  assert.equal(D.stockOf('milk'), 0);
  S.change(() => D.setAnchor('egg', 15));
  assert.equal(D.stockOf('egg'), 15);
  S.change(() => D.setChecked(date, 'meal_breakfast', false));
  assert.equal(D.stockOf('egg'), 17);
  assert.equal(S.get().mealActual[date], undefined);
  S.change(() => D.setChecked(date, 'meal_breakfast', true));
  assert.equal(D.mealTaskPlan(date, 'meal_breakfast'), 'high');
  assert.equal(D.stockOf('egg'), 15);
  S.change(() => D.clearDay(date));
  assert.equal(D.stockOf('egg'), 17);
  assert.equal(S.get().dayOverrides[date], 'high');
  assert.equal(S.get().trainingPlan[date], 5);
});

test('date anchor includes only events between the anchor day and today', () => {
  S.change(s => {
    D.setAnchor('egg', 15);
    for (const day of ['2026-12-27', date, '2026-12-29']) {
      s.purchases.push({ id: day, itemId: 'egg', date: day, baseQty: 6 });
      D.setChecked(day, 'meal_breakfast', true);
    }
  });
  assert.equal(D.stockOf('egg'), 17);
  S.change(s => { s.purchases[1].baseQty = 9; });
  assert.equal(D.stockOf('egg'), 20);
  S.change(s => { s.purchases.splice(1, 1); });
  assert.equal(D.stockOf('egg'), 11);
});

test('supplement reminders never remove historical deductions and protein is counted once', () => {
  S.change(s => {
    s.supplementReminders = false;
    D.setChecked(date, 'meal_protein', true);
    D.setChecked(date, 'sup_morning', true);
  });
  assert.equal(D.stockOf('protein'), -1);
  assert.equal(D.stockOf('creatine'), -1);
  assert.equal(D.stockOf('fishoil'), -1);
  assert.ok(!D.lowStockItems().some(x => D.supplementItem(x.id)));
  S.load();
  assert.equal(D.stockOf('protein'), -1);
});

test('local dates, Monday boundary, leap day, DST shifts, month and year rollovers', () => {
  assert.equal(U.validDate('2027-02-29'), false);
  assert.equal(U.validDate('2028-02-29'), true);
  assert.equal(U.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(U.addDays('2028-02-29', 1), '2028-03-01');
  assert.equal(U.monthStart('2026-12-31', 1), '2027-01-01');
  assert.deepEqual(U.period('2027-01-03', 'week'), U.dates(date, 7));
  assert.equal(U.weekStart('2027-01-04'), '2027-01-04');
  assert.equal(U.period('2028-02-02', 'month').length, 29);
  for (const tz of ['Asia/Shanghai', 'America/New_York', 'Europe/London']) {
    const old = process.env.TZ;
    try {
      process.env.TZ = tz;
      for (const d of ['2027-03-14', '2027-11-07', '2027-03-28', '2027-10-31']) {
        assert.equal(U.toISO(U.parseISO(d)), d);
        assert.equal(U.diffDays(d, U.addDays(d, 1)), 1);
      }
    } finally {
      if (old) process.env.TZ = old;
      else delete process.env.TZ;
    }
  }
});

test('35 holiday days include both endpoints, 2 PTE sessions a week, lighter week 4, and nothing fabricated', () => {
  const dates = U.dates('2027-01-10', 35);
  assert.equal(dates.at(-1), '2027-02-13');
  assert.equal(P.view('2027-01-09').mode, 'school');
  assert.equal(P.view('2027-02-14').mode, 'school');
  const days = dates.map(d => P.view(d));
  for (const [index, day] of days.entries()) {
    assert.equal(day.index, index);
    assert.equal(day.mode, 'winter');
    assert.deepEqual(day.events.slice(0, 3).map(e => e.time), ['09:00','14:00','19:00']);
    assert.deepEqual(day.events.slice(0, 3).map(e => e.minutes),
      index >= 21 && index < 28 ? [30,30,20] : [60,60,40]);
    assert.ok(day.events.every(e => e.spent == null && e.status === 'pending'));
  }
  for (let i = 0; i < days.length; i += 7) {
    const pte = days.slice(i, i + 7).flatMap(day => day.events).filter(e => e.track === 'pte');
    assert.deepEqual(pte.map(e => e.minutes), [30,30]);
  }
  assert.equal(I.report('2027-02-10', 'month').recorded, 0);
});

test('daily mode wins over a range. Template changes are isolated from edited days and completed items survive mode switches', () => {
  const d = '2027-01-12';
  S.change(s => s.ranges.push({ id: 'sample', mode: 'free', from: d, to: '2027-01-13' }));
  assert.equal(P.view(d).mode, 'free');
  S.change(() => P.switchMode(d, 'winter'));
  const task = P.view(d).events[0];
  S.change(() => P.toggle(d, task.id));
  S.change(s => { s.templates.winter[0].time = '10:00'; s.syllabus[2].theory = 'changed'; });
  assert.equal(P.event(d, task.id).time, '09:00');
  assert.equal(P.event(d, task.id).title, task.title);
  assert.equal(P.view('2027-01-14').events[0].time, '10:00');
  assert.equal(I.facts(d).study.minutes, null);
  assert.equal(I.facts(d).study.done, 1);
  S.change(() => P.switchMode(d, ''));
  assert.equal(P.view(d).mode, 'free');
  assert.equal(P.event(d, task.id).status, 'done');
  S.change(() => P.switchMode(d, 'winter'));
  assert.equal(P.view(d).events.filter(e => e.id === task.id).length, 1);
  S.load();
  assert.equal(P.event(d, task.id).time, '09:00');
});

test('postponement preserves source notes/minutes, never clones actual work, and a moved item only exists once', () => {
  const next = U.addDays(date, 1);
  const item = { title: 'TEST', time: '', track: 'hcip', kind: 'lab', status: 'pending',
    minutes: 45, spent: 10, note: 'SOURCE', goalId: '' };
  let id;
  S.change(() => { id = P.saveEvent(date, date, item, 0).id; });
  assert.equal(P.view(date).focus[0], id);
  S.change(() => P.defer(date, id, next));
  assert.equal(P.event(date, id).status, 'deferred');
  assert.equal(I.facts(date).study.minutes, 10);
  const moved = P.event(next, P.event(date, id).movedId);
  assert.equal(moved.spent, null);
  assert.equal(moved.note, '');
  assert.throws(() => S.change(() => P.defer(date, id, next)));
  S.change(() => P.saveEvent(next, '2027-04-25', { ...moved, status: 'skipped' }, -1));
  assert.equal(P.view(next).events.find(e => e.title === 'TEST'), undefined);
  assert.equal(P.view('2027-04-25').events.filter(e => e.title === 'TEST').length, 1);
  assert.equal(I.facts('2027-04-25').study.minutes, null);
  S.load();
  assert.equal(P.event(date, id).note, 'SOURCE');
});

test('single cash projection, integer cents, category rename, unpriced purchase, and week-specific balance', () => {
  S.importJSON(JSON.stringify(legacy()));
  S.change(s => {
    s.money.push(...[0.1, 0.2].map((amount, i) =>
      ({ date, amount, id: 'e' + i, kind: 'expense', category: 'cat1', note: '' })));
    s.money.push({ id: 'i', date, amount: 60, kind: 'income', category: 'cat2', note: '' });
    s.money.push({ id: 'link', date, amount: 8.2, purchaseId: 'sample-eggs', kind: 'expense', category: 'cat0', note: '' });
    s.weeklyBudget = 80;
    s.budgets[date] = 12;
    s.categories[0].name = 'TEST FOOD';
  });
  assert.equal(I.entries().length, 5);
  const summary = I.report(date, 'week');
  assert.equal(summary.totals.expense, 8.5);
  assert.equal(summary.totals.income, 60);
  assert.equal(summary.totals.shopping, 8.2);
  assert.equal(summary.totals.missing, 1);
  assert.equal(I.categoryName(summary.totals.categories[0].category), 'TEST FOOD');
  assert.equal(summary.totals.categories[1].amount, 0.3);
  assert.equal(I.budget(date, summary.totals).balance, 3.5);
  assert.equal(I.budget('2027-01-04', I.totals([])).balance, 80);
  assert.equal(D.priceOf('veg'), null);
  assert.equal(I.expenseText(I.totals([{ category: 'cat1', amount: null }])), '金额未填写');
  assert.equal(I.totals([]).expense, null);
  S.load();
  assert.equal(I.facts(date).totals.expense, 8.5);
});

test('reports count actual calendar dates, distinguish 0 from absent, and default to excluding private fields', () => {
  S.change(s => {
    s.journals[date] = 'SYNTHETIC_PRIVATE_TEXT ![a](https://invalid.test) <img>';
    s.reflections[date] = { phone: 0, next: 'SYNTHETIC_NEXT' };
    s.health[date] = { sleep: 8, mood: 'SYNTHETIC_MOOD' };
    s.health['2027-01-02'] = { sleep: 6 };
    s.health['2027-01-04'] = { sleep: 2 };
  });
  const r = I.report('2027-01-03', 'week');
  assert.equal(r.sleep, 7);
  assert.equal(r.phone, 0);
  assert.equal(r.recorded, 2);
  assert.equal(r.minutes, null);
  assert.equal(I.report(date, 'month').sleep, 8);
  for (const unit of ['day', 'week', 'month']) {
    const text = I.reviewText(date, unit);
    assert.match(text, /未记录/);
    assert.doesNotMatch(text, /SYNTHETIC/);
    const mood = I.reviewText(date, unit, { mood: true });
    assert.match(mood, /SYNTHETIC_MOOD/);
    assert.doesNotMatch(mood, /PRIVATE|NEXT/);
    const journal = I.reviewText(date, unit, { diary: true }, true);
    assert.match(journal, /PRIVATE/);
    assert.doesNotMatch(journal, /MOOD|<img>|!\[a\]/);
  }
});

test('all application entry scripts are in the service worker release and use relative URLs', () => {
  const read = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');
  const html = read('index.html');
  const sw = read('sw.js');
  const version = /const VERSION = '([^']+)'/.exec(sw)[1];
  const sources = [...html.matchAll(/<script src="js\/([^"]+)\.js\?v=([^"]+)"/g)];
  assert.ok(sources.length >= 15);
  for (const [, name, v] of sources) {
    assert.equal(v, version);
    assert.ok(sw.includes("'" + name + "'"));
    assert.ok(read('js/' + name + '.js'));
  }
  assert.ok(html.includes('css/app.css?v=' + version));
  assert.doesNotMatch(html, /(?:src|href)="(?:https?:|\/)/);
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.scope, './');
  assert.equal(manifest.start_url, './');
  for (const icon of manifest.icons) assert.ok(sw.includes(icon.src));
});

test('training week and original exercise gate stay independent of subsequent food-cycle changes', () => {
  const d = '2027-01-05';
  const prior = D.trainingForDate(d);
  assert.equal(prior.week, 2);
  S.change(s => { s.startDate = '2027-01-04'; });
  assert.deepEqual(D.trainingForDate(d), prior);
  S.load();
  assert.deepEqual(D.trainingForDate(d), prior);
  S.change(s => { s.trainingStart = '2027-01-04'; });
  assert.equal(D.trainingForDate(d).week, 1);
  assert.equal(D.trainingForDate(d).exercises.find(e => e.id === 'chair_squat').gated, true);
});

test('old data with a custom start date seeds the independent training start just once', () => {
  const data = legacy();
  data.startDate = '2026-11-01';
  S.importJSON(JSON.stringify(data));
  assert.equal(S.get().trainingStart, data.startDate);
  S.change(s => { s.startDate = '2027-01-04'; });
  assert.equal(S.parse(S.exportJSON()).state.trainingStart, data.startDate);
});

test('bad nested values, invalid calendar dates and non-finite values are rejected before replacement', () => {
  const data = S.defaults();
  data.days[date] = P.generate(date, data);
  for (const breakData of [
    s => { s.health[date] = { mood: { toString: 1 } }; },
    s => { s.days[date].events[0].from = 123; },
    s => { s.days[date].focus[1] = s.days[date].focus[0]; },
    s => { s.ranges[0].to = '2027-02-29'; },
    s => { s.stockAnchor.egg = { date, qty: '12' }; },
    s => { s.stockEpoch = 'yesterday'; },
    s => { s.trainingPlan[date] = 9; }
  ]) {
    const bad = structuredClone(data);
    breakData(bad);
    assert.throws(() => S.importJSON(JSON.stringify(bad)));
    assert.equal(disk.size, 0);
  }
  assert.throws(() => S.importJSON('{"checkins":{},"weeklyBudget":1e999}'));
});

test('one synthetic year survives export/import with monthly and weekly coverage and stable stock', () => {
  S.change(s => {
    for (let i = 0; i < 365; i++) {
      const d = U.addDays(date, -i);
      const day = P.generate(d, s);
      for (const e of day.events) {
        e.status = 'done';
        e.spent = 15;
      }
      s.days[d] = day;
      s.journals[d] = 'TEST';
      s.health[d] = { sleep: 7 };
      s.purchases.push({ id: 'egg-' + i, itemId: 'egg', date: d, createdAt: i, totalQty: 4,
        totalPrice: 2, unitPrice: 0.5, baseQty: 4 });
      D.setChecked(d, 'meal_breakfast', true);
    }
  });
  const qty = D.stockOf('egg');
  const copy = S.exportJSON();
  S.importJSON(copy);
  assert.equal(S.exportJSON(), copy);
  assert.equal(D.stockOf('egg'), qty);
  const july = I.report('2026-07-05', 'month');
  assert.equal(july.recorded, 31);
  assert.equal(july.minutes, 31 * 30);
  assert.equal(july.totals.expense, 62);
  assert.equal(I.report('2026-07-05', 'week').sleep, 7);
  assert.ok(I.reviewText('2026-07-05', 'month').split('\n').length < 10);
});

test('frozen portions survive later recipe changes, are deduplicated and are cleared with the associated check-in', () => {
  const original = C.meals.low[0], supplement = C.supplements[0];
  const yesterday = U.addDays(date, -1);
  S.change(s => {
    for (const d of [yesterday, date]) {
      s.dayOverrides[d] = 'low';
      D.setChecked(d, 'meal_breakfast', true);
      D.setChecked(d, 'sup_morning', true);
    }
  });
  assert.equal(S.get().portions.length, 2);
  try {
    C.meals.low[0] = { ...original, title: 'TEST_ONLY', deduct: { egg: 1 } };
    C.supplements[0] = { ...supplement, title: 'CHANGED', deduct: { fishoil: 2 } };
    S.load();
    assert.equal(D.stockOf('egg'), -8);
    assert.equal(D.stockOf('fishoil'), -2);
    assert.equal(D.mealRowModel(date)[0].def.title, original.title);
    assert.equal(D.supplementRows(date)[0].title, supplement.title);
    S.change(() => D.setChecked(date, 'meal_breakfast', false));
    assert.equal(D.stockOf('egg'), -4);
    assert.equal(S.get().portionIndex[date].meal_breakfast, undefined);
    S.change(() => D.setChecked(date, 'meal_breakfast', true));
    assert.equal(D.stockOf('egg'), -5);
    S.change(() => D.clearDay(date));
    assert.equal(S.get().portionIndex[date], undefined);
  } finally {
    C.meals.low[0] = original;
    C.supplements[0] = supplement;
  }
});

const { agenda, cash, focusClock: F } = App;
const sessionDate = '2026-12-29';
const start = new Date(2026, 11, 29, 17, 0, 0).getTime();
const learningId = () => P.view(sessionDate).events.find(row => row.track === 'hcip').id;
const minute = 60 * 1000;

test('local agenda advances through open plans, never treats skipped or unscheduled tasks as active', () => {
  const rows = [
    { id:'untimed', status:'pending', time:'', minutes:50 },
    { id:'later', status:'pending', time:'12:00', minutes:null },
    { id:'before', status:'done', time:'09:00', minutes:90 },
    { id:'first', status:'pending', time:'10:00', minutes:40 },
    { id:'skip', status:'skipped', time:'10:15', minutes:60 },
    { id:'moved', status:'deferred', time:'11:20', minutes:60 }
  ];
  const original = structuredClone(rows);
  const after = agenda.moment(rows, 570);
  assert.equal(after.active, 'first');
  assert.equal(after.current, false);
  assert.equal(after.hint, '距下一项 30 分钟');
  assert.equal(after.before, 'before');
  assert.equal(after.fraction, 0.5);
  assert.equal(agenda.moment(rows, 600).hint, '计划时段还剩 40 分钟');
  assert.equal(agenda.moment(rows, 639).current, true);
  assert.equal(agenda.moment(rows, 640).hint, '下一项 · 12:00');
  assert.equal(agenda.moment(rows, 720).hint, '此刻的安排');
  assert.equal(agenda.moment(rows, 721).hint, '');
  assert.equal(agenda.moment([], 0).active, undefined);
  assert.deepEqual(rows, original);
  assert.equal(disk.size, 0);
});

test('agenda uses the most recent active slot, handles equal starts and a midnight boundary', () => {
  const rows = [
    { id:'one', status:'pending', time:'23:05', minutes:55 },
    { id:'two', status:'pending', time:'23:30', minutes:15 },
    { id:'three', status:'pending', time:'23:30', minutes:10 }
  ];
  assert.equal(agenda.moment(rows, 0).current,false);
  assert.equal(agenda.moment(rows, 1411).active,'three');
  assert.equal(agenda.moment(rows, 1420).active,'two');
  assert.equal(agenda.moment(rows, 1425).active,'one');
  assert.ok(Number.isFinite(agenda.moment(rows, 1410).fraction));
});

test('calculator uses integer fen from strictly parsed amounts and keeps the keypad editable', () => {
  for (const [source,value] of [
    ['0.1+0.2',30], [' 12.5+6 ',1850], ['80−0.99-1.01',7800], ['0.01',1],
    ['99999999.99',9999999999], ['100-8.15+18.05',10990], ['3-4+2',100]
  ]) assert.equal(cash.cents(source),value,source);
  for (const bad of ['0','0.00','4-4','1-2','1.888','1+','1++2','-2','1e3','1;alert(1)','002.','NaN',
    'Infinity','9'.repeat(9),'99999999.99+0.01','1+'.repeat(50)+'4']) {
    assert.throws(() => cash.cents(bad), /金额|小数/,bad);
  }
  const keys = sequence => sequence.reduce((text,key) => cash.key(text,key),'');
  assert.equal(keys(['.','2','+','.','1','=']),'0.30');
  assert.equal(keys(['0','0','3','.','.','-','+','2','back','7','=']),'10.00');
  assert.equal(keys(['1','+','2','C']),'');
  assert.throws(()=>cash.key('0.00','1'),/小数/);
  assert.throws(()=>cash.key('23456789','3'),/整数/);
  assert.equal(disk.size, 0);
});

test('timer rebuilds from saved state, pauses without charging time, and requires explicit confirmation', () => {
  const id = learningId();
  F.start('hcip',id,'',25,start);
  const timer = F.current().id;
  const raw = disk.get(key);
  assert.equal(F.display(F.elapsed(F.current(),start+61500)), '01:01');
  assert.equal(F.elapsed(F.current(),start-20),0);
  assert.equal(disk.get(key),raw);
  assert.equal(I.facts(sessionDate).study.minutes,null);
  assert.equal(S.get().days[sessionDate],undefined);
  assert.throws(() => F.start('cet','','test',0,start), /已有/);
  assert.throws(() => F.save(timer,sessionDate,1,'',false),/暂停/);
  S.load();
  F.pause(timer,start+5*minute);
  F.pause(timer,start+6*minute);
  assert.equal(F.elapsed(F.current(),start+9*minute),5*minute);
  const backup = S.exportJSON();
  F.discard(timer);
  assert.equal(F.current(),undefined);
  S.importJSON(backup);
  F.resume(timer,start+9*minute);
  F.resume(timer,start+10*minute);
  S.load();
  F.pause(timer,start+70*minute);
  assert.equal(F.display(F.elapsed(F.current())), '01:06:00');
  F.save(timer,sessionDate,66,'first',false);
  assert.equal(P.event(sessionDate,id).spent,66);
  assert.equal(P.event(sessionDate,id).status,'pending');
  assert.equal(I.facts(sessionDate).study.minutes,66);
  assert.equal(I.facts(sessionDate).study.done,0);
  assert.throws(() => F.save(timer,sessionDate,66,'first',true), /结束/);
  S.load();
  assert.equal(F.current(),undefined);
  assert.equal(I.report(sessionDate,'week').minutes,66);
});

test('more focus on the same task keeps the original note, goal, order, and completion', () => {
  const id = learningId();
  S.change(()=>P.saveEvent(sessionDate,sessionDate,{id,spent:12,note:'A',goalId:'hcip0'}));
  const order = [...P.view(sessionDate).focus];
  F.start('hcip',id,'',45,start);
  const timer = F.current().id;
  S.change(()=>P.toggle(sessionDate,id));
  F.pause(timer,start+3*minute);
  assert.throws(() => F.save(timer,sessionDate,1440,'B',true), /超过/);
  F.save(timer,sessionDate,3,' B ',false);
  const task = P.event(sessionDate,id);
  assert.equal(task.status,'done');
  assert.equal(task.note,'A\nB');
  assert.equal(task.goalId,'hcip0');
  assert.equal(task.spent,15);
  assert.deepEqual(P.view(sessionDate).focus,order);
  assert.equal(I.facts(sessionDate).study.done,1);
});

test('cross-date sessions or edited plans create independent entries without rewriting the original', () => {
  const id = learningId();
  const end = new Date(2026,11,29,23,59,0).getTime();
  const next = U.addDays(sessionDate,1);
  F.start('hcip',id,'',0,end);
  const timer = F.current().id;
  F.pause(timer,end+3*minute);
  assert.equal(F.current().date,sessionDate);
  assert.equal(F.linked(F.current(),next),null);
  F.save(timer,next,3,'D',true);
  assert.equal(I.facts(sessionDate).study.minutes,null);
  assert.equal(I.facts(next).study.minutes,3);
  assert.equal(P.event(next,id).spent,null);
  F.start('hcip',id,'',0,start);
  const second = F.current().id;
  S.change(()=>P.saveEvent(sessionDate,sessionDate,{id,title:'Changed'}));
  F.pause(second,start+minute);
  assert.equal(F.linked(F.current(),sessionDate),null);
  F.save(second,sessionDate,1,'E',false);
  assert.equal(P.event(sessionDate,id).title,'Changed');
  assert.equal(P.event(sessionDate,id).spent,null);
  assert.equal(P.view(sessionDate).events.find(e=>e.note==='E').spent,1);
});

test('invalid timer backup, quota and stale tab errors keep the previous transaction intact', () => {
  assert.throws(()=>F.start('pte',learningId(),'',25,start), /变化/);
  assert.throws(()=>F.start('foo','','test',0,start), /轨道/);
  assert.throws(()=>F.start('cet','','  ',0,start), /主题/);
  F.start('pte','','test',60,start);
  const timer = F.current().id;
  F.pause(timer,start+59*1000);
  const paused = disk.get(key);
  for (const patch of [{since:-1},{elapsed:-1},{elapsed:0.5},{track:'bad'},{goal:22},{eventId:1},{title:' '}]) {
    const data = JSON.parse(paused);
    Object.assign(data.focusSession,patch);
    assert.throws(()=>S.importJSON(JSON.stringify(data)), /专注/);
  }
  for (const n of [0,1.5,1441,NaN]) assert.throws(()=>F.save(timer,sessionDate,n,'',false), /分钟/);
  assert.throws(()=>F.save(timer,'2027-02-29',1,'',false), /日期/);
  assert.equal(disk.get(key),paused);
  failKey = key;
  assert.throws(()=>F.save(timer,sessionDate,1,'test',false), /保存失败/);
  assert.equal(F.current().id,timer);
  assert.equal(I.facts(sessionDate).study.minutes,null);
  assert.equal(disk.get(key),paused);
  failKey = '';
  const newer = JSON.parse(paused);
  newer.theme = 'dark';
  disk.set(key,JSON.stringify(newer));
  assert.throws(()=>F.discard(timer),/另一个页面/);
  assert.equal(disk.get(key),JSON.stringify(newer));
  S.load();
  F.save(timer,sessionDate,1,'test',true);
  S.load();
  assert.equal(S.get().theme,'dark');
  assert.equal(I.facts(sessionDate).study.minutes,1);
  assert.equal(F.current(),undefined);
});
