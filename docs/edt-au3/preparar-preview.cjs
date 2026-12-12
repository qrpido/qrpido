'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),c=require('node:crypto');
const sha=s=>c.createHash('sha256').update(s).digest('hex');
const root=process.cwd(), dst=p.join(root,'docs/edt-ui-02/public/edt-studio/au3'), base=p.join(root,'docs/edt-au3');
const manifestBytes=fs.readFileSync(p.join(base,'hosting-manifest.json'));
a.equal(sha(manifestBytes),'ba28aecad492ea17d094938e8b952ac51259651d0ba47740cf2f21ae4f8bfabd');
const m=JSON.parse(manifestBytes);
const v='/edt/v-c757262197ab3f35/';
const before=fs.readFileSync(p.join(base,'edt-candidato.html'));
a.equal(sha(before),m.assets['/edt.html']);
let html=before.toString('utf8');
const csp=html.match(/(<meta http-equiv="Content-Security-Policy" content=")[^"]+(">)/g);
a.equal(csp?.length,1);
html=html.replace(csp[0],'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; img-src \'self\'; font-src \'self\'; connect-src \'none\'; form-action \'none\'; base-uri \'none\'; object-src \'none\'">').replaceAll(v,'./').replace('src="./inicio.mjs"','src="./preview-visual.mjs"');
a(!html.includes('inicio.mjs')&&!html.includes('/edt-api'));
for(const f of ['index.html','preview-visual.mjs','estudio.mjs','entrada.css','edt-UI02.css','marca-geokatu.svg','inter-400-latino.woff','inter-700-latino.woff']) {
 fs.mkdirSync(dst,{recursive:true});
 if(f==='index.html')fs.writeFileSync(p.join(dst,f),html);
 else if(f==='preview-visual.mjs')fs.copyFileSync(p.join(base,f),p.join(dst,f));
 else{
  const src=fs.readFileSync(p.join(root,'public',v,f));a.equal(sha(src),m.assets[v+f],f);fs.writeFileSync(p.join(dst,f),src);
 }
}
a.equal(fs.readdirSync(dst).length,8);
