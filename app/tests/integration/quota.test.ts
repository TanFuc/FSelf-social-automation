import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import {reserveR2} from '../../src/quota.js';

const url=process.env.TEST_DATABASE_URL;
if(!url) throw new Error('TEST_DATABASE_URL required');
const pool=new pg.Pool({connectionString:url});
test.after(async()=>{await pool.end();});
async function period(storage:bigint,scope='entire_account',state='FRESH',ageMinutes=0){
  const q=await pool.query<{id:string}>(`INSERT INTO social.quota_periods
    (provider,account_ref,billing_period,scope,state,observed_at,observed_storage_bytes,
    observed_a_ops,observed_b_ops,external_read_buffer)
    VALUES('r2',$1,'synthetic-period',$2,$3,now()-$4::interval,$5,0,0,100) RETURNING id`,
    [crypto.randomUUID(),scope,state,`${ageMinutes} minutes`,storage.toString()]);
  return q.rows[0]!.id;
}
test('T17: disabled or unverified account blocks before reservation',async()=>{
  const id=await period(0n,'unknown');
  assert.deepEqual(await reserveR2(pool,{periodId:id,operationId:crypto.randomUUID(),bytes:10n,aOps:1n,bOps:100n,enabled:false}),{ok:false,code:'R2_DISABLED'});
  assert.deepEqual(await reserveR2(pool,{periodId:id,operationId:crypto.randomUUID(),bytes:10n,aOps:1n,bOps:100n,enabled:true}),{ok:false,code:'QUOTA_UNKNOWN'});
  const stale=await period(0n,'entire_account','FRESH',61);
  assert.deepEqual(await reserveR2(pool,{periodId:stale,operationId:crypto.randomUUID(),bytes:10n,aOps:1n,bOps:100n,enabled:true}),{ok:false,code:'QUOTA_UNKNOWN'});
});
test('T18/T19: concurrent 80MB reservations respect whole-account and daily caps',async()=>{
  const id=await period(4900000000n);
  const requests=[1,2].map(n=>reserveR2(pool,{periodId:id,operationId:`${id}-${n}`,bytes:80000000n,aOps:1n,bOps:100n,enabled:true}));
  const results=await Promise.all(requests);
  assert.equal(results.filter(r=>r.ok).length,1);
  assert.equal(results.filter(r=>!r.ok).length,1);
  const success=results.find(r=>r.ok)!;
  assert.deepEqual(await reserveR2(pool,{periodId:id,operationId:`${id}-${results.indexOf(success)+1}`,bytes:80000000n,aOps:1n,bOps:100n,enabled:true}),success);
});
test('T19: daily attempted upload does not reset after reservation state changes',async()=>{
  const id=await period(0n);
  const first=await reserveR2(pool,{periodId:id,operationId:`${id}-first`,bytes:600000000n,aOps:1n,bOps:0n,enabled:true});
  assert.equal(first.ok,true);
  if(first.ok) await pool.query(`UPDATE social.quota_reservations SET state='RECONCILED' WHERE id=$1`,[first.reservationId]);
  assert.deepEqual(await reserveR2(pool,{periodId:id,operationId:`${id}-second`,bytes:500000000n,aOps:1n,bOps:0n,enabled:true}),
    {ok:false,code:'QUOTA_EXCEEDED'});
});
test('T20/T21: external read spike and uncertain upload stay fail-closed',async()=>{
  const id=await period(4850000000n);
  await pool.query('UPDATE social.quota_periods SET external_read_buffer=3000000 WHERE id=$1',[id]);
  assert.deepEqual(await reserveR2(pool,{periodId:id,operationId:`${id}-read`,bytes:0n,aOps:0n,bOps:1n,enabled:true}),
    {ok:false,code:'QUOTA_EXCEEDED'});
  await pool.query('UPDATE social.quota_periods SET external_read_buffer=100 WHERE id=$1',[id]);
  const first=await reserveR2(pool,{periodId:id,operationId:`${id}-put`,bytes:100000000n,aOps:1n,bOps:100n,enabled:true});
  assert.equal(first.ok,true);
  if(first.ok) await pool.query(`UPDATE social.quota_reservations SET state='UNKNOWN' WHERE id=$1`,[first.reservationId]);
  assert.deepEqual(await reserveR2(pool,{periodId:id,operationId:`${id}-put`,bytes:100000000n,aOps:1n,bOps:100n,enabled:true}),
    {ok:false,code:'QUOTA_UNKNOWN'});
  assert.deepEqual(await reserveR2(pool,{periodId:id,operationId:`${id}-other`,bytes:100000000n,aOps:1n,bOps:100n,enabled:true}),
    {ok:false,code:'QUOTA_EXCEEDED'});
  await pool.query("UPDATE social.quota_periods SET state='MISMATCH' WHERE id=$1",[id]);
  assert.deepEqual(await reserveR2(pool,{periodId:id,operationId:`${id}-new`,bytes:1n,aOps:1n,bOps:0n,enabled:true}),
    {ok:false,code:'QUOTA_UNKNOWN'});
});
test('T19: an operation ID cannot be reused with different size or account period',async()=>{
  const id=await period(0n);
  const other=await period(0n);
  const operationId=crypto.randomUUID();
  const request={periodId:id,operationId,bytes:100n,aOps:1n,bOps:2n,enabled:true};
  const first=await reserveR2(pool,request);
  assert.equal(first.ok,true);
  assert.deepEqual(await reserveR2(pool,{...request,bytes:101n}),{ok:false,code:'RESERVATION_CONFLICT'});
  assert.deepEqual(await reserveR2(pool,{...request,periodId:other}),{ok:false,code:'RESERVATION_CONFLICT'});
  assert.deepEqual(await reserveR2(pool,request),first);
});
