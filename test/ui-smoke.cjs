'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});let errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{
   let s={language:'en',theme:'dark',directory:'C:\\Media',concurrency:3,productId:'',version:'0.0.1',license:{status:'unverified'},media:[],jobs:[]};
   let events=[];let make=()=>structuredClone(s);window.hongguaTestEvents=events;
   window.honggua={state:async()=>make(),onState:()=>()=>{},settings:async p=>{Object.assign(s,p);return make()},directory:async()=>make(),
    importMedia:async()=>{s.media=[{id:'a',title:'Episode 01',bytes:1024,available:true,owned:false,stream:'honggua-media://local/a',seconds:0},{id:'b',title:'Episode 02',bytes:2048,available:true,owned:true,stream:'honggua-media://local/b',seconds:0}];return make()},
    queue:async(rows,authorized)=>{events.push(['queue',rows,authorized]);s.jobs=[{id:'q',title:'Episode 03',status:'queued',bytes:0,total:0}];return make()},job:async(id,action)=>{s.jobs[0].status=action==='pause'?'paused':'queued';return make()},allJobs:async()=>make(),merge:async(ids,mode)=>{events.push(['merge',ids,mode]);return make()},media:async(id,action)=>{if(action==='remove')s.media=s.media.filter(m=>m.id!==id);return make()},marketplace:async action=>{events.push(['market',action]);return true},license:async(action)=>{s.license={status:'activated'};return make()},progress:async()=>true};
  });
  await page.goto(pathToFileURL(path.resolve('src/index.html')).href);await page.getByRole('heading',{name:'Library',exact:true}).waitFor();
  await page.getByRole('button',{name:'Import local files'}).click();await page.getByText('Episode 01',{exact:true}).waitFor();
  await page.locator('#search').fill('02');assert.equal(await page.locator('.media-card').count(),1);await page.locator('#search').fill('');
  await page.locator('[data-select="a"]').check();await page.locator('[data-select="b"]').check();await page.locator('#mergeMode').selectOption('convert');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Merge selected'}).click();await page.waitForFunction(()=>window.hongguaTestEvents.some(e=>e[0]==='merge'));
  assert.deepEqual(await page.evaluate(()=>window.hongguaTestEvents.find(e=>e[0]==='merge')),['merge',['a','b'],'convert']);
  await page.locator('#sidebar [data-action="nav:add"]').click();await page.locator('#urls').fill('https://example.org/ep03.mp4');await page.locator('#authorized').check();await page.getByRole('button',{name:'Add to queue'}).click();await page.getByRole('heading',{name:'Downloads',exact:true}).waitFor();await page.getByRole('button',{name:'Pause',exact:true}).click();await page.getByText('Paused',{exact:true}).waitFor();
  await page.locator('#sidebar [data-action="nav:settings"]').click();await page.locator('#lang').selectOption('km');await page.locator('#theme').selectOption('light');await page.locator('#concurrency').selectOption('5');await page.locator('[data-action="saveSettings"]').click();await page.waitForFunction(()=>document.documentElement.lang==='km');assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  await page.locator('#sidebar [data-action="nav:market"]').click();await page.locator('#product').fill('123456789');await page.locator('[data-action="saveProduct"]').click();await page.waitForFunction(()=>document.querySelector('#product').value==='123456789');await page.locator('[data-action="market-shop"]').click();await page.waitForFunction(()=>window.hongguaTestEvents.some(e=>e[0]==='market'));
  await page.locator('#sidebar [data-action="nav:about"]').click();await page.getByText('Ton Samith',{exact:true}).waitFor();
  for(const width of [1280,900,760,390]){await page.setViewportSize({width,height:800});for(const p of ['library','add','queue','player','market','settings','about']){await page.locator('#sidebar [data-action="nav:'+p+'"]').click();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow: '+p+' '+width)}}
  assert.deepEqual(errors,[]);console.log('PASS: bilingual navigation, search, selection order, merge, queue, settings, marketplace, 4 viewport widths; no renderer exceptions');
  if(process.env.HONGGUA_SCREENSHOT){await page.setViewportSize({width:1280,height:800});await page.locator('#sidebar [data-action="nav:library"]').click();await page.screenshot({path:process.env.HONGGUA_SCREENSHOT});}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
