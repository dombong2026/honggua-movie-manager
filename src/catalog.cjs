'use strict';
const path=require('node:path'),crypto=require('node:crypto'),fs=require('node:fs');
const C=require('./core.cjs');
const CATEGORIES=['movie','series','animation','other'];
const GENRES=['drama','action','comedy','romance','documentary','other'];
const cleanText=(v,max=160)=>typeof v==='string'?v.replace(/[\x00-\x1f]/g,' ').trim().slice(0,max):'';
function metadata(input){
 const title=cleanText(input?.title);
 if(!title)C.fail('INVALID_SELECTION');
 const category=CATEGORIES.includes(input?.category)?input.category:'other';
 const genre=GENRES.includes(input?.genre)?input.genre:'other';
 return {title,category,genre};
}
function fromLinks(input,authorized){
 if(authorized!==true)C.fail('RIGHTS_REQUIRED');
 const meta=metadata(input);if(!Array.isArray(input.urls)||input.urls.length<1||input.urls.length>1000)C.fail('INVALID_SELECTION');
 const urls=[...new Set(input.urls.map(u=>C.parseMediaUrl(u).href))];
 const episodes=urls.map((url,i)=>{let name=path.basename(new URL(url).pathname);try{name=decodeURIComponent(name)}catch{}return {id:crypto.randomUUID(),index:i+1,title:cleanText(path.basename(name,path.extname(name)))||String(i+1),url}});
 return {id:crypto.randomUUID(),...meta,episodes,createdAt:new Date().toISOString()};
}
function fromLocal(input,files){
 const meta=metadata(input);
 const unique=[...new Set(files)].filter(f=>typeof f==='string'&&C.validMedia(f)&&fs.statSync(f).isFile());
 if(!unique.length||unique.length>1000)C.fail('INVALID_SELECTION');
 const episodes=unique.map((file,i)=>({id:crypto.randomUUID(),index:i+1,title:cleanText(path.basename(file,path.extname(file))),file}));
 return {id:crypto.randomUUID(),...meta,episodes,createdAt:new Date().toISOString()};
}
function catalogView(state,available=file=>fs.existsSync(file)){
 const collections=Array.isArray(state.collections)?state.collections:[];
 const getMedia=id=>state.media.find(m=>m.episodeId===id&&available(m.file));
 const getJobs=id=>state.jobs.filter(j=>j.episodeId===id);
 const rows=collections.map(c=>({id:c.id,title:c.title,category:c.category,genre:c.genre,episodes:c.episodes.map(ep=>{
  const media=getMedia(ep.id),j=getJobs(ep.id).find(x=>['queued','running','failed','paused'].includes(x.status));
  return {id:ep.id,index:ep.index,title:ep.title,status:media?'completed':j?.status||'missing',mediaId:media?.id||null,downloadable:!!ep.url,owned:!!media?.owned,bytes:media?.bytes||0,progress:j?.total?Math.floor(j.bytes/j.total*100):0};
 })}));
 // Older v0.0.1 data and unassigned imported/merged files remain accessible.
 const orphans=state.media.filter(m=>!m.collectionId||!collections.some(c=>c.id===m.collectionId));
 if(orphans.length)rows.unshift({id:'local',title:'',category:'other',genre:'other',episodes:orphans.map((m,i)=>({id:m.id,index:i+1,title:m.title,status:available(m.file)?'completed':'missing',mediaId:available(m.file)?m.id:null,downloadable:false,owned:!!m.owned,bytes:m.bytes||0,progress:0}))});
 return rows;
}
function plannedRows(state,collectionId,episodeIds,authorized,available=file=>fs.existsSync(file)){
 if(authorized!==true)C.fail('RIGHTS_REQUIRED');
 const c=state.collections.find(x=>x.id===collectionId);
 if(!c||!Array.isArray(episodeIds)||!episodeIds.length||episodeIds.length>1000)C.fail('INVALID_SELECTION');
 const ids=new Set(episodeIds);
 const selected=c.episodes.filter(e=>ids.has(e.id));
 if(selected.length!==ids.size)C.fail('INVALID_SELECTION');
 return selected.filter(ep=>ep.url&&!state.media.some(m=>m.episodeId===ep.id&&available(m.file))&&!state.jobs.some(j=>j.episodeId===ep.id&&['running','queued','failed','paused'].includes(j.status))).map(ep=>({url:ep.url,title:ep.title,collectionId:c.id,collectionTitle:c.title,episodeId:ep.id,episodeIndex:ep.index}));
}
const FORMATS=['{title} {episode}','{title} {episode} {name}','{name}'];
function filename(row,format=FORMATS[0]){
 const safe=C.safeName;
 const text=FORMATS.includes(format)?format:FORMATS[0];
 return safe(text.replace(/\{title\}/g,()=>row.collectionTitle||row.title).replace(/\{episode\}/g,()=>String(row.episodeIndex||1).padStart(3,'0')).replace(/\{name\}/g,()=>row.title));
}
module.exports={CATEGORIES,GENRES,FORMATS,metadata,fromLinks,fromLocal,catalogView,plannedRows,filename};
