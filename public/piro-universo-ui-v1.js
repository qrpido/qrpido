import {
  ARQUETIPOS_PIRO,CAPAS_ESCENARIO_PIRO,construirUniversoV1Piro,validarUniversoV1Piro,
  generarPlanMontajeUniversoEdtPiro,generarPaqueteManualPromptsUniversoPiro
} from './piro-universo-v1.js';

const DB='GeokatuPiroUniversosDB', STORE='universos_v1', LIMITE=1_048_576;
const copia=x=>JSON.parse(JSON.stringify(x));
export function crearAlmacenUniversosPiro(idb=globalThis.indexedDB){
  if(!idb?.open)throw new Error('indexeddb_no_disponible');
  const ejecutar=(modo,accion)=>new Promise((res,rej)=>{
    const apertura=idb.open(DB,1);
    apertura.onupgradeneeded=()=>apertura.result.createObjectStore(STORE,{keyPath:'universo_id'});
    apertura.onerror=()=>rej(apertura.error);
    apertura.onblocked=()=>rej(new Error('indexeddb_bloqueada'));
    apertura.onsuccess=()=>{
      const db=apertura.result;
      const tx=db.transaction(STORE,modo), s=tx.objectStore(STORE);
      let dato, error;
      tx.oncomplete=()=>{db.close();res(dato);};
      tx.onabort=()=>{db.close();rej(error??tx.error??new Error('indexeddb_abortada'));};
      try {accion(s,x=>{dato=x;},e=>{error=e;tx.abort();});}
      catch(e){error=e;tx.abort();}
    };
  });
  return Object.freeze({
    obtener:id=>ejecutar('readonly',(s,ok)=>{const r=s.get(id);r.onsuccess=()=>ok(r.result??null);}),
    listar:()=>ejecutar('readonly',(s,ok)=>{const r=s.getAll();r.onsuccess=()=>ok(r.result);}),
    guardar:(u,esperada=null)=>ejecutar('readwrite',(s,ok,fallar)=>{
      const r=s.get(u.universo_id);
      r.onsuccess=()=>{
        if(r.result?.sha256_canonico===u.sha256_canonico){ok(r.result);return;}
        if((r.result?.sha256_canonico??null)!==esperada){fallar(new Error('universo_conflicto'));return;}
        const w=s.put(u);w.onsuccess=()=>ok(u);
      };
    })
  });
}

// El controlador montado y la suite inyectan el mismo adaptador de tres métodos.
export function crearFlujoUniversoPiro({almacen,despacharPlan}={}){
  if(!['obtener','listar','guardar'].every(k=>typeof almacen?.[k]==='function')||
    (despacharPlan!==undefined&&typeof despacharPlan!=='function'))throw new TypeError('configuracion_ui');
  const verificar=async u=>{
    const r=await validarUniversoV1Piro(u);
    if(!r.ok)throw new TypeError(r.error);
    return copia(u);
  };
  const guardar=async(u,esperada)=>{
    const v=await verificar(u);
    await almacen.guardar(v,esperada);
    const confirmado=await verificar(await almacen.obtener(v.universo_id));
    if(confirmado.sha256_canonico!==v.sha256_canonico)throw new Error('lectura_no_coincide');
    return confirmado;
  };
  const importar=async raw=>{
    if(typeof raw!=='string'||new TextEncoder().encode(raw).length>LIMITE)throw new TypeError('archivo_invalido');
    return guardar(JSON.parse(raw),null);
  };
  return Object.freeze({
    guardarEntrada:async(e,esperada=null)=>guardar(await construirUniversoV1Piro(e),esperada),
    cargar:async id=>verificar(await almacen.obtener(id)),
    listar:async()=>{
      const disponibles=[];
      for(const u of await almacen.listar())if((await validarUniversoV1Piro(u)).ok)
        disponibles.push({id:u.universo_id,nombre:u.nombre});
      return disponibles;
    },
    importar,exportar:async u=>JSON.stringify(await verificar(u),null,2)+'\n',
    plan:generarPlanMontajeUniversoEdtPiro,prompts:generarPaqueteManualPromptsUniversoPiro,
    despachoDisponible:typeof despacharPlan==='function',
    despachar:async u=>{
      if(!despacharPlan)throw new Error('despacho_no_configurado');
      const plan=await generarPlanMontajeUniversoEdtPiro(u);
      return despacharPlan(plan);
    }
  });
}

