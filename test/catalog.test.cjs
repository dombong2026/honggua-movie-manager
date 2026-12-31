'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events'),{Readable}=require('node:stream');
const {Catalog,normalize,publicUrl,requestBytes,catalogList,identity,TTL}=require('../src/catalog.cjs');
const dict=require('../src/catalog-i18n.js');
const SOURCE='https://catalog.example.org/catalog.json',URL='https://media.example.org/generated-test.mp4',NOW=Date.parse('2026-12-31T12:00:00Z');
const title=(id,date,rank,kind='drama')=>({id,title:{en:'Test '+id,km:'រឿងសាកល្បង '+id},kind,releaseDate:date,rank,genre:{en:'Drama',km:'រឿងភាគ'},episodes:[{number:2,title:{en:'Second',km:'ទីពីរ'},downloadAllowed:false,downloadUrl:URL},{number:1,title:{en:'First',km:'ទីមួយ'},downloadAllowed:true,downloadUrl:URL,quality:'1080p'}]});
const fixture=()=>({version:1,provider:'Synthetic QA catalog',titles:[title('latest','2026-12-31',2),title('older','2026-12-01',1),title('no-rank','2026-12-27',null,'movie')]});
const fake=(value)=>async()=>({bytes:Buffer.from(JSON.stringify(value)),type:'application/json'});
test('provider catalog requires bilingual metadata, IDs, release dates, unique episodes, explicit permission and public direct video links',()=>{
 const d=normalize(fixture());assert.equal(d.titles[0].episodes[0].number,1);assert.equal(d.titles[0].episodes[1].url,null);
 for(const edit of [x=>delete x.titles[0].title.km,x=>x.titles[0].releaseDate='2026-02-31',x=>x.titles[0].episodes.push(x.titles[0].episodes[0]),x=>x.titles.push(x.titles[0]),x=>x.titles[0].id='bad:1',x=>x.titles[0].episodes[1].downloadUrl='https://media.example.org/index.m3u8',x=>{x.titles[0].episodes[1].downloadAllowed=true;delete x.titles[0].episodes[1].downloadUrl}]){
  const x=fixture();edit(x);assert.throws(()=>normalize(x));
 }
 for(const url of ['http://example.org/catalog.json','https://user:pass@example.org/catalog.json','https://127.0.0.1/test','https://example.org:444/test','https://host.local/test','https://example.org/feed?key=secret','file:///tmp/a.json','https://example.org/#fragment'])assert.throws(()=>publicUrl(url,{feed:true}));
 assert.equal(publicUrl(SOURCE,{feed:true}),SOURCE);
});
test('discovery search, Khmer, genre and type filters, ranking, exact date windows and pagination',()=>{
 const d=normalize(fixture());
 assert.deepEqual(catalogList(d,SOURCE,{mode:'ranking'},[],[],NOW).items.map(t=>t.id),['older','latest']);
 assert.deepEqual(catalogList(d,SOURCE,{mode:'new',days:7},[],[],NOW).items.map(t=>t.id),['latest','no-rank']);
 assert.equal(catalogList(d,SOURCE,{mode:'new',days:30},[],[],NOW).total,2);
 assert.equal(catalogList(d,SOURCE,{mode:'new',days:90},[],[],NOW).total,3);
 assert.equal(catalogList(d,SOURCE,{query:'រឿងសាកល្បង no-rank',kind:'movie',genre:'Drama'}).total,1);
 const many=normalize({version:1,provider:'QA',titles:Array.from({length:25},(_,i)=>title('id'+i,'2026-12-01',i+1))});
 assert.equal(catalogList(many,SOURCE,{}).items.length,24);assert.equal(catalogList(many,SOURCE,{page:2}).items.length,1);
});
test('empty configuration and failed/stale provider are honest states; automatic refresh, cache, and duplicate-safe downloads',async()=>{
 let source='',now=NOW,calls=0,bad=false;const c=new Catalog({getSource:()=>source,now:()=>now,fetchBytes:async()=>{calls++;if(bad)throw Error('outage');return fake(fixture())()}});
 await c.refresh();assert.equal(calls,0);assert.equal(c.list({},[],[]).configured,false);
 source=SOURCE;await c.refresh();assert.equal(calls,1);assert.equal(c.list({},[],[]).total,3);
 await c.refresh();assert.equal(calls,1);
 const detail=c.detail('latest',[],[]);assert.equal(detail.episodes[0].downloadable,true);assert.equal(Object.hasOwn(detail.episodes[0],'url'),false);
 const rows=c.rows('latest',[1],[],[],'km');assert.equal(rows[0].episode,1);assert.equal(rows[0].url,URL);assert.match(rows[0].title,/រឿងសាកល្បង/);
 assert.throws(()=>c.rows('latest',[2],[],[],'en'),/CATALOG_NOT_ALLOWED/);
 assert.throws(()=>c.rows('latest',[1,1],[],[],'en'),/CATALOG_INVALID/);
 const media=[{catalogKey:identity(source,'latest'),episode:1,available:true}];
 assert.equal(c.detail('latest',media,[]).episodes[0].status,'downloaded');
 assert.throws(()=>c.rows('latest',[1],media,[],'en'),/CATALOG_ALREADY_ADDED/);
 assert.throws(()=>c.rows('latest',[1],[],[{catalogKey:identity(source,'latest'),episode:1,status:'paused'}],'en'),/CATALOG_ALREADY_ADDED/);
 now+=TTL;assert.throws(()=>c.rows('latest',[1],[],[],'en'),/CATALOG_NETWORK/);bad=true;await c.refresh();assert.equal(c.status().error,'CATALOG_NETWORK');assert.equal(c.list({},[],[]).total,3);
 bad=false;await c.refresh();assert.equal(c.status().error,'');source='';await c.refresh();assert.equal(c.list({},[],[]).total,0);
});
test('bounded TLS transport rejects redirects, forged types, oversized and truncated responses',async()=>{
 const mock=(status,headers,body)=> (_url,opts,cb)=>{assert.equal(typeof opts.lookup,'function');assert.equal(opts.autoSelectFamily,false);const req=new EventEmitter();queueMicrotask(()=>{const r=Readable.from([Buffer.from(body)]);r.statusCode=status;r.headers=headers;cb(r)});return req};
 const base={max:50,types:['application/json']};
 const good=await requestBytes(SOURCE,{...base,request:mock(200,{'content-type':'application/json','content-length':2},'{}')});assert.equal(good.bytes.toString(),'{}');
 for(const args of [[302,{'content-type':'application/json'},'{}'],[200,{'content-type':'text/html'},'{}'],[200,{'content-type':'application/json','content-length':60},'{}'],[200,{'content-type':'application/json','content-length':3},'{}'],[200,{'content-type':'application/json'},'x'.repeat(51)]])await assert.rejects(requestBytes(SOURCE,{...base,request:mock(...args)}));
});
test('catalog text labels are complete in English and Khmer',()=>{
 for(const key of Object.keys(dict.en).filter(k=>k.startsWith('catalog')||k.startsWith('CATALOG_')||['browse','ranking','newReleases','browseDesc','rankingDesc','newReleasesDesc'].includes(k))){assert.ok(dict.en[key]);assert.ok(/[\u1780-\u17ff]/.test(dict.km[key]),key)}
});
