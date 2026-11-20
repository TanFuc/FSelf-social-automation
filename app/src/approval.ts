import type pg from 'pg';
import type {Config} from './config.js';
import {sendTelegramMessage} from './telegram.js';

export interface NotificationTransport {send(chatId:string,body:string):Promise<number>}
interface OutboxRow{id:string;fence:string;chat_id:string;body:string}
export async function tickApproval(pool:pg.Pool,cfg:Config,transport?:NotificationTransport,maxItems=10){
  if(cfg.TELEGRAM_MODE==='cloud_poll' && !transport)
    transport={send:(chat,body)=>sendTelegramMessage(cfg,chat,body)};
  if(cfg.TELEGRAM_MODE!=='mock' && !transport) throw new Error('TELEGRAM_TRANSPORT_REQUIRED');
  await pool.query(`UPDATE social.telegram_outbox SET state='UNKNOWN',lease_until=NULL,updated_at=now()
    WHERE state='SENDING' AND lease_until<now()`);
  let advanced=0,unknown=0;
  for(let i=0;i<maxItems;i++){
    const q=await pool.query<OutboxRow>(`UPDATE social.telegram_outbox SET state='SENDING',
      fence=fence+1,lease_until=now()+interval '2 minutes',updated_at=now()
      WHERE id=(SELECT id FROM social.telegram_outbox WHERE state='PENDING'
        ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
      RETURNING id,fence,chat_id,body`);
    const row=q.rows[0];if(!row)break;
    if(cfg.TELEGRAM_MODE==='mock' && !transport){
      await pool.query(`UPDATE social.telegram_outbox SET state='MOCK_SENT',lease_until=NULL,updated_at=now()
        WHERE id=$1 AND fence=$2`,[row.id,row.fence]);
      advanced++;continue;
    }
    try{
      const messageId=await transport!.send(row.chat_id,row.body);
      await pool.query(`UPDATE social.telegram_outbox SET state='SENT',message_id=$3,lease_until=NULL,updated_at=now()
        WHERE id=$1 AND fence=$2`,[row.id,row.fence,messageId]);
      advanced++;
    }catch{
      await pool.query(`UPDATE social.telegram_outbox SET state='UNKNOWN',lease_until=NULL,updated_at=now()
        WHERE id=$1 AND fence=$2`,[row.id,row.fence]);
      unknown++;
    }
  }
  return {claimed:advanced+unknown,advanced,blocked:unknown};
}