const css=`
.pu{color-scheme:dark;max-width:720px;margin:auto;color:#f6f2fb;background:radial-gradient(ellipse at 0 0,#3b2453,#151223 54%,#100e19);padding:clamp(14px,4vw,32px);border:1px solid #625777;border-radius:26px;font:16px/1.5 system-ui,sans-serif;box-sizing:border-box}.pu *{box-sizing:border-box}
.pu header{display:flex;gap:12px;align-items:center}.pu header svg{inline-size:34px;block-size:34px;color:#f6bbff}.pu h2,.pu h3,.pu p{margin:0}.pu header p,.pu small{color:#d9cde7}
.pu .panel{padding:clamp(13px,3vw,26px);margin:14px 0;background:#211b32ed;border:1px solid #665777;border-radius:20px;box-shadow:0 12px 25px #09071155;backdrop-filter:blur(12px)}
.pu .pasos{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:0;list-style:none;margin:16px 0 0}.pu .pasos li{border-radius:9px;background:#332944;text-align:center;padding:4px;color:#ddcce9}.pu .pasos [aria-current]{background:#e9b5ff;color:#271638;font-weight:800}
.pu label{display:grid;gap:4px;margin:9px 0;color:#f2e8fd}.pu input,.pu select,.pu textarea,.pu button{max-width:100%;min-width:0;width:100%;min-height:44px;border-radius:12px;border:1px solid #8b739b;background:#171225;color:inherit;padding:8px 11px;font:inherit}.pu textarea{min-height:72px;resize:vertical}.pu button{width:auto;cursor:pointer;background:#36254b}.pu button.primario{background:#edc2ff;color:#23122f;font-weight:750}.pu button:disabled{opacity:.55;cursor:default}.pu :focus-visible{outline:3px solid #ffc477;outline-offset:2px}.pu .fila{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.pu .dos{display:grid;grid-template-columns:minmax(0,1.618fr) minmax(0,1fr);gap:8px}.pu fieldset{min-width:0;border:1px solid #6f5c83;border-radius:14px;margin:12px 0;padding:10px}.pu legend{padding:0 8px}.pu [role=status]{min-height:1.5em;color:#ffdb9d}.pu pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#171225;padding:12px;border-radius:12px;max-height:18em;overflow:auto}.pu .marca{overflow-wrap:anywhere}.pu .fila+.fila{margin-top:8px}
@media(max-width:440px){.pu .dos{grid-template-columns:1fr}.pu .fila button{flex:1 1 auto}}`;
const fases=['Estética','Escenarios','Personajes','Ruta de arte','Resumen'];
const errores={
 campos_universo:'El archivo tiene campos que no corresponden al contrato.',
 cabecera:'Revisa el ID, el nombre y la fecha del universo.',
 estetica:'Completa el estilo, la iluminación, el formato y 3 a 6 colores HEX.',
 ruta_arte:'Selecciona una ruta de arte válida, sin credenciales.',
 escenarios:'Revisa los campos requeridos y usa al menos 5 IDs de escenario distintos.',
 personajes:'Revisa los campos requeridos y usa al menos 3 IDs de personaje distintos.',
 sha256_canonico:'La huella del archivo no coincide. El universo no se guardó.',
 universo_conflicto:'Ya existe otra revisión con ese ID. Ábrela primero para editarla.',
 archivo_invalido:'Selecciona un JSON de hasta 1 MB.',
 plan_excede_100_tickets:'El plan supera el máximo de 100 tickets de EDT.',
 despacho_no_configurado:'El anfitrión no ha conectado un receptor EDT. Puedes exportar el plan.'
};
const slug=String.raw`[a-z0-9][a-z0-9_\-]{1,48}`;
const escVacio=()=>({escenario_id:'',nombre:'',contexto_narrativo:'',iluminacion:'',capas_requeridas:['fondo'],estado_montaje:'pendiente',fondo_sha256:null});
const perVacio=()=>({personaje_id:'',nombre:'',rol_narrativo:'',contexto_personalidad:'',proporcion_arquetipo:ARQUETIPOS_PIRO[0],vestuario_clave:'',estado_montaje:'pendiente'});
const nuevo=()=>({universo_id:'',nombre:'',creado_en:new Date().toISOString(),
 estetica_global:{estilo_visual:'',paleta_hex:['#432163','#CE96EF','#F1DCC5'],formato_salida:{relacion:'9:16',fps:24},iluminacion_base:''},
 escenarios:Array.from({length:5},escVacio),personajes:Array.from({length:3},perVacio),ruta_generacion_arte:{modo:'manual_json_prompts'}});
