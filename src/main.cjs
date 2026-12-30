'use strict';
const {app,BrowserWindow,ipcMain,dialog,protocol,shell,safeStorage}=require('electron');
const fs=require('node:fs');const fsp=fs.promises;
const path=require('node:path');
const crypto=require('node:crypto');const C=require('./core.cjs');const Catalog=require('./catalog.cjs');
protocol.registerSchemesAsPrivileged([{scheme:'honggua-media',privileges:{standard:true,secure:true,stream:true,supportFetchAPI:true}}]);
let win,store,secretFile,quitting=false,licenseStatus={status:'unverified'},running=new Map(),compatCache=new Map(),compatBusy=new Map();
const state=()=>store.state;
const snapshot=()=>({...state(),collections:Catalog.catalogView(state()),jobs:state().jobs.map(({url,file,...j})=>j),media:state().media.map(({file,...m})=>({...m,available:fs.existsSync(file),stream:'honggua-media://local/'+m.id})),license:licenseStatus,version:app.getVersion()});
function update(save=true){if(save)store.save();if(win&&!win.isDestroyed())win.webContents.send('changed',snapshot());}
function locate(id){const m=state().media.find(m=>m.id===id);if(!m)C.fail('NOT_FOUND');return m;}
function item(file,owned=false,title='',meta={}){return {...meta,id:crypto.randomUUID(),title:title||path.basename(file,path.extname(file)),file,owned,bytes:fs.statSync(file).size,seconds:0,addedAt:new Date().toISOString()};}
function addFile(file,owned=false,title='',meta={}){if(!C.validMedia(file)||!fs.statSync(file).isFile())return;const existing=state().media.find(m=>m.file===file);if(existing)return existing;const entry=item(file,owned,title,meta);state().media.unshift(entry);return entry;}
function enqueue(rows,authorized){if(authorized!==true||!Array.isArray(rows)||!rows.length||rows.length>1000||state().jobs.length+rows.length>1000)C.fail('INVALID_SELECTION');const jobs=rows.map(r=>{const u=C.parseMediaUrl(r.url);const title=C.safeName(r.title||decodeURIComponent(path.basename(u.pathname,path.extname(u.pathname))));const id=crypto.randomUUID();const dir=r.collectionId?path.join(state().directory,C.safeName(r.collectionTitle)+'-'+r.collectionId.slice(0,8)):state().directory;const name=r.collectionId?Catalog.filename({...r,title},state().nameFormat):title;return {id,title,collectionId:r.collectionId,episodeId:r.episodeId,episodeIndex:r.episodeIndex,url:u.href,file:path.join(dir,name+'-'+id.slice(0,8)+path.extname(u.pathname).toLowerCase()),status:'queued',bytes:0,total:0}});state().jobs.push(...jobs);update();pump();return snapshot();}
function pump(){
 if(quitting)return;
 while(running.size<state().concurrency){
  const j=state().jobs.find(x=>x.status==='queued');if(!j)break;
  const controller=new AbortController();running.set(j.id,controller);j.status='running';j.bytes=0;j.total=0;update();
  C.downloadMedia({url:j.url,file:j.file,signal:controller.signal,onProgress:(bytes,total)=>{j.bytes=bytes;j.total=total;update(false)}})
   .then(bytes=>{j.status='completed';j.bytes=bytes;j.total=bytes;addFile(j.file,true,j.title,{collectionId:j.collectionId,episodeId:j.episodeId,episodeIndex:j.episodeIndex});})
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
function secureStorage(){return safeStorage.isEncryptionAvailable()&&!(process.platform==='linux'&&safeStorage.getSelectedStorageBackend?.()==='basic_text');}
function readSecret(){if(!secureStorage()||!fs.existsSync(secretFile))C.fail('LICENSE_UNCONFIGURED');return JSON.parse(safeStorage.decryptString(fs.readFileSync(secretFile)));}
function writeSecret(data){if(!secureStorage())C.fail('SECURE_STORAGE_REQUIRED');const tmp=secretFile+'.tmp';fs.writeFileSync(tmp,safeStorage.encryptString(JSON.stringify(data)),{mode:0o600});fs.renameSync(tmp,secretFile);}
function register(name,fn){ipcMain.handle(name,async(event,...args)=>{
 if(!win||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame)C.fail('INVALID_SENDER');
 try{return await fn(...args)}catch(e){throw new Error(/^[A-Z_]+$/.test(e?.code||'')?e.code:'OPERATION_FAILED')}
});}
app.whenReady().then(()=>{
 store=new C.Store(path.join(app.getPath('userData'),'state.json'));secretFile=path.join(app.getPath('userData'),'license.enc');
 state().directory ||= path.join(app.getPath('downloads'),'Honggua Movie Manager');
 // Files from interrupted sessions are never treated as complete.
 for(const j of state().jobs){if(j.status==='paused'&&j.file?.endsWith('.part')===false){try{fs.rmSync(j.file+'.part',{force:true})}catch{}}}
 store.save();
 protocol.handle('honggua-media',async req=>{
   const u=new URL(req.url);const m=u.hostname==='local'&&/^\/[a-f0-9-]{36}$/.test(u.pathname)?state().media.find(x=>x.id===u.pathname.slice(1))||compatCache.get(u.pathname.slice(1)):null;
   if(!m||!fs.existsSync(m.file))return new Response('Not found',{status:404});
   try{return await C.mediaResponse(m.file,req)}catch{return new Response(null,{status:404})}
 });
 win=new BrowserWindow({width:1280,height:820,minWidth:760,minHeight:560,title:'Honggua Movie Manager',icon:path.join(__dirname,'../assets/icon.png'),backgroundColor:'#f5f6fa',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.session.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
 win.setMenuBarVisibility(false);win.loadFile(path.join(__dirname,'../dist-react/index.html'));
 register('state',()=>snapshot());
 register('import',async(options)=>{const r=await dialog.showOpenDialog(win,{properties:['openFile','multiSelections'],filters:[{name:state().language==='km'?'មេឌៀ':'Media',extensions:[...C.MEDIA].map(x=>x.slice(1))}]});if(!r.canceled){
  const fresh=r.filePaths.filter(file=>!state().media.some(m=>m.file===file));
  if(fresh.length&&options?.title){const c=Catalog.fromLocal(options,fresh);for(const ep of c.episodes){addFile(ep.file,false,ep.title,{collectionId:c.id,episodeId:ep.id,episodeIndex:ep.index});delete ep.file}state().collections.push(c)}
  else for(const file of fresh)addFile(file);update()}return snapshot()});
 register('queue',(rows,authorized)=>enqueue(Array.isArray(rows)?rows.map(({url,title})=>({url,title})):rows,authorized));
 register('catalog-create',(input,authorized)=>{const c=Catalog.fromLinks(input,authorized);if(state().collections.length>=1000)C.fail('INVALID_SELECTION');state().collections.push(c);update();return snapshot()});
 register('catalog-queue',(id,ids,authorized)=>{const rows=Catalog.plannedRows(state(),id,ids,authorized);if(!rows.length)C.fail('INVALID_SELECTION');return enqueue(rows,authorized)});
 register('catalog-remove',(id)=>{if(id==='local'||state().jobs.some(j=>j.collectionId===id&&['running','queued'].includes(j.status)))C.fail('INVALID_SELECTION');const c=state().collections.find(x=>x.id===id);if(!c)C.fail('NOT_FOUND');state().collections=state().collections.filter(x=>x!==c);for(const m of state().media){if(m.collectionId===id){delete m.collectionId;delete m.episodeId;delete m.episodeIndex}}for(const j of state().jobs){if(j.collectionId===id){delete j.collectionId;delete j.episodeId;delete j.episodeIndex}}update();return snapshot()});
 register('rescan',async()=>{let count=0;const walk=async(dir,depth)=>{if(depth>2)return;for(const ent of await fsp.readdir(dir,{withFileTypes:true}).catch(()=>[])){if(count>=1000)return;const file=path.join(dir,ent.name);if(ent.isSymbolicLink())continue;if(ent.isDirectory())await walk(file,depth+1);else if(ent.isFile()&&C.validMedia(file)){count++;addFile(file,false)}}};await walk(state().directory,0);update();return snapshot()});
 register('cleanup',async(id)=>{const selected=state().media.filter(m=>m.owned&&(id==='all'||(id==='local'?!m.collectionId:m.collectionId===id)));for(const m of selected){if(fs.existsSync(m.file))await shell.trashItem(m.file);state().media=state().media.filter(x=>x!==m);update()}return snapshot()});
 register('compat',async(id)=>{const m=locate(id);if(!fs.existsSync(m.file))C.fail('NOT_FOUND');if(compatBusy.has(id))return compatBusy.get(id);const p=(async()=>{const dir=path.join(app.getPath('userData'),'compatibility');await fsp.mkdir(dir,{recursive:true});const st=await fsp.stat(m.file),file=path.join(dir,m.id+'-'+Math.trunc(st.mtimeMs)+'.mp4');if(!fs.existsSync(file))await C.transcodeMedia(m.file,file,process.env.HONGGUA_FFMPEG||'ffmpeg');const token=crypto.randomUUID();compatCache.set(token,{file});return {stream:'honggua-media://local/'+token};})().finally(()=>compatBusy.delete(id));compatBusy.set(id,p);return p});
 register('compat-clear',async()=>{if(compatBusy.size)C.fail('INVALID_SELECTION');compatCache.clear();await fsp.rm(path.join(app.getPath('userData'),'compatibility'),{recursive:true,force:true});return true});
 register('job',(id,action)=>{const j=state().jobs.find(x=>x.id===id);if(!j)C.fail('NOT_FOUND');jobAction(j,action);update();pump();return snapshot()});
 register('all-jobs',action=>{if(!['pause','retry'].includes(action))C.fail('INVALID_ACTION');for(const j of state().jobs)jobAction(j,action);update();pump();return snapshot()});
 register('settings',patch=>{if(!patch||typeof patch!=='object')C.fail('INVALID_SELECTION');if(['en','km'].includes(patch.language))state().language=patch.language;if(['dark','light'].includes(patch.theme))state().theme=patch.theme;if(Number.isInteger(patch.concurrency)&&patch.concurrency>=1&&patch.concurrency<=10)state().concurrency=patch.concurrency;if(Catalog.FORMATS.includes(patch.nameFormat))state().nameFormat=patch.nameFormat;if(typeof patch.productId==='string'&&patch.productId!==state().productId){if(fs.existsSync(secretFile))C.fail('DEACTIVATE_FIRST');state().productId=patch.productId?C.parseProductId(patch.productId):'';licenseStatus={status:'unverified'}}update();pump();return snapshot()});
 register('directory',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory']});if(!r.canceled){state().directory=r.filePaths[0];update()}return snapshot()});
 register('media',async(id,action)=>{const m=locate(id);if(action==='reveal')shell.showItemInFolder(m.file);else if(action==='remove')state().media=state().media.filter(x=>x!==m);else if(action==='trash'&&m.owned){await shell.trashItem(m.file);state().media=state().media.filter(x=>x!==m)}else C.fail('INVALID_ACTION');update();return snapshot()});
 register('progress',(id,seconds)=>{const m=locate(id);if(Number.isFinite(seconds)&&seconds>=0&&seconds<864000){m.seconds=seconds;store.save()}return true});
 register('merge',async(ids,mode)=>{if(!Array.isArray(ids)||ids.length<2||!['fast','convert'].includes(mode))C.fail('INVALID_SELECTION');const selected=ids.map(locate);if(selected.some(m=>!fs.existsSync(m.file)))C.fail('NOT_FOUND');const r=await dialog.showSaveDialog(win,{defaultPath:path.join(state().directory,'Merged.mp4'),filters:[{name:'MP4',extensions:['mp4']}]});if(r.canceled)return snapshot();const record={id:crypto.randomUUID(),title:path.basename(r.filePath),status:'running',mode};state().merges.unshift(record);update();try{await C.mergeMedia(selected.map(m=>m.file),r.filePath,mode,process.env.HONGGUA_FFMPEG||'ffmpeg');addFile(r.filePath,true);record.status='completed'}catch(e){record.status='failed';record.error=e.code||'MERGE_FAILED';update();throw e}update();return snapshot()});
 register('marketplace',async(action)=>{const routes={shop:action==='shop'?'/account/orders/new/'+C.parseProductId(state().productId):'',licenses:'/account/licenses',orders:'/account/orders',author:'https://tonsamith.com',source:'https://github.com/dombong2026/honggua-movie-manager'};if(!Object.hasOwn(routes,action))C.fail('INVALID_ACTION');await shell.openExternal(routes[action].startsWith('/')?C.BAMBODIA+routes[action]:routes[action]);return true});
 register('license',async(action,key)=>{const product=C.parseProductId(state().productId);if(!['activate','validate','deactivate'].includes(action))C.fail('INVALID_ACTION');let data;
  if(action==='activate'){if(!secureStorage())C.fail('SECURE_STORAGE_REQUIRED');if(fs.existsSync(secretFile))C.fail('DEACTIVATE_FIRST');data={key:C.validateLicenseKey(key),device:crypto.randomBytes(32).toString('hex'),product};writeSecret(data);}
  else data=readSecret();
  try{licenseStatus=await C.licenseRequest(action,product,data.key,data.device);if(action==='deactivate')await fsp.rm(secretFile,{force:true});}
  catch(e){licenseStatus={status:'unverified'};if(action==='activate'&&e.code==='LICENSE_REJECTED')await fsp.rm(secretFile,{force:true});update(false);throw e;}
  update(false);return snapshot();
 });
 if(fs.existsSync(secretFile)&&secureStorage()){try{const d=readSecret();C.licenseRequest('validate',d.product,d.key,d.device).then(s=>{licenseStatus=s;update(false)}).catch(()=>{})}catch{}}
});
app.on('before-quit',()=>{quitting=true;for(const c of running.values())c.abort();if(store){for(const j of state().jobs)if(['running','queued'].includes(j.status))j.status='paused';store.save()}});
app.on('window-all-closed',()=>app.quit());
