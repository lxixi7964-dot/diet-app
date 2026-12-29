/* 用隔离的 Chromium 配置直接打开交付的单文件。所有副本和记录都是临时的。 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const pack = require('./package-preview.cjs');
const { legacy, key: liveKey, date } = require('./fixture.cjs');
const previewKey = 'dailyRhythm.preview.lightblue.v21';
const pages = ['today','study','health','ledger','review','inventory','calendar','settings','syllabus'];
const result = { controls:0, pages:0, minWidth:Infinity, minHeight:Infinity, optics:[], errors:[], requests:[] };
let browser, url;
const action = (p,name) => p.locator('[data-act="' + name + '"]').first();
const settle = (p) => p.evaluate(async () => {
  await document.fonts.ready;
  await Promise.all(document.getAnimations().filter(a => a.effect?.getTiming().iterations === 1)
    .map(a => a.finished.catch(() => {})));
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
});

async function page(w, h, opts = {}, init = null) {
  const ctx = await browser.newContext({
    viewport:{width:w,height:h}, offline:true, locale:'zh-CN', timezoneId:'Asia/Shanghai',
    isMobile:w<600, hasTouch:w<600, ...opts
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6500);
  p.on('pageerror', e => result.errors.push(e.stack || e.message));
  p.on('console', m => { if (m.type() === 'error') result.errors.push(m.text()); });
  p.on('request', req => {
    if (req.url().split('#')[0] !== url && !req.url().startsWith('blob:')) result.requests.push(req.url().slice(0,100));
  });
  if (init) await init(p);
  await p.goto(url+'#today/2027-01-12');
  await p.waitForSelector('[data-route=today]');
  await settle(p);
  assert.equal(await p.evaluate(() => App.preview.inline && !App.preview.localServer), true);
  return p;
}

const measureControls = 
() => {
  const controls = Array.from((document.querySelector('#sheet[open]') || document).querySelectorAll(
      'a:not(.skip),button,summary,textarea,select,input:not([hidden])'));
  const items = [], issues = [];
  for (const el of controls) {
    if (!el.getClientRects().length || el.closest('details:not([open])>:not(summary)')) continue;
    const target = el.matches('input[type=checkbox],input[type=radio]') ? el.closest('label') || el : el;
    const r = target.getBoundingClientRect();
    const label = (el.getAttribute('aria-label') || el.textContent.trim() || el.name).slice(0,13);
    const width = +(r.width.toFixed(2)), height = +(r.height.toFixed(2));
    if (!width || !height) continue;
    items.push([width,height]);
    if (width < 43.99 || height < 43.99 || r.left < -1 || r.right > innerWidth + 1)
      issues.push([el.className,label, width, height,Math.round(r.left),Math.round(r.right)]);
  }
  return {total:items.length, issues, minW:Math.min(...items.map(t=>t[0])),minH:Math.min(...items.map(t=>t[1]))};
};

async function measure(p, label) {
  await settle(p);
  const dims = await p.evaluate(measureControls);
  assert.deepEqual(dims.issues, [], label);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, label);
  result.controls += dims.total;
  result.pages++;
  result.minWidth = Math.min(result.minWidth, dims.minW);
  result.minHeight = Math.min(result.minHeight, dims.minH);
}

async function route(p, key, d = '2027-01-12') {
  await p.goto(url+'#'+key+'/'+d);
  await p.waitForSelector('[data-route='+key+']');
}

async function layout() {
  for (const [w,h] of [[393,852],[360,800],[320,568],[760,800],[1366,900],[844,390]]) {
    const p = await page(w,h,{ colorScheme:w===360 ? 'dark':'light', reducedMotion:'reduce' });
    for (const key of pages) {
      await route(p,key);
      await measure(p,w+' '+key);
    }
    await route(p,'today');
    for (const item of ['mode','edit-focus','edit-event','add-money','preview-icon']) {
      await action(p,item).click();
      await p.waitForSelector('#sheet[open]');
      await measure(p,w+' '+item);
      await p.keyboard.press('Escape');
      await p.waitForSelector('#sheet[open]',{state:'hidden'});
    }
    if (w >= 760 && h > 450) {
      await action(p,'preview-width').click();
      await settle(p);
      assert.equal((await p.locator('#view').boundingBox()).width,342);
      assert.equal((await p.locator('#tabbar').boundingBox()).width,357);
      for (const key of pages) {
        await route(p,key);
        await measure(p,w+' 手机宽度 '+key);
      }
      await route(p,'today');
      await action(p,'preview-width').click();
      await settle(p);
      assert.ok((await p.locator('#view').boundingBox()).width>600);
    }
    await p.context().close();
  }
  console.log('✓ 直接断网打开、窄栏切换与 44px 触控检查',result.pages,'个页面或弹层',result.controls,'个控件',
    result.minWidth+'×'+result.minHeight);
}


async function storageBoundary() {
  const saved = legacy();
  const known = { [liveKey]:JSON.stringify(saved), [liveKey+'.beforeImport']:'OLD_MARKER_1',
    [liveKey+'.beforeGrowth']:'OLD_MARKER_2', 'some-other-app':'UNRELATED' };
  const p = await page(393,852,{},async p => {
    await p.addInitScript(({known,previewKey}) => {
      const api = Storage.prototype, get = api.getItem, set = api.setItem;
      for (const [key, value] of Object.entries(known)) {
        if (get.call(localStorage, key) === null) set.call(localStorage, key, value);
      }
      const access = [];
      window.checkIsolation = () => ({
        access, values:Object.fromEntries(Object.keys(known).map(k => [k, get.call(localStorage,k)]))
      });
      for (const action of ['getItem','setItem','removeItem','clear']) {
        const original = api[action];
        api[action] = function(...args) {
          if (!String(args[0]).startsWith(previewKey)) access.push([action,args[0]]);
          return original.apply(this,args);
        };
      }
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register = () => { throw Error('Unexpected worker registration'); };
      }
    },{ known,previewKey });
  });
  const safe = async () => assert.deepEqual(await p.evaluate(() => window.checkIsolation()), {access:[],values:known});
  await safe();
  assert.equal(await p.evaluate(() => App.config.STORAGE_KEY),previewKey);
  assert.equal(await p.evaluate(() => Object.keys(App.store.get().journals).length),0);
  assert.equal(await p.locator('#tabbar a').count(),5);
  for (const i of [1,2,3,4,0]) {
    await p.locator('#tabbar a').nth(i).tap();
    await p.waitForSelector('body[data-route='+pages[i]+']');
  }
  await p.locator('.priorities .tick').first().tap();
  await p.locator('.timeline .tick[aria-checked=true]').waitFor();
  await p.locator('[data-act=glass][data-value=clear]').tap();
  await action(p,'toggle-theme').tap();
  await safe();
  await p.reload();
  await p.locator('.priorities .tick[aria-checked=true]').waitFor();
  assert.equal(await p.locator('html').getAttribute('data-glass'),'clear');
  assert.equal(await p.locator('html').getAttribute('data-theme'),'dark');
  await p.getByRole('link',{name:'设置',exact:true}).click();
  for (let t=0;t<2;t++) {
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), action(p,'import').click()]);
    await chooser.setFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
    await p.locator('#sheet[open]').waitFor();
    assert.match(await p.locator('#sheet').innerText(), /确认替换/);
    if (!t) assert.equal(await p.evaluate(() => Object.keys(App.store.get().journals).length),0);
    await p.locator('#sheet button[type=submit]').click();
    await p.waitForSelector('#sheet[open]',{state:'hidden'});
    const state = await p.evaluate(() => App.store.get());
    for (const k of ['purchases','journals','weights','shoppingNotes','dayOverrides','riceChoices','futureField']) {
      assert.deepEqual(state[k],saved[k],k);
    }
    assert.equal(state.checkinPlan[date].meal_breakfast,'low');
    assert.equal(await p.evaluate(() => App.domain.stockOf('egg')),18);
    const facts = await p.evaluate(d => App.insights.facts(d).totals,date);
    assert.equal(facts.expense,8.2);
    assert.equal(facts.missing,1);
    assert.doesNotMatch(await p.evaluate(d => App.insights.reviewText(d,'month',{},true),date),/SYNTHETIC_PRIVATE/);
  }
  const [download] = await Promise.all([p.waitForEvent('download'),action(p,'export').click()]);
  assert.deepEqual(JSON.parse(fs.readFileSync(await download.path(),'utf8')),await p.evaluate(() => App.store.get()));
  await p.locator('[data-state=reset] summary').click();
  await action(p,'reset').click();
  await p.locator('[name=key]').fill('重置');
  await p.locator('#sheet button[type=submit]').click();
  assert.equal(await p.evaluate(() => App.store.get().purchases.length),0);
  await safe();
  await p.context().close();

  // 模拟禁用 Web Storage 的文件查看器，不允许写入其他来源。
  const temp = await page(360,800,{},async p => p.addInitScript(() => {
    Object.defineProperty(window,'localStorage',{get(){ throw new DOMException('disabled','SecurityError'); }});
  }));
  assert.ok(await temp.evaluate(() => App.preview.temporary));
  await temp.locator('.priorities .tick').first().tap();
  assert.equal(await temp.locator('.timeline .tick[aria-checked=true]').count(),1);
  await temp.reload();
  assert.equal(await temp.locator('.timeline .tick[aria-checked=true]').count(),0);
  await temp.context().close();
  console.log('✓ 主键及旧备份零读写，文件导入两次、导出、重置、库存及采购去重、禁用存储');
}

async function interactions() {
  const p = await page(393,852);
  await p.locator('.weekday.selected').focus();
  await p.keyboard.press('ArrowRight');
  await p.waitForURL(/2027-01-13$/);
  await p.waitForFunction(() => document.activeElement.matches('.weekday.selected') && document.activeElement.dataset.date === '2027-01-13');
  await p.keyboard.press('ArrowUp');
  await p.waitForURL(/2027-01-06$/);
  await p.waitForFunction(() => document.querySelector('.mode')?.innerText.includes('在校'));
  await action(p,'mode').focus();
  await p.keyboard.press('Enter');
  await p.waitForSelector('#sheet[open]');
  await settle(p);
  const choice = p.locator('.mode-row [value=school]');
  await choice.focus();
  await p.keyboard.press('ArrowDown');
  assert.ok(await p.locator('.mode-row [value=winter]').isChecked());
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => document.activeElement.matches('.mode'));
  assert.match(await p.locator('.mode').innerText(),/在校/);
  await action(p,'mode').tap();
  await p.locator('.mode-row [value=free]').check();
  await p.locator('#sheet button[type=submit]').tap();
  await p.locator('.empty-focus').first().waitFor();
  await action(p,'mode').tap();
  await p.locator('.mode-row [value=""]').check();
  await p.locator('#sheet button[type=submit]').tap();
  await p.locator('.priorities .tick').first().waitFor();
  const before = await p.locator('.priorities .row-title').allTextContents();
  await action(p,'edit-focus').tap();
  const ids = await p.locator('#sheet select').evaluateAll(list=>list.map(x=>x.value));
  await p.locator('[name=pin0]').selectOption(ids[1]);
  await p.locator('#sheet button[type=submit]').click();
  assert.match(await p.locator('#sheet [role=alert]').innerText(),/只能选一次/);
  await p.locator('[name=pin1]').selectOption(ids[0]);
  await p.locator('#sheet button[type=submit]').tap();
  assert.deepEqual(await p.locator('.priorities .row-title').allTextContents(),[before[1],before[0],before[2]]);
  await settle(p);
  await p.evaluate(() => scrollTo(0,130));
  await settle(p);
  const collapsed = await p.locator('.day-tools h1 span').boundingBox();
  const hit = await action(p,'choose-date').boundingBox();
  assert.ok(collapsed.height<40 && hit.height>=44 && hit.y>=0);
  const link = p.locator('#tabbar a').nth(1);
  const b = await link.boundingBox();
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
  await p.waitForFunction(() => !!document.querySelector('.tab:is(:active,.pressing)'),null,{timeout:1000});
  await p.waitForTimeout(105);
  assert.notEqual(await link.evaluate(a=>getComputedStyle(a).transform),'none');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.waitForSelector('[data-route=study]');
  await settle(p);
  const target = p.locator('.tab').nth(4);
  const rect = await target.boundingBox();
  const point = {x:rect.x+rect.width/2, y:rect.y+rect.height/2};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await p.waitForFunction(() => !!document.querySelector('.tab.pressing'));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point, y:point.y-55}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await p.waitForFunction(() => !document.querySelector('.pressing'));
  assert.equal(await p.locator('body').getAttribute('data-route'),'study');
  await p.context().close();
  console.log('✓ 周键盘移动、弹层焦点恢复、模式取消与切换、重点防重复及换位、日期收拢、触摸按压与释放');
}


async function delta(p, a, b, width) {
  return p.evaluate(async ({ first, second, width }) => {
    const read = async src => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height);
    };
    const [one, two] = await Promise.all([read(first),read(second)]);
    const w = one.width, h = one.height, dpr = w / width, r = h / 2;
    const group = () => ({ total:0, changed:0, peak:0, sum:0 });
    const rim = group(), center = group();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x + .5 - Math.max(r, Math.min(w - r, x + .5));
        const inset = (r - Math.hypot(dx, y + .5 - r)) / dpr;
        const g = inset > 18 ? center : inset >= 1.5 && inset <= 13 ? rim : null;
        if (!g) continue;
        let v = 0;
        const base = (y * w + x) * 4;
        for (let i = base; i < base + 3; i++) v = Math.max(v, Math.abs(one.data[i] - two.data[i]));
        g.total++;
        if (v > 2) g.changed++;
        g.sum += v;
        g.peak = Math.max(g.peak, v);
      }
    }
    for (const g of [rim, center]) {
      g.avg = +(g.sum / g.total).toFixed(3);
      g.pct = +(g.changed * 100 / g.total).toFixed(2);
      delete g.sum;
    }
    return { rim, center };
  }, {first:a.toString('base64'),second:b.toString('base64'), width});
}


async function optics(p, level) {
  const bar = p.locator('#tabbar');
  await p.evaluate(level => { App.preview.glass(level); scrollTo(0, 26); }, level);
  await p.waitForFunction(() => document.querySelector('#tabbar').dataset.optics === 'refraction');
  await p.waitForTimeout(360);
  const clip = await bar.boundingBox();
  const bend = p.locator('#rhythm-optics feDisplacementMap');
  const original = await bend.getAttribute('scale');
  assert.equal(original,level === 'regular' ? '12' : '15');
  async function capture(scale) {
    await bend.evaluate((el, s) => el.setAttribute('scale', s), scale);
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    return p.screenshot({clip});
  }
  // 在真实日程上仅关闭位移，保持模糊、饱和度、阴影和文字完全相同。
  const curved = await capture(original), flat = await capture('0');
  const content = await delta(p, curved, flat, clip.width);
  await p.evaluate(() => {
    const probe = document.createElement('div');
    probe.id = 'optics-probe';
    probe.style.cssText = 'position:fixed;bottom:0;left:0;width:100%;height:140px;z-index:17;pointer-events:none;background:repeating-linear-gradient(0deg,#18243c 0 11px,#fff 11px 22px)';
    document.body.append(probe);
  });
  const plain = await capture('0'), refracted = await capture(original);
  const stripes = await delta(p, plain, refracted, clip.width);
  await p.evaluate(() => document.getElementById('optics-probe').remove());
  return { level, content, stripes };
}


async function opticsCheck() {
  for (const density of [1,2,3]) {
    const p = await page(393,852,{deviceScaleFactor:density});
    for (const level of ['regular','clear']) {
      const test = await optics(p,level);
      result.optics.push({density, ...test});
      for (const measure of [test.content,test.stripes]) {
        assert.ok(measure.rim.changed > 0, '边缘未折射');
        assert.ok(measure.center.pct < 0.25, '中心不应发生整片位移');
      }
      assert.ok(test.stripes.rim.pct > 10, '条纹样本的边缘变化不足');
      console.log('✓ '+density+'× '+level, '真实内容边缘', test.content.rim.pct+'%',
        '中心',test.content.center.changed+'/'+test.content.center.total, '条纹边缘',test.stripes.rim.pct+'%');
    }
    await p.context().close();
  }
}

async function accessibility() {
  const p=await page(393,852);
  const bar=p.locator('nav');
  const current=()=>bar.evaluate(el => [el.dataset.optics,getComputedStyle(el).backdropFilter]);
  const g = level => p.locator('[data-act=glass][data-value="'+level+'"]').tap();
  await g('opaque');
  assert.deepEqual(await current(), ['opaque','none']);
  await g('regular');
  assert.equal((await current())[0],'refraction');
  await p.emulateMedia({contrast:'more'});
  await p.waitForFunction(()=>document.querySelector('#tabbar').dataset.optics==='opaque');
  assert.deepEqual(await current(),['opaque','none']);
  await p.emulateMedia({contrast:'no-preference',reducedMotion:'reduce',forcedColors:'active'});
  await settle(p);
  assert.deepEqual(await current(), ['opaque','none']);
  await p.emulateMedia({reducedMotion:'reduce',forcedColors:'none'});
  await p.evaluate(() => scrollTo(0,175));
  await settle(p);
  assert.equal(await p.locator('.hero').evaluate(el=>el.style.getPropertyValue('--lift')),'0.00px');
  assert.equal(await p.locator('.hero').evaluate(el=>el.style.getPropertyValue('--size-ratio')),'1.000');
  assert.equal(await bar.evaluate(el=>getComputedStyle(el.querySelector('a')).transitionDuration),'0s');
  await p.locator('#tabbar a').nth(2).tap();
  await p.waitForSelector('[data-route=health]');
  assert.equal(await p.locator('#view').evaluate(el=>el.getAnimations().length),0);
  await route(p,'today');
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
  await p.waitForFunction(() => matchMedia('(prefers-reduced-transparency:reduce)').matches);
  await settle(p);
  assert.deepEqual(await current(),['opaque','none']);
  await p.context().close();

  // 这里只模拟缺少增强条件的分支，并没有把 Chromium 当成 Safari。
  for(const variant of ['no-svg','low-memory','other-UA']) {
    const q=await page(360,800,{},async q => q.addInitScript(variant=>{
      if(variant==='no-svg') delete window.SVGFEDisplacementMapElement;
      if(variant==='low-memory') Object.defineProperty(navigator,'deviceMemory',{value:1});
      if(variant==='other-UA') Object.defineProperty(navigator,'userAgent',{value:'Browser without Chromium URL filters'});
    },variant));
    const filter=await q.locator('nav').evaluate(el=>getComputedStyle(el).backdropFilter);
    assert.match(filter,/blur\(/);
    assert.doesNotMatch(filter,/url\(/);
    assert.equal(await q.locator('nav').getAttribute('data-optics'),'blur');
    assert.equal(await q.locator('feImage').count(),0);
    await q.locator('#tabbar a').nth(4).tap();
    await q.waitForSelector('[data-route=review]');
    await q.context().close();
  }
  const safe=await page(393,852);
  await safe.evaluate(()=>{
    const html=document.documentElement;
    html.style.setProperty('--safe-top','47px');
    html.style.setProperty('--safe-bottom','34px');
    window.scrollTo(0,160);
  });
  await settle(safe);
  for (const selector of ['.day-tools h1 button','.gear','.mode']) {
    const r=await safe.locator(selector).boundingBox();
    assert.ok(r.y>=46.9 && r.height>=44,selector);
  }
  const rect=await safe.locator('nav').boundingBox();
  assert.ok(rect.y+rect.height<=852-34);
  await action(safe,'mode').tap();await settle(safe);
  const bottom=await safe.locator('#sheet button[type=submit]').boundingBox();
  assert.ok(bottom.y+bottom.height<=852-34);
  await safe.keyboard.press('Escape');
  await safe.setViewportSize({width:852,height:393});
  await safe.evaluate(()=>{
    const html=document.documentElement;
    html.style.setProperty('--safe-x','47px');
    html.style.setProperty('--safe-top','0px');
    html.style.setProperty('--safe-bottom','21px');
  });
  await settle(safe);
  const safeNav=await safe.locator('nav').boundingBox();
  assert.ok(safeNav.x>=47 && safeNav.x+safeNav.width<=852-47 && safeNav.y+safeNav.height<=393-21);
  await safe.context().close();
  console.log('✓ 安全区模拟、横竖屏、减弱动态/透明度、高对比度、强制色、低内存及无 SVG 降级');
}


async function ratios(p) {
  const nav=p.locator('#tabbar');
  const base=await nav.boundingBox();
  const boxes=await nav.evaluate(el=>{
    const navBox=el.getBoundingClientRect();
    const list=[...el.querySelectorAll('a span,a svg')].map(e=>{
      const b=e.getBoundingClientRect();
      const rgb=getComputedStyle(e).color.match(/\d+/g).slice(0,3).map(Number);
      const role=(e.tagName==='svg'?'icon':'text')+(e.parentElement.matches('[aria-current]')?'Active':'Other');
      return {x:b.left-navBox.left, y:b.top-navBox.top,w:b.width,h:b.height,role,rgb};
    });
    for (const a of el.querySelectorAll('a')) a.style.visibility='hidden';
    return list;
  });
  const blank=await p.screenshot({clip:base});
  await nav.evaluate(el=>{for (const a of el.querySelectorAll('a')) a.style.removeProperty('visibility')});
  return await p.evaluate(async({boxes,image,width})=>{
    const img = new Image();
    img.src='data:image/png;base64,'+image;
    await img.decode();
    const c=document.createElement('canvas'); c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
    const data=ctx.getImageData(0,0,c.width,c.height).data;
    const scale=img.width/width;
    function L(x) {
      const [r,g,b]=[...x].map(v=>v/255).map(t=>t<=.04045 ? t/12.92 : Math.pow((t+.055)/1.055,2.4));
      return .2126*r+.7152*g+.0722*b;
    }
    const summary={};
    for (const a of boxes) {
      const color=L(a.rgb);
      let worst=21;
      for(let y=Math.round(a.y*scale);y<Math.round((a.y+a.h)*scale);y++)
      for(let x=Math.round(a.x*scale);x<Math.round((a.x+a.w)*scale);x++){
        const i=(y*c.width+x)*4;
        const bg=L(data.subarray(i,i+3));
        worst=Math.min(worst,(Math.max(bg,color)+.05)/(Math.min(bg,color)+.05));
      }
      summary[a.role]=Math.min(summary[a.role]||21,+worst.toFixed(2));
    }
    return summary;
  },{boxes,image:blank.toString('base64'),width:base.width});
}

async function labels() {
  // 隐藏前景后擷取同一位置的真实背景，在图标及标签包围盒内计算相对亮度。
  // 仅为这些画面的采样，与 axe 结构检查互补。不会在预览应用中改变内容。
  result.labels=[];
  for (const colorScheme of ['light','dark']) {
    const p=await page(393,852,{colorScheme,reducedMotion:'reduce'});
    for(const level of ['regular','clear']) {
      await p.evaluate(level=>App.preview.glass(level),level);
      const low={};
      let frames=0;
      for (const key of ['today','study','health','ledger','review','inventory','calendar','settings','syllabus']) {
        await route(p,key);
        const max=await p.evaluate(()=>document.documentElement.scrollHeight-innerHeight);
        const offsets=new Set([0,Math.round(max*.5),Math.round(max*.78),max]);
        if (key==='today') for(const y of [26,110,132,232,348]) offsets.add(y);
        if (key==='inventory') offsets.add(754);
        for(const y of offsets) {
          await p.evaluate(y=>scrollTo(0,y),y);
          await settle(p);
          const sample=await ratios(p);
          Object.entries(sample).forEach(([k,v])=>low[k]=Math.min(low[k]||21,v));
          for(const [k,v] of Object.entries(sample)) {
            assert.ok(v >= (k.startsWith('text')?4.5:3), [key,y,level,colorScheme,k,v].join(' '));
          }
          frames++;
        }
      }
      result.labels.push({colorScheme,level,frames,low});
      console.log('✓ 标签与图标实际背景采样',colorScheme,level,frames,JSON.stringify(low));
    }
    await p.context().close();
  }
}


async function largeText() {
  let checks=0;
  for (const [w,h] of [[320,568],[360,800],[393,852]]) {
    const p=await page(w,h,{reducedMotion:'reduce'});
    for(const size of [125,150,175,200]) {
      await p.evaluate(s=>{document.documentElement.style.fontSize=s+'%';},size);
      for (const key of pages) {
        await route(p,key,'2027-12-31');
        await settle(p);
        const problem=await p.evaluate(() => {
          if(document.documentElement.scrollWidth > innerWidth + 1) return '横向溢出';
          const title=document.querySelector('.day-tools h1 button, .lead h1')?.getBoundingClientRect();
          const btn=document.querySelector('.mode, .top-actions')?.getBoundingClientRect();
          if(title && btn && title.right>btn.left+.5 && title.bottom>btn.top+.5 && btn.bottom>title.top+.5) {
            return '日期或标题挡住右侧按钮';
          }
          return '';
        });
        assert.equal(problem,'',w+'px '+size+'% '+key+' '+problem);
        checks++;
        if (key==='today' && size===200) {
          await action(p,'mode').tap();
          await p.locator('.mode-row [value=free]').check();
          await p.keyboard.press('Escape');
          await p.waitForFunction(()=>document.activeElement.matches('.mode'));
          await action(p,'choose-date').tap();
          await p.locator('#sheet [type=date]').waitFor();
          await p.keyboard.press('Escape');
        }
      }
    }
    await p.context().close();
  }
  result.zoom=checks;
  console.log('✓ 125% 至 200% 大字号、标题与右侧操作防重叠',checks,'组');
}


async function scrollTiming() {
  result.scroll=[];
  for (const level of ['regular','clear','opaque']) {
    const p=await page(393,852,{deviceScaleFactor:2});
    await p.evaluate(level=>App.preview.glass(level),level);
    await settle(p);
    const sample=await p.evaluate(async () => {
      const duration=[],long=[],source=document.querySelector('feImage');
      let changes=0;
      const observer=new MutationObserver(list=>{changes+=list.length;});
      if (source) observer.observe(source,{attributeFilter:['href','width','height']});
      const stalls='PerformanceObserver' in window && PerformanceObserver.supportedEntryTypes.includes('longtask') ?
        new PerformanceObserver(list=>long.push(...list.getEntries().map(x=>x.duration))) : null;
      stalls?.observe({entryTypes:['longtask']});
      const range=document.documentElement.scrollHeight-innerHeight;
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      let previous = await frame();
      let most=0;
      for(let n=1;n<=120;n++) {
        scrollTo(0, range*(.5-.5*Math.cos(Math.PI*2*n/120)));
        const stamp=await frame();
        most=Math.max(most,scrollY);
        duration.push(stamp-previous);previous=stamp;
      }
      observer.disconnect();stalls?.disconnect();
      duration.sort((a,b)=>a-b);
      const percentile = q => +duration[Math.ceil(q*duration.length)-1].toFixed(1);
      return {frames:duration.length, scrollPixels:most, median:percentile(.5), p95:percentile(.95),
        over50:duration.filter(t=>t>50).length, longTasks:long.length, mapWrites:changes};
    });
    assert.ok(sample.scrollPixels>200);
    assert.equal(sample.mapWrites,0);
    result.scroll.push({level,...sample});
    console.log('✓ 双倍像素密度往返滚动',level,JSON.stringify(sample));
    await p.context().close();
  }
}


async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'dr-proof-'));
  try {
    const filename = process.argv[2] ? path.resolve(process.argv[2]) : path.join(tmp,'preview.html');
    if (!process.argv[2]) pack(filename);
    else {
      const check = path.join(tmp,'check.html');
      pack(check);
      assert.ok(fs.readFileSync(filename).equals(fs.readFileSync(check)), '交付文件与当前源代码不一致');
    }
    url=pathToFileURL(filename).href;
    browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--disable-gpu']});
    result.browser=browser.version();
    console.log('Chromium',result.browser);
    const tests = {layout, storageBoundary, interactions, opticsCheck, accessibility, largeText, labels, scrollTiming};
    for (const [name,run] of Object.entries(tests)) {
      if (!process.argv[3] || process.argv[3]===name) await run();
    }
    assert.deepEqual(result.errors,[]);
    assert.deepEqual(result.requests,[]);
    console.log('✓ 本地文件 0 外部请求，0 页面错误，0 控制台错误');
    if (process.env.PREVIEW_METRICS) fs.writeFileSync(process.env.PREVIEW_METRICS, JSON.stringify(result,null,2)+'\n');
  } finally {
    await browser?.close();
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
main().catch(e => {console.error(e, result.errors);process.exitCode=1;});
