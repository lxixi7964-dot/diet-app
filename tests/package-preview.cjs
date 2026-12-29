/* 用清单内的预览文件打包。没有远程资源、动态加载或持久 Service Worker。 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n');
const sum = (text, encoding = 'hex') => crypto.createHash('sha256').update(text).digest(encoding);

function pack(out) {
  const icon = 'data:image/svg+xml;base64,' + Buffer.from(read('icons/icon.svg')).toString('base64');
  let html = read('index.html')
    .replace('<html lang="zh-CN">', '<html lang="zh-CN" data-standalone-preview>')
    .replace(/^\s*<link rel="(?:manifest|apple-touch-icon)"[^>]*>/gm, '')
    .replace(/^\s*<meta name="apple-mobile-web-app-[^>]*>/gm, '')
    .replace('href="icons/icon.svg"', () => 'href="' + icon + '"');
  const scripts = [];
  const sheets = [];
  html = html.replace(/<link rel="stylesheet" href="(css\/[\w-]+\.css)\?v=[^"]+"([^>]*)>/g, (_, file, attrs) => {
    const css = read(file).replaceAll('url(../icons/icon.svg)', 'url("' + icon + '")');
    assert.doesNotMatch(css, /<\/style|@import|url\((?!["']?(?:#|data:))/i, file);
    sheets.push(file);
    return '<style' + attrs + '>\n' + css + '</style>';
  });
  html = html.replace(/^\s*<script src="(js\/(?:views\/)?[\w-]+\.js)\?v=[^"]+"><\/script>/gm, (_, file) => {
    const source = read(file);
    assert.doesNotMatch(source, /<\/script/i, file);
    scripts.push('/* ' + file + ' */\n' + source);
    return '';
  });
  assert.equal(sheets.length, 6);
  assert.equal(scripts.length, 27);
  assert.doesNotMatch(html, /<script|<link rel="stylesheet"|<link rel="manifest"/i);
  const compiled = '\n' + scripts.join('\n;\n');
  // 只有本文件的脚本能运行。CSS 保留可变的无障碍、导航与图表样式。
  const csp = `default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-${sum(compiled, 'base64')}'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`;
  html = html.replace(/<meta http-equiv="Content-Security-Policy" content="[^"]+">/,
      () => '<meta http-equiv="Content-Security-Policy" content="' + csp + '">')
    .replace('</body>', () => '<script>' + compiled + '</script>\n</body>');
  assert.match(html, /data-standalone-preview/);
  assert.match(html, /script-src 'sha256-/);
  assert.match(html, /dailyRhythm\.preview\.lightblue\.v22/);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  return { name: path.basename(out), bytes: Buffer.byteLength(html), sha256: sum(html) };
}

if (require.main === module) console.log(pack(path.resolve(process.argv[2] || 'Daily-Rhythm-Blue-Preview.html')));
module.exports = pack;
