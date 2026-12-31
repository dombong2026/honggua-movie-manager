'use strict';
const fs=require('node:fs'),path=require('node:path');
// The installer keeps a canonical copy in resources/legal, outside app.asar.
function readAgreement({isPackaged=false,resourcesPath,sourceRoot=path.join(__dirname,'..')}={}){
 const file=isPackaged?path.join(resourcesPath,'legal','Honggua-EULA.txt'):path.join(sourceRoot,'LICENSE');
 try{
  const text=fs.readFileSync(file,'utf8');
  if(!text.trim()||!text.includes('ENGLISH')||!/[\u1780-\u17ff]/u.test(text))throw new Error('Invalid bilingual agreement');
  return text;
 }catch{throw Object.assign(new Error('AGREEMENT_UNAVAILABLE'),{code:'AGREEMENT_UNAVAILABLE'})}
}
module.exports={readAgreement};
