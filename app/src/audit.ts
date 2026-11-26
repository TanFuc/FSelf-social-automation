import type pg from 'pg';
import {z} from 'zod';

const workflowError=z.object({
  workflow_id:z.string().min(1).max(100),
  execution_id:z.string().min(1).max(100),
  error_code:z.enum(['WORKFLOW_RUNTIME_ERROR'])
}).strict();

export async function recordWorkflowError(pool:pg.Pool,raw:unknown){
  const event=workflowError.parse(raw);
  const q=await pool.query<{id:string}>(`INSERT INTO social.workflow_error_events(workflow_id,execution_id,error_code)
    VALUES($1,$2,$3) ON CONFLICT(workflow_id,execution_id) DO NOTHING RETURNING id`,
    [event.workflow_id,event.execution_id,event.error_code]);
  return {recorded:Boolean(q.rowCount)};
}
