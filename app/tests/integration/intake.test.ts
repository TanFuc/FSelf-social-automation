import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { loadConfig } from '../../src/config.js';
import { ingestUpdate } from '../../src/intake.js';
import { tickBatches } from '../../src/batches.js';
import { databaseClock } from './database-clock.js';

const url=process.env.TEST_DATABASE_URL;
if (!url) throw new Error('TEST_DATABASE_URL is required; use an isolated disposable PostgreSQL database');
const pool=new pg.Pool({connectionString:url});
const slug=`test-${crypto.randomUUID()}`;
const chat=Number('8'+Math.floor(Math.random()*1e8));
const user=chat+1;
const cfg=loadConfig({
  DATABASE_URL:url, INTERNAL_API_KEY:'test-key-01234567890123456789',
  TELEGRAM_MODE:'mock',TELEGRAM_ALLOWED_CHAT_IDS:String(chat),TELEGRAM_ALLOWED_USER_IDS:String(user)
});
let seq=1000;
function msg(message_id:number, extra:Record<string,unknown>) {
  return {update_id:seq++,message:{message_id,chat:{id:chat,type:'private'},from:{id:user},...extra}};
}
test.before(async()=>{
  const inserted=await pool.query<{id:string}>('INSERT INTO social.brands(slug,name) VALUES($1,$2) RETURNING id',[slug,'Synthetic test brand']);
  await pool.query(`INSERT INTO social.telegram_chat_bindings(bot_alias,chat_id,brand_id,is_default)
    VALUES($1,$2,$3,true)`,[cfg.BOT_ALIAS,chat,inserted.rows[0]!.id]);
});
test.after(async()=>{
  await pool.query(`DELETE FROM social.input_group_revisions WHERE group_id IN
    (SELECT g.id FROM social.input_groups g JOIN social.batches b ON b.id=g.batch_id WHERE b.chat_id=$1)`,[chat]);
  await pool.query(`DELETE FROM social.assets WHERE group_id IN
    (SELECT g.id FROM social.input_groups g JOIN social.batches b ON b.id=g.batch_id WHERE b.chat_id=$1)`,[chat]);
  await pool.query(`DELETE FROM social.input_groups WHERE batch_id IN (SELECT id FROM social.batches WHERE chat_id=$1)`,[chat]);
  await pool.query('DELETE FROM social.batches WHERE chat_id=$1',[chat]);
  await pool.query('DELETE FROM social.source_events WHERE chat_id=$1',[chat]);
  await pool.query('DELETE FROM social.telegram_chat_bindings WHERE chat_id=$1',[chat]);
  await pool.query('DELETE FROM social.brands WHERE slug=$1',[slug]);
  await pool.end();
});

test('ST02/ST03/ST08/ST09: album order, separate groups, duplicate update, seal snapshot',async()=>{
  const start=await ingestUpdate(pool,cfg,msg(1,{text:'/new'}));
  assert.equal(start.code,'BATCH_OPEN');
  const first=msg(3,{media_group_id:'album-a',photo:[{file_id:'photo-3',file_size:10}]});
  const r1=await ingestUpdate(pool,cfg,first);
  assert.equal(r1.groupId,'G001');
  assert.equal((await ingestUpdate(pool,cfg,first)).code,'DUPLICATE');
  await ingestUpdate(pool,cfg,msg(2,{media_group_id:'album-a',caption:'SP: Cá mòi\nTAG: hàng hôm nay',photo:[{file_id:'photo-2',file_size:12}]}));
  const r2=await ingestUpdate(pool,cfg,msg(4,{media_group_id:'album-b',caption:'SP: Cá hố\nTAG: #noprice',photo:[{file_id:'photo-4',file_size:13}]}));
  assert.equal(r2.groupId,'G002');
  assert.equal((await ingestUpdate(pool,cfg,msg(5,{text:'/done'}))).code,'CLOSE_REQUESTED');
  const pending=await tickBatches(pool,10,await databaseClock(pool, 6));
  assert.equal(pending.sealed,0);
  await pool.query(`UPDATE social.assets SET state='READY',rights_status='approved' WHERE group_id IN
    (SELECT id FROM social.input_groups WHERE batch_id=$1)`,[start.batchId]);
  const sealed=await tickBatches(pool,10,await databaseClock(pool, 6));
  assert.equal(sealed.sealed,1);
  const q=await pool.query<{snapshot:{groupId:string;assetIds:string[]}[];state:string}>(
    'SELECT snapshot,state FROM social.batches WHERE id=$1',[start.batchId]);
  assert.equal(q.rows[0]!.state,'SEALED');
  assert.equal(q.rows[0]!.snapshot.length,2);
  assert.equal(q.rows[0]!.snapshot[0]!.assetIds.length,2);
  assert.equal((await ingestUpdate(pool,cfg,msg(6,{text:'/done'}))).code,'SEALED');
  assert.equal((await ingestUpdate(pool,cfg,msg(7,{media_group_id:'album-a',photo:[{file_id:'late',file_size:9}]}))).code,'E_BATCH_REQUIRED');
  const count=await pool.query<{n:string}>(`SELECT COUNT(*)::text AS n FROM social.assets WHERE group_id IN
    (SELECT id FROM social.input_groups WHERE batch_id=$1)`,[start.batchId]);
  assert.equal(count.rows[0]!.n,'3');
});

