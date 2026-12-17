import {registrar,encuadre,pintarRegistro} from '../factory/registro.mjs';

export function probarRegistro(ok){
  const fuente={w:1000,h:1600,sha:'a'.repeat(64)};
  const crear=h=>({w:87,h,rig:{fuente:fuente.sha,corte:{x:505,y:556,w:87,h},pivote:{x:43,y:2}}});
  for(const h of [30,36,42,50,60,84]){
    const pieza=crear(h),c=registrar(pieza,fuente),dibujos=[];
    const ctx={canvas:{width:400,height:640},clearRect(){},save(){},restore(){},translate(){},scale(){},
      drawImage(...args){dibujos.push(args)},strokeRect(){},beginPath(){},arc(){},moveTo(){},lineTo(){},stroke(){}};
    pintarRegistro(ctx,fuente,pieza,c,encuadre(fuente,c,false),'mezcla');
    const d=dibujos[1];
    ok(dibujos.length===2&&d.length===3&&d[0]===pieza&&d[1]===505&&d[2]===556&&c.w===87&&c.h===h&&c.pivote.x===548&&c.pivote.y===558);
  }
  for(const alterar of [p=>p.rig.fuente='x',p=>p.rig.corte.x=930,p=>p.rig.pivote.y=30]){
    const p=crear(30);alterar(p);
    let error=false;
    try{registrar(p,fuente)}catch{error=true}
    ok(error);
  }
  const v=encuadre(fuente,{x:980,y:0,w:20,h:40},true);
  ok(v.x+v.w===1000&&v.y===0&&v.h>=40);
}
