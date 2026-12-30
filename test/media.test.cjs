'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const L=require('../src/library.cjs'),C=require('../src/core.cjs');
test('folder scan finds nested permitted files, ignores symlinks and unrelated files',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'hgm-scan-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));await fs.mkdir(path.join(dir,'Drama'));await fs.writeFile(path.join(dir,'Drama','Series EP 02.mp4'),'x');await fs.writeFile(path.join(dir,'Drama','notes.txt'),'x');
 if(process.platform!=='win32')await fs.symlink(path.join(dir,'Drama'),path.join(dir,'link'));
 const files=await L.scanFolder(dir);assert.equal(files.length,1);assert.equal(files[0].collection,'Drama');assert.equal(files[0].episode,2);await assert.rejects(L.scanFolder(dir,{limit:1}),{code:'SCAN_LIMIT'});
});
test('ordered URL batch metadata and episode naming; reject invalid ranges',()=>{
 const rows=L.batchRows([{url:'https://example.com/a.mp4'},{url:'https://example.com/b.mp4'}],{collection:'Film',category:'Drama',episode:11},'episode');
 assert.deepEqual(rows.map(r=>[r.episode,r.filename]),[[11,'Film - 011'],[12,'Film - 012']]);assert.throws(()=>L.batchRows(rows,{episode:99999}),{code:'INVALID_SELECTION'});assert.throws(()=>L.metadata({episode:-1}),{code:'INVALID_SELECTION'});
});
test('FFmpeg detection and real MP4 conversion; source and previous outputs preserved',async t=>{
 const info=await L.detectFFmpeg();if(!info.available){if(process.env.REQUIRE_FFMPEG==='1')assert.fail('FFmpeg required');return t.skip('No FFmpeg')}
 assert.ok(info.version.startsWith('ffmpeg version'));assert.equal((await L.detectFFmpeg('honggua-not-an-executable')).available,false);
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'hgm-convert-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const file=path.join(dir,'source.mkv'),out=path.join(dir,'target.mp4');
 const r=spawnSync('ffmpeg',['-nostdin','-loglevel','error','-f','lavfi','-i','color=c=red:s=64x64:d=0.5','-c:v','libx264',file]);assert.equal(r.status,0,r.stderr?.toString());assert.ok(await C.transcodeMedia(file,out)>0);assert.equal(spawnSync('ffprobe',['-v','error',out]).status,0);await assert.rejects(C.transcodeMedia(file,out));assert.ok((await fs.stat(file)).size>0);
});
