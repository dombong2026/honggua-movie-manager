'use strict';
const {_electron:electron}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'honggua-desktop-'));let instance;
 try{
   const clip=path.join(dir,'Authorized test clip.mp4');
   const r=spawnSync('ffmpeg',['-nostdin','-loglevel','error','-f','lavfi','-i','color=c=blue:s=128x96:d=2:r=24','-c:v','libx264','-pix_fmt','yuv420p',clip]);assert.equal(r.status,0,r.stderr?.toString());
   instance=await electron.launch({args:[path.resolve('.'),'--user-data-dir='+dir,...(process.platform==='linux'?['--no-sandbox','--ozone-platform=headless','--disable-gpu']:[])],executablePath:require('electron'),timeout:30000});
   const page=await instance.firstWindow();let errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.getByRole('heading',{name:'Library',exact:true}).waitFor({timeout:20000});
   assert.equal(await page.evaluate(()=>typeof window.require),'undefined');
   assert.equal(await page.evaluate(()=>typeof window.honggua.importMedia),'function');
   await instance.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]})},clip);
   await page.getByRole('button',{name:'Import local files'}).click();await page.getByText('Authorized test clip',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Play',exact:true}).click();await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2,{timeout:20000});
   await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0.1,{timeout:10000});
   await page.locator('[data-action="nav:settings"]').click();await page.locator('#lang').selectOption('km');await page.locator('[data-action="saveSettings"]').click();await page.waitForFunction(()=>document.documentElement.lang==='km');
   assert.deepEqual(errors,[]);console.log('PASS: native Electron startup, preload isolation, IPC import, custom-scheme playback, Khmer settings');
 }finally{await instance?.close();await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
