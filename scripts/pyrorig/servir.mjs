import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const root=new URL('../../public/',import.meta.url);
const mime={html:'text/html',css:'text/css',mjs:'text/javascript',js:'text/javascript',json:'application/json',svg:'image/svg+xml'};
createServer(async(req,res)=>{
  const path=req.url.split('?')[0].slice(1)||'pyrorig.html';
  if(!/^(?:pyrorig\.html|pyrorig\/(?:[a-z]+\/)?[a-z0-9-]+\.(?:css|mjs|js|json|svg))$/.test(path))return res.writeHead(404).end();
  try{
    const data=await readFile(new URL(path,root));
    res.writeHead(200,{'Content-Type':mime[path.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-store'}).end(data);
  }catch{res.writeHead(404).end()}
}).listen(8765,'127.0.0.1',()=>console.log('http://127.0.0.1:8765/pyrorig.html · Ctrl+C para cerrar'));
