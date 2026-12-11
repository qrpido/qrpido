import {construirTicketChinchetaV1Piro,validarTicketChinchetaV1Piro} from './piro-edt-bridge-v1.js';

export const categorias=Object.freeze(['pieza_png','pivote_rig','mano_3x2','boca_3_4','cadera_v12','suelo_v16','encuadre_escenario','pose_timeline']);
const local=new Set(categorias.slice(-2));
export const huella=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
export function rectContenido(rect,w,h){
  if(![rect.left,rect.top,rect.width,rect.height,w,h].every(Number.isFinite)||Math.min(rect.width,rect.height,w,h)<=0)throw Error('lienzo_no_medido');
  const k=Math.min(rect.width/w,rect.height/h);
  return {x:rect.left+(rect.width-w*k)/2,y:rect.top+(rect.height-h*k)/2,k};
}
export function inversa(m,x,y){
  const {a,b,c,d,e,f}=m??{}, det=a*d-b*c;
  if(![a,b,c,d,e,f,x,y].every(Number.isFinite)||!Number.isFinite(det)||det===0)throw Error('transformacion_no_verificable');
  return {x:(d*(x-e)-c*(y-f))/det,y:(a*(y-f)-b*(x-e))/det};
}
export function mapearToque({rect,w,h,m,x,y}){
  const r=rectContenido(rect,w,h), sx=(x-r.x)/r.k,sy=(y-r.y)/r.k;
  if(![sx,sy].every(Number.isFinite)||sx<0||sy<0||sx>w||sy>h)throw Error('fuera_del_lienzo');
  const p=inversa(m,sx,sy);
  if(p.x<0||p.y<0||p.x>1000||p.y>1600)throw Error('fuera_del_rig');
  return {...p,sx,sy};
}
const copiaM=m=>Object.fromEntries(['a','b','c','d','e','f'].map(k=>[k,m[k]]));
// Solo observa el contexto privado del buffer. Sin parches globales ni motor alternativo.
export function observarActor(ctx,urls){
  const trazos=[];let nivel=0, actor=-1, detectado=false, matriz=null;
  const t=new Proxy(ctx,{get(o,k){
    const fn=Reflect.get(o,k,o);
    if(typeof fn!=='function')return fn;
    return (...v)=>{
      if(k==='save'){
        if(actor===nivel&&!matriz)matriz=copiaM(o.getTransform());
        nivel++;
      }
      if(k==='restore'){
        if(actor===nivel&&!matriz)matriz=copiaM(o.getTransform());
        if(actor===nivel)actor=-1;
        nivel--;
      }
      const ret=fn.apply(o,v);
      if(k==='translate'&&v[0]===-500&&v[1]===-800&&!detectado){actor=nivel;detectado=true;}
      if(k==='drawImage'&&actor!==-1&&nivel>=actor){
        if(actor===nivel&&!matriz)matriz=copiaM(o.getTransform());
        const slot=urls.get(v[0]?.src);
        if(slot&&trazos.length<4096)trazos.push({slot,img:v[0],rect:v.slice(1),m:copiaM(o.getTransform())});
      }
      return ret;
    };
  },set(o,k,v){return Reflect.set(o,k,v,o);}});
  return {ctx:t,resultado:()=>({matriz,trazos})};
}
export function detectarCategoria(slot,origen,m={}){
  if(!slot)return origen==='timeline_fotograma'?'pose_timeline':'encuadre_escenario';
  if(/^mano_/.test(slot)&&m.manos_3x2_activo)return 'mano_3x2';
  if(/^boca_/.test(slot)&&m.boca_34_activo)return 'boca_3_4';
  if(/^pelvis_/.test(slot)&&m.cadera_v12_activo)return 'cadera_v12';
  if(/^(pierna_|pie_|zapato_)/.test(slot)&&m.suelo_v16_activo)return 'suelo_v16';
  return 'pieza_png';
}
export function detectarPieza(trazos,x,y,leerAlfa){
  for(let i=trazos.length-1;i>=0;i--){
    const {slot,img,rect,m}=trazos[i];let p;
    try{p=inversa(m,x,y);}catch{continue;}
    const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
    const [sx,sy,sw,sh,dx,dy,dw,dh]=rect.length===8?rect:rect.length===4?[0,0,iw,ih,...rect]:[0,0,iw,ih,...rect,iw,ih];
    if(!(dw>0&&dh>0&&sw>0&&sh>0)||p.x<dx||p.x>=dx+dw||p.y<dy||p.y>=dy+dh)continue;
    if(leerAlfa(img,sx+(p.x-dx)*sw/dw,sy+(p.y-dy)*sh/dh)>8)return slot;
  }
  return null;
}
export function ticketPiro({id,fecha,origen,contexto,punto,radio,categoria,slot,sha,nota,motores,recorte}){
  const objetivo={categoria,slot_pieza:local.has(categoria)?categoria:slot,sha256_actual:local.has(categoria)?null:sha,
    coordenada_1000x1600:{x:punto.x,y:punto.y},radio_zona_px:radio};
  const evidencia={nota_usuario:nota.trim(),estado_motores:motores,
    ...(recorte?{recorte_ref_idb:'piro-idb://chinchetas/'+id+'.png',recorte_sha256:recorte}:{} )};
  const p=construirTicketChinchetaV1Piro({ticket_id:id,creado_en:fecha,origen,contexto,objetivo,evidencia});
  if(!validarTicketChinchetaV1Piro(p).ok)throw Error('ticket_invalido');
  return p;
}
export async function recortarReferencia(frame,punto,radio){
  const doc=frame.canvas.ownerDocument,m=frame.matriz;
  // Muestrea el frame visible, con su transformación real, en un cuadrado de rig.
  const c=doc.createElement('canvas');c.width=c.height=Math.ceil(2*radio);
  const g=c.getContext('2d'), inv=new DOMMatrix([m.a,m.b,m.c,m.d,m.e,m.f]).inverse();
  g.setTransform(inv.a,inv.b,inv.c,inv.d,inv.e-punto.x+radio,inv.f-punto.y+radio);
  g.drawImage(frame.canvas,0,0);
  const png=await new Promise(r=>c.toBlob(r,'image/png'));
  if(!png)throw Error('recorte_no_disponible');
  return {png,sha:await huella(await png.arrayBuffer())};
}

