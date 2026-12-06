import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {spawnSync} from 'node:child_process';
import pg from 'pg';
import sharp from 'sharp';
import {loadConfig} from '../../src/config.js';
import {ingestUpdate} from '../../src/intake.js';
import {tickIntake,tickMedia,type MediaSource} from '../../src/media.js';
import {tickBatches} from '../../src/batches.js';
import { databaseClock } from './database-clock.js';
import {tickStrategy,tickDrafts,tickScheduler,tickPublishing} from '../../src/content.js';
import {tickApproval} from '../../src/approval.js';

const url=process.env.TEST_DATABASE_URL;
if(!url) throw new Error('TEST_DATABASE_URL required');
const pool=new pg.Pool({connectionString:url});
const root=await mkdtemp(join(tmpdir(),'social-hub-media-'));
const slug=`test-${crypto.randomUUID()}`;
const chat=Number('7'+Math.floor(Math.random()*1e8));
const user=chat+1;
const cfg=loadConfig({DATABASE_URL:url,INTERNAL_API_KEY:'test-key-01234567890123456789',
  TELEGRAM_MODE:'mock',TELEGRAM_ALLOWED_CHAT_IDS:String(chat),TELEGRAM_ALLOWED_USER_IDS:String(user),MEDIA_ROOT:root,DISK_MIN_FREE_GB:'1'});
let id=3000;
function update(message_id:number,extra:Record<string,unknown>){return {update_id:id++,message:{message_id,chat:{id:chat,type:'private'},from:{id:user},...extra}};}
test.before(async()=>{
  const inserted=await pool.query<{id:string}>('INSERT INTO social.brands(slug,name) VALUES($1,$2) RETURNING id',[slug,'Synthetic media brand']);
  await pool.query(`INSERT INTO social.telegram_chat_bindings(bot_alias,chat_id,brand_id,is_default)
    VALUES($1,$2,$3,true)`,[cfg.BOT_ALIAS,chat,inserted.rows[0]!.id]);
});
test.after(async()=>{await pool.end();await rm(root,{recursive:true,force:true});});

test('T35: streamed image through approval and four dry-run jobs',async()=>{
  const jpeg=await sharp({create:{width:64,height:64,channels:3,background:'#ff0000'}}).jpeg().toBuffer();
  const source:MediaSource={open:async()=>Readable.from([jpeg])};
  const batch=await ingestUpdate(pool,cfg,update(1,{text:'/new'}));
  await ingestUpdate(pool,cfg,update(2,{caption:'SP: Cá mòi\nTAG: #noprice',photo:[{file_id:'synthetic-image',file_size:jpeg.length}]}));
  assert.equal((await tickIntake(pool,cfg,source,1)).advanced,1);
  assert.equal((await tickMedia(pool,cfg,1)).advanced,1);
  const a=await pool.query<{local_relpath:string;state:string;sha256:string}>(`SELECT local_relpath,state,sha256 FROM social.assets
    WHERE group_id IN (SELECT id FROM social.input_groups WHERE batch_id=$1)`,[batch.batchId]);
  assert.equal(a.rows[0]!.state,'READY');
  assert.match(a.rows[0]!.sha256,/^[0-9a-f]{64}$/u);
  const output=await readFile(join(root,a.rows[0]!.local_relpath));
  assert.equal((await sharp(output).metadata()).format,'jpeg');
  await ingestUpdate(pool,cfg,update(3,{text:'/done'}));
  assert.equal((await tickBatches(pool,10,await databaseClock(pool, 6))).blocked,1);
  assert.equal((await ingestUpdate(pool,cfg,update(4,{text:`/rights ${batch.batchId} confirm`}))).code,'RIGHTS_CONFIRMED');
  await ingestUpdate(pool,cfg,update(5,{text:'/done'}));
  assert.equal((await tickBatches(pool,10,await databaseClock(pool, 6))).sealed,1);
  const brand=await pool.query<{id:string}>('SELECT id FROM social.brands WHERE slug=$1',[slug]);
  for(const platform of ['threads','facebook_page','instagram','facebook_personal'])
    await pool.query(`INSERT INTO social.social_accounts(brand_id,platform,external_id,enabled)
      VALUES($1,$2,$3,true)`,[brand.rows[0]!.id,platform,`${slug}-${platform}`]);
  await tickStrategy(pool);
  await tickDrafts(pool,10);
  const drafts=await pool.query<{id:string;caption:string}>(`SELECT d.id,d.caption FROM social.drafts d
    JOIN social.content_plans p ON p.id=d.plan_id WHERE p.batch_id=$1`,[batch.batchId]);
  assert.equal(drafts.rowCount,4);
  assert.equal(new Set(drafts.rows.map(d=>d.caption)).size,4);
  assert.ok(drafts.rows.every(d=>!d.caption.includes('170000')));
  assert.equal((await tickApproval(pool,cfg)).advanced,4);
  const outbox=await pool.query<{state:string}>('SELECT state FROM social.telegram_outbox');
  assert.ok(outbox.rows.every(r=>r.state==='MOCK_SENT'));
  await pool.query(`UPDATE social.telegram_outbox SET state='PENDING' WHERE id=
    (SELECT id FROM social.telegram_outbox ORDER BY created_at LIMIT 1)`);
  let sends=0;
  const ambiguous={send:async()=>{sends++;throw new Error('synthetic timeout after send');}};
  assert.equal((await tickApproval(pool,cfg,ambiguous,1)).blocked,1);
  assert.equal((await tickApproval(pool,cfg,ambiguous,1)).claimed,0);
  assert.equal(sends,1);
  for(const draft of drafts.rows)
    assert.equal((await ingestUpdate(pool,cfg,update(20+id,{text:`/approve ${draft.id}`}))).code,'APPROVED');
  assert.equal((await tickScheduler(pool,10,await databaseClock(pool))).advanced,4);
  const future=await pool.query<{id:string}>(`UPDATE social.jobs SET run_at=now()+interval '1 day'
    WHERE id=(SELECT id FROM social.jobs ORDER BY id LIMIT 1) RETURNING id`);
  assert.equal((await tickPublishing(pool,cfg,2)).advanced,2);
  assert.equal((await tickPublishing(pool,cfg,2)).advanced,1);
  assert.equal((await tickPublishing(pool,cfg,2)).advanced,0);
  await pool.query(`UPDATE social.jobs SET run_at=now()-interval '1 second' WHERE id=$1`,[future.rows[0]!.id]);
  assert.equal((await tickPublishing(pool,cfg,2)).advanced,1);
  const jobs=await pool.query<{state:string}>('SELECT state FROM social.jobs');
  assert.ok(jobs.rows.every(j=>j.state==='DRY_RUN_COMPLETE'));
});

