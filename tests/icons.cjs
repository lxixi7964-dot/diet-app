/* 从未裁角的 SVG 直接栅格化，保留 iOS 由系统裁切的方形底图。 */
const { chromium } = require('playwright');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const icons = path.resolve(__dirname, '../icons');
(async () => {
  const browser = await chromium.launch({ headless:true, executablePath:process.env.CHROMIUM_EXECUTABLE_PATH });
  try {
    const page = await browser.newPage();
    const svg = readFileSync(path.join(icons,'icon.svg'), 'utf8').trim();
    for (const [name,size] of [['icon-192',192],['icon-512',512],['touch-180',180],['maskable-512',512]]) {
      const masked = name.startsWith('maskable');
      const source = masked ? svg.replace('id="shoots"', 'id="shoots" transform="translate(256 256) scale(.865) translate(-256 -256)"') : svg;
      const url = 'data:image/svg+xml;base64,' + Buffer.from(source).toString('base64');
      const png = await page.evaluate(async ({url,size}) => {
        const img = new Image(); img.src = url; await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d', {alpha:false});
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img,0,0,size,size);
        return canvas.toDataURL('image/png').split(',')[1];
      },{url,size});
      const buf=Buffer.from(png,'base64');
      assert.equal(buf.readUInt32BE(16),size);
      assert.equal(buf.readUInt32BE(20),size);
      writeFileSync(path.join(icons,name+'.png'),buf);
      console.log(name,size,buf.length);
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
