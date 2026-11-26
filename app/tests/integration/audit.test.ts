import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import {recordWorkflowError} from '../../src/audit.js';

const url=process.env.TEST_DATABASE_URL;
if(!url) throw new Error('TEST_DATABASE_URL required');
const pool=new pg.Pool({connectionString:url});
test.after(async()=>{await pool.end();});
test('WF12: sanitized n8n error is deduplicated',async()=>{
  const event={workflow_id:crypto.randomUUID(),execution_id:crypto.randomUUID(),error_code:'WORKFLOW_RUNTIME_ERROR'};
  assert.deepEqual(await recordWorkflowError(pool,event),{recorded:true});
  assert.deepEqual(await recordWorkflowError(pool,event),{recorded:false});
  await assert.rejects(()=>recordWorkflowError(pool,{...event,raw_error:'token'}));
});
