import {
  ARQUETIPOS_PIRO, CAPAS_ESCENARIO_PIRO, construirUniversoV1Piro, validarUniversoV1Piro,
  generarPlanMontajeUniversoEdtPiro, generarPaqueteManualPromptsUniversoPiro
} from './piro-universo-v1.js';
import { adaptarTableroLegacySoloLecturaPiro } from './piro-edt-bridge-v1.js';

const DB = 'GeokatuPiroUniversosDB', U = 'universos_v1';
const ETAPAS = ['Identidad', 'Escenarios', 'Personajes', 'Manifiesto'];
const TIPOS = ['Bípedo estándar', 'Alto estilizado', 'Robusto compacto', 'Juvenil ágil'];
const COPIA = v => structuredClone(v);
const EDT = './edt.html';
const json = x => JSON.stringify(x, null, 2) + '\n';

// El espacio de nombres con ':' no puede colisionar con un id EDT/1 válido.
const despachoId = u => ':edt1:' + u.universo_id + ':' + u.sha256_canonico;
const entrada = ({ protocol, tipo, sha256_canonico, ...u }) => COPIA(u);
const fecha = () => new Date().toISOString();
const slug = key => key + '-' + crypto.randomUUID().slice(0, 18);
const esc = () => ({ escenario_id:slug('esc'), nombre:'', contexto_narrativo:'', iluminacion:'',
  capas_requeridas:['fondo'], estado_montaje:'pendiente', fondo_sha256:null });
const per = () => ({ personaje_id:slug('per'), nombre:'', rol_narrativo:'', contexto_personalidad:'',
  proporcion_arquetipo:ARQUETIPOS_PIRO[0], vestuario_clave:'', estado_montaje:'pendiente' });
export const nuevoUniverso = () => ({
  universo_id:slug('universo'), nombre:'', creado_en:fecha(),
  estetica_global:{ estilo_visual:'', iluminacion_base:'', paleta_hex:['#080A0F','#FF6B00','#F1F5F9'],
    formato_salida:{relacion:'9:16',fps:24} },
  ruta_generacion_arte:{modo:'manual_json_prompts'},
  escenarios:Array.from({length:5},esc), personajes:Array.from({length:3},per)
});