export function montarUniversoV1Piro(raiz,{almacen,despacharPlan}={}){
  if(!raiz?.ownerDocument)throw new TypeError('raiz_requerida');
  const d=raiz.ownerDocument, w=d.defaultView;
  let flujo, problema;
  try{flujo=crearFlujoUniversoPiro({almacen:almacen??crearAlmacenUniversosPiro(w.indexedDB),despacharPlan});}
  catch(e){problema=e;}
  const el=(t,txt='',attrs={})=>{
    const n=d.createElement(t);if(txt)n.textContent=txt;
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;
  };
  const estilo=el('style',css), app=el('section','',{class:'pu','aria-label':'Crea tu Universo'});
  raiz.replaceChildren(estilo,app);
  if(problema){app.append(el('p','El almacenamiento local no está disponible.',{role:'status'}));return {desmontar:()=>raiz.replaceChildren()};}
  let borrador=nuevo(), revision=null, paso=0, paleta=borrador.estetica_global.paleta_hex.join(', '),
    guardado=null, ocupado=false, desmontado=false;
  const boton=(label,fn,clase='')=>{
    const b=el('button',label,{type:'button',class:clase});b.onclick=fn;return b;
  };
  const actualizar=()=>{guardado=null;};
  const campo=(p,label,o,k,attrs={})=>{
    const l=el('label',label), {area,...rest}=attrs;
    const c=el(area?'textarea':'input','',{required:'',...rest});
    c.value=o[k]??'';c.oninput=()=>{o[k]=c.value;actualizar();};
    l.append(c);p.append(l);return c;
  };
  const menu=(p,label,o,k,opciones,numero=false)=>{
    const l=el('label',label), c=el('select');
    for(const v of opciones)c.append(el('option',v,{value:v}));
    c.value=o[k];c.onchange=()=>{o[k]=numero?Number(c.value):c.value;actualizar();};l.append(c);p.append(l);return c;
  };
  const usar=u=>{
    const {protocol,tipo,sha256_canonico,...datos}=u;
    borrador=datos;revision=sha256_canonico;guardado=u;paso=4;paleta=datos.estetica_global.paleta_hex.join(', ');
  };
  function descarga(nombre,texto){
    const url=w.URL.createObjectURL(new w.Blob([texto],{type:'application/json'}));
    const a=el('a','',{href:url,download:nombre});app.append(a);a.click();a.remove();w.setTimeout(()=>w.URL.revokeObjectURL(url),1000);
  }
  function render(aviso='',enfocar=false){
    if(desmontado)return;
    app.replaceChildren();
    const cab=el('header');
    const svg=d.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const trazo=d.createElementNS(svg.namespaceURI,'path');trazo.setAttribute('d','M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z');
    trazo.setAttribute('fill','none');trazo.setAttribute('stroke','currentColor');trazo.setAttribute('stroke-width','1.5');svg.append(trazo);
    const titulo=el('div');titulo.append(el('h2','Crea tu Universo'),el('p','Del primer escenario al Kit Jugable.'));cab.append(svg,titulo);app.append(cab);
    const pasos=el('ol','',{class:'pasos','aria-label':'Pasos'});
    fases.forEach((fase,i)=>pasos.append(el('li',String(i+1),{'aria-label':fase,...(i===paso?{'aria-current':'step'}:{})})));
    const panel=el('form','',{class:'panel'});panel.onsubmit=e=>e.preventDefault();
    const h=el('h3',fases[paso],{tabindex:'-1'});panel.append(h);
    const estado=el('p',aviso,{role:'status','aria-live':'polite'});
    const operar=async action=>{
      if(ocupado)return;
      ocupado=true;const botones=[...app.querySelectorAll('button:not(:disabled)')];botones.forEach(b=>b.disabled=true);
      try{const nota=await action();if(nota!==undefined)render(nota,true);}
      catch(e){estado.textContent=errores[e.message]??(e instanceof SyntaxError?'El archivo no contiene JSON válido.':'No se completó la acción. Los archivos existentes no se reemplazaron.');}
      finally{ocupado=false;botones.forEach(b=>b.disabled=false);}
    };
    const doble=()=>{const div=el('div','',{class:'dos'});panel.append(div);return div;};
    if(paso===0){
      const g=borrador.estetica_global;
      const par=doble();campo(par,'Nombre del universo',borrador,'nombre',{minlength:2,maxlength:80});
      const id=campo(par,'ID único (minúsculas, números, guion)',borrador,'universo_id',{pattern:slug});
      if(revision)id.readOnly=true;
      campo(panel,'Estilo visual',g,'estilo_visual');campo(panel,'Iluminación base',g,'iluminacion_base');
      const valor={paleta};const pal=campo(panel,'Paleta: 3 a 6 colores #RRGGBB separados por coma',valor,'paleta');
      pal.oninput=()=>{paleta=pal.value;g.paleta_hex=paleta.split(',').map(v=>v.trim());actualizar();};
      const medidas=doble();menu(medidas,'Formato',g.formato_salida,'relacion',['9:16','16:9','1:1']);
      menu(medidas,'Cuadros por segundo',g.formato_salida,'fps',[24,30],true);
    }
    if(paso===1||paso===2){
      const esc=paso===1, items=esc?borrador.escenarios:borrador.personajes, minimo=esc?5:3;
      panel.append(el('p',esc?'Define al menos cinco lugares distintos.':'Define al menos tres personajes distintos.'));
      items.forEach((x,i)=>{
        const grupo=el('fieldset');grupo.append(el('legend',(esc?'Escenario ':'Personaje ')+(i+1)));
        campo(grupo,esc?'ID de escenario':'ID de personaje',x,esc?'escenario_id':'personaje_id',{pattern:slug});
        campo(grupo,'Nombre',x,'nombre',{minlength:2,maxlength:60});
        if(esc){
          campo(grupo,'Contexto narrativo',x,'contexto_narrativo',{area:true,minlength:10,maxlength:300});
          campo(grupo,'Iluminación',x,'iluminacion');
          const capas=el('div','Capas: fondo obligatorio.');
          CAPAS_ESCENARIO_PIRO.slice(1).forEach((capa,j)=>{
            const l=el('label',j?'Primer plano opcional':'Plano medio opcional');
            const cb=el('input','',{type:'checkbox',style:'width:20px;min-height:24px'});cb.checked=x.capas_requeridas.includes(capa);
            cb.onchange=()=>{const c=new Set(x.capas_requeridas);cb.checked?c.add(capa):c.delete(capa);x.capas_requeridas=CAPAS_ESCENARIO_PIRO.filter(v=>c.has(v));actualizar();};l.append(cb);capas.append(l);
          });grupo.append(capas);
        }else{
          campo(grupo,'Rol narrativo',x,'rol_narrativo',{minlength:3,maxlength:80});
          campo(grupo,'Personalidad',x,'contexto_personalidad',{area:true,minlength:10,maxlength:300});
          menu(grupo,'Arquetipo',x,'proporcion_arquetipo',ARQUETIPOS_PIRO);
          campo(grupo,'Vestuario clave',x,'vestuario_clave',{minlength:5,maxlength:200});
          const accesorio=campo(grupo,'Accesorio (opcional)',x,'accesorio_principal');accesorio.required=false;
          accesorio.oninput=()=>{if(accesorio.value.trim())x.accesorio_principal=accesorio.value;else delete x.accesorio_principal;actualizar();};
        }
        if(items.length>minimo)grupo.append(boton('Quitar',()=>{items.splice(i,1);actualizar();render();}));
        panel.append(grupo);
      });
      panel.append(boton(esc?'Añadir escenario':'Añadir personaje',()=>{items.push(esc?escVacio():perVacio());actualizar();render();}));
    }
    if(paso===3){
      const ruta=borrador.ruta_generacion_arte;
      const l=el('label','Cómo generarás el arte'), m=el('select');
      m.append(el('option','Prompts y JSON manual',{value:'manual_json_prompts'}),el('option','API paga desde el servidor',{value:'api_paga_servidor'}));
      m.value=ruta.modo;m.onchange=()=>{ruta.modo=m.value;delete ruta.nota_seguridad;actualizar();};l.append(m);panel.append(l,
       el('p','En manual se entregan prompts. La ruta paga no realiza llamadas ni cobros desde este asistente. Aquí no se introducen claves.'));
    }
    const fila=el('div','',{class:'fila'});
    if(paso>0)fila.append(boton('Atrás',()=>{paso--;render('',true);}));
    if(paso<4)fila.append(boton('Continuar',()=>{
      if(!panel.reportValidity())return;
      const ids=paso===1?borrador.escenarios.map(x=>x.escenario_id):paso===2?borrador.personajes.map(x=>x.personaje_id):null;
      if(ids&&new Set(ids).size!==ids.length){estado.textContent='Los IDs de esta lista no pueden repetirse.';return;}
      if(paso===0&&!(borrador.estetica_global.paleta_hex.length>=3&&borrador.estetica_global.paleta_hex.length<=6&&borrador.estetica_global.paleta_hex.every(x=>/^#[0-9A-Fa-f]{6}$/.test(x)))){
        estado.textContent=errores.estetica;return;}
      paso++;render('',true);
    },'primario'));
    else{
      panel.append(el('p',(borrador.nombre||'Universo sin nombre')+' · '+borrador.escenarios.length+' escenarios · '+borrador.personajes.length+' personajes'),
        el('p',borrador.ruta_generacion_arte.modo==='manual_json_prompts'?'Ruta manual':'Ruta de servidor'));
      if(guardado){
        panel.append(el('p','SHA-256: '+guardado.sha256_canonico,{class:'marca'}));
        fila.append(boton('Exportar universo',()=>operar(async()=>descarga(guardado.universo_id+'.json',await flujo.exportar(guardado)))),
          boton('Exportar plan EDT/1',()=>operar(async()=>descarga(guardado.universo_id+'.plan.edt.json',JSON.stringify(await flujo.plan(guardado),null,2)))));
        if(guardado.ruta_generacion_arte.modo==='manual_json_prompts')fila.append(boton('Exportar prompts',()=>operar(async()=>descarga(guardado.universo_id+'.prompts.json',JSON.stringify(await flujo.prompts(guardado),null,2)))));
        if(flujo.despachoDisponible)fila.append(boton('Despachar plan a EDT',()=>operar(async()=>{
          const acuse=await flujo.despachar(guardado);
          return acuse?.ok===true?'EDT confirmó que recibió el plan.':'Se entregó al receptor; no confirmó el registro.';
        }),'primario'));
        else panel.append(el('small',errores.despacho_no_configurado));
      }else fila.append(boton('Guardar universo',()=>operar(async()=>{usar(await flujo.guardarEntrada(borrador,revision));return 'Universo guardado y verificado.';}),'primario'));
    }
    panel.append(fila);app.append(pasos,panel,estado);
    const archivo=el('input','',{type:'file',accept:'.json,application/json',hidden:''});archivo.style.display='none';
    archivo.onchange=()=>operar(async()=>{
      const f=archivo.files?.[0];if(!f)return '';
      if(f.size>LIMITE)throw new TypeError('archivo_invalido');
      usar(await flujo.importar(await f.text()));return 'Universo importado y verificado.';
    });
    const archivos=el('div','',{class:'fila'});archivos.append(archivo,boton('Importar JSON',()=>archivo.click()),
      boton('Abrir guardado',()=>operar(async()=>{const lista=await flujo.listar();render(lista.length?'Selecciona un universo.':'No hay universos guardados.');
        const l=el('div','',{class:'fila'});for(const v of lista)l.append(boton(v.nombre,()=>operar(async()=>{usar(await flujo.cargar(v.id));return 'Universo abierto.';})));app.append(l);return undefined;
      })),boton('Nuevo universo',()=>{if(ocupado)return;borrador=nuevo();revision=null;guardado=null;paso=0;paleta=borrador.estetica_global.paleta_hex.join(', ');render('',true);}));
    app.append(archivos);
    if(enfocar)h.focus();
  }
  render();
  return {desmontar(){desmontado=true;raiz.replaceChildren();}};
}
