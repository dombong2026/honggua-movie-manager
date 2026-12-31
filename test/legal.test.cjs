'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {readAgreement}=require('../src/legal.cjs'),manifest=require('../package.json');
test('development and packaged EULA match the canonical bilingual agreement',()=>{
 const root=path.join(__dirname,'..'),canonical=fs.readFileSync(path.join(root,'LICENSE'),'utf8');
 assert.equal(readAgreement(),canonical);
 assert.ok(manifest.build.extraResources.some(x=>x.from==='LICENSE'&&x.to==='legal/Honggua-EULA.txt'));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'honggua-legal-'));
 try{
  fs.mkdirSync(path.join(dir,'legal'));
  fs.writeFileSync(path.join(dir,'legal','Honggua-EULA.txt'),canonical);
  assert.equal(readAgreement({isPackaged:true,resourcesPath:dir}),canonical);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('missing, blank or non-bilingual packaged EULA fails closed',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'honggua-legal-'));
 try{
  const read=()=>readAgreement({isPackaged:true,resourcesPath:dir});
  assert.throws(read,{code:'AGREEMENT_UNAVAILABLE'});
  fs.mkdirSync(path.join(dir,'legal'));
  const file=path.join(dir,'legal','Honggua-EULA.txt');
  for(const text of ['', 'ENGLISH only','ខ្មែរ']){
   fs.writeFileSync(file,text);assert.throws(read,{code:'AGREEMENT_UNAVAILABLE'});
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