export function abrirUniversosLocales(idb) {
  if (!idb?.open) throw Error('El navegador no ofrece almacenamiento local.');
  const operar = (mode, fn) => new Promise((resolve,reject) => {
    let cerrado = false;
    const req = idb.open(DB,3);
    req.onblocked = () => { cerrado=true; reject(Error('Cierra las otras pestañas de PIRO y vuelve a intentar.')); };
    req.onerror = () => reject(req.error);
    req.onupgradeneeded = () => {
      if(cerrado){req.transaction.abort();return;}
      const db=req.result;
      if(!db.objectStoreNames.contains(U))db.createObjectStore(U,{keyPath:'universo_id'});
      for (const store of ['chinchetas_v1','timelines_v1']) {
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
      }
    };
    req.onsuccess = () => {
      const db=req.result;
      if(cerrado){db.close();return;}
      db.onversionchange = () => db.close();
      let value, failure;
      let tx;
      try { tx=db.transaction(U,mode); }
      catch(e) {db.close();reject(e);return;}
      tx.oncomplete = () => {db.close();resolve(value);};
      tx.onabort = () => {db.close();reject(failure ?? tx.error ?? Error('La operación local no se guardó.'));};
      const fail = e => {failure=e;tx.abort();};
      try { fn(tx.objectStore(U),x=>{value=x;},fail); } catch(e) { fail(e); }
    };
  });
  return Object.freeze({
    leer: id => operar('readonly',(s,ok)=>{const r=s.get(id);r.onsuccess=()=>ok(r.result??null);}),
    listar: () => operar('readonly',(s,ok)=>{
      const r=s.openCursor(), lista=[];
      r.onsuccess=()=>{
        const c=r.result;
        if(!c){ok(lista);return;}
        if(c.value?.tipo==='piro_universo_v1')lista.push(c.value);
        c.continue();
      };
    }),
    guardar: (u,base,vigente=()=>true) => operar('readwrite',(s,ok,fail)=>{
      const r=s.get(u.universo_id);
      r.onsuccess=()=>{
        if(!vigente()){fail(Error('La sesión de PIRO ya no está activa.'));return;}
        const previa=r.result?.sha256_canonico??null;
        if(previa===u.sha256_canonico){ok(r.result);return;}
        if(previa!==base){fail(Error('El universo cambió en otra pestaña. Vuelve a abrirlo antes de guardar.'));return;}
        const w=s.put(u);w.onsuccess=()=>ok(u);
      };
    }),
    encolar: (u,plan,vigente=()=>true) => operar('readwrite',(s,ok,fail)=>{
      const r=s.get(u.universo_id), key=despachoId(u);
      r.onsuccess=()=>{
        if(!vigente()||r.result?.sha256_canonico!==u.sha256_canonico){fail(Error('Guarda la versión actual antes de encolar.'));return;}
        const q=s.get(key);
        q.onsuccess=()=>{
          if(!vigente()){fail(Error('La sesión de PIRO ya no está activa.'));return;}
          if(q.result){
            if(q.result.tipo!=='piro_cola_edt1_v1'||q.result.origen!==u.universo_id||
              q.result.sha256_canonico!==u.sha256_canonico||json(q.result.plan)!==json(plan)){
              fail(Error('La copia local de la cola no coincide con el plan verificado.'));return;
            }
            ok(q.result);return;
          }
          const trabajo={universo_id:key,tipo:'piro_cola_edt1_v1',estado:'pendiente_de_importacion',
            origen:u.universo_id,sha256_canonico:u.sha256_canonico,creado_en:fecha(),plan:COPIA(plan)};
          const w=s.add(trabajo);w.onsuccess=()=>ok(trabajo);
        };
      };
    })
  });
}

export async function prepararKitEdt(u) {
  const completo=await generarPlanMontajeUniversoEdtPiro(u);
  const tickets=completo.tickets.filter(x=>x.id.startsWith('esc.')||x.id.startsWith('kit.'));
  const vista=adaptarTableroLegacySoloLecturaPiro({id:u.universo_id,tickets:tickets.map(t=>({
    id:t.id,titulo:t.title,mision:t.mission,completado:false
  }))});
  if(vista.total!==u.escenarios.length+u.personajes.length||vista.tickets.some(t=>!t.ticket_id)){
    throw Error('No se pudo verificar la cola del Kit Jugable 3/4.');
  }
  return {plan:{protocol:'EDT/1',type:'plan',name:u.nombre+' · Kit 3/4',
    goal:'Montar el Kit Jugable 3/4 del universo '+u.universo_id+' (SHA-256 '+u.sha256_canonico+').',tickets},total:vista.total};
}

