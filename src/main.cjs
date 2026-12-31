'use strict';
const {app,BrowserWindow,ipcMain,dialog,protocol,shell,safeStorage,session}=require('electron');
const fs=require('node:fs');const fsp=fs.promises;
const path=require('node:path');
const crypto=require('node:crypto');const C=require('./core.cjs'),L=require('./library.cjs'),{Catalog,publicUrl}=require('./catalog.cjs');
const {AccessController,EncryptedStore}=require('./access.cjs'),config=require('./build-config.cjs').validateBuildConfig(require('./commercial-config.json')),T=require('./trial.cjs');
const {readAgreement}=require('./legal.cjs');
const {OfficialSite}=require('./official-site.cjs');
const agreement=()=>readAgreement({isPackaged:app.isPackaged,resourcesPath:process.resourcesPath});
// Keep the existing proprietary edition's profile and app identity across the display-name change.
app.setName('Honggua Movie Manager');
if(!app.commandLine.hasSwitch('user-data-dir')){
 const profile=path.join(app.getPath('appData'),config.releaseChannel==='staging-qa'?'Honggua Movie Manager Staging QA':config.releaseChannel==='server-trial-qa'?'Honggua Movie Manager Server Trial QA':'Honggua Movie Manager Commercial');
 fs.mkdirSync(profile,{recursive:true});app.setPath('userData',profile);
}
const acquired=process.platform==='linux'?true:app.requestSingleInstanceLock();if(!acquired)app.quit();
protocol.registerSchemesAsPrivileged([{scheme:'honggua-media',privileges:{standard:true,secure:true,stream:true,supportFetchAPI:true}},{scheme:'honggua-catalog',privileges:{standard:true,secure:true}}]);
let win,store,access,catalog,officialSite,quitting=false,running=new Map(),timer,lastAccess='',processing=new Set(),ffmpegInfo={available:false,version:''};
const state=()=>store.state;
const availableMedia=()=>state().media.map(m=>({...m,available:fs.existsSync(m.file)}));
const snapshot=()=>({...state(),ffmpegInfo:{available:ffmpegInfo.available,version:ffmpegInfo.version},jobs:state().jobs.map(({url,file,...j})=>j),media:state().media.map(({file,...m})=>({...m,available:fs.existsSync(file),stream:'honggua-media://local/'+m.id})),productId:config.productId,releaseChannel:config.releaseChannel,license:access.snapshot(),version:app.getVersion()});
function update(save=true){if(save)store.save();if(win&&!win.isDestroyed())win.webContents.send('changed',snapshot());}
function locate(id){const m=state().media.find(m=>m.id===id);if(!m)C.fail('NOT_FOUND');return m;}
function item(file,owned=false,title='',meta={}){return {...L.infer(file),...L.metadata(meta),...(/^[a-f0-9]{64}$/.test(meta.catalogKey||'')?{catalogKey:meta.catalogKey}:{}),id:crypto.randomUUID(),title:title||path.basename(file,path.extname(file)),file,owned,bytes:fs.statSync(file).size,seconds:0,addedAt:new Date().toISOString()};}
function addFile(file,owned=false,title='',meta=L.infer(file)){if(!C.validMedia(file)||!fs.statSync(file).isFile())return;if(!state().media.some(m=>m.file===file))state().media.unshift(item(file,owned,title,meta));}
function pump(){
 if(quitting||!access?.snapshot().allowed)return;
 while(running.size<state().concurrency){
  const j=state().jobs.find(x=>x.status==='queued');if(!j)break;
  const controller=new AbortController();running.set(j.id,controller);j.status='running';j.bytes=0;j.total=0;update();
  C.downloadMedia({url:j.url,file:j.file,signal:controller.signal,onProgress:(bytes,total)=>{j.bytes=bytes;j.total=total;update(false)}})
   .then(bytes=>{j.status='completed';j.bytes=bytes;j.total=bytes;addFile(j.file,true,j.title,j);})
   .catch(e=>{j.status=controller.signal.aborted?'paused':'failed';j.error=controller.signal.aborted?'':(['INVALID_MEDIA','PRIVATE_ADDRESS','HTTP_ERROR','INCOMPLETE','TOO_LARGE'].includes(e.code)?e.code:'DOWNLOAD_FAILED')})
   .finally(()=>{running.delete(j.id);update();pump()});
 }
}
function jobAction(j,action){
 if(action==='pause'){if(running.has(j.id))running.get(j.id).abort();else if(j.status==='queued')j.status='paused';}
 else if(action==='retry'&&['paused','failed'].includes(j.status)){j.status='queued';j.error='';}
 else if(action==='remove'&&!running.has(j.id)){state().jobs=state().jobs.filter(x=>x!==j);}
 else if(!['pause','retry','remove'].includes(action))C.fail('INVALID_ACTION');
}
const gated=new Set(['import','queue','job','all-jobs','media','progress','merge','scan','edit-media','transcode','clear-history','catalog-list','catalog-detail','catalog-configure','catalog-download','official-browse','official-external']);
function enforceRevocation(){
 if(access.snapshot().allowed)return;
 officialSite?.close();
 let changed=false;
 for(const j of state().jobs){if(j.status==='queued'){j.status='paused';changed=true}if(running.has(j.id))running.get(j.id).abort()}
 for(const c of processing)c.abort();if(changed)store.save();
}
function tick(){
 if(quitting||!access)return;enforceRevocation();const current=JSON.stringify(access.snapshot());
 if(current!==lastAccess){lastAccess=current;update(false)}
 if(access.shouldRefreshTrial())access.refreshTrial().catch(()=>{}).finally(()=>{if(!quitting){enforceRevocation();update(false)}});
 if(access.shouldCheck())access.license('validate').catch(()=>{}).finally(()=>{if(!quitting){enforceRevocation();update(false)}});
}
function register(name,fn){ipcMain.handle(name,async(event,...args)=>{
 if(!win||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame)C.fail('INVALID_SENDER');
 try{if(gated.has(name))access.requireAccess();return await fn(...args)}catch(e){throw new Error(/^[A-Z_]+$/.test(e?.code||'')?e.code:'OPERATION_FAILED')}
});}
function guardedResponse(response){
 if(!response.body)return response;
 const reader=response.body.getReader();
 const body=new ReadableStream({async pull(controller){try{access.requireAccess();const r=await reader.read();if(r.done)controller.close();else controller.enqueue(r.value)}catch(e){await reader.cancel().catch(()=>{});controller.error(new Error('ACCESS_REQUIRED'))}},cancel:()=>reader.cancel()});
 return new Response(body,{status:response.status,headers:response.headers});
}
app.whenReady().then(async()=>{
 if(!acquired)return;
 store=new C.Store(path.join(app.getPath('userData'),'state.json'));
 try{state().catalogSource=state().catalogSource?publicUrl(state().catalogSource,{feed:true}):''}catch{state().catalogSource=''}
 catalog=new Catalog({getSource:()=>state().catalogSource});
 const trialService=config.trialMode==='server'?{device:await T.fingerprint().catch(()=>null),request:(product,device)=>T.requestTrial(product,device,fetch,config.origin),verify:(token,product,device,now)=>T.verifyGrant(token,product,device,config.publicKey,now)}:null;
 access=new AccessController({store:new EncryptedStore(path.join(app.getPath('userData'),'commercial-access'),safeStorage),productId:config.marketplaceEnabled===true?config.productId:'',agreementVersion:config.agreementVersion,trialService,request:(action,product,key,device)=>C.licenseRequest(action,product,key,device,fetch,config.origin)});
 state().directory ||= path.join(app.getPath('downloads'),'Honggua Movie Manager');
 // Files from interrupted sessions are never treated as complete.
 for(const j of state().jobs){if(j.status==='paused'&&j.file?.endsWith('.part')===false){try{fs.rmSync(j.file+'.part',{force:true})}catch{}}}
 store.save();
 const ffmpeg=()=>state().ffmpegPath||process.env.HONGGUA_FFMPEG||'ffmpeg';
 L.detectFFmpeg(ffmpeg()).then(info=>{ffmpegInfo=info;update(false)});
 protocol.handle('honggua-media',async req=>{
   if(!access.snapshot().allowed)return new Response(null,{status:403});
   const u=new URL(req.url);const m=u.hostname==='local'&&/^\/[a-f0-9-]{36}$/.test(u.pathname)?state().media.find(x=>x.id===u.pathname.slice(1)):null;
   if(!m||!fs.existsSync(m.file))return new Response('Not found',{status:404});
   try{return guardedResponse(await C.mediaResponse(m.file,req))}catch{return new Response(null,{status:404})}
 });
 protocol.handle('honggua-catalog',async req=>{
  if(!access.snapshot().allowed)return new Response(null,{status:403});
  const u=new URL(req.url);if(req.method!=='GET'||u.hostname!=='poster'||!/^\/[a-zA-Z0-9_-]{1,100}$/.test(u.pathname))return new Response(null,{status:404});
  try{const r=await catalog.poster(u.pathname.slice(1));if(!access.snapshot().allowed)return new Response(null,{status:403});return new Response(r.bytes,{headers:{'Content-Type':r.type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}catch{return new Response(null,{status:404})}
 });
 win=new BrowserWindow({width:1280,height:820,minWidth:760,minHeight:560,title:'Honggua Movie Manager',icon:path.join(__dirname,'../assets/icon.png'),backgroundColor:'#10141e',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.session.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
 win.setMenuBarVisibility(false);win.loadFile(path.join(__dirname,'index.html'));
 officialSite=new OfficialSite({BrowserWindow,session,shell,parent:win,requireAccess:()=>access.requireAccess()});
 register('official-browse',mode=>officialSite.open(mode));
 register('official-external',mode=>officialSite.external(mode));
 register('state',()=>snapshot());
 register('agreement',agreement);
 register('accept-agreement',async()=>{agreement();access.accept();try{if(trialService)await access.refreshTrial();return snapshot()}finally{update(false)}});
 register('refresh-trial',async()=>{try{await access.refreshTrial();return snapshot()}finally{update(false)}});
 register('open-downloads',async()=>{await fsp.mkdir(state().directory,{recursive:true});await shell.openPath(state().directory);return true});
 register('catalog-configure',async(source,confirmed)=>{
  if(typeof source!=='string'||confirmed!==true)C.fail('CATALOG_NOT_ALLOWED');
  state().catalogSource=source.trim()?publicUrl(source.trim(),{feed:true}):'';catalog.reset();store.save();
  await catalog.refresh(true);access.requireAccess();return catalog.list({},availableMedia(),state().jobs);
 });
 register('catalog-list',async(params,force=false)=>{await catalog.refresh(force===true);access.requireAccess();return catalog.list(params,availableMedia(),state().jobs)});
 register('catalog-detail',async(id)=>{await catalog.refresh();access.requireAccess();return catalog.detail(id,availableMedia(),state().jobs)});
 register('catalog-download',async(id,numbers,authorized)=>{
  if(authorized!==true)C.fail('CATALOG_NOT_ALLOWED');
  // Refresh first to avoid enqueuing episodes from a stale/revoked manifest.
  await catalog.refresh();access.requireAccess();
  const rows=catalog.rows(id,numbers,availableMedia(),state().jobs,state().language);
  if(state().jobs.length+rows.length>1000)C.fail('INVALID_SELECTION');
  const jobs=rows.map(r=>{const u=C.parseMediaUrl(r.url),id=crypto.randomUUID(),title=C.safeName(r.title);return {...L.metadata(r),catalogKey:r.catalogKey,id,title,url:u.href,file:path.join(state().directory,title+'-'+id.slice(0,8)+path.extname(u.pathname).toLowerCase()),status:'queued',bytes:0,total:0}});
  state().jobs.push(...jobs);update();pump();return snapshot();
 });
 register('import',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openFile','multiSelections'],filters:[{name:state().language==='km'?'មេឌៀ':'Media',extensions:[...C.MEDIA].map(x=>x.slice(1))}]});if(!r.canceled){access.requireAccess();for(const file of r.filePaths)addFile(file);update()}return snapshot()});
 register('queue',(rows,authorized,meta={},filename='title')=>{if(authorized!==true||!Array.isArray(rows)||state().jobs.length+rows.length>1000)C.fail('INVALID_SELECTION');const jobs=L.batchRows(rows,meta,filename).map(r=>{const u=C.parseMediaUrl(r.url);const title=C.safeName(r.title||decodeURIComponent(path.basename(u.pathname,path.extname(u.pathname))));const id=crypto.randomUUID();return {...L.metadata(r),id,title,url:u.href,file:path.join(state().directory,(r.filename||title)+'-'+id.slice(0,8)+path.extname(u.pathname).toLowerCase()),status:'queued',bytes:0,total:0}});state().jobs.push(...jobs);update();pump();return snapshot()});
 register('job',(id,action)=>{const j=state().jobs.find(x=>x.id===id);if(!j)C.fail('NOT_FOUND');jobAction(j,action);update();pump();return snapshot()});
 register('all-jobs',action=>{if(!['pause','retry'].includes(action))C.fail('INVALID_ACTION');for(const j of state().jobs)jobAction(j,action);update();pump();return snapshot()});
 register('settings',patch=>{if(!patch||typeof patch!=='object')C.fail('INVALID_SELECTION');if(['en','km'].includes(patch.language))state().language=patch.language;if(['dark','light'].includes(patch.theme))state().theme=patch.theme;if(Number.isInteger(patch.concurrency)&&patch.concurrency>=1&&patch.concurrency<=10)state().concurrency=patch.concurrency;update();pump();return snapshot()});
 register('directory',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory']});if(!r.canceled){state().directory=r.filePaths[0];update()}return snapshot()});
 register('scan',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openDirectory']});if(!r.canceled){const files=await L.scanFolder(r.filePaths[0]);access.requireAccess();for(const f of files)addFile(f.file,false,'',f);update()}return snapshot()});
 register('edit-media',(id,meta)=>{const m=locate(id);Object.assign(m,L.metadata(meta));if(typeof meta.title==='string'&&meta.title.trim())m.title=meta.title.trim().slice(0,200);update();return snapshot()});
 register('ffmpeg-detect',async()=>{ffmpegInfo=await L.detectFFmpeg(ffmpeg());update(false);return snapshot()});
 register('ffmpeg-select',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'FFmpeg',extensions:['exe']} ]});if(!r.canceled){if(path.basename(r.filePaths[0]).toLowerCase()!=='ffmpeg.exe')C.fail('FFMPEG_UNAVAILABLE');const info=await L.detectFFmpeg(r.filePaths[0]);if(!info.available)C.fail('FFMPEG_UNAVAILABLE');state().ffmpegPath=r.filePaths[0];ffmpegInfo=info;update()}return snapshot()});
 register('ffmpeg-help',()=>shell.openExternal('https://ffmpeg.org/download.html'));
 register('clear-history',()=>{state().history=[];update();return snapshot()});
 register('media',async(id,action)=>{const m=locate(id);if(action==='reveal')shell.showItemInFolder(m.file);else if(action==='watched'){m.watched=true;m.seconds=0;}else if(action==='unwatched'){m.watched=false;m.seconds=0;}else if(action==='remove')state().media=state().media.filter(x=>x!==m);else if(action==='trash'&&m.owned){await shell.trashItem(m.file);state().media=state().media.filter(x=>x!==m)}else C.fail('INVALID_ACTION');update();return snapshot()});
 register('progress',(id,seconds)=>{const m=locate(id);if(Number.isFinite(seconds)&&seconds>=0&&seconds<864000){m.seconds=seconds;store.save()}return true});
 register('merge',async(ids,mode)=>{if(!Array.isArray(ids)||ids.length<2||!['fast','convert'].includes(mode))C.fail('INVALID_SELECTION');const selected=ids.map(locate);if(selected.some(m=>!fs.existsSync(m.file)))C.fail('NOT_FOUND');const r=await dialog.showSaveDialog(win,{defaultPath:path.join(state().directory,'Merged.mp4'),filters:[{name:'MP4',extensions:['mp4']}]});if(r.canceled)return snapshot();access.requireAccess();const c=new AbortController();processing.add(c);try{await C.mergeMedia(selected.map(m=>m.file),r.filePath,mode,ffmpeg(),c.signal);addFile(r.filePath,true);state().history.unshift({title:path.basename(r.filePath),kind:'merge',at:new Date().toISOString(),count:ids.length});state().history=state().history.slice(0,1000);update();return snapshot()}finally{processing.delete(c)}});
 register('transcode',async id=>{const m=locate(id);const r=await dialog.showSaveDialog(win,{defaultPath:path.join(state().directory,C.safeName(m.title)+'-compatible.mp4'),filters:[{name:'MP4',extensions:['mp4']}]});if(r.canceled)return snapshot();access.requireAccess();const c=new AbortController();processing.add(c);try{await C.transcodeMedia(m.file,r.filePath,ffmpeg(),c.signal);addFile(r.filePath,true,m.title+' (MP4)',m);state().history.unshift({title:path.basename(r.filePath),kind:'transcode',at:new Date().toISOString(),count:1});state().history=state().history.slice(0,1000);update();return snapshot()}finally{processing.delete(c)}});
 register('marketplace',async(action)=>{if(action==='shop'&&config.marketplaceEnabled!==true)C.fail('PRODUCT_NOT_CONFIGURED');const routes={shop:action==='shop'?'/account/orders/new/'+C.parseProductId(config.productId):'',licenses:'/account/licenses',orders:'/account/orders',author:'https://tonsamith.com',source:'https://github.com/dombong2026/honggua-movie-manager/tree/commercial-v0.0.1'};if(!Object.hasOwn(routes,action))C.fail('INVALID_ACTION');await shell.openExternal(routes[action].startsWith('/')?config.origin+routes[action]:routes[action]);return true});
 register('license',async(action,key)=>{try{await access.license(action,key);return snapshot()}finally{enforceRevocation();update(false)}});
 timer=setInterval(tick,1000);tick();

});
app.on('before-quit',()=>{quitting=true;officialSite?.close();clearInterval(timer);access?.flush();for(const c of running.values())c.abort();for(const c of processing)c.abort();if(store){for(const j of state().jobs)if(['running','queued'].includes(j.status))j.status='paused';store.save()}});
app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}});
app.on('window-all-closed',()=>app.quit());
