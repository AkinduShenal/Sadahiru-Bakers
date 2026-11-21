import {test} from 'node:test';
import assert from 'node:assert/strict';
import {project,validateCommand,payRules,commissionForSales,payroll} from '../src/domain.mjs';
import {handleApi,readEvents} from '../src/api.mjs';
import {localDB} from '../scripts/local-db.mjs';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

function fixture(){const events=[];return {get state(){return project(events);},add(kind,payload){const data=validateCommand(project(events),kind,payload),e={seq:events.length+1,id:crypto.randomUUID(),kind,data,actor:'test',created_at:new Date().toISOString()};events.push(e);return e;},employee(changes,id='EMP001'){return this.add('employee',{...this.state.employees.find(e=>e.id===id),...changes});},sale(salesCents,date='2026-01-01',extra={}){return this.add('delivery',{employeeId:'EMP001',date,salesCents,...extra});}};}
const tiers=[{fromCents:2500000,rateBps:500},{fromCents:5000000,rateBps:1000}];

test('old source employees retain original daily / monthly and commission defaults',()=>{
  const s=project([]);assert.equal(payRules(s.employees[0]).basePayMode,'daily');assert.equal(payRules(s.employees[0]).commissionMode,'flat');assert.equal(payRules(s.employees[4]).basePayMode,'monthly');assert.equal(payRules(s.employees[4]).commissionMode,'none');assert.equal(commissionForSales(s.employees[0],3000000).commissionCents,50000);
});
test('delivery monthly basic salary is independent of team role and daily rates',()=>{
  const f=fixture();f.employee({basePayMode:'monthly',salaryCents:9000000});f.add('attendance',{employeeId:'EMP001',date:'2026-01-01',units:2});f.add('attendance',{employeeId:'EMP001',date:'2026-01-02',units:1});assert.equal(payroll(f.state,'EMP001','2026-01-02').baseCents,450000);
});
test('regular employee can use custom daily basic and commission together',()=>{
  const f=fixture();f.employee({basePayMode:'daily',fullDayCents:300000,halfDayCents:175000,halfDayMode:'custom',commissionMode:'flat',commissionBasis:'excess',targetCents:1000000,commissionBps:750},'EMP005');
  f.add('attendance',{employeeId:'EMP005',date:'2026-01-01',units:1});f.add('delivery',{employeeId:'EMP005',date:'2026-01-01',salesCents:2000000});const p=payroll(f.state,'EMP005','2026-01-01');assert.equal(p.baseCents,175000);assert.equal(p.commissionCents,75000);assert.equal(p.netCents,250000);
});
test('commission-only and no-commission policies do not create unintended basic / commission',()=>{
  const f=fixture();f.employee({basePayMode:'none',commissionMode:'flat'});f.add('attendance',{employeeId:'EMP001',date:'2026-01-01',units:2});f.sale(3000000);assert.equal(payroll(f.state,'EMP001','2026-01-01').baseCents,0);assert.equal(payroll(f.state,'EMP001','2026-01-01').netCents,50000);
  f.employee({commissionMode:'none'});assert.equal(f.sale(9999999,'2026-01-02').data.commissionCents,0);
});
test('custom flat percentages include zero, fractional rates and 100 percent',()=>{
  const f=fixture();for(const [rate,expected]of [[0,0],[725,36250],[10000,500000]]){f.employee({commissionBps:rate});assert.equal(f.sale(3000000).data.commissionCents,expected);}
});
test('whole-sales flat rule pays only when target is reached and explicitly includes equality',()=>{
  const f=fixture();f.employee({commissionMode:'flat',commissionBasis:'all',commissionBps:500});assert.equal(f.sale(2499999).data.commissionCents,0);assert.equal(f.sale(2500000).data.commissionCents,125000);assert.equal(f.sale(3000000).data.commissionCents,150000);
});
test('progressive sales bands apply percentages only to their own sales portions',()=>{
  const f=fixture();f.employee({commissionMode:'tiers',commissionBasis:'excess',commissionTiers:tiers});
  for(const [sale,commission]of [[0,0],[2499999,0],[2500000,0],[3000000,25000],[5000000,125000],[6000000,225000]])assert.equal(f.sale(sale).data.commissionCents,commission);
  const d=f.sale(6000000).data;assert.equal(d.commissionBps,null);assert.deepEqual(d.commissionBreakdown.map(b=>[b.eligibleCents,b.rateBps]),[[2500000,500],[1000000,1000]]);
});
test('whole-sales bands use the matching rate on whole sales, including at boundaries',()=>{
  const f=fixture();f.employee({commissionMode:'tiers',commissionBasis:'all',commissionTiers:tiers});for(const [sale,commission]of [[2499999,0],[2500000,125000],[4999999,250000],[5000000,500000],[6000000,600000]])assert.equal(f.sale(sale).data.commissionCents,commission);
});
test('multiple bands round once per day, avoiding extra cents from per-band rounding',()=>{
  const f=fixture();f.employee({commissionMode:'tiers',commissionBasis:'excess',commissionTiers:[{fromCents:0,rateBps:5000},{fromCents:1,rateBps:5000}]});assert.equal(f.sale(2).data.commissionCents,1);
});
test('daily override changes only that record and preserves the reason and default policy',()=>{
  const f=fixture();f.employee({commissionMode:'tiers',commissionBasis:'excess',commissionTiers:tiers});
  const custom=f.sale(6000000,'2026-01-01',{commissionOverride:{rateBps:250,targetCents:0,basis:'all',reason:'Special route agreement'}}).data;
  assert.equal(custom.commissionCents,150000);assert.equal(custom.commissionOverride.reason,'Special route agreement');assert.equal(f.sale(6000000,'2026-01-02').data.commissionCents,225000);assert.equal(payRules(f.state.employees[0]).commissionMode,'tiers');assert.equal(payroll(f.state,'EMP001','2026-01-02').commissionCents,375000);
});
test('zero-rate daily override is preserved, then removable with an explicit null override',()=>{
  const f=fixture();f.sale(3000000,'2026-01-01',{commissionOverride:{rateBps:0,targetCents:0,basis:'all',reason:'Agreed no commission'}});assert.equal(f.state.delivery[0].commissionCents,0);f.sale(3000000,'2026-01-01',{commissionOverride:null});assert.equal(f.state.delivery.length,1);assert.equal(f.state.delivery[0].commissionCents,50000);assert.equal(f.state.delivery[0].commissionOverride,null);
});
test('policy changes never rewrite previous salary snapshots or band commission',()=>{
  const f=fixture();f.employee({basePayMode:'monthly',salaryCents:9000000,commissionMode:'tiers',commissionBasis:'excess',commissionTiers:tiers});f.add('attendance',{employeeId:'EMP001',date:'2026-01-01',units:2});f.sale(6000000);f.employee({basePayMode:'none',commissionMode:'none',commissionTiers:[]});const p=payroll(f.state,'EMP001','2026-01-01');assert.equal(p.baseCents,300000);assert.equal(p.commissionCents,225000);assert.equal(f.state.delivery[0].commissionSnapshot.commissionTiers.length,2);
});
test('invalid policies, ranges, percentages and overrides are rejected server-side',()=>{
  const f=fixture();for(const changes of [{basePayMode:'mystery'},{commissionMode:'mystery'},{commissionBasis:'mystery'},{commissionBps:10001},{commissionBps:-1},{commissionMode:'tiers',commissionTiers:[]},{commissionTiers:[...tiers].reverse()},{commissionTiers:[tiers[0],tiers[0]]},{commissionTiers:[{fromCents:-1,rateBps:500}]},{commissionTiers:[{fromCents:0,rateBps:10001}]},{commissionTiers:[{fromCents:0,rateBps:1.5}]},{commissionTiers:Array.from({length:21},(_,i)=>({fromCents:i,rateBps:500}))}])assert.throws(()=>f.employee(changes));
  for(const override of [{rateBps:500,targetCents:0,basis:'all',reason:''},{rateBps:10001,targetCents:0,basis:'all',reason:'x'},{rateBps:500,targetCents:-1,basis:'all',reason:'x'},{rateBps:500,targetCents:0,basis:'mystery',reason:'x'}])assert.throws(()=>f.sale(3000000,'2026-01-01',{commissionOverride:override}));
});
test('new policies and daily overrides respect settled payroll locks',()=>{
  const f=fixture();f.employee({startDate:'2026-01-01',commissionMode:'tiers',commissionBasis:'excess',commissionTiers:tiers});f.add('attendance',{employeeId:'EMP001',date:'2026-01-01',units:2});f.sale(6000000);const p=payroll(f.state,'EMP001','2026-01-01');f.add('settlement',{employeeId:'EMP001',through:'2026-01-01',paymentDate:'2026-01-01',account:'cash',reference:'TEST-SAL',expectedNetCents:p.netCents});f.employee({commissionMode:'none',basePayMode:'none'});assert.throws(()=>f.sale(6000000,'2026-01-01',{commissionOverride:{rateBps:500,targetCents:0,basis:'all',reason:'Change'}}),/settled/);assert.throws(()=>f.add('attendance',{employeeId:'EMP001',date:'2026-01-01',units:0}),/settled/);assert.equal(f.state.settlements[0].paidCents,475000);
});
test('custom policy and day-specific commission survive actual SQLite close and reopen',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sadahiru-pay-policy-')),file=join(dir,'test.sqlite');let DB=localDB(file);const origin='http://127.0.0.1:4184';
  const post=async(kind,payload,revision)=>{const r=await handleApi(new Request(origin+'/api/commands',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({kind,payload,revision,idempotencyKey:crypto.randomUUID()})}),{DB,LOCAL_DEV:true});assert.equal(r.status,201,JSON.stringify(await r.json()));};
  await post('employee',{...project([]).employees[0],basePayMode:'monthly',salaryCents:9300000,commissionMode:'tiers',commissionBasis:'excess',commissionTiers:tiers},0);
  await post('delivery',{employeeId:'EMP001',date:'2026-01-01',salesCents:6000000,commissionOverride:{rateBps:325,targetCents:1000000,basis:'excess',reason:'One-day rate'}},1);
  DB.sqlite.close();DB=localDB(file);const s=project(await readEvents(DB));assert.equal(s.employees[0].salaryCents,9300000);assert.deepEqual(s.employees[0].commissionTiers,tiers);assert.equal(s.delivery[0].commissionCents,162500);assert.equal(s.delivery[0].commissionOverride.reason,'One-day rate');DB.sqlite.close();
});
