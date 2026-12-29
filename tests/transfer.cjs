/* 从 V2.1 的设置下载真实的 JSON，交给 V2.2 的文件选择器。仅使用合成数据。 */
'use strict';
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { legacy, date } = require('./fixture.cjs');
const files = process.argv.slice(2).map(f=>pathToFileURL(resolve(f)).href);
assert.equal(files.length,2,'依次提供 V2.1 和 V2.2 单文件');
const keys = ['dailyRhythm.preview.lightblue.v21','dailyRhythm.preview.lightblue.v22'];
const errors = [];
const act = name => '[data-act="'+name+'"]';
const route = (p,name) => p.locator('body[data-route='+name+']').waitFor();
const open = (p,name) => p.locator(act(name)).first().tap();
const current = (p,i) => p.evaluate(key=>JSON.parse(localStorage.getItem(key)),keys[i]);
const sheet = p => p.locator('dialog[open]');
async function confirm(p) {
  await sheet(p).locator('[type=submit]').tap();
  await sheet(p).waitFor({state:'hidden'});
}
async function upload(p,buffer) {
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'),open(p,'import')]);
  await chooser.setFiles({name:'synthetic.json',mimeType:'application/json',buffer});
  await sheet(p).waitFor();
  assert.match(await sheet(p).innerText(),/确认替换/);
}
async function download(p,action) {
  const [file]=await Promise.all([p.waitForEvent('download'),action()]);
  return fs.readFileSync(await file.path());
}
async function go(p,url) {
  await p.goto(url+'#settings');
  await route(p,'settings');
  assert.equal(await p.evaluate(()=>App.preview.inline),true);
}
async function nav(p,idx,slug) {
  await p.locator('#tabbar a').nth(idx).tap();
  await route(p,slug);
}
async function settings(p) {
  await p.getByRole('link',{name:'设置',exact:true}).tap();
  await route(p,'settings');
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--disable-gpu']});
  try {
    const ctx=await browser.newContext({viewport:{width:393,height:852},hasTouch:true,isMobile:true,
      locale:'zh-CN',timezoneId:'Asia/Shanghai',offline:true,reducedMotion:'reduce'});
    const p=await ctx.newPage();
    p.setDefaultTimeout(5000);
    p.on('console',m=>{ if (m.type()==='error') errors.push(m.text()); });
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',req=>{
      if (!req.url().startsWith('blob:') && !files.includes(req.url().split('#')[0])) errors.push('外部请求');
    });
    await p.clock.setFixedTime(new Date('2026-12-29T08:30:00Z'));
    await go(p,files[0]);
    await upload(p,Buffer.from(JSON.stringify(legacy())));
    await confirm(p);
    await nav(p,0,'today');
    await p.locator('.priorities .tick').first().tap();
    await open(p,'add-money');
    await sheet(p).locator('[name=amount]').fill('4.30');
    await confirm(p);
    await settings(p);
    const backup=await download(p,()=>open(p,'export'));
    const original=JSON.parse(backup);
    assert.deepEqual(await current(p,0),original);
    assert.equal(original.money.length,1);
    assert.equal(original.journals[date],legacy().journals[date]);
    assert.equal(original.days['2026-12-29'].events[0].status,'done');
    const stock=await p.evaluate(()=>App.domain.stockOf('egg'));
    assert.equal(stock,18);
    await go(p,files[1]);
    assert.equal(await current(p,1),null);
    await nav(p,1,'study');
    await open(p,'focus-setup');
    await sheet(p).locator('[type=submit]').tap();
    await sheet(p).locator(act('focus-toggle')).tap();
    await sheet(p).locator(act('close')).first().tap();
    await settings(p);
    const before=await current(p,1);
    assert.equal(before.focusSession.since,null);
    await upload(p,backup);
    assert.match(await sheet(p).innerText(),/当前计时/);
    await sheet(p).locator(act('close')).first().tap();
    await sheet(p).waitFor({state:'hidden'});
    assert.deepEqual(await current(p,1),before);
    await upload(p,backup);
    await confirm(p);
    const rollback=await download(p,()=>p.locator('[data-act=download-old][data-key=import]').tap());
    assert.deepEqual(JSON.parse(rollback),before);
    assert.equal((await current(p,1)).focusSession,undefined);
    for (let round=0; round<2; round++) {
      await upload(p,backup);
      await confirm(p);
      assert.deepEqual(await current(p,1),original);
      assert.equal(await p.evaluate(()=>App.domain.stockOf('egg')),18);
      const totals=await p.evaluate(()=>App.insights.totals(App.insights.entries()));
      assert.equal(totals.expense,12.5);
      assert.equal(totals.missing,1);
    }
    await upload(p,rollback);
    assert.match(await sheet(p).innerText(),/待处理的学习计时/);
    await confirm(p);
    assert.deepEqual(await current(p,1),before);
    await go(p,files[0]);
    assert.deepEqual(await current(p,0),original);
    await go(p,files[1]);
    assert.deepEqual(await current(p,1),before);
    assert.deepEqual(errors,[]);
    console.log('✓ 同一离线浏览器内分别打开 V2.1 与 V2.2，记录彼此独立');
    console.log('✓ 从 V2.1 导出并在 V2.2 取消、确认和重复导入，逐字段一致，库存与采购均未重复');
    console.log('✓ 通过设置下载替换前原件并恢复暂停的计时，0 页面或控制台错误，0 外部请求');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error,errors);process.exitCode=1;});