const DB='GeokatuPiroUniversosDB', U='universos_v1', S='chinchetas_v1';
export function crearAlmacenChinchetas(idb=globalThis.indexedDB){
  const listo=new Promise((res,rej)=>{
    const r=idb.open(DB,2);
    r.onupgradeneeded=()=>{
      const db=r.result;
      if(!db.objectStoreNames.contains(U))db.createObjectStore(U,{keyPath:'universo_id'});
      if(!db.objectStoreNames.contains(S))db.createObjectStore(S);
    };
    r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('Cierra otras pestañas de PIRO para actualizar el almacenamiento.'));
    r.onsuccess=()=>{r.result.close();res();};
  });
  const io=async(mode,fn)=>{
    await listo;
    return new Promise((res,rej)=>{
      const r=idb.open(DB);
      r.onerror=()=>rej(r.error);
      r.onsuccess=()=>{
        const db=r.result;db.onversionchange=()=>db.close();
        let t, q;
        try{t=db.transaction(S,mode);q=fn(t.objectStore(S));}
        catch(e){db.close();rej(e);return;}
        t.oncomplete=()=>{db.close();res(q.result);};
        t.onabort=()=>{db.close();rej(q?.error??t.error??Error('almacen_chincheta_abortado'));};
      };
    });
  };
  return {listo, idbUniversos:{open:(name,_version)=>idb.open(name)},
    cargar:key=>io('readonly',s=>s.get(key)), mutar:(key,fn,ultimoUniverso)=>io('readwrite',s=>{
      const q=s.get(key), out={result:undefined};
      q.onsuccess=()=>{try{out.result=fn(q.result);s.put(out.result,key);if(ultimoUniverso)s.put(ultimoUniverso,'ultimo-universo');}catch(e){out.error=e;s.transaction.abort();}};
      return out;
    })};
}

