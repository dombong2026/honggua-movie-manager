'use strict';
// QA-only launcher, deliberately excluded from installer. Never use this in production.
const {safeStorage}=require('electron'),crypto=require('node:crypto');
const offset=Number(process.env.HGM_TEST_CLOCK_OFFSET||0);const real=Date.now.bind(Date);Date.now=()=>real()+offset;
if(process.platform==='linux'){
 const key=crypto.createHash('sha256').update('qa fixture only').digest();
 safeStorage.isEncryptionAvailable=()=>true;safeStorage.getSelectedStorageBackend=()=>'qa-aes';
 safeStorage.encryptString=s=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);return Buffer.concat([iv,c.update(s,'utf8'),c.final(),c.getAuthTag()])};
 safeStorage.decryptString=b=>{const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(-16));return Buffer.concat([d.update(b.subarray(12,-16)),d.final()]).toString('utf8')};
}
const report=process.env.HGM_SANDBOX_REPORT?require('./bambodia-sandbox/verify-report.cjs').loadReport(process.env.HGM_SANDBOX_REPORT):null;
require('./bambodia-fixture.cjs').installBambodiaFixture(null,report);
if(process.env.HGM_CATALOG_FIXTURE_PATH)require('./catalog-fixture.cjs').installCatalogFixture(process.env.HGM_CATALOG_FIXTURE_PATH);
require('../src/main.cjs');
