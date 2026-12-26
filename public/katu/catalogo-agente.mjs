import {api,nodo,panel,boton} from './comercio.mjs';
export function conectar(bus,negocio){
  let pendiente=null,ultimo=null;
  const uid=()=>{const id=negocio();if(!id)throw Error('Abre tu catálogo');return id};
  let rastreo=null,serie=0;
  async function pagina({desde,n,rev,ids,versiones,seguir=false}={}){
    const turno=++serie;
    if(seguir){
      if(ids){
        if(!Array.isArray(ids)||!ids.length||ids.length>25||new Set(ids).size!==ids.length)throw Error('IDS_INVALIDOS');
        rastreo={cuenta:uid(),ids:[...ids],firmas:new Map()};
      }
      if(!rastreo||rastreo.cuenta!==uid())throw Error('INDICA_IDS');
      ids=rastreo.ids;versiones=ids.map(k=>rastreo.firmas.get(k)||'');
    }
    const id=uid();
    const data=await api({accion:'leer',desde,n,rev,ids,versiones},id);
    if(uid()!==id)throw Error('CAMBIO_DE_CUENTA');
    if(seguir){
      if(turno!==serie)throw Error('CONSULTA_SUPERADA');
      for(const f of data.filas)rastreo.firmas.set(f[0],f[5]);
      for(const k of data.ausentes)rastreo.firmas.delete(k);
      return {filas:data.filas.map(f=>f.slice(0,5)),ausentes:data.ausentes};
    }
    return {rev:data.rev,filas:data.filas,siguiente:data.siguiente,...(data.ausentes?{ausentes:data.ausentes}:{})};
  }
  async function proponer({cambios}){
    if(pendiente)return {ok:false,resumen:'REVISION_EN_CURSO'};
    if(!Array.isArray(cambios)||!cambios.length||cambios.length>20)throw Error('LOTE_INVALIDO');
    const lote=structuredClone(cambios),id=uid();
    if(JSON.stringify(lote).length>48000)throw Error('LOTE_GRANDE');
    for(const c of lote){
      if(!c.id||!c.rev||!c.set||Object.keys(c.set).some(k=>!['nombre','precio','imagen'].includes(k)))throw Error('CAMPO_INVALIDO');
    }
    const dialog=panel('Revisar catálogo');
    pendiente=crypto.randomUUID();ultimo={id:pendiente,estado:'pendiente'};
    dialog.append(nodo('p','Comercio '+id+' · '+lote.length+(lote.length===1?' cambio. Los':' cambios. Los')+' artículos nuevos empiezan agotados.'));
    for(const c of lote){
      const linea=nodo('p',c.id+' · '+(c.rev==='nuevo'?'Nuevo':'Modificar')+' · '+Object.entries(c.set).map(([k,v])=>k+' → '+v).join(' · '));
      linea.style.cssText='padding:10px;background:#212c3d;color:white;border-radius:12px;overflow-wrap:anywhere';
      dialog.append(linea);
    }
    const estado=nodo('p',''),pin=nodo('input','');
    pin.type='password';pin.autocomplete='off';pin.inputMode='numeric';pin.maxLength=12;
    pin.placeholder='PIN del titular';pin.setAttribute('aria-label','PIN del titular');
    pin.style.cssText='width:100%;padding:12px;box-sizing:border-box;font-size:16px';
    const requiere=lote.length>1||lote.some(c=>c.set.imagen!==undefined);
    let autorizacion;
    if(requiere)dialog.append(nodo('p','El lote o la imagen requiere aprobación externa. Mantén esta ventana abierta durante la revisión.'));
    dialog.append(pin);estado.setAttribute('role','status');estado.style.overflowWrap='anywhere';
    dialog.onclose=()=>{if(ultimo.estado==='pendiente')ultimo.estado='cancelado';pendiente=null};
    const guardar=boton(requiere?'Solicitar autorización':'Publicar cambios',async ev=>{
      if(!ev.isTrusted||!dialog.open||uid()!==id||ultimo.estado!=='pendiente')return;
      const actual=ultimo;actual.estado='enviando';
      try{
        const valor=pin.value;pin.value='';
        const r=await api({accion:'editar',cambios:lote,pin:valor,autorizacion},id);
        if(r.pendiente){
          autorizacion=r.pendiente;actual.estado='pendiente';actual.autorizacion=autorizacion;
          estado.textContent='Solicitud '+autorizacion+' · Huella '+r.huella+' · Válida por 15 minutos. Tras la aprobación externa, vuelve a escribir tu PIN.';
          guardar.textContent='Verificar y publicar';return;
        }
        actual.estado='publicado';actual.recibo=r.recibo;
        for(const k of ['geokatu_cache_prods_','geokatu_catalogo_'])localStorage.removeItem(k+id);
        estado.textContent=r.actualizados+' cambios publicados.';
        guardar.replaceWith(boton('Actualizar vista',()=>location.reload()));
      }catch(e){actual.estado='pendiente';estado.textContent=e.message+(autorizacion?' · Solicitud '+autorizacion:'')}
    });
    dialog.append(estado,guardar);
    return {resumen:{id:pendiente,estado:'pendiente'},flags:['PENDIENTE_HUMANO']};
  }
  bus.registerModule('catalogo',{version:'3',descripcion:'Catálogo del titular',state:()=>({ultimo}),
    opsMeta:{pagina:'{n:1..25,desde?,rev?,ids?,seguir?,versiones?} -> [id,nombre,precio,disponible,rev,firma?]',proponer:'{cambios:[{id,rev,set:{nombre?,precio?,imagen?}}]}'},
    handlers:{pagina:async d=>({resumen:await pagina(d)}),proponer}});
  window.GKCatalogo=Object.freeze({pagina,estado:()=>structuredClone(ultimo),
    proponer:async cambios=>(await bus.exec({modulo:'catalogo',op:'proponer',datos:{cambios}})).resumen||{estado:'rechazado'}});
  // Accesible también para navegadores que no permiten invocar JavaScript.
  const bar=document.querySelector('.barra-dueno-catalogo');
  if(bar){
    bar.style.flexWrap='wrap';
    bar.append(boton('Agente JSON',()=>{
      const d=panel('Agente JSON');
      d.append(nodo('p','Cada fila contiene ID, nombre, precio, disponibles y revisión. Escribe una consulta o un lote de cambios.'));
      const input=nodo('textarea',''),out=nodo('pre','');
      input.setAttribute('aria-label','Comando de catálogo');
      input.value='{"n":12}';
      input.style.cssText='display:block;width:100%;min-height:100px;color:white;background:#182533;font-size:15px;padding:9px;box-sizing:border-box';
      out.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;color:#c6f6dc;max-height:38vh;overflow:auto';
      out.setAttribute('aria-live','polite');
      d.append(input,boton('Consultar',async()=>{
        out.textContent='Consultando…';
        try{out.textContent=JSON.stringify(await pagina(JSON.parse(input.value)))}
        catch(e){out.textContent=e.message}
      }),boton('Solo cambios',async()=>{
        try{out.textContent=JSON.stringify(await pagina({seguir:true}))}
        catch(e){out.textContent='Primero consulta con {"ids":["cafe","pan"],"seguir":true}.'}
      }),boton('Preparar revisión',async()=>{
        const objeto=JSON.parse(input.value);
        const r=await window.GKCatalogo.proponer(objeto.cambios);
        out.textContent=JSON.stringify(r);
      }),boton('Estado',()=>{out.textContent=JSON.stringify(ultimo)}),out);
    }));
  }
}