const css = `
#piro-universo-nativo[hidden]{display:none}
#piro-universo-nativo{min-width:0;flex-flow:column nowrap;align-items:stretch;color:var(--text);border-color:var(--border-hi)}
#piro-universo-nativo .pu-nativo-cabeza,.pu-nativo-fila{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;min-width:0}
#piro-universo-nativo h2,.pu-nativo h2,.pu-nativo h3,.pu-nativo p{margin:0}
#piro-universo-nativo h2{font-size:16px}
#piro-universo-nativo p,.pu-nativo p,#piro-universo-nativo small{font-size:13px;color:var(--muted);margin:3px 0}
#piro-universo-nativo .pu-nativo-ico{display:flex;gap:9px;align-items:center;color:var(--naranja)}
#piro-universo-nativo ul{margin:0;padding:0;display:grid;gap:5px;list-style:none}
#piro-universo-nativo li{display:flex;gap:8px;justify-content:space-between;align-items:center;overflow-wrap:anywhere}
.pu-nativo-btn{min-height:44px;min-width:0;max-width:100%;padding:8px 12px;border:1px solid var(--border-hi);border-radius:10px;background:var(--panel);color:var(--text);font:700 13px system-ui;cursor:pointer;white-space:normal;overflow-wrap:anywhere}
.pu-nativo-btn[aria-pressed=true]{border-color:var(--naranja);color:var(--miel)}
.pu-nativo-btn:disabled,.pu-nativo button:disabled{opacity:.54;cursor:default}
.pu-nativo button:focus-visible,#piro-universo-nativo button:focus-visible,.pu-nativo a:focus-visible{outline:2px solid var(--miel);outline-offset:2px}
.pu-nativo{color-scheme:dark;position:fixed;inset:auto;left:50%;top:var(--pu-top,0px);transform:translateX(-50%);width:min(100%,680px);height:var(--pu-height,100dvh);max-height:none;max-width:none;margin:0;border:1px solid var(--border-hi);padding:0;color:var(--text);background:var(--bg);overflow:hidden}
.pu-nativo[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto auto}
.pu-nativo::backdrop{background:color-mix(in srgb,var(--bg) 85%,transparent)}
.pu-nativo header,.pu-nativo footer{background:var(--panel);padding:10px 14px;border-bottom:1px solid var(--border)}
.pu-nativo h2{font-size:clamp(15px,4vw,21px);overflow-wrap:anywhere}
.pu-nativo h3{font-size:16px;margin-bottom:5px}
.pu-nativo ol{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:0;list-style:none;margin:8px 0 0;color:var(--muted);font-size:clamp(10px,3vw,12px)}
.pu-nativo ol li{border-radius:8px;border:1px solid var(--border);padding:5px 1px;text-align:center;white-space:nowrap}
.pu-nativo ol [aria-current=step]{border-color:var(--naranja);color:var(--miel);font-weight:800}
.pu-nativo-panel{min-height:0;overflow:auto;overscroll-behavior:contain;padding:14px;scroll-padding:14px;min-width:0}
.pu-nativo label{display:block;margin:6px 0 2px;font-size:13px;font-weight:700}
.pu-nativo .bunker-input{color:var(--text);margin:3px 0 4px;min-height:44px;font-size:16px;max-width:100%}
.pu-nativo textarea{min-height:62px;resize:vertical}
.pu-nativo fieldset{min-width:0;border:1px solid var(--border);border-radius:13px;margin:9px 0;padding:8px 10px;background:var(--panel)}
.pu-nativo legend{padding:0 5px;font-weight:800;color:var(--miel)}
.pu-nativo .pu-nativo-opciones{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.pu-nativo .pu-nativo-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,112px),1fr));gap:6px}
.pu-nativo .pu-nativo-sha{display:block;padding:10px;margin:8px 0;overflow-wrap:anywhere;background:var(--panel);border:1px solid var(--border);border-radius:10px;font:12px/1.5 ui-monospace,monospace}
.pu-nativo .pu-nativo-nota{margin:0;padding:4px 14px;color:var(--miel);font-size:12px;max-height:3.25em;overflow:auto}
.pu-nativo .pu-nativo-nota:empty{display:none}
.pu-nativo footer{border-top:1px solid var(--border);border-bottom:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;padding-bottom:max(9px,env(safe-area-inset-bottom))}
.pu-nativo footer button{margin:0;min-height:44px;overflow-wrap:anywhere}
.pu-nativo a.pu-nativo-btn{display:inline-flex;align-items:center;text-decoration:none}
@media(max-height:345px){.pu-nativo header,.pu-nativo footer{padding-top:4px;padding-bottom:4px}.pu-nativo ol{margin-top:3px}.pu-nativo-panel{padding-top:6px}}
`;

