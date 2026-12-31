'use strict';
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const https = require('node:https');
const dns = require('node:dns');
const net = require('node:net');
const { pipeline } = require('node:stream/promises');
const { Transform, Readable } = require('node:stream');
const { spawn } = require('node:child_process');
const MEDIA = new Set(['.mp4','.m4v','.mov','.webm','.mkv','.avi','.mp3','.wav','.ogg']);
const MAX_BYTES = 20 * 1024**3;
const INITIAL = {language:'en', theme:'dark', concurrency:3, directory:'', media:[], jobs:[], history:[], ffmpegPath:'', productId:''};
const fail = code => {throw Object.assign(new Error(code),{code});};
const safeName = name => String(name||'Media').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').slice(0,100)||'Media';
function validMedia(file){return MEDIA.has(path.extname(file).toLowerCase());}
function parseMediaUrl(raw){
  let u; try{u=new URL(raw)}catch{fail('INVALID_URL')}
  if(u.protocol!=='https:'||u.username||u.password||u.port&&u.port!=='443'||u.hash||!validMedia(u.pathname)||net.isIP(u.hostname.replace(/^\[|\]$/g,''))||u.hostname==='localhost'||u.hostname.endsWith('.local')||!u.hostname.includes('.')) fail('INVALID_URL');
  return u;
}
const blocked = new net.BlockList();
for(const [ip,prefix] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]])blocked.addSubnet(ip,prefix,'ipv4');
function publicLookup(host, opts, cb){
  // IPv4 only; bind the checked address to the actual TLS connection.
  dns.lookup(host,{family:4,all:true},(err,answers)=>{
    if(err)return cb(err);
    const ok=answers.filter(a=>!blocked.check(a.address,'ipv4'));
    if(!ok.length)return cb(Object.assign(new Error('PRIVATE_ADDRESS'),{code:'PRIVATE_ADDRESS'}));
    return opts?.all?cb(null,ok):cb(null,ok[0].address,4);
  });
}
function parseProductId(value){if(!/^\d{9}$/.test(value))fail('INVALID_PRODUCT');return value;}
function validateLicenseKey(key){if(!/^BAM-[A-F0-9]{48}$/.test(key))fail('INVALID_LICENSE');return key;}
function parseState(raw){
  const data={...INITIAL,...raw};
  data.language=['en','km'].includes(data.language)?data.language:'en';
  data.theme=['dark','light'].includes(data.theme)?data.theme:'dark';
  data.concurrency=Math.max(1,Math.min(10,Math.trunc(Number(data.concurrency)||3)));
  data.media=Array.isArray(data.media)?data.media:[];data.history=Array.isArray(data.history)?data.history:[];
  data.jobs=Array.isArray(data.jobs)?data.jobs.map(j=>['running','queued'].includes(j.status)?{...j,status:'paused'}:j):[];
  return data;
}
class Store{
  constructor(file){this.file=file;this.state=parseState({});try{this.state=parseState(JSON.parse(fs.readFileSync(file,'utf8')))}catch(e){if(e.code!=='ENOENT' && fs.existsSync(file)){fs.copyFileSync(file,file+'.corrupt-'+Date.now())}}}
  save(){fs.mkdirSync(path.dirname(this.file),{recursive:true});const t=this.file+'.tmp';fs.writeFileSync(t,JSON.stringify(this.state,null,2),{mode:0o600});fs.renameSync(t,this.file);}
}
function requestMedia(u,signal,request=https.get){
  return new Promise((resolve,reject)=>{
    const req=request(u,{signal,lookup:publicLookup,autoSelectFamily:false,headers:{'Accept':'video/*,audio/*,application/octet-stream'}},res=>{
      if(res.statusCode!==200){res.destroy();return reject(Object.assign(new Error('HTTP_ERROR'),{code:'HTTP_ERROR'}))}
      const type=String(res.headers['content-type']||'').split(';')[0].trim().toLowerCase();
      if(!/^(video|audio)\//.test(type)&&type!=='application/octet-stream'){res.destroy();return reject(Object.assign(new Error('INVALID_MEDIA'),{code:'INVALID_MEDIA'}))}
      const n=Number(res.headers['content-length']||0);
      if(!Number.isFinite(n)||n<0||n>MAX_BYTES){res.destroy();return reject(Object.assign(new Error('TOO_LARGE'),{code:'TOO_LARGE'}))}
      resolve({stream:res,total:n});
    });
    req.on('error',reject);req.setTimeout(30000,()=>req.destroy(new Error('TIMEOUT')));
  });
}
async function downloadMedia({url,file,signal,onProgress},request=requestMedia){
  const u=parseMediaUrl(url);const tmp=file+'.part';
  let count=0,last=0;await fsp.mkdir(path.dirname(file),{recursive:true});
  // Exclusive temporary file prevents overwriting a previously existing file.
  const handle=await fsp.open(tmp,'wx',0o600);
  try{
    const {stream,total}=await request(u,signal);
    const meter=new Transform({transform(chunk,enc,cb){count+=chunk.length;if(count>MAX_BYTES){return cb(new Error('TOO_LARGE'))}if(Date.now()-last>200){last=Date.now();onProgress(count,total)}cb(null,chunk)}});
    await pipeline(stream,meter,handle.createWriteStream({autoClose:true}),{signal});
    if(count===0||total&&count!==total)fail('INCOMPLETE');
    await handle.close();
    await fsp.link(tmp,file);await fsp.unlink(tmp);onProgress(count,total||count);
    return count;
  }catch(e){await handle.close().catch(()=>{});await fsp.rm(tmp,{force:true}).catch(()=>{});throw e;}
}
function run(bin,args,signal){
  return new Promise((resolve,reject)=>{
    const p=spawn(bin,args,{signal,windowsHide:true,stdio:['ignore','ignore','pipe']});let log='';
    p.stderr.on('data',d=>{log=(log+d.toString()).slice(-4000)});
    p.on('error',()=>reject(Object.assign(new Error('FFMPEG_UNAVAILABLE'),{code:'FFMPEG_UNAVAILABLE'})));
    p.on('close',code=>code===0?resolve():reject(Object.assign(new Error('MERGE_FAILED'),{code:'MERGE_FAILED'})));
  });
}
async function mergeMedia(files,output,mode,bin='ffmpeg',signal){
  if(files.length<2||files.length>1000||files.some(f=>!validMedia(f)||/[\r\n]/.test(f)))fail('INVALID_SELECTION');
  if(path.extname(output).toLowerCase()!=='.mp4'||files.includes(output))fail('INVALID_SELECTION');
  const dir=await fsp.mkdtemp(path.join(require('node:os').tmpdir(),'honggua-'));
  const list=path.join(dir,'concat.txt');const out=path.join(path.dirname(output),'.honggua-'+crypto.randomUUID()+'.mp4');
  try{
    await fsp.writeFile(list,files.map(f=>"file '"+f.replace(/'/g,"'\\''")+"'").join('\n'));
    await run(bin,['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','file','-f','concat','-safe','0','-i',list,...(mode==='convert'?['-c:v','libx264','-c:a','aac']:['-c','copy']),'-movflags','+faststart','-n',out],signal);
    const stat=await fsp.stat(out);if(!stat.size)fail('MERGE_FAILED');
    if(signal?.aborted)fail('ACCESS_REQUIRED');await fsp.link(out,output);return stat.size;
  }finally{await fsp.rm(dir,{recursive:true,force:true});await fsp.rm(out,{force:true}).catch(()=>{});}
}

async function transcodeMedia(file,output,bin='ffmpeg',signal){
 if(!validMedia(file)||path.extname(output).toLowerCase()!=='.mp4'||file===output)fail('INVALID_SELECTION');
 const out=path.join(path.dirname(output),'.honggua-'+crypto.randomUUID()+'.mp4');
 try{await run(bin,['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','file','-i',file,'-map','0:v:0?','-map','0:a:0?','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart','-n',out],signal);const stat=await fsp.stat(out);if(!stat.size)fail('MERGE_FAILED');if(signal?.aborted)fail('ACCESS_REQUIRED');await fsp.link(out,output);return stat.size}finally{await fsp.rm(out,{force:true}).catch(()=>{})}
}
const types={'.mp4':'video/mp4','.m4v':'video/mp4','.mov':'video/quicktime','.webm':'video/webm','.mkv':'video/x-matroska','.avi':'video/x-msvideo','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg'};
async function mediaResponse(file,request){
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
  const stat=await fsp.stat(file);
  if(!stat.isFile()||!validMedia(file))return new Response(null,{status:404});
  const size=stat.size, headers={'Content-Type':types[path.extname(file).toLowerCase()],'Accept-Ranges':'bytes','Cache-Control':'no-store'};
  const range=request.headers.get('range');
  let start=0,end=size-1,status=200;
  if(range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(range);
    if(!m||!m[1]&&!m[2]||size===0)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
    if(!m[1]){start=Math.max(0,size-Number(m[2]));}else{start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]));}
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
    status=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
  }
  headers['Content-Length']=String(Math.max(0,end-start+1));
  return new Response(request.method==='HEAD'||!size?null:Readable.toWeb(fs.createReadStream(file,{start,end})),{status,headers});
}

const BAMBODIA='https://bambodia.com';
function marketplaceOrigin(value){try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||u.origin!==value)fail('PRODUCT_NOT_CONFIGURED');return u.origin}catch{fail('PRODUCT_NOT_CONFIGURED')}}
function licenseHeaders(productId,key,device){parseProductId(productId);validateLicenseKey(key);if(!/^[a-f0-9]{64}$/.test(device))fail('INVALID_DEVICE');return {'Authorization':'Bearer '+key,'X-Bambodia-Product':productId,'X-Bambodia-Installation-Key':device,'Accept':'application/json','Content-Type':'application/json'};}
function retryDelay(response){
  const raw=response.headers?.get('retry-after');if(!raw)return 60000;
  const n=/^\d+$/.test(raw)?Number(raw)*1000:Date.parse(raw)-Date.now();
  return Number.isFinite(n)?Math.min(900000,Math.max(1000,n)):60000;
}
async function licenseRequest(action,productId,key,device,fetcher=fetch,origin=BAMBODIA){
  if(!['activate','validate','deactivate'].includes(action))fail('INVALID_ACTION');
  const headers=licenseHeaders(productId,key,device);
  let response;try{response=await fetcher(marketplaceOrigin(origin)+'/api/v1/licenses/device/'+action,{method:'POST',headers,body:'{}',redirect:'error',signal:AbortSignal.timeout(12000)});}catch{fail('LICENSE_NETWORK')}
  if(response.status!==200){
    if([401,403].includes(response.status))fail('LICENSE_REJECTED');
    if(response.status===409)fail('LICENSE_CONFLICT');
    if([400,422].includes(response.status))fail('LICENSE_INVALID_REQUEST');
    if(response.status===429)throw Object.assign(new Error('LICENSE_THROTTLED'),{code:'LICENSE_THROTTLED',retryAfterMs:retryDelay(response)});
    fail('LICENSE_NETWORK');
  }
  const data=await response.json().catch(()=>null);
  const expected={activate:'activated',validate:'active',deactivate:'deactivated'}[action];
  if(data?.valid!==true||data?.status!==expected)fail('LICENSE_RESPONSE_INVALID');
  if(action==='deactivate')return {status:expected,checkAgainSeconds:0};
  if(String(data.product_id)!==productId||!['regular','extended'].includes(data.tier))fail('LICENSE_RESPONSE_INVALID');
  const seconds=data.check_again_after_seconds;
  if(!Number.isSafeInteger(seconds)||seconds<=0)fail('LICENSE_RESPONSE_INVALID');
  return {status:expected,tier:data.tier,checkAgainSeconds:Math.min(21600,seconds),checkedAt:new Date().toISOString()};
}
module.exports={MEDIA,MAX_BYTES,INITIAL,Store,parseState,safeName,validMedia,parseMediaUrl,publicLookup,downloadMedia,mergeMedia,transcodeMedia,mediaResponse,parseProductId,validateLicenseKey,licenseHeaders,licenseRequest,BAMBODIA,marketplaceOrigin,fail};
