import type pg from 'pg';

export interface BatchTickResult { claimed: number; sealed: number; blocked: number }

/** Called by n8n tick. Locking keeps /done, correction and late media mutually exclusive. */
export async function tickBatches(pool: pg.Pool, maxItems = 10, now = new Date()): Promise<BatchTickResult> {
  const result = {claimed: 0, sealed: 0, blocked: 0};
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const q = await c.query<{id:string;requested_close_at:Date}>(`SELECT id,requested_close_at FROM social.batches
      WHERE state='CLOSE_REQUESTED' ORDER BY requested_close_at FOR UPDATE SKIP LOCKED LIMIT $1`,[maxItems]);
    for (const batch of q.rows) {
      result.claimed++;
      const groups = await c.query<{id:string;revision:number;status:string;fields:unknown;validation_errors:string[];last_event_at:Date}>(
        'SELECT id,revision,status,fields,validation_errors,last_event_at FROM social.input_groups WHERE batch_id=$1 ORDER BY group_no FOR UPDATE',[batch.id]);
      const activeGroups=groups.rows.filter(g=>g.status!=='REMOVED');
      if (!activeGroups.length) {
        await c.query(`UPDATE social.batches SET state='NEEDS_INPUT',updated_at=now() WHERE id=$1`,[batch.id]);
        result.blocked++;
        continue;
      }
      const snapshot: {groupId:string;revision:number;assetIds:string[]}[] = [];
      let pending = false;
      let invalid = false;
      for (const group of activeGroups) {
        const assets = await c.query<{id:string;state:string;rights_status:string}>(
          'SELECT id,state,rights_status FROM social.assets WHERE group_id=$1 ORDER BY message_id',[group.id]);
        const agedMs = now.getTime() - new Date(group.last_event_at).getTime();
        if (agedMs < 5000 || assets.rows.some(a => a.state === 'RECEIVED')) {
          if (agedMs < 60000) pending = true;
          else {
            await c.query(`UPDATE social.input_groups SET status='NEEDS_INPUT',
              validation_errors=array_append(validation_errors,'E_MEDIA_PENDING'),updated_at=now() WHERE id=$1
              AND NOT ('E_MEDIA_PENDING'=ANY(validation_errors))`,[group.id]);
            invalid = true;
          }
          continue;
        }
        if (!group.fields || group.validation_errors.length || !assets.rows.length || assets.rows.some(a => a.state !== 'READY' || a.rights_status !== 'approved')) {
          await c.query(`UPDATE social.input_groups SET status='NEEDS_INPUT',updated_at=now() WHERE id=$1`,[group.id]);
          invalid = true;
          continue;
        }
        await c.query(`UPDATE social.input_groups SET status='VALIDATED',updated_at=now() WHERE id=$1`,[group.id]);
        snapshot.push({groupId:group.id,revision:group.revision,assetIds:assets.rows.map(a => a.id)});
      }
      if (invalid) {
        await c.query(`UPDATE social.batches SET state='NEEDS_INPUT',updated_at=now() WHERE id=$1`,[batch.id]);
        result.blocked++;
      } else if (!pending && snapshot.length === activeGroups.length) {
        await c.query(`UPDATE social.batches SET state='SEALED',snapshot=$2,version=version+1,updated_at=now() WHERE id=$1`,
          [batch.id,JSON.stringify(snapshot)]);
        result.sealed++;
      }
    }
    await c.query('COMMIT');
    return result;
  } catch (error) { await c.query('ROLLBACK'); throw error; }
  finally { c.release(); }
}
