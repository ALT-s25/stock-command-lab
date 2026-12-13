import {spawn} from 'node:child_process';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {handleAI} from '../backend/worker.js';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const port=8766, origin=`http://127.0.0.1:${port}`;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.wasm':'application/wasm','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp'};
http.createServer(async(req,res)=>{
 try{
 if(req.headers.host!==`127.0.0.1:${port}`){res.writeHead(403);return res.end('Invalid host');}
 const url=new URL(req.url,origin);
 if(url.pathname.startsWith('/api/')){
 if(req.headers.origin&&req.headers.origin!==origin){res.writeHead(403);return res.end('Invalid origin');}
 const headers=new Headers(); for(const [k,v] of Object.entries(req.headers))if(v)headers.set(k,String(v));
 headers.set('oai-authenticated-user-id','local-only');
 const abort=new AbortController();res.on('close',()=>{if(!res.writableEnded)abort.abort();});
 const request=new Request(url,{method:req.method,headers,signal:abort.signal,...(!['GET','HEAD'].includes(req.method)?{body:req,duplex:'half'}:{})});
 const response=await handleAI(request,process.env);
 res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()));
 }
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
 const path=resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
 if(!path.startsWith(root.endsWith(sep)?root:root+sep)){res.writeHead(403);return res.end();}
 const bytes=await readFile(path);res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:bytes);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
}).listen(port,'127.0.0.1',()=>{console.log(`Local research app: ${origin}; AI configured: ${!!process.env.DEEPSEEK_API_KEY}`);if(process.env.STOCK_OPEN_BROWSER==='1'&&process.platform==='win32'){const child=spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin],{stdio:'ignore',windowsHide:true});child.on('error',()=>console.log('Open '+origin+' in your browser.'));child.unref();}});
