const fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const assert=require('node:assert/strict'), {chromium}=require('playwright');
const root=path.resolve(__dirname,'../../public');
const core=`export default {
 SecurityService:{observarEstadoSesion(fn){queueMicrotask(()=>fn({uid:'qa-aislado'}));}},
 PirobonianosService:{
  async obtenerProyectoEDT(id){const x=JSON.parse(localStorage.getItem('pirolab-caso')||'{}');return x.remoto||{success:true,origen:'nube',data:null};},
  async obtenerCacheLocalEDT(){return null;},
  async cargarEpisodioEDT(){return {success:true,origen:'vacio',data:{id:'ep003',escenas:[]}};},
  async guardarProyectoEDT(id,value){const x=JSON.parse(localStorage.getItem('pirolab-caso')||'{}');x.escrituras=(x.escrituras||0)+1;x.remoto={success:true,origen:'nube',data:{...value,id,_doc_rev:10}};localStorage.setItem('pirolab-caso',JSON.stringify(x));return x.remoto;}
 }};`;
const buzon=`export const listarBandejaPorRevisar=async()=>({total:0});
export const asegurarEscleroticasPorRevisar=async()=>{};export const leerBorradorCalibracion=async()=>null;
export const normalizarSlugBuzon=x=>String(x||'').toLowerCase();export const claveCompactaBuzon=normalizarSlugBuzon;`;
const srv=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1').pathname;
 if(u==='/core-db.js'||u==='/piro-drive-sync.js')return res.writeHead(200,{'content-type':'text/javascript'}).end(u==='/core-db.js'?core:buzon);
 if(!/^\/piro-[a-z0-9.-]+\.(html|js)$/.test(u))return res.writeHead(404).end();
 const f=path.join(root,u.slice(1));if(!fs.existsSync(f))return res.writeHead(404).end();
 res.writeHead(200,{'content-type':u.endsWith('.html')?'text/html':'text/javascript'}).end(fs.readFileSync(f));
});
const bibli=(guiones,_doc_rev=5)=>({id:'bib_piroqa',meta_proyecto:{id:'piroqa'},personajes:[],escenarios:[],guiones,_doc_rev});
const nube=data=>({success:true,origen:'nube',data});
(async()=>{
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));let br;
 try{
  br=await chromium.launch({executablePath:process.env.PIRO_CHROMIUM||undefined,args:['--no-sandbox']});
  const url='http://127.0.0.1:'+srv.address().port;
  async function caso(remoto,{provision=false,ep='',texto}={}){
   const c=await br.newContext({viewport:{width:390,height:844}}),p=await c.newPage(),errors=[],outside=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
   await p.addInitScript(x=>{if(!localStorage.getItem('pirolab-caso'))localStorage.setItem('pirolab-caso',JSON.stringify({remoto:x.remoto}));
    localStorage.setItem('piro_proyecto_activo_v1',JSON.stringify({id:'piroqa',nombre:'Estudio QA nuevo',docBibId:'bib_piroqa',...(x.provision?{provision_piro_v1:'bib_piroqa'}:{})}));},{remoto,provision});
   await p.goto(url+'/piro-editor.html'+ep);
   await p.locator('#badge-sync-ed').getByText(texto,{exact:true}).waitFor({timeout:8000});
   return {c,p,errors,outside};
  }
  let q=await caso(nube(bibli([{id:'ep003',titulo:'Otro episodio',escenas:[]}])),{ep:'?proyecto=piroqa&ep=ep016',texto:'Episodio no encontrado'});
  assert.equal(await q.p.getByRole('button',{name:'Crear primer episodio'}).count(),0);
  await q.p.evaluate(()=>window.crearEpisodioRapido());
  assert.equal(await q.p.evaluate(()=>JSON.parse(localStorage.getItem('pirolab-caso')).escrituras||0),0);
  assert.deepEqual(q.errors,[]);await q.c.close();
  q=await caso(nube(null),{texto:'Proyecto no encontrado'});
  assert.equal(await q.p.locator('#nuevo-episodio-apertura-ed').isVisible(),false);
  assert.deepEqual(q.errors,[]);await q.c.close();
  q=await caso(nube(null),{provision:true,texto:'Proyecto nuevo'});
  await q.p.getByRole('button',{name:'Crear primer episodio'}).click();
  await q.p.locator('#badge-sync-ed').getByText('Nube OK',{exact:true}).waitFor();
  assert.equal(await q.p.evaluate(()=>JSON.parse(localStorage.getItem('pirolab-caso')).escrituras),1);
  await q.p.reload();await q.p.getByText('ep001 · Episodio 001',{exact:true}).first().waitFor();
  assert.equal(await q.p.evaluate(()=>JSON.parse(localStorage.getItem('pirolab-caso')).escrituras),1);
  assert.deepEqual(q.errors,[]);assert.deepEqual(q.outside,[]);await q.c.close();
  q=await caso(nube(bibli([])),{texto:'Sin episodios'});
  await q.p.evaluate(()=>{const x=JSON.parse(localStorage.getItem('pirolab-caso'));x.remoto.data._doc_rev=9;localStorage.setItem('pirolab-caso',JSON.stringify(x));});
  await q.p.getByRole('button',{name:'Crear primer episodio'}).click();
  await q.p.locator('#badge-sync-ed').getByText('Cambios sin guardar',{exact:true}).waitFor();
  assert.equal(await q.p.evaluate(()=>JSON.parse(localStorage.getItem('pirolab-caso')).escrituras||0),0);
  assert.deepEqual(q.errors,[]);await q.c.close();
  q=await caso(nube(bibli([{id:'ep003',titulo:'Sharded',_ep_sharded:true,_ep_clips_count:1,escenas:[]}])),{ep:'?proyecto=piroqa&ep=ep003',texto:'No se pudo cargar el episodio'});
  assert.equal(await q.p.locator('#pane-timeline').evaluate(el=>el.inert),true);
  assert.deepEqual(q.errors,[]);await q.c.close();
  console.log('PIRO-15 Chromium 390px: 5/5 (ruta exacta, no existe, creación+recarga, conflicto, shard incompleto); nube simulada.');
 }finally{await br?.close();srv.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
