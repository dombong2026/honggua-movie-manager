'use strict';
const {_electron:electron}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'honggua-commercial-'));let instance;
 const start=async(offset=0)=>electron.launch({args:[path.resolve('test/native-harness.cjs'),'--user-data-dir='+dir,...(process.platform==='linux'?['--no-sandbox','--ozone-platform=headless','--disable-gpu']:[])],env:{...process.env,HGM_TEST_CLOCK_OFFSET:String(offset)},executablePath:require('electron'),timeout:30000});
 try{
 const clip=path.join(dir,'Authorized test clip.mp4');
 const r=spawnSync('ffmpeg',['-nostdin','-loglevel','error','-f','lavfi','-i','color=c=blue:s=128x96:d=2:r=24','-c:v','libx264','-pix_fmt','yuv420p',clip]);assert.equal(r.status,0,r.stderr?.toString());
 instance=await start();let page=await instance.firstWindow();let errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.getByRole('heading',{name:'Start your 7-day trial'}).waitFor({timeout:20000});
 assert.equal(await page.evaluate(()=>typeof window.require),'undefined');assert.equal(await page.evaluate(()=>typeof window.honggua.importMedia),'function');
 assert.ok(await page.locator('[data-action="nav:library"]').isDisabled());
 assert.match(await page.evaluate(()=>window.honggua.importMedia().then(()=>'',e=>e.message)),/ACCESS_REQUIRED/);
 await page.locator('#agree').check();await page.getByRole('button',{name:'Accept and start trial'}).click();
 await page.getByRole('heading',{name:'Library',exact:true}).waitFor();const trial=await page.evaluate(()=>window.honggua.state());assert.equal(trial.license.daysRemaining,7);
 await instance.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]})},clip);
 await page.getByRole('button',{name:'Import local files'}).click();await page.getByText('Authorized test clip',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Play',exact:true}).click();await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2,{timeout:20000});
 await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0.1,{timeout:10000});
 const media=(await page.evaluate(()=>window.honggua.state())).media[0];assert.ok(media.available);
 await page.locator('[data-action="nav:settings"]').click();await page.locator('#lang').selectOption('km');await page.locator('[data-action="saveSettings"]').click();await page.waitForFunction(()=>document.documentElement.lang==='km');
 assert.deepEqual(errors,[]);await instance.close();instance=null;
 instance=await start(7*86400000+60000);page=await instance.firstWindow();await page.waitForFunction(async()=>!(await window.honggua.state()).license.allowed);
 let expired=await page.evaluate(()=>window.honggua.state());assert.equal(expired.license.status,'trial_expired');assert.equal(expired.license.trialEndsAt,trial.license.trialEndsAt);assert.equal(expired.media.length,1);
 assert.ok(await page.locator('[data-action="nav:library"]').isDisabled());
 for(const method of ['importMedia','queue','merge','media','progress','allJobs'])assert.match(await page.evaluate(method=>window.honggua[method]().then(()=>'',e=>e.message),method),/ACCESS_REQUIRED/);
 assert.equal(await page.evaluate(()=>window.honggua.settings({productId:'123456789'}).then(s=>s.productId)), '');
 assert.equal(await page.evaluate(()=>window.honggua.state().then(s=>s.license.allowed)),false);await fs.access(clip);
 console.log('PASS: native Electron '+(process.platform==='win32'?'Windows OS-encrypted':'Linux test-encrypted')+' trial, IPC lock, local playback, Khmer settings, restart/expiration, product pinning and intact media');
 }finally{await instance?.close();await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
