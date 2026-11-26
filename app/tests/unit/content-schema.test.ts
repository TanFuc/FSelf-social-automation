import assert from 'node:assert/strict';
import test from 'node:test';
import {validateGeneratedOutput} from '../../src/content-schema.js';

const allowed={batchId:'batch-1',mediaIds:new Set(['asset-1']),factIds:new Set(['fact-1']),
  slotIds:new Set(['slot-1']),enabledPlatforms:new Set(['threads'])};
const base={batch_id:'batch-1',posts:[{
  platform:'threads',format:'image',caption:'Cá mòi — bạn thích món nào?',media_ids:['asset-1'],
  fact_ids:['fact-1'],pillar:'engagement',slot_id:'slot-1',needs_review:true,review_reasons:[]
}],skipped:[]};
test('T11: valid structured output stays inside all allowlists',()=>{
  assert.deepEqual(validateGeneratedOutput(base,allowed),base);
});
test('T12: unknown media, fact, URL and extra fields are rejected',()=>{
  for(const mutated of [
    {...base,posts:[{...base.posts[0],media_ids:['other']}]},
    {...base,posts:[{...base.posts[0],fact_ids:['other']}]},
    {...base,posts:[{...base.posts[0],caption:'https://evil.example'}]},
    {...base,posts:[{...base.posts[0],access_token:'secret'}]},
    {...base,batch_id:'another-batch'}
  ]) assert.throws(()=>validateGeneratedOutput(mutated,allowed),/AI_INVALID_OUTPUT/u);
});
