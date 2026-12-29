/* 从与正式站一致的本机子路径操作应用。只固定系统日期、时间与模拟设备环境，所有记录均为合成。 */
'use strict';
const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
const serve = require('./serve.cjs');
let url;
const key = 'dietTrainApp.v2';
const date = '2026-12-29';
const trap = '<img data-fake src=x onerror="alert(1)">';
const errors = [];
let audits = 0;
let targets = 0;
const sheet = p => p.locator('#sheet[open]');
const input = (p,name) => sheet(p).locator('[name="'+name+'"]');
const act = (p,name) => p.locator('[data-act="'+name+'"]').first();
const dialogAct = (p,name) => sheet(p).locator('[data-act="'+name+'"]').first();
const state = p => p.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
const ready = (p,route) => p.locator('body[data-route="'+route+'"]').waitFor();
const submit = p => sheet(p).locator('[type=submit]').click();
const layout = (p,name) => p.locator('#sheet[open][data-layout="'+name+'"]').waitFor();
const closed = p => sheet(p).waitFor({state:'hidden'});
const nav = async (p,n) => {
  await p.locator('#tabbar a').nth(n).click();
  await ready(p,['today','study','health','ledger','review'][n]);
};
async function localTime(p,clock,day = date) {
  await p.clock.setFixedTime(new Date(day+'T'+clock+'+08:00'));
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
}
async function start(browser,width,height,mode='light',clock='16:30:00') {
  const context = await browser.newContext({
    viewport:{width,height}, locale:'zh-CN', timezoneId:'Asia/Shanghai',
    hasTouch:width<700, isMobile:width<700, reducedMotion:'reduce', colorScheme:mode
  });
  const p = await context.newPage();
  p.setDefaultTimeout(6000);
  p.on('console', msg => { if (msg.type()==='error') errors.push(msg.text()); });
  p.on('pageerror', e => errors.push(e.message));
  p.on('request', r => { if (!r.url().startsWith(url) && !r.url().startsWith('blob:')) errors.push('unexpected '+r.url().slice(0,90)); });
  await p.clock.setFixedTime(new Date(date+'T'+clock+'+08:00'));
  await p.goto(url+'#today');
  await p.waitForFunction(()=>navigator.serviceWorker.controller!=null);
  await context.setOffline(true);
  await ready(p,'today');
  assert.equal(await state(p),null);
  return p;
}
async function inspect(p, where, audit=true) {
  const report = await p.evaluate(async () => {
    await document.fonts.ready;
    const dialog = document.querySelector('dialog[open]');
    const root = dialog || document;
    const problems = [];
    let count = 0;
    if (document.documentElement.scrollWidth > innerWidth+1) problems.push('horizontal overflow');
    if (dialog) {
      const box = dialog.getBoundingClientRect();
      if (box.x < -1 || box.right > innerWidth+1 || box.y < -1 || box.bottom > innerHeight+1) problems.push('offscreen dialog');
      const scroller = dialog.querySelector('.sheet-content');
      if (scroller.scrollWidth > scroller.clientWidth+1) problems.push('dialog content overflow');
    }
    const selector = dialog ? 'button, input, textarea, select' : '.live-focus button, .evening-entry, .focus-launch';
    for (const el of root.querySelectorAll(selector)) {
      if (el.getClientRects().length===0) continue;
      const target = el.matches('input[type=checkbox]') ? el.parentElement : el;
      target.scrollIntoView({block:'nearest', inline:'nearest',behavior:'instant'});
      const rect = target.getBoundingClientRect();
      const visible = document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
      if (rect.height<43.99 || rect.width<43.99 || !target.contains(visible)) {
        problems.push([el.name||el.ariaLabel||el.textContent,rect.width,rect.height,visible?.className]);
      }
      count++;
    }
    if (dialog) dialog.querySelector('.sheet-content').scrollTop=0;
    return {count,problems};
  });
  targets += report.count;
  assert.deepEqual(report.problems,[],where+' '+JSON.stringify(report.problems));
  if (!audit) return;
  if (!await p.evaluate(()=>!!window.axe)) await p.evaluate(axe);
  const issues = await p.evaluate(async()=>{
    const results = await axe.run(document,{runOnly:{type:'tag',values:[
      'wcag2a','wcag2aa','wcag21aa','wcag22aa','best-practice'
    ]}});
    return results.violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]);
  });
  assert.deepEqual(issues,[],where+' '+JSON.stringify(issues));
  audits++;
}
async function agenda(browser) {
  const p = await start(browser,393,852);
  const hint = () => p.locator('#when').innerText();
  assert.equal(await hint(),'距下一项 30 分钟');
  assert.equal(await p.locator('.upcoming time').innerText(),'17:00');
  assert.ok(await p.locator('.now-line').evaluate(el=>!el.hidden && el.offsetHeight>30));
  await localTime(p,'17:20:00');
  assert.equal(await p.locator('.present time').innerText(),'17:00');
  assert.equal(await hint(),'计划时段还剩 20 分钟');
  await p.locator('.schedule summary').tap();
  assert.equal(await p.locator('.timeline').first().isVisible(),false);
  await localTime(p,'17:40:00');
  assert.equal(await hint(),'下一项 · 20:00');
  await p.locator('.schedule summary').tap();
  await p.locator('.upcoming time').waitFor();
  await localTime(p,'19:00:00');
  assert.equal(await p.locator('.evening-entry').isVisible(),true);
  await inspect(p,'evening');
  await p.locator('.evening-entry').tap();
  await ready(p,'review');
  await nav(p,0);
  await p.locator('.weekday[data-date="2026-12-30"]').tap();
  await p.locator('[data-agenda="2026-12-30"]').waitFor();
  assert.equal(await hint(),'');
  assert.equal(await p.locator('.evening-entry,.present,.upcoming').count(),0);
  assert.equal(await state(p),null);
  await p.context().close();
  console.log('✓ 自动推进时间线、折叠、晚间复盘、跨日浏览，未生成记录');
}
async function timer(browser,w,h,mode) {
  const p = await start(browser,w,h,mode);
  await nav(p,1);
  await act(p,'focus-setup').click();
  await layout(p,'focus-setup');
  await inspect(p,'setup');
  const taskId = await input(p,'event').inputValue();
  assert.ok(taskId);
  await sheet(p).locator('[data-act=focus-goal][data-value="25"]').click();
  await submit(p);
  await layout(p,'timer');
  const timerId = (await state(p)).focusSession.id;
  assert.equal((await state(p)).focusSession.goal,25);
  const dial = p.locator('dialog .dial time');
  assert.equal(await dial.innerText(),'00:00');
  assert.ok(await sheet(p).locator('.sheet-content').evaluate(el=>el.clientHeight>=el.scrollHeight-1));
  await inspect(p,'clock');
  await localTime(p,'16:33:49');
  assert.equal(await dial.innerText(),'03:49');
  const ring = await p.locator('.dial').elementHandle();
  await dialogAct(p,'focus-toggle').click();
  assert.equal(await ring.evaluate(el=>el.isConnected),true);
  await localTime(p,'16:42:49');
  assert.equal(await dial.innerText(),'03:49');
  assert.equal((await state(p)).focusSession.since,null);
  await dialogAct(p,'focus-toggle').click();
  await dialogAct(p,'close').click();
  await closed(p);
  await nav(p,2);
  await inspect(p,'badge');
  await localTime(p,'17:04:00');
  assert.equal(await p.locator('.live-focus time').innerText(),'25:00');
  await p.reload();
  await ready(p,'health');
  assert.equal((await state(p)).focusSession.id,timerId);
  await nav(p,0);
  assert.equal(await p.locator('.tile.study strong').innerText(),'未记录');
  await act(p,'focus-show').click();
  assert.equal(await p.locator('.dial small').innerText(),'已达到目标');
  await dialogAct(p,'focus-finish').click();
  await layout(p,'save-focus');
  await inspect(p,'confirm');
  assert.equal(await input(p,'minutes').inputValue(),'25');
  assert.equal(await input(p,'complete').isChecked(),false);
  assert.equal((await state(p)).days[date],undefined);
  await input(p,'minutes').fill('24');
  await input(p,'note').fill(trap);
  await input(p,'complete').check();
  await submit(p);
  await closed(p);
  const result = await state(p);
  assert.equal(result.focusSession,undefined);
  const entry = result.days[date].events.find(row=>row.id===taskId);
  assert.equal(entry.spent,24);
  assert.equal(entry.note,trap);
  assert.equal(entry.status,'done');
  assert.equal(await p.locator('.tile.study strong').innerText(),'24 分钟');
  await nav(p,1);
  assert.equal(await p.locator('.feature .stat-pair strong').first().innerText(),'24 分钟');
  assert.equal(await p.locator('img[data-fake]').count(),0);
  await p.reload();
  await ready(p,'study');
  assert.equal(await p.locator('.live-focus').count(),0);
  assert.deepEqual(await state(p),result);
  await p.context().close();
  console.log('✓ '+w+'×'+h+' '+mode+' · 暂停、切页、离线刷新、目标达成、核对后写入一次');
}

