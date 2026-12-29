/*
 * 用真实 Chromium 点击页面、导入/下载合成备份、断网重载。
 * 仅测试独立、临时的本机 origin，绝不连接生产站点。
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { legacy, date } = require('./fixture.cjs');
const key = 'dietTrainApp.v2';
const serve = require('./serve.cjs');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const snapshots = process.env.SCREENSHOT_DIR;
const errors = [];
const log = msg => console.log('✓ ' + msg);
let checks = 0, targets = 0;

async function makePage(browser, url, width, height, extra = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600,
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai', reducedMotion: 'reduce',
    permissions: ['clipboard-read', 'clipboard-write'], ...extra
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => errors.push(String(e.stack)));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('request', req => {
    if (!req.url().startsWith(url) && !req.url().startsWith('blob:')) errors.push('External request ' + req.url());
  });
  await page.clock.setFixedTime(new Date('2026-12-28T04:00:00Z'));
  await page.goto(url);
  await page.waitForSelector('#tabbar .tab');
  return page;
}
const act = (p, name, suffix = '') => p.locator('[data-act="' + name + '"]' + suffix).first();
const b = (p, name) => p.getByRole('button', { name, exact: true }).first();
const dialog = p => p.locator('#sheet[open]');
const input = (p, name) => dialog(p).locator('[name="' + name + '"]');
const fill = (p, name, value) => input(p, name).fill(String(value));
const select = (p, name, value) => input(p, name).selectOption(String(value));
const submit = async p => {
  await dialog(p).locator('button[type=submit]').click();
  await dialog(p).waitFor({ state: 'hidden' });
};
const state = p => p.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
const raw = p => p.evaluate(key => localStorage.getItem(key), key);
const text = p => p.locator('main').innerText();
const route = (p, name) => p.waitForSelector('body[data-route="' + name + '"]');
const tab = async (p, label, name) => {
  await p.locator('nav').getByRole('link', { name: label, exact: true }).click();
  await route(p, name);
};
async function download(p, action) {
  const [file] = await Promise.all([p.waitForEvent('download'), action()]);
  const content = fs.readFileSync(await file.path(), 'utf8');
  return { name: file.suggestedFilename(), content };
}
async function upload(p, data) {
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), act(p, 'import').click()]);
  await chooser.setFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(data) });
  await dialog(p).waitFor();
}
async function shot(p, name) {
  if (!snapshots) return;
  fs.mkdirSync(snapshots, { recursive: true });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(snapshots, name + '.png'), animations: 'disabled' });
}

// 检查横向溢出、没有绑定的动作、按钮中心被其他元素遮挡、基本可访问性。
async function inspect(p, where, audit = true, hit = true) {
  await p.evaluate(() => document.fonts.ready);
  const result = await p.evaluate(hit => {
    const root = document.querySelector('dialog[open]') || document;
    const oldY = scrollY;
    const problems = [];
    const buttons = [...root.querySelectorAll('button, a, summary, input:not([hidden]), textarea, select')]
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' &&
        !el.matches('.skip') && !el.closest('details:not([open]) > :not(summary)'));
    if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('document overflows');
    for (const control of buttons) {
      if (control.dataset.act && !App.actions[control.dataset.act]) problems.push('unhandled ' + control.dataset.act);
      const name = control.getAttribute('aria-label') || control.textContent.trim().slice(0, 50) || control.name;
      if (!hit) continue;
      control.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = control.getBoundingClientRect();
      if (r.left < -1 || r.right > innerWidth + 1) problems.push('offscreen ' + name);
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (top !== control && !control.contains(top)) problems.push('covered ' + name + ' by ' + top?.className);
    }
    scrollTo(0, oldY);
    return { problems, count: buttons.length };
  }, hit);
  targets += result.count;
  assert.deepEqual(result.problems, [], where + ' ' + JSON.stringify(result.problems));
  if (audit) {
    if (!await p.evaluate(() => !!window.axe)) await p.evaluate(axeSource);
    const issues = await p.evaluate(async () => {
      const report = await axe.run(document, { runOnly: {
        type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']
      } });
      return report.violations.map(item => [item.id, item.nodes.slice(0, 4).map(n => [n.target, n.failureSummary])]);
    });
    assert.deepEqual(issues, [], where + ' axe ' + JSON.stringify(issues));
    checks++;
  }
}

async function migration(browser, url) {
  const p = await makePage(browser, url, 390, 844);
  const before = JSON.stringify(legacy(), null, 2);
  await p.evaluate(([key, data]) => localStorage.setItem(key, data), [key, before]);
  await p.reload();
  await route(p, 'recovery');
  assert.equal(await raw(p), before);
  await inspect(p, 'pre-upgrade');
  const original = await download(p, () => act(p, 'raw-backup').click());
  assert.equal(original.content, before);
  await act(p, 'upgrade').click();
  await route(p, 'today');
  assert.equal((await state(p)).schemaVersion, 3);
  assert.equal(await p.evaluate(key => localStorage.getItem(key + '.beforeGrowth'), key), before);
  await p.reload();
  assert.equal(await p.evaluate(() => App.domain.stockOf('egg')), 18);
  assert.equal((await state(p)).checkinPlan[date].meal_breakfast, 'low');
  await tab(p, '健康', 'health');
  assert.match(await text(p), /已按原低碳餐单记录/);
  await p.goto(url + '#day/' + date);
  await route(p, 'health');
  await p.getByRole('link', { name: '设置' }).click();
  const saved = await download(p, () => act(p, 'export').click());
  assert.deepEqual(JSON.parse(saved.content), await state(p));
  const snapshot = await raw(p);
  for (const invalid of ['broken', '{}', '{"checkins":{"2026-02-30":{}}}']) {
    await upload(p, invalid);
    assert.match(await dialog(p).innerText(), /导入失败/);
    await p.keyboard.press('Escape');
    await dialog(p).waitFor({ state: 'hidden' });
    assert.equal(await raw(p), snapshot);
  }
  await upload(p, before);
  assert.match(await dialog(p).innerText(), /确认替换/);
  await b(dialog(p), '取消').click();
  assert.equal(await raw(p), snapshot);
  for (const file of [saved.content, before, before]) {
    await upload(p, file);
    await submit(p);
    assert.equal(await p.evaluate(() => App.domain.stockOf('egg')), 18);
    assert.equal((await state(p)).purchases.length, 2);
    assert.equal((await state(p)).journals[date], 'SYNTHETIC_PRIVATE_TEXT');
  }
  const old = await download(p, () => act(p, 'download-old', '[data-key=upgrade]').click());
  assert.equal(old.content, before);
  await tab(p, '账本', 'ledger');
  assert.match(await text(p), /¥8\.20/);
  assert.match(await text(p), /有 1 笔采购金额未填写/);
  await p.evaluate(key => localStorage.setItem(key, 'corrupt'), key);
  await p.reload();
  await route(p, 'recovery');
  assert.equal((await download(p, () => act(p, 'raw-backup').click())).content, 'corrupt');
  await upload(p, before);
  await submit(p);
  assert.equal(await p.evaluate(() => App.domain.stockOf('egg')), 18);
  await p.context().close();
  log('旧数据原件下载、确认升级、损坏保护、实际上传、取消与重复恢复');
}

async function plans(p) {
  assert.match(await text(p), /在校模式/);
  await act(p, 'choose-date').click();
  await fill(p, 'date', '2027-01-12');
  await submit(p);
  await p.waitForURL(/2027-01-12$/);
  await p.locator('button.mode').filter({ hasText: '寒假模式' }).waitFor();
  assert.match(await text(p), /寒假模式/);
  assert.match(await text(p), /PTE 授权实验/);
  await p.locator('details[data-state=timeline] summary').click();
  assert.equal(await p.locator('.timeline').first().isVisible(), false);
  await p.locator('details[data-state=timeline] summary').click();
  await act(p, 'mode').click();
  await p.locator('.mode-list [value="free"]').check();
  await submit(p);
  assert.match(await text(p), /自由模式/);
  await act(p, 'add-event', '[data-pos="0"]').click();
  const title = '独立任务 <img src=x onerror=alert(1)>';
  await fill(p, 'title', title);
  await fill(p, 'spent', 9);
  await submit(p);
  assert.equal(await p.locator('main img').count(), 0);
  await p.locator('.priorities .row-text').first().click();
  await act(p, 'defer-event').click();
  await submit(p);
  const data = await state(p);
  assert.equal(data.days['2027-01-12'].events[0].spent, 9);
  assert.equal(data.days['2027-01-13'].events.find(e => e.title === title).spent, null);
  await act(p, 'mode').click();
  await p.locator('.mode-list [value=""]').check();
  await submit(p);
  assert.match(await text(p), /寒假模式/);
  await act(p, 'toggle-event', '[data-id="winter-theory"]').click();
  assert.equal(await p.locator('[data-id="winter-theory"][aria-checked=true]').count(), 2);
  await tab(p, '学习', 'study');
  await act(p, 'edit-event', '[data-id="winter-theory"]').click();
  await inspect(p, 'task form');
  await fill(p, 'spent', 36);
  await fill(p, 'note', 'SYNTHETIC_STUDY_NOTE');
  await submit(p);
  await act(p, 'edit-event', '[data-id="winter-lab"]').click();
  await act(p, 'skip-event').click();
  assert.match(await text(p), /已跳过/);
  await act(p, 'add-goal').click();
  await fill(p, 'name', 'TEST_GOAL');
  await fill(p, 'date', '2027-02-18');
  await submit(p);
  await b(p, '编辑TEST_GOAL').click();
  await fill(p, 'name', 'EDITED_GOAL');
  await input(p, 'done').check();
  await submit(p);
  assert.match(await text(p), /EDITED_GOAL/);
  for (const track of ['pte', 'cet', 'hcip']) {
    await act(p, 'track', '[data-value="' + track + '"]').click();
    if (track === 'pte') assert.match(await text(p), /获授权/);
    if (track !== 'hcip') assert.doesNotMatch(await text(p), /EDITED_GOAL/);
  }
  await p.getByRole('link', { name: '编辑 35 天学习模板' }).click();
  await route(p, 'syllabus');
  await act(p, 'edit-lesson', '[data-index="2"]').click();
  await fill(p, 'theory', 'NEW_TOPIC');
  await submit(p);
  await tab(p, '今日', 'today');
  assert.match(await text(p), /VLAN 与广播域/);
  assert.doesNotMatch(await text(p), /NEW_TOPIC/);
  assert.match(await text(p), /36 分钟/);
  await p.getByRole('link', { name: '设置' }).click();
  await act(p, 'edit-range').click();
  await fill(p, 'from', '2027-01-09');
  await submit(p);
  await act(p, 'choose-template', '[data-value="free"]').click();
  await act(p, 'add-template').click();
  await fill(p, 'title', 'TEST_FREE_EVENT');
  await fill(p, 'time', '15:00');
  await submit(p);
  await act(p, 'add-range').click();
  await select(p, 'mode', 'free');
  await fill(p, 'from', '2028-02-29');
  await fill(p, 'to', '2028-03-01');
  await submit(p);
  await p.getByRole('link', { name: '打开日历' }).click();
  await route(p, 'calendar');
  await act(p, 'month', '[data-n="-1"]').click();
  await p.waitForURL(/2026-12-01$/);
  await act(p, 'month', '[data-n="1"]').click();
  await p.waitForURL(/2027-01-01$/);
  await act(p, 'choose-date').click();
  await fill(p, 'date', '2028-02-29');
  await submit(p);
  await p.locator('.cal-cell[href="#today/2028-02-29"]').click();
  await route(p, 'today');
  assert.match(await text(p), /TEST_FREE_EVENT/);
  await act(p, 'now').click();
  await p.waitForURL(/#today$/);
  await p.locator('.weekday.selected.current').waitFor();
  log('模式与模板、重点同步、延期、跳过、三轨进度、跨年翻月与闰日');
}

async function healthAndMoney(p) {
  await tab(p, '健康', 'health');
  const stock = () => p.evaluate(() => App.domain.stockOf('egg'));
  await p.getByRole('link', { name: /^库存/ }).click();
  await route(p, 'inventory');
  await act(p, 'setup-stock').click();
  await fill(p, 'egg', 12);
  await fill(p, 'milk', 5);
  await submit(p);
  assert.equal(await stock(), 12);
  await act(p, 'adjust-stock', '[data-id=egg][data-n="-1"]').click();
  await act(p, 'adjust-stock', '[data-id=egg][data-n="1"]').click();
  assert.equal(await stock(), 12);
  await act(p, 'shop-note', '[data-id=bread]').click();
  await fill(p, 'note', 'TEST_BUY');
  await submit(p);
  await act(p, 'arrival', '[data-id=bread]').click();
  await fill(p, 'qty', 4);
  await submit(p);
  assert.equal((await state(p)).purchases[0].totalPrice, null);
  assert.equal(await p.evaluate(() => App.domain.stockOf('bread')), 4);
  await tab(p, '健康', 'health');
  const breakfast = () => act(p, 'check-health', '[data-task=meal_breakfast]');
  await breakfast().click();
  assert.equal(await stock(), 8);
  await act(p, 'actual-meal', '[data-task=meal_breakfast]').click();
  await fill(p, 'egg', 2);
  await fill(p, 'note', 'TEST_CHANGE');
  await submit(p);
  assert.equal(await stock(), 10);
  await act(p, 'diet-plan').click();
  await select(p, 'type', 'high');
  await submit(p);
  assert.equal(await stock(), 10);
  assert.match(await text(p), /已按原低碳餐单记录/);
  await breakfast().click();
  await submit(p);
  assert.equal(await stock(), 12);
  await breakfast().click();
  assert.equal(await stock(), 10);
  assert.equal(await p.evaluate(() => App.domain.stockOf('bread')), 2);
  await act(p, 'check-health', '[data-task=train]').click();
  await act(p, 'training-plan').click();
  await select(p, 'plan', 5);
  await submit(p);
  assert.match(await text(p), /已记录 · 上肢 A/);
  assert.match(await text(p), /全休/);
  await act(p, 'train-log').click();
  await fill(p, 'minutes', 20);
  await fill(p, 'training', 'TEST_TRAIN');
  await submit(p);
  await act(p, 'record-food').click();
  await fill(p, 'food', 'TEST_MEAL');
  await submit(p);
  await act(p, 'wellness').click();
  await fill(p, 'sleep', '7.5');
  await select(p, 'mood', '平静');
  await select(p, 'hunger', '轻微');
  await submit(p);
  await act(p, 'weight-unit', '[data-value="kg"]').click();
  await act(p, 'weight').click();
  await fill(p, 'weight', '50.5');
  await fill(p, 'waist', 60);
  await submit(p);
  assert.equal((await state(p)).weights[date].jin, 101);
  await act(p, 'check-health', '[data-task=sup_morning]').click();
  await act(p, 'supplements').click();
  assert.equal((await state(p)).supplementReminders, false);
  await p.reload();
  assert.equal(await stock(), 10);
  assert.ok((await state(p)).checkins[date].sup_morning);
  assert.equal(await p.locator('details[data-state=supplements]').getAttribute('open'), null);
  await p.getByRole('link', { name: '设置' }).click();
  await act(p, 'diet-cycle').click();
  await fill(p, 'start', '2027-02-01');
  await fill(p, 'days', 60);
  await submit(p);
  assert.equal(await stock(), 10);
  await tab(p, '健康', 'health');
  assert.match(await text(p), /TEST_MEAL/);
  await tab(p, '账本', 'ledger');
  assert.match(await text(p), /金额未填写/);
  await act(p, 'edit-entry', '[data-kind=purchase]').click();
  await fill(p, 'price', '9.50');
  await submit(p);
  await act(p, 'new-purchase').click();
  await select(p, 'item', 'egg');
  await fill(p, 'qty', 10);
  await fill(p, 'price', '7.50');
  await submit(p);
  assert.equal(await stock(), 20);
  await act(p, 'add-money').click();
  await fill(p, 'amount', '3.35');
  await dialog(p).locator('[data-category=cat2]').click();
  await fill(p, 'note', 'TEST_FARE');
  await submit(p);
  await act(p, 'add-income').click();
  await fill(p, 'amount', 28);
  await submit(p);
  await act(p, 'categories').click();
  await fill(p, 'cat2', '通勤');
  await fill(p, 'newName', '图书');
  await submit(p);
  await act(p, 'budget').click();
  await fill(p, 'current', 100);
  await submit(p);
  assert.match(await text(p), /¥79\.65/);
  assert.match(await text(p), /¥20\.35/);
  assert.match(await text(p), /通勤/);
  await act(p, 'edit-entry', '[data-kind=expense]').click();
  await fill(p, 'amount', 5);
  await submit(p);
  assert.match(await text(p), /¥78\.00/);
  await act(p, 'delete-entry', '[data-kind=expense]').click();
  await b(dialog(p), '取消').click();
  assert.equal((await state(p)).money.length, 2);
  await act(p, 'delete-entry', '[data-kind=expense]').click();
  await submit(p);
  assert.equal((await state(p)).money.length, 1);
  await b(p, '删除鸡蛋').click();
  await submit(p);
  assert.equal(await stock(), 10);
  assert.equal((await state(p)).purchases.length, 1);
  assert.match(await text(p), /¥90\.50/);
  log('实际餐量、独立训练、盘点、采购、健康记录、账本编辑与删除确认、分类、预算');
}

async function reviews(p) {
  await tab(p, '今日', 'today');
  await act(p, 'add-event').click();
  await fill(p, 'title', 'TEST_TOPIC');
  await select(p, 'track', 'hcip');
  await fill(p, 'spent', 45);
  await select(p, 'status', 'done');
  await submit(p);
  await p.locator('.quick-review').click();
  await route(p, 'review');
  await act(p, 'write-review').click();
  await fill(p, 'diary', 'PRIVATE <script>test</script>');
  await fill(p, 'phone', 0);
  await fill(p, 'next', 'PRIVATE_NEXT');
  await submit(p);
  assert.equal(await p.locator('main script').count(), 0);
  await act(p, 'copy-review').click();
  const copied = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(copied, /45 分钟/);
  assert.match(copied, /7\.5 小时/);
  assert.match(copied, /¥9\.50/);
  assert.match(copied, /手机使用 0 分钟/);
  assert.doesNotMatch(copied, /平静|PRIVATE|TEST_MEAL|TEST_TRAIN/);
  await p.locator('main [name=mood]').check();
  await act(p, 'preview-review').click();
  assert.match(await dialog(p).locator('textarea').inputValue(), /平静/);
  await p.keyboard.press('Escape');
  await dialog(p).waitFor({ state: 'hidden' });
  for (const [unit, days] of [['week', 7], ['month', 31]]) {
    await act(p, 'period', '[data-value=' + unit + ']').click();
    assert.equal(await p.locator('.bar').count(), days);
    assert.equal(await p.locator('.bar .missing').count(), days - 1);
    for (const m of ['sleep', 'health', 'expense', 'study']) {
      await act(p, 'metric', '[data-value=' + m + ']').click();
      assert.equal(await p.locator('.bar .missing').count(), days - 1);
    }
    const file = await download(p, () => act(p, 'export-review').click());
    assert.match(file.name, /\.md$/);
    assert.doesNotMatch(file.content, /平静|PRIVATE/);
    assert.match(file.content, /未记录/);
    assert.equal(file.content.match(/^## /gm).length, days);
    await p.locator('main [name=diary]').check();
    const privateFile = await download(p, () => act(p, 'export-review').click());
    assert.match(privateFile.content, /PRIVATE/);
    assert.doesNotMatch(privateFile.content, /平静|<script>/);
    await inspect(p, 'review ' + unit);
  }
  await act(p, 'period-shift', '[data-n="1"]').click();
  await p.waitForURL(/2027-01-01$/);
  await b(p, '2027 年 1 月').waitFor();
  assert.match(await text(p), /2027 年 1 月/);
  await tab(p, '今日', 'today');
  await act(p, 'now').click();
  await p.waitForURL(/#today$/);
  await p.locator('.weekday.selected.current').waitFor();
  log('复盘实际天数、复制内容、周月 Markdown、私人内容开关与跨年趋势');
}

async function offline(p, url) {
  await p.evaluate(async () => { await navigator.serviceWorker.ready; });
  await p.waitForFunction(() => navigator.serviceWorker.controller != null);
  const data = await p.evaluate(async () => {
    const key = (await caches.keys()).find(k => k.startsWith('daily-rhythm:'));
    const cache = await caches.open(key);
    const manifest = await (await cache.match('./manifest.json', {ignoreSearch:true})).json();
    const names = (await cache.keys()).map(k => k.url);
    return { names, scope: (await navigator.serviceWorker.ready).scope, manifest };
  });
  assert.equal(data.scope, url);
  assert.ok(data.names.every(n => n.startsWith(url)));
  assert.equal(data.names.length, 40);
  assert.equal(data.manifest.display, 'standalone');
  assert.equal(data.manifest.id, './');
  assert.ok(data.names.every(n => n.endsWith('?v=' + require('../package.json').version)));
  await p.context().setOffline(true);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await route(p, 'today');
  assert.match(await text(p), /45 分钟/);
  await tab(p, '学习', 'study');
  await tab(p, '健康', 'health');
  await tab(p, '账本', 'ledger');
  await tab(p, '复盘', 'review');
  assert.match(await text(p), /PRIVATE/);
  await p.goto(url + 'index.html?source=offline#health/' + date);
  await route(p, 'health');
  assert.match(await text(p), /TEST_MEAL/);
  await act(p, 'record-food').click();
  await fill(p, 'food', 'OFFLINE_SAVED');
  await submit(p);
  await p.reload();
  assert.match(await text(p), /OFFLINE_SAVED/);
  await p.context().setOffline(false);
  log('Pages 子路径、完整离线缓存、首页与 index.html 断网重载和离线保存');
}

async function audit(browser, url) {
  const pages = ['today', 'study', 'health', 'ledger', 'review', 'calendar', 'inventory', 'settings', 'syllabus'];
  for (const [w, h, mode] of [[393,852,'light'], [1366,900,'light'], [360,800,'dark'], [1280,768,'dark'], [320,568,'light']]) {
    const p = await makePage(browser, url, w, h, { colorScheme: mode });
    for (const name of pages) {
      await p.goto(url + '#' + name);
      await route(p, name);
      await inspect(p, name + '-' + w + '-' + mode, true);
      if (name === 'today' && w !== 320) await shot(p, name + '-' + w + '-' + mode);
    }
    await p.goto(url + '#today/2027-01-12');
    await route(p, 'today');
    await inspect(p, 'winter-' + w, false);
    await act(p, 'edit-event').click();
    await inspect(p, 'task input-' + w, false);
    await p.keyboard.press('Escape');
    await dialog(p).waitFor({ state: 'hidden' });
    await act(p, 'toggle-theme').click();
    const theme = await p.locator('html').getAttribute('data-theme');
    assert.equal(theme, mode === 'light' ? 'dark' : 'light');
    await p.reload();
    assert.equal(await p.locator('html').getAttribute('data-theme'), theme);
    assert.equal(await p.locator('nav a').count(), 5);
    await p.context().close();
    log('9 页布局与操作入口 ' + w + '×' + h + ' ' + mode);
  }
}

async function upgradeWorker(browser) {
  let old = true;
  const { url, server } = await serve(0, (name, res) => {
    if (name === '/observer') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<!doctype html><p>outside scope</p>');
      return true;
    }
    if (!old) return false;
    if (name === '/diet-app/sw.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache' });
      res.end("self.oninstall=e=>e.waitUntil(caches.open('diet-app-v10-restart-20261228').then(c=>c.addAll(['./','index.html'])));self.onactivate=e=>e.waitUntil(clients.claim());self.onfetch=e=>e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));");
      return true;
    }
    if (['/diet-app/', '/diet-app/index.html'].includes(name)) {
      res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-cache' });
      res.end('<!doctype html><h1>old test shell</h1>');
      return true;
    }
    return false;
  });
  const ctx = await browser.newContext();
  try {
    const p = await ctx.newPage();
    await p.goto(url);
    await p.evaluate(async ([key, input]) => {
      localStorage.setItem(key, input);
      await caches.open('unrelated-app');
      await navigator.serviceWorker.register('./sw.js');
      await navigator.serviceWorker.ready;
    }, [key, JSON.stringify(legacy())]);
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    old = false;
    const originalReg = await p.evaluateHandle(() => navigator.serviceWorker.ready);
    await originalReg.evaluate(reg => reg.update().then(() => true));
    await p.waitForFunction(reg => reg.waiting?.state === 'installed', originalReg);
    await originalReg.dispose();
    assert.match(await p.locator('body').innerText(), /old test shell/);
    const next = await ctx.newPage();
    next.setDefaultTimeout(6000);
    const diagnostics = [];
    next.on('pageerror', e => errors.push(e.stack));
    next.on('console', m => { if (m.type() === 'error') diagnostics.push(m.text()); });
    next.on('requestfailed', r => diagnostics.push([r.url(), r.failure()]));
    next.on('response', r => { if (r.request().isNavigationRequest()) diagnostics.push([r.url(), r.status(), r.fromServiceWorker()]); });
    await next.goto(new URL('/observer', url).href);
    // 必须跟踪这一个待激活的 worker。旧 worker 也可能仍处于 activated，
    // 且安装新资源时缓存已经出现，不能靠缓存名或 waiting 一瞬间为空推断。
    const registration = await next.evaluateHandle(scope => navigator.serviceWorker.getRegistration(scope), url);
    const upgrade = await next.waitForFunction(reg =>
      reg.waiting?.state === 'installed' && reg.active !== reg.waiting && { reg, candidate: reg.waiting },
      registration);
    await registration.dispose();
    await p.close();
    await next.waitForFunction(({ reg, candidate }) =>
      candidate.state === 'activated' && reg.active === candidate && !reg.waiting && !reg.installing,
      upgrade);
    await upgrade.dispose();
    await next.goto(url);
    try {
      await route(next, 'recovery');
    } catch (e) {
      console.error('缓存升级诊断', diagnostics, await next.evaluate(async key => ({
        text: document.body.innerText.slice(0, 90), route: document.body.dataset.route,
        local: localStorage.getItem(key)?.length, cache: await window.caches.keys(),
        active: (await navigator.serviceWorker.getRegistration())?.active?.state,
        title: document.title
      }), key));
      throw e;
    }
    assert.ok(!diagnostics.some(row => !Array.isArray(row) || typeof row[1] !== 'number'), JSON.stringify(diagnostics));
    const caches = await next.evaluate(() => window.caches.keys());
    assert.ok(caches.includes('unrelated-app'));
    assert.ok(!caches.includes('diet-app-v10-restart-20261228'));
    assert.equal(await raw(next), JSON.stringify(legacy()));
    await act(next, 'upgrade').click();
    await route(next, 'today');
    await ctx.setOffline(true);
    await next.reload();
    await route(next, 'today');
    log('旧缓存向新版本切换、保留无关缓存和升级前本机数据');
  } finally { await ctx.close(); server.close(); }
}


async function edgeCases(browser, url) {
  const p = await makePage(browser, url, 360, 800);
  const first = p.locator('.priorities .tick').first();
  await first.focus();
  await p.keyboard.press('Space');
  assert.equal(await first.getAttribute('aria-checked'), 'true');
  const edit = p.locator('.priorities .row-text').first();
  await edit.focus();
  await p.keyboard.press('Enter');
  await dialog(p).waitFor();
  for (const keypress of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
    await p.keyboard.press(keypress);
    assert.equal(await p.evaluate(() => document.activeElement.closest('dialog') != null), true);
  }
  await p.keyboard.press('Escape');
  await dialog(p).waitFor({ state: 'hidden' });
  await p.waitForFunction(() => document.activeElement.matches('.priorities .row-text'));
  const data = await state(p);
  const token = 'TEST_长标题_<img data-fake="1" src=x onerror="alert(1)">_';
  const note = token + 'A'.repeat(80);
  data.days[date].events[0].title = note;
  data.journals[date] = note;
  data.shoppingNotes.egg = note;
  data.goals[0].name = note;
  data.categories[2].name = token;
  data.money = [{ id: 'edge', date, amount: 234.5, kind: 'expense', category: 'cat2', note }];
  await p.getByRole('link', { name: '设置' }).click();
  await upload(p, JSON.stringify(data));
  await submit(p);
  await p.setViewportSize({ width: 320, height: 640 });
  await p.evaluate(() => { document.documentElement.style.fontSize = '125%'; });
  for (const name of ['today', 'study', 'inventory', 'ledger', 'review', 'health', 'settings', 'calendar', 'syllabus']) {
    await p.goto(url + '#' + name);
    await route(p, name);
    assert.equal(await p.locator('main img').count(), 0);
    await inspect(p, name + ' long text', false);
  }
  await p.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await p.setViewportSize({ width: 844, height: 390 });
  await tab(p, '复盘', 'review');
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }));
  await act(p, 'copy-review').click();
  assert.match(await dialog(p).innerText(), /手动复制/);
  assert.doesNotMatch(await dialog(p).locator('textarea').inputValue(), /TEST_长标题/);
  await p.keyboard.press('Escape');
  await act(p, 'write-review').click();
  await inspect(p, 'landscape journal', true);
  await fill(p, 'diary', 'UNSAVED_IN_FIRST_TAB');
  const other = await p.context().newPage();
  await other.goto(url);
  await act(other, 'toggle-theme').click();
  const latest = await raw(other);
  await dialog(p).locator('[type=submit]').click();
  await dialog(p).locator('[role=alert]').waitFor();
  assert.match(await dialog(p).locator('[role=alert]').innerText(), /另一个页面/);
  assert.equal(await raw(p), latest);
  assert.equal(await input(p, 'diary').inputValue(), 'UNSAVED_IN_FIRST_TAB');
  await p.context().close();

  const midnight = await makePage(browser, url, 390, 844);
  await midnight.clock.setFixedTime(new Date('2026-12-28T16:01:00Z'));
  await midnight.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.match(await midnight.locator('h1').innerText(), /12月29日/);
  await midnight.goto(url + '#today/2026-12-28');
  await midnight.locator('h1').filter({ hasText: '12月28日' }).waitFor();
  await midnight.clock.setFixedTime(new Date('2026-12-29T16:01:00Z'));
  await midnight.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.match(await midnight.locator('h1').innerText(), /12月28日/);
  await midnight.context().close();
  log('键盘打卡与返回焦点、125% 字体和长文本、横屏、剪贴板降级、多标签冲突与跨午夜');
}

async function main() {
  const executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
  const browser = await chromium.launch({ headless: true, executablePath, args: ['--disable-gpu'] });
  const { url, server } = await serve();
  console.log('Chromium', browser.version());
  try {
    const group = process.argv[2];
    if (!group || group === 'migration') await migration(browser, url);
    if (!group || group === 'journey') {
      for (const [width, height] of [[390,844], [1366,900]]) {
        console.log('Journey', width, height);
        const p = await makePage(browser, url, width, height);
        await plans(p);
        await healthAndMoney(p);
        await reviews(p);
        await offline(p, url);
        await p.context().close();
      }
    }
    if (!group || group === 'layout') await audit(browser, url);
    if (!group || group === 'edge') await edgeCases(browser, url);
    if (!group || group === 'upgrade') {
      const iterations = group === 'upgrade' ? Number(process.argv[3] || 1) : 1;
      for (let i = 0; i < iterations; ++i) await upgradeWorker(browser);
    }
    assert.deepEqual(errors, []);
    log(checks + ' axe 检查，' + targets + ' 个可见控件，0 控制台或页面错误，0 第三方请求');
  } finally { await browser.close(); server.close(); }
}
main().catch(error => { console.error(error, errors); process.exitCode = 1; });
