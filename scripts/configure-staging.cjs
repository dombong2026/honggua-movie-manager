'use strict';
// Run in a disposable checkout. The only key this script accepts is PUBLIC.
const fs=require('node:fs'),path=require('node:path');
const {validateBuildConfig}=require('../src/build-config.cjs');
const [origin,destination]=process.argv.slice(2);
if(!origin||!destination)throw Error('Usage: node scripts/configure-staging.cjs https://your-approved-staging-host public-key.pem');
const publicKey=fs.readFileSync(destination,'utf8');
if(!/^-----BEGIN PUBLIC KEY-----\r?\n[\s\S]+-----END PUBLIC KEY-----\s*$/.test(publicKey))throw Error('Supply an Ed25519 PUBLIC PEM only');
const file=path.join(__dirname,'../src/commercial-config.json'),current=JSON.parse(fs.readFileSync(file,'utf8'));
const next={...current,releaseChannel:'staging-qa',trialMode:'server',trialPublicKey:publicKey,bambodiaOrigin:origin};
validateBuildConfig(next);
const manifestPath=path.join(__dirname,'../package.json'),manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
manifest.build.appId='com.tonsamith.hongguamoviemanager.stagingqa';
manifest.build.artifactName='Honggua-Movie-Manager-Staging-QA-Setup-${version}.${ext}';
manifest.build.nsis.shortcutName='Honggua Movie Manager — Staging QA';
fs.writeFileSync(file,JSON.stringify(next,null,2)+'\n');fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
console.log('Staging build configured; only the pinned staging HTTPS origin and public key are present. No production release.');
