/* 通过浏览器输入协议派发触摸。测试与应用同样依靠 DOM 事件，不直接调用业务动作。 */
'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const serve = require('./serve.cjs');
let url;
const errors = [];
const button = (p, name) => p.locator('[data-act="'+name+'"]').first();
async function mid(node) {
  const r = await node.boundingBox();
  return { x:r.x+r.width/2, y:r.y+r.height/2 };
}
async function session(browser, width, height, reduced = false) {
  const context = await browser.newContext({ viewport:{width,height}, isMobile:true, hasTouch:true,
    timezoneId:'Asia/Shanghai', locale:'zh-CN', reducedMotion:reduced ? 'reduce':'no-preference' });
  const p = await context.newPage();
  p.setDefaultTimeout(4000);
  await p.clock.setFixedTime(new Date('2026-12-29T08:30:00Z'));
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{ if (m.type()==='error') errors.push(m.text()); });
  p.on('request',r=>{ if (!r.url().startsWith(url) && !r.url().startsWith('blob:')) errors.push('unexpected request'); });
  await p.goto(url+'#today');
  await p.waitForFunction(()=>navigator.serviceWorker.controller!=null);
  await context.setOffline(true);
  await p.locator('.priorities .row-text').first().waitFor();
  const dev = await context.newCDPSession(p);
  const touch = (type,pt) => dev.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:pt?[pt]:[]});
  const swipe = async (node,dx,dy,hold=0,cancel=false) => {
    const pt = await mid(node);
    await touch('Start',pt);
    if (hold) await p.waitForTimeout(hold);
    for (let i=1;i<=9;i++) {
      await touch('Move',{x:pt.x+dx*i/9,y:pt.y+dy*i/9});
      await p.waitForTimeout(12);
    }
    await touch(cancel?'Cancel':'End');
    await p.waitForTimeout(375);
  };
  const checkWidth = async () => assert.ok(await p.evaluate(() => {
    const b = document.querySelector('nav').getBoundingClientRect();
    return document.documentElement.scrollWidth<=innerWidth && b.bottom<=innerHeight && b.left>0 && b.right<=innerWidth;
  }));
  return { context, p, swipe, checkWidth };
}

