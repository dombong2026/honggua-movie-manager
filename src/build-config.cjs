'use strict';
const crypto=require('node:crypto'),C=require('./core.cjs');
function validateBuildConfig(config){
 const origin=C.marketplaceOrigin(config.bambodiaOrigin);
 if(config.productId!=='210372609'||config.trialDays!==7||config.marketplaceEnabled!==true)throw Error('Invalid product configuration');
 if(config.releaseChannel==='integration-qa'&&config.trialMode==='local-qa'&&config.trialPublicKey===null&&origin===C.BAMBODIA)return {...config,origin};
 if(!['server-trial-qa','staging-qa','production'].includes(config.releaseChannel)||config.trialMode!=='server')throw Error('Server trial is required');
 if(config.releaseChannel==='production'&&origin!==C.BAMBODIA)throw Error('Production host must be Bambodia');
 if(config.releaseChannel==='staging-qa'&&origin===C.BAMBODIA)throw Error('Staging must use a dedicated host');
 if(typeof config.trialPublicKey!=='string'||!/^-----BEGIN PUBLIC KEY-----\r?\n[\s\S]+-----END PUBLIC KEY-----\s*$/.test(config.trialPublicKey))throw Error('Only a public verification key may be packaged');
 const publicKey=crypto.createPublicKey(config.trialPublicKey);
 if(publicKey.asymmetricKeyType!=='ed25519')throw Error('Ed25519 verification key required');
 return {...config,origin,publicKey};
}
module.exports={validateBuildConfig};
