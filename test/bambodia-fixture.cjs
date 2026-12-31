'use strict';
// QA only. Intercepts the exact endpoint in the test process; never packaged.
function installBambodiaFixture(_electron, report=null){
 const original=global.fetch;global.__hgmFixture={mode:'ok',calls:[]};
 global.fetch=async(input,opts={})=>{
  const url=String(input),m=/^https:\/\/bambodia\.com\/api\/v1\/licenses\/device\/(activate|validate|deactivate)$/.exec(url);
  if(!m){if(url.startsWith('https://bambodia.com/'))throw new Error('Unexpected request to Bambodia in deterministic QA');return original(input,opts)}
  const h=new Headers(opts.headers),fixture=global.__hgmFixture;
  // Synthetic fixture key, never sent to Bambodia; validate the real request contract.
  if(opts.method!=='POST'||opts.redirect!=='error'||opts.body!=='{}'||h.get('X-Bambodia-Product')!=='210372609'||!/^Bearer BAM-A{48}$/.test(h.get('Authorization')||'')||!(/^[a-f0-9]{64}$/.test(h.get('X-Bambodia-Installation-Key')||'')))throw new Error('Unexpected license contract in QA');
  const action=m[1];fixture.calls.push({action,product:h.get('X-Bambodia-Product')});
  if(fixture.mode==='offline')throw new Error('Simulated offline');
  if(fixture.mode==='conflict')return new Response(JSON.stringify(report?.responses.conflict.body??{}),{status:report?.responses.conflict.status??409});
  if(fixture.mode==='rejected')return new Response(JSON.stringify(report?.responses.revoked.body??{}),{status:report?.responses.revoked.status??403});
  if(fixture.mode==='malformed')return new Response('{}',{status:200});
  if(report){const entry=report.responses[action];return new Response(JSON.stringify(entry.body),{status:entry.status,headers:{'Content-Type':'application/json'}})}
  const result=action==='deactivate'?{valid:true,status:'deactivated'}:{valid:true,status:action==='activate'?'activated':'active',product_id:210372609,tier:'regular',check_again_after_seconds:21600};
  return new Response(JSON.stringify(result),{status:200,headers:{'Content-Type':'application/json'}});
 };
}
module.exports={installBambodiaFixture};
