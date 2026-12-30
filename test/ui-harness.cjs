'use strict';
// QA-only browser fixture for environments without standalone Chromium.
const {app,BrowserWindow}=require('electron');
let win;app.whenReady().then(()=>{win=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false}});win.loadURL('about:blank')});
app.on('window-all-closed',()=>app.quit());
