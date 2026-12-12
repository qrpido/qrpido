import {createRequire} from 'node:module';
import {readFileSync,existsSync} from 'node:fs';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import test from 'node:test';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const base=process.env.PIRO_HY_REPO_PUBLIC || new URL('../../public/',import.meta.url).pathname;
const legacy=process.env.PIRO_HY_BASELINE_JS;
if(!legacy || !existsSync(legacy)) throw Error('PIRO_HY_BASELINE_JS debe señalar el Compositor legado exacto, no la copia parcheada');
test('HY02/HY03: ida y vuelta RGBA real por el Compositor',async()=>{
  const server=createServer((req,res)=>{
    const k=new URL(req.url,'http://127.0.0.1').pathname.slice(1);
    if(!k){res.setHeader('content-type','text/html');return res.end('<!doctype html><meta charset=utf-8><title>PIRO HY02/HY03</title>');}
    if(k==='core-db.js'){res.setHeader('content-type','text/javascript');return res.end('export default {}');}
    if(!/^piro-[a-zA-Z0-9-]+\.js$/.test(k))return res.writeHead(404).end();
    const f=k==='piro-legado.js'?legacy:base+'/'+k;
    if(!existsSync(f))return res.writeHead(404).end();
    res.setHeader('content-type','text/javascript');res.end(readFileSync(f));
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let b;
  try{
    b=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,
      args:['--no-sandbox','--disable-dev-shm-usage']});
    const p=await b.newPage(), errors=[], other=[];
    const origin='http://127.0.0.1:'+server.address().port;
    await p.route('**/*',r=>r.request().url().startsWith(origin+'/')||r.request().url().startsWith('data:')?r.continue():(other.push(r.request().url()),r.abort()));
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(origin+'/');
    const result=await p.evaluate(async()=>{
      const legacy=await import('/piro-legado.js'), C=await import('/piro-compositor.js');
      const H=await import('/piro-hibrido-registro-v1.js');
      const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
      const sprite=(w,h,f)=>{const n=cv(w,h),q=n.getContext('2d');f(q);return n.toDataURL('image/png')};
      const cuerpo=sprite(1000,1600,x=>{
        x.fillStyle='#00ff00'; x.fillRect(346,677,308,575);
        x.fillStyle='#0000ff'; x.fillRect(395,1252,87,279); x.fillRect(536,1252,87,279);
        x.fillStyle='#ff0000'; x.fillRect(287,843,100,76);
      });
      const cabeza=sprite(1000,1600,x=>{
        x.fillStyle='#ffffff'; x.fillRect(358,398,284,290);
        x.fillStyle='#000000'; x.fillRect(400,510,38,38);x.fillRect(538,510,38,38);
      });
      const boca=sprite(1000,1600,x=>{x.fillStyle='#ff0000';x.fillRect(467,592,66,55);});
      const bg=sprite(960,960,x=>{x.fillStyle='#303942';x.fillRect(0,0,960,960);x.fillStyle='#785810';x.fillRect(0,640,960,320);});
      const art=(col)=>sprite(1000,1600,x=>{
        x.fillStyle=col;x.beginPath();x.ellipse(506,903,201,298,.18,0,Math.PI*2);x.fill();
      });
      const esc={id:'estudio-hy-diagnostico',zonas:[{id:'z',z2_medio:{url:bg}}]};
      const per={id:'fixture_hy_rect',malla_deformable:false,piezas:{cuerpo_base:{url:cuerpo},cabeza_base:{url:cabeza},boca_aa:{url:boca}}};
      const perAlfa={...per,id:'fixture_hy_alfa',piezas:{...per.piezas,cuerpo_base:{url:art('rgba(130,181,213,0.7)')}}};
      const s={id:'hy-plano-aislado',actores:[{id:per.id,posicion:'centro',escala:1.02,modoManos:'sprites',vida_auto:false}],escenario:esc.id,zona:'z',
        duracion:2,cine_fx:false,sombra_piso:false,vida_auto:false,on2s:false};
      const cf={ancho:540,alto:960,biblioteca:{personajes:[per,perAlfa],escenarios:[esc]},episodio:{cine_fx:false,sombra_piso:false},
        hablanteActivoId:per.id,bocaHablante:'boca_aa',subtituloOverride:'',tiempoLocal:0.25};
      const fuenteSha256=await H.huellaHibridaPiro(new TextEncoder().encode(cuerpo+cabeza+boca+bg+perAlfa.piezas.cuerpo_base.url));
      async function r(mod,scene,more={},accion){
        const c=cv(540,960), x=c.getContext('2d');
        const out=await mod.componerEscenaPiro(x,{...cf,...more,escena:scene,
          ...(accion?{hyRegistroPiro:{fuenteSha256,...accion}}:{})});
        return {out,rgba:x.getImageData(0,0,540,960).data};
      }
      function diferencias(a,b){
        let pixeles=0,maxDelta=0,deltaTotal=0;
        for(let i=0;i<a.length;i+=4){let d=0;for(let k=0;k<4;k++)d=Math.max(d,Math.abs(a[i+k]-b[i+k]));if(d){pixeles++;maxDelta=Math.max(maxDelta,d);deltaTotal+=d;}}
        return {pixeles,maxDelta,deltaTotal};
      }
      const casos=[];
      let paquete,escena;
      for(const [k,scene,more,alfa] of [
        ['centro',s,{},false],
        ['zoom', {...s,camara:'zoom_actor'},{},false],
        ['zoom-desplazado-y-recorte', {...s,camara:'zoom_actor',actores:[{...s.actores[0],offsetX:228}]},{},false],
        ['pan-rotacion-espejo', {...s,camara:'tilt_dramatico',actores:[{...s.actores[0],angulo:'3_4_izq'}]},{},false],
        ['alfa-antialias', {...s,camara:'zoom_actor',actores:[{...s.actores[0],id:perAlfa.id}]},{hablanteActivoId:perAlfa.id},true]
      ]){
        const viejo=await r(legacy,scene,more), actual=await r(C,scene,more);
        const c=await r(C,scene,more,{accion:'capturar'});
        const dupe=await r(C,scene,more,{accion:'capturar'});
        paquete={manifest:JSON.parse(JSON.stringify(c.out.manifest)),
          png:new Blob([await c.out.png.arrayBuffer()],{type:'image/png'})};
        escena=scene;
        const re=await r(C,scene,more,{accion:'reinsertar',paquete});
        casos.push({k,alfa,
          sinOpcion:diferencias(actual.rgba,viejo.rgba),
          captura:diferencias(c.rgba,viejo.rgba),
          reinsertada:diferencias(re.rgba,viejo.rgba),
          pngRepetible:dupe.out.manifest.sha256===paquete.manifest.sha256,
          rect:paquete.manifest.rect,camara:paquete.manifest.camara,
          raiz:paquete.manifest.matrizRaiz,escena:paquete.manifest.matrizEscena,
          alcance:paquete.manifest.pasada,sha256:paquete.manifest.sha256,bytes:paquete.png.size});
      }
      const continuidad=[];
      for(const i of [3,4,5,6,7,8,9,10,11]){
        const scene={...s,camara:'zoom_in'}, more={tiempoLocal:i/24};
        const baseline=await r(legacy,scene,more);
        const frame=await r(C,scene,more,i>=4&&i<10?{accion:'capturar'}:null);
        const alt=i>=4&&i<10?await r(C,scene,more,{accion:'reinsertar',paquete:frame.out}):frame;
        continuidad.push({i,modo:i>=4&&i<10?'png':'rig',...diferencias(alt.rgba,baseline.rgba)});
      }
      async function rechaza(fn){try{await fn();return 'aceptado';}catch(e){return e.codigo||e.message;}}
      const rein={accion:'reinsertar',paquete};
      const err=[];
      err.push(await rechaza(()=>r(C,escena,{tiempoLocal:.28},rein)));
      err.push(await rechaza(()=>r(C,{...escena,camara:'der'},{},rein)));
      err.push(await rechaza(()=>r(C,escena,{hablanteActivoId:perAlfa.id},
        {...rein,paquete:{...paquete,manifest:{...paquete.manifest,sha256:'0'.repeat(64)}}})));
      err.push(await rechaza(()=>r(C,escena,{hablanteActivoId:perAlfa.id},
        {...rein,paquete:{...paquete,manifest:{...paquete.manifest,matrizRaiz:[1,0,0,1,0,0]}}})));
      err.push(await rechaza(()=>r(C,{...s,cine_fx:true},{episodio:{cine_fx:true}},{accion:'capturar'})));
      err.push(await rechaza(()=>r(C,{...s,actores:[...s.actores,...s.actores]},{},{accion:'capturar'})));
      err.push(await rechaza(()=>r(C,{...s,actores:[{...s.actores[0],remoto:true}]},{},{accion:'capturar'})));
      return {fuenteSha256,casos,continuidad,err};
    });
    assert.deepEqual(other,[]);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({chromium:b.version(),...result},null,2));
    assert(result.casos.every(x=>x.sinOpcion.pixeles===0&&x.captura.pixeles===0&&x.pngRepetible));
    assert(result.casos.every(x=>x.rect[2]<540&&x.rect[3]<960&&x.alcance==='actor_completo'));
    const exactos=result.casos.filter(x=>x.k==='zoom'||x.k==='zoom-desplazado-y-recorte');
    assert.equal(exactos.length,2);
    assert(exactos.every(x=>x.reinsertada.pixeles===0));
    const corte=exactos.find(x=>x.k.includes('recorte'));
    assert.equal(corte.rect[0]+corte.rect[2],540);
    assert.equal(corte.camara[0],1.18);
    const espejo=result.casos.find(x=>x.k==='pan-rotacion-espejo');
    assert(espejo.raiz[0]*espejo.raiz[3]-espejo.raiz[1]*espejo.raiz[2]<0);
    // Esto no es certificación de identidad universal. Conserva el residual visible en la evidencia.
    assert(result.casos.every(x=>x.reinsertada.maxDelta<=1));
    assert(result.continuidad.filter(x=>x.modo==='rig').every(x=>x.pixeles===0));
    assert(result.continuidad.filter(x=>x.modo==='png').every(x=>x.maxDelta<=1));
    assert.deepEqual(result.err,['hy_reinsercion_no_coincide','hy_reinsercion_no_coincide',
      'hy_huella_png_no_coincide','hy_huella_registro_no_coincide','hy_ruta_no_admitida','hy_ruta_no_admitida','hy_ruta_no_admitida']);
  } finally {await b?.close();server.close();}
});
