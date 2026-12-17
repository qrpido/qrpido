import {crearCuerpo,distancia,comprobarCuerpo} from '../factory/cuerpo.mjs';
import {gestos,mano} from '../factory/gestos.mjs';
import {acoplar} from '../render/gestos.mjs';
import {prepararMarcha} from '../render/marcha.mjs';
import {dibujarCuerpo} from '../render/cuerpo.mjs';
export function probarGestos(ok){
  const v={k:'perfil',w:200,h:220,puntos:[{k:'pelvis',x:100,y:90}]};
  for(const l of ['Del','Tras'])for(const [k,y] of Object.entries({cadera:90,rodilla:145,tobillo:190,hombro:45,codo:70,muneca:97}))
    v.puntos.push({k:k+l,x:l==='Del'?105:95,y});
  for(const accion of ['quieto','caminar','correr'])for(const direccion of [1,-1]){
    let error=0;
    for(const g of Object.keys(gestos)){
      const r={...crearCuerpo(),accion,direccion,gestos:{Del:g,Tras:g}};
      const m=prepararMarcha(v,r);
      for(let i=0;i<96;i++){
        const {q,dx}=m.evaluar(i/24);
        if(accion==='quieto')error=Math.max(error,Math.abs(dx),Math.abs(q.pelvis.y-90));
        for(const l of ['Del','Tras']){
          const a=q['hombro'+l],b=q['codo'+l],c=q['muneca'+l];
          error=Math.max(error,Math.abs(distancia(a,b)-25),Math.abs(distancia(b,c)-27));
          if(g==='indice'&&(c.x-a.x)*direccion<50)error=1;
        }
      }
    }
    ok(error<1e-7);
  }
  const r=v.cuerpo={...crearCuerpo(),gestos:{Del:'agarre',Tras:'saludo'}};
  const h=r.capas.manoDel={pieza:'a'.repeat(64),s:2,giro:0};
  const o=r.capas.objetoDel={pieza:'b'.repeat(64),s:1,giro:0,x:.75,y:.5,encima:false};
  const fotos=new Map([h,o].map(c=>[c.pieza,{img:{naturalWidth:20,naturalHeight:20},piv:{x:5,y:10}}]));
  const grupo=()=>acoplar(r,'Del',fotos,{x:1,y:2},Math.PI/2);
  ok(mano(r,'Tras')==='saludoTras'&&grupo()[1].f===fotos.get(h.pieza));
  ok(Math.abs(grupo()[0].x-1)<1e-8&&grupo()[0].y===22);
  o.encima=true;
  ok(grupo()[1].f===fotos.get(o.pieza));
  const dibujadas=[];
  const ctx={canvas:{width:720,height:540},save(){},restore(){},rotate(){},translate(){},scale(){},clearRect(){},fillRect(){},drawImage(img){dibujadas.push(img)}};
  dibujarCuerpo(ctx,v,r,prepararMarcha(v,r),0,fotos,false);
  ok(dibujadas.length===2&&dibujadas[1]===fotos.get(o.pieza).img);
  r.gestos.Del='indice';ok(grupo().length===1);
  const acepta=()=>{try{comprobarCuerpo(v);return true}catch{return false}};
  ok(acepta());o.x=2;ok(!acepta());o.x=.5;
  r.gestos.Del='extra';ok(!acepta());
  r.gestos.Del='agarre';delete r.capas.manoDel;ok(!acepta());
}
