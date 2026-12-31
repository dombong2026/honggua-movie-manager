'use strict';
// Independently authored commercial access state. No upstream GPL modules.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {performance}=require('node:perf_hooks');
const DAY=86400000,TRIAL_MS=7*DAY,MAX_LEASE_MS=21600000,CLOCK_TOLERANCE=300000;
function err(code){throw Object.assign(new Error(code),{code})}
function validateProduct(value){if(typeof value!=='string'||!/^\d{9}$/.test(value))err('PRODUCT_NOT_CONFIGURED');return value}
function keyValid(key){if(typeof key!=='string'||!/^BAM-[A-F0-9]{48}$/.test(key))err('INVALID_LICENSE');return key}
const safeTime=n=>Number.isSafeInteger(n)&&n>=0;
function fresh(now){return {version:1,agreement:null,trialStart:null,highWater:now,device:crypto.randomBytes(32).toString('hex'),credential:null,lease:null,trialToken:null,trialDenied:false}}
function validRecord(r){
 return r?.version===1&&safeTime(r.highWater)&&(r.trialStart===null||safeTime(r.trialStart)&&r.trialStart<=r.highWater)&&
 (r.trialDenied===undefined||typeof r.trialDenied==='boolean')&&
 (r.trialToken===undefined||r.trialToken===null||typeof r.trialToken==='string'&&r.trialToken.length<=4096)&&
 (r.agreement===null||typeof r.agreement==='string')&&/^[a-f0-9]{64}$/.test(r.device||'')&&
 (r.credential===null||/^BAM-[A-F0-9]{48}$/.test(r.credential?.key||'')&&/^\d{9}$/.test(r.credential?.product||'')&&(r.credential.pending===undefined||typeof r.credential.pending==='boolean'))&&
 (r.lease===null||safeTime(r.lease?.verifiedAt)&&safeTime(r.lease?.until)&&r.lease.until>=r.lease.verifiedAt&&r.lease.until-r.lease.verifiedAt<=MAX_LEASE_MS&&typeof r.lease.product==='string'&&r.lease.product===r.credential?.product);
}
function reconcile(records){
 if(!records.length)err('ACCESS_STORAGE_ERROR');const s=records.sort((a,b)=>b.highWater-a.highWater)[0];
 const matching=records.filter(r=>r.device===s.device);if(matching.length!==records.length)err('ACCESS_STORAGE_ERROR');
 // Earliest trial start wins when recovering an interrupted write; no extension.
 const starts=matching.map(r=>r.trialStart).filter(safeTime);
 return {...s,trialStart:starts.length?Math.min(...starts):null};
}
class EncryptedStore{
 constructor(dir,storage){this.dir=dir;this.storage=storage;this.paths=[path.join(dir,'access.enc'),path.join(dir,'access.backup.enc')]}
 available(){return this.storage.isEncryptionAvailable()&&!(process.platform==='linux'&&this.storage.getSelectedStorageBackend?.()==='basic_text')}
 load(now){
  if(!this.available())err('ACCESS_STORAGE_ERROR');
  const present=this.paths.filter(p=>fs.existsSync(p));if(!present.length)return fresh(now);
  const records=[];for(const file of present)try{const data=JSON.parse(this.storage.decryptString(fs.readFileSync(file)));if(validRecord(data))records.push(data)}catch{}
  return reconcile(records);
 }
 save(record){if(!this.available()||!validRecord(record))err('ACCESS_STORAGE_ERROR');fs.mkdirSync(this.dir,{recursive:true,mode:0o700});const enc=this.storage.encryptString(JSON.stringify(record));
  for(const file of this.paths){const tmp=file+'.'+crypto.randomUUID()+'.tmp';try{fs.writeFileSync(tmp,enc,{mode:0o600,flag:'wx'});fs.renameSync(tmp,file)}finally{try{fs.rmSync(tmp,{force:true})}catch{}}}
 }
}
class AccessController{
 constructor({store,productId='',agreementVersion,request,trialService=null,wall=()=>Date.now(),monotonic=()=>performance.now()}){
  this.store=store;this.productId=productId;this.agreementVersion=agreementVersion;this.request=request;this.trialService=trialService;this.trialBusy=false;this.nextTrialCheck=0;this.trialRetryAt=0;this.wall=wall;this.monotonic=monotonic;this.bootWall=wall();this.bootMono=monotonic();this.record=null;this.failed=false;this.busy=false;this.lastSaved=0;this.nextCheck=0;this.retryAt=0;
  try{this.record=store.load(this.bootWall);this.enforceTime();this.persist(true)}catch{this.failed=true}
 }
 enforceTime(){const wall=this.wall(),elapsed=Math.max(0,this.monotonic()-this.bootMono),effective=Math.floor(Math.max(wall,this.bootWall+elapsed,this.record?.highWater||0));const rollback=wall+CLOCK_TOLERANCE<Math.max(this.record?.highWater||0,this.bootWall+elapsed);if(this.record)this.record.highWater=effective;return {effective,rollback}}
 persist(force=false){if(!this.record||this.failed)return;const time=this.record.highWater;if(!force&&time-this.lastSaved<30000)return;try{this.store.save(this.record);this.lastSaved=time}catch{this.failed=true}}
 snapshot(){
  const productConfigured=/^\d{9}$/.test(this.productId);if(this.failed||!this.record)return {status:'storage_error',allowed:false,productConfigured,daysRemaining:0,hasCredential:false};
  const {effective,rollback}=this.enforceTime();this.persist();if(this.failed)return {status:'storage_error',allowed:false,productConfigured,daysRemaining:0,hasCredential:false};
  const r=this.record,grant=this.currentTrial(effective),until=this.trialService?(grant?.trialEndsAt??null):r.trialStart===null?null:r.trialStart+TRIAL_MS,remaining=until===null?7:Math.max(0,Math.ceil((until-effective)/DAY));let status,allowed=false;
  const agreementAccepted=r.agreement===this.agreementVersion;
  if(!agreementAccepted)status='agreement_required';else if(rollback)status='clock_error';else if(productConfigured&&r.credential?.product===this.productId&&r.credential.pending!==true&&r.lease?.product===this.productId&&r.lease.until>effective){status='licensed';allowed=true}
  else if(until!==null&&effective<until&&(!this.trialService||!r.trialDenied&&grant.leaseUntil>effective)){status='trial';allowed=true}
  else if(r.credential)status='license_check_required';
  else if(this.trialService&&(until===null||effective<until))status='trial_verification_required';
  else status='trial_expired';
  return {status,allowed,productConfigured,daysRemaining:remaining,trialEndsAt:until,verifiedUntil:r.lease?.until||null,hasCredential:!!r.credential,activationPending:r.credential?.pending===true,agreementAccepted,serverTrial:!!this.trialService,trialVerifiedUntil:grant?.leaseUntil??null};
 }
 accept(){if(this.failed||!this.record)err('ACCESS_STORAGE_ERROR');const {effective,rollback}=this.enforceTime();if(rollback)err('CLOCK_ERROR');this.record.agreement=this.agreementVersion;if(!this.trialService&&this.record.trialStart===null)this.record.trialStart=effective;this.persist(true);if(this.failed)err('ACCESS_STORAGE_ERROR');return this.snapshot()}
 currentTrial(effective){
  if(!this.trialService||!this.record?.trialToken||!this.trialService.device)return null;
  try{return this.trialService.verify(this.record.trialToken,this.productId,this.trialService.device,effective)}catch{return null}
 }
 async refreshTrial(){
  if(!this.trialService) return this.snapshot();
  if(this.failed||!this.record)err('ACCESS_STORAGE_ERROR');
  if(this.trialBusy)err('TRIAL_BUSY');
  const r=this.record;if(r.agreement!==this.agreementVersion)err('AGREEMENT_REQUIRED');
  if(!this.trialService.device)err('TRIAL_DEVICE');
  if(this.enforceTime().rollback)err('CLOCK_ERROR');
  if(r.highWater<this.trialRetryAt)err('TRIAL_THROTTLED');
  this.trialBusy=true;
  try{
   const token=await this.trialService.request(this.productId,this.trialService.device);
   const {effective,rollback}=this.enforceTime();if(rollback)err('CLOCK_ERROR');
   const grant=this.trialService.verify(token,this.productId,this.trialService.device,effective);
   const previous=this.currentTrial(effective);
   if(previous&&(previous.trialStartedAt!==grant.trialStartedAt||grant.issuedAt<previous.issuedAt))err('TRIAL_REJECTED');
   r.trialToken=token;r.trialDenied=false;this.trialRetryAt=0;
   this.nextTrialCheck=effective+Math.max(60000,Math.min(3600000,grant.leaseUntil-effective-300000));
   this.persist(true);if(this.failed)err('ACCESS_STORAGE_ERROR');return this.snapshot();
  }catch(e){
   if(e?.code==='TRIAL_REJECTED'){r.trialDenied=true;this.persist(true)}
   this.trialRetryAt=e?.code==='TRIAL_THROTTLED'?r.highWater+900000:0;
   this.nextTrialCheck=r.highWater+(e?.code==='TRIAL_THROTTLED'?900000:60000);
   throw e;
  }finally{this.trialBusy=false}
 }
 shouldRefreshTrial(){
  if(!this.trialService||!this.trialService.device||this.failed||this.trialBusy)return false;
  const s=this.snapshot();return s.agreementAccepted&&s.status!=='licensed'&&s.status!=='clock_error'&&s.status!=='storage_error'&&s.status!=='trial_expired'&&this.record.highWater>=this.nextTrialCheck;
 }
 requireAccess(){const s=this.snapshot();if(!s.allowed)err('ACCESS_REQUIRED');return s}
 async license(action,key){
  if(!['activate','retry-activation','validate','deactivate'].includes(action))err('INVALID_ACTION');
  if(this.failed||!this.record)err('ACCESS_STORAGE_ERROR');if(this.busy)err('LICENSE_BUSY');const product=validateProduct(this.productId),r=this.record;
  if(r.agreement!==this.agreementVersion)err('AGREEMENT_REQUIRED');
  if(this.enforceTime().rollback)err('CLOCK_ERROR');
  if(r.highWater<this.retryAt)err('LICENSE_THROTTLED');
  if(action==='retry-activation'){if(r.credential?.pending!==true)err('LICENSE_UNCONFIGURED');key=r.credential.key;action='activate'}
  if(action==='activate'){
   key=keyValid(key);
   if(r.credential&&r.credential.key!==key)err('DEACTIVATE_FIRST');
   // Save before the call: a timeout may occur after Bambodia has occupied a slot.
   // An ambiguous activation must be retried idempotently, not auto-validated.
   if(!r.credential){r.credential={key,product,pending:true};r.lease=null;this.persist(true);if(this.failed)err('ACCESS_STORAGE_ERROR')}
  }
  if(!r.credential||r.credential.product!==product)err('LICENSE_UNCONFIGURED');
  if(action==='validate'&&r.credential.pending===true)err('ACTIVATION_PENDING');
  this.busy=true;
  try{
   const result=await this.request(action,product,r.credential.key,r.device);const {effective,rollback}=this.enforceTime();
   if(rollback)err('CLOCK_ERROR');
   if(action==='deactivate'){r.credential=null;r.lease=null;this.nextCheck=0}
   else{const lease=Number(result?.checkAgainSeconds);if(!Number.isFinite(lease)||lease<=0)err('LICENSE_RESPONSE_INVALID');r.credential.pending=false;r.lease={product,verifiedAt:effective,until:effective+Math.min(MAX_LEASE_MS,Math.floor(lease*1000))};this.nextCheck=effective+Math.min(1800000,Math.max(1000,Math.floor(lease*500)))}
   this.retryAt=0;this.persist(true);if(this.failed)err('ACCESS_STORAGE_ERROR');return this.snapshot();
  }catch(e){
   if(e?.code==='LICENSE_REJECTED'||(action==='activate'&&r.credential?.pending===true&&['LICENSE_CONFLICT','LICENSE_INVALID_REQUEST'].includes(e?.code))){
    r.lease=null;r.credential=null;this.nextCheck=0;this.persist(true);
   }else{
    if(e?.code==='LICENSE_RESPONSE_INVALID'){r.lease=null;this.persist(true)}
    const delay=e?.code==='LICENSE_THROTTLED'?Math.min(900000,Math.max(1000,e.retryAfterMs||60000)):0;
    this.retryAt=delay?this.record.highWater+delay:0;
    this.nextCheck=this.record.highWater+Math.max(300000,delay);
   }
   throw e;
  }finally{this.busy=false}
 }
 shouldCheck(){const s=this.snapshot();return !this.failed&&!this.busy&&s.productConfigured&&s.hasCredential&&!s.activationPending&&s.agreementAccepted&&s.status!=='clock_error'&&this.record.highWater>=this.nextCheck}
 flush(){if(this.record&&!this.failed){this.enforceTime();this.persist(true)}}
}
module.exports={EncryptedStore,AccessController,TRIAL_MS,MAX_LEASE_MS,DAY,validRecord,reconcile};
