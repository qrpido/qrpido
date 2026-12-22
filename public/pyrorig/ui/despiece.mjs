import {recortarSegmento} from '../factory/despiece.mjs';
export function abrirDespiece(host,referencia,img,hueso,guardar){
  const dlg=document.createElement('dialog');dlg.className='despiece51';host.append(dlg);
  const el=(t,txt='')=>{const n=document.createElement(t);n.textContent=txt;dlg.append(n);return n};
  const btn=(txt,fn)=>{const b=el('button',txt);b.type='button';b.onclick=fn;return b};
  el('h2','Separar · '+hueso.id.replaceAll('_',' '));
  const ayuda=el('p','Marca el contorno con toques. Incluye suficiente solape para la articulación.');
  const cv=el('canvas'),w=img.naturalWidth,h=img.naturalHeight,sc=Math.min(1,700/w,850/h);
  cv.width=Math.max(1,Math.round(w*sc));cv.height=Math.max(1,Math.round(h*sc));
  const ctx=cv.getContext('2d'),pts=[];
  let edit=-1,modo='contorno',busy=false,piv={x:Math.min(w-1,Math.round(hueso.x*w)),y:Math.min(h-1,Math.round(hueso.y*h))};
  let zoom=1,ox=0,oy=0,ultimo=null;
  const lupa=btn('Zoom 2×',()=>{
    const p=ultimo||piv;zoom=zoom===1?2:1;
    ox=Math.max(0,Math.min(w-w/zoom,p.x-w/(2*zoom)));
    oy=Math.max(0,Math.min(h-h/zoom,p.y-h/(2*zoom)));
    lupa.textContent=zoom===2?'Vista completa':'Zoom 2×';pintar();
  });
  function pintar(){
    ctx.setTransform(cv.width/w*zoom,0,0,cv.height/h*zoom,0,0);ctx.translate(-ox,-oy);
    ctx.clearRect(0,0,w,h);ctx.drawImage(img,0,0);
    ctx.lineWidth=2/sc;ctx.strokeStyle='#6bddff';ctx.fillStyle='#46aaff33';ctx.beginPath();
    pts.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](p.x,p.y));if(pts.length>=3){ctx.closePath();ctx.fill()}ctx.stroke();
    ctx.fillStyle='#73cfff';for(const p of pts){ctx.beginPath();ctx.arc(p.x,p.y,4/sc,0,Math.PI*2);ctx.fill()}
    ctx.strokeStyle='#ffb05d';ctx.beginPath();ctx.moveTo(piv.x-10/sc,piv.y);ctx.lineTo(piv.x+10/sc,piv.y);ctx.moveTo(piv.x,piv.y-10/sc);ctx.lineTo(piv.x,piv.y+10/sc);ctx.stroke();
  }
  const punto=e=>{const r=cv.getBoundingClientRect();return {x:Math.max(0,Math.min(w-1,Math.round(ox+(e.clientX-r.left)/r.width*w/zoom))),y:Math.max(0,Math.min(h-1,Math.round(oy+(e.clientY-r.top)/r.height*h/zoom)))}};
  cv.onpointerdown=e=>{
    if(busy||edit>=0)return;
    e.preventDefault();const p=punto(e);
    if(modo==='pivote'){piv=p;edit=100}
    else{
      const r=cv.getBoundingClientRect();let distancia=20;
      pts.forEach((q,i)=>{
        const d=zoom*Math.hypot((q.x-p.x)*r.width/w,(q.y-p.y)*r.height/h);
        if(d<=distancia){distancia=d;edit=i}
      });
      if(edit<0){if(pts.length>=100)return;edit=pts.length;pts.push(p)}
    }
    ultimo=edit===100?piv:pts[edit];cv.setPointerCapture(e.pointerId);pintar();
  };
  cv.onpointermove=e=>{if(edit<0||!cv.hasPointerCapture(e.pointerId))return;const p=punto(e);if(edit===100)piv=p;else pts[edit]=p;ultimo=p;pintar()};
  cv.onpointerup=cv.onpointercancel=cv.onlostpointercapture=()=>{edit=-1};
  const cont=btn('Contorno',()=>{modo='contorno';cont.setAttribute('aria-pressed','true');pb.setAttribute('aria-pressed','false');ayuda.textContent='Toca para añadir un punto o arrástralo para ajustar.'});
  const pb=btn('Pivote',()=>{modo='pivote';cont.setAttribute('aria-pressed','false');pb.setAttribute('aria-pressed','true');ayuda.textContent='Toca la bisagra de la pieza.'});cont.setAttribute('aria-pressed','true');pb.setAttribute('aria-pressed','false');
  btn('Quitar punto',()=>{pts.pop();pintar()});btn('Reiniciar',()=>{pts.length=0;ultimo=null;zoom=1;ox=oy=0;lupa.textContent="Zoom 2×";pintar()});
  const estado=el('output');
  btn('Cancelar',()=>dlg.close());
  const guardarBtn=btn('Recortar y montar',async()=>{
    if(busy)return;busy=true;dlg.querySelectorAll('button').forEach(x=>x.disabled=true);
    try{const pieza=await recortarSegmento(img,referencia,pts,piv,hueso.id);await guardar(pieza,piv);dlg.close()}
    catch(e){estado.textContent=e.message}
    finally{busy=false;dlg.querySelectorAll('button').forEach(x=>x.disabled=false)}
  });guardarBtn.className='primary';
  dlg.oncancel=e=>{if(busy)e.preventDefault()};dlg.onclose=()=>{cv.width=cv.height=1;dlg.remove()};
  dlg.showModal();pintar();
}
