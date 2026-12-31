'use strict';
// Execute the actual packaged binary, not a source-mode harness or mock API.
const {_electron:electron}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
(async()=>{
 const executablePath=path.resolve(process.argv[2]||'');
 await fs.access(executablePath);
 const canonical=await fs.readFile(path.join(__dirname,'..','LICENSE'),'utf8');
 const displayText=canonical.replace(/\r\n?/g,'\n');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'honggua-installed-'));
 let instance;
 const start=()=>electron.launch({executablePath,args:['--user-data-dir='+dir,...(process.platform==='linux'?['--no-sandbox','--ozone-platform=headless','--disable-gpu']:[])],timeout:30000});
 try{
  instance=await start();
  assert.equal(await instance.evaluate(({app})=>app.isPackaged),true);
  assert.equal(path.resolve(await instance.evaluate(({app})=>app.getPath('userData'))),path.resolve(dir));
  const resources=await instance.evaluate(()=>process.resourcesPath);
  assert.equal(await fs.readFile(path.join(resources,'legal','Honggua-EULA.txt'),'utf8'),canonical);
  let page=await instance.firstWindow();page.setDefaultTimeout(20000);
  await page.getByRole('heading',{name:'Start your 7-day trial'}).waitFor();
  await page.waitForFunction(expected=>document.querySelector('.agreement-copy')?.textContent===expected,displayText);
  assert.ok(await page.locator('[data-action="nav:library"]').isDisabled());
  assert.ok(await page.locator('[data-action="accept"]').isDisabled());
  // The shipped agreement is the full original English/Khmer text.
  assert.equal(await page.evaluate(()=>window.honggua.agreement()),canonical);
  await page.locator('.langbutton').click();
  await page.waitForFunction(()=>document.documentElement.lang==='km');
  assert.equal(await page.locator('.agreement-copy').textContent(),displayText);
  await page.locator('.langbutton').click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  await page.locator('#agree').check();
  assert.ok(await page.locator('[data-action="accept"]').isEnabled());
  await page.locator('[data-action="accept"]').click();
  await page.getByRole('heading',{name:'Library',exact:true}).waitFor();
  const first=await page.evaluate(()=>window.honggua.state());
  assert.equal(first.license.status,'trial');assert.equal(first.license.daysRemaining,7);
  assert.equal(first.license.allowed,true);assert.equal(first.productId,'210372609');
  assert.equal(first.license.productConfigured,false);
  assert.ok(first.license.trialEndsAt>Date.now());
  assert.equal(await page.title(),'Honggua Movie Manager');
  console.log('PASS: installed app exact bilingual EULA, consent and local 7-day trial activation');
  await instance.close();instance=null;
  instance=await start();page=await instance.firstWindow();
  await page.getByRole('heading',{name:'Library',exact:true}).waitFor({timeout:20000});
  const restarted=await page.evaluate(()=>window.honggua.state());
  assert.equal(restarted.license.status,'trial');assert.equal(restarted.license.allowed,true);
  assert.equal(restarted.license.trialEndsAt,first.license.trialEndsAt);
  assert.equal(restarted.license.daysRemaining,7);
  console.log('PASS: installed app restart preserves trial expiration and access');
 }finally{await instance?.close();await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
