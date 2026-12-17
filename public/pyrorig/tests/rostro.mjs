import {situar,destino,revisarCara,nuevaCara,solapa} from '../factory/rostro.mjs';
import {secuencia,componer} from '../render/rostro.mjs';
import {enlazar,nuevo} from '../factory/personajes.mjs';
import {obra} from '../core/obras.mjs';
import {empaquetar,importar} from '../storage/copias.mjs';

export async function probarCara(ok){
  const igual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const base={sha:'a'.repeat(64),w:1000,h:1600};
  const v={pieza:base.sha,w:base.w,h:base.h,k:'frente',puntos:[{k:'mandibula_bisagra',x:548,y:558}]};
  const r=v.rostro=nuevaCara(),fotos=new Map([[base.sha,base]]);
  const parte=(n,h)=>({sha:n.toString(16).repeat(64),w:87,h,rig:{pivote:{x:43,y:2},fuente:'f'.repeat(64)}});
  const llaves=['mbp','ee','fv','oh','aa','oo'];
  for(const [i,h] of [30,36,42,50,60,84].entries()){
    const p=parte(i+1,h),k='boca_'+llaves[i];fotos.set(p.sha,p);situar(v,r,k,p);
    ok(igual(destino(r,k,p),{x:505,y:556,w:87,h}));
  }
  const falla=fn=>{try{fn();return false}catch{return true}};
  ok(falla(()=>revisarCara(v,r,true,fotos)));
  r.zonas.trufa_fija={x:500,y:500,w:100,h:56};
  r.zonas.mandibula_mascara={x:490,y:555,w:120,h:86};
  ok(falla(()=>revisarCara(v,r,true,fotos)));
  r.zonas.mandibula_mascara.y=556;
  ok(!solapa(r.zonas.trufa_fija,r.zonas.mandibula_mascara));
  const ojos=parte(7,30);fotos.set(ojos.sha,ojos);situar(v,r,'ojos_abiertos',ojos);
  const anulada=structuredClone(r);anulada.capas.ojos_abiertos.sello.sha256='b'.repeat(64);
  ok(falla(()=>revisarCara(v,anulada,true,fotos)));
  const seq=secuencia('Mamá, chico',r.capas);
  ok(seq.pasos[0]==='boca_mbp'&&seq.faltan.includes('boca_sh'));
  const calls=[],ctx={save(){},restore(){},beginPath(){},rect(){},clip(x){calls.push(x)},drawImage(im){calls.push(im)}};
  const imagenes=new Map([...fotos].map(([id,p])=>[id,{img:id,p}]));
  componer(ctx,v,r,imagenes,'boca_aa','ojos_abiertos',true);
  ok(calls.filter(x=>x==='evenodd').length===2&&calls.filter(x=>x===parte(5,60).sha).length===1);
  const o=obra('Piloto');o.elenco=[{...nuevo(),nombre:'Iria',boca:'hocico',vistas:[v]}];
  const copia=await importar(await empaquetar(o));enlazar(copia.elenco,[...fotos.values()]);
  ok(igual(copia.elenco[0].vistas[0].rostro,r));
  ok(falla(()=>enlazar(copia.elenco,[base])));
}
