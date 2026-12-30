'use strict';
const {app,BrowserWindow,ipcMain,dialog,protocol,shell,safeStorage}=require('electron');
const fs=require('node:fs');const fsp=fs.promises;
const path=require('node:path');
const crypto=require('node:crypto');const C=require('./core.cjs');
protocol.registerSchemesAsPrivileged([{scheme:'honggua-media',privileges:{standard:true,secure:true,stream:true,supportFetchAPI:true}}]);
let win,store,secretFile,quitting=false,licenseStatus={status:'unverified'},running=new Map();
const state=()=>store.state;
const snapshot=()=>({...state(),jobs:state().jobs.map(({url,file,...j})=>j),media:state().media.map(({file,...m})=>({...m,available:fs.existsSync(file),stream:'honggua-media://local/'+m.id})),license:licenseStatus,version:app.getVersion()});
function update(save=true){if(save)store.save();if(win&&!win.isDestroyed())win.webContents.send('changed',snapshot());}
function locate(id){const m=state().media.find(m=>m.id===id);if(!m)C.fail('NOT_FOUND');return m;}
function item(file,owned=false,title=''){return {id:crypto.randomUUID(),title:title||path.basename(file,path.extname(file)),file,owned,bytes:fs.statSync(file).size,seconds:0,addedAt:new Date().toISOString()};}
function addFile(file,owned=false,title=''){if(!C.validMedia(file)||!fs.statSync(file).isFile())return;if(!state().media.some(m=>m.file===file))state().media.unshift(item(file,owned,title));}
function pump(){
 if(quitting)return;
 while(running.size<state().concurrency){
  const j=state().jobs.find(x=>x.status==='queued');if(!j)break;
  const controller=new AbortController();running.set(j.id,controller);j.status='running';j.bytes=0;j.total=0;update();
  C.downloadMedia({url:j.url,file:j.file,signal:controller.signal,onProgress:(bytes,total)=>{j.bytes=bytes;j.total=total;update(false)}})
   .then(bytes=>{j.status='completed';j.bytes=bytes;j.total=bytes;addFile(j.file,true,j.title);})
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
   const u=new URL(req.url);const m=u.hostname==='local'&&/^\/[a-f0-9-]{36}$/.test(u.pathname)?state().media.find(x=>x.id===u.pathname.slice(1)):null;
   if(!m||!fs.existsSync(m.file))return new Response('Not found',{status:404});
   try{return await C.mediaResponse(m.file,req)}catch{return new Response(null,{status:404})}
 });
 win=new BrowserWindow({width:1280,height:820,minWidth:760,minHeight:560,title:'Honggua Movie Manager',icon:path.join(__dirname,'../assets/icon.png'),backgroundColor:'#10141e',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.session.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
 win.setMenuBarVisibility(false);win.loadFile(path.join(__dirname,'index.html'));
 register('state',()=>snapshot());
 register('import',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openFile','multiSelections'],filters:[{name:'Media',extensions:[...C.MEDIA].map(x=>x.slice(1))}]});if(!r.canceled){for(const file of r.filePaths)addFile(file);update()}return snapshot()});
 register('queue',(rows,authorized)=>{if(authorized!==true||!Array.isArray(rows)||!rows.length||rows.length>100||state().jobs.length+rows.length>1000)C.fail('INVALID_SELECTION');const jobs=rows.map(r=>{const u=C.parseMediaUrl(r.url);const title=C.safeName(r.title||decodeURIComponent(path.basename(u.pathname,path.extname(u.pathname))));const id=crypto.randomUUID();return {id,title,url:u.href,file:path.join(state().directory,title+'-'+id.slice(0,8)+path.extname(u.pathname).toLowerCase()),status:'queued',bytes:0,total:0}});state().jobs.push(...jobs);update();pump();return snapshot()});
 register('job',(id,action)=>{const j=state().jobs.find(x=>x.id===id);if(!j)C.fail('NOT_FOUND');jobAction(j,action);update();pump();return snapshot()});
 register('all-jobs',action=>{if(!['pause','retry'].includes(action))C.fail('INVALID_ACTION');for(const j of state().jobs)jobAction(j,action);update();pump();return snapshot()});
 register('settings',patch=>{if(!patch||typeof patch!=='object')C.fail('INVALID_SELECTION');if(['en','km'].includes(patch.language))state().language=patch.language;if(['dark','light'].includes(patch.theme))state().theme=patch.theme;if(Number.isInteger(patch.concurrency)&&patch.concurrency>=1&&patch.concurrency<=5)state().concurrency=patch.concurrency;if(typeof patch.productId==='string'&&patch.productId!==state().productId){if(fs.existsSync(secretFile))C.fail('DEACTIVATE_FIRST');state().productId=patch.productId?C.parseProductId(patch.productId):'';licenseStatus={status:'unverified'}}update();pump();return snapshot()});
 register('directory',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory']});if(!r.canceled){state().directory=r.filePaths[0];update()}return snapshot()});
 register('media',async(id,action)=>{const m=locate(id);if(action==='reveal')shell.showItemInFolder(m.file);else if(action==='remove')state().media=state().media.filter(x=>x!==m);else if(action==='trash'&&m.owned){await shell.trashItem(m.file);state().media=state().media.filter(x=>x!==m)}else C.fail('INVALID_ACTION');update();return snapshot()});
 register('progress',(id,seconds)=>{const m=locate(id);if(Number.isFinite(seconds)&&seconds>=0&&seconds<864000){m.seconds=seconds;store.save()}return true});
 register('merge',async(ids,mode)=>{if(!Array.isArray(ids)||ids.length<2||!['fast','convert'].includes(mode))C.fail('INVALID_SELECTION');const selected=ids.map(locate);if(selected.some(m=>!fs.existsSync(m.file)))C.fail('NOT_FOUND');const r=await dialog.showSaveDialog(win,{defaultPath:path.join(state().directory,'Merged.mp4'),filters:[{name:'MP4',extensions:['mp4']}]});if(r.canceled)return snapshot();await C.mergeMedia(selected.map(m=>m.file),r.filePath,mode,process.env.HONGGUA_FFMPEG||'ffmpeg');addFile(r.filePath,true);update();return snapshot()});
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