async function gestureSuite(browser, width, height) {
  const { context, p, swipe, checkWidth } = await session(browser,width,height);
  const names = () => p.locator('.priorities .row-title').allTextContents();
  const original = await names();
  const first = p.locator('.focus .row-text').first();
  const dialog = p.locator('dialog[open]');
  const nav = p.locator('nav a');
  await swipe(first,-99,0,0,true);
  assert.equal(await p.locator('.swipe-tools').count(),0);
  await swipe(first,-104,2);
  await checkWidth();
  const tools=p.locator('.swipe-tools');
  assert.deepEqual(await tools.locator('button').allTextContents().then(a=>a.map(s=>s.trim())),['编辑','延期','跳过']);
  assert.ok(await tools.locator('button').evaluateAll(bs=>bs.every(b=>{
    const r=b.getBoundingClientRect();
    return r.width>=44 && r.height>=44 && b.contains(document.elementFromPoint(r.left+22,r.top+22));
  })));
  await tools.getByRole('button',{name:'延期'}).tap();
  await dialog.waitFor();
  await p.waitForTimeout(360);
  assert.match(await dialog.innerText(),/延期到哪天/);
  await swipe(dialog.locator('.sheet-head'),0,104);
  assert.equal(await dialog.count(),0);
  assert.deepEqual(await names(),original);
  await swipe(first,0,86,500,true);
  assert.deepEqual(await names(),original);
  await swipe(first,0,88,500);
  assert.deepEqual(await names(),[original[1],original[2],original[0]]);
  assert.equal(await p.locator('.focus.done').count(),0);
  await p.reload();
  await first.waitFor();
  assert.deepEqual(await names(),[original[1],original[2],original[0]]);
  await first.tap();
  await dialog.waitFor();
  await p.waitForTimeout(390);
  await dialog.locator('[name=title]').fill('SYNTHETIC DRAFT');
  await swipe(dialog.locator('.sheet-head'),0,125);
  assert.equal(await dialog.locator('[name=title]').inputValue(),'SYNTHETIC DRAFT');
  await dialog.getByRole('button',{name:'取消'}).tap();
  await dialog.waitFor({state:'hidden'});
  assert.equal((await names())[0],original[1]);
  await p.waitForTimeout(260);
  await p.locator('.gear').tap();
  await p.locator('body[data-route=settings]').waitFor();
  assert.ok(await p.locator('nav .selection').isHidden());
  await nav.first().tap();
  await p.waitForTimeout(350);
  const strip = p.locator('.week-strip');
  await swipe(strip,-85,0);
  await p.waitForURL(/2026-12-30$/);
  await swipe(strip,85,0);
  await p.waitForURL(/#today$/);
  const persistent = await nav.first().elementHandle();
  const delta = (await mid(nav.nth(3))).x - (await mid(nav.first())).x;
  await swipe(nav.first(),delta,0,0,true);
  assert.equal(await p.locator('body').getAttribute('data-route'),'today');
  await swipe(nav.first(),delta,0);
  assert.equal(await p.locator('body').getAttribute('data-route'),'ledger');
  assert.ok(await persistent.evaluate(node=>node===document.querySelector('nav a')));
  assert.equal(await nav.nth(3).getAttribute('aria-current'),'page');
  await nav.nth(3).focus();
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Enter');
  await p.locator('body[data-route=review]').waitFor();
  await nav.first().tap();
  await p.waitForTimeout(310);
  await checkWidth();
  await swipe(first,0,-96);
  assert.ok(await p.evaluate(()=>scrollY>15));
  assert.equal(await dialog.count(),0);
  assert.equal(await p.locator('.focus.done').count(),0);
  await p.evaluate(()=>window.scrollTo(0,0));
  await p.waitForTimeout(230);
  for(let i=0;i<3;i++) await p.locator('.priorities .tick').nth(i).tap();
  assert.match(await p.locator('#toast').textContent(),/三件要事/);
  assert.equal(await p.locator('.priorities .done').count(),3);
  await button(p,'mode').tap();
  await p.waitForTimeout(360);
  assert.equal(await dialog.getAttribute('data-layout'),height>700?'menu':'sheet');
  if (height > 700) {
    const mode = dialog.locator('input[value=winter]');
    await mode.check();
    await p.setViewportSize({width:height, height:width});
    await p.locator('dialog[open][data-layout=sheet]').waitFor();
    assert.equal(await mode.isChecked(),true);
    const submit = dialog.locator('[type=submit]');
    assert.ok(await submit.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
    await p.setViewportSize({width, height});
    await p.locator('dialog[open][data-layout=menu]').waitFor();
    assert.equal(await mode.isChecked(),true);
  }
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  await checkWidth();
  await context.close();
  console.log('✓ '+width+' × '+height+' · 触摸左滑、手势取消、长按排序、竖向滚动、草稿保护、日期切换、常驻底栏、键盘、完成反馈和模式菜单（含横竖切换）');
}

(async()=>{
  const site = await serve();
  url = site.url;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--disable-gpu']});
  try {
    for (const [w,h] of [[393,852],[320,568],[360,800]]) await gestureSuite(browser,w,h);
    const health=await session(browser,393,852);
    await health.p.locator('nav a').nth(2).tap();
    await health.p.locator('body[data-route=health]').waitFor();
    await health.p.waitForTimeout(300);
    const marks=health.p.locator('[data-act=check-health]');
    assert.ok(await marks.count()>1);
    await health.p.evaluate(()=>{
      window.healthEffects=[];
      const original=Element.prototype.animate;
      Element.prototype.animate=function(...args){
        const task=this.closest('[data-act=check-health]');
        if (task) window.healthEffects.push(task.dataset.task);
        return original.apply(this,args);
      };
    });
    const marked=await marks.first().getAttribute('data-task');
    await marks.first().tap();
    await health.p.waitForFunction(()=>window.healthEffects.length>0);
    assert.deepEqual(await health.p.evaluate(()=>[...new Set(window.healthEffects)]),[marked]);
    await health.context.close();
    console.log('✓ 健康打卡反馈只作用于被勾选的餐次');
    const {context,p,swipe}=await session(browser,393,852,true);
    await swipe(p.locator('.week-strip'),-90,0);
    assert.ok(p.url().endsWith('2026-12-30'));
    await p.locator('.priorities .tick').first().tap();
    assert.equal(await p.evaluate(()=>document.getAnimations().length),0);
    await context.close();
    assert.deepEqual(errors,[]);
    console.log('✓ 减少动态下手势可用，0 页面错误，0 外部请求');
  } finally { site.server.close(); await browser.close(); }
})().catch(e=>{console.error(e,errors);process.exitCode=1;});
