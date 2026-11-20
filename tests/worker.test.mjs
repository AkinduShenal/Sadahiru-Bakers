import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {localDB} from '../scripts/local-db.mjs';
test('production Worker serves embedded assets and rejects anonymous financial access',async()=>{
  for(const path of ['/','/app.js','/styles.css','/domain.mjs','/seed.mjs']){const r=await worker.fetch(new Request('https://bakery.test'+path),{});assert.equal(r.status,200);assert.ok((await r.text()).length>100);assert.ok(r.headers.get('Content-Security-Policy'));}
  assert.equal((await worker.fetch(new Request('https://bakery.test/api/state'),{})).status,401);
});
test('production Worker reads the declared D1-compatible DB binding with authenticated identity',async()=>{
  const DB=localDB();const r=await worker.fetch(new Request('https://bakery.test/api/state',{headers:{'oai-authenticated-user-id':'owner'}}),{DB});const s=await r.json();assert.equal(r.status,200);assert.equal(s.storage,'cloud');assert.equal(s.employees.filter(e=>e.active).length,9);DB.sqlite.close();
});
