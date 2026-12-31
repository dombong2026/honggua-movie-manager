'use strict';
// This test drives the real packaged Windows app and real registry fingerprint.
// Only HTTPS transport is replaced, by an ephemeral CI-only signed-grant fixture.
const {installBambodiaFixture}=require('./bambodia-fixture.cjs');
const {_electron:electron}=require('playwright'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const DAY=86400000;
function installTrialFixture(_electron,{secret,originalStart,offset=0,offline=false}){
 const crypto=process.getBuiltinModule('crypto'),old=global.fetch,real=Date.now.bind(Date);
 Date.now=()=>real()+offset;
 global.__trialQA={start:originalStart,device:null,calls:0,offline};
 global.fetch=async(input,options={})=>{
  const url=String(input);
  if(url!=='https://bambodia.com/api/v1/honggua/trial')return old(input,options);
  const {product_id,device}=JSON.parse(options.body);const q=global.__trialQA;
  if(options.method!=='POST'||options.redirect!=='error'||product_id!=='210372609'||!/^[a-f0-9]{64}$/.test(device))throw Error('Unexpected trial contract');
  q.calls++;q.device=device;if(q.offline)throw Error('Isolated network outage');
  const now=Date.now();q.start??=now;const payload=Buffer.from(JSON.stringify({v:1,productId:product_id,device,issuedAt:now,trialStartedAt:q.start,trialEndsAt:q.start+604800000,leaseUntil:Math.min(q.start+604800000,now+86400000)}));
  const grant=payload.toString('base64url')+'.'+crypto.sign(null,payload,secret).toString('base64url');
  return new Response(JSON.stringify({grant}),{status:200,headers:{'Content-Type':'application/json'}});
 };
}
(async()=>{
 const [executablePath,privatePath]=process.argv.slice(2),secret=await fs.readFile(privatePath,'utf8');
 const report=require('./bambodia-sandbox/verify-report.cjs').loadReport(process.env.HGM_SANDBOX_REPORT);
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'honggua-server-mode-'));let instance;
 const start=async(name,args)=>{
  const profile=path.join(root,name);
  instance=await electron.launch({executablePath:path.resolve(executablePath),args:['--user-data-dir='+profile],timeout:30000});
  assert.equal(await instance.evaluate(({app})=>app.isPackaged),true);
  await instance.evaluate(installBambodiaFixture,report);
  await instance.evaluate(installTrialFixture,{secret,...args});
  const p=await instance.firstWindow();p.setDefaultTimeout(25000);await p.getByRole('heading',{name:'Start your 7-day trial'}).waitFor();
  assert.equal((await p.evaluate(()=>window.honggua.state())).license.serverTrial,true);
  await p.waitForFunction(()=>document.querySelector('.agreement-copy')?.textContent?.includes('ENGLISH'));
  await p.locator('#agree').check();await p.getByRole('button',{name:'Accept and start trial'}).click();return p;
 };
 try{
  let page=await start('first',{originalStart:null,offline:true});
  await page.getByRole('heading',{name:'Trial verification required'}).waitFor();
  assert.equal((await page.evaluate(()=>window.honggua.state())).license.allowed,false);
  await instance.evaluate(()=>{global.__trialQA.offline=false});
  await page.getByRole('button',{name:'Verify free trial'}).click();
  await page.getByRole('heading',{name:'Library',exact:true}).waitFor();
  const first=await page.evaluate(()=>window.honggua.state()),q=await instance.evaluate(()=>global.__trialQA);
  assert.equal(first.license.daysRemaining,7);assert.equal(first.license.trialEndsAt,q.start+7*DAY);assert.equal(first.license.trialVerifiedUntil,q.start+DAY);
  assert.match(q.device,/^[a-f0-9]{64}$/);
  await instance.close();instance=null;
  // Different user-data directory simulates deletion/reinstall; Windows machine
  // fingerprint is unchanged, and the server fixture preserves its first start.
  page=await start('clean',{originalStart:q.start,offset:8*DAY});
  await page.getByRole('heading',{name:'Your free trial has ended'}).waitFor();
  const expired=await page.evaluate(()=>window.honggua.state()),second=await instance.evaluate(()=>global.__trialQA);
  assert.equal(second.device,q.device);assert.equal(expired.license.trialEndsAt,first.license.trialEndsAt);assert.equal(expired.license.allowed,false);
  await page.locator('#license-key').fill('BAM-'+'A'.repeat(48));await page.getByRole('button',{name:'Activate license',exact:true}).click();
  await page.getByRole('heading',{name:'Library',exact:true}).waitFor();assert.equal((await page.evaluate(()=>window.honggua.state())).license.status,'licensed');
  await page.locator('#sidebar [data-action="nav:market"]').click();
  await page.evaluate(()=>window.confirm=()=>true);await page.getByRole('button',{name:'Deactivate device'}).click();
  await page.getByRole('heading',{name:'Your free trial has ended'}).waitFor();
  console.log('PASS: packaged Windows server-required trial, offline fail-closed, signed grant, real stable fingerprint across clean profile, fixed server expiry and paid activation/deactivation with isolated responses.');
 }finally{await instance?.close();await fs.rm(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
