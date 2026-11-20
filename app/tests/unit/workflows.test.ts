import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
test('12 n8n exports are inactive and contain no raw credentials',()=>{
  const dir=join(process.cwd(),'workflows','production');
  const files=readdirSync(dir).filter(f=>f.endsWith('.json'));
  assert.equal(files.length,12);
  for(const file of files){
    const raw=readFileSync(join(dir,file),'utf8');
    const workflow=JSON.parse(raw) as {active:boolean;nodes:{type:string}[]};
    assert.equal(workflow.active,false,file);
    assert.ok(workflow.nodes.some(n=>n.type==='n8n-nodes-base.httpRequest'),file);
    assert.ok(!raw.includes('Bearer '),file);
    assert.ok(!raw.includes('X-Amz-'),file);
  }
});
