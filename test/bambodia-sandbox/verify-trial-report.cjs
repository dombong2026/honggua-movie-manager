'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {verifyGrant,DAY}=require('../../src/trial.cjs');
function verify(file){
 const data=JSON.parse(fs.readFileSync(file,'utf8'));
 assert.deepEqual(Object.keys(data).sort(),['schema','productId','device','start','publicKey','first','renewal','expired'].sort());
 assert.equal(data.schema,1);assert.equal(data.productId,'210372609');assert.equal(data.device,'a'.repeat(64));
 const raw=Buffer.from(data.publicKey,'base64');assert.equal(raw.length,32);
 const pub=crypto.createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),raw]),format:'der',type:'spki'});
 for(const [name,days] of [['first',0],['renewal',6],['expired',8]]){
  const g=verifyGrant(data[name],data.productId,data.device,pub,data.start+days*DAY);assert.equal(g.trialStartedAt,data.start);assert.equal(g.trialEndsAt,data.start+7*DAY);assert.equal(g.leaseUntil,data.start+Math.min(7,days+1)*DAY);
 }
 console.log('PASS: actual Laravel trial signatures verify in desktop; renewal and expiry preserve first server registration.');
}
if(require.main===module)verify(process.argv[2]);
module.exports={verify};