test('T09: synthetic MP4 is normalized to a vertical H.264 profile',
  {skip:spawnSync('ffmpeg',['-version'],{stdio:'ignore'}).status!==0},async()=>{
  const input=join(root,'synthetic-input.mp4');
  const generated=spawnSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','color=c=blue:s=320x240:r=30',
    '-t','5','-c:v','libx264','-pix_fmt','yuv420p','-an','-movflags','+faststart','-y',input],{timeout:30000});
  assert.equal(generated.status,0);
  const bytes=await readFile(input);
  const batch=await ingestUpdate(pool,cfg,update(50,{text:'/new'}));
  await ingestUpdate(pool,cfg,update(51,{caption:'SP: Cá hố\nTAG: #reels',video:{file_id:'synthetic-video',file_size:bytes.length}}));
  const source:MediaSource={open:async()=>Readable.from([bytes])};
  assert.equal((await tickIntake(pool,cfg,source,1)).advanced,1);
  assert.equal((await tickMedia(pool,cfg,1)).advanced,1);
  const a=await pool.query<{state:string;local_relpath:string}>(`SELECT state,local_relpath FROM social.assets WHERE telegram_file_id='synthetic-video'`);
  assert.equal(a.rows[0]!.state,'READY');
  const inspected=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height',
    '-of','json',join(root,a.rows[0]!.local_relpath)],{encoding:'utf8',timeout:20000});
  assert.equal(inspected.status,0);
  const stream=JSON.parse(inspected.stdout).streams[0] as {codec_name:string;width:number;height:number};
  assert.equal(stream.codec_name,'h264');
  assert.equal(stream.width,720);
  assert.equal(stream.height,1280);
  await ingestUpdate(pool,cfg,update(52,{text:`/rights ${batch.batchId} confirm`}));
  await ingestUpdate(pool,cfg,update(53,{text:'/done'}));
  assert.equal((await tickBatches(pool,10,await databaseClock(pool, 6))).sealed,1);
});

test('unsupported binary is rejected and never marked ready',async()=>{
  await ingestUpdate(pool,cfg,update(10,{text:'/new'}));
  await ingestUpdate(pool,cfg,update(11,{caption:'SP: Cá mòi',photo:[{file_id:'bad-image',file_size:4}]}));
  const source:MediaSource={open:async()=>Readable.from([Buffer.from('MZ00')])};
  assert.equal((await tickIntake(pool,cfg,source,1)).blocked,1);
  const q=await pool.query<{state:string;error_code:string}>(`SELECT state,error_code FROM social.assets WHERE telegram_file_id='bad-image'`);
  assert.equal(q.rows[0]!.state,'REJECTED');
  assert.equal(q.rows[0]!.error_code,'MEDIA_UNSUPPORTED');
});
