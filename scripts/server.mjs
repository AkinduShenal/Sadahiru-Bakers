import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {handleApi} from '../src/api.mjs';
import {localDB} from './local-db.mjs';
const root=new URL('../',import.meta.url);const dataDirectory=process.env.BAKERY_DATA_DIR||new URL('.data/',root).pathname;await mkdir(dataDirectory,{recursive:true});
const db=localDB(resolve(dataDirectory,'bakery.sqlite'));
const files={'/':['public/index.html','text/html; charset=utf-8'],'/app.js':['public/app.js','text/javascript; charset=utf-8'],'/styles.css':['public/styles.css','text/css; charset=utf-8'],'/domain.mjs':['src/domain.mjs','text/javascript'],'/seed.mjs':['src/seed.mjs','text/javascript']};
const server=createServer(async(req,res)=>{
  try{const url=new URL(req.url,`http://${req.headers.host}`);let result;
    if(url.pathname.startsWith('/api/')){const chunks=[];let length=0;for await(const chunk of req){length+=chunk.length;if(length>60000){res.writeHead(413);res.end('Record too large');return;}chunks.push(chunk);}const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})});result=await handleApi(request,{DB:db,LOCAL_DEV:true});}
    else if(files[url.pathname]){const [file,type]=files[url.pathname];result=new Response(await readFile(new URL(file,root)),{headers:{'Content-Type':type,'Cache-Control':'no-store'}});}
    else result=new Response('Not found',{status:404});
    res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
  }catch(e){console.error(e);res.writeHead(500);res.end('Server error');}
});
server.listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log(`Sadahiru Bakers: http://127.0.0.1:${server.address().port}`));
for(const sig of ['SIGTERM','SIGINT'])process.on(sig,()=>server.close(()=>{db.sqlite.close();process.exit(0);}));
