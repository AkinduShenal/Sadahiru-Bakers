import {project,validateCommand,assert,DomainError,today} from './domain.mjs';

const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
export function json(value,status=200){return new Response(JSON.stringify(value),{status,headers});}
export async function readEvents(db){const rows=await db.prepare('SELECT seq, id, kind, data, actor, created_at, request_hash FROM events ORDER BY seq').all();return rows.results.map(r=>({...r,data:JSON.parse(r.data)}));}
export async function handleApi(request,env){
  try{
    const user=env.LOCAL_DEV?'Local owner':request.headers.get('oai-authenticated-user-id');
    assert(user,'Sign in with ChatGPT to access your bakery records.',401);
    const url=new URL(request.url);assert(env.DB,'Database is unavailable. No records were saved.',503);
    if(request.method==='GET'&&url.pathname==='/api/state')return json({...project(await readEvents(env.DB)),today:today(),storage:env.LOCAL_DEV?'local':'cloud',user:env.LOCAL_DEV?'Local owner':request.headers.get('oai-authenticated-user-email')||'Owner'});
    if(request.method==='GET'&&url.pathname==='/api/backup')return json({format:'sadahiru-ledger-v1',exportedAt:new Date().toISOString(),events:await readEvents(env.DB)});
    assert(request.method==='POST'&&url.pathname==='/api/commands','Not found.',404);
    assert(request.headers.get('origin')===url.origin,'Request origin does not match this dashboard.',403);
    assert(request.headers.get('content-type')?.startsWith('application/json'),'Send JSON data.',415);
    const raw=await request.text();assert(raw.length<=50000,'Record is too large.',413);let body;try{body=JSON.parse(raw);}catch{throw new DomainError('Invalid JSON record.');}
    assert(typeof body.idempotencyKey==='string'&&/^[a-zA-Z0-9-]{16,80}$/.test(body.idempotencyKey),'Invalid transaction identifier.');
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({kind:body.kind,payload:body.payload})));
    const requestHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    const events=await readEvents(env.DB);const existing=events.find(e=>e.id===body.idempotencyKey);
    if(existing){assert(existing.kind===body.kind&&existing.request_hash===requestHash,'This save attempt already recorded different values. Review the saved record before submitting a new entry.',409);return json({ok:true,duplicate:true,revision:events.at(-1)?.seq||0});}
    const state=project(events);assert(body.revision===state.revision,'Another change was saved. Refresh, review the updated values, and try again.',409);
    const data=validateCommand(state,body.kind,body.payload);
    const result=await env.DB.prepare('INSERT INTO events (id,kind,data,actor,created_at,request_hash) SELECT ?,?,?,?,?,? WHERE COALESCE((SELECT MAX(seq) FROM events),0)=?').bind(body.idempotencyKey,body.kind,JSON.stringify(data),user,new Date().toISOString(),requestHash,body.revision).run();
    assert(result.meta.changes===1,'Another change was saved. Refresh and review before trying again.',409);
    return json({ok:true,revision:body.revision+1},201);
  }catch(e){if(e instanceof DomainError)return json({error:e.message},e.status);console.error('Bakery API failed:',e.message);return json({error:'The record could not be processed. Refresh before retrying; check the activity log to avoid duplicates.'},500);}
}
