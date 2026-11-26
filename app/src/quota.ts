import type pg from 'pg';

const storageCap=5000000000n;
const dailyUploadCap=1000000000n;
const aCap=300000n;
const bCap=3000000n;
export interface QuotaRequest {
  periodId:string;
  operationId:string;
  bytes:bigint;
  aOps:bigint;
  bOps:bigint;
  enabled:boolean;
  now?:Date;
}
export type QuotaResult={ok:true;reservationId:string}|{ok:false;code:'R2_DISABLED'|'QUOTA_UNKNOWN'|'QUOTA_EXCEEDED'|'RESERVATION_CONFLICT'};

/** Synthetic/testable reservation core. Live activation requires owner risk approval and provider reconciliation. */
export async function reserveR2(pool:pg.Pool,request:QuotaRequest):Promise<QuotaResult> {
  if(!request.enabled) return {ok:false,code:'R2_DISABLED'};
  if([request.bytes,request.aOps,request.bOps].some(n=>n<0n) || !request.operationId) throw new Error('INVALID_RESERVATION');
  const now=request.now??new Date();
  const c=await pool.connect();
  try {
    await c.query('BEGIN');
    const q=await c.query<{
      id:string;scope:string;state:string;observed_at:Date;observed_storage_bytes:string;
      observed_a_ops:string;observed_b_ops:string;external_read_buffer:string
    }>('SELECT * FROM social.quota_periods WHERE id=$1 FOR UPDATE',[request.periodId]);
    const period=q.rows[0];
    if(!period || period.scope!=='entire_account' || period.state!=='FRESH' ||
      now.getTime()-new Date(period.observed_at).getTime()>60*60*1000 ||
      new Date(period.observed_at).getTime()>now.getTime()+60000) {
      await c.query('ROLLBACK');return {ok:false,code:'QUOTA_UNKNOWN'};
    }
    const existing=await c.query<{id:string;period_id:string;bytes:string;a_ops:string;b_ops:string;state:string}>(
      'SELECT id,period_id,bytes,a_ops,b_ops,state FROM social.quota_reservations WHERE operation_id=$1 FOR UPDATE',[request.operationId]);
    if(existing.rows[0]) {
      const prior=existing.rows[0];
      if(prior.period_id!==request.periodId || BigInt(prior.bytes)!==request.bytes ||
        BigInt(prior.a_ops)!==request.aOps || BigInt(prior.b_ops)!==request.bOps) {
        await c.query('ROLLBACK');return {ok:false,code:'RESERVATION_CONFLICT'};
      }
      if(prior.state!=='RESERVED') {await c.query('ROLLBACK');return {ok:false,code:'QUOTA_UNKNOWN'};}
      await c.query('COMMIT');return {ok:true,reservationId:prior.id};
    }
    const sums=await c.query<{bytes:string;a_ops:string;b_ops:string}>(`SELECT
      COALESCE(SUM(bytes),0)::text AS bytes,COALESCE(SUM(a_ops),0)::text AS a_ops,
      COALESCE(SUM(b_ops),0)::text AS b_ops FROM social.quota_reservations
      WHERE period_id=$1 AND state IN ('RESERVED','UNKNOWN','COMMITTED_UNRECONCILED')`,[request.periodId]);
    const current=sums.rows[0]!;
    const day=await c.query<{bytes:string}>(`SELECT COALESCE(SUM(bytes),0)::text AS bytes FROM social.quota_reservations
      WHERE period_id=$1 AND created_at >= date_trunc('day',$2::timestamptz,'UTC')
      AND created_at < date_trunc('day',$2::timestamptz,'UTC')+interval '1 day'`,[request.periodId,now]);
    const storage=BigInt(period.observed_storage_bytes)+BigInt(current.bytes)+request.bytes;
    const daily=BigInt(day.rows[0]!.bytes)+request.bytes;
    const a=BigInt(period.observed_a_ops)+BigInt(current.a_ops)+request.aOps;
    const b=BigInt(period.observed_b_ops)+BigInt(current.b_ops)+BigInt(period.external_read_buffer)+request.bOps;
    if(storage>storageCap || daily>dailyUploadCap || a>aCap || b>bCap) {
      await c.query('ROLLBACK');return {ok:false,code:'QUOTA_EXCEEDED'};
    }
    const reservation=await c.query<{id:string}>(`INSERT INTO social.quota_reservations
      (period_id,operation_id,bytes,a_ops,b_ops,state) VALUES($1,$2,$3,$4,$5,'RESERVED') RETURNING id`,
      [request.periodId,request.operationId,request.bytes.toString(),request.aOps.toString(),request.bOps.toString()]);
    await c.query('COMMIT');
    return {ok:true,reservationId:reservation.rows[0]!.id};
  } catch(e) {await c.query('ROLLBACK');throw e;}
  finally {c.release();}
}
