'use strict';
const ORIGIN='https://hongguoduanju.com';
const ROUTES=Object.freeze({browse:'/',ranking:'/rank/hot-drama',new:'/rank/new-drama'});
const PARTITION='honggua-official-site';
function error(code){return Object.assign(new Error(code),{code})}
function officialUrl(mode){
 if(typeof mode!=='string'||!Object.hasOwn(ROUTES,mode))throw error('INVALID_ACTION');
 return ORIGIN+ROUTES[mode];
}
function allowedNavigation(raw){
 try{const url=new URL(raw);return url.protocol==='https:'&&url.origin===ORIGIN&&!url.username&&!url.password}catch{return false}
}
class OfficialSite{
 constructor({BrowserWindow,session,shell,parent,requireAccess}){
  Object.assign(this,{BrowserWindow,session,shell,parent,requireAccess});this.child=null;this.partition=null;this.opening=false;
 }
 getSession(){
  if(this.partition)return this.partition;
  const partition=this.session.fromPartition(PARTITION,{cache:false});
  partition.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  partition.setPermissionCheckHandler(()=>false);
  partition.on('will-download',event=>event.preventDefault());
  this.partition=partition;return partition;
 }
 async open(mode){
  this.requireAccess();const address=officialUrl(mode);
  if(this.opening)throw error('OFFICIAL_SITE_BUSY');
  this.opening=true;let child,timer;
  try{
   if(!this.child||this.child.isDestroyed()){
    child=new this.BrowserWindow({parent:this.parent,show:false,width:1200,height:800,minWidth:720,minHeight:540,
     title:'Honggua Movie Manager — Hongguo',autoHideMenuBar:true,backgroundColor:'#10141e',
     webPreferences:{session:this.getSession(),sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,webviewTag:false,plugins:false}});
    this.child=child;
    child.setMenuBarVisibility(false);
    child.on('closed',()=>{if(this.child===child)this.child=null});
    child.on('page-title-updated',event=>event.preventDefault());
    const check=(event,url)=>{if(!allowedNavigation(event.url??url))event.preventDefault()};
    child.webContents.on('will-navigate',check);
    child.webContents.on('will-redirect',(event,url,_inPlace,isMainFrame)=>{if((event.isMainFrame??isMainFrame)!==false)check(event,url)});
    child.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    child.webContents.on('will-attach-webview',event=>event.preventDefault());
   }else child=this.child;
   await Promise.race([child.loadURL(address),new Promise((_,reject)=>{timer=setTimeout(()=>reject(error('OFFICIAL_SITE_UNAVAILABLE')),20000)})]);
   this.requireAccess();
   if(child.isDestroyed())throw error('OFFICIAL_SITE_UNAVAILABLE');
   child.show();child.focus();return true;
  }catch(e){
   if(child&&!child.isDestroyed())child.destroy();
   throw error(e?.code==='ACCESS_REQUIRED'?'ACCESS_REQUIRED':'OFFICIAL_SITE_UNAVAILABLE');
  }finally{clearTimeout(timer);this.opening=false}
 }
 async external(mode){this.requireAccess();await this.shell.openExternal(officialUrl(mode));return true}
 close(){if(this.child&&!this.child.isDestroyed())this.child.destroy();this.child=null}
}
module.exports={OfficialSite,officialUrl,allowedNavigation,PARTITION};
