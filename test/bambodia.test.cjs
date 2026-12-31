'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {licenseRequest}=require('../src/core.cjs');
const p='210372609',key='BAM-'+'A'.repeat(48),device='a'.repeat(64);
const call=(action,res)=>licenseRequest(action,p,key,device,async()=>res);
const valid=(status,extra={})=>new Response(JSON.stringify({valid:true,status,product_id:Number(p),tier:'regular',check_again_after_seconds:21600,...extra}),{status:200});
test('exact device activate, validate and deactivate success response',async()=>{
 assert.equal((await call('activate',valid('activated'))).tier,'regular');
 assert.equal((await call('validate',valid('active',{tier:'extended'}))).checkAgainSeconds,21600);
 assert.equal((await call('deactivate',new Response('{"valid":true,"status":"deactivated"}'))).status,'deactivated');
});
test('failed, redirected and malformed responses never grant a lease',async()=>{
 for(const [status,code] of [[403,'LICENSE_REJECTED'],[409,'LICENSE_CONFLICT'],[422,'LICENSE_INVALID_REQUEST'],[404,'LICENSE_NETWORK'],[500,'LICENSE_NETWORK']])await assert.rejects(call('activate',new Response('',{status})),{code});
 for(const res of [valid('active',{tier:'unknown'}),valid('active',{product_id:'210372608'}),valid('activated'),valid('active',{check_again_after_seconds:0}),valid('active',{valid:false}),new Response('<html>Login</html>'),new Response('{}',{status:201})])await assert.rejects(call('validate',res),/LICENSE_RESPONSE_INVALID|LICENSE_NETWORK/);
});
test('Retry-After is honored and credentials are not forwarded across redirects',async()=>{
 await assert.rejects(call('activate',new Response('',{status:429,headers:{'Retry-After':'120'}})),e=>e.code==='LICENSE_THROTTLED'&&e.retryAfterMs===120000);
 let seen;await assert.rejects(licenseRequest('activate',p,key,device,async(url,opts)=>{seen=[url,opts];throw new Error('redirect blocked')}),{code:'LICENSE_NETWORK'});
 assert.equal(seen[0],'https://bambodia.com/api/v1/licenses/device/activate');assert.equal(seen[1].redirect,'error');assert.equal(seen[1].headers['X-Bambodia-Product'],p);assert.equal(seen[1].body,'{}');
});
