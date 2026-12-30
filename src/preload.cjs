const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('honggua',{
  state:()=>ipcRenderer.invoke('state'),
  importMedia:options=>ipcRenderer.invoke('import',options),
  createCatalog:(input,authorized)=>ipcRenderer.invoke('catalog-create',input,authorized),
  queueCatalog:(id,ids,authorized)=>ipcRenderer.invoke('catalog-queue',id,ids,authorized),
  removeCatalog:id=>ipcRenderer.invoke('catalog-remove',id),
  rescan:()=>ipcRenderer.invoke('rescan'),
  cleanup:id=>ipcRenderer.invoke('cleanup',id),
  compat:id=>ipcRenderer.invoke('compat',id),
  clearCompat:()=>ipcRenderer.invoke('compat-clear'),
  queue:(rows,authorized)=>ipcRenderer.invoke('queue',rows,authorized),
  job:(id,action)=>ipcRenderer.invoke('job',id,action),
  allJobs:action=>ipcRenderer.invoke('all-jobs',action),
  settings:patch=>ipcRenderer.invoke('settings',patch),
  directory:()=>ipcRenderer.invoke('directory'),
  media:(id,action)=>ipcRenderer.invoke('media',id,action),
  progress:(id,seconds)=>ipcRenderer.invoke('progress',id,seconds),
  merge:(ids,mode)=>ipcRenderer.invoke('merge',ids,mode),
  marketplace:action=>ipcRenderer.invoke('marketplace',action),
  license:(action,key)=>ipcRenderer.invoke('license',action,key),
  onState:callback=>{const fn=(_event,state)=>callback(state);ipcRenderer.on('changed',fn);return()=>ipcRenderer.removeListener('changed',fn);}
});
