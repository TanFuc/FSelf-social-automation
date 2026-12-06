import { createHash } from 'node:crypto';
import type pg from 'pg';
import { z } from 'zod';
import type { Config } from './config.js';
import { parseCaption } from './keyword.js';
import { approveDraft } from './content.js';

const media = z.object({ file_id: z.string().min(1), file_size: z.number().int().nonnegative().optional() }).passthrough();
const message = z.object({
  message_id: z.number().int(),
  chat: z.object({ id: z.number().int(), type: z.string() }),
  from: z.object({ id: z.number().int() }).optional(),
  text: z.string().optional(),
  caption: z.string().optional(),
  media_group_id: z.string().optional(),
  reply_to_message: z.object({ message_id: z.number().int() }).passthrough().optional(),
  photo: z.array(media).optional(),
  video: media.optional()
}).passthrough();
export const updateSchema = z.object({ update_id: z.number().int(), message }).passthrough();
export type TelegramUpdate = z.infer<typeof updateSchema>;
export interface IntakeResult { code: string; batchId?: string; groupId?: string; errors?: string[]; summary?: string }

function hashCaption(caption: string): string {
  return createHash('sha256').update(caption.normalize('NFC').trim()).digest('hex');
}
function shortId(n: number): string { return `G${String(n).padStart(3, '0')}`; }
function mediaDescriptor(m: TelegramUpdate['message']): {kind: 'photo'|'video'; fileId: string; bytes: number} | null {
  if (m.video) return {kind: 'video', fileId: m.video.file_id, bytes: m.video.file_size ?? 0};
  if (m.photo?.length) {
    const best = [...m.photo].sort((a, b) => (b.file_size ?? 0) - (a.file_size ?? 0))[0]!;
    return {kind: 'photo', fileId: best.file_id, bytes: best.file_size ?? 0};
  }
  return null;
}
async function activeBatch(c: pg.PoolClient, brandId: string, bot: string, chat: number) {
  const q = await c.query<{id:string; state:string; owner_user_id:string}>(
    `SELECT id,state,owner_user_id FROM social.batches WHERE brand_id=$1 AND bot_alias=$2 AND chat_id=$3
     AND state IN ('OPEN','CLOSE_REQUESTED','NEEDS_INPUT') FOR UPDATE`, [brandId, bot, chat]);
  return q.rows[0] ?? null;
}
async function applyCaption(c: pg.PoolClient, groupId: string, caption: string, messageId: number, correction: boolean) {
  const parsed = parseCaption(caption);
  const digest = hashCaption(caption);
  const q = await c.query<{revision:number; caption:string|null; validation_errors:string[]}>(
    'SELECT revision,caption,validation_errors FROM social.input_groups WHERE id=$1 FOR UPDATE', [groupId]);
  const current = q.rows[0]!;
  if (!correction && current.caption === digest) return current.validation_errors;
  const errors = correction ? parsed.errors : current.caption && current.caption !== digest
    ? [...new Set([...parsed.errors, 'E_CAPTION_CONFLICT'])] : parsed.errors;
  const revision = correction ? current.revision + 1 : current.revision;
  await c.query(`UPDATE social.input_groups SET revision=$2,caption=$3,fields=$4,validation_errors=$5,
      status=$6,source_caption_message_id=$7,last_event_at=now(),updated_at=now() WHERE id=$1`,
    [groupId, revision, digest, JSON.stringify(parsed.fields), errors, errors.length ? 'NEEDS_INPUT' : 'WAITING_MEDIA', messageId]);
  await c.query(`INSERT INTO social.input_group_revisions(group_id,revision,fields,validation_errors,source_message_id)
    VALUES($1,$2,$3,$4,$5) ON CONFLICT(group_id,revision) DO UPDATE SET fields=EXCLUDED.fields,
    validation_errors=EXCLUDED.validation_errors,source_message_id=EXCLUDED.source_message_id`,
    [groupId, revision, JSON.stringify(parsed.fields), errors, messageId]);
  return errors;
}

