import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
function listar(dir){
  return readdirSync(resolve(root,dir),{withFileTypes:true}).flatMap(e=>{
    const p=dir+'/'+e.name;
    if(e.isSymbolicLink())throw Error(p);
    return e.isDirectory()?listar(p):[p];
  });
}
const files=['public/pyrorig.html',...listar('public/pyrorig'),...listar('scripts/pyrorig')].sort();
const lote={};
for(const p of files){
  if(!/^(public\/pyrorig\.html|(?:public|scripts)\/pyrorig\/(?:[a-z]+\/)*[a-z0-9-]+\.(css|mjs|js|json|svg|md))$/.test(p))throw Error(p);
  const bytes=readFileSync(resolve(root,p));
  lote[p]={base64:bytes.toString('base64'),sha256:sha(bytes)};
}
const bytes=Buffer.from(JSON.stringify(lote));
writeFileSync(process.argv[2]||'PYRORIG-L06.json',bytes,{flag:'wx'});
console.log(files.length,sha(bytes));
