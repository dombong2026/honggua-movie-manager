'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const checks=['draftRejected','unpaidRejected','wrongAmountRejected','forgedWebhookRejected','paymentVerified','duplicateIdempotent','entitlementIssued','licenseIssued','downloadAuthorized','wrongProductDenied','activationIdempotent','deviceConflict','deactivation','revocation'];
const statuses={activate:200,validate:200,deactivate:200,conflict:409,beforeActivation:403,wrongProduct:403,revoked:403};
const permitted=['valid','status','product_id','tier','check_again_after_seconds'];
function loadReport(file){
 const report=JSON.parse(fs.readFileSync(file,'utf8'));
 assert.deepEqual(Object.keys(report).sort(),['schema','productId','priceMinor','currency','version','platform','isolation','checks','responses'].sort());
 assert.equal(report.schema,1);assert.equal(report.productId,'210372609');assert.equal(report.priceMinor,2500);assert.equal(report.currency,'USD');assert.equal(report.version,'0.0.1');assert.equal(report.platform,'windows-x64');assert.equal(report.isolation,'laravel-sqlite-memory-simulated-stripe');
 assert.deepEqual([...report.checks].sort(),[...checks].sort());
 assert.deepEqual(Object.keys(report.responses).sort(),Object.keys(statuses).sort());
 for(const [name,status] of Object.entries(statuses)){
  const entry=report.responses[name];assert.deepEqual(Object.keys(entry).sort(),['status','body'].sort());assert.equal(entry.status,status);
  for(const field of Object.keys(entry.body))assert.ok(permitted.includes(field),'Unexpected response field '+field);
  if(status===200){assert.equal(entry.body.valid,true);assert.equal(entry.body.status,{activate:'activated',validate:'active',deactivate:'deactivated'}[name]);if(name!=='deactivate'){assert.equal(String(entry.body.product_id),report.productId);assert.equal(entry.body.tier,'regular');assert.equal(entry.body.check_again_after_seconds,21600)}}
 }
 assert.ok(!/BAM-[A-F0-9]{48}|sk_(test|live)_|whsec_/.test(JSON.stringify(report)));
 return report;
}
async function verify(file){
 const report=loadReport(file),core=require('../../src/core.cjs');
 const key='BAM-'+'A'.repeat(48),device='a'.repeat(64);
 const request=(action,name)=>core.licenseRequest(action,report.productId,key,device,async()=>{const entry=report.responses[name];return new Response(JSON.stringify(entry.body),{status:entry.status,headers:{'Content-Type':'application/json'}})});
 for(const action of ['activate','validate','deactivate'])await request(action,action);
 await assert.rejects(request('activate','conflict'),{message:'LICENSE_CONFLICT'});
 for(const name of ['beforeActivation','wrongProduct','revoked'])await assert.rejects(request('validate',name),{message:'LICENSE_REJECTED'});
 console.log('PASS: '+checks.length+' isolated server purchase/activation gates and 7 actual sanitized API responses match desktop client contract.');
}
if(require.main===module)verify(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1});
module.exports={loadReport,verify};