const MENSAJES = {
  cabecera:'Escribe un nombre de universo de 2 a 80 caracteres.',
  estetica:'Define el estilo, la iluminación y los tres colores en formato #RRGGBB.',
  escenarios:'Completa al menos cinco escenarios con nombre, descripción (mín. 10 caracteres) e iluminación.',
  personajes:'Completa al menos tres personajes con nombre, rol, personalidad y vestuario.',
  sha256_canonico:'La huella de este universo no corresponde a los datos guardados.'
};
const MENSAJE = e => MENSAJES[e?.message] || e?.message || 'No se pudo completar la acción.';
function problemaPaso(b,i){
  if(i===0){
    if(b.nombre.trim().length<2)throw Error('cabecera');
    const e=b.estetica_global;
    if(!e.estilo_visual.trim()||!e.iluminacion_base.trim()||!e.paleta_hex.every(c=>/^#[\da-f]{6}$/i.test(c)))throw Error('estetica');
  }
  if(i===1&&b.escenarios.some(s=>s.nombre.trim().length<2||s.contexto_narrativo.trim().length<10||!s.iluminacion.trim()))throw Error('escenarios');
  if(i===2&&b.personajes.some(p=>p.nombre.trim().length<2||p.rol_narrativo.trim().length<3||
    p.contexto_personalidad.trim().length<10||p.vestuario_clave.trim().length<5))throw Error('personajes');
}

export function montarUniversoNativo(raiz) {
  const d=raiz.ownerDocument,w=d.defaultView;
  const shell=raiz.closest('#piro-shell'),resumen=raiz.closest('#vista-resumen');
  const gate=d.getElementById('bunker-auth-gate');
  if(!shell||!resumen||!gate)return;
  let store, borrador, confirmado, base, paso=0, dialog, activo=false, ocupado=false, serie=0, mostrarError;
  const autorizado=()=>shell.classList.contains('listo')&&gate.style.display==='none';
  const vigente=()=>autorizado()&&resumen.classList.contains('activa');
  const el=(tag,cl,txt)=>{const n=d.createElement(tag);if(cl)n.className=cl;if(txt!==undefined)n.textContent=txt;return n;};
  const boton=(txt,fn,cl='pu-nativo-btn')=>{const b=el('button',cl,txt);b.type='button';b.addEventListener('click',fn);return b;};
  function icono(){
    const n=d.createElementNS('http://www.w3.org/2000/svg','svg');
    n.setAttribute('viewBox','0 0 24 24');n.setAttribute('class','svg-ico');n.setAttribute('aria-hidden','true');
    const p=d.createElementNS(n.namespaceURI,'path');
    p.setAttribute('d','M12 2v4m0 12v4M2 12h4m12 0h4M8 8l8 8m0-8-8 8');n.append(p);return n;
  }
  const estilo=el('style',null,css);raiz.append(estilo);
  const encabezado=el('div','pu-nativo-cabeza'), h=el('div');
  const marca=el('div','pu-nativo-ico');marca.append(icono(),el('h2',null,'Crea tu Universo'));
  h.append(marca,el('p',null,'Define cinco escenarios y tres personajes. Guarda el universo en este dispositivo.'));
  const lista=el('ul'), estado=el('small',null,'Aún no hay universos guardados.');
  estado.setAttribute('role','status');
  encabezado.append(h,boton('Crear universo',()=>abrir(nuevoUniverso()),'btn-bunker-submit'));
  raiz.append(encabezado,estado,lista);
  const db=()=>store??=abrirUniversosLocales(w.indexedDB);
  async function refrescar(){
    const gen=++serie;
    if(!vigente())return;
    try{
      const vv=await db().listar();
      const xs=(await Promise.all(vv.map(async u=>(await validarUniversoV1Piro(u)).ok?u:null))).filter(Boolean);
      if(gen!==serie||!vigente())return;
      xs.sort((a,b)=>b.creado_en.localeCompare(a.creado_en));
      estado.textContent=xs.length?xs.length+' universo(s) en este dispositivo':'Aún no hay universos guardados.';
      lista.replaceChildren(...xs.map(u=>{
        const li=el('li');
        li.append(el('span',null,u.nombre),boton('Abrir',async()=>{
          if(!vigente())return;
          try {
            const actual=await db().leer(u.universo_id);
            if(vigente()&&(await validarUniversoV1Piro(actual)).ok)abrir(entrada(actual),actual);
          }catch(e){if(vigente())estado.textContent=MENSAJE(e);}
        }));return li;
      }));
    }catch(e){if(vigente())estado.textContent=MENSAJE(e);}
  }
  function abrir(b,u=null){
    if(!vigente()||dialog?.open)return;
    borrador=b;confirmado=u;base=u?.sha256_canonico??null;paso=u?3:0;
    dialog=el('dialog','pu-nativo');dialog.setAttribute('aria-labelledby','pu-nativo-title');
    dialog.addEventListener('cancel',e=>{if(ocupado)e.preventDefault();});
    const abierta=dialog;
    dialog.addEventListener('close',()=>{
      abierta.remove();if(dialog!==abierta)return;dialog=null;borrador=null;confirmado=null;base=null;mostrarError=null;ocupado=false;
    },{once:true});
    raiz.append(dialog);render();dialog.showModal();tamano();
  }
  function tamano(){
    if(!dialog?.open)return;
    const v=w.visualViewport;
    dialog.style.setProperty('--pu-top',Math.max(0,v?.offsetTop||0)+'px');
    dialog.style.setProperty('--pu-height',Math.floor(v?.height||w.innerHeight)+'px');
  }
  w.visualViewport?.addEventListener('resize',tamano);
  w.visualViewport?.addEventListener('scroll',tamano);
  w.addEventListener('resize',tamano);
  const obs=new w.MutationObserver(()=>{
    if(!vigente()){
      if(dialog?.open)dialog.close();
      activo=false;++serie;
      if(!autorizado()){raiz.hidden=true;lista.replaceChildren();estado.textContent='';store=null;}
    }else if(!activo){raiz.hidden=false;activo=true;void refrescar();}
  });
  obs.observe(shell,{attributes:true,attributeFilter:['class']});
  obs.observe(resumen,{attributes:true,attributeFilter:['class']});
  obs.observe(gate,{attributes:true,attributeFilter:['style']});
  if(vigente()){raiz.hidden=false;activo=true;void refrescar();}
  function campo(label,obj,k,max,area=false){
    const l=el('label',null,label),i=el(area?'textarea':'input','bunker-input');
    i.maxLength=max;i.value=obj[k]??'';i.autocomplete='off';
    i.addEventListener('input',()=>{obj[k]=i.value;confirmado=null;if(mostrarError)mostrarError.textContent='';});
    l.append(i);return l;
  }
  function opciones(t,valor,items,cambio){
    const g=el('div','pu-nativo-opciones');g.setAttribute('role','group');g.setAttribute('aria-label',t);
    for(const [key,txt] of items){
      const b=boton(txt,()=>{cambio(key);confirmado=null;[...g.children].forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
      b.setAttribute('aria-pressed',String(key===valor));g.append(b);
    }
    return g;
  }
  function detalleEsc(s,i){
    const f=el('fieldset');
    f.append(el('legend',null,'Escenario '+(i+1)),campo('Nombre del escenario',s,'nombre',60),
      campo('Qué ocurre en este escenario',s,'contexto_narrativo',300,true),campo('Iluminación',s,'iluminacion',120));
    const extras=el('div','pu-nativo-opciones');
    CAPAS_ESCENARIO_PIRO.slice(1).forEach((k,n)=>{
      const t=boton(n?'Primer plano':'Capa media',()=>{
        const set=new Set(s.capas_requeridas);
        set.has(k)?set.delete(k):set.add(k);
        s.capas_requeridas=CAPAS_ESCENARIO_PIRO.filter(c=>set.has(c));confirmado=null;t.setAttribute('aria-pressed',String(set.has(k)));
      });t.setAttribute('aria-pressed',String(s.capas_requeridas.includes(k)));extras.append(t);
    });
    f.append(el('p',null,'Fondo incluido. Añade capas si la escena lo necesita.'),extras);
    return f;
  }
  function detallePer(s,i){
    const f=el('fieldset');
    f.append(el('legend',null,'Personaje '+(i+1)),campo('Nombre del personaje',s,'nombre',60),
      campo('Rol en la historia',s,'rol_narrativo',80),campo('Personalidad',s,'contexto_personalidad',300,true),
      campo('Vestuario',s,'vestuario_clave',200),opciones('Proporciones',s.proporcion_arquetipo,
        ARQUETIPOS_PIRO.map((k,i)=>[k,TIPOS[i]]),x=>{s.proporcion_arquetipo=x;}));
    return f;
  }
  function descarga(nombre,contenido){
    const url=URL.createObjectURL(new Blob([contenido],{type:'application/json'}));
    const a=el('a');a.href=url;a.download=nombre;a.click();w.setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  async function copiar(str){
    if(!w.navigator.clipboard?.writeText)throw Error('El portapapeles no está disponible. Usa Descargar.');
    try{await w.navigator.clipboard.writeText(str);}catch{throw Error('No se pudo copiar. Usa Descargar.');}
  }
  function operacion(fn) {
    if(!vigente()||ocupado||!dialog?.open)return;
    const abierta=dialog;
    const estado=mostrarError;
    const btns=[...dialog.querySelectorAll('button')].filter(b=>!b.disabled);
    ocupado=true;
    btns.forEach(b=>{b.disabled=true;});
    Promise.resolve().then(()=>fn(()=>vigente()&&abierta===dialog&&abierta.open)).catch(e=>{
      if(abierta===dialog&&dialog.open)estado.textContent=MENSAJE(e);
    }).finally(()=>{
      if(abierta===dialog){ocupado=false;btns.forEach(b=>{b.disabled=false;});}
    });
  }
  function render(nota=''){
    dialog.replaceChildren();
    const head=el('header'),fila=el('div','pu-nativo-fila'),ti=el('h2',null,'Crea tu Universo');
    ti.id='pu-nativo-title';
    fila.append(ti,boton('Cerrar',()=>{if(!ocupado)dialog.close();}));
    const ol=el('ol');ETAPAS.forEach((t,i)=>{const li=el('li',null,(i+1)+' '+t);if(i===paso)li.setAttribute('aria-current','step');ol.append(li);});
    head.append(fila,ol);
    const panel=el('section','pu-nativo-panel');panel.setAttribute('aria-label','Paso '+(paso+1)+': '+ETAPAS[paso]);
    const mensaje=el('p','pu-nativo-nota',nota);mensaje.setAttribute('role','status');mensaje.setAttribute('aria-live','polite');
    mostrarError=mensaje;
    panel.append(el('h3',null,ETAPAS[paso]));
    if(paso===0){
      const est=borrador.estetica_global;
      panel.append(el('p',null,'Dale un nombre y fija la dirección visual para todos los personajes y escenarios.'),
        campo('Nombre del universo',borrador,'nombre',80),campo('Estilo visual',est,'estilo_visual',300,true),campo('Iluminación base',est,'iluminacion_base',140));
      const pal=el('div','pu-nativo-cols');
      est.paleta_hex.forEach((c,i)=>{const lab=campo('Color '+(i+1)+' (HEX)',est.paleta_hex,i,7);pal.append(lab);});panel.append(pal);
      panel.append(el('p',null,'Formato del máster'),opciones('Formato del máster',est.formato_salida.relacion,
        [['9:16','Vertical 9:16'],['16:9','Horizontal 16:9'],['1:1','Cuadrado 1:1']],k=>{est.formato_salida.relacion=k;}),
        el('p',null,'Cuadros por segundo'),opciones('Cuadros por segundo',est.formato_salida.fps,[[24,'24 fps'],[30,'30 fps']],k=>{est.formato_salida.fps=k;}));
    }else if(paso===1){
      panel.append(el('p',null,'Empieza por los cinco fondos de tu historia.'),...borrador.escenarios.map(detalleEsc));
      if(borrador.escenarios.length+borrador.personajes.length*5<100)panel.append(boton('Añadir escenario',()=>{
        borrador.escenarios.push(esc());confirmado=null;render();
        const nuevo=dialog.querySelector('.pu-nativo-panel fieldset:last-of-type input');nuevo?.focus();
      }));
    }else if(paso===2){
      panel.append(el('p',null,'El kit 3/4 de cada personaje va primero. El giro completo puede esperar.'),...borrador.personajes.map(detallePer));
      if(borrador.escenarios.length+borrador.personajes.length*5+5<=100)panel.append(boton('Añadir personaje',()=>{
        borrador.personajes.push(per());confirmado=null;render();
        const nuevo=dialog.querySelector('.pu-nativo-panel fieldset:last-of-type input');nuevo?.focus();
      }));
    }else{
      panel.append(el('p',null,borrador.nombre+' · '+borrador.escenarios.length+' escenarios · '+borrador.personajes.length+' personajes'),
        el('code','pu-nativo-sha',confirmado?.sha256_canonico??'Guarda para verificar el SHA-256 y habilitar las exportaciones.'));
      if(confirmado){
        const acciones=el('div','pu-nativo-opciones');
        acciones.append(
          boton('Copiar JSON',()=>operacion(async ok=>{if(ok())await copiar(json(confirmado));if(ok())mensaje.textContent='JSON copiado.';})),
          boton('Descargar JSON + prompts',()=>operacion(async ok=>{
            const u=confirmado, prompts=await generarPaqueteManualPromptsUniversoPiro(u);
            if(ok())descarga(u.universo_id+'.universo-prompts.json',json({universo:u,prompts}));
          })),
        );panel.append(acciones);
        const u=confirmado, entrega=el('div','pu-nativo-opciones');
        const instrucciones=el('p',null,'Preparando el plan EDT/1 para importación manual…');
        const link=el('a','pu-nativo-btn','Abrir EDT');link.href=EDT;link.target='_blank';link.rel='noopener noreferrer';
        panel.append(instrucciones,entrega);
        void prepararKitEdt(u).then(({plan,total})=>{
          if(!vigente()||!entrega.isConnected||confirmado!==u)return;
          instrucciones.textContent=total+' tickets para importar en EDT. En EDT, abre Intercambio IA → Importar plan JSON.';
          entrega.append(
            boton('Copiar JSON EDT/1',()=>operacion(async ok=>{
              if(ok())await copiar(json(plan));if(ok())mensaje.textContent='Plan copiado. Impórtalo en EDT.';
            })),
            boton('Exportar JSON EDT/1',()=>{
              if(vigente()&&confirmado===u)descarga(u.universo_id+'.kit-3-4.edt.json',json(plan));
            }),link);
        }).catch(e=>{if(entrega.isConnected&&vigente())instrucciones.textContent=MENSAJE(e);});

      }
    }
    const footer=el('footer');
    const back=boton('Atrás',()=>{if(paso>0){paso--;render();}});
    back.disabled=paso===0;
    const next=boton('Siguiente',()=>{
      try { problemaPaso(borrador,paso);paso++;render(); }catch(e){mensaje.textContent=MENSAJE(e);}
    });
    next.disabled=paso===3;
    const save=boton('Guardar',()=>operacion(async ok=>{
      for(let i=0;i<3;i++)problemaPaso(borrador,i);
      const u=await construirUniversoV1Piro(borrador);if(!ok())return;
      const anterior=await db().guardar(u,base,ok);if(!ok())return;
      const guardado=await db().leer(anterior.universo_id);
      if(!ok())return;
      if(!(await validarUniversoV1Piro(guardado)).ok||guardado.sha256_canonico!==u.sha256_canonico)throw Error('sha256_canonico');
      if(!ok())return;
      confirmado=guardado;base=guardado.sha256_canonico;render('Universo guardado en este dispositivo.');void refrescar();
    }),'btn-bunker-submit');
    save.disabled=paso!==3;
    footer.append(back,next,save);
    dialog.append(head,panel,mensaje,footer);
    if(dialog.open)head.querySelector('button')?.focus({preventScroll:true});
  }
}
const raiz=globalThis.document?.getElementById('piro-universo-nativo');
if(raiz)montarUniversoNativo(raiz);
