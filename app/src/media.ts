import {createHash,randomUUID} from 'node:crypto';
import {createWriteStream} from 'node:fs';
import {link,mkdir,rm,stat,statfs} from 'node:fs/promises';
import {join} from 'node:path';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {spawn} from 'node:child_process';
import sharp from 'sharp';
import type pg from 'pg';
import type {Config} from './config.js';

type Kind='photo'|'video';
export interface MediaSource {
  open(fileId:string, maxBytes:number):Promise<Readable>;
}
export class TelegramMediaSource implements MediaSource {
  constructor(private cfg:Config) {}
  async open(fileId:string,maxBytes:number):Promise<Readable> {
    const base=`https://api.telegram.org/bot${this.cfg.TELEGRAM_BOT_TOKEN}`;
    const meta=await fetch(`${base}/getFile?file_id=${encodeURIComponent(fileId)}`,{signal:AbortSignal.timeout(30000),redirect:'error'});
    if (!meta.ok) throw new Error('TELEGRAM_FILE_METADATA_FAILED');
    const data=await meta.json() as {ok:boolean;result?:{file_path?:string;file_size?:number}};
    const path=data.result?.file_path;
    if (!data.ok || !path || !/^[A-Za-z0-9_./-]+$/u.test(path) || path.split('/').some(p=>p==='..' || p===''))
      throw new Error('TELEGRAM_FILE_PATH_INVALID');
    if ((data.result?.file_size ?? 0)>maxBytes) throw new Error('MEDIA_TOO_LARGE');
    const encoded=path.split('/').map(encodeURIComponent).join('/');
    const response=await fetch(`https://api.telegram.org/file/bot${this.cfg.TELEGRAM_BOT_TOKEN}/${encoded}`,
      {signal:AbortSignal.timeout(120000),redirect:'error'});
    if (!response.ok || !response.body) throw new Error('TELEGRAM_FILE_DOWNLOAD_FAILED');
    return Readable.fromWeb(response.body as never);
  }
}
interface AssetRow {id:string;fence:string;telegram_file_id:string;media_kind:Kind;file_id:string|null;local_relpath:string|null}
async function exclusive<T>(pool:pg.Pool,key:string,work:()=>Promise<T>):Promise<T|null>{
  const c=await pool.connect();
  try {
    const q=await c.query<{ok:boolean}>('SELECT pg_try_advisory_lock(hashtext($1)) AS ok',[key]);
    if(!q.rows[0]?.ok) return null;
    try{return await work();}
    finally{await c.query('SELECT pg_advisory_unlock(hashtext($1))',[key]);}
  } finally {c.release();}
}
async function freeDisk(cfg:Config,reserveBytes:bigint) {
  const s=await statfs(cfg.MEDIA_ROOT,{bigint:true});
  const available=s.bavail*s.bsize;
  const total=s.blocks*s.bsize;
  const min=BigInt(cfg.DISK_MIN_FREE_GB)*1000000000n;
  if (available<reserveBytes || available-reserveBytes<min || (available-reserveBytes)*100n<total*15n) throw new Error('DISK_LOW');
}
async function claim(pool:pg.Pool,states:string[],nextState:string):Promise<AssetRow|null> {
  const q=await pool.query<AssetRow>(`UPDATE social.assets SET state=$2,lease_until=now()+interval '3 minutes',
    fence=fence+1,attempt_count=attempt_count+1
    WHERE id=(SELECT id FROM social.assets WHERE state=ANY($1::text[]) AND next_action_at<=now()
      AND (lease_until IS NULL OR lease_until<now()) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
    RETURNING id,fence,telegram_file_id,media_kind,file_id,local_relpath`,[states,nextState]);
  return q.rows[0]??null;
}
async function fail(pool:pg.Pool,a:AssetRow,code:string,retryable:boolean) {
  await pool.query(`UPDATE social.assets SET state=CASE WHEN $3 AND attempt_count<3 THEN 'RETRY_WAIT' ELSE 'REJECTED' END,
    error_code=$4,lease_until=NULL,next_action_at=now()+interval '30 seconds' * attempt_count
    WHERE id=$1 AND fence=$2`,[a.id,a.fence,retryable,code]);
}
function errorCode(error:unknown):string {
  const message=error instanceof Error?error.message:'';
  return ['DISK_LOW','MEDIA_TOO_LARGE','MEDIA_UNSUPPORTED','TELEGRAM_FILE_PATH_INVALID',
    'TELEGRAM_FILE_METADATA_FAILED','TELEGRAM_FILE_DOWNLOAD_FAILED','MEDIA_INVALID'].includes(message)
    ? message:'MEDIA_FAILED';
}
function mimeOf(bytes:Buffer,kind:Kind):{mime:string;ext:string} {
  if (kind==='photo' && bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff) return {mime:'image/jpeg',ext:'jpg'};
  if (kind==='photo' && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return {mime:'image/png',ext:'png'};
  if (kind==='video' && bytes.subarray(4,8).toString('ascii')==='ftyp') return {mime:'video/mp4',ext:'mp4'};
  throw new Error('MEDIA_UNSUPPORTED');
}
async function download(cfg:Config,source:MediaSource,a:AssetRow) {
  await mkdir(join(cfg.MEDIA_ROOT,'incoming'),{recursive:true});
  await mkdir(join(cfg.MEDIA_ROOT,'raw'),{recursive:true});
  const maxBytes=Math.min(cfg.FILE_MAX_MB*1000000,cfg.TELEGRAM_MODE==='cloud_poll'?20000000:cfg.FILE_MAX_MB*1000000);
  await freeDisk(cfg,BigInt(maxBytes));
  const temp=join(cfg.MEDIA_ROOT,'incoming',`${randomUUID()}.part`);
  const digest=createHash('sha256');
  let count=0;
  const head:Buffer[]=[];
  try {
    const src=await source.open(a.telegram_file_id,maxBytes);
    const limiter=new Transform({transform(chunk:Buffer,_encoding,callback){
      count+=chunk.length;
      if(count>maxBytes) return callback(new Error('MEDIA_TOO_LARGE'));
      digest.update(chunk);
      if(head.reduce((n,b)=>n+b.length,0)<16) head.push(chunk.subarray(0,16));
      callback(null,chunk);
    }});
    await pipeline(src,limiter,createWriteStream(temp,{flags:'wx'}));
    if(!count) throw new Error('MEDIA_INVALID');
    const magic=mimeOf(Buffer.concat(head).subarray(0,16),a.media_kind);
    const sha=digest.digest('hex');
    const relative=`raw/${sha}.${magic.ext}`;
    const target=join(cfg.MEDIA_ROOT,relative);
    try {await link(temp,target);} catch(e) { if((e as NodeJS.ErrnoException).code!=='EEXIST') throw e; }
    return {sha,bytes:count,mime:magic.mime,relative};
  } finally {await rm(temp,{force:true});}
}
export async function tickIntake(pool:pg.Pool,cfg:Config,source:MediaSource=new TelegramMediaSource(cfg),maxItems=5) {
  return await exclusive(pool,'social-media-intake',async()=>{
  let advanced=0,blocked=0;
  for(let i=0;i<maxItems;i++) {
    const a=await claim(pool,['RECEIVED','RETRY_WAIT','DOWNLOADING'],'DOWNLOADING');
    if(!a) break;
    try {
      const file=await download(cfg,source,a);
      const c=await pool.connect();
      try {
        await c.query('BEGIN');
        const q=await c.query<{id:string}>(`INSERT INTO social.files(sha256,bytes,mime,local_relpath)
          VALUES($1,$2,$3,$4) ON CONFLICT(sha256) DO UPDATE SET sha256=EXCLUDED.sha256 RETURNING id`,
          [file.sha,file.bytes,file.mime,file.relative]);
        await c.query(`UPDATE social.assets SET file_id=$3,bytes=$4,sha256=$5,state='VALIDATING',
          lease_until=NULL,error_code=NULL WHERE id=$1 AND fence=$2`,[a.id,a.fence,q.rows[0]!.id,file.bytes,file.sha]);
        await c.query('COMMIT');
        advanced++;
      } catch(e) {await c.query('ROLLBACK');throw e;} finally {c.release();}
    } catch(e) {
      const code=errorCode(e);
      await fail(pool,a,code,!['MEDIA_TOO_LARGE','MEDIA_UNSUPPORTED','MEDIA_INVALID','TELEGRAM_FILE_PATH_INVALID'].includes(code));
      blocked++;
    }
  }
  return {claimed:advanced+blocked,advanced,blocked};
  })??{claimed:0,advanced:0,blocked:0};
}
async function processCommand(command:string,args:string[],timeoutMs:number):Promise<string> {
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{stdio:['ignore','pipe','ignore'],windowsHide:true});
    let stdout='';
    const timer=setTimeout(()=>child.kill('SIGKILL'),timeoutMs);
    child.stdout.on('data',(chunk:Buffer)=>{stdout+=chunk.toString();if(stdout.length>100000) child.kill('SIGKILL');});
    child.once('error',e=>{clearTimeout(timer);reject(e);});
    child.once('close',code=>{clearTimeout(timer);if(code===0) resolve(stdout);else reject(new Error('MEDIA_INVALID'));});
  });
}
async function normalize(cfg:Config,a:AssetRow,rawPath:string) {
  await mkdir(join(cfg.MEDIA_ROOT,'processed'),{recursive:true});
  const temp=join(cfg.MEDIA_ROOT,'processed',`${randomUUID()}.part`);
  const output=join(cfg.MEDIA_ROOT,'processed',`${a.id}-${a.fence}.${a.media_kind==='photo'?'jpg':'mp4'}`);
  try {
    if(a.media_kind==='photo') {
      const meta=await sharp(rawPath,{limitInputPixels:40000000,failOn:'error'}).metadata();
      if(!meta.width || !meta.height || meta.width<16 || meta.height<16) throw new Error('MEDIA_INVALID');
      await sharp(rawPath,{limitInputPixels:40000000,failOn:'error'}).rotate()
        .resize({width:1080,height:1350,fit:'inside',withoutEnlargement:true})
        .jpeg({quality:82,mozjpeg:true}).toFile(temp);
    } else {
      const data=JSON.parse(await processCommand('ffprobe',['-v','error','-show_format','-show_streams','-of','json',rawPath],20000)) as {
        format?:{duration?:string};streams?:{codec_type?:string}[]};
      const duration=Number(data.format?.duration);
      if(!Number.isFinite(duration) || duration<=0 || duration>60 || !data.streams?.some(s=>s.codec_type==='video')) throw new Error('MEDIA_INVALID');
      await processCommand('ffmpeg',['-nostdin','-hide_banner','-v','error','-i',rawPath,'-map','0:v:0','-map','0:a:0?',
        '-map_metadata','-1','-map_chapters','-1','-vf','scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1',
        '-c:v','libx264','-preset','fast','-crf','23','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','128k','-ar','48000',
        '-movflags','+faststart','-f','mp4','-y',temp],180000);
      await processCommand('ffprobe',['-v','error','-show_streams','-of','json',temp],20000);
    }
    const outputBytes=(await stat(temp)).size;
    if(outputBytes<=0 || outputBytes>cfg.FILE_MAX_MB*1000000) throw new Error('MEDIA_INVALID');
    await link(temp,output);
    return `processed/${output.split(/[\\/]/u).pop()!}`;
  } finally {await rm(temp,{force:true});}
}
export async function tickMedia(pool:pg.Pool,cfg:Config,maxItems=3) {
  return await exclusive(pool,'social-media-process',async()=>{
  let advanced=0,blocked=0;
  for(let i=0;i<maxItems;i++) {
    const a=await claim(pool,['VALIDATING','PROCESSING'],'PROCESSING');
    if(!a) break;
    try {
      const q=await pool.query<{local_relpath:string}>('SELECT local_relpath FROM social.files WHERE id=$1',[a.file_id]);
      if(!q.rows[0]) throw new Error('MEDIA_INVALID');
      const rel=await normalize(cfg,a,join(cfg.MEDIA_ROOT,q.rows[0].local_relpath));
      await pool.query(`UPDATE social.assets SET local_relpath=$3,state='READY',lease_until=NULL,error_code=NULL
        WHERE id=$1 AND fence=$2`,[a.id,a.fence,rel]);
      advanced++;
    } catch(e) {await fail(pool,a,errorCode(e),false);blocked++;}
  }
  return {claimed:advanced+blocked,advanced,blocked};
  })??{claimed:0,advanced:0,blocked:0};
}
