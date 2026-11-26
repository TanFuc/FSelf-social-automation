import type pg from 'pg';
import type { Config } from './config.js';
import { ingestUpdate, updateSchema } from './intake.js';

interface TelegramResponse<T> { ok: boolean; result: T }
async function telegramCall<T>(cfg:Config,method:string,body:unknown,signal:AbortSignal):Promise<T> {
  const url=`https://api.telegram.org/bot${cfg.TELEGRAM_BOT_TOKEN}/${method}`;
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
  if (!response.ok) throw new Error(`TELEGRAM_HTTP_${response.status}`);
  const data=await response.json() as TelegramResponse<T>;
  if (!data.ok) throw new Error('TELEGRAM_API_ERROR');
  return data.result;
}
export async function sendTelegramMessage(cfg:Config,chatId:string,body:string):Promise<number>{
  const sent=await telegramCall<{message_id:number}>(cfg,'sendMessage',{chat_id:chatId,text:body},AbortSignal.timeout(30000));
  return sent.message_id;
}
export function assertWebhookDisabled(info:unknown):void {
  if(!info || typeof info!=='object' || !('url' in info) || typeof info.url!=='string')
    throw new Error('WEBHOOK_STATUS_UNKNOWN');
  if(info.url.length>0) throw new Error('WEBHOOK_ACTIVE');
}
async function cursor(pool:pg.Pool,alias:string):Promise<number> {
  const q=await pool.query<{next_offset:string}>(`INSERT INTO social.telegram_cursor(bot_alias,next_offset)
    VALUES($1,0) ON CONFLICT(bot_alias) DO UPDATE SET bot_alias=EXCLUDED.bot_alias RETURNING next_offset`,[alias]);
  return Number(q.rows[0]!.next_offset);
}
export async function runPoller(pool:pg.Pool,cfg:Config,signal:AbortSignal):Promise<void> {
  const lock=await pool.connect();
  try {
    const acquired=await lock.query<{ok:boolean}>('SELECT pg_try_advisory_lock(hashtext($1)) AS ok',[`telegram-poller:${cfg.BOT_ALIAS}`]);
    if (!acquired.rows[0]?.ok) throw new Error('POLLER_ALREADY_RUNNING');
    const webhook=await telegramCall<unknown>(cfg,'getWebhookInfo',{},signal);
    assertWebhookDisabled(webhook);
    let backoff=1000;
    while (!signal.aborted) {
      try {
        const updates=await telegramCall<unknown[]>(cfg,'getUpdates',{
          offset:await cursor(pool,cfg.BOT_ALIAS),timeout:25,limit:50,allowed_updates:['message']
        },signal);
        for (const raw of updates) {
          if (signal.aborted) break;
          const parsed=updateSchema.safeParse(raw);
          if (!parsed.success) {
            const id=(raw as {update_id?:unknown})?.update_id;
            if (typeof id === 'number' && Number.isSafeInteger(id)) {
              const c=await pool.connect();
              try {
                await c.query('BEGIN');
                await c.query(`INSERT INTO social.source_events(bot_alias,update_id,chat_id,message_id,kind)
                  VALUES($1,$2,0,0,'unsupported') ON CONFLICT(bot_alias,update_id) DO NOTHING`,[cfg.BOT_ALIAS,id]);
                await c.query(`UPDATE social.telegram_cursor SET next_offset=GREATEST(next_offset,$2)
                  WHERE bot_alias=$1`,[cfg.BOT_ALIAS,id+1]);
                await c.query('COMMIT');
              } catch { await c.query('ROLLBACK'); throw new Error('CURSOR_PERSIST_FAILED'); }
              finally { c.release(); }
            }
            continue;
          }
          const result=await ingestUpdate(pool,cfg,parsed.data);
          if (result.code==='DUPLICATE' || result.code==='UNAUTHORIZED') continue;
          const chatId=parsed.data.message.chat.id;
          const reply=result.summary ?? `${result.groupId ?? result.batchId ?? ''} ${result.code}${result.errors?.length ? ': '+result.errors.join(', '):''}`.trim();
          try {
            const sent=await telegramCall<{message_id:number}>(cfg,'sendMessage',{chat_id:chatId,text:reply},signal);
            if (result.groupId) await pool.query(`UPDATE social.input_groups SET receipt_message_id=$3
              WHERE batch_id=$1 AND group_no=$2`,[result.batchId,Number(result.groupId.slice(1)),sent.message_id]);
          } catch { process.stderr.write(JSON.stringify({ts:new Date().toISOString(),level:'warn',event:'telegram_reply_failed'})+'\n'); }
        }
        backoff=1000;
      } catch (error) {
        if (signal.aborted) break;
        process.stderr.write(JSON.stringify({ts:new Date().toISOString(),level:'warn',event:'telegram_poll_failed',code:error instanceof Error && /^TELEGRAM_HTTP_\d+$/.test(error.message)?error.message:'POLL_ERROR'})+'\n');
        await new Promise(resolve=>setTimeout(resolve,backoff));
        backoff=Math.min(backoff*2,30000);
      }
    }
  } finally { await lock.query('SELECT pg_advisory_unlock(hashtext($1))',[`telegram-poller:${cfg.BOT_ALIAS}`]); lock.release(); }
}
