'use strict';
// Production trial grants are issued only by the marketplace, signed with Ed25519.
// The client embeds ONLY the public verification key, never a signing secret.
const crypto=require('node:crypto'),{execFile}=require('node:child_process');
const {BAMBODIA,marketplaceOrigin}=require('./core.cjs');
const DAY=86400000,TRIAL=7*DAY,MAX_OFFLINE=DAY;
const fail=code=>{throw Object.assign(new Error(code),{code})};
function verifyGrant(token,product,device,publicKey,now){
 try{
  if(typeof token!=='string'||token.length>4096||!/^[-_a-zA-Z0-9]+\.[-_a-zA-Z0-9]+$/.test(token))fail('TRIAL_REJECTED');
  const [p,s]=token.split('.'),payload=Buffer.from(p,'base64url'),sig=Buffer.from(s,'base64url');
  if(sig.length!==64||!crypto.verify(null,payload,publicKey,sig))fail('TRIAL_REJECTED');
  const g=JSON.parse(payload.toString('utf8'));
  if(Object.keys(g).sort().join(',')!=='device,issuedAt,leaseUntil,productId,trialEndsAt,trialStartedAt,v'||g.v!==1||g.productId!==product||g.device!==device||![g.issuedAt,g.trialStartedAt,g.trialEndsAt,g.leaseUntil].every(Number.isSafeInteger))fail('TRIAL_REJECTED');
  if(g.trialStartedAt<0||g.issuedAt<g.trialStartedAt||g.trialEndsAt-g.trialStartedAt!==TRIAL||g.issuedAt>now+300000||g.leaseUntil>g.trialEndsAt||g.leaseUntil>g.issuedAt+MAX_OFFLINE||g.leaseUntil<Math.min(g.issuedAt,g.trialEndsAt))fail('TRIAL_REJECTED');
  return g;
 }catch{fail('TRIAL_REJECTED')}
}
function fingerprint(){
 if(process.platform!=='win32')return Promise.reject(Object.assign(new Error('TRIAL_DEVICE'),{code:'TRIAL_DEVICE'}));
 // Do not expose the Windows MachineGuid outside the OS. A domain-separated hash
 // is stable across app reinstall / userData removal on the same installation.
 return new Promise((resolve,reject)=>execFile('reg.exe',['query','HKLM\\SOFTWARE\\Microsoft\\Cryptography','/v','MachineGuid','/reg:64'],{windowsHide:true,timeout:5000},(e,stdout)=>{
  const value=stdout?.match(/MachineGuid\s+REG_SZ\s+([\da-f-]{36})/i)?.[1];
  if(e||!value)return reject(Object.assign(new Error('TRIAL_DEVICE'),{code:'TRIAL_DEVICE'}));
  resolve(crypto.createHash('sha256').update('honggua-commercial-trial:v1:'+value.toLowerCase()).digest('hex'));
 }));
}
async function requestTrial(product,device,fetcher=fetch,origin=BAMBODIA){
 if(!/^\d{9}$/.test(product)||!/^[a-f0-9]{64}$/.test(device))fail('TRIAL_REJECTED');
 let response;try{response=await fetcher(marketplaceOrigin(origin)+'/api/v1/honggua/trial',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({product_id:product,device}),redirect:'error',signal:AbortSignal.timeout(12000)})}catch{fail('TRIAL_NETWORK')}
 if(response.status!==200)fail(response.status===429?'TRIAL_THROTTLED':response.status>=500?'TRIAL_NETWORK':'TRIAL_REJECTED');
 const data=await response.json().catch(()=>null);if(typeof data?.grant!=='string')fail('TRIAL_REJECTED');return data.grant;
}
module.exports={verifyGrant,fingerprint,requestTrial,DAY,TRIAL,MAX_OFFLINE};
