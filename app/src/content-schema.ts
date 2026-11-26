import {z} from 'zod';

const platform=z.enum(['threads','facebook_page','instagram','facebook_personal']);
const format=z.enum(['text','image','multi_image','video','reel','carousel','manual']);
const post=z.object({
  platform,
  format,
  caption:z.string().trim().min(1).max(2200),
  media_ids:z.array(z.string().min(1)).max(10),
  fact_ids:z.array(z.string().min(1)),
  pillar:z.enum(['daily_stock','recipe','education','story','engagement','service']),
  slot_id:z.string().min(1),
  needs_review:z.boolean(),
  review_reasons:z.array(z.string())
}).strict();
const output=z.object({
  batch_id:z.string().min(1),
  posts:z.array(post).max(8),
  skipped:z.array(z.object({platform,reason:z.string().min(1)}).strict())
}).strict();

export type GeneratedOutput=z.infer<typeof output>;
export interface ContentAllowlist {
  batchId:string;
  mediaIds:ReadonlySet<string>;
  factIds:ReadonlySet<string>;
  slotIds:ReadonlySet<string>;
  enabledPlatforms:ReadonlySet<string>;
}

/** Pure validation boundary for future AI providers; no model output can authorize publishing. */
export function validateGeneratedOutput(raw:unknown,allowed:ContentAllowlist):GeneratedOutput {
  const result=output.safeParse(raw);
  if(!result.success) throw new Error('AI_INVALID_OUTPUT');
  const value=result.data;
  if(value.batch_id!==allowed.batchId) throw new Error('AI_INVALID_OUTPUT');
  const usedPlatforms=new Set<string>();
  for(const item of [...value.posts,...value.skipped]) {
    if(!allowed.enabledPlatforms.has(item.platform) || usedPlatforms.has(item.platform)) throw new Error('AI_INVALID_OUTPUT');
    usedPlatforms.add(item.platform);
  }
  for(const item of value.posts){
    if(!allowed.slotIds.has(item.slot_id)) throw new Error('AI_INVALID_OUTPUT');
    if(item.media_ids.length!==new Set(item.media_ids).size || item.fact_ids.length!==new Set(item.fact_ids).size)
      throw new Error('AI_INVALID_OUTPUT');
    if(item.media_ids.some(id=>!allowed.mediaIds.has(id)) || item.fact_ids.some(id=>!allowed.factIds.has(id)))
      throw new Error('AI_INVALID_OUTPUT');
    if(/https?:\/\//iu.test(item.caption)) throw new Error('AI_INVALID_OUTPUT');
    if(item.format==='text' && item.media_ids.length!==0) throw new Error('AI_INVALID_OUTPUT');
    if(['image','video','reel'].includes(item.format) && item.media_ids.length!==1) throw new Error('AI_INVALID_OUTPUT');
    if(['multi_image','carousel'].includes(item.format) && item.media_ids.length<2) throw new Error('AI_INVALID_OUTPUT');
    if(item.platform==='instagram' && item.format==='text') throw new Error('AI_INVALID_OUTPUT');
    if(item.platform==='facebook_personal' && item.format!=='manual') throw new Error('AI_INVALID_OUTPUT');
    if(item.platform!=='facebook_personal' && item.format==='manual') throw new Error('AI_INVALID_OUTPUT');
  }
  return value;
}
