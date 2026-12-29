/* 从真实旧站及其缓存进入新版。仅在本机隔离浏览器中操作合成数据。 */
'use strict';
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const serve = require('./serve.cjs');
const { legacy, key, date } = require('./fixture.cjs');
const base = '9e134941105d1cc40c3b063e46cf0879919cb890';
const cwd = process.argv[2] || path.resolve(__dirname,'..');
const git = (...args) => execFileSync('git',args,{cwd});
const files = new Map(git('ls-tree','-r','--name-only',base).toString().trim().split('\n')
  .map(name => [name,git('show',base+':'+name)]));
const oldKey = 'diet-app-v10-restart-20261228';
const version = require('../package.json').version;
const types = {html:'text/html',js:'text/javascript',json:'application/json',svg:'image/svg+xml',css:'text/css'};
const stock = p => p.evaluate(()=>Object.fromEntries(App.config.itemsOrder.map(id=>[id,App.domain.stockOf(id)])));
const raw = p => p.evaluate(k=>localStorage.getItem(k),key);

async function journey(browser, width) {
  let old = true;
  const {url,server} = await serve(0,(uri,res)=>{
    if(uri==='/control'){
      res.writeHead(200,{'Content-Type':'text/html'});
      res.end('<!doctype html><link rel="icon" href="data:,"><title>Test</title>');
      return true;
    }
    if(!old || !uri.startsWith('/diet-app/'))return false;
    const name=uri.slice('/diet-app/'.length)||'index.html';
    if(!files.has(name))return false;
    res.writeHead(200,{'Content-Type':types[name.split('.').pop()],'Cache-Control':'no-store'});
    res.end(files.get(name));
    return true;
  });
  const context=await browser.newContext({viewport:{width,height:width<600?852:900},
    isMobile:width<600,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',reducedMotion:'reduce'});
  context.setDefaultTimeout(12000);
  const errors=[];
  try {
    const control = await context.newPage();
    await control.goto(new URL('/control',url).href);
    const seed = legacy();
    const before = JSON.stringify(seed,null,2);
    await control.evaluate(([key,before])=>{
      localStorage.setItem(key,before);
      localStorage.setItem('dailyRhythm.preview.lightblue.v22','SYNTHETIC_PREVIEW');
    },[key,before]);
    const p = await context.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    p.on('request',r=>{
      if(!r.url().startsWith(url) && !r.url().startsWith('blob:'))errors.push('unexpected origin');
    });
    await p.clock.setFixedTime(new Date('2026-12-29T08:30:00Z'));
    await p.goto(url);
    await p.locator('.brand-name').waitFor();
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const previous=await stock(p);
    assert.equal(await raw(p),before);
    await p.evaluate(async oldKey=>{
      const legacy=await caches.open(oldKey);
      await legacy.put('/another-project/original',new Response('KEEP'));
      await caches.open('unrelated-app');
    },oldKey);
    old=false;
    const target = url+'?v='+version;
    const res=await p.goto(target);
    assert.equal(res.status(),200);
    await p.locator('body[data-route=recovery]').waitFor();
    assert.equal(await p.evaluate(()=>App.config.STORAGE_KEY),key);
    assert.equal(await raw(p),before);
    assert.equal(await p.locator('[name=application-version]').getAttribute('content'),version);
    const [download]=await Promise.all([p.waitForEvent('download'),p.locator('[data-act=raw-backup]').tap()]);
    assert.equal(fs.readFileSync(await download.path(),'utf8'),before);
    const unit=await control.waitForFunction(async scope=>{
      const reg=await navigator.serviceWorker.getRegistration(scope);
      return reg?.waiting?.state==='installed' && {reg,worker:reg.waiting};
    },url);
    await p.locator('[data-act=upgrade]').tap();
    await p.locator('body[data-route=today]').waitFor();
    const after=JSON.parse(await raw(p));
    assert.equal(after.schemaVersion,3);
    for(const field of ['stockAnchor','checkins','purchases','journals','weights','shoppingNotes','dayOverrides','riceChoices','futureField']){
      assert.deepEqual(after[field],seed[field],field);
    }
    assert.equal(after.checkinPlan[date].meal_breakfast,'low');
    assert.deepEqual(await stock(p),previous);
    assert.equal(await p.evaluate(()=>App.insights.totals(App.insights.entries()).expense),8.2);
    assert.equal(await p.evaluate(k=>localStorage.getItem(k+'.beforeGrowth'),key),before);
    await p.close();
    await control.waitForFunction(({reg,worker})=>reg.active===worker && worker.state==='activated',unit);
    await unit.dispose();
    assert.deepEqual(await control.evaluate(async (name)=>{
      const cachesNow=await caches.keys();
      const c=await caches.open(name);
      return [(await c.keys()).map(r=>r.url),cachesNow.includes('unrelated-app')];
    },oldKey),[[new URL('/another-project/original',url).href],true]);
    await context.setOffline(true);
    const next=await context.newPage();
    next.on('pageerror',e=>errors.push(e.message));
    next.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await next.clock.setFixedTime(new Date('2026-12-29T08:30:00Z'));
    for(const address of [url,target,url+'index.html#day/'+date]){
      const response=await next.goto(address);
      assert.equal(response.fromServiceWorker(),true);
      const status=address.includes('#day/')?'health':'today';
      await next.locator('body[data-route='+status+']').waitFor();
      assert.deepEqual(await stock(next),previous);
      assert.deepEqual(JSON.parse(await raw(next)),after);
    }
    assert.equal(await next.evaluate(()=>localStorage.getItem('dailyRhythm.preview.lightblue.v22')),'SYNTHETIC_PREVIEW');
    assert.deepEqual(errors,[]);
    console.log('✓',width,'原站打开、已缓存旧站、版本链接、下载与确认、全部库存与采购、旧版书签、断网入口和其他项目隔离');
  }finally{await context.close();server.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--disable-gpu']});
  try{for(const w of [393,1366])await journey(browser,w);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