export function montarChincheta(doc,api){
  const e=id=>doc.getElementById(id);
  const b=e('modo-chincheta'), panel=e('panel-chincheta'), radio=e('radio-chincheta'), canvas=e('lienzo');
  const categoria=e('categoria-chincheta'), slot=e('slot-chincheta'), nota=e('nota-chincheta'), estado=e('estado-chincheta');
  const botonEnviar=e('enviar-chincheta'), botonExportar=e('exportar-chincheta');
  let modo=false, actual=null, ocupado=false, origen='personaje_vivo';
  const campoProyecto=e('proyecto-chincheta'), aviso=e('aviso-chincheta');
  let avisoTimer=0, lecturaSha=0;
  function avisar(t){
    aviso.textContent=t;aviso.hidden=false;
    clearTimeout(avisoTimer);avisoTimer=setTimeout(()=>{aviso.hidden=true;},4500);
  }
  async function mostrarSha(){
    const intento=++lecturaSha,a=actual, salida=e('sha-chincheta');
    if(!a)return;
    if(local.has(categoria.value)){salida.textContent='Sin PNG asociado';return;}
    salida.textContent='Verificando SHA-256 de la pieza…';
    try{
      const sha=await api.huellaPieza(a.f,slot.value);
      if(actual===a&&lecturaSha===intento)salida.textContent='SHA-256: '+sha;
    }catch(err){if(actual===a&&lecturaSha===intento)salida.textContent=err.message;}
  }
  function reset(){
    clearTimeout(avisoTimer);aviso.hidden=true;lecturaSha++;
    modo=false;actual=null;b.setAttribute('aria-pressed','false');e('superficie-piro').classList.remove('chincheta-activa');
    e('marca-chincheta').setAttribute('hidden','');panel.hidden=true;
  }
  function pintar(){
    if(!actual)return;
    const {punto,f}=actual,r=rectContenido(canvas.getBoundingClientRect(),canvas.width,canvas.height), s=e('superficie-piro').getBoundingClientRect(), mark=e('marca-chincheta');
    const m=f.matriz,d=Number(radio.value)*2*r.k;
    mark.removeAttribute('hidden');
    mark.style.left=(r.x-s.left+punto.sx*r.k)+'px';mark.style.top=(r.y-s.top+punto.sy*r.k)+'px';
    mark.style.width=d*Math.hypot(m.a,m.c)+'px';mark.style.height=d*Math.hypot(m.b,m.d)+'px';
    mark.querySelector('ellipse').style.transform='matrix('+[m.a/Math.hypot(m.a,m.c),m.b/Math.hypot(m.b,m.d),m.c/Math.hypot(m.a,m.c),m.d/Math.hypot(m.b,m.d),0,0]+')';
    slot.disabled=local.has(categoria.value)||!f.slots.length;
    e('valor-radio-chincheta').value=radio.value+' px';
    botonEnviar.disabled=ocupado||actual.enviada||!api.conectado();
    botonExportar.disabled=ocupado;
  }
  b.onclick=()=>{
    if(modo){reset();return;}
    modo=true;b.setAttribute('aria-pressed','true');e('superficie-piro').classList.add('chincheta-activa');
    avisar('Toca el personaje en el lienzo.');
  };
  canvas.addEventListener('click',marcar);
  function marcar(ev){
    if(!modo||ocupado)return;
    try{
      const f=api.fotograma();
      if(!f)throw Error('No hay un fotograma calibrado para esta selección.');
      campoProyecto.value=api.proyecto()??'';campoProyecto.readOnly=!!api.proyecto();
      if(origen==='timeline_fotograma'&&f.rig)throw Error('Cierra Ver rig para marcar el fotograma de la línea de tiempo.');
      const punto=mapearToque({rect:canvas.getBoundingClientRect(),w:canvas.width,h:canvas.height,m:f.matriz,x:ev.clientX,y:ev.clientY});
      api.congelar(f);
      const cap=doc.createElement('canvas');cap.width=canvas.width;cap.height=canvas.height;
      cap.getContext('2d').drawImage(canvas,0,0);f.canvas=cap;
      const muestra=doc.createElement('canvas');muestra.width=muestra.height=1;
      const g=muestra.getContext('2d',{willReadFrequently:true});
      const tocado=detectarPieza(f.trazos,punto.sx,punto.sy,(img,x,y)=>{
        g.clearRect(0,0,1,1);g.drawImage(img,Math.floor(x),Math.floor(y),1,1,0,0,1,1);return g.getImageData(0,0,1,1).data[3];
      });
      const ctx={proyecto_id:api.proyecto(),universo_id:f.s.universo,personaje_id:f.s.personaje,
        escenario_id:f.s.escenario,toma_id:f.s.toma,tiempo_ms:origen==='personaje_vivo'?0:Math.round(f.s.tiempo_ms),fps:f.fps,vista:f.vista};
      actual={f,punto,contexto:ctx,origen,id:'pin-'+crypto.randomUUID(),fecha:new Date().toISOString()};
      slot.replaceChildren(...f.slots.map(x=>new Option(x,x)));if(tocado)slot.value=tocado;
      categoria.value=detectarCategoria(tocado,origen,f.motores);
      e('contexto-chincheta').textContent=[origen,ctx.proyecto_id??'Proyecto por indicar',ctx.universo_id,ctx.personaje_id,ctx.escenario_id,ctx.toma_id,
        'Cuadro visible '+Math.round(f.s.tiempo_ms)+' ms · '+ctx.fps+' fps',ctx.vista].join(' · ');
      e('motores-chincheta').textContent=Object.entries(f.motores).map(([k,v])=>k.replace('_activo','').replaceAll('_',' ')+' '+(v?'activo':'inactivo')).join(' · ');
      nota.value='';estado.textContent='';radio.value='40';panel.hidden=false;aviso.hidden=true;pintar();void mostrarSha();
      panel.scrollTop=0;
    }catch(err){avisar(({fuera_del_lienzo:'El toque cayó fuera del cuadro visible.',fuera_del_rig:'El toque cayó fuera del área 1000 × 1600.'})[err.message]||err.message);}
  }
  async function entregar(enviar){
    if(!actual||ocupado)return;
    ocupado=true;pintar();
    const a=actual, id=api.proyecto()??campoProyecto.value.trim(), c=categoria.value, s=slot.value, n=nota.value, r=Number(radio.value), capturar=e('recorte-chincheta').checked;
    try{
      if(!/^[a-zA-Z0-9_.-]{1,120}$/.test(id))throw Error('Escribe el ID del proyecto en EDT.');
      if(!api.vigente(a.f,id))throw Error('Cambió el fotograma o el proyecto. Marca de nuevo.');
      // Validar la nota antes de calcular o persistir evidencia.
      const sha=local.has(c)?null:await api.huellaPieza(a.f,s);
      const entrada={...a,contexto:{...a.contexto,proyecto_id:id},radio:r,categoria:c,slot:s,sha,nota:n,motores:a.f.motores};
      ticketPiro(entrada);
      const recorte=capturar?await recortarReferencia(a.f,a.punto,r):null;
      const p=ticketPiro({...entrada,recorte:recorte?.sha});
      if(!api.vigente(a.f,id)||actual!==a)throw Error('Cambió el fotograma o el proyecto. Marca de nuevo.');
      await api.guardar(p,recorte?.png,a.f);
      if(!api.vigente(a.f,id)||actual!==a)throw Error('El ticket se guardó localmente, pero cambió la selección.');
      if(enviar&&!api.enviar(p))throw Error('No hay un puente EDT autorizado. El ticket quedó guardado.');
      if(enviar)a.enviada=true;
      if(!enviar){
        const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)+'\n'],{type:'application/json'}));
        const a=doc.createElement('a');a.href=url;a.download=p.ticket_id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
      }
      estado.textContent=enviar?'Enviado a EDT.':'JSON EDT/1 exportado.';
    }catch(err){estado.textContent=err.message==='evidencia'?'La nota debe tener 3 a 400 caracteres y no incluir contraseñas ni tokens.':err.message;}
    finally{ocupado=false;pintar();}
  }
  e('cancelar-chincheta').onclick=reset;botonEnviar.onclick=()=>void entregar(true);botonExportar.onclick=()=>void entregar(false);
  categoria.onchange=()=>{pintar();void mostrarSha();};slot.onchange=()=>void mostrarSha();radio.oninput=pintar;
  const ro=new ResizeObserver(pintar);ro.observe(canvas);
  return {configurar(h,o){origen=o;if((!h||actual&&actual.origen!==o)&&modo)reset();b.parentElement.hidden=!h;},desmontar(){ro.disconnect();canvas.removeEventListener('click',marcar);reset();}};
}
