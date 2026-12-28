// Shows the page in a browser, with a pretend PC behind it. For development only.
//   npm start                      on this computer and on every network it is in
//   HOST=127.0.0.1 PORT=5180 npm start
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, sep } from 'node:path';

const WEB = join(import.meta.dirname, '../web');
const APK = join(import.meta.dirname, '../dist/ok-mobile-dev.apk');
const port = Number(process.env.PORT) || 5180;
const host = process.env.HOST;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.apk': 'application/vnd.android.package-archive'
};

const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = path === '/ok-mobile-dev.apk' ? APK : join(WEB, path.endsWith('/') ? `${path}index.html` : path);
    const type = TYPES[extname(file)];
    if (!type || (file !== APK && !file.startsWith(WEB + sep))) throw new Error('not served');
    const body = await readFile(file);
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('没有这个文件');
  }
});

server.listen(port, host, () => {
  console.log(host ? '只能通过这个地址打开：' : `这台电脑上打开：http://localhost:${port}\n手机和电脑在同一个网络时，用浏览器打开对应网络那一行的地址：`);
  for (const [name, addresses] of Object.entries(networkInterfaces())) {
    for (const a of addresses) if (a.family === 'IPv4' && (host ? a.address === host : !a.internal)) console.log(`  ${name}：http://${a.address}:${port}`);
  }
  if (existsSync(APK)) console.log('要下载开发版 App，在地址后面加上 /ok-mobile-dev.apk');
});
