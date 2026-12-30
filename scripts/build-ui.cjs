'use strict';
const esbuild=require('esbuild'),fs=require('node:fs'),path=require('node:path');
const dir=path.resolve('dist-react');fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
esbuild.buildSync({entryPoints:['src/main.jsx'],bundle:true,minify:true,platform:'browser',format:'iife',outfile:'dist-react/app.js',loader:{'.png':'file','.ttf':'file'},assetNames:'assets/[name]-[hash]',define:{'process.env.NODE_ENV':'"production"'},legalComments:'eof'});
fs.copyFileSync('src/index.html',path.join(dir,'index.html'));
