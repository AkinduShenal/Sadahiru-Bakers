import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
export function localDB(filename=':memory:'){
  const sqlite=new DatabaseSync(filename);sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='events'").get())sqlite.exec(readFileSync(new URL('../drizzle/0000_ledger.sql',import.meta.url),'utf8'));
  if(!sqlite.prepare('PRAGMA table_info(events)').all().some(c=>c.name==='request_hash'))sqlite.exec(readFileSync(new URL('../drizzle/0001_request_hash.sql',import.meta.url),'utf8'));
  return {sqlite,prepare(sql){let values=[];return {bind(...args){values=args;return this;},async all(){return {results:sqlite.prepare(sql).all(...values)};},async run(){const r=sqlite.prepare(sql).run(...values);return {meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}};}};}};
}
