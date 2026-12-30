'use strict';
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),{execFile}=require('node:child_process');
const {validMedia,fail,safeName}=require('./core.cjs');
const clean=(v,max=100)=>typeof v==='string'?v.trim().slice(0,max):'';
function metadata(raw={}){
 if(!raw||typeof raw!=='object')fail('INVALID_SELECTION');
 const episode=raw.episode===''||raw.episode==null?null:Number(raw.episode);
 if(episode!==null&&(!Number.isSafeInteger(episode)||episode<1||episode>99999))fail('INVALID_SELECTION');
 return {collection:clean(raw.collection),category:clean(raw.category),episode};
}
function infer(file,collection=''){
 const title=path.basename(file,path.extname(file));
 const match=title.match(/(?:^|[\s._-])(?:ep(?:isode)?|e)[\s._-]*([0-9]{1,5})(?:$|[\s._-])/i);
 return metadata({collection,episode:match&&Number(match[1])||null});
}
async function scanFolder(root,{limit=10000}={}){
 const result=[],stack=[root];let visited=0;
 while(stack.length){const dir=stack.pop();for(const e of await fsp.readdir(dir,{withFileTypes:true})){
  if(++visited>limit)fail('SCAN_LIMIT');const f=path.join(dir,e.name);
  if(e.isSymbolicLink())continue;
  if(e.isDirectory())stack.push(f);else if(e.isFile()&&validMedia(f))result.push({file:f,...infer(f,path.basename(path.dirname(f)))});
 }}
 return result.sort((a,b)=>a.file.localeCompare(b.file,undefined,{numeric:true}));
}
function batchRows(rows,info,filename='title'){
 if(!Array.isArray(rows)||rows.length<1||rows.length>1000)fail('INVALID_SELECTION');
 const meta=metadata(info),start=meta.episode;
 if(start!==null&&start+rows.length-1>99999)fail('INVALID_SELECTION');
 if(!['title','episode'].includes(filename))fail('INVALID_SELECTION');
 return rows.map((row,i)=>{if(!row||typeof row.url!=='string')fail('INVALID_URL');const episode=start===null?null:start+i;
 return {...row,collection:meta.collection,category:meta.category,episode,filename:filename==='episode'&&episode!==null?safeName((meta.collection||'Episode')+' - '+String(episode).padStart(3,'0')):''}});
}
function executableVersion(bin){
 return new Promise(resolve=>execFile(bin,['-version'],{windowsHide:true,timeout:5000,maxBuffer:128000},(e,stdout)=>resolve(!e&&/^ffmpeg version /i.test(stdout)?stdout.split(/\r?\n/)[0].slice(0,180):null)));
}
async function detectFFmpeg(bin='ffmpeg'){const version=await executableVersion(bin);return {available:!!version,version:version||'',path:bin}}
module.exports={metadata,infer,scanFolder,batchRows,detectFFmpeg};
