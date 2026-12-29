/* 在同一浏览器配置下验证旧站离线脚本与两个试用入口。只读已审核的旧版 sw.js。 */
'use strict';
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname,'..');
const baseline = '9e134941105d1cc40c3b063e46cf0879919cb890';
const worker = process.argv[2] ? fs.readFileSync(process.argv[2]) :
  execFileSync('git',['show',baseline+':sw.js'],{cwd:root});
assert.equal(createHash('sha256').update(worker).digest('hex'),
  'e07e77b5d4031972a19960e82e95b5a0bbd42084d1181455c8ee5775330b4c3e');
const versions = ['2.2','2.1'];
const folder = '/diet-app/';
const key = ver => 'dailyRhythm.preview.lightblue.v' + ver.replace('.','');
const address = ver => 'preview/v'+ver+'.html';
const snapshots = new Map(versions.map(ver=>[address(ver),fs.readFileSync(path.join(root,address(ver)))]));
const existing = {
  'dietTrainApp.v2': '{"version":1,"checkins":{},"test":"synthetic-only"}',
  'dietTrainApp.v2.beforeGrowth':'sample-old',
  'dietTrainApp.v2.beforeImport':'sample-backup',
  'dailyRhythm.preview.lightblue':'sample-preview'
};
const outside=[];
const server = http.createServer((req,res)=>{
  const url = new URL(req.url,'http://127.0.0.1');
  const relative = url.pathname.slice(folder.length);
  if (!url.pathname.startsWith(folder)) return res.writeHead(404).end();
  const js = relative.endsWith('.js');
  res.writeHead(200,{'Content-Type':js?'application/javascript':'text/html; charset=utf-8',
    'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});
  if (relative==='sw.js') return res.end(worker);
  if (snapshots.has(relative)) return res.end(snapshots.get(relative));
  // 旧缓存的其他资源仅用空壳，不执行原应用的任何读写。
  res.end(relative===''||relative==='index.html'?
    '<!doctype html><meta charset=utf-8><link rel="icon" href="data:,"><title>Original shell</title>':'');
});
async function test(browser, hasOldWorker, width) {
  const url = 'http://127.0.0.1:'+server.address().port+folder;
  const context=await browser.newContext({viewport:{width,height:width<600?852:900},
    hasTouch:true,isMobile:width<600,locale:'zh-CN',timezoneId:'Asia/Shanghai',reducedMotion:'reduce'});
  const p = await context.newPage();
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>outside.push(e.message));
  p.on('console',m=>{ if(m.type()==='error') outside.push(m.text()); });
  context.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:')) outside.push('unexpected origin');});
  await p.goto(url);
  await p.evaluate(data=>{for(const [k,v] of Object.entries(data)) localStorage.setItem(k,v);},existing);
  if(hasOldWorker) {
    await p.evaluate(async()=>{
      await navigator.serviceWorker.register('./sw.js');
      await navigator.serviceWorker.ready;
    });
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  }
  const check = async ver=>{
    const res=await p.goto(url+address(ver));
    assert.equal(res.status(),200);
    assert.equal(res.fromServiceWorker(),hasOldWorker);
    await p.locator('body[data-route=today]').waitFor();
    assert.equal(await p.evaluate(()=>App.config.STORAGE_KEY),key(ver));
    assert.equal(await p.evaluate(()=>App.preview.inline && !App.preview.localServer),true);
    assert.equal(await p.locator('#tabbar a').count(),5);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    const sources=await p.evaluate(async()=>(await navigator.serviceWorker.getRegistrations()).map(r=>r.scope));
    assert.deepEqual(sources,hasOldWorker?[url]:[]);
    const original=await p.evaluate(list=>Object.fromEntries(list.map(k=>[k,localStorage.getItem(k)])),Object.keys(existing));
    assert.deepEqual(original,existing);
    assert.equal(await p.locator('.preview-info').innerText().then(t=>t.includes('V'+ver)),true);
  };
  const stored=ver=>p.evaluate(k=>localStorage.getItem(k),key(ver));
  const saved={};
  for(const ver of versions) {
    await check(ver);
    assert.equal(await stored(ver),null);
    for(const [idx,slug] of [[1,'study'],[2,'health'],[3,'ledger'],[4,'review'],[0,'today']]){
      await p.locator('#tabbar a').nth(idx).tap();
      await p.locator('body[data-route='+slug+']').waitFor();
      if(slug==='study') assert.equal(await p.locator('[data-act="focus-setup"]').count()>0,ver==='2.2');
    }
    await p.locator('.priorities .tick').first().tap();
    saved[ver]=await stored(ver);
    assert.ok(saved[ver]&&JSON.parse(saved[ver]).days);
    await check(ver);
    assert.equal(await stored(ver),saved[ver]);
    if(hasOldWorker) await p.waitForFunction(async path=>!!await caches.match(path),url+address(ver));
  }
  if(hasOldWorker) await context.setOffline(true);
  for(const ver of versions) {
    await check(ver);
    for(const v of versions)assert.equal(await stored(v),saved[v]);
  }
  await p.goto(url);
  assert.equal(await p.title(),'Original shell');
  assert.equal(await p.evaluate(()=>localStorage.getItem('dietTrainApp.v2')),existing['dietTrainApp.v2']);
  await context.close();
  console.log('✓',width,hasOldWorker?'原版缓存生效，断网重开两个预览，再返回原站':'未安装缓存，两个入口均可直接访问',
    '· 五页导航、试用写入、跨版本隔离、原件和备份未改');
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--disable-gpu']});
    for(const hasOldWorker of [false,true]) for(const width of [393,1366]) await test(browser,hasOldWorker,width);
    assert.deepEqual(outside,[]);
    console.log('✓ 0 页面错误、控制台错误或站外请求');
  }finally{if(browser)await browser.close();server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
