const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('honggua',{
  state:()=>ipcRenderer.invoke('state'),
  agreement:()=>ipcRenderer.invoke('agreement'),
  acceptAgreement:()=>ipcRenderer.invoke('accept-agreement'),
  openDownloads:()=>ipcRenderer.invoke('open-downloads'),
  importMedia:()=>ipcRenderer.invoke('import'),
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
