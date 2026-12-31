'use strict';
// Credential-free connectivity check. Does not create orders, licenses or activations.
const {productId}=require('../src/commercial-config.json');
const base='https://bambodia.com';
(async()=>{
 let recognized=true;
 for(const {label,path,method} of [
  {label:'Hosted checkout (anonymous GET; no purchase)',path:'/account/orders/new/'+productId,method:'GET'},
  {label:'Device validation (no credentials; must reject)',path:'/api/v1/licenses/device/validate',method:'POST'}
 ]){
  try{
   const response=await fetch(base+path,{method,redirect:'manual',headers:{Accept:method==='POST'?'application/json':'text/html',...(method==='POST'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:'{}'}:{}),signal:AbortSignal.timeout(15000)});
   const type=(response.headers.get('content-type')||'').split(';')[0];
   let loginRedirect=false;try{const url=new URL(response.headers.get('location')||'',base);loginRedirect=[301,302,303,307,308].includes(response.status)&&url.origin===base&&url.pathname==='/login'}catch{}
   const expected=method==='GET'?(loginRedirect||response.status===401):(response.status===403&&type==='application/json');
   recognized&&=expected;
   console.log(label+': HTTP '+response.status+' '+type+(loginRedirect?' (Bambodia login redirect)':'')+'; '+(expected?'expected pre-auth response':'not verified'));
   await response.body?.cancel();
  }catch{recognized=false;console.log(label+': connectivity not verified (network or timeout)')}
 }
 if(!recognized){console.warn('Live route probe inconclusive; secure buyer sign-in and sandbox verification required.');process.exitCode=1}
 else console.log('PASS: credential-free route responses; DOES NOT verify purchase or paid activation.');
})().catch(()=>{process.exitCode=1});
