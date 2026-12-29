/* 本机预览和验收始终使用 Pages 子路径，不暴露仓库目录或测试文件。 */
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css',
  json: 'application/json', svg: 'image/svg+xml', png: 'image/png' };

function serve(port = 0, override) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (override?.(url.pathname, res)) return;
    const name = url.pathname.slice('/rhythm-preview/'.length) || 'index.html';
    const match = /^(?:(?:css|icons|js|js\/views)\/[\w-]+\.(?:js|css|png|svg)|index\.html|manifest\.json|sw\.js)$/.test(name);
    if (!url.pathname.startsWith('/rhythm-preview/') || !match || !fs.existsSync(path.join(root, name))) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': types[name.split('.').pop()], 'Cache-Control': 'no-cache' });
    fs.createReadStream(path.join(root, name)).pipe(res);
  });
  return new Promise(resolve => {
    server.listen(port, '127.0.0.1', () => resolve({
      server, url: 'http://127.0.0.1:' + server.address().port + '/rhythm-preview/'
    }));
  });
}
if (require.main === module) serve(Number(process.env.PORT || 4173)).then(({ url }) => console.log(url));
module.exports = serve;
