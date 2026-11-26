import {createHash} from 'node:crypto';
import type pg from 'pg';
import {z} from 'zod';
import type {Config} from './config.js';

const fieldsSchema=z.object({
  product:z.string().nullable(),tags:z.array(z.string()),type:z.string(),platforms:z.union([z.literal('auto'),z.array(z.string())]),
  expiresAt:z.string().nullable()
}).passthrough();
type Platform='threads'|'facebook_page'|'instagram'|'facebook_personal';
const platformMap:Record<string,Platform>={threads:'threads',fanpage:'facebook_page',instagram:'instagram',fbcanhan:'facebook_personal'};
function captionFor(platform:Platform,product:string|null,type:string,kind:string):string {
  const subject=product??(type==='preparation'?'sơ chế':type==='brand'?'thương hiệu':'câu chuyện');
  const mediaWord=kind==='video'?'video':'hình ảnh';
  switch(platform){
    case 'threads': return `${subject} — bạn quan tâm cách chế biến nào?`;
    case 'facebook_page': return `Chia sẻ ${mediaWord} về ${subject}. Nhắn tin cho tiệm nếu bạn muốn hỏi thêm thông tin.`;
    case 'instagram': return `${subject} qua ${mediaWord}. Bạn thích ý tưởng món nào?`;
    case 'facebook_personal': return `Mình chia sẻ ${mediaWord} về ${subject}. Anh chị muốn hỏi thêm thì nhắn mình nha.`;
  }
}
function localEnd(date:string):Date {return new Date(`${date}T23:59:59+07:00`);}
function validUntil(tags:string[],exp:string|null,now:Date):Date|null {
  const dates:Date[]=[];
  if(tags.includes('daily_stock')) {
    const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
    dates.push(localEnd(day));
  }
  if(exp) dates.push(/^\d{4}-\d{2}-\d{2}$/.test(exp)?localEnd(exp):new Date(exp));
  return dates.length?new Date(Math.min(...dates.map(d=>d.getTime()))):null;
}
export async function tickStrategy(pool:pg.Pool,maxItems=10){
  const q=await pool.query<{id:string}>(`INSERT INTO social.content_plans(batch_id,state)
    SELECT id,'PLANNED' FROM social.batches WHERE state='SEALED'
    AND NOT EXISTS (SELECT 1 FROM social.content_plans WHERE batch_id=batches.id)
    ORDER BY created_at LIMIT $1 ON CONFLICT(batch_id) DO NOTHING RETURNING id`,[maxItems]);
  return {claimed:q.rowCount??0,advanced:q.rowCount??0,blocked:0};
}
export async function tickDrafts(pool:pg.Pool,maxItems=2,now=new Date()){
  const c=await pool.connect();let claimed=0,advanced=0,blocked=0;
  try {
    await c.query('BEGIN');
    const plans=await c.query<{id:string;batch_id:string;snapshot:{groupId:string;revision:number;assetIds:string[]}[];brand_id:string;chat_id:string;owner_user_id:string}>(
      `SELECT p.id,p.batch_id,b.snapshot,b.brand_id,b.chat_id,b.owner_user_id FROM social.content_plans p JOIN social.batches b ON b.id=p.batch_id
       WHERE p.state='PLANNED' FOR UPDATE OF p SKIP LOCKED LIMIT $1`,[maxItems]);
    for(const plan of plans.rows){
      claimed++;
      let planBlocked=false;
      const accounts=await c.query<{id:string;platform:Platform}>(
        `SELECT id,platform FROM social.social_accounts WHERE brand_id=$1 AND enabled=true AND mode='mock'`,[plan.brand_id]);
      if(!accounts.rows.length){blocked++;continue;}
      for(const item of plan.snapshot){
        const g=await c.query<{fields:unknown;revision:number}>(
          'SELECT fields,revision FROM social.input_groups WHERE id=$1 AND batch_id=$2',[item.groupId,plan.batch_id]);
        const parsed=fieldsSchema.safeParse(g.rows[0]?.fields);
        if(!parsed.success || g.rows[0]?.revision!==item.revision) {blocked++;planBlocked=true;continue;}
        const facts=parsed.data;
        const due=validUntil(facts.tags,facts.expiresAt,now);
        if(due && due<=now){blocked++;planBlocked=true;continue;}
        const media=await c.query<{media_kind:string}>(`SELECT media_kind FROM social.assets WHERE id=$1`,[item.assetIds[0]]);
        for(const account of accounts.rows){
          if(facts.platforms!=='auto' && !facts.platforms.some(v=>platformMap[v]===account.platform)) continue;
          const caption=captionFor(account.platform,facts.product,facts.type,media.rows[0]?.media_kind??'photo');
          const hash=createHash('sha256').update(JSON.stringify([account.id,item.revision,caption,item.assetIds])).digest('hex');
          const draft=await c.query<{id:string}>(`INSERT INTO social.drafts(plan_id,group_id,account_id,revision,caption,content_hash,ordered_asset_ids,state,valid_until)
            VALUES($1,$2,$3,$4,$5,$6,$7,'DRAFT',$8) ON CONFLICT(group_id,account_id,revision) DO UPDATE SET id=social.drafts.id RETURNING id`,
            [plan.id,item.groupId,account.id,item.revision,caption,hash,item.assetIds,due]);
          const draftId=draft.rows[0]!.id;
          await c.query(`INSERT INTO social.telegram_outbox(draft_id,chat_id,recipient_user_id,body,state)
            VALUES($1,$2,$3,$4,'PENDING') ON CONFLICT(draft_id) DO NOTHING`,
            [draftId,plan.chat_id,plan.owner_user_id,`${account.platform}\n${caption}\n/approve ${draftId}`]);
          advanced++;
        }
      }
      if(!planBlocked) await c.query(`UPDATE social.content_plans SET state='DRAFTS_READY' WHERE id=$1`,[plan.id]);
    }
    await c.query('COMMIT');
    return {claimed,advanced,blocked};
  } catch(e){await c.query('ROLLBACK');throw e;}
  finally{c.release();}
}
export async function approveDraft(c:pg.PoolClient,brandId:string,chatId:number,userId:number,draftId:string):Promise<string>{
  const q=await c.query<{id:string;state:string;content_hash:string;batch_id:string;owner_user_id:string;revision:number;group_id:string}>(
    `SELECT d.id,d.state,d.content_hash,b.id AS batch_id,b.owner_user_id,d.revision,d.group_id
     FROM social.drafts d JOIN social.content_plans p ON p.id=d.plan_id JOIN social.batches b ON b.id=p.batch_id
     JOIN social.social_accounts a ON a.id=d.account_id WHERE d.id=$1 AND b.brand_id=$2 AND b.chat_id=$3
     AND a.enabled=true FOR UPDATE OF d`,[draftId,brandId,chatId]);
  const d=q.rows[0];
  if(!d || d.owner_user_id!==String(userId)) return 'DRAFT_NOT_FOUND';
  if(d.state==='APPROVED') return 'ALREADY_APPROVED';
  if(d.state!=='DRAFT') return 'DRAFT_NOT_APPROVABLE';
  const snapshot=await c.query<{snapshot:{groupId:string;revision:number}[]}>(
    `SELECT snapshot FROM social.batches WHERE id=$1 AND state='SEALED'`,[d.batch_id]);
  if(!snapshot.rows[0]?.snapshot.some(x=>x.groupId===d.group_id && x.revision===d.revision)) return 'REVISION_CONFLICT';
  const rights=await c.query(`SELECT 1 FROM social.assets a JOIN social.input_groups g ON g.id=a.group_id
    WHERE g.id=$1 AND (a.rights_status<>'approved' OR a.state<>'READY') LIMIT 1`,[d.group_id]);
  if(rights.rowCount) return 'RIGHTS_UNCONFIRMED';
  await c.query(`INSERT INTO social.approvals(draft_id,actor_user_id,approved_hash) VALUES($1,$2,$3)`,[d.id,userId,d.content_hash]);
  await c.query(`UPDATE social.drafts SET state='APPROVED' WHERE id=$1`,[d.id]);
  return 'APPROVED';
}
export async function tickScheduler(pool:pg.Pool,maxItems=10,now=new Date()){
  const q=await pool.query<{id:string}>(`INSERT INTO social.jobs(draft_id,account_id,state,run_at)
    SELECT d.id,d.account_id,'QUEUED',$2 FROM social.drafts d JOIN social.approvals ap ON ap.draft_id=d.id
    JOIN social.social_accounts a ON a.id=d.account_id WHERE d.state='APPROVED' AND ap.approved_hash=d.content_hash
    AND a.enabled=true AND a.mode='mock' AND (d.valid_until IS NULL OR d.valid_until>$2)
    AND NOT EXISTS (SELECT 1 FROM social.assets x WHERE x.id=ANY(d.ordered_asset_ids)
      AND (x.rights_status<>'approved' OR x.state<>'READY'))
    AND NOT EXISTS(SELECT 1 FROM social.jobs WHERE draft_id=d.id)
    ORDER BY d.created_at LIMIT $1 ON CONFLICT(draft_id) DO NOTHING RETURNING id`,[maxItems,now]);
  return {claimed:q.rowCount??0,advanced:q.rowCount??0,blocked:0};
}
export async function tickPublishing(pool:pg.Pool,cfg:Config,maxItems=2){
  if(cfg.PUBLISH_MODE!=='dry_run') throw new Error('LIVE_PUBLISH_DISABLED');
    const q=await pool.query<{id:string}>(`UPDATE social.jobs SET state='DRY_RUN_COMPLETE',updated_at=now()
    WHERE id IN (SELECT j.id FROM social.jobs j JOIN social.drafts d ON d.id=j.draft_id
      JOIN social.approvals ap ON ap.draft_id=d.id JOIN social.social_accounts a ON a.id=j.account_id
      WHERE j.state='QUEUED' AND j.run_at<=now() AND a.enabled=true AND a.mode='mock'
      AND d.state='APPROVED' AND ap.approved_hash=d.content_hash
      AND (d.valid_until IS NULL OR d.valid_until>now())
      AND NOT EXISTS (SELECT 1 FROM social.assets x WHERE x.id=ANY(d.ordered_asset_ids)
        AND (x.rights_status<>'approved' OR x.state<>'READY'))
      ORDER BY j.run_at FOR UPDATE OF j SKIP LOCKED LIMIT $1) RETURNING id`,[maxItems]);
  return {claimed:q.rowCount??0,advanced:q.rowCount??0,blocked:0};
}