test('ST04/ST05/ST07/ST14: free text ignored; explicit correction only',async()=>{
  const start=await ingestUpdate(pool,cfg,msg(10,{text:'/new'}));
  assert.equal(start.code,'BATCH_OPEN');
  assert.equal((await ingestUpdate(pool,cfg,msg(11,{text:'cá mòi'}))).code,'HELP');
  const group=await ingestUpdate(pool,cfg,msg(12,{photo:[{file_id:'photo-x',file_size:10}]}));
  assert.equal(group.groupId,'G001');
  assert.equal((await ingestUpdate(pool,cfg,msg(13,{text:'/done'}))).code,'CLOSE_REQUESTED');
  await pool.query(`UPDATE social.assets SET state='READY',rights_status='approved' WHERE group_id IN
    (SELECT id FROM social.input_groups WHERE batch_id=$1)`,[start.batchId]);
  assert.equal((await tickBatches(pool,10,await databaseClock(pool, 6))).blocked,1);
  const corrected=await ingestUpdate(pool,cfg,msg(14,{text:'/tag G001\nSP: Cá mòi\nTAG: #noprice'}));
  assert.equal(corrected.code,'CORRECTED');
  assert.equal((await ingestUpdate(pool,cfg,msg(15,{text:'/done'}))).code,'CLOSE_REQUESTED');
  assert.equal((await tickBatches(pool,10,await databaseClock(pool, 6))).sealed,1);
});

test('ST15: remove and cancel require explicit confirmation',async()=>{
  const start=await ingestUpdate(pool,cfg,msg(30,{text:'/new'}));
  await ingestUpdate(pool,cfg,msg(31,{caption:'SP: Cá mòi',photo:[{file_id:'keep',file_size:10}]}));
  await ingestUpdate(pool,cfg,msg(32,{caption:'SP: unknown fish',photo:[{file_id:'remove',file_size:10}]}));
  assert.equal((await ingestUpdate(pool,cfg,msg(33,{text:'/remove G002'}))).code,'CONFIRM_REMOVE');
  const before=await pool.query<{status:string}>(`SELECT status FROM social.input_groups WHERE batch_id=$1 AND group_no=2`,[start.batchId]);
  assert.notEqual(before.rows[0]!.status,'REMOVED');
  assert.equal((await ingestUpdate(pool,cfg,msg(34,{text:'/remove G002 confirm'}))).code,'REMOVED');
  await pool.query(`UPDATE social.assets SET state='READY',rights_status='approved' WHERE telegram_file_id='keep'`);
  await ingestUpdate(pool,cfg,msg(35,{text:'/done'}));
  assert.equal((await tickBatches(pool,10,await databaseClock(pool, 6))).sealed,1);
  const next=await ingestUpdate(pool,cfg,msg(36,{text:'/new'}));
  assert.equal((await ingestUpdate(pool,cfg,msg(37,{text:`/cancel ${next.batchId}`}))).code,'CONFIRM_CANCEL');
  assert.equal((await ingestUpdate(pool,cfg,msg(38,{text:`/cancel ${next.batchId} confirm`}))).code,'CANCELLED');
});

test('ST06/ST07: conflicting album captions require targeted correction',async()=>{
  const start=await ingestUpdate(pool,cfg,msg(60,{text:'/new'}));
  await ingestUpdate(pool,cfg,msg(61,{media_group_id:'conflict-album',caption:'SP: Cá mòi',photo:[{file_id:'conflict-1',file_size:10}]}));
  const conflicted=await ingestUpdate(pool,cfg,msg(62,{media_group_id:'conflict-album',caption:'SP: Cá hố',photo:[{file_id:'conflict-2',file_size:10}]}));
  assert.ok(conflicted.errors?.includes('E_CAPTION_CONFLICT'));
  const wrongChat={update_id:seq++,message:{message_id:63,chat:{id:chat+999,type:'private'},from:{id:user},
    text:'/tag G001\nSP: Cá hố'}};
  assert.equal((await ingestUpdate(pool,cfg,wrongChat)).code,'UNAUTHORIZED');
  assert.equal((await ingestUpdate(pool,cfg,msg(64,{text:'/tag G099\nSP: Cá hố'}))).code,'E_GROUP_NOT_FOUND');
  assert.equal((await ingestUpdate(pool,cfg,msg(65,{text:'/tag G001\nSP: Cá mòi'}))).code,'CORRECTED');
  const q=await pool.query<{revision:number;validation_errors:string[]}>(
    'SELECT revision,validation_errors FROM social.input_groups WHERE batch_id=$1',[start.batchId]);
  assert.equal(q.rows[0]!.revision,2);
  assert.deepEqual(q.rows[0]!.validation_errors,[]);
});
