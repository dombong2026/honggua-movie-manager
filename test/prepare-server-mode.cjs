'use strict';
// CI-only ephemeral public-key injection. Never upload the private fixture.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const privatePath=process.argv[2];if(!privatePath)throw Error('Runner temporary private key path required');
const p=path.join(__dirname,'../src/commercial-config.json'),c=JSON.parse(fs.readFileSync(p,'utf8'));
if(c.releaseChannel!=='integration-qa'||c.trialMode!=='local-qa')throw Error('Expected local QA source configuration');
const pair=crypto.generateKeyPairSync('ed25519');
fs.writeFileSync(privatePath,pair.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx'});
const next={...c,releaseChannel:'server-trial-qa',trialMode:'server',trialPublicKey:pair.publicKey.export({type:'spki',format:'pem'})};
require('../src/build-config.cjs').validateBuildConfig(next);
fs.writeFileSync(p,JSON.stringify(next,null,2)+'\n');
