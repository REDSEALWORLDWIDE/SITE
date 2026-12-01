'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);
const backend = new URL(process.env.OPTUM_BACKEND || 'http://127.0.0.1:5026');
const MIME = {
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8',
  '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ico':'image/x-icon',
  '.webp':'image/webp','.json':'application/json; charset=utf-8','.woff':'font/woff','.woff2':'font/woff2'
};
const routes = new Map([
  ['/','app/page.html'],['/home','app/home/page.html'],['/games','app/games/page.html'],['/catalog','app/catalog/page.html'],
  ['/develop','app/develop/page.html'],['/download','app/download/page.html'],['/settings','app/settings/page.html'],
  ['/avatar','app/avatar/page.html'],['/404','app/not-found.html'],['/not-found','app/not-found.html']
]);
const backendGameEndpoints = new Set(['list-json','default-sorts','moreresultsuncached-json','list-users-games-json']);

function send(res,status,body,headers={}) {
  res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store',...headers});
  res.end(body);
}
function staticFile(res,filePath,headOnly=false) {
  const ext=path.extname(filePath).toLowerCase();
  const contentType=MIME[ext]||'application/octet-stream';
  fs.stat(filePath,(err,stat)=>{
    if(err||!stat.isFile()) return send(res,404,'Not found');
    res.writeHead(200,{'Content-Type':contentType,'Content-Length':stat.size,'Cache-Control':ext==='.html'?'no-cache':'public, max-age=3600'});
    if(headOnly) return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}
function proxy(req,res) {
  const options={
    protocol:backend.protocol,hostname:backend.hostname,port:backend.port||80,
    method:req.method,path:req.url,
    headers:{...req.headers,host:backend.host}
  };
  const transport=backend.protocol==='https:'?https:http;
  const upstream=transport.request(options,upstreamRes=>{
    res.writeHead(upstreamRes.statusCode||502,upstreamRes.headers);
    upstreamRes.pipe(res);
  });
  upstream.on('error',()=>send(res,502,'Backend unavailable. Start the Optum backend on '+backend.host+'.'));
  req.pipe(upstream);
}

http.createServer((req,res)=>{
  if(!['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'].includes(req.method)) return send(res,405,'Method not allowed');
  const url=new URL(req.url,'http://localhost');
  let pathname;
  try { pathname=decodeURIComponent(url.pathname); } catch { return send(res,400,'Bad request'); }
  if(routes.has(pathname)) return staticFile(res,path.join(ROOT,routes.get(pathname)),req.method==='HEAD');
  if(/^\/games\/[^/]+\/?$/.test(pathname) && !backendGameEndpoints.has(pathname.split('/')[2]))
    return staticFile(res,path.join(ROOT,'app','games','[id]','page.html'),req.method==='HEAD');
  if(/^\/users\/[^/]+\/?$/.test(pathname))
    return staticFile(res,path.join(ROOT,'app','users','[id]','page.html'),req.method==='HEAD');
  if(pathname==='/favicon.ico') {
    const icon=path.join(ROOT,'favicon.ico');
    if(fs.existsSync(icon)) return staticFile(res,icon,req.method==='HEAD');
  }
  // Public assets and CSS/JS are served from this HTML root; all other paths belong to ASP.NET.
  const candidate=path.resolve(ROOT,'.'+pathname);
  if(candidate.startsWith(ROOT+path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile() && ['GET','HEAD'].includes(req.method))
    return staticFile(res,candidate,req.method==='HEAD');
  return proxy(req,res);
}).listen(PORT,()=>{
  console.log(`Optum HTML frontend: http://localhost:${PORT}`);
  console.log(`Backend proxy target: ${backend.origin}`);
});