async function midnight(browser) {
  const p = await start(browser,360,800,'dark','23:59:40');
  await nav(p,1);
  await p.locator('[data-act=track][data-value=pte]').tap();
  await act(p,'focus-setup').tap();
  await layout(p,'focus-setup');
  assert.match(await sheet(p).innerText(), /授权/);
  await input(p,'topic').fill('授权实验 '+trap);
  await submit(p);
  await dialogAct(p,'focus-finish').tap();
  assert.equal(await input(p,'minutes').inputValue(),'');
  await submit(p);
  assert.equal(await sheet(p).isVisible(),true);
  await dialogAct(p,'focus-show').tap();
  await dialogAct(p,'focus-toggle').tap();
  await localTime(p,'00:04:10','2026-12-30');
  assert.equal(await p.locator('.dial time').innerText(),'04:30');
  await dialogAct(p,'focus-finish').tap();
  await layout(p,'save-focus');
  assert.match(await sheet(p).innerText(),/跨了日期/);
  assert.equal(await input(p,'date').inputValue(),date);
  await input(p,'date').fill('2026-12-30');
  await submit(p);
  await closed(p);
  const data = await state(p);
  assert.equal(data.days[date],undefined);
  const entry=data.days['2026-12-30'].events.find(row=>row.track==='pte');
  assert.equal(entry.spent,4);
  assert.equal(entry.status,'pending');
  assert.equal(entry.title,'授权实验 '+trap);
  assert.equal(await p.locator('[data-fake]').count(),0);
  await p.locator('[data-act=track][data-value=cet]').tap();
  await act(p,'focus-setup').tap();
  await submit(p);
  await dialogAct(p,'focus-discard').tap();
  await dialogAct(p,'close').tap();
  await closed(p);
  assert.ok((await state(p)).focusSession);
  await act(p,'focus-show').tap();
  await dialogAct(p,'focus-discard').tap();
  await submit(p);
  await closed(p);
  assert.deepEqual(await state(p),data);
  await p.context().close();
  console.log('✓ 跨午夜、授权实验轨道、不足 1 分钟、自定主题、放弃前确认与中文转义');
}
const pad = async (p,keys) => {
  for (const key of keys) {
    const button = p.locator('.cash-pad [data-key="'+key+'"]');
    if (p.viewportSize().width<700) await button.tap();
    else await button.click();
  }
};
async function payments(browser,w,h,mode) {
  const p = await start(browser,w,h,mode);
  await act(p,'add-money').click();
  await layout(p,'cash');
  await inspect(p,'calculator');
  const field = input(p,'amount');
  const output = p.locator('[data-sum]');
  await pad(p,['1','2','.','5','+','7','back','6']);
  assert.equal(await field.inputValue(),'12.5+6');
  assert.equal(await output.innerText(),'合计 ¥18.50');
  assert.equal(await state(p),null);
  await pad(p,['=']);
  assert.equal(await field.inputValue(),'18.50');
  await sheet(p).locator('[data-category=cat2]').click();
  await input(p,'note').fill(trap);
  await submit(p);
  await closed(p);
  const entry=(await state(p)).money[0];
  assert.equal(entry.amount,18.5);
  assert.equal(entry.category,'cat2');
  assert.equal(entry.kind,'expense');
  assert.equal(entry.note,trap);
  assert.equal(await p.locator('.tile.ledger strong').innerText(),'¥18.5');
  await nav(p,3);
  assert.equal(await p.locator('[data-fake]').count(),0);
  await act(p,'repeat-entry').click();
  await layout(p,'cash');
  assert.equal(await field.inputValue(),'18.50');
  assert.equal(await input(p,'note').inputValue(),trap);
  assert.equal(await input(p,'category').inputValue(),'cat2');
  assert.equal((await state(p)).money.length,1);
  await pad(p,['C','0','.','1','+','0','.','2']);
  assert.equal(await output.innerText(),'合计 ¥0.30');
  await submit(p);
  await closed(p);
  let data=await state(p);
  assert.equal(data.money.length,2);
  assert.equal(data.money[1].amount,0.3);
  assert.notEqual(data.money[0].id,data.money[1].id);
  const totals = p.locator('.feature .stat-pair strong');
  assert.equal(await totals.first().innerText(),'¥18.80');
  await act(p,'add-income').click();
  assert.equal(await input(p,'kind').inputValue(),'income');
  await sheet(p).locator('[data-act=cash-kind][data-value=expense]').click();
  assert.equal(await input(p,'kind').inputValue(),'expense');
  await sheet(p).locator('[data-act=cash-kind][data-value=income]').click();
  await field.fill('12-12');
  await submit(p);
  assert.match(await sheet(p).locator('[role=alert]').innerText(), /合计金额/);
  assert.equal((await state(p)).money.length,2);
  await field.fill('1e3');
  await submit(p);
  assert.match(await sheet(p).locator('[role=alert]').innerText(), /金额/);
  await field.fill('20+5');
  await submit(p);
  await closed(p);
  assert.equal(await totals.last().innerText(),'¥25.00');
  await act(p,'new-purchase').click();
  await input(p,'item').selectOption('egg');
  await input(p,'qty').fill('2');
  await input(p,'price').fill('3.56');
  await submit(p);
  await closed(p);
  data = await state(p);
  assert.equal(data.money.length,3);
  assert.equal(data.purchases.length,1);
  assert.equal(await totals.first().innerText(),'¥22.36');
  assert.equal(await p.locator('[data-act=repeat-entry]').count(),3);
  assert.equal(await p.locator('[data-act=repeat-entry][data-kind=purchase]').count(),0);
  await p.reload();
  await ready(p,'ledger');
  assert.deepEqual(await state(p),data);
  assert.equal(await totals.first().innerText(),'¥22.36');
  assert.equal(await p.evaluate(()=>document.getAnimations().length),0);
  await p.context().close();
  console.log('✓ '+w+'×'+h+' '+mode+' · 金额加减和校验、收支切换、分类、复制、单次采购计费');
}
async function keyboard(browser) {
  const p = await start(browser,1366,900);
  await nav(p,3);
  await act(p,'categories').click();
  const custom='自定义合成分类（仅测试）';
  await input(p,'newName').fill(custom);
  await submit(p);
  await closed(p);
  await act(p,'add-money').click();
  await layout(p,'cash');
  assert.equal(await p.evaluate(()=>document.activeElement.name),'amount');
  await p.keyboard.type('25.99-1.09');
  await p.keyboard.press('=');
  assert.equal(await input(p,'amount').inputValue(),'24.90');
  await p.getByRole('button',{name:custom}).click();
  assert.equal(await sheet(p).locator('.selected-category').innerText(),'已选分类 · '+custom);
  await input(p,'amount').focus();
  await p.keyboard.press('Enter');
  await closed(p);
  const data = await state(p);
  assert.equal(data.money[0].amount,24.9);
  assert.equal(data.money[0].category,data.categories.at(-1).id);
  await act(p,'add-money').click();
  await p.keyboard.type('2+4');
  await p.keyboard.press('Enter');
  await closed(p);
  assert.equal((await state(p)).money[1].amount,6);
  await p.context().close();
  console.log('✓ 物理键盘录入、等号与回车提交、长名称自定义分类');
}

(async()=>{
  const site = await serve();
  url = site.url;
  const browser = await chromium.launch({
    executablePath:process.env.CHROMIUM_EXECUTABLE_PATH, headless:true, args:['--disable-gpu']
  });
  const group = process.argv[2];
  try {
    console.log('Chromium',browser.version());
    if (!group || group==='agenda') await agenda(browser);
    for (const spec of [[393,852,'light'],[320,568,'dark'],[360,800,'light'],[1366,900,'dark']]) {
      if (!group || group==='timer') await timer(browser,...spec);
      if (!group || group==='payments') await payments(browser,...spec);
    }
    if (!group || group==='midnight') await midnight(browser);
    if (!group || group==='keyboard') await keyboard(browser);
    assert.deepEqual(errors,[]);
    console.log('✓ '+audits+' 次 axe，'+targets+' 个操作目标，0 页面或控制台错误，0 外部请求');
  } finally { site.server.close(); await browser.close(); }
})().catch(error=>{console.error(error,errors);process.exitCode=1;});
