'use strict';
// Test-only HTTPS transport. Never shipped; no external video is accessed.
const https=require('node:https'),fs=require('node:fs'),{Readable}=require('node:stream'),{EventEmitter}=require('node:events');
const SOURCE='https://catalog.example.org/authorized.json',VIDEO='https://media.example.org/generated.mp4',POSTER='https://media.example.org/generated.png';
function installCatalogFixture(clip){
 const original=https.get,video=fs.readFileSync(clip);
 const today=new Date().toISOString().slice(0,10);
 const data={version:1,provider:'Isolated authorized catalog QA',titles:[{id:'synthetic-drama',title:{en:'Synthetic drama QA',km:'រឿងសាកល្បង'},description:{en:'Generated silent clip fixture',km:'វីដេអូសាកល្បង'},genre:{en:'Drama',km:'រឿងភាគ'},kind:'drama',releaseDate:today,rank:1,posterUrl:POSTER,episodes:[{number:1,title:{en:'Generated clip',km:'វីដេអូសាកល្បង'},downloadAllowed:true,downloadUrl:VIDEO,quality:'Test'},{number:2,title:{en:'Unavailable',km:'មិនមាន'},downloadAllowed:false,downloadUrl:VIDEO}]}]};
 // 1x1 locally generated PNG; never a real movie poster.
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8LQAAAAASUVORK5CYII=','base64');
 const qa=global.__hgmCatalogFixture={calls:[],offline:false};
 https.get=function(url,options,callback){
  const value=String(url);
  if(![SOURCE,VIDEO,POSTER].includes(value))return original.apply(this,arguments);
  qa.calls.push(value);const req=new EventEmitter();req.setTimeout=()=>req;req.destroy=e=>{if(e)req.emit('error',e);return req};
  queueMicrotask(()=>{
   if(qa.offline){req.emit('error',Error('Synthetic catalog outage'));return}
   const bytes=value===SOURCE?Buffer.from(JSON.stringify(data)):value===VIDEO?video:png;
   const type=value===SOURCE?'application/json':value===VIDEO?'video/mp4':'image/png';
   const res=Readable.from([bytes]);res.statusCode=200;res.headers={'content-type':type,'content-length':String(bytes.length)};callback(res);
  });return req;
 };
}
module.exports={installCatalogFixture,SOURCE,VIDEO};