async function resolveChatBrand(c: pg.PoolClient, botAlias: string, chatId: number): Promise<string | null> {
  const bound = await c.query<{ brand_id: string }>(`
    SELECT b.id AS brand_id
    FROM social.telegram_chat_bindings t
    JOIN social.brands b ON b.id = t.brand_id
    WHERE t.bot_alias = $1 AND t.chat_id = $2 AND t.is_default = true AND b.enabled = true
    LIMIT 1
  `, [botAlias, chatId]);
  if (bound.rows[0]) return bound.rows[0].brand_id;

  const enabledBrands = await c.query<{ id: string }>(
    'SELECT id FROM social.brands WHERE enabled = true ORDER BY created_at ASC LIMIT 2'
  );
  if (enabledBrands.rows.length === 1) return enabledBrands.rows[0]!.id;
  return null;
}

export async function ingestUpdate(pool: pg.Pool, cfg: Config, raw: unknown): Promise<IntakeResult> {
  const u = updateSchema.parse(raw);
  const m = u.message;
  const chatId = m.chat.id;
  const userId = m.from?.id;
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [cfg.BOT_ALIAS, String(chatId)]);
    const existing = await c.query('SELECT 1 FROM social.source_events WHERE bot_alias=$1 AND update_id=$2', [cfg.BOT_ALIAS, u.update_id]);
    if (existing.rowCount) { await c.query('COMMIT'); return {code: 'DUPLICATE'}; }
    if (m.chat.type !== 'private' || !userId || !cfg.TELEGRAM_ALLOWED_CHAT_IDS.includes(String(chatId)) || !cfg.TELEGRAM_ALLOWED_USER_IDS.includes(String(userId))) {
      await c.query(`INSERT INTO social.telegram_cursor(bot_alias,next_offset) VALUES($1,$2)
        ON CONFLICT(bot_alias) DO UPDATE SET next_offset=GREATEST(social.telegram_cursor.next_offset,EXCLUDED.next_offset)`, [cfg.BOT_ALIAS, u.update_id + 1]);
      await c.query('COMMIT');
      return {code: 'UNAUTHORIZED'};
    }
    const text = m.text?.trim() ?? '';
    if (text.startsWith('/brand ')) {
      const slug = /^\/brand\s+([a-z0-9][a-z0-9-]{0,63})$/iu.exec(text)?.[1]?.toLowerCase();
      const target = slug
        ? await c.query<{ id: string; name: string }>('SELECT id, name FROM social.brands WHERE slug=$1 AND enabled=true', [slug])
        : null;
      await c.query(`INSERT INTO social.source_events(bot_alias,update_id,chat_id,message_id,album_id,kind)
        VALUES($1,$2,$3,$4,$5,'command')`, [cfg.BOT_ALIAS, u.update_id, chatId, m.message_id, null]);
      await c.query(`INSERT INTO social.telegram_cursor(bot_alias,next_offset) VALUES($1,$2)
        ON CONFLICT(bot_alias) DO UPDATE SET next_offset=GREATEST(social.telegram_cursor.next_offset,EXCLUDED.next_offset)`, [cfg.BOT_ALIAS, u.update_id + 1]);
      if (!target?.rows[0]) {
        await c.query('COMMIT');
        return { code: 'BRAND_NOT_FOUND', summary: 'Không tìm thấy Brand đang bật với slug này.' };
      }
      const openAny = await c.query(`SELECT id FROM social.batches
        WHERE bot_alias=$1 AND chat_id=$2 AND state IN ('OPEN','CLOSE_REQUESTED','NEEDS_INPUT') LIMIT 1`, [cfg.BOT_ALIAS, chatId]);
      if (openAny.rowCount) {
        await c.query('COMMIT');
        return { code: 'BATCH_EXISTS', summary: 'Đang có batch mở. Hãy /done hoặc /cancel trước khi đổi Brand.' };
      }
      await c.query('UPDATE social.telegram_chat_bindings SET is_default=false, updated_at=now() WHERE bot_alias=$1 AND chat_id=$2', [cfg.BOT_ALIAS, chatId]);
      await c.query(`INSERT INTO social.telegram_chat_bindings(bot_alias,chat_id,brand_id,is_default)
        VALUES($1,$2,$3,true)
        ON CONFLICT(bot_alias,chat_id,brand_id) DO UPDATE SET is_default=true, updated_at=now()`, [cfg.BOT_ALIAS, chatId, target.rows[0].id]);
      await c.query('COMMIT');
      return { code: 'BRAND_SWITCHED', summary: `Đã chuyển Brand mặc định sang: ${target.rows[0].name}` };
    }
    const brandId = await resolveChatBrand(c, cfg.BOT_ALIAS, chatId);
    if (!brandId) {
      await c.query(`INSERT INTO social.telegram_cursor(bot_alias,next_offset) VALUES($1,$2)
        ON CONFLICT(bot_alias) DO UPDATE SET next_offset=GREATEST(social.telegram_cursor.next_offset,EXCLUDED.next_offset)`, [cfg.BOT_ALIAS, u.update_id + 1]);
      await c.query('COMMIT');
      return { code: 'BRAND_BINDING_REQUIRED', summary: 'Chưa xác định Brand cho chat này. Hãy tạo/gắn Brand trên SaaS hoặc gửi /brand <slug>.' };
    }
    const descriptor = mediaDescriptor(m);
    const kind = descriptor?.kind ?? (m.text?.startsWith('/') ? 'command' : 'text');
    const event = await c.query<{id:string}>(`INSERT INTO social.source_events(bot_alias,update_id,chat_id,message_id,album_id,kind)
      VALUES($1,$2,$3,$4,$5,$6) RETURNING id`, [cfg.BOT_ALIAS,u.update_id,chatId,m.message_id,m.media_group_id ?? null,kind]);
    await c.query(`INSERT INTO social.telegram_cursor(bot_alias,next_offset) VALUES($1,$2)
      ON CONFLICT(bot_alias) DO UPDATE SET next_offset=GREATEST(social.telegram_cursor.next_offset,EXCLUDED.next_offset)`, [cfg.BOT_ALIAS,u.update_id + 1]);
    const batch = await activeBatch(c, brandId, cfg.BOT_ALIAS, chatId);
    let result: IntakeResult = {code: 'HELP'};
    if (text === '/help' || (!descriptor && text && !text.startsWith('/'))) {
      result={code:'HELP',summary:'Gửi /new, rồi ảnh/video kèm caption SP: ... và TAG: ...; gửi /done. Dùng /drafts để xem bản nháp, /brand <slug> để đổi Brand.'};
    } else if (text === '/status') {
      if(!batch) result={code:'NO_OPEN_BATCH'};
      else {
        const groups=await c.query<{group_no:number;status:string;validation_errors:string[]}>(
          'SELECT group_no,status,validation_errors FROM social.input_groups WHERE batch_id=$1 ORDER BY group_no',[batch.id]);
        result={code:'STATUS',batchId:batch.id,summary:groups.rows.map(g=>`${shortId(g.group_no)} ${g.status} ${g.validation_errors.join(',')}`).join('\n')||'Chưa có media'};
      }
    } else if (text === '/drafts') {
      const drafts=await c.query<{id:string;platform:string;caption:string;state:string}>(`SELECT d.id,a.platform,d.caption,d.state
        FROM social.drafts d JOIN social.social_accounts a ON a.id=d.account_id
        JOIN social.content_plans p ON p.id=d.plan_id JOIN social.batches b ON b.id=p.batch_id
        WHERE b.brand_id=$1 AND b.chat_id=$2 ORDER BY d.created_at DESC LIMIT 12`,[brandId,chatId]);
      result={code:'DRAFTS',summary:drafts.rows.map(d=>`${d.platform} ${d.state}\n${d.caption}\n/approve ${d.id}`).join('\n\n').slice(0,3500)||'Chưa có bản nháp'};
    } else if (text.startsWith('/approve ')) {
      const id=/^\/approve\s+([0-9a-f-]{36})$/iu.exec(text)?.[1];
      result={code:id?await approveDraft(c,brandId,chatId,userId,id):'INVALID_INPUT'};
    } else if (text === '/new') {
      if (batch) result = {code: 'BATCH_EXISTS', batchId: batch.id};
      else {
        const q = await c.query<{id:string}>(`INSERT INTO social.batches(brand_id,bot_alias,chat_id,owner_user_id,state)
          VALUES($1,$2,$3,$4,'OPEN') RETURNING id`, [brandId,cfg.BOT_ALIAS,chatId,userId]);
        result = {code: 'BATCH_OPEN', batchId: q.rows[0]!.id};
      }
    } else if (text === '/done') {
      if (!batch) {
        const latest=await c.query<{id:string;state:string}>(`SELECT id,state FROM social.batches
          WHERE brand_id=$1 AND bot_alias=$2 AND chat_id=$3 ORDER BY created_at DESC LIMIT 1`,[brandId,cfg.BOT_ALIAS,chatId]);
        result = latest.rows[0]?.state==='SEALED' ? {code:'SEALED',batchId:latest.rows[0].id} : {code:'E_BATCH_REQUIRED'};
      }
      else {
        await c.query(`UPDATE social.batches SET state='CLOSE_REQUESTED',requested_close_at=now(),updated_at=now()
          WHERE id=$1`, [batch.id]);
        result = {code:'CLOSE_REQUESTED',batchId:batch.id};
      }
    } else if (text.startsWith('/cancel ')) {
      const match=/^\/cancel\s+([0-9a-f-]{36})(?:\s+(confirm))?$/iu.exec(text);
      if(!batch || !match || match[1]!==batch.id || batch.owner_user_id!==String(userId)) result={code:'E_BATCH_REQUIRED'};
      else if(!match[2]) {
        await c.query(`UPDATE social.batches SET cancel_requested_at=now() WHERE id=$1`,[batch.id]);
        result={code:'CONFIRM_CANCEL',batchId:batch.id,summary:`Gửi /cancel ${batch.id} confirm để hủy batch.`};
      } else {
        const q=await c.query(`UPDATE social.batches SET state='CANCELLED',updated_at=now() WHERE id=$1
          AND cancel_requested_at>now()-interval '10 minutes'`,[batch.id]);
        result={code:q.rowCount?'CANCELLED':'CONFIRMATION_EXPIRED',batchId:batch.id};
      }
    } else if (text.startsWith('/remove ')) {
      const match=/^\/remove\s+G(\d{3,})(?:\s+(confirm))?$/iu.exec(text);
      if(!batch || !match || batch.owner_user_id!==String(userId)) result={code:'E_GROUP_NOT_FOUND'};
      else {
        const no=Number(match[1]);
        const g=await c.query<{id:string;status:string;remove_requested_at:Date|null}>(
          `SELECT id,status,remove_requested_at FROM social.input_groups WHERE batch_id=$1 AND group_no=$2 FOR UPDATE`,[batch.id,no]);
        if(!g.rows[0] || g.rows[0].status==='REMOVED') result={code:'E_GROUP_NOT_FOUND'};
        else if(!match[2]) {
          await c.query(`UPDATE social.input_groups SET remove_requested_at=now() WHERE id=$1`,[g.rows[0].id]);
          result={code:'CONFIRM_REMOVE',groupId:shortId(no),summary:`Gửi /remove ${shortId(no)} confirm để bỏ nhóm khỏi batch.`};
        } else if(!g.rows[0].remove_requested_at || Date.now()-new Date(g.rows[0].remove_requested_at).getTime()>600000)
          result={code:'CONFIRMATION_EXPIRED'};
        else {
          await c.query(`UPDATE social.input_groups SET status='REMOVED',updated_at=now() WHERE id=$1`,[g.rows[0].id]);
          await c.query(`UPDATE social.batches SET state='OPEN',requested_close_at=NULL,updated_at=now() WHERE id=$1`,[batch.id]);
          result={code:'REMOVED',batchId:batch.id,groupId:shortId(no)};
        }
      }
    } else if (text.startsWith('/rights ')) {
      const match = /^\/rights\s+([0-9a-f-]{36})\s+confirm$/iu.exec(text);
      if (!batch || !match || batch.id !== match[1] || batch.owner_user_id !== String(userId)) result = {code:'E_BATCH_REQUIRED'};
      else {
        await c.query(`UPDATE social.assets SET rights_status='approved' WHERE group_id IN
          (SELECT id FROM social.input_groups WHERE batch_id=$1)`,[batch.id]);
        result = {code:'RIGHTS_CONFIRMED',batchId:batch.id};
      }
    } else if (text.startsWith('/tag ') || m.reply_to_message) {
      if (!batch) result = {code:'E_BATCH_REQUIRED'};
      else {
        const match = /^\/tag\s+(G\d{3,})\s*\n([\s\S]+)$/iu.exec(text);
        const g = match
          ? await c.query<{id:string;group_no:number}>('SELECT id,group_no FROM social.input_groups WHERE batch_id=$1 AND group_no=$2 AND status<>\'REMOVED\'', [batch.id, Number(match[1]!.slice(1))])
          : await c.query<{id:string;group_no:number}>('SELECT id,group_no FROM social.input_groups WHERE batch_id=$1 AND receipt_message_id=$2 AND status<>\'REMOVED\'', [batch.id, m.reply_to_message?.message_id]);
        if (!g.rows[0]) result = {code:'E_GROUP_NOT_FOUND'};
        else {
          const caption = match?.[2] ?? text;
          const errors = await applyCaption(c, g.rows[0].id, caption, m.message_id, true);
          await c.query(`UPDATE social.batches SET state='OPEN',requested_close_at=NULL,updated_at=now() WHERE id=$1`, [batch.id]);
          result = {code:errors.length ? 'NEEDS_INPUT':'CORRECTED',batchId:batch.id,groupId:shortId(g.rows[0].group_no),errors};
        }
      }
    } else if (descriptor) {
      if (!batch) result = {code:'E_BATCH_REQUIRED'};
      else {
        const key = m.media_group_id ? `album:${m.media_group_id}` : `single:${m.message_id}`;
        let g = await c.query<{id:string;group_no:number;batch_id:string}>(`SELECT id,group_no,batch_id FROM social.input_groups
          WHERE bot_alias=$1 AND chat_id=$2 AND binding_key=$3 FOR UPDATE`, [cfg.BOT_ALIAS,chatId,key]);
        if ((g.rows[0] && g.rows[0].batch_id !== batch.id) || (batch.state === 'CLOSE_REQUESTED' && !g.rows[0])) result = {code:'E_BATCH_SEALED'};
        else {
        if (!g.rows[0]) {
          const no = await c.query<{n:number}>(`SELECT COALESCE(MAX(group_no),0)+1 AS n FROM social.input_groups WHERE batch_id=$1`,[batch.id]);
          g = await c.query<{id:string;group_no:number;batch_id:string}>(`INSERT INTO social.input_groups(batch_id,bot_alias,chat_id,binding_key,group_no,status)
            VALUES($1,$2,$3,$4,$5,'NEEDS_INPUT') RETURNING id,group_no,batch_id`,[batch.id,cfg.BOT_ALIAS,chatId,key,no.rows[0]!.n]);
        }
        await c.query(`INSERT INTO social.assets(group_id,event_id,message_id,telegram_file_id,media_kind,bytes,state)
          VALUES($1,$2,$3,$4,$5,$6,'RECEIVED') ON CONFLICT(group_id,message_id) DO NOTHING`,
          [g.rows[0]!.id,event.rows[0]!.id,m.message_id,descriptor.fileId,descriptor.kind,descriptor.bytes]);
        let errors: string[] = [];
        if (m.caption) errors = await applyCaption(c,g.rows[0]!.id,m.caption,m.message_id,false);
        result = {code: errors.length ? 'NEEDS_INPUT':'MEDIA_RECEIVED',batchId:batch.id,groupId:shortId(g.rows[0]!.group_no),errors};
        }
      }
    }
    await c.query('COMMIT');
    return result;
  } catch (error) {
    await c.query('ROLLBACK');
    throw error;
  } finally { c.release(); }
}
