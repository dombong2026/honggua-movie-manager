'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {officialUrl,allowedNavigation,PARTITION,OfficialSite}=require('../src/official-site.cjs');
test('official routes are fixed, validated, public HTTPS and distinct',()=>{
 assert.equal(officialUrl('browse'),'https://hongguoduanju.com/');
 assert.equal(officialUrl('ranking'),'https://hongguoduanju.com/rank/hot-drama');
 assert.equal(officialUrl('new'),'https://hongguoduanju.com/rank/new-drama');
 for(const invalid of [null,'toString','__proto__','https://example.org/','../'])assert.throws(()=>officialUrl(invalid),{code:'INVALID_ACTION'});
 assert.ok(!PARTITION.startsWith('persist:'));
});
test('navigation is restricted to the official HTTPS origin',()=>{
 for(const url of ['https://hongguoduanju.com/','https://hongguoduanju.com/rank/new-drama','https://hongguoduanju.com/category/real-drama?x=1'])assert.equal(allowedNavigation(url),true);
 for(const url of ['http://hongguoduanju.com/','https://hongguoduanju.com.evil.test/','https://evil.test@hongguoduanju.com/','https://hongguoduanju.com@evil.test/','https://hongguoduanju.com:8443/','file:///tmp/test','javascript:alert(1)','blob:https://hongguoduanju.com/a','about:blank','data:text/plain,a',null])assert.equal(allowedNavigation(url),false);
});
test('external browser only receives pinned route and requires access',async()=>{
 let allowed=false;const calls=[];
 const site=new OfficialSite({shell:{openExternal:async url=>calls.push(url)},requireAccess:()=>{if(!allowed)throw Object.assign(new Error('ACCESS_REQUIRED'),{code:'ACCESS_REQUIRED'})}});
 await assert.rejects(site.external('browse'),{code:'ACCESS_REQUIRED'});allowed=true;
 await assert.rejects(site.external('https://example.org/'),{code:'INVALID_ACTION'});
 await site.external('new');assert.deepEqual(calls,[officialUrl('new')]);
});
