'use strict';
// Independently authored adapter for a provider-authorized JSON catalog.
// No private platform API, session impersonation, protected-stream extraction or decryption.
const https=require('node:https'),net=require('node:net'),crypto=require('node:crypto');
const {publicLookup,parseMediaUrl,fail}=require('./core.cjs');
const MAX_JSON=12*1024*1024,MAX_POSTER=2*1024*1024,TTL=10*60*1000;
const KINDS=['movie','drama','series','animation'];
const ID=/^[a-zA-Z0-9_-]{1,100}$/;
const clean=(value,max)=>typeof value==='string'&&value.trim().length<=max?value.trim():'';
function publicUrl(raw,{feed=false}={}){
 if(typeof raw!=='string'||raw.length>2048)fail('CATALOG_INVALID_URL');
 let u;try{u=new URL(raw)}catch{fail('CATALOG_INVALID_URL')}
 if(u.protocol!=='https:'||u.username||u.password||u.hash||u.port&&u.port!=='443'||net.isIP(u.hostname.replace(/^\[|\]$/g,''))||!u.hostname.includes('.')||u.hostname.endsWith('.local')||u.hostname.endsWith('.localhost')||u.hostname.endsWith('.')||(feed&&u.search))fail('CATALOG_INVALID_URL');
 return u.href;
}
function localized(raw,max,required=true){
 const value={en:clean(raw?.en,max),km:clean(raw?.km,max)};
 if(required&&(!value.en||!value.km))fail('CATALOG_INVALID');
 return value;
}
function date(raw){if(typeof raw!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(raw)||!Number.isFinite(Date.parse(raw))||new Date(raw+'T00:00:00Z').toISOString().slice(0,10)!==raw)fail('CATALOG_INVALID');return raw}
function normalize(raw){
 if(raw?.version!==1||!Array.isArray(raw.titles)||raw.titles.length>5000)fail('CATALOG_INVALID');
 const provider=clean(raw.provider,120);if(!provider)fail('CATALOG_INVALID');
 let count=0;const ids=new Set();
 const titles=raw.titles.map(t=>{
  if(!t||!ID.test(t.id||'')||ids.has(t.id)||!KINDS.includes(t.kind)||!Array.isArray(t.episodes)||t.episodes.length>1000)fail('CATALOG_INVALID');
  ids.add(t.id);
  const episodeIds=new Set();
  const episodes=t.episodes.map(e=>{
   if(++count>100000||!e||!Number.isSafeInteger(e.number)||e.number<1||e.number>99999||episodeIds.has(e.number))fail('CATALOG_INVALID');
   episodeIds.add(e.number);const title=localized(e.title,200,false);
   // A URL is accepted only with the provider's explicit download permission.
   const downloadable=e.downloadAllowed===true;
   const url=downloadable?parseMediaUrl(publicUrl(e.downloadUrl)).href:null;
   if(downloadable&&!/\.(mp4|m4v|mov|webm|mkv|avi)$/i.test(new URL(url).pathname))fail('CATALOG_INVALID');
   return {number:e.number,title,quality:clean(e.quality,30),downloadable,url};
  }).sort((a,b)=>a.number-b.number);
  const rank=t.rank==null?null:t.rank;if(rank!==null&&(!Number.isSafeInteger(rank)||rank<1))fail('CATALOG_INVALID');
  return {id:t.id,title:localized(t.title,200),description:localized(t.description,1500,false),genre:localized(t.genre,80,false),kind:t.kind,releaseDate:date(t.releaseDate),rank,poster:t.posterUrl?publicUrl(t.posterUrl):null,episodes};
 });
 return {provider,titles};
}
function requestBytes(url,{max,types,timeout=12000,request=https.get}){
 return new Promise((resolve,reject)=>{
  const signal=AbortSignal.timeout(timeout);
  let req;try{req=request(url,{signal,lookup:publicLookup,autoSelectFamily:false,headers:{Accept:types.join(', ')}},res=>{
   const rejectResponse=code=>{res.destroy();reject(Object.assign(new Error(code),{code}))};
   const type=String(res.headers['content-type']||'').split(';')[0].trim().toLowerCase(),size=Number(res.headers['content-length']||0);
   if(res.statusCode!==200)return rejectResponse('CATALOG_NETWORK');
   if(!types.includes(type)||!Number.isFinite(size)||size<0||size>max)return rejectResponse('CATALOG_INVALID');
   const parts=[];let total=0;res.on('data',b=>{total+=b.length;if(total>max)return rejectResponse('CATALOG_INVALID');parts.push(b)});
   res.on('error',reject);res.on('end',()=>{if(!total||size&&size!==total)return reject(Object.assign(new Error('CATALOG_INVALID'),{code:'CATALOG_INVALID'}));resolve({type,bytes:Buffer.concat(parts)})});
  });req.on('error',reject)}catch(e){reject(e)}
 });
}
function identity(source,id){return crypto.createHash('sha256').update(source+'\n'+id).digest('hex')}
function libraryStatus(key,number,media,jobs){
 if(media.some(m=>m.catalogKey===key&&m.episode===number&&m.available))return 'downloaded';
 const j=jobs.find(j=>j.catalogKey===key&&j.episode===number&&j.status!=='completed');
 return j?j.status:'available';
}
function catalogList(catalog,source,params={},media=[],jobs=[],now=Date.now()){
 const {mode='browse',query='',kind='',genre='',days=7,page=1}=params||{};
 if(!['browse','ranking','new'].includes(mode)||typeof query!=='string'||query.length>200||kind&&!KINDS.includes(kind)||typeof genre!=='string'||genre.length>160||![7,14,30,90].includes(days)||!Number.isSafeInteger(page)||page<1||page>10000)fail('CATALOG_INVALID');
 const q=query.trim().toLocaleLowerCase();
 const genres=[...new Map(catalog.titles.filter(t=>t.genre.en||t.genre.km).map(t=>[t.genre.en||t.genre.km,t.genre])).entries()].sort((a,b)=>a[0].localeCompare(b[0]));
 let matched=catalog.titles.filter(t=>(!kind||t.kind===kind)&&(!genre||(t.genre.en||t.genre.km)===genre)&&(!q||[t.id,t.title.en,t.title.km,t.genre.en,t.genre.km].some(s=>s.toLocaleLowerCase().includes(q))));
 if(mode==='ranking')matched=matched.filter(t=>t.rank!==null).sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id));
 else if(mode==='new')matched=matched.filter(t=>{const release=Date.parse(t.releaseDate),today=new Date(now).toISOString().slice(0,10);return release<=Date.parse(today)&&release>=Date.parse(today)-(days-1)*86400000}).sort((a,b)=>b.releaseDate.localeCompare(a.releaseDate)||a.id.localeCompare(b.id));
 const total=matched.length,pages=Math.max(1,Math.ceil(total/24)),current=Math.min(page,pages);
 return {provider:catalog.provider,total,pages,page:current,genres,items:matched.slice((current-1)*24,current*24).map(t=>{
  const key=identity(source,t.id);return {id:t.id,title:t.title,genre:t.genre,kind:t.kind,releaseDate:t.releaseDate,rank:t.rank,poster:!!t.poster,episodeCount:t.episodes.length,downloaded:t.episodes.filter(e=>libraryStatus(key,e.number,media,jobs)==='downloaded').length};
 })};
}
const EMPTY={provider:'',titles:[]};
class Catalog{
 constructor({getSource,fetchBytes=requestBytes,now=()=>Date.now()}){this.getSource=getSource;this.fetchBytes=fetchBytes;this.now=now;this.data=EMPTY;this.source='';this.loadedAt=0;this.error='';this.pending=null;this.posterCache=new Map();this.revision=0}
 reset(){this.data=EMPTY;this.source='';this.loadedAt=0;this.error='';this.pending=null;this.posterCache.clear();this.revision++}
 async refresh(force=false){
  const raw=this.getSource();if(!raw){this.reset();return}
  const source=publicUrl(raw,{feed:true});if(source!==this.source){this.reset();this.source=source}
  if(this.pending)return this.pending;
  if(!force&&this.loadedAt&&this.now()-this.loadedAt<TTL)return;
  const rev=this.revision;
  const pending=(async()=>{try{
   const {bytes}=await this.fetchBytes(source,{max:MAX_JSON,types:['application/json']});
   let data;try{data=normalize(JSON.parse(bytes.toString('utf8')))}catch{fail('CATALOG_INVALID')}
   if(rev!==this.revision)return;
   this.data=data;this.loadedAt=this.now();this.error='';this.posterCache.clear();
  }catch(e){if(rev===this.revision)this.error=['CATALOG_INVALID','CATALOG_INVALID_URL'].includes(e?.code)?e.code:'CATALOG_NETWORK'}
  finally{if(rev===this.revision)this.pending=null}})();
  this.pending=pending;return pending;
 }
 status(){return {configured:!!this.getSource(),loadedAt:this.loadedAt,error:this.error,source:this.getSource()||''}}
 list(params,media,jobs){return {...this.status(),...catalogList(this.data,this.source,params,media,jobs,this.now())}}
 title(id){if(typeof id!=='string'||!ID.test(id))fail('CATALOG_NOT_FOUND');const t=this.data.titles.find(t=>t.id===id);if(!t)fail('CATALOG_NOT_FOUND');return t}
 detail(id,media,jobs){
  const t=this.title(id),key=identity(this.source,id);
  return {id:t.id,title:t.title,description:t.description,genre:t.genre,kind:t.kind,poster:!!t.poster,releaseDate:t.releaseDate,rank:t.rank,episodes:t.episodes.map(({url,...e})=>({...e,status:libraryStatus(key,e.number,media,jobs)}))};
 }
 rows(id,numbers,media,jobs,lang){
  // No downloads from stale or rejected manifests; refresh must succeed first.
  if(!this.loadedAt||this.error||this.now()-this.loadedAt>=TTL||this.getSource()!==this.source)fail('CATALOG_NETWORK');
  if(!Array.isArray(numbers)||!numbers.length||numbers.length>1000||numbers.some(n=>!Number.isSafeInteger(n))||new Set(numbers).size!==numbers.length)fail('CATALOG_INVALID');
  const t=this.title(id),key=identity(this.source,id);
  const selected=numbers.map(n=>{const e=t.episodes.find(e=>e.number===n);if(!e||!e.downloadable||!e.url)fail('CATALOG_NOT_ALLOWED');return e});
  const rows=selected.filter(e=>libraryStatus(key,e.number,media,jobs)==='available').map(e=>({catalogKey:key,url:e.url,episode:e.number,collection:t.title.en,category:t.genre.en||t.kind,title:(t.title[lang]||t.title.en)+' - '+String(e.number).padStart(3,'0')}));
  if(!rows.length)fail('CATALOG_ALREADY_ADDED');return rows;
 }
 async poster(id){
  const t=this.title(id);if(!t.poster)fail('CATALOG_NOT_FOUND');
  const hit=this.posterCache.get(t.poster);if(hit)return hit;
  const rev=this.revision;const r=await this.fetchBytes(t.poster,{max:MAX_POSTER,types:['image/jpeg','image/png','image/webp']});
  // Reject forged media types and never allow SVG/HTML. Chromium handles decoding.
  const b=r.bytes,valid=r.type==='image/jpeg'?b[0]===255&&b[1]===216:r.type==='image/png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP';
  if(!valid||rev!==this.revision)fail('CATALOG_INVALID');
  if(this.posterCache.size>=24)this.posterCache.delete(this.posterCache.keys().next().value);this.posterCache.set(t.poster,r);return r;
 }
}
module.exports={Catalog,normalize,publicUrl,requestBytes,catalogList,identity,libraryStatus,TTL,KINDS};
