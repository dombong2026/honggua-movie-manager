'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {AccessController,DAY}=require('../src/access.cjs'),{verifyGrant,requestTrial}=require('../src/trial.cjs'),{validateBuildConfig}=require('../src/build-config.cjs'),{licenseRequest}=require('../src/core.cjs');
const product='210372609',device='a'.repeat(64),key='BAM-'+'A'.repeat(48);
const base=Date.UTC(2026,11,31),pair=crypto.generateKeyPairSync('ed25519');
const pem=pair.publicKey.export({type:'spki',format:'pem'});
function token(start,now,extra={}){
 const buf=Buffer.from(JSON.stringify({v:1,productId:product,device,issuedAt:now,trialStartedAt:start,trialEndsAt:start+7*DAY,leaseUntil:Math.min(start+7*DAY,now+DAY),...extra}));
 return buf.toString('base64url')+'.'+crypto.sign(null,buf,pair.privateKey).toString('base64url');
}
function harness(){
 let now=base,record=null,issuedStart=null,fail=null,other=null;
 const store={load:t=>record?structuredClone(record):{version:1,agreement:null,trialStart:null,highWater:t,device:'b'.repeat(64),credential:null,lease:null},save:r=>{record=structuredClone(r)}};
 const trialService={device,verify:(t,p,d,n)=>verifyGrant(t,p,d,pair.publicKey,n),request:async()=>{if(fail)throw Object.assign(Error(fail),{code:fail});issuedStart??=now;return other||token(issuedStart,now)}};
 return {controller:()=>new AccessController({store,trialService,productId:product,agreementVersion:'v1',request:async()=>({checkAgainSeconds:21600}),wall:()=>now,monotonic:()=>0}),
 advance:n=>now+=n,reset:()=>record=null,fail:code=>fail=code,override:value=>other=value,now:()=>now,record:()=>record};
}
test('server trial requires valid signed grant; 24h offline lease and fixed 7-day expiry survive clean profile',async()=>{
 const h=harness();let a=h.controller();assert.equal(a.accept().status,'trial_verification_required');assert.throws(()=>a.requireAccess(),/ACCESS_REQUIRED/);
 h.fail('TRIAL_NETWORK');await assert.rejects(a.refreshTrial(),/TRIAL_NETWORK/);assert.equal(a.snapshot().allowed,false);h.fail(null);
 let first=await a.refreshTrial();assert.equal(first.status,'trial');assert.equal(first.trialEndsAt,base+7*DAY);
 assert.equal(first.trialVerifiedUntil,base+DAY);assert.equal(h.record().trialStart,null);
 h.advance(DAY);assert.equal(a.snapshot().status,'trial_verification_required');assert.equal(a.snapshot().allowed,false);
 assert.equal((await a.refreshTrial()).trialEndsAt,first.trialEndsAt);
 h.advance(5*DAY);h.reset();a=h.controller();assert.equal(a.accept().allowed,false);assert.equal((await a.refreshTrial()).daysRemaining,1);
 assert.equal(a.snapshot().trialEndsAt,first.trialEndsAt);h.advance(DAY);
 assert.equal(a.snapshot().status,'trial_expired');h.reset();a=h.controller();a.accept();assert.equal((await a.refreshTrial()).status,'trial_expired');
 assert.equal((await a.license('activate',key)).status,'licensed');assert.equal((await a.license('deactivate')).status,'trial_expired');
});
test('network outage never extends a grant; forged and inconsistent signed grants fail closed',async()=>{
 const h=harness(),a=h.controller();a.accept();await a.refreshTrial();const first=a.snapshot();
 h.fail('TRIAL_NETWORK');await assert.rejects(a.refreshTrial(),/TRIAL_NETWORK/);assert.equal(a.snapshot().trialVerifiedUntil,first.trialVerifiedUntil);
 h.fail(null);h.advance(1000);h.override(token(base+1000,h.now()));
 await assert.rejects(a.refreshTrial(),/TRIAL_REJECTED/);assert.equal(a.snapshot().allowed,false);
 await assert.rejects(a.refreshTrial(),/TRIAL_REJECTED/);assert.equal(a.snapshot().allowed,false);
 h.override(null);assert.equal((await a.refreshTrial()).trialEndsAt,first.trialEndsAt);
 h.override('broken.grant');await assert.rejects(a.refreshTrial(),/TRIAL_REJECTED/);assert.equal(a.snapshot().allowed,false);
});
test('server signature, product, hardware fingerprint, time and lease checks',()=>{
 const ok=token(base,base);assert.equal(verifyGrant(ok,product,device,pair.publicKey,base).leaseUntil,base+DAY);
 for(const bad of [token(base,base,{leaseUntil:base+2*DAY}),token(base,base,{trialEndsAt:base+8*DAY}),token(base,base,{device:'c'.repeat(64)}),token(base,base,{productId:'210372608'}),token(base+DAY,base+DAY),token(base,base,{unwanted:true}),ok.slice(0,-5)+'AAAAA'])assert.throws(()=>verifyGrant(bad,product,device,pair.publicKey,base),/TRIAL_REJECTED/);
 assert.throws(()=>verifyGrant(ok,product,'c'.repeat(64),pair.publicKey,base),/TRIAL_REJECTED/);
});
test('server-required staging configuration pins HTTPS host, product and public key',async()=>{
 const qa=require('../src/commercial-config.json'),staging={...qa,releaseChannel:'staging-qa',trialMode:'server',trialPublicKey:pem,bambodiaOrigin:'https://staging.example.test'};
 assert.equal(validateBuildConfig(staging).origin,'https://staging.example.test');
 assert.throws(()=>validateBuildConfig({...staging,trialMode:'local-qa'}));
 assert.throws(()=>validateBuildConfig({...staging,trialPublicKey:null}));
 assert.throws(()=>validateBuildConfig({...staging,trialPublicKey:pair.privateKey.export({type:'pkcs8',format:'pem'})}));
 assert.throws(()=>validateBuildConfig({...staging,bambodiaOrigin:'https://bambodia.com'}));
 assert.throws(()=>validateBuildConfig({...staging,releaseChannel:'production'}));
 assert.throws(()=>validateBuildConfig({...staging,bambodiaOrigin:'http://staging.example.test'}));
 const fake=async(url,opt)=>{assert.equal(url,'https://staging.example.test/api/v1/honggua/trial');assert.equal(opt.redirect,'error');assert.deepEqual(JSON.parse(opt.body),{product_id:product,device});return new Response(JSON.stringify({grant:token(base,base)}))};
 assert.equal(await requestTrial(product,device,fake,staging.bambodiaOrigin),token(base,base));
 await licenseRequest('activate',product,key,device,async(url,opt)=>{assert.equal(url,'https://staging.example.test/api/v1/licenses/device/activate');assert.equal(opt.redirect,'error');return new Response(JSON.stringify({valid:true,status:'activated',product_id:product,tier:'regular',check_again_after_seconds:21600}))},staging.bambodiaOrigin);
});
