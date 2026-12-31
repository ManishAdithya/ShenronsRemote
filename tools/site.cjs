// Temporary home Wi-Fi preview. Serve only these public assets, never the checkout.
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const ip = process.argv[2] || '127.0.0.1'
if(!/^(127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(ip)) throw Error('Use a private IPv4 address')
const files = new Map(Object.entries({
  '/index.html':'text/html; charset=utf-8','/channels.html':'text/html; charset=utf-8','/style.css':'text/css','/motion.js':'text/javascript',
  '/assets/logo.webp':'image/webp','/assets/poster.webp':'image/webp','/assets/dragon.webp':'image/webp','/assets/dragon-map.webp':'image/webp','/assets/fonts/hanken-grotesk.woff2':'font/woff2',
  '/assets/screens/remote.webp':'image/webp','/assets/screens/keyboard.webp':'image/webp',
  '/assets/screens/cast.webp':'image/webp','/assets/screens/saved.webp':'image/webp','/assets/screens/channels.webp':'image/webp',
  '/ShenronsRemote-2.4.apk':'application/vnd.android.package-archive'
}))
const server=http.createServer((req,res)=>{
  const url=req.url==='/'?'/index.html':req.url
  const file=path.join(__dirname,'../site',url)
  if(!files.has(url)||!['GET','HEAD'].includes(req.method)||!fs.existsSync(file)||
    !req.socket.remoteAddress.startsWith(ip.slice(0,ip.lastIndexOf('.')+1))){
    res.writeHead(404);return res.end()
  }
  if(url.endsWith('.apk'))res.setHeader('Content-Disposition','attachment; filename="'+path.basename(url)+'"')
  res.writeHead(200,{'Content-Type':files.get(url),'Content-Length':fs.statSync(file).size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
  if(req.method==='HEAD')return res.end()
  fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res)
})
server.listen(8772,ip,()=>console.log('Preview at http://'+ip+':8772'))
setTimeout(()=>server.close(),3600000).unref()
